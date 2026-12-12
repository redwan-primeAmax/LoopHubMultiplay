export const MAX_PLAYERS = 10;

export interface PlayerPaletteEntry {
  slot: number;
  hex: string;
  label: string;
}

export const PLAYER_PALETTE: PlayerPaletteEntry[] = [
  { slot: 1, hex: '#F59E0B', label: 'Amber' },
  { slot: 2, hex: '#10B981', label: 'Emerald' },
  { slot: 3, hex: '#38BDF8', label: 'Sky' },
  { slot: 4, hex: '#F43F5E', label: 'Rose' },
  { slot: 5, hex: '#A78BFA', label: 'Violet' },
  { slot: 6, hex: '#FB923C', label: 'Tangerine' },
  { slot: 7, hex: '#2DD4BF', label: 'Teal' },
  { slot: 8, hex: '#A3E635', label: 'Lime' },
  { slot: 9, hex: '#60A5FA', label: 'Cobalt' },
  { slot: 10, hex: '#F472B6', label: 'Magenta' },
];

export type PlayerTransportKind = 'host' | 'webrtc' | 'broadcast' | 'bot';

export interface PlayerInfo {
  id: string;
  slot: number; // 1..10
  name: string;
  color: string;
  kind: PlayerTransportKind;
  ready: boolean;
  connected: boolean;
  pingMs: number;
}

export type RoomPhase = 'LOBBY' | 'PLAYING';
export type WifiLinkStatus = 'connecting' | 'ready' | 'offline';

export interface RoomState {
  roomCode: string;
  gameId: string;
  hostId: string;
  hostName: string;
  phase: RoomPhase;
  maxPlayers: number;
  players: PlayerInfo[];
  seed: number;
  wifiStatus?: WifiLinkStatus;
}

export interface DiscoveredLocalRoom {
  roomCode: string;
  hostName: string;
  gameId: string;
  playerCount: number;
  maxPlayers: number;
  phase: RoomPhase;
  lastSeen: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  senderSlot: number;
  kind: 'text' | 'voice';
  text?: string;
  audioDataUrl?: string;
  durationSec?: number;
  createdAt: number;
}

export type P2PMessage =
  | { type: 'JOIN_REQUEST'; playerId: string; name: string; transport: 'webrtc' | 'broadcast' }
  | { type: 'JOIN_ACCEPT'; slot: number; room: RoomState }
  | { type: 'JOIN_REJECT'; reason: string }
  | { type: 'LEAVE'; playerId: string }
  | { type: 'LOBBY_SYNC'; room: RoomState }
  | { type: 'PLAYER_READY'; playerId: string; ready: boolean }
  | { type: 'GAME_SELECT'; gameId: string }
  | { type: 'GAME_START'; gameId: string; seed: number }
  | { type: 'GAME_RETURN_LOBBY' }
  | { type: 'GAME_INPUT'; playerId: string; seq: number; payload: unknown }
  | { type: 'GAME_STATE'; tick: number; payload: unknown }
  | { type: 'CHAT_MESSAGE'; message: ChatMessage }
  | { type: 'FAST_HELLO'; playerId: string }
  | { type: 'PING'; ts: number; senderId: string }
  | { type: 'PONG'; ts: number; senderId: string };
