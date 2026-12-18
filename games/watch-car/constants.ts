import { QualityPreset, SkillId } from './types';

export { WATCH_CARS, WATCH_CAR_LIST } from './carProfiles';
export type { CarPhysicsProfile, SkillSpec, WatchCarProfile } from './carProfiles';

export const ARENA_RADIUS = 27.5;
export const CENTER_COIN_RADIUS = 8.5;
export const CAR_COLLISION_RADIUS = 1.65;
export const MATCH_DURATION_SEC = 75;
export const ROUND_1_DURATION_SEC = 60;
export const ROUND_2_DURATION_SEC = 75;
export const OPENING_CHASE_LOCK_SEC = 0.0;
export const CAR_MAX_HP = 250;
export const MAX_PROJECTILES = 36;
export const BOOST_PAD_COORDS: ReadonlyArray<[number, number]> = [
  [13, 0],
  [-13, 0],
  [0, 13],
  [0, -13],
];

// 4-Gauge & Anti-Spam Economy Constants
export const INITIAL_ENERGY = 100;
export const INITIAL_BOOST_FUEL = 100;
export const INITIAL_GUARD_METER = 100;
export const OVERHEAT_STALL_SEC = 2.2;
export const GUARD_BREAK_STAGGER_SEC = 1.8;
export const JUST_GUARD_WINDOW_SEC = 0.25;
export const CONSECUTIVE_SHOT_WINDOW_SEC = 1.5;
export const FALLOFF_DISTANCE_M = 22.0;
export const FALLOFF_MULTIPLIER = 0.55;
export const REDLINE_THRESHOLD = 70;
export const REDLINE_DMG_MULT = 1.15;
export const GUARD_BREAK_DMG_MULT = 1.35;
export const R1_COIN_CAP = 100;
export const R1_TO_R2_COIN_CARRY = 60;

export const QUALITY_CONFIG: Record<
  QualityPreset,
  {
    label: string;
    dprCap: number;
    maxParticles: number;
    antialias: boolean;
    arenaSegments: number;
  }
> = {
  low: { label: 'Low (মোবাইল)', dprCap: 1.0, maxParticles: 24, antialias: false, arenaSegments: 36 },
  balanced: { label: 'Balanced', dprCap: 1.35, maxParticles: 48, antialias: true, arenaSegments: 48 },
  high: { label: 'High', dprCap: 1.75, maxParticles: 72, antialias: true, arenaSegments: 64 },
};

export interface SkillMeta {
  id: SkillId;
  nameBn: string;
  keyHint: string;
  cooldown: number;
  accent: string;
}

export const WATCH_SKILLS: SkillMeta[] = [
  { id: 'laser', nameBn: 'প্রাইমারি', keyHint: 'Tap / J', cooldown: 1.15, accent: '#38BDF8' },
  { id: 'pulse', nameBn: 'ট্যাকটিক্যাল', keyHint: 'Hold / K', cooldown: 3.4, accent: '#60A5FA' },
  { id: 'booster', nameBn: 'টার্বো বুস্ট', keyHint: 'Shift / L', cooldown: 3.6, accent: '#22D3EE' },
  { id: 'shield', nameBn: 'গার্ড / এভেইড', keyHint: 'R / F', cooldown: 4.5, accent: '#34D399' },
  { id: 'railgun', nameBn: 'হেভি ক্যানন', keyHint: 'Hold+Aim / U', cooldown: 6.5, accent: '#0EA5E9' },
  { id: 'dragon', nameBn: 'পাওয়ার কয়েন', keyHint: 'SwipeUp / Space', cooldown: 1.0, accent: '#FACC15' },
];
