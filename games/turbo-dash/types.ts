import { PlayerTransportKind } from '@/lib/p2p/types';

export const TRACK_LENGTH_M = 2800;

export interface DashInputAction {
  jump?: boolean;
  slide?: boolean;
  dash?: boolean;
}

export type ObstacleKind = 'hurdle' | 'overhead' | 'boost_pad' | 'orb';

export interface TrackObstacle {
  id: number;
  x: number; // meters along track
  kind: ObstacleKind;
  width: number;
}

export interface RacerState {
  id: string;
  slot: number; // 1..10
  name: string;
  color: string;
  kind: PlayerTransportKind;
  x: number; // meters (0..TRACK_LENGTH_M)
  vx: number; // m/s
  y: number; // height above ground (0..130)
  vy: number;
  slidingTimer: number;
  dashTimer: number;
  stunTimer: number;
  energy: number; // 0..100
  finished: boolean;
  finishTimeMs: number | null;
  rank: number;
  hitObstacleIds: number[];
}

export type DashPhase = 'COUNTDOWN' | 'RACING' | 'FINISHED';

export interface DashWorldSnapshot {
  phase: DashPhase;
  countdownSec: number;
  elapsedMs: number;
  seed: number;
  racers: RacerState[];
}
