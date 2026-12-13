import { PlayerTransportKind } from '@/lib/p2p/types';

export const LANE_SPACING = 3.4;
export const TRACK_FINISH_Z = 1450; // meters along track (-Z in 3D view)
export const TRAIN_ROOF_Y = 3.15;

export type TrackLane = -1 | 0 | 1;

export interface SubwayClientPose {
  lane: TrackLane;
  laneX: number;
  z: number;
  y: number;
  vy: number;
  speed: number;
  rollTimer: number;
}

export interface SubwayInputAction {
  left?: boolean;
  right?: boolean;
  jump?: boolean;
  roll?: boolean;
  dash?: boolean;
  clientPose?: SubwayClientPose;
}

export type SubwayObstacleKind =
  | 'train_static'
  | 'train_ramp'
  | 'train_moving'
  | 'low_barrier'
  | 'high_barrier'
  | 'coin';

export interface SubwayObstacle {
  id: number;
  lane: TrackLane;
  z: number; // distance along track (0..TRACK_FINISH_Z)
  length: number;
  kind: SubwayObstacleKind;
  colorIndex: number;
  y?: number; // elevation for roof coins
}

export interface SubwayRunnerState {
  id: string;
  slot: number; // 1..10
  name: string;
  color: string;
  kind: PlayerTransportKind;
  lane: TrackLane;
  laneX: number; // smoothed lateral X
  z: number; // forward progress in meters
  y: number; // vertical height above rail
  vy: number;
  speed: number;
  rollTimer: number;
  dashTimer: number;
  stunTimer: number;
  energy: number; // 0..100
  coins: number;
  finished: boolean;
  finishTimeMs: number | null;
  rank: number;
  avgScore?: number;
  collectedCoins: number[];
  hitObstacles: number[];
}

export type SubwayPhase = 'COUNTDOWN' | 'RACING' | 'FINISHED';

export interface SubwayWorldSnapshot {
  phase: SubwayPhase;
  countdownSec: number;
  elapsedMs: number;
  seed: number;
  raceDistance: number;
  runners: SubwayRunnerState[];
}
