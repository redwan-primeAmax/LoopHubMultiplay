import { PlayerTransportKind } from '@/lib/p2p/types';

export const WORLD_HALF_SIZE = 105; // playable city radius (-105..+105m)

export interface OpenWorldInput {
  forward: number; // -1..+1
  turn: number; // -1 (left) .. +1 (right)
  jump?: boolean;
  boost?: boolean;
  toggleVehicle?: boolean;
}

export interface CityBuilding {
  id: number;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: number;
  roofAccent: number;
}

export interface StuntRamp {
  id: number;
  x: number;
  z: number;
  w: number;
  l: number;
  h: number;
  rotY: number;
}

export interface OpenWorldVehicle {
  id: string;
  x: number;
  y: number;
  z: number;
  vy: number;
  rotY: number;
  speed: number;
  color: string;
  driverId: string | null;
}

export interface OpenWorldPlayer {
  id: string;
  slot: number;
  name: string;
  color: string;
  kind: PlayerTransportKind;
  x: number;
  y: number;
  z: number;
  vy: number;
  rotY: number;
  speed: number;
  vehicleId: string | null;
  stars: number;
}

export interface CityStar {
  id: number;
  x: number;
  y: number;
  z: number;
  active: boolean;
}

export interface OpenWorldSnapshot {
  elapsedMs: number;
  seed: number;
  players: OpenWorldPlayer[];
  vehicles: OpenWorldVehicle[];
  stars: CityStar[];
}
