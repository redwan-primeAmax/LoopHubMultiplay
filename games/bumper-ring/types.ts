import { PlayerTransportKind } from '@/lib/p2p/types';

export const INITIAL_ARENA_RADIUS = 24;
export const MIN_ARENA_RADIUS = 7.5;

export interface BumperClientPose {
  x: number;
  z: number;
  vx: number;
  vz: number;
  rotY: number;
}

export interface BumperInput {
  moveX: number; // -1 (Left/-X) .. +1 (Right/+X)
  moveZ: number; // -1 (Up/-Z) .. +1 (Down/+Z)
  ram?: boolean;
  clientPose?: BumperClientPose;
}

export interface BumperKartState {
  id: string;
  slot: number;
  name: string;
  color: string;
  kind: PlayerTransportKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  ramTimer: number;
  ramCooldown: number;
  eliminated: boolean;
  eliminatedAtMs: number | null;
  knockouts: number;
  lastHitBy: string | null;
}

export type BumperPhase = 'COUNTDOWN' | 'PLAYING' | 'FINISHED';

export interface BumperWorldSnapshot {
  phase: BumperPhase;
  countdownSec: number;
  elapsedMs: number;
  arenaRadius: number;
  winnerId: string | null;
  karts: BumperKartState[];
}
