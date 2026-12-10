import {
  DiscoveredLocalRoom,
  MAX_PLAYERS,
  P2PMessage,
  PLAYER_PALETTE,
  PlayerInfo,
  RoomState,
} from './types';
import {
  PendingHostInvite,
  acceptOfferCreateAnswer,
  createHostOffer,
  finalizeHostWithAnswer,
  GuestAnswerSession,
  WebRtcGatherOptions,
} from './webrtcPeer';

export interface ControllerCallbacks {
  onRoomChange?: (room: RoomState | null) => void;
  onGameInput?: (playerId: string, payload: unknown, seq: number) => void;
  onGameState?: (tick: number, payload: unknown) => void;
  onGameStart?: (gameId: string, seed: number) => void;
  onReturnLobby?: () => void;
  onError?: (message: string) => void;
  onPacketStats?: (stats: { sentCount: number; receivedCount: number }) => void;
}

interface ConnectedPeerLink {
  playerId: string;
  transport: 'webrtc' | 'broadcast';
  dc?: RTCDataChannel;
  pc?: RTCPeerConnection;
  lastPongAt: number;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function makeRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export class LocalMultiplayerController {
  public readonly localId: string;
  public role: 'none' | 'host' | 'guest' = 'none';
  public room: RoomState | null = null;

  private callbacks: ControllerCallbacks;
  private roomChannel: BroadcastChannel | null = null;
  private discoveryChannel: BroadcastChannel | null = null;
  private discoveryTimer: ReturnType<typeof setInterval> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  private peers = new Map<string, ConnectedPeerLink>();
  private pendingInvites = new Map<string, PendingHostInvite>();

  // Guest-side transport references
  private guestWebRtcSession: GuestAnswerSession | null = null;
  private guestDataChannel: RTCDataChannel | null = null;
  private guestPc: RTCPeerConnection | null = null;
  private inputSeq = 0;
  private sentCount = 0;
  private receivedCount = 0;

  constructor(callbacks: ControllerCallbacks = {}) {
    this.localId = makeId('p');
    this.callbacks = callbacks;
  }

  public setCallbacks(callbacks: ControllerCallbacks) {
    this.callbacks = callbacks;
  }

  public setGamePlayCallbacks(gameCallbacks: Pick<ControllerCallbacks, 'onGameInput' | 'onGameState'>) {
    this.callbacks = {
      ...this.callbacks,
      onGameInput: gameCallbacks.onGameInput,
      onGameState: gameCallbacks.onGameState,
    };
  }

  public getPacketStats() {
    return { sentCount: this.sentCount, receivedCount: this.receivedCount };
  }

  private emitRoom() {
    this.callbacks.onRoomChange?.(this.room ? { ...this.room, players: [...this.room.players] } : null);
  }

  private bumpSent() {
    this.sentCount++;
    this.callbacks.onPacketStats?.({ sentCount: this.sentCount, receivedCount: this.receivedCount });
  }

  private bumpReceived() {
    this.receivedCount++;
    this.callbacks.onPacketStats?.({ sentCount: this.sentCount, receivedCount: this.receivedCount });
  }

  // ---------------- HOST FLOW ----------------

  public createHostRoom(hostName: string, gameId: string, customCode?: string): RoomState {
    this.disconnect();

    const cleanName = hostName.trim() || 'Host';
    const roomCode = customCode || makeRoomCode();
    this.role = 'host';

    const hostPlayer: PlayerInfo = {
      id: this.localId,
      slot: 1,
      name: cleanName,
      color: PLAYER_PALETTE[0].hex,
      kind: 'host',
      ready: true,
      connected: true,
      pingMs: 0,
    };

    this.room = {
      roomCode,
      gameId,
      hostId: this.localId,
      hostName: cleanName,
      phase: 'LOBBY',
      maxPlayers: MAX_PLAYERS,
      players: [hostPlayer],
      seed: Math.floor(Math.random() * 1_000_000),
    };

    this.openHostBroadcastChannels(roomCode);
    this.startHostHeartbeat();
    this.emitRoom();
    return this.room;
  }

  private openHostBroadcastChannels(roomCode: string) {
    if (typeof BroadcastChannel === 'undefined') return;

    this.roomChannel = new BroadcastChannel(`lanplay_room_${roomCode}`);
    this.roomChannel.onmessage = (ev: MessageEvent<P2PMessage>) => {
      this.handleHostIncomingMessage(ev.data, 'broadcast');
    };

    this.discoveryChannel = new BroadcastChannel('lanplay_discovery');
    const announce = () => {
      if (!this.room || this.role !== 'host') return;
      const summary: DiscoveredLocalRoom = {
        roomCode: this.room.roomCode,
        hostName: this.room.hostName,
        gameId: this.room.gameId,
        playerCount: this.room.players.length,
        maxPlayers: this.room.maxPlayers,
        phase: this.room.phase,
        lastSeen: Date.now(),
      };
      this.discoveryChannel?.postMessage(summary);
    };

    announce();
    this.discoveryTimer = setInterval(announce, 1500);
  }

  private startHostHeartbeat() {
    this.pingTimer = setInterval(() => {
      if (this.role !== 'host' || !this.room) return;
      this.broadcastFromHost({
        type: 'PING',
        ts: Date.now(),
        senderId: this.localId,
      });
    }, 2000);
  }

  public async createWebRtcInvite(options?: WebRtcGatherOptions): Promise<{
    inviteId: string;
    offerToken: string;
    sdp: string;
  }> {
    if (this.role !== 'host' || !this.room) {
      throw new Error('Create a room before generating WiFi/Hotspot invites.');
    }
    if (this.room.players.length >= MAX_PLAYERS) {
      throw new Error(`Room is full (${MAX_PLAYERS}/${MAX_PLAYERS} players).`);
    }

    const inviteId = makeId('inv');
    const invite = await createHostOffer(
      {
        inviteId,
        roomCode: this.room.roomCode,
        hostName: this.room.hostName,
        gameId: this.room.gameId,
      },
      options
    );
    this.pendingInvites.set(inviteId, invite);
    return {
      inviteId,
      offerToken: invite.offerToken,
      sdp: invite.sdp,
    };
  }

  public async acceptWebRtcAnswer(inviteId: string, answerToken: string): Promise<PlayerInfo> {
    if (this.role !== 'host' || !this.room) {
      throw new Error('Host room is not active.');
    }
    const invite = this.pendingInvites.get(inviteId);
    if (!invite) {
      throw new Error('Invite slot expired or already paired.');
    }

    const { channel, guestName } = await finalizeHostWithAnswer(invite, answerToken);
    this.pendingInvites.delete(inviteId);

    // Wait briefly for JOIN_REQUEST from guest OR register directly if guest sends immediately
    return new Promise<PlayerInfo>((resolve, reject) => {
      let resolved = false;

      const onJoinRegistered = (player: PlayerInfo) => {
        if (!resolved) {
          resolved = true;
          resolve(player);
        }
      };

      channel.onmessage = (ev: MessageEvent<string>) => {
        try {
          const msg = JSON.parse(ev.data) as P2PMessage;
          if (msg.type === 'JOIN_REQUEST') {
            const added = this.registerRemotePlayer(msg.playerId, msg.name || guestName, 'webrtc', channel, invite.pc);
            if (added) onJoinRegistered(added);
          } else {
            this.handleHostIncomingMessage(msg, 'webrtc', channel, invite.pc);
          }
        } catch {
          // Ignore malformed packet
        }
      };

      channel.onclose = () => {
        for (const [pid, link] of this.peers.entries()) {
          if (link.dc === channel) {
            this.removePlayer(pid);
            break;
          }
        }
      };

      // Fallback in case JOIN_REQUEST hasn't arrived within 2.5s
      setTimeout(() => {
        if (!resolved) {
          reject(new Error('Connected DataChannel, but guest handshake timed out.'));
        }
      }, 6000);
    });
  }

  private getNextAvailableSlot(): number | null {
    if (!this.room) return null;
    const used = new Set(this.room.players.map((p) => p.slot));
    for (let s = 1; s <= MAX_PLAYERS; s++) {
      if (!used.has(s)) return s;
    }
    return null;
  }

  private registerRemotePlayer(
    playerId: string,
    name: string,
    transport: 'webrtc' | 'broadcast',
    dc?: RTCDataChannel,
    pc?: RTCPeerConnection
  ): PlayerInfo | null {
    if (!this.room) return null;

    // Idempotent check
    const existing = this.room.players.find((p) => p.id === playerId);
    if (existing) {
      existing.connected = true;
      this.sendToTarget(playerId, { type: 'JOIN_ACCEPT', slot: existing.slot, room: this.room });
      this.syncLobby();
      return existing;
    }

    const slot = this.getNextAvailableSlot();
    if (!slot) {
      const rejectMsg: P2PMessage = {
        type: 'JOIN_REJECT',
        reason: `Room is full (${MAX_PLAYERS}/${MAX_PLAYERS} players).`,
      };
      if (dc && dc.readyState === 'open') {
        dc.send(JSON.stringify(rejectMsg));
      } else {
        this.roomChannel?.postMessage(rejectMsg);
      }
      return null;
    }

    const palette = PLAYER_PALETTE[slot - 1] || PLAYER_PALETTE[0];
    const player: PlayerInfo = {
      id: playerId,
      slot,
      name: name.trim().slice(0, 18) || `Player ${slot}`,
      color: palette.hex,
      kind: transport,
      ready: true,
      connected: true,
      pingMs: transport === 'broadcast' ? 1 : 4,
    };

    this.room.players.push(player);
    this.room.players.sort((a, b) => a.slot - b.slot);

    this.peers.set(playerId, {
      playerId,
      transport,
      dc,
      pc,
      lastPongAt: Date.now(),
    });

    this.sendToTarget(playerId, {
      type: 'JOIN_ACCEPT',
      slot,
      room: this.room,
    });
    this.syncLobby();
    return player;
  }

  public addBot(): PlayerInfo | null {
    if (this.role !== 'host' || !this.room) return null;
    const slot = this.getNextAvailableSlot();
    if (!slot) return null;
    const palette = PLAYER_PALETTE[slot - 1] || PLAYER_PALETTE[0];
    const bot: PlayerInfo = {
      id: makeId('bot'),
      slot,
      name: `Bot ${slot}`,
      color: palette.hex,
      kind: 'bot',
      ready: true,
      connected: true,
      pingMs: 0,
    };
    this.room.players.push(bot);
    this.room.players.sort((a, b) => a.slot - b.slot);
    this.syncLobby();
    return bot;
  }

  public fillWithBots(targetCount = MAX_PLAYERS) {
    if (this.role !== 'host' || !this.room) return;
    while (this.room.players.length < Math.min(targetCount, MAX_PLAYERS)) {
      if (!this.addBot()) break;
    }
  }

  public clearBots() {
    if (this.role !== 'host' || !this.room) return;
    this.room.players = this.room.players.filter((p) => p.kind !== 'bot');
    this.syncLobby();
  }

  public removePlayer(playerId: string) {
    if (this.role !== 'host' || !this.room) return;
    if (playerId === this.localId) return;

    const peer = this.peers.get(playerId);
    if (peer) {
      peer.dc?.close();
      peer.pc?.close();
      this.peers.delete(playerId);
    }
    this.room.players = this.room.players.filter((p) => p.id !== playerId);
    this.syncLobby();
  }

  public selectGame(gameId: string) {
    if (this.role !== 'host' || !this.room) return;
    this.room.gameId = gameId;
    this.broadcastFromHost({ type: 'GAME_SELECT', gameId });
    this.syncLobby();
  }

  public startGame(seed = Math.floor(Math.random() * 1_000_000)) {
    if (this.role !== 'host' || !this.room) return;
    this.room.phase = 'PLAYING';
    this.room.seed = seed;
    this.syncLobby();
    this.broadcastFromHost({
      type: 'GAME_START',
      gameId: this.room.gameId,
      seed,
    });
    this.callbacks.onGameStart?.(this.room.gameId, seed);
  }

  public returnToLobby() {
    if (this.role !== 'host' || !this.room) return;
    this.room.phase = 'LOBBY';
    this.syncLobby();
    this.broadcastFromHost({ type: 'GAME_RETURN_LOBBY' });
    this.callbacks.onReturnLobby?.();
  }

  public broadcastGameState(tick: number, payload: unknown) {
    if (this.role !== 'host' || !this.room) return;
    this.broadcastFromHost({
      type: 'GAME_STATE',
      tick,
      payload,
    });
  }

  private syncLobby() {
    if (!this.room) return;
    this.emitRoom();
    this.broadcastFromHost({
      type: 'LOBBY_SYNC',
      room: this.room,
    });
  }

  private sendToTarget(playerId: string, msg: P2PMessage) {
    const peer = this.peers.get(playerId);
    if (!peer) return;
    this.bumpSent();
    if (peer.transport === 'webrtc' && peer.dc && peer.dc.readyState === 'open') {
      peer.dc.send(JSON.stringify(msg));
    } else if (peer.transport === 'broadcast') {
      this.roomChannel?.postMessage(msg);
    }
  }

  private broadcastFromHost(msg: P2PMessage) {
    let sentBroadcast = false;
    for (const peer of this.peers.values()) {
      if (peer.transport === 'webrtc' && peer.dc && peer.dc.readyState === 'open') {
        peer.dc.send(JSON.stringify(msg));
        this.bumpSent();
      } else if (peer.transport === 'broadcast' && !sentBroadcast) {
        this.roomChannel?.postMessage(msg);
        sentBroadcast = true;
        this.bumpSent();
      }
    }
    // Always post lobby/start updates to BroadcastChannel if open so newly joining tabs hear it
    if (!sentBroadcast && this.roomChannel && (msg.type === 'LOBBY_SYNC' || msg.type === 'GAME_START' || msg.type === 'GAME_RETURN_LOBBY')) {
      this.roomChannel.postMessage(msg);
      this.bumpSent();
    }
  }

  private handleHostIncomingMessage(
    msg: P2PMessage,
    transport: 'webrtc' | 'broadcast',
    dc?: RTCDataChannel,
    pc?: RTCPeerConnection
  ) {
    if (this.role !== 'host' || !this.room) return;
    this.bumpReceived();

    switch (msg.type) {
      case 'JOIN_REQUEST': {
        this.registerRemotePlayer(msg.playerId, msg.name, transport, dc, pc);
        break;
      }
      case 'LEAVE': {
        this.removePlayer(msg.playerId);
        break;
      }
      case 'PLAYER_READY': {
        const player = this.room.players.find((p) => p.id === msg.playerId);
        if (player) {
          player.ready = msg.ready;
          this.syncLobby();
        }
        break;
      }
      case 'GAME_INPUT': {
        this.callbacks.onGameInput?.(msg.playerId, msg.payload, msg.seq);
        break;
      }
      case 'PING': {
        this.sendToTarget(msg.senderId, {
          type: 'PONG',
          ts: msg.ts,
          senderId: this.localId,
        });
        break;
      }
      case 'PONG': {
        const rtt = Math.max(1, Date.now() - msg.ts);
        const player = this.room.players.find((p) => p.id === msg.senderId);
        if (player) {
          player.pingMs = rtt;
          this.emitRoom();
        }
        break;
      }
      default:
        break;
    }
  }

  // ---------------- GUEST FLOW ----------------

  public async joinBroadcastRoom(roomCode: string, playerName: string): Promise<RoomState> {
    this.disconnect();
    if (typeof BroadcastChannel === 'undefined') {
      throw new Error('BroadcastChannel is not supported in this browser.');
    }

    const cleanCode = roomCode.trim();
    const cleanName = playerName.trim() || 'Player';
    this.role = 'guest';

    const channel = new BroadcastChannel(`lanplay_room_${cleanCode}`);
    this.roomChannel = channel;

    return new Promise<RoomState>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect();
          reject(new Error(`No active local room found with code "${cleanCode}".`));
        }
      }, 3500);

      channel.onmessage = (ev: MessageEvent<P2PMessage>) => {
        const msg = ev.data;
        if (msg.type === 'JOIN_ACCEPT' && !settled) {
          // Ensure this accept is for a room containing our playerId
          const me = msg.room.players.find((p) => p.id === this.localId);
          if (!me) return;
          settled = true;
          clearTimeout(timer);
          this.room = msg.room;
          this.emitRoom();
          resolve(msg.room);
          return;
        }
        if (msg.type === 'JOIN_REJECT' && !settled) {
          settled = true;
          clearTimeout(timer);
          this.disconnect();
          reject(new Error(msg.reason));
          return;
        }
        this.handleGuestIncomingMessage(msg);
      };

      const joinMsg: P2PMessage = {
        type: 'JOIN_REQUEST',
        playerId: this.localId,
        name: cleanName,
        transport: 'broadcast',
      };
      this.bumpSent();
      channel.postMessage(joinMsg);
    });
  }

  public async startWebRtcJoinWithOffer(
    offerToken: string,
    playerName: string,
    options?: WebRtcGatherOptions
  ): Promise<{
    answerToken: string;
    roomCode: string;
    hostName: string;
    gameId: string;
    waitForConnection: () => Promise<RoomState>;
  }> {
    this.disconnect();
    const cleanName = playerName.trim() || 'Player';
    this.role = 'guest';

    const session = await acceptOfferCreateAnswer(offerToken, cleanName, options);
    this.guestWebRtcSession = session;
    this.guestPc = session.pc;

    const waitForConnection = async (): Promise<RoomState> => {
      const dc = await session.waitForChannel();
      this.guestDataChannel = dc;

      return new Promise<RoomState>((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('Host did not confirm room entry in time.'));
          }
        }, 10000);

        dc.onmessage = (ev: MessageEvent<string>) => {
          try {
            const msg = JSON.parse(ev.data) as P2PMessage;
            if (msg.type === 'JOIN_ACCEPT' && !settled) {
              settled = true;
              clearTimeout(timer);
              this.room = msg.room;
              this.emitRoom();
              resolve(msg.room);
              return;
            }
            if (msg.type === 'JOIN_REJECT' && !settled) {
              settled = true;
              clearTimeout(timer);
              reject(new Error(msg.reason));
              return;
            }
            this.handleGuestIncomingMessage(msg);
          } catch {
            // Ignore
          }
        };

        dc.onclose = () => {
          this.callbacks.onError?.('Disconnected from Host.');
          this.disconnect();
        };

        const req: P2PMessage = {
          type: 'JOIN_REQUEST',
          playerId: this.localId,
          name: cleanName,
          transport: 'webrtc',
        };
        this.bumpSent();
        dc.send(JSON.stringify(req));
      });
    };

    return {
      answerToken: session.answerToken,
      roomCode: session.offerMeta.r || 'WIFI',
      hostName: session.offerMeta.h || 'Host',
      gameId: session.offerMeta.g || 'subway-dash',
      waitForConnection,
    };
  }

  private handleGuestIncomingMessage(msg: P2PMessage) {
    if (this.role !== 'guest') return;
    this.bumpReceived();

    switch (msg.type) {
      case 'LOBBY_SYNC': {
        this.room = msg.room;
        this.emitRoom();
        break;
      }
      case 'GAME_SELECT': {
        if (this.room) {
          this.room.gameId = msg.gameId;
          this.emitRoom();
        }
        break;
      }
      case 'GAME_START': {
        if (this.room) {
          this.room.phase = 'PLAYING';
          this.room.gameId = msg.gameId;
          this.room.seed = msg.seed;
          this.emitRoom();
        }
        this.callbacks.onGameStart?.(msg.gameId, msg.seed);
        break;
      }
      case 'GAME_RETURN_LOBBY': {
        if (this.room) {
          this.room.phase = 'LOBBY';
          this.emitRoom();
        }
        this.callbacks.onReturnLobby?.();
        break;
      }
      case 'GAME_STATE': {
        this.callbacks.onGameState?.(msg.tick, msg.payload);
        break;
      }
      case 'PING': {
        this.sendFromGuest({
          type: 'PONG',
          ts: msg.ts,
          senderId: this.localId,
        });
        break;
      }
      default:
        break;
    }
  }

  public sendGameInput(payload: unknown) {
    this.inputSeq++;
    if (this.role === 'host') {
      this.callbacks.onGameInput?.(this.localId, payload, this.inputSeq);
      return;
    }
    if (this.role === 'guest') {
      this.sendFromGuest({
        type: 'GAME_INPUT',
        playerId: this.localId,
        seq: this.inputSeq,
        payload,
      });
    }
  }

  private sendFromGuest(msg: P2PMessage) {
    this.bumpSent();
    if (this.guestDataChannel && this.guestDataChannel.readyState === 'open') {
      this.guestDataChannel.send(JSON.stringify(msg));
    } else if (this.roomChannel) {
      this.roomChannel.postMessage(msg);
    }
  }

  public disconnect() {
    if (this.role === 'guest') {
      try {
        this.sendFromGuest({ type: 'LEAVE', playerId: this.localId });
      } catch {
        // Ignore cleanup errors
      }
    }

    if (this.discoveryTimer) {
      clearInterval(this.discoveryTimer);
      this.discoveryTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }

    for (const peer of this.peers.values()) {
      peer.dc?.close();
      peer.pc?.close();
    }
    this.peers.clear();

    for (const inv of this.pendingInvites.values()) {
      inv.channel.close();
      inv.pc.close();
    }
    this.pendingInvites.clear();

    this.guestDataChannel?.close();
    this.guestDataChannel = null;
    this.guestPc?.close();
    this.guestPc = null;
    this.guestWebRtcSession = null;

    this.roomChannel?.close();
    this.roomChannel = null;
    this.discoveryChannel?.close();
    this.discoveryChannel = null;

    this.role = 'none';
    this.room = null;
    this.emitRoom();
  }
}
