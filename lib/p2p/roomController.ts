import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import {
  CharacterProfile,
  loadCharacterProfile,
  makeBotCharacterProfile,
  sanitizeCharacterProfile,
} from '@/lib/character/characterProfile';
import {
  ActivityLogEntry,
  AntiCheatReport,
  ChatMessage,
  ChatVoiceChunkPayload,
  DiscoveredLocalRoom,
  HornEventPayload,
  IntegrityLevel,
  MAX_PLAYERS,
  P2PMessage,
  PLAYER_PALETTE,
  PendingRoomRequest,
  PlayerInfo,
  PlayerIntegrityStatus,
  RoomMode,
  RoomSettings,
  RoomState,
  StartProposalState,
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
  fastDc?: RTCDataChannel;
  pc?: RTCPeerConnection;
  peerConn?: DataConnection;
  fastPeerConn?: DataConnection;
  lastPongAt: number;
}

interface VoiceAssemblyBuffer {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  senderSlot: number;
  audioMime: string;
  durationSec: number;
  createdAt: number;
  totalChunks: number;
  chunks: Map<number, string>;
  updatedAt: number;
}

interface PlayerTelemetry {
  windowStartAt: number;
  windowPackets: number;
  packetRateHz: number;
  lastX?: number;
  lastZ?: number;
  lastPoseAt?: number;
  maxSpeed: number;
  teleportCount: number;
  speedViolations: number;
  tamperedPackets: number;
  floodWarnings: number;
}

const VOICE_CHUNK_CHARS = 8500; // Strictly under 16KB WebRTC SCTP safe frame limit across mobile/iOS/Android browsers
const MAX_VOICE_BASE64_CHARS = 560_000; // Comfortably supports 35-40s Opus/AAC voice notes

// Verified fast STUN servers (including port 80 for strict WiFi firewalls) alongside direct LAN host candidates.
// Explicitly avoids PeerJS's unresponsive built-in turn:eu-0.turn.peerjs.com which can stall ICE gathering.
const PEER_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.relay.metered.ca:80' },
  ],
  iceCandidatePoolSize: 4,
};

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function makeRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function peerIdForRoom(roomCode: string): string {
  const clean = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return `lanplay-rm-${clean}`;
}

function deterministicLotteryIndex(seedText: string, count: number): number {
  if (count <= 1) return 0;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % count;
}

const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  subwayRaceDistance: 1500,
};

function parseIncomingPayload(raw: unknown): P2PMessage | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as P2PMessage;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object' && 'type' in raw) {
    return raw as P2PMessage;
  }
  return null;
}

function compactFloats(value: unknown): unknown {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    return Number.isInteger(value) ? value : Math.round(value * 100) / 100;
  }
  if (Array.isArray(value)) {
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) {
      out[i] = compactFloats(value[i]);
    }
    return out;
  }
  if (value && typeof value === 'object') {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k in src) {
      if (Object.prototype.hasOwnProperty.call(src, k)) {
        const v = src[k];
        if (v !== undefined) {
          out[k] = compactFloats(v);
        }
      }
    }
    return out;
  }
  return value;
}

const DISCRETE_INPUT_KEYS = new Set([
  'action',
  'cheatCode',
  'spawnVehicle',
  'weapon',
  'fire',
  'shoot',
  'enterExit',
  'toggleVehicle',
  'command',
  'bribeChoice',
  'haggleChoice',
  'interact',
  'jump',
  'roll',
  'dash',
  'honk',
  'bomb',
  'raid',
  'pass',
  'bank',
  'steal',
  'ready',
  'respawn',
  'vehicleAction',
  'switchWeapon',
  'missile',
  'throwGrenade',
  'placeGloo',
  'startRace',
  'punch',
  'repairVehicle',
  'type',
]);

function hasDiscreteInputEvent(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return true;
  const rec = payload as Record<string, unknown>;
  for (const key in rec) {
    if (!Object.prototype.hasOwnProperty.call(rec, key)) continue;
    if (DISCRETE_INPUT_KEYS.has(key)) {
      const v = rec[key];
      if (v !== undefined && v !== false && v !== null && v !== '' && v !== 0) {
        return true;
      }
    }
  }
  return false;
}

export class LocalMultiplayerController {
  public readonly localId: string;
  public role: 'none' | 'host' | 'guest' = 'none';
  public room: RoomState | null = null;
  public localAvatar: CharacterProfile;

  private callbacks: ControllerCallbacks;
  private roomChannel: BroadcastChannel | null = null;
  private discoveryChannel: BroadcastChannel | null = null;
  private discoveryTimer: ReturnType<typeof setInterval> | null = null;
  private lanRegistryTimer: ReturnType<typeof setInterval> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  // Host-side transports (PeerJS WiFi room code + manual WebRTC QR + BroadcastChannel)
  private hostPeer: Peer | null = null;
  private peers = new Map<string, ConnectedPeerLink>();
  private pendingFastConns = new Map<string, DataConnection>();
  private pendingInvites = new Map<string, PendingHostInvite>();
  private sessionNonce = 0;

  // Guest-side transport references
  private guestPeer: Peer | null = null;
  private guestPeerConn: DataConnection | null = null;
  private guestFastPeerConn: DataConnection | null = null;
  private guestWebRtcSession: GuestAnswerSession | null = null;
  private guestDataChannel: RTCDataChannel | null = null;
  private guestFastDataChannel: RTCDataChannel | null = null;
  private guestPc: RTCPeerConnection | null = null;

  private inputSeq = 0;
  private sentCount = 0;
  private receivedCount = 0;
  private lastStatsEmitAt = 0;
  private lastGameStateTick = -1;
  private lastSentInputKey = '';
  private lastSentInputAt = 0;
  private lastLobbyPingEmitAt = 0;

  // Human-only Chat + Chunked Voice
  private chatHistory: ChatMessage[] = [];
  private seenChatIds = new Set<string>();
  private chatListeners = new Set<(msg: ChatMessage, history: ChatMessage[]) => void>();
  private voiceBuffers = new Map<string, VoiceAssemblyBuffer>();

  // Left-side Borderless Activity Log
  private activityLogs: ActivityLogEntry[] = [];
  private seenLogIds = new Set<string>();
  private activityListeners = new Set<(logs: ActivityLogEntry[]) => void>();

  // Host Anti-Cheat Telemetry
  private telemetry = new Map<string, PlayerTelemetry>();
  private antiCheatListeners = new Set<(report: AntiCheatReport) => void>();

  // Multiplayer Horn Events & Shared 3D Player Name Visibility
  private hornListeners = new Set<(horn: HornEventPayload) => void>();
  private showPlayerNames = true;
  private showNamesListeners = new Set<(visible: boolean) => void>();
  private migrating = false;

  private cleanupUnload: (() => void) | null = null;

  constructor(callbacks: ControllerCallbacks = {}) {
    this.localId = makeId('p');
    this.callbacks = callbacks;
    this.localAvatar = loadCharacterProfile();
  }

  public getPeerCount(): number {
    return this.peers.size;
  }

  /**
   * Adaptive high-frequency sync interval for fluid low-latency WebRTC LAN play.
   */
  public getRecommendedSyncIntervalMs(): number {
    const count = this.peers.size;
    if (count <= 2) return 25;
    if (count <= 5) return 33;
    return 45;
  }

  private bindUnloadLeave() {
    if (typeof window === 'undefined' || this.cleanupUnload) return;
    const onUnload = () => {
      if (this.role === 'guest') {
        try {
          this.sendLeaveSignal();
        } catch {
          // Ignore unload send failure
        }
      } else if (this.role === 'host' && this.room) {
        this.triggerHostMigrationBeforeLeave();
        this.unregisterLanRoom(this.room.roomCode);
      }
    };
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    this.cleanupUnload = () => {
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
      this.cleanupUnload = null;
    };
  }

  private publishLanRoom() {
    if (typeof window === 'undefined' || this.role !== 'host' || !this.room) return;
    const roomsApi = process.env.NEXT_PUBLIC_ROOMS_API?.trim();
    if (!roomsApi) return;
    const payload = {
      roomCode: this.room.roomCode,
      hostName: this.room.hostName,
      gameId: this.room.gameId,
      playerCount: this.room.players.length,
      maxPlayers: this.room.maxPlayers,
      phase: this.room.phase,
    };
    void fetch(roomsApi, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {
      // Ignore offline/network error — BroadcastChannel & QR still work
    });
  }

