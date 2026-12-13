import type { CharacterProfile } from '@/lib/character/characterProfile';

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
  avatar?: CharacterProfile;
}

export type RoomPhase = 'LOBBY' | 'PLAYING';
export type WifiLinkStatus = 'connecting' | 'ready' | 'offline';
export type RoomMode = 'democratic' | 'self';

export interface RoomSettings {
  subwayRaceDistance: number;
  openWorldId?: string;
  openWorldName?: string;
}

export interface PendingRoomRequest {
  id: string;
  fromId: string;
  fromName: string;
  kind: 'play_again' | 'game_select' | 'settings';
  label: string;
  gameId?: string;
  settings?: Partial<RoomSettings>;
  createdAt: number;
}

export interface StartProposalState {
  proposalId: string;
  gameId: string;
  seed: number;
  votes: Record<string, 'pending' | 'accepted' | 'declined'>;
  createdAt: number;
}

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
  roomMode: RoomMode;
  settings: RoomSettings;
  pendingRequests?: PendingRoomRequest[];
  startProposal?: StartProposalState | null;
}

export interface HornEventPayload {
  playerId: string;
  x: number;
  z: number;
  style?: 'bike' | 'car' | 'rickshaw' | 'truck';
  ts: number;
}

export interface DiscoveredLocalRoom {
  roomCode: string;
  hostName: string;
  gameId: string;
  playerCount: number;
  maxPlayers: number;
  phase: RoomPhase;
  lastSeen: number;
  sameLan?: boolean;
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
  audioMime?: string;
  durationSec?: number;
  createdAt: number;
}

export interface ActivityLogEntry {
  id: string;
  text: string;
  color?: string;
  createdAt: number;
}

export type IntegrityLevel = 'CLEAN' | 'WARNING' | 'SUSPICIOUS';

export interface PlayerIntegrityStatus {
  playerId: string;
  name: string;
  slot: number;
  color: string;
  kind: PlayerTransportKind;
  pingMs: number;
  packetRateHz: number;
  maxObservedSpeed: number;
  anomalies: string[];
  status: IntegrityLevel;
}

export interface AntiCheatReport {
  scannedAt: number;
  overallStatus: IntegrityLevel;
  summary: string;
  players: PlayerIntegrityStatus[];
}

export interface ChatVoiceChunkPayload {
  transferId: string;
  chunkIndex: number;
  totalChunks: number;
  data: string;
  // Metadata included on chunkIndex === 0
  id?: string;
  senderId: string;
  senderName?: string;
  senderColor?: string;
  senderSlot?: number;
  audioMime?: string;
  durationSec?: number;
  createdAt?: number;
}

export type P2PMessage =
  | {
      type: 'JOIN_REQUEST';
      playerId: string;
      name: string;
      transport: 'webrtc' | 'broadcast';
      avatar?: CharacterProfile;
    }
  | { type: 'JOIN_ACCEPT'; slot: number; room: RoomState }
  | { type: 'JOIN_REJECT'; reason: string }
  | { type: 'LEAVE'; playerId: string }
  | { type: 'KICKED'; reason: string }
  | { type: 'LOBBY_SYNC'; room: RoomState }
  | { type: 'PLAYER_READY'; playerId: string; ready: boolean }
  | { type: 'PLAYER_AVATAR_UPDATE'; playerId: string; avatar: CharacterProfile }
  | { type: 'GAME_SELECT'; gameId: string }
  | { type: 'GAME_START'; gameId: string; seed: number }
  | { type: 'GAME_RETURN_LOBBY' }
  | { type: 'GAME_INPUT'; playerId: string; seq: number; payload: unknown }
  | { type: 'GAME_STATE'; tick: number; payload: unknown }
  | { type: 'CHAT_MESSAGE'; message: ChatMessage }
  | { type: 'CHAT_VOICE_CHUNK'; chunk: ChatVoiceChunkPayload }
  | { type: 'ACTIVITY_LOG'; entry: ActivityLogEntry }
  | { type: 'ANTI_CHEAT_SCAN_REQ'; requesterId: string }
  | { type: 'ANTI_CHEAT_SCAN_RES'; report: AntiCheatReport }
  | { type: 'HOST_MIGRATE'; newHostId: string; room: RoomState }
  | { type: 'ROOM_MODE_UPDATE'; roomMode: RoomMode }
  | { type: 'ROOM_SETTINGS_UPDATE'; settings: Partial<RoomSettings> }
  | { type: 'DEMOCRATIC_REQUEST'; request: PendingRoomRequest }
  | { type: 'START_PROPOSAL'; proposal: StartProposalState | null }
  | { type: 'START_VOTE'; proposalId: string; playerId: string; accepted: boolean }
  | { type: 'HORN_EVENT'; horn: HornEventPayload }
  | { type: 'FAST_HELLO'; playerId: string }
  | { type: 'PING'; ts: number; senderId: string }
  | { type: 'PONG'; ts: number; senderId: string };
