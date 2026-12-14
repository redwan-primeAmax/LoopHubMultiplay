import { ElementType, QualityPreset, SkillId, WatchCarId } from './types';

export const ARENA_RADIUS = 27.5;
export const CAR_COLLISION_RADIUS = 1.65;
export const MATCH_DURATION_SEC = 150;
export const CAR_MAX_HP = 250;
export const MAX_PROJECTILES = 36;
export const BOOST_PAD_COORDS: ReadonlyArray<[number, number]> = [[13, 0], [-13, 0], [0, 13], [0, -13]];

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

export interface WatchCarProfile {
  id: WatchCarId;
  nameBn: string;
  elementBn: string;
  element: ElementType;
  bodyColor: number;
  secondaryColor: number;
  trimColor: number;
  glowColor: number;
  accentHex: string;
  maxHp: number;
  speedBonus: number;
  armorFactor: number; // <1 means takes less damage
  skills: Record<SkillId, { nameBn: string; banner: string; colorHex: string; colorNum: number }>;
}

export const WATCH_CAR_LIST: WatchCarProfile[] = [
  {
    id: 'bluewill',
    nameBn: 'ব্লুউইল',
    elementBn: 'ইলেকট্রিক ও উইন্ড',
    element: 'electric',
    bodyColor: 0x1d63ff,
    secondaryColor: 0xf8fafc,
    trimColor: 0x0f172a,
    glowColor: 0x38bdf8,
    accentHex: '#38BDF8',
    maxHp: 250,
    speedBonus: 1.05,
    armorFactor: 1.0,
    skills: {
      laser: { nameBn: 'ব্লু লেজার', banner: 'ব্লু লেজার!', colorHex: '#38BDF8', colorNum: 0x38bdf8 },
      pulse: { nameBn: 'ইলেকট্রিক পালস', banner: 'ইলেকট্রিক পালস!', colorHex: '#60A5FA', colorNum: 0x60a5fa },
      booster: { nameBn: 'উইন্ড বুস্টার', banner: 'উইন্ড বুস্টার!', colorHex: '#22D3EE', colorNum: 0x22d3ee },
      shield: { nameBn: 'এনার্জি শিল্ড', banner: 'এনার্জি শিল্ড!', colorHex: '#34D399', colorNum: 0x34d399 },
      railgun: { nameBn: 'ব্লু বাস্টার রেলগান', banner: 'ব্লু বাস্টার রেলগান!', colorHex: '#0EA5E9', colorNum: 0x0ea5e9 },
      dragon: { nameBn: 'ব্লু ড্রাগন রাশ', banner: 'পাওয়ার কয়েন: ব্লু ড্রাগন রাশ!', colorHex: '#FACC15', colorNum: 0xfacc15 },
    },
  },
  {
    id: 'avan',
    nameBn: 'এভান',
    elementBn: 'ফায়ার স্ট্রাইকার',
    element: 'fire',
    bodyColor: 0xdc2626,
    secondaryColor: 0xf97316,
    trimColor: 0x18181b,
    glowColor: 0xfb923c,
    accentHex: '#FB923C',
    maxHp: 245,
    speedBonus: 1.08,
    armorFactor: 1.02,
    skills: {
      laser: { nameBn: 'ফায়ারবল', banner: 'ফায়ারবল!', colorHex: '#FB923C', colorNum: 0xfb923c },
      pulse: { nameBn: 'ফায়ার রেইন', banner: 'ফায়ার রেইন!', colorHex: '#F97316', colorNum: 0xf97316 },
      booster: { nameBn: 'ফায়ার রোপ টার্বো', banner: 'ফায়ার রোপ টার্বো!', colorHex: '#FDBA74', colorNum: 0xfdba74 },
      shield: { nameBn: 'ফ্লেম গার্ড', banner: 'ফ্লেম গার্ড!', colorHex: '#F87171', colorNum: 0xf87171 },
      railgun: { nameBn: 'স্টিল ক্যানন', banner: 'স্টিল ক্যানন!', colorHex: '#EF4444', colorNum: 0xef4444 },
      dragon: { nameBn: 'ফায়ার বার্ড', banner: 'পাওয়ার কয়েন: ফায়ার বার্ড!', colorHex: '#FDE047', colorNum: 0xfde047 },
    },
  },
  {
    id: 'rocky',
    nameBn: 'রকি',
    elementBn: 'আর্মার ও কাইনেটিক',
    element: 'kinetic',
    bodyColor: 0xeab308,
    secondaryColor: 0x1e293b,
    trimColor: 0x0f172a,
    glowColor: 0xfacc15,
    accentHex: '#FACC15',
    maxHp: 280,
    speedBonus: 0.94,
    armorFactor: 0.88,
    skills: {
      laser: { nameBn: 'স্টর্ম গান', banner: 'স্টর্ম গান!', colorHex: '#FACC15', colorNum: 0xfacc15 },
      pulse: { nameBn: 'ক্রেজি মিসাইল', banner: 'ক্রেজি মিসাইল!', colorHex: '#F59E0B', colorNum: 0xf59e0b },
      booster: { nameBn: 'টার্বো চার্জ', banner: 'টার্বো চার্জ!', colorHex: '#FDE047', colorNum: 0xfde047 },
      shield: { nameBn: 'ব্লকিং শিল্ড', banner: 'ব্লকিং শিল্ড!', colorHex: '#34D399', colorNum: 0x34d399 },
      railgun: { nameBn: 'রকেট পাঞ্চ', banner: 'রকেট পাঞ্চ!', colorHex: '#FB923C', colorNum: 0xfb923c },
      dragon: { nameBn: 'জায়ান্ট ফিস্ট', banner: 'পাওয়ার কয়েন: জায়ান্ট ফিস্ট!', colorHex: '#FBBF24', colorNum: 0xfbbf24 },
    },
  },
];

export const WATCH_CARS: Record<WatchCarId, WatchCarProfile> = {
  bluewill: WATCH_CAR_LIST[0],
  avan: WATCH_CAR_LIST[1],
  rocky: WATCH_CAR_LIST[2],
};

export const WATCH_SKILLS: SkillMeta[] = [
  { id: 'laser', nameBn: 'প্রাইমারি', keyHint: '1 / J', cooldown: 0.55, accent: '#38BDF8' },
  { id: 'pulse', nameBn: 'স্টান অ্যাটাক', keyHint: '2 / K', cooldown: 3.4, accent: '#60A5FA' },
  { id: 'booster', nameBn: 'টার্বো বুস্ট', keyHint: '3 / L', cooldown: 4.2, accent: '#22D3EE' },
  { id: 'shield', nameBn: 'শিল্ড', keyHint: 'R / F', cooldown: 5.5, accent: '#34D399' },
  { id: 'railgun', nameBn: 'সুপার শট', keyHint: '4 / U', cooldown: 7.0, accent: '#0EA5E9' },
  { id: 'dragon', nameBn: 'পাওয়ার কয়েন', keyHint: '5 / Space', cooldown: 1.0, accent: '#FACC15' },
];