  private unregisterLanRoom(roomCode: string) {
    if (typeof window === 'undefined' || !roomCode) return;
    const roomsApi = process.env.NEXT_PUBLIC_ROOMS_API?.trim();
    if (!roomsApi) return;
    try {
      const sep = roomsApi.includes('?') ? '&' : '?';
      void fetch(`${roomsApi}${sep}code=${encodeURIComponent(roomCode)}`, {
        method: 'DELETE',
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Ignore
    }
  }

  private sendLeaveSignal() {
    const leaveMsg: P2PMessage = { type: 'LEAVE', playerId: this.localId };
    try {
      if (this.guestPeerConn && this.guestPeerConn.open) {
        this.guestPeerConn.send(leaveMsg);
      }
    } catch {
      // Ignore
    }
    try {
      if (this.guestDataChannel && this.guestDataChannel.readyState === 'open') {
        this.guestDataChannel.send(JSON.stringify(leaveMsg));
      }
    } catch {
      // Ignore
    }
    try {
      this.roomChannel?.postMessage(leaveMsg);
    } catch {
      // Ignore
    }
  }

  public setCallbacks(callbacks: ControllerCallbacks) {
    this.callbacks = callbacks;
  }

  public setGamePlayCallbacks(
    gameCallbacks: Pick<ControllerCallbacks, 'onGameInput' | 'onGameState'>
  ) {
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
    this.callbacks.onRoomChange?.(
      this.room ? { ...this.room, players: this.room.players.map((p) => ({ ...p })) } : null
    );
  }

  private emitPacketStatsThrottled() {
    if (!this.callbacks.onPacketStats) return;
    const now = Date.now();
    if (now - this.lastStatsEmitAt >= 1000) {
      this.lastStatsEmitAt = now;
      this.callbacks.onPacketStats({
        sentCount: this.sentCount,
        receivedCount: this.receivedCount,
      });
    }
  }

  private bumpSent() {
    this.sentCount++;
    this.emitPacketStatsThrottled();
  }

  private bumpReceived() {
    this.receivedCount++;
    this.emitPacketStatsThrottled();
  }

  // ---------------- CUSTOM CHARACTER AVATAR ----------------

  public updateLocalAvatar(avatar: CharacterProfile) {
    const clean = sanitizeCharacterProfile(avatar);
    this.localAvatar = clean;
    if (!this.room) return;
    const me = this.room.players.find((p) => p.id === this.localId);
    if (me) {
      me.avatar = clean;
      if (this.role === 'host') {
        this.syncLobby();
      } else if (this.role === 'guest') {
        this.emitRoom();
        this.sendFromGuest(
          { type: 'PLAYER_AVATAR_UPDATE', playerId: this.localId, avatar: clean },
          false
        );
      }
    }
  }

  // ---------------- LEFT BORDERLESS ACTIVITY LOG ----------------

  public getActivityLogs(): ActivityLogEntry[] {
    return [...this.activityLogs];
  }

  public subscribeActivityLog(listener: (logs: ActivityLogEntry[]) => void): () => void {
    this.activityListeners.add(listener);
    return () => {
      this.activityListeners.delete(listener);
    };
  }

  private recordActivityEntry(entry: ActivityLogEntry): boolean {
    if (!entry || !entry.id || !entry.text || this.seenLogIds.has(entry.id)) return false;
    this.seenLogIds.add(entry.id);
    if (this.seenLogIds.size > 120) {
      const oldest = this.seenLogIds.values().next().value;
      if (oldest) this.seenLogIds.delete(oldest);
    }
    this.activityLogs = [...this.activityLogs.slice(-14), entry];
    const snap = [...this.activityLogs];
    for (const cb of this.activityListeners) {
      try {
        cb(snap);
      } catch {
        // Ignore subscriber error
      }
    }
    return true;
  }

  public pushActivityLog(text: string, color?: string, broadcast = false) {
    const clean = text.trim().slice(0, 140);
    if (!clean) return;
    const entry: ActivityLogEntry = {
      id: makeId('log'),
      text: clean,
      color,
      createdAt: Date.now(),
    };
    this.recordActivityEntry(entry);
    if (broadcast && this.role === 'host') {
      this.broadcastFromHost({ type: 'ACTIVITY_LOG', entry }, true);
    }
  }

  // ---------------- PLAYER NAMES VISIBILITY & MULTIPLAYER HORN ----------------

  public getShowPlayerNames(): boolean {
    return this.showPlayerNames;
  }

  public setShowPlayerNames(visible: boolean) {
    if (this.showPlayerNames === visible) return;
    this.showPlayerNames = visible;
    for (const cb of this.showNamesListeners) {
      try {
        cb(visible);
      } catch {
        // Ignore
      }
    }
  }

  public subscribeShowPlayerNames(listener: (visible: boolean) => void): () => void {
    this.showNamesListeners.add(listener);
    return () => {
      this.showNamesListeners.delete(listener);
    };
  }

  public subscribeHorn(listener: (horn: HornEventPayload) => void): () => void {
    this.hornListeners.add(listener);
    return () => {
      this.hornListeners.delete(listener);
    };
  }

  private emitHorn(horn: HornEventPayload) {
    for (const cb of this.hornListeners) {
      try {
        cb(horn);
      } catch {
        // Ignore
      }
    }
  }

  public broadcastHorn(
    x: number,
    z: number,
    style: HornEventPayload['style'] = 'car'
  ) {
    if (!this.room) return;
    const horn: HornEventPayload = {
      playerId: this.localId,
      x: Math.round(x * 10) / 10,
      z: Math.round(z * 10) / 10,
      style,
      ts: Date.now(),
    };
    if (this.role === 'host') {
      this.broadcastFromHost({ type: 'HORN_EVENT', horn }, true);
    } else if (this.role === 'guest') {
      this.sendFromGuest({ type: 'HORN_EVENT', horn }, false);
    }
  }

  // ---------------- ROOM MODE, SETTINGS & DEMOCRATIC FLOW ----------------

  public setRoomMode(roomMode: RoomMode) {
    if (this.role !== 'host' || !this.room) return;
    this.room.roomMode = roomMode;
    if (roomMode === 'self') {
      this.room.pendingRequests = [];
      this.room.startProposal = null;
    }
    this.broadcastFromHost({ type: 'ROOM_MODE_UPDATE', roomMode }, true);
    this.syncLobby();
  }

  public updateRoomSettings(patch: Partial<RoomSettings>) {
    if (this.role !== 'host' || !this.room) return;
    this.room.settings = {
      ...DEFAULT_ROOM_SETTINGS,
      ...(this.room.settings || {}),
      ...patch,
    };
    this.broadcastFromHost({ type: 'ROOM_SETTINGS_UPDATE', settings: patch }, true);
    this.syncLobby();
  }

  public sendDemocraticRequest(
    kind: PendingRoomRequest['kind'],
    label: string,
    extra?: { gameId?: string; settings?: Partial<RoomSettings> }
  ): boolean {
    if (!this.room || this.room.roomMode !== 'democratic' || this.role !== 'guest') return false;
    const me = this.room.players.find((p) => p.id === this.localId);
    if (!me) return false;
    const request: PendingRoomRequest = {
      id: makeId('req'),
      fromId: me.id,
      fromName: me.name,
      kind,
      label: label.slice(0, 64),
      gameId: extra?.gameId,
      settings: extra?.settings,
      createdAt: Date.now(),
    };
    this.sendFromGuest({ type: 'DEMOCRATIC_REQUEST', request }, false);
    return true;
  }

  public resolveDemocraticRequest(requestId: string, accept: boolean) {
    if (this.role !== 'host' || !this.room) return;
    const list = this.room.pendingRequests || [];
    const req = list.find((r) => r.id === requestId);
    this.room.pendingRequests = list.filter((r) => r.id !== requestId);
    if (req && accept) {
      if (req.kind === 'game_select' && req.gameId) {
        this.room.gameId = req.gameId;
        this.broadcastFromHost({ type: 'GAME_SELECT', gameId: req.gameId });
      } else if (req.kind === 'settings' && req.settings) {
        this.room.settings = { ...this.room.settings, ...req.settings };
      } else if (req.kind === 'play_again') {
        const nextSeed = Math.floor(1000 + Math.random() * 900_000);
        this.startGame(nextSeed);
        return;
      }
      this.pushActivityLog(`Host accepted ${req.fromName}'s request`, '#34D399', true);
    }
    this.syncLobby();
  }

  public proposeStartGame(seed = Math.floor(Math.random() * 1_000_000)): boolean {
    if (this.role !== 'host' || !this.room) return false;
    const humanGuests = this.room.players.filter(
      (p) => p.id !== this.localId && p.kind !== 'bot'
    );
    if (this.room.roomMode === 'self' || humanGuests.length === 0) {
      this.room.startProposal = null;
      this.startGame(seed);
      return true;
    }
    const votes: Record<string, 'pending' | 'accepted' | 'declined'> = {
      [this.localId]: 'accepted',
    };
    for (const g of humanGuests) {
      votes[g.id] = 'pending';
    }
    const proposal: StartProposalState = {
      proposalId: makeId('prop'),
      gameId: this.room.gameId,
      seed,
      votes,
      createdAt: Date.now(),
    };
    this.room.startProposal = proposal;
    this.broadcastFromHost({ type: 'START_PROPOSAL', proposal }, true);
    this.syncLobby();
    return false;
  }

  public cancelStartProposal() {
    if (this.role !== 'host' || !this.room) return;
    this.room.startProposal = null;
    this.broadcastFromHost({ type: 'START_PROPOSAL', proposal: null }, true);
    this.syncLobby();
  }

  public voteStartProposal(proposalId: string, accepted: boolean) {
    if (!this.room) return;
    if (this.role === 'guest') {
      this.sendFromGuest(
        {
          type: 'START_VOTE',
          proposalId,
          playerId: this.localId,
          accepted,
        },
        false
      );
      if (this.room.startProposal && this.room.startProposal.proposalId === proposalId) {
        this.room.startProposal = {
          ...this.room.startProposal,
          votes: {
            ...this.room.startProposal.votes,
            [this.localId]: accepted ? 'accepted' : 'declined',
          },
        };
        this.emitRoom();
      }
    }
  }

  // ---------------- AUTOMATIC HOST MIGRATION (LOTTERY IN MS) ----------------

  private buildMigratedRoom(leavingHostId: string, baseRoom: RoomState): {
    winner: PlayerInfo;
    migratedRoom: RoomState;
  } | null {
    const candidates = baseRoom.players
      .filter((p) => p.id !== leavingHostId && p.kind !== 'bot')
      .sort((a, b) => a.slot - b.slot);
    if (candidates.length === 0) return null;

    const winnerIdx = deterministicLotteryIndex(
      `${baseRoom.roomCode}:${leavingHostId}:${baseRoom.seed}`,
      candidates.length
    );
    const winner = candidates[winnerIdx];
    const remainingPlayers: PlayerInfo[] = baseRoom.players
      .filter((p) => p.id !== leavingHostId)
      .map((p) =>
        p.id === winner.id
          ? { ...p, kind: 'host', ready: true, connected: true, pingMs: 0 }
          : { ...p }
      );

    const migratedRoom: RoomState = {
      ...baseRoom,
      hostId: winner.id,
      hostName: winner.name,
      players: remainingPlayers,
      startProposal: null,
    };
    return { winner, migratedRoom };
  }

  private triggerHostMigrationBeforeLeave(): boolean {
    if (this.role !== 'host' || !this.room) return false;
    const plan = this.buildMigratedRoom(this.localId, this.room);
    if (!plan) return false;
    try {
      this.broadcastFromHost(
        {
          type: 'HOST_MIGRATE',
          newHostId: plan.winner.id,
          room: plan.migratedRoom,
        },
        true
      );
      return true;
    } catch {
      return false;
    }
  }

  private handleAutomaticHostMigration(
    migratedRoomOverride?: RoomState,
    explicitWinnerId?: string
  ): boolean {
    if (this.migrating || this.role !== 'guest' || !this.room) return false;
    const currentRoom = this.room;
    const plan = migratedRoomOverride
      ? {
          winner:
            migratedRoomOverride.players.find(
              (p) => p.id === (explicitWinnerId || migratedRoomOverride.hostId)
            ) || migratedRoomOverride.players[0],
          migratedRoom: migratedRoomOverride,
        }
      : this.buildMigratedRoom(currentRoom.hostId, currentRoom);

    if (!plan || !plan.winner) return false;

    this.migrating = true;
    const { winner, migratedRoom } = plan;

    // Tear down stale guest sockets without clearing room/chat/game state
    try {
      this.guestFastPeerConn?.close();
      this.guestPeerConn?.close();
      this.guestPeer?.destroy();
      this.guestFastDataChannel?.close();
      this.guestDataChannel?.close();
      this.guestPc?.close();
    } catch {
      // Ignore
    }
    this.guestFastPeerConn = null;
    this.guestPeerConn = null;
    this.guestPeer = null;
    this.guestFastDataChannel = null;
    this.guestDataChannel = null;
    this.guestPc = null;
    this.guestWebRtcSession = null;

    if (winner.id === this.localId) {
      // Instant millisecond promotion to Host! Game stays live without interruption.
      const nonce = ++this.sessionNonce;
      this.role = 'host';
      this.room = {
        ...migratedRoom,
        hostId: this.localId,
        hostName: winner.name,
        wifiStatus: 'connecting',
      };
      this.closeBroadcastChannelsOnly();
      this.openHostBroadcastChannels(migratedRoom.roomCode);
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.startHostHeartbeat();
      this.publishLanRoom();
      this.emitRoom();
      this.pushActivityLog(
        `Host left — ${winner.name} elected new Host!`,
        '#F59E0B',
        true
      );

      // Re-open PeerJS under same room code after brief release delay so peers reconnect seamlessly
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          if (this.sessionNonce === nonce && this.role === 'host' && this.room) {
            void this.openHostPeerJs(this.room.roomCode, nonce, false, 0);
          }
        }, 280);
      }
      this.migrating = false;
      return true;
    }

