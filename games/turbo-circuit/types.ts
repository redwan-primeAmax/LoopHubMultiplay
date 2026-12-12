export type WingType = 'none' | 'street-lip' | 'gt-carbon' | 'twin-aero';
export type BodyKitType = 'stock' | 'aero-gt' | 'widebody';
export type RimType = 'sport-5' | 'mesh-gold' | 'aero-disc' | 'deep-dish';
export type HoodScoopType = 'none' | 'vented' | 'supercharger';
export type ExhaustType = 'single' | 'dual-chrome' | 'quad-titanium';
export type LiveryType = 'clean' | 'racing-twin' | 'side-flash';
export type UnderglowType = 'none' | 'amber' | 'cyan' | 'emerald' | 'crimson';

export interface CarCustomization {
  paintColor: string;
  accentColor: string;
  wing: WingType;
  bodyKit: BodyKitType;
  rims: RimType;
  hoodScoop: HoodScoopType;
  exhaust: ExhaustType;
  livery: LiveryType;
  underglow: UnderglowType;
}

export const DEFAULT_CAR_CUSTOMIZATION: CarCustomization = {
  paintColor: '#EF4444',
  accentColor: '#F59E0B',
  wing: 'gt-carbon',
  bodyKit: 'aero-gt',
  rims: 'sport-5',
  hoodScoop: 'vented',
  exhaust: 'dual-chrome',
  livery: 'racing-twin',
  underglow: 'cyan',
};

export interface RacerState {
  id: string;
  slot: number;
  name: string;
  isBot: boolean;
  ready: boolean;
  x: number;
  z: number;
  rotY: number;
  speed: number;
  steerAngle: number;
  boostFuel: number; // 0..100, auto-refills over time
  boosting: boolean;
  drifting: boolean;
  lap: number; // 1..3
  trackT: number; // 0..1
  checkpoint: number; // 0..3 quarter sectors
  progressScore: number;
  finished: boolean;
  finishTime: number | null;
  customization: CarCustomization;
}

export type TurboPhase = 'GARAGE' | 'COUNTDOWN' | 'RACING' | 'FINISHED';

export interface TurboWorldSnapshot {
  phase: TurboPhase;
  countdown: number;
  elapsed: number;
  totalLaps: number;
  racers: RacerState[];
  winnerId: string | null;
}

export interface TurboClientPose {
  x: number;
  z: number;
  rotY: number;
  speed: number;
  steerAngle: number;
  boostFuel: number;
  boosting: boolean;
  drifting: boolean;
}

export interface TurboInput {
  gas: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  steerAxis?: number; // -1..1
  customization?: CarCustomization;
  garageReady?: boolean;
  clientPose?: TurboClientPose;
}
