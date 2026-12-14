import { QualityPreset, SkillId } from './types';

export const ARENA_RADIUS = 27.5;
export const CAR_COLLISION_RADIUS = 1.65;
export const MATCH_DURATION_SEC = 150;
export const CAR_MAX_HP = 250;

export const MAX_PROJECTILES = 32;

export const QUALITY_CONFIG: Record<
  QualityPreset,
  {
    label: string;
    dprCap: number;
    maxParticles: number;
    antialias: boolean;
    arenaSegments: number;
    lightsCount: number;
  }
> = {
  low: {
    label: 'Low (মোবাইল)',
    dprCap: 1.0,
    maxParticles: 24,
    antialias: false,
    arenaSegments: 36,
    lightsCount: 2,
  },
  balanced: {
    label: 'Balanced',
    dprCap: 1.35,
    maxParticles: 48,
    antialias: true,
    arenaSegments: 48,
    lightsCount: 3,
  },
  high: {
    label: 'High',
    dprCap: 1.75,
    maxParticles: 72,
    antialias: true,
    arenaSegments: 64,
    lightsCount: 4,
  },
};

export interface SkillMeta {
  id: SkillId;
  nameBn: string;
  keyHint: string;
  cooldown: number;
  accent: string;
}

export const WATCH_SKILLS: SkillMeta[] = [
  {
    id: 'laser',
    nameBn: 'ব্লু লেজার',
    keyHint: '1 / J',
    cooldown: 0.55,
    accent: '#38BDF8',
  },
  {
    id: 'pulse',
    nameBn: 'ইলেকট্রিক পালস',
    keyHint: '2 / K',
    cooldown: 3.4,
    accent: '#60A5FA',
  },
  {
    id: 'booster',
    nameBn: 'উইন্ড বুস্টার',
    keyHint: '3 / L',
    cooldown: 4.2,
    accent: '#22D3EE',
  },
  {
    id: 'shield',
    nameBn: 'এনার্জি শিল্ড',
    keyHint: 'R / F',
    cooldown: 5.5,
    accent: '#34D399',
  },
  {
    id: 'railgun',
    nameBn: 'ব্লু বাস্টার রেলগান',
    keyHint: '4 / U',
    cooldown: 7.0,
    accent: '#0EA5E9',
  },
  {
    id: 'dragon',
    nameBn: 'ব্লু ড্রাগন রাশ',
    keyHint: '5 / Space',
    cooldown: 1.0,
    accent: '#FACC15',
  },
];