    // Another human player won the lottery — stay in the match & silently reconnect to new Host!
    this.room = { ...migratedRoom };
    this.emitRoom();
    this.pushActivityLog(
      `Host migrated to ${winner.name} — reconnecting...`,
      '#38BDF8',
      false
    );
    const code = migratedRoom.roomCode;
    const myName =
      migratedRoom.players.find((p) => p.id === this.localId)?.name || 'Player';
    const nonce = ++this.sessionNonce;

    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (this.sessionNonce !== nonce) return;
        void this.reconnectGuestAfterMigration(code, myName, nonce);
      }, 450);
    }
    this.migrating = false;
    return true;
  }

  private async reconnectGuestAfterMigration(
    roomCode: string,
    playerName: string,
    nonce: number
  ) {
    if (this.sessionNonce !== nonce || this.role !== 'guest') return;
    // Try BroadcastChannel first (same browser/tabs)
    if (typeof BroadcastChannel !== 'undefined' && this.roomChannel) {
      try {
        this.roomChannel.postMessage({
          type: 'JOIN_REQUEST',
          playerId: this.localId,
          name: playerName,
          transport: 'broadcast',
          avatar: this.localAvatar,
        });
      } catch {
        // Ignore
      }
    }
    // Also reconnect PeerJS to new host claiming the roomCode
    try {
      const { default: PeerCtor } = await import('peerjs');
      if (this.sessionNonce !== nonce || this.role !== 'guest') return;
      const peer = new PeerCtor({ debug: 0, config: PEER_ICE_CONFIG });
      this.guestPeer = peer;
      const targetPeerId = peerIdForRoom(roomCode);
      peer.on('open', () => {
        if (this.sessionNonce !== nonce || this.role !== 'guest') return;
        const conn = peer.connect(targetPeerId, { reliable: true, serialization: 'json' });
        this.guestPeerConn = conn;
        conn.on('open', () => {
          conn.send({
            type: 'JOIN_REQUEST',
            playerId: this.localId,
            name: playerName,
            transport: 'webrtc',
            avatar: this.localAvatar,
          });
        });
        conn.on('data', (raw) => {
          const msg = parseIncomingPayload(raw);
          if (!msg) return;
          if (msg.type === 'JOIN_ACCEPT') {
            this.room = { ...msg.room, wifiStatus: 'ready' };
            this.emitRoom();
            return;
          }
          this.handleGuestIncomingMessage(msg);
        });
        conn.on('close', () => {
          if (this.sessionNonce !== nonce || this.role !== 'guest') return;
          if (!this.handleAutomaticHostMigration()) {
            this.callbacks.onError?.('Disconnected from Host.');
            this.disconnect();
          }
        });
      });
    } catch {
      // Keep local session alive if offline
    }
  }

  // ---------------- HOST FLOW ----------------

  public createHostRoom(
    hostName: string,
    gameId = 'open-world',
    customCode?: string,
    options?: {
      skipPeerJs?: boolean;
      avatar?: CharacterProfile;
      roomMode?: RoomMode;
      settings?: Partial<RoomSettings>;
    }
  ): RoomState {
    this.disconnect();

    const cleanName = hostName.trim() || 'Host';
    const roomCode = (customCode || makeRoomCode()).trim().toUpperCase();
    this.role = 'host';
    const nonce = ++this.sessionNonce;
    const avatar = sanitizeCharacterProfile(
      options?.avatar ?? this.localAvatar,
      PLAYER_PALETTE[0].hex
    );
    this.localAvatar = avatar;

    const hostPlayer: PlayerInfo = {
      id: this.localId,
      slot: 1,
      name: cleanName,
      color: PLAYER_PALETTE[0].hex,
      kind: 'host',
      ready: true,
      connected: true,
      pingMs: 0,
      avatar,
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
      wifiStatus: options?.skipPeerJs ? 'offline' : 'connecting',
      roomMode: options?.roomMode || 'democratic',
      settings: {
        ...DEFAULT_ROOM_SETTINGS,
        ...(options?.settings || {}),
      },
      pendingRequests: [],
      startProposal: null,
    };

    this.bindUnloadLeave();
    this.openHostBroadcastChannels(roomCode);
    this.startHostHeartbeat();
    this.publishLanRoom();
    this.lanRegistryTimer = setInterval(() => this.publishLanRoom(), 4500);
    this.emitRoom();

    if (!options?.skipPeerJs && typeof window !== 'undefined') {
      void this.openHostPeerJs(roomCode, nonce, !customCode, 0);
    }

    return this.room;
  }

  private async openHostPeerJs(
    roomCode: string,
    nonce: number,
    allowCodeRetry: boolean,
    attempt: number
  ) {
    try {
      const { default: PeerCtor } = await import('peerjs');
      if (this.sessionNonce !== nonce || this.role !== 'host' || !this.room) return;

      if (this.hostPeer) {
        try {
          this.hostPeer.destroy();
        } catch {
          // Ignore
        }
        this.hostPeer = null;
      }

      const peer = new PeerCtor(peerIdForRoom(roomCode), {
        debug: 0,
        config: PEER_ICE_CONFIG,
      });
      this.hostPeer = peer;

      peer.on('open', () => {
        if (this.sessionNonce !== nonce || !this.room) return;
        this.room.wifiStatus = 'ready';
        this.publishLanRoom();
        this.emitRoom();
      });

      peer.on('connection', (conn) => {
        if (this.sessionNonce !== nonce || this.role !== 'host') {
          conn.close();
          return;
        }
        const meta = (conn.metadata || {}) as { fast?: boolean; playerId?: string };
        if (conn.label === 'lanplay-fast' || meta.fast) {
          this.attachHostFastPeerConnection(conn, meta.playerId);
          return;
        }
        this.attachHostPeerConnection(conn);
      });

      peer.on('disconnected', () => {
        if (this.sessionNonce !== nonce || this.role !== 'host') return;
        if (!peer.destroyed) {
          try {
            peer.reconnect();
          } catch {
            // Ignore reconnect failure
          }
        }
      });

      peer.on('error', (err: { type?: string }) => {
        if (this.sessionNonce !== nonce || !this.room) return;
        if (err?.type === 'unavailable-id' && allowCodeRetry && attempt < 3) {
          const prevCode = this.room.roomCode;
          const freshCode = makeRoomCode();
          this.unregisterLanRoom(prevCode);
          this.room.roomCode = freshCode;
          this.room.wifiStatus = 'connecting';
          this.closeBroadcastChannelsOnly();
          this.openHostBroadcastChannels(freshCode);
          this.publishLanRoom();
          this.emitRoom();
          void this.openHostPeerJs(freshCode, nonce, true, attempt + 1);
          return;
        }
        if (
          err?.type === 'network' ||
          err?.type === 'server-error' ||
          err?.type === 'socket-error' ||
          err?.type === 'socket-closed'
        ) {
          this.room.wifiStatus = 'offline';
          this.emitRoom();
        }
      });
    } catch {
      if (this.sessionNonce === nonce && this.room) {
        this.room.wifiStatus = 'offline';
        this.emitRoom();
      }
    }
  }

  private attachHostPeerConnection(conn: DataConnection) {
    let boundPlayerId: string | null = null;
    let disconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanupNow = () => {
      if (disconnectTimer) {
        clearTimeout(disconnectTimer);
        disconnectTimer = null;
      }
      if (boundPlayerId) {
        const pid = boundPlayerId;
        boundPlayerId = null;
        const activePeer = this.peers.get(pid);
        if (!activePeer || !activePeer.peerConn || activePeer.peerConn === conn) {
          this.removePlayer(pid, false);
        }
      }
    };

    const scheduleCleanupIfStillClosed = () => {
      if (disconnectTimer) clearTimeout(disconnectTimer);
      disconnectTimer = setTimeout(() => {
        if (!conn.open) {
          cleanupNow();
        }
      }, 4500);
    };

    conn.on('data', (raw) => {
      if (disconnectTimer) {
        clearTimeout(disconnectTimer);
        disconnectTimer = null;
      }
      const msg = parseIncomingPayload(raw);
      if (!msg) return;
      if (msg.type === 'JOIN_REQUEST') {
        const added = this.registerRemotePlayer(
          msg.playerId,
          msg.name,
          'webrtc',
          undefined,
          undefined,
          conn,
          undefined,
          msg.avatar
        );
        if (added) {
          boundPlayerId = added.id;
        }
      } else if (msg.type === 'LEAVE') {
        if (boundPlayerId === msg.playerId) {
          boundPlayerId = null;
        }
        if (disconnectTimer) {
          clearTimeout(disconnectTimer);
          disconnectTimer = null;
        }
        this.removePlayer(msg.playerId, false);
      } else {
        if (boundPlayerId) {
          const peer = this.peers.get(boundPlayerId);
          if (peer) peer.lastPongAt = Date.now();
        }
        this.handleHostIncomingMessage(msg, 'webrtc', undefined, undefined, conn);
      }
    });

    conn.on('close', scheduleCleanupIfStillClosed);
    conn.on('error', () => {
      if (!conn.open) {
        scheduleCleanupIfStillClosed();
      }
    });
  }

  private attachHostFastPeerConnection(conn: DataConnection, metaPlayerId?: string) {
    let boundId = metaPlayerId || '';
    const bindToPeer = (pid: string) => {
      if (!pid) return;
      boundId = pid;
      const existing = this.peers.get(pid);
      if (existing) {
        existing.fastPeerConn = conn;
        this.pendingFastConns.delete(pid);
      } else {
        this.pendingFastConns.set(pid, conn);
      }
    };

    if (boundId) {
      bindToPeer(boundId);
    }

    conn.on('open', () => {
      if (boundId) bindToPeer(boundId);
    });

    conn.on('data', (raw) => {
      const msg = parseIncomingPayload(raw);
      if (!msg) return;
      if (msg.type === 'FAST_HELLO') {
        bindToPeer(msg.playerId);
        return;
      }
      if (msg.type === 'GAME_INPUT' || msg.type === 'PING' || msg.type === 'PONG') {
        const msgSenderId =
          msg.type === 'GAME_INPUT' ? msg.playerId : msg.senderId;
        if (!boundId && msgSenderId) {
          bindToPeer(msgSenderId);
        } else if (boundId) {
          const existing = this.peers.get(boundId);
          if (existing && existing.fastPeerConn !== conn) {
            existing.fastPeerConn = conn;
          }
        }
        this.handleHostIncomingMessage(msg, 'webrtc');
      }
    });

    conn.on('close', () => {
      if (boundId) {
        if (this.pendingFastConns.get(boundId) === conn) {
          this.pendingFastConns.delete(boundId);
        }
        const existing = this.peers.get(boundId);
        if (existing && existing.fastPeerConn === conn) {
          existing.fastPeerConn = undefined;
        }
      }
    });
  }

  private closeBroadcastChannelsOnly() {
    if (this.discoveryTimer) {
      clearInterval(this.discoveryTimer);
      this.discoveryTimer = null;
    }
    this.roomChannel?.close();
    this.roomChannel = null;
    this.discoveryChannel?.close();
    this.discoveryChannel = null;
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
        sameLan: true,
      };
      this.discoveryChannel?.postMessage(summary);
    };
    this.discoveryChannel.onmessage = (ev: MessageEvent<{ type?: string }>) => {
      if (ev.data?.type === 'DISCOVERY_PROBE') {
        announce();
      }
    };

    announce();
    this.discoveryTimer = setInterval(announce, 1800);
  }

  private startHostHeartbeat() {
    this.pingTimer = setInterval(() => {
      if (this.role !== 'host' || !this.room) return;
      const now = Date.now();
      // Instant cleanup of disconnected / unresponsive peers (no ghost players left behind)
      const staleIds: string[] = [];
      for (const [pid, link] of this.peers.entries()) {
        const dcDead =
          link.dc &&
          (link.dc.readyState === 'closed' || link.dc.readyState === 'closing') &&
          now - link.lastPongAt > 6000;
        const peerDead = link.peerConn && !link.peerConn.open && now - link.lastPongAt > 6000;
        const pcDead =
          link.pc &&
          (link.pc.iceConnectionState === 'failed' ||
            link.pc.iceConnectionState === 'closed' ||
            link.pc.connectionState === 'failed' ||
            link.pc.connectionState === 'closed') &&
          now - link.lastPongAt > 6000;
        const timedOut = now - link.lastPongAt > 15000;
        if (dcDead || peerDead || pcDead || timedOut) {
          staleIds.push(pid);
        }
      }
      for (const pid of staleIds) {
        this.removePlayer(pid, false);
      }

      // 5 Hz (200ms) ultra-light PING over the unordered fast channel
      this.broadcastFromHost({
        type: 'PING',
        ts: now,
        senderId: this.localId,
      });
    }, 200);
  }

  public async createWebRtcInvite(options?: WebRtcGatherOptions): Promise<{
    inviteId: string;
    offerToken: string;
    sdp: string;
  }> {
    if (this.role !== 'host' || !this.room) {
      throw new Error('Create a room before generating Offline QR invites.');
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

    const { channel, fastChannel, guestName } = await finalizeHostWithAnswer(invite, answerToken);
    this.pendingInvites.delete(inviteId);

    return new Promise<PlayerInfo>((resolve, reject) => {
      let resolved = false;

      const onJoinRegistered = (player: PlayerInfo) => {
        if (!resolved) {
          resolved = true;
          resolve(player);
        }
      };

      fastChannel.onmessage = (ev: MessageEvent<string>) => {
        const msg = parseIncomingPayload(ev.data);
        if (!msg) return;
        if (msg.type === 'GAME_INPUT' || msg.type === 'PING' || msg.type === 'PONG') {
          this.handleHostIncomingMessage(msg, 'webrtc', channel, invite.pc);
        }
      };

      channel.onmessage = (ev: MessageEvent<string>) => {
        const msg = parseIncomingPayload(ev.data);
        if (!msg) return;
        if (msg.type === 'JOIN_REQUEST') {
          const added = this.registerRemotePlayer(
            msg.playerId,
            msg.name || guestName,
            'webrtc',
            channel,
            invite.pc,
            undefined,
            fastChannel,
            msg.avatar
          );
          if (added) onJoinRegistered(added);
        } else {
          this.handleHostIncomingMessage(msg, 'webrtc', channel, invite.pc);
        }
      };

      channel.onclose = () => {
        setTimeout(() => {
          if (channel.readyState === 'open') return;
          for (const [pid, link] of this.peers.entries()) {
            if (link.dc === channel) {
              this.removePlayer(pid, false);
              break;
            }
          }
        }, 3500);
      };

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
    pc?: RTCPeerConnection,
    peerConn?: DataConnection,
    fastDc?: RTCDataChannel,
    avatar?: CharacterProfile
  ): PlayerInfo | null {
    if (!this.room) return null;

    // Idempotent check
    const existing = this.room.players.find((p) => p.id === playerId);
    if (existing) {
      existing.connected = true;
      if (avatar) {
        existing.avatar = sanitizeCharacterProfile(avatar, existing.color);
      }
      const prevLink = this.peers.get(playerId);
      const pendingFast = this.pendingFastConns.get(playerId);
      if (pendingFast) this.pendingFastConns.delete(playerId);
      this.peers.set(playerId, {
        playerId,
        transport,
        dc,
        fastDc: fastDc || prevLink?.fastDc,
        pc,
        peerConn,
        fastPeerConn: pendingFast || prevLink?.fastPeerConn,
        lastPongAt: Date.now(),
      });
      this.sendToTarget(playerId, { type: 'JOIN_ACCEPT', slot: existing.slot, room: this.room });
      if (this.room.phase === 'PLAYING') {
        this.sendToTarget(playerId, {
          type: 'GAME_START',
          gameId: this.room.gameId,
          seed: this.room.seed,
        });
      }
      this.syncLobby();
      return existing;
    }

    const sendReject = (reason: string) => {
      const rejectMsg: P2PMessage = { type: 'JOIN_REJECT', reason };
      if (peerConn && peerConn.open) {
        peerConn.send(rejectMsg);
      } else if (dc && dc.readyState === 'open') {
        dc.send(JSON.stringify(rejectMsg));
      } else {
        this.roomChannel?.postMessage(rejectMsg);
      }
    };

    const slot = this.getNextAvailableSlot();
    if (!slot) {
      sendReject(`Room is full (${MAX_PLAYERS}/${MAX_PLAYERS} players).`);
      return null;
    }

    const palette = PLAYER_PALETTE[slot - 1] || PLAYER_PALETTE[0];
    const isMatchLive = this.room.phase === 'PLAYING';
    const player: PlayerInfo = {
      id: playerId,
      slot,
      name: name.trim().slice(0, 18) || `Player ${slot}`,
      color: palette.hex,
      kind: transport,
      // Auto-ready if joining directly into a live in-progress match!
      ready: isMatchLive,
      connected: true,
      pingMs: transport === 'broadcast' ? 1 : 6,
      avatar: sanitizeCharacterProfile(avatar, palette.hex),
    };

    this.room.players.push(player);
    this.room.players.sort((a, b) => a.slot - b.slot);

    const prevLink = this.peers.get(playerId);
    const pendingFast = this.pendingFastConns.get(playerId);
    if (pendingFast) this.pendingFastConns.delete(playerId);
    this.peers.set(playerId, {
      playerId,
      transport,
      dc,
      fastDc: fastDc || prevLink?.fastDc,
      pc,
      peerConn,
      fastPeerConn: pendingFast || prevLink?.fastPeerConn,
      lastPongAt: Date.now(),
    });

    this.sendToTarget(playerId, {
      type: 'JOIN_ACCEPT',
      slot,
      room: this.room,
    });

    // Live Join-in-Progress: drop guest straight into the running match without returning anyone to lobby!
    if (isMatchLive) {
      this.sendToTarget(playerId, {
        type: 'GAME_START',
        gameId: this.room.gameId,
        seed: this.room.seed,
      });
      this.pushActivityLog(`${player.name} joined the match`, player.color, true);
    }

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
      avatar: makeBotCharacterProfile(slot, palette.hex),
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

  public removePlayer(playerId: string, kickedByHost = true) {
    if (this.role !== 'host' || !this.room) return;
    if (playerId === this.localId) return;

    const target = this.room.players.find((p) => p.id === playerId);
    const peer = this.peers.get(playerId);

    if (kickedByHost && peer) {
      try {
        this.sendToTarget(playerId, {
          type: 'KICKED',
          reason: 'You were kicked from the room by the Host.',
        });
      } catch {
        // Ignore send errors
      }
    }

    this.peers.delete(playerId);
    this.telemetry.delete(playerId);
    this.room.players = this.room.players.filter((p) => p.id !== playerId);

    if (target && this.room.phase === 'PLAYING') {
      this.pushActivityLog(
        kickedByHost
          ? `${target.name} was kicked by Host`
          : `${target.name} left the match`,
        '#F87171',
        true
      );
    }

    this.syncLobby();

    if (peer) {
      const closePeer = () => {
        try {
          peer.fastPeerConn?.close();
          peer.peerConn?.close();
          peer.fastDc?.close();
          peer.dc?.close();
          peer.pc?.close();
        } catch {
          // Ignore
        }
      };
      if (kickedByHost && typeof window !== 'undefined') {
        window.setTimeout(closePeer, 100);
      } else {
        closePeer();
      }
    }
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
    this.telemetry.clear();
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
    for (const p of this.room.players) {
      if (p.kind !== 'host' && p.kind !== 'bot') {
        p.ready = false;
      }
    }
    this.syncLobby();
    this.broadcastFromHost({ type: 'GAME_RETURN_LOBBY' });
    this.callbacks.onReturnLobby?.();
  }

  public broadcastGameState(
    tick: number,
    payload: unknown,
    options?: { reliable?: boolean }
  ) {
    if (this.role !== 'host' || !this.room) return;
    if (this.peers.size === 0) return;
    this.broadcastFromHost(
      {
        type: 'GAME_STATE',
        tick,
        payload: compactFloats(payload),
      },
      Boolean(options?.reliable)
    );
  }

  private syncLobby() {
    if (!this.room) return;
    this.emitRoom();
    this.publishLanRoom();
    this.broadcastFromHost({
      type: 'LOBBY_SYNC',
      room: this.room,
    });
  }

  private sendToTarget(playerId: string, msg: P2PMessage, preferFast = false) {
    const peer = this.peers.get(playerId);
    if (!peer) return;
    this.bumpSent();
    if (preferFast && peer.fastPeerConn && peer.fastPeerConn.open) {
      const fastDc = (peer.fastPeerConn as unknown as { dataChannel?: RTCDataChannel })
        .dataChannel;
      if (!this.isChannelCongested(fastDc, true)) {
        peer.fastPeerConn.send(msg);
        return;
      }
    }
    if (preferFast && peer.transport === 'webrtc' && peer.fastDc && peer.fastDc.readyState === 'open') {
      if (!this.isChannelCongested(peer.fastDc, true)) {
        peer.fastDc.send(JSON.stringify(msg));
        return;
      }
    }
    if (peer.peerConn) {
      if (peer.peerConn.open) {
        peer.peerConn.send(msg);
      } else {
        const pc = peer.peerConn;
        pc.once('open', () => {
          if (pc.open) pc.send(msg);
        });
      }
    } else if (peer.transport === 'webrtc' && peer.dc && peer.dc.readyState === 'open') {
      peer.dc.send(JSON.stringify(msg));
    } else if (peer.transport === 'broadcast') {
      this.roomChannel?.postMessage(msg);
    }
  }

  private isChannelCongested(dc?: RTCDataChannel, isDroppable = false): boolean {
    if (!isDroppable || !dc) return false;
    return dc.bufferedAmount > 16384;
  }

  private broadcastFromHost(msg: P2PMessage, forceReliable = false, excludePlayerId?: string) {
    let sentBroadcast = false;
    const isDroppable = (!forceReliable && msg.type === 'GAME_STATE') || msg.type === 'PING';
    let serialized: string | null = null;
    const getSerialized = () => {
      if (serialized === null) serialized = JSON.stringify(msg);
      return serialized;
    };
    let preferFast = (msg.type === 'GAME_STATE' || msg.type === 'PING') && !forceReliable;
    if (preferFast && this.peers.size > 0) {
      const hasWebRtcPeer = Array.from(this.peers.values()).some((p) => p.transport === 'webrtc');
      if (hasWebRtcPeer && getSerialized().length > 8500) {
        preferFast = false;
      }
    }

    for (const peer of this.peers.values()) {
      if (excludePlayerId && peer.playerId === excludePlayerId) continue;
      try {
        if (preferFast && peer.fastPeerConn && peer.fastPeerConn.open) {
          const fastDc = (peer.fastPeerConn as unknown as { dataChannel?: RTCDataChannel })
            .dataChannel;
          if (this.isChannelCongested(fastDc, true)) continue;
          peer.fastPeerConn.send(msg);
          this.bumpSent();
        } else if (peer.peerConn && peer.peerConn.open) {
          const dc = (peer.peerConn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
          if (this.isChannelCongested(dc, isDroppable)) continue;
          peer.peerConn.send(msg);
          this.bumpSent();
        } else if (
          preferFast &&
          peer.transport === 'webrtc' &&
          peer.fastDc &&
          peer.fastDc.readyState === 'open'
        ) {
          if (this.isChannelCongested(peer.fastDc, true)) continue;
          peer.fastDc.send(getSerialized());
          this.bumpSent();
        } else if (peer.transport === 'webrtc' && peer.dc && peer.dc.readyState === 'open') {
          if (this.isChannelCongested(peer.dc, isDroppable)) continue;
          peer.dc.send(getSerialized());
          this.bumpSent();
        } else if (peer.transport === 'broadcast' && !sentBroadcast) {
          this.roomChannel?.postMessage(msg);
          sentBroadcast = true;
          this.bumpSent();
        }
      } catch {
        // Drop single congested/transient send instead of tearing down active players
      }
    }
    if (
      !sentBroadcast &&
      this.roomChannel &&
      (msg.type === 'LOBBY_SYNC' ||
        msg.type === 'GAME_START' ||
        msg.type === 'GAME_RETURN_LOBBY' ||
        msg.type === 'GAME_SELECT' ||
        msg.type === 'CHAT_MESSAGE' ||
        msg.type === 'CHAT_VOICE_CHUNK' ||
        msg.type === 'ACTIVITY_LOG' ||
        msg.type === 'ANTI_CHEAT_SCAN_RES')
    ) {
      this.roomChannel.postMessage(msg);
      this.bumpSent();
    }
  }

  // ---------------- ANTI-CHEAT TELEMETRY & SCANNER ----------------

  private recordPlayerInputTelemetry(playerId: string, payload: unknown) {
    const now = Date.now();
    let rec = this.telemetry.get(playerId);
    if (!rec) {
      rec = {
        windowStartAt: now,
        windowPackets: 0,
        packetRateHz: 0,
        maxSpeed: 0,
        teleportCount: 0,
        speedViolations: 0,
        tamperedPackets: 0,
        floodWarnings: 0,
      };
      this.telemetry.set(playerId, rec);
    }

    rec.windowPackets++;
    const elapsed = now - rec.windowStartAt;
    if (elapsed >= 1000) {
      rec.packetRateHz = Math.round((rec.windowPackets * 1000) / elapsed);
      if (rec.packetRateHz > 95) {
        rec.floodWarnings++;
      }
      rec.windowStartAt = now;
      rec.windowPackets = 0;
    }

    if (payload && typeof payload === 'object') {
      const p = payload as Record<string, unknown>;
      const pose = p.clientPose as
        | { x?: number; y?: number; z?: number; vx?: number; vz?: number; speed?: number }
        | undefined;
      if (pose && typeof pose === 'object') {
        const x = Number(pose.x);
        const z = Number(pose.z);
        if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 4500 || Math.abs(z) > 4500) {
          rec.tamperedPackets++;
        } else {
          if (
            rec.lastX !== undefined &&
            rec.lastZ !== undefined &&
            rec.lastPoseAt !== undefined
          ) {
            const dtSec = Math.max(0.016, (now - rec.lastPoseAt) / 1000);
            const dist = Math.hypot(x - rec.lastX, z - rec.lastZ);
            const speed = dist / dtSec;
            if (dtSec < 0.25 && dist > 55) {
              rec.teleportCount++;
            } else if (speed > rec.maxSpeed && speed < 350) {
              rec.maxSpeed = Math.round(speed);
            }
            if (speed > 92 && dtSec < 0.5) {
              rec.speedViolations++;
            }
          }
          rec.lastX = x;
          rec.lastZ = z;
          rec.lastPoseAt = now;
        }
      }
    }
  }

  public computeAntiCheatReport(): AntiCheatReport {
    const now = Date.now();
    const roomPlayers = this.room?.players ?? [];
    const players: PlayerIntegrityStatus[] = roomPlayers.map((p) => {
      const tel = this.telemetry.get(p.id);
      const anomalies: string[] = [];
      let status: IntegrityLevel = 'CLEAN';

      if (p.kind !== 'bot' && tel) {
        if (tel.tamperedPackets > 0) {
          anomalies.push(`Invalid coordinate payload (${tel.tamperedPackets}x)`);
          status = 'SUSPICIOUS';
        }
        if (tel.teleportCount >= 3) {
          anomalies.push(`Sudden position warp detected (${tel.teleportCount}x)`);
          status = 'SUSPICIOUS';
        } else if (tel.teleportCount > 0) {
          anomalies.push(`Minor position jump (${tel.teleportCount}x)`);
          if (status === 'CLEAN') status = 'WARNING';
        }
        if (tel.speedViolations >= 4) {
          anomalies.push(`Abnormal speed spike (${tel.maxSpeed} m/s)`);
          status = 'SUSPICIOUS';
        }
        if (tel.floodWarnings >= 2) {
          anomalies.push(`High input flood (${tel.packetRateHz} pkt/s)`);
          if (status === 'CLEAN') status = 'WARNING';
        }
      }

      if (p.kind !== 'bot' && p.kind !== 'host' && p.pingMs > 380) {
        anomalies.push(`High network jitter (${p.pingMs}ms)`);
        if (status === 'CLEAN') status = 'WARNING';
      }

      return {
        playerId: p.id,
        name: p.name,
        slot: p.slot,
        color: p.color,
        kind: p.kind,
        pingMs: p.pingMs,
        packetRateHz: tel?.packetRateHz ?? 0,
        maxObservedSpeed: tel?.maxSpeed ?? 0,
        anomalies,
        status,
      };
    });

    const suspiciousCount = players.filter((p) => p.status === 'SUSPICIOUS').length;
    const warningCount = players.filter((p) => p.status === 'WARNING').length;
    const overallStatus: IntegrityLevel =
      suspiciousCount > 0 ? 'SUSPICIOUS' : warningCount > 0 ? 'WARNING' : 'CLEAN';

    const summary =
      suspiciousCount > 0
        ? `${suspiciousCount} player(s) flagged for unusual activity or modified packets.`
        : warningCount > 0
        ? `${warningCount} minor network/sync warning(s). No active hacks detected.`
        : `All ${players.length} player(s) verified clean — zero hacks or anomalies detected.`;

    return {
      scannedAt: now,
      overallStatus,
      summary,
      players,
    };
  }

  public subscribeAntiCheatReport(listener: (report: AntiCheatReport) => void): () => void {
    this.antiCheatListeners.add(listener);
    return () => {
      this.antiCheatListeners.delete(listener);
    };
  }

  private emitAntiCheatReport(report: AntiCheatReport) {
    for (const cb of this.antiCheatListeners) {
      try {
        cb(report);
      } catch {
        // Ignore
      }
    }
  }

  public requestAntiCheatScan(): AntiCheatReport | null {
    if (!this.room) return null;
    if (this.role === 'host') {
      const report = this.computeAntiCheatReport();
      this.emitAntiCheatReport(report);
      return report;
    }
    if (this.role === 'guest') {
      this.sendFromGuest({ type: 'ANTI_CHEAT_SCAN_REQ', requesterId: this.localId }, false);
    }
    return null;
  }

  // ---------------- HUMAN-ONLY CHAT & 35s CHUNKED VOICE ----------------

  public getChatHistory(): ChatMessage[] {
    return [...this.chatHistory];
  }

  public subscribeChat(listener: (msg: ChatMessage, history: ChatMessage[]) => void): () => void {
    this.chatListeners.add(listener);
    return () => {
      this.chatListeners.delete(listener);
    };
  }

  private recordChatMessage(message: ChatMessage): boolean {
    if (!message || !message.id || this.seenChatIds.has(message.id)) return false;
    this.seenChatIds.add(message.id);
    if (this.seenChatIds.size > 120) {
      const oldest = this.seenChatIds.values().next().value;
      if (oldest) this.seenChatIds.delete(oldest);
    }
    this.chatHistory = [...this.chatHistory.slice(-39), message];

    // Auto-emit plain-text left activity log for every voice message!
    if (message.kind === 'voice') {
      const dur = message.durationSec ? ` (${message.durationSec}s)` : '';
      this.pushActivityLog(`${message.senderName} sent a voice message${dur}`, message.senderColor);
    }

    const snapshot = [...this.chatHistory];
    for (const cb of this.chatListeners) {
      try {
        cb(message, snapshot);
      } catch {
        // Ignore subscriber error
      }
    }
    return true;
  }

  private sendVoiceChunksOut(
    chunks: ChatVoiceChunkPayload[],
    asHost: boolean,
    excludePlayerId?: string
  ) {
    chunks.forEach((chunk, idx) => {
      const sendNow = () => {
        if (this.role === 'none') return;
        const msg: P2PMessage = { type: 'CHAT_VOICE_CHUNK', chunk };
        if (asHost) {
          this.broadcastFromHost(msg, true, excludePlayerId);
        } else {
          this.sendFromGuest(msg, false);
        }
      };
      if (idx === 0) {
        sendNow();
      } else if (typeof window !== 'undefined') {
        window.setTimeout(sendNow, idx * 14);
      } else {
        sendNow();
      }
    });
  }

  public sendChatMessage(
    input:
      | { kind: 'text'; text: string }
      | { kind: 'voice'; audioBase64?: string; audioMime?: string; audioDataUrl?: string; durationSec: number }
  ): ChatMessage | null {
    if (!this.room || this.role === 'none') return null;
    const me = this.room.players.find((p) => p.id === this.localId);
    if (!me || me.kind === 'bot') return null;

    if (input.kind === 'text') {
      const cleanText = input.text.trim().slice(0, 260);
      if (!cleanText) return null;
      const message: ChatMessage = {
        id: makeId('msg'),
        senderId: me.id,
        senderName: me.name,
        senderColor: me.color,
        senderSlot: me.slot,
        kind: 'text',
        text: cleanText,
        createdAt: Date.now(),
      };
      this.recordChatMessage(message);
      if (this.role === 'host') {
        this.broadcastFromHost({ type: 'CHAT_MESSAGE', message }, true);
      } else if (this.role === 'guest') {
        this.sendFromGuest({ type: 'CHAT_MESSAGE', message }, false);
      }
      return message;
    }

    // Voice path: normalize into base64 + clean mime and split into 9.5KB SCTP-safe chunks
    let base64 = input.audioBase64 || '';
    let mime = input.audioMime || 'audio/webm';
    if (!base64 && input.audioDataUrl && input.audioDataUrl.includes(',')) {
      const [header, b64] = input.audioDataUrl.split(',', 2);
      base64 = b64 || '';
      const match = /^data:([^;]+)/i.exec(header);
      if (match?.[1]) mime = match[1];
    }
    if (!base64 || base64.length > MAX_VOICE_BASE64_CHARS) {
      return null;
    }

    const durationSec = Math.max(1, Math.min(40, Math.round(input.durationSec)));
    const createdAt = Date.now();
    const msgId = makeId('vox');
    const audioDataUrl = `data:${mime};base64,${base64}`;
    const message: ChatMessage = {
      id: msgId,
      senderId: me.id,
      senderName: me.name,
      senderColor: me.color,
      senderSlot: me.slot,
      kind: 'voice',
      audioDataUrl,
      audioMime: mime,
      durationSec,
      createdAt,
    };

    this.recordChatMessage(message);

    // Split into WebRTC-safe SCTP chunks (< 10KB each) so 35-second audio delivers reliably on every phone!
    const totalChunks = Math.max(1, Math.ceil(base64.length / VOICE_CHUNK_CHARS));
    const transferId = msgId;
    const chunks: ChatVoiceChunkPayload[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const slice = base64.slice(i * VOICE_CHUNK_CHARS, (i + 1) * VOICE_CHUNK_CHARS);
      chunks.push(
        i === 0
          ? {
              transferId,
              chunkIndex: 0,
              totalChunks,
              data: slice,
              id: msgId,
              senderId: me.id,
              senderName: me.name,
              senderColor: me.color,
              senderSlot: me.slot,
              audioMime: mime,
              durationSec,
              createdAt,
            }
          : {
              transferId,
              chunkIndex: i,
              totalChunks,
              data: slice,
              senderId: me.id,
            }
      );
    }

    this.sendVoiceChunksOut(chunks, this.role === 'host');
    return message;
  }

  private handleIncomingVoiceChunk(chunk: ChatVoiceChunkPayload, relayFromHost: boolean) {
    if (!chunk || !chunk.transferId || chunk.totalChunks < 1 || chunk.totalChunks > 80) return;

    // Prune stale incomplete voice buffers older than 25s
    const now = Date.now();
    for (const [tid, buf] of this.voiceBuffers.entries()) {
      if (now - buf.updatedAt > 25_000) {
        this.voiceBuffers.delete(tid);
      }
    }

    let senderName = chunk.senderName || 'Player';
    let senderColor = chunk.senderColor || '#F59E0B';
    let senderSlot = chunk.senderSlot || 1;

    if (relayFromHost && this.room) {
      const sender = this.room.players.find((p) => p.id === chunk.senderId);
      if (!sender || sender.kind === 'bot') return;
      senderName = sender.name;
      senderColor = sender.color;
      senderSlot = sender.slot;
    }

    let buf = this.voiceBuffers.get(chunk.transferId);
    if (!buf) {
      buf = {
        id: chunk.id || chunk.transferId,
        senderId: chunk.senderId,
        senderName,
        senderColor,
        senderSlot,
        audioMime: chunk.audioMime || 'audio/webm',
        durationSec: chunk.durationSec || 1,
        createdAt: chunk.createdAt || now,
        totalChunks: chunk.totalChunks,
        chunks: new Map<number, string>(),
        updatedAt: now,
      };
      this.voiceBuffers.set(chunk.transferId, buf);
    } else {
      buf.updatedAt = now;
      if (chunk.chunkIndex === 0) {
        buf.audioMime = chunk.audioMime || buf.audioMime;
        buf.durationSec = chunk.durationSec || buf.durationSec;
        buf.senderName = senderName;
        buf.senderColor = senderColor;
        buf.senderSlot = senderSlot;
      }
    }

    buf.chunks.set(chunk.chunkIndex, chunk.data);

    // Relay chunk immediately from Host to other human peers
    if (relayFromHost) {
      const sanitizedChunk: ChatVoiceChunkPayload =
        chunk.chunkIndex === 0
          ? {
              ...chunk,
              senderName,
              senderColor,
              senderSlot,
            }
          : chunk;
      this.broadcastFromHost(
        { type: 'CHAT_VOICE_CHUNK', chunk: sanitizedChunk },
        true,
        chunk.senderId
      );
    }

    if (buf.chunks.size >= buf.totalChunks) {
      const ordered: string[] = [];
      for (let i = 0; i < buf.totalChunks; i++) {
        const part = buf.chunks.get(i);
        if (part === undefined) return;
        ordered.push(part);
      }
      this.voiceBuffers.delete(chunk.transferId);
      const fullBase64 = ordered.join('');
      if (!fullBase64 || fullBase64.length > MAX_VOICE_BASE64_CHARS) return;

      const message: ChatMessage = {
        id: buf.id,
        senderId: buf.senderId,
        senderName: buf.senderName,
        senderColor: buf.senderColor,
        senderSlot: buf.senderSlot,
        kind: 'voice',
        audioDataUrl: `data:${buf.audioMime};base64,${fullBase64}`,
        audioMime: buf.audioMime,
        durationSec: buf.durationSec,
        createdAt: buf.createdAt,
      };
      this.recordChatMessage(message);
    }
  }

  private handleHostIncomingMessage(
    msg: P2PMessage,
    transport: 'webrtc' | 'broadcast',
    dc?: RTCDataChannel,
    pc?: RTCPeerConnection,
    peerConn?: DataConnection
  ) {
    if (this.role !== 'host' || !this.room) return;
    this.bumpReceived();

    switch (msg.type) {
      case 'JOIN_REQUEST': {
        this.registerRemotePlayer(
          msg.playerId,
          msg.name,
          transport,
          dc,
          pc,
          peerConn,
          undefined,
          msg.avatar
        );
        break;
      }
      case 'LEAVE': {
        this.removePlayer(msg.playerId, false);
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
      case 'PLAYER_AVATAR_UPDATE': {
        const player = this.room.players.find((p) => p.id === msg.playerId);
        if (player) {
          player.avatar = sanitizeCharacterProfile(msg.avatar, player.color);
          this.syncLobby();
        }
        break;
      }
      case 'GAME_INPUT': {
        this.recordPlayerInputTelemetry(msg.playerId, msg.payload);
        this.callbacks.onGameInput?.(msg.playerId, msg.payload, msg.seq);
        break;
      }
      case 'CHAT_MESSAGE': {
        const sender = this.room.players.find((p) => p.id === msg.message?.senderId);
        if (!sender || sender.kind === 'bot') break;
        const sanitized: ChatMessage = {
          ...msg.message,
          senderName: sender.name,
          senderColor: sender.color,
          senderSlot: sender.slot,
        };
        if (this.recordChatMessage(sanitized)) {
          this.broadcastFromHost({ type: 'CHAT_MESSAGE', message: sanitized }, true, sender.id);
        }
        break;
      }
      case 'CHAT_VOICE_CHUNK': {
        this.handleIncomingVoiceChunk(msg.chunk, true);
        break;
      }
      case 'ANTI_CHEAT_SCAN_REQ': {
        const report = this.computeAntiCheatReport();
        this.sendToTarget(msg.requesterId, { type: 'ANTI_CHEAT_SCAN_RES', report });
        break;
      }
      case 'PING': {
        this.sendToTarget(
          msg.senderId,
          {
            type: 'PONG',
            ts: msg.ts,
            senderId: this.localId,
          },
          true
        );
        break;
      }
      case 'DEMOCRATIC_REQUEST': {
        if (this.room.roomMode !== 'democratic' || !msg.request) break;
        const current = this.room.pendingRequests || [];
        const deduped = current.filter(
          (r) => !(r.fromId === msg.request.fromId && r.kind === msg.request.kind)
        );
        this.room.pendingRequests = [...deduped.slice(-5), msg.request];
        this.pushActivityLog(
          `${msg.request.fromName} requested: ${msg.request.label}`,
          '#38BDF8',
          true
        );
        this.syncLobby();
        break;
      }
      case 'START_VOTE': {
        const prop = this.room.startProposal;
        if (!prop || prop.proposalId !== msg.proposalId) break;
        prop.votes = {
          ...prop.votes,
          [msg.playerId]: msg.accepted ? 'accepted' : 'declined',
        };
        const humanGuests = this.room.players.filter(
          (p) => p.id !== this.localId && p.kind !== 'bot'
        );
        const anyDeclined = humanGuests.some((g) => prop.votes[g.id] === 'declined');
        const allAccepted = humanGuests.every((g) => prop.votes[g.id] === 'accepted');
        if (anyDeclined) {
          const decliner = this.room.players.find((p) => p.id === msg.playerId);
          this.room.startProposal = null;
          this.broadcastFromHost({ type: 'START_PROPOSAL', proposal: null }, true);
          this.pushActivityLog(
            `${decliner?.name || 'A player'} declined start`,
            '#F87171',
            true
          );
          this.syncLobby();
        } else if (allAccepted) {
          const launchSeed = prop.seed;
          this.room.startProposal = null;
          this.broadcastFromHost({ type: 'START_PROPOSAL', proposal: null }, true);
          this.startGame(launchSeed);
        } else {
          this.broadcastFromHost({ type: 'START_PROPOSAL', proposal: prop }, true);
          this.syncLobby();
        }
        break;
      }
      case 'HORN_EVENT': {
        if (msg.horn) {
          this.emitHorn(msg.horn);
          this.broadcastFromHost({ type: 'HORN_EVENT', horn: msg.horn }, true, msg.horn.playerId);
        }
        break;
      }
      case 'PONG': {
        const now = Date.now();
        const rtt = Math.max(1, now - msg.ts);
        const link = this.peers.get(msg.senderId);
        if (link) link.lastPongAt = now;
        const player = this.room.players.find((p) => p.id === msg.senderId);
        if (player) {
          player.pingMs =
            player.pingMs > 0 ? Math.round(player.pingMs * 0.65 + rtt * 0.35) : rtt;
          if (this.room.phase !== 'PLAYING' && now - this.lastLobbyPingEmitAt >= 550) {
            this.lastLobbyPingEmitAt = now;
            this.emitRoom();
          }
        }
        break;
      }
      default:
        break;
    }
  }

  // ---------------- GUEST FLOW ----------------

  public async joinRoomByCode(
    roomCode: string,
    playerName: string,
    avatar?: CharacterProfile
  ): Promise<RoomState> {
    const cleanCode = roomCode.trim().toUpperCase();
    const cleanName = playerName.trim() || 'Player';
    if (!cleanCode) {
      throw new Error('Please enter a 4-digit Room Code.');
    }
    if (avatar) {
      this.localAvatar = sanitizeCharacterProfile(avatar);
    }

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        return await this.joinBroadcastRoom(cleanCode, cleanName, 350);
      } catch (err) {
        if (err instanceof Error && err.message.includes('Room is full')) {
          throw err;
        }
      }
    }

    return this.joinPeerJsRoom(cleanCode, cleanName);
  }

  public async joinBroadcastRoom(
    roomCode: string,
    playerName: string,
    timeoutMs = 3500
  ): Promise<RoomState> {
    this.disconnect();
    if (typeof BroadcastChannel === 'undefined') {
      throw new Error('BroadcastChannel is not supported in this browser.');
    }

    const cleanCode = roomCode.trim().toUpperCase();
    const cleanName = playerName.trim() || 'Player';
    this.role = 'guest';
    this.bindUnloadLeave();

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
      }, timeoutMs);

      channel.onmessage = (ev: MessageEvent<P2PMessage>) => {
        const msg = ev.data;
        if (msg.type === 'JOIN_ACCEPT' && !settled) {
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
        avatar: this.localAvatar,
      };
      this.bumpSent();
      channel.postMessage(joinMsg);
    });
  }

  private async joinPeerJsRoom(
    roomCode: string,
    playerName: string,
    attempt = 0
  ): Promise<RoomState> {
    this.disconnect();
    this.role = 'guest';
    this.bindUnloadLeave();
    const nonce = ++this.sessionNonce;
    const targetPeerId = peerIdForRoom(roomCode);

    const { default: PeerCtor } = await import('peerjs');
    if (this.sessionNonce !== nonce) {
      throw new Error('Join cancelled.');
    }

    return new Promise<RoomState>((resolve, reject) => {
      let settled = false;
      let retryTimer: ReturnType<typeof setInterval> | null = null;
      const peer = new PeerCtor({
        debug: 0,
        config: PEER_ICE_CONFIG,
      });
      this.guestPeer = peer;

      const clearTimers = () => {
        clearTimeout(timer);
        if (retryTimer) {
          clearInterval(retryTimer);
          retryTimer = null;
        }
      };

      const fail = (message: string) => {
        if (settled) return;
        settled = true;
        clearTimers();
        this.disconnect();
        reject(new Error(message));
      };

      const timer = setTimeout(() => {
        fail(
          `Could not join Room ${roomCode}. Check that the Host room is open and both devices are connected on WiFi/Hotspot (or use Offline QR).`
        );
      }, 15000);

      peer.on('disconnected', () => {
        if (this.sessionNonce !== nonce || this.role !== 'guest') return;
        if (!peer.destroyed) {
          try {
            peer.reconnect();
          } catch {
            // Keep active WebRTC DataConnection alive
          }
        }
      });

      peer.on('open', () => {
        if (settled || this.sessionNonce !== nonce) return;
        const conn = peer.connect(targetPeerId, {
          reliable: true,
          serialization: 'json',
        });
        this.guestPeerConn = conn;

        const sendJoinReq = () => {
          if (settled || this.sessionNonce !== nonce || !conn.open) return;
          const req: P2PMessage = {
            type: 'JOIN_REQUEST',
            playerId: this.localId,
            name: playerName,
            transport: 'webrtc',
            avatar: this.localAvatar,
          };
          this.bumpSent();
          conn.send(req);
        };

        conn.on('open', () => {
          if (settled || this.sessionNonce !== nonce) return;
          sendJoinReq();
          if (!retryTimer) {
            retryTimer = setInterval(sendJoinReq, 1200);
          }
        });

        conn.on('data', (raw) => {
          const msg = parseIncomingPayload(raw);
          if (!msg) return;
          if (msg.type === 'JOIN_ACCEPT' && !settled) {
            settled = true;
            clearTimers();
            this.room = { ...msg.room, wifiStatus: 'ready' };
            this.lastGameStateTick = -1;
            this.emitRoom();
            try {
              const fastConn = peer.connect(targetPeerId, {
                reliable: false,
                serialization: 'json',
                label: 'lanplay-fast',
                metadata: { fast: true, playerId: this.localId },
              });
              this.guestFastPeerConn = fastConn;
              fastConn.on('open', () => {
                if (this.sessionNonce !== nonce || this.role !== 'guest') return;
                try {
                  fastConn.send({ type: 'FAST_HELLO', playerId: this.localId });
                } catch {
                  // Ignore
                }
              });
              fastConn.on('data', (fastRaw) => {
                if (this.sessionNonce !== nonce || this.role !== 'guest') return;
                const fastMsg = parseIncomingPayload(fastRaw);
                if (fastMsg) this.handleGuestIncomingMessage(fastMsg);
              });
              fastConn.on('close', () => {
                if (this.guestFastPeerConn === fastConn) {
                  this.guestFastPeerConn = null;
                }
              });
            } catch {
              // Fall back cleanly to primary channel
            }
            resolve(this.room);
            return;
          }
          if (msg.type === 'JOIN_REJECT' && !settled) {
            fail(msg.reason);
            return;
          }
          this.handleGuestIncomingMessage(msg);
        });

        conn.on('close', () => {
          if (this.sessionNonce !== nonce) return;
          if (!settled) {
            fail(`Connection to Room ${roomCode} closed.`);
          } else if (this.role === 'guest') {
            if (!this.handleAutomaticHostMigration()) {
              this.callbacks.onError?.('Disconnected from Host.');
              this.disconnect();
            }
          }
        });

        conn.on('error', () => {
          if (this.sessionNonce !== nonce) return;
          if (!settled) {
            fail(`Could not connect to Room ${roomCode} over WiFi/Hotspot.`);
          }
        });
      });

      peer.on('error', (err: { type?: string }) => {
        if (settled) return;
        if (err?.type === 'peer-unavailable') {
          if (attempt < 1) {
            settled = true;
            clearTimers();
            this.disconnect();
            setTimeout(() => {
              this.joinPeerJsRoom(roomCode, playerName, attempt + 1)
                .then(resolve)
                .catch(reject);
            }, 1200);
            return;
          }
          fail(`Room ${roomCode} not found. Ask the Host to confirm the 4-digit Room Code.`);
        } else if (err?.type === 'network' || err?.type === 'server-error') {
          fail('No internet reach for WiFi Room Code signaling. Use Offline Hotspot QR instead.');
        } else {
          fail(`Unable to join Room ${roomCode}.`);
        }
      });
    });
  }

  public async startWebRtcJoinWithOffer(
    offerToken: string,
    playerName: string,
    options?: WebRtcGatherOptions & { avatar?: CharacterProfile }
  ): Promise<{
    answerToken: string;
    roomCode: string;
    hostName: string;
    gameId: string;
    waitForConnection: () => Promise<RoomState>;
  }> {
    this.disconnect();
    const cleanName = playerName.trim() || 'Player';
    if (options?.avatar) {
      this.localAvatar = sanitizeCharacterProfile(options.avatar);
    }
    this.role = 'guest';
    this.bindUnloadLeave();

    const session = await acceptOfferCreateAnswer(offerToken, cleanName, options);
    this.guestWebRtcSession = session;
    this.guestPc = session.pc;

    const waitForConnection = async (): Promise<RoomState> => {
      session.onFastChannel((fdc) => {
        this.guestFastDataChannel = fdc;
        fdc.onmessage = (ev: MessageEvent<string>) => {
          const msg = parseIncomingPayload(ev.data);
          if (msg) this.handleGuestIncomingMessage(msg);
        };
        fdc.onclose = () => {
          if (this.guestFastDataChannel === fdc) {
            this.guestFastDataChannel = null;
          }
        };
      });

      const dc = await session.waitForChannel();
      this.guestDataChannel = dc;
      this.lastGameStateTick = -1;

      return new Promise<RoomState>((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('Host did not confirm room entry in time.'));
          }
        }, 10000);

        dc.onmessage = (ev: MessageEvent<string>) => {
          const msg = parseIncomingPayload(ev.data);
          if (!msg) return;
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
        };

        dc.onclose = () => {
          if (this.role === 'guest') {
            if (!this.handleAutomaticHostMigration()) {
              this.callbacks.onError?.('Disconnected from Host.');
              this.disconnect();
            }
          }
        };

        const req: P2PMessage = {
          type: 'JOIN_REQUEST',
          playerId: this.localId,
          name: cleanName,
          transport: 'webrtc',
          avatar: this.localAvatar,
        };
        this.bumpSent();
        dc.send(JSON.stringify(req));
      });
    };

    return {
      answerToken: session.answerToken,
      roomCode: session.offerMeta.r || 'WIFI',
      hostName: session.offerMeta.h || 'Host',
      gameId: session.offerMeta.g || 'open-world',
      waitForConnection,
    };
  }

  public setLocalReady(ready: boolean) {
    if (this.role !== 'guest' || !this.room) return;
    const me = this.room.players.find((p) => p.id === this.localId);
    if (me) {
      me.ready = ready;
      this.emitRoom();
    }
    this.sendFromGuest({
      type: 'PLAYER_READY',
      playerId: this.localId,
      ready,
    });
  }

  private handleGuestIncomingMessage(msg: P2PMessage) {
    if (this.role !== 'guest') return;
    this.bumpReceived();

    switch (msg.type) {
      case 'KICKED': {
        const reason = msg.reason || 'You were kicked from the room by the Host.';
        this.callbacks.onError?.(reason);
        this.disconnect();
        break;
      }
      case 'LOBBY_SYNC': {
        this.room = { ...msg.room, wifiStatus: this.guestPeerConn ? 'ready' : msg.room.wifiStatus };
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
        this.lastGameStateTick = -1;
        this.lastSentInputKey = '';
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
        this.lastGameStateTick = -1;
        this.lastSentInputKey = '';
        if (this.room) {
          this.room.phase = 'LOBBY';
          this.emitRoom();
        }
        this.callbacks.onReturnLobby?.();
        break;
      }
      case 'GAME_STATE': {
        const isFullSync = Boolean(
          msg.payload &&
            typeof msg.payload === 'object' &&
            (msg.payload as { __full?: boolean }).__full === true
        );
        if (
          !isFullSync &&
          this.lastGameStateTick >= 0 &&
          msg.tick <= this.lastGameStateTick &&
          this.lastGameStateTick - msg.tick < 120
        ) {
          return;
        }
        if (msg.tick > this.lastGameStateTick || this.lastGameStateTick - msg.tick >= 120) {
          this.lastGameStateTick = msg.tick;
        }
        this.callbacks.onGameState?.(msg.tick, msg.payload);
        break;
      }
      case 'CHAT_MESSAGE': {
        if (msg.message) {
          this.recordChatMessage(msg.message);
        }
        break;
      }
      case 'CHAT_VOICE_CHUNK': {
        this.handleIncomingVoiceChunk(msg.chunk, false);
        break;
      }
      case 'ACTIVITY_LOG': {
        if (msg.entry) {
          this.recordActivityEntry(msg.entry);
        }
        break;
      }
      case 'ANTI_CHEAT_SCAN_RES': {
        if (msg.report) {
          this.emitAntiCheatReport(msg.report);
        }
        break;
      }
      case 'HOST_MIGRATE': {
        this.handleAutomaticHostMigration(msg.room, msg.newHostId);
        break;
      }
      case 'ROOM_MODE_UPDATE': {
        if (this.room) {
          this.room.roomMode = msg.roomMode;
          this.emitRoom();
        }
        break;
      }
      case 'ROOM_SETTINGS_UPDATE': {
        if (this.room) {
          this.room.settings = {
            ...DEFAULT_ROOM_SETTINGS,
            ...(this.room.settings || {}),
            ...msg.settings,
          };
          this.emitRoom();
        }
        break;
      }
      case 'START_PROPOSAL': {
        if (this.room) {
          this.room.startProposal = msg.proposal;
          this.emitRoom();
        }
        break;
      }
      case 'HORN_EVENT': {
        if (msg.horn && msg.horn.playerId !== this.localId) {
          this.emitHorn(msg.horn);
        }
        break;
      }
      case 'PING': {
        this.sendFromGuest(
          {
            type: 'PONG',
            ts: msg.ts,
            senderId: this.localId,
          },
          true
        );
        break;
      }
      default:
        break;
    }
  }

  public sendGameInput(payload: unknown, options?: { forceReliable?: boolean }) {
    this.inputSeq++;
    if (this.role === 'host') {
      this.callbacks.onGameInput?.(this.localId, payload, this.inputSeq);
      return;
    }
    if (this.role === 'guest') {
      const compactPayload = compactFloats(payload);
      const discrete = Boolean(options?.forceReliable) || hasDiscreteInputEvent(compactPayload);
      if (!discrete) {
        const now = Date.now();
        let key = '';
        try {
          key = JSON.stringify(compactPayload);
        } catch {
          key = '';
        }
        if (key && key === this.lastSentInputKey && now - this.lastSentInputAt < 180) {
          return;
        }
        this.lastSentInputKey = key;
        this.lastSentInputAt = now;
      } else {
        this.lastSentInputKey = '';
      }
      this.sendFromGuest(
        {
          type: 'GAME_INPUT',
          playerId: this.localId,
          seq: this.inputSeq,
          payload: compactPayload,
        },
        !discrete
      );
    }
  }

  private sendFromGuest(msg: P2PMessage, preferFast = false) {
    this.bumpSent();
    const isDroppable = (msg.type === 'GAME_INPUT' && preferFast) || msg.type === 'PONG';
    try {
      if (preferFast && this.guestFastPeerConn && this.guestFastPeerConn.open) {
        const fastDc = (this.guestFastPeerConn as unknown as { dataChannel?: RTCDataChannel })
          .dataChannel;
        if (this.isChannelCongested(fastDc, true)) return;
        this.guestFastPeerConn.send(msg);
      } else if (this.guestPeerConn && this.guestPeerConn.open) {
        const dc = (this.guestPeerConn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
        if (this.isChannelCongested(dc, isDroppable)) return;
        this.guestPeerConn.send(msg);
      } else if (
        preferFast &&
        this.guestFastDataChannel &&
        this.guestFastDataChannel.readyState === 'open'
      ) {
        if (this.isChannelCongested(this.guestFastDataChannel, true)) return;
        this.guestFastDataChannel.send(JSON.stringify(msg));
      } else if (this.guestDataChannel && this.guestDataChannel.readyState === 'open') {
        if (this.isChannelCongested(this.guestDataChannel, isDroppable)) return;
        this.guestDataChannel.send(JSON.stringify(msg));
      } else if (this.roomChannel) {
        this.roomChannel.postMessage(msg);
      }
    } catch {
      // Ignore single congested frame
    }
  }

  public disconnect() {
    this.sessionNonce++;
    const wasGuest = this.role === 'guest';
    const wasHostCode = this.role === 'host' ? this.room?.roomCode : undefined;
    let hostMigrated = false;

    if (wasGuest) {
      this.sendLeaveSignal();
    }
    if (wasHostCode) {
      hostMigrated = this.triggerHostMigrationBeforeLeave();
      this.unregisterLanRoom(wasHostCode);
    }

    this.cleanupUnload?.();
    if (this.discoveryTimer) {
      clearInterval(this.discoveryTimer);
      this.discoveryTimer = null;
    }
    if (this.lanRegistryTimer) {
      clearInterval(this.lanRegistryTimer);
      this.lanRegistryTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }

    const prevRoomChannel = this.roomChannel;
    const prevDiscoveryChannel = this.discoveryChannel;
    const prevPeers = Array.from(this.peers.values());
    const prevInvites = Array.from(this.pendingInvites.values());
    const prevHostPeer = this.hostPeer;
    const prevGuestPeerConn = this.guestPeerConn;
    const prevGuestFastPeerConn = this.guestFastPeerConn;
    const prevGuestPeer = this.guestPeer;
    const prevGuestDataChannel = this.guestDataChannel;
    const prevGuestFastDataChannel = this.guestFastDataChannel;
    const prevGuestPc = this.guestPc;

    this.roomChannel = null;
    this.discoveryChannel = null;
    this.peers.clear();
    this.pendingFastConns.clear();
    this.pendingInvites.clear();
    this.hostPeer = null;
    this.guestPeerConn = null;
    this.guestFastPeerConn = null;
    this.guestPeer = null;
    this.guestDataChannel = null;
    this.guestFastDataChannel = null;
    this.guestPc = null;
    this.guestWebRtcSession = null;
    this.lastGameStateTick = -1;
    this.lastSentInputKey = '';
    this.chatHistory = [];
    this.seenChatIds.clear();
    this.voiceBuffers.clear();
    this.activityLogs = [];
    this.seenLogIds.clear();
    this.telemetry.clear();

    this.role = 'none';
    this.room = null;
    this.emitRoom();

    const finalizeClose = () => {
      prevRoomChannel?.close();
      prevDiscoveryChannel?.close();
      for (const peer of prevPeers) {
        try {
          peer.fastPeerConn?.close();
          peer.peerConn?.close();
          peer.fastDc?.close();
          peer.dc?.close();
          peer.pc?.close();
        } catch {
          // Ignore
        }
      }
      for (const inv of prevInvites) {
        try {
          inv.fastChannel.close();
          inv.channel.close();
          inv.pc.close();
        } catch {
          // Ignore
        }
      }
      if (prevHostPeer) {
        try {
          prevHostPeer.destroy();
        } catch {
          // Ignore
        }
      }
      try {
        prevGuestFastPeerConn?.close();
        prevGuestPeerConn?.close();
      } catch {
        // Ignore
      }
      if (prevGuestPeer) {
        try {
          prevGuestPeer.destroy();
        } catch {
          // Ignore
        }
      }
      try {
        prevGuestFastDataChannel?.close();
        prevGuestDataChannel?.close();
        prevGuestPc?.close();
      } catch {
        // Ignore
      }
    };

    if ((wasGuest || hostMigrated) && typeof window !== 'undefined') {
      window.setTimeout(finalizeClose, 90);
    } else {
      finalizeClose();
    }
  }
}
