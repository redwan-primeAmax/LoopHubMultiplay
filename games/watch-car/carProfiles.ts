import { ElementType, SkillId, WatchCarId } from './types';

export interface CarPhysicsProfile {
  maxSpeed: number;
  accel: number;
  turnRate: number;
  driftGrip: number;
  wallRideAffinity: number;
  ramMass: number;
  hasShield: boolean;
}

export interface SkillSpec {
  nameBn: string;
  banner: string;
  colorHex: string;
  colorNum: number;
  energyCost: number;
  heatCost: number;
  cooldown: number;
  baseDamage: number;
  range: number;
}

export interface WatchCarProfile {
  id: WatchCarId;
  nameBn: string;
  roleBn: string;
  elementBn: string;
  element: ElementType;
  bodyColor: number;
  secondaryColor: number;
  trimColor: number;
  glowColor: number;
  accentHex: string;
  maxHp: number;
  speedBonus: number;
  armorFactor: number;
  physics: CarPhysicsProfile;
  skills: Record<SkillId, SkillSpec>;
}

export const WATCH_CAR_LIST: WatchCarProfile[] = [
  {
    id: 'bluewill',
    nameBn: 'ব্লুউইল',
    roleBn: 'ব্যালেন্সড অ্যাজিলিটি',
    elementBn: 'ইলেকট্রিক ও উইন্ড',
    element: 'electric',
    bodyColor: 0x1ea7ff,
    secondaryColor: 0xf8fafc,
    trimColor: 0x0b1f3a,
    glowColor: 0x38bdf8,
    accentHex: '#38BDF8',
    maxHp: 250,
    speedBonus: 1.05,
    armorFactor: 1.0,
    physics: {
      maxSpeed: 31.5,
      accel: 42,
      turnRate: 2.85,
      driftGrip: 0.28,
      wallRideAffinity: 1.0,
      ramMass: 1.0,
      hasShield: true,
    },
    skills: {
      laser: { nameBn: 'ব্লু পালস', banner: 'ব্লু পালস!', colorHex: '#38BDF8', colorNum: 0x38bdf8, energyCost: 22, heatCost: 26, cooldown: 1.15, baseDamage: 14, range: 26, },
      pulse: { nameBn: 'ইলেকট্রিক বম্ব', banner: 'ইলেকট্রিক পালস বম্ব!', colorHex: '#60A5FA', colorNum: 0x60a5fa, energyCost: 30, heatCost: 24, cooldown: 3.4, baseDamage: 24, range: 22, },
      booster: { nameBn: 'ব্লু উইন্ড বুস্ট', banner: 'ব্লু উইন্ড বুস্টার!', colorHex: '#22D3EE', colorNum: 0x22d3ee, energyCost: 18, heatCost: 0, cooldown: 3.6, baseDamage: 16, range: 14, },
      shield: { nameBn: 'স্পিন ডিফেন্স', banner: 'লাইটনিং স্পিন ডিফেন্স!', colorHex: '#34D399', colorNum: 0x34d399, energyCost: 15, heatCost: 0, cooldown: 4.5, baseDamage: 0, range: 5, },
      railgun: { nameBn: 'ব্লু বাস্টার রেলগান', banner: 'ব্লু বাস্টার রেলগান!', colorHex: '#0EA5E9', colorNum: 0x0ea5e9, energyCost: 42, heatCost: 36, cooldown: 6.5, baseDamage: 38, range: 34, },
      dragon: { nameBn: 'ব্লু ড্রাগন রাশ', banner: 'পাওয়ার কয়েন: ব্লু ড্রাগন রাশ!', colorHex: '#FACC15', colorNum: 0xfacc15, energyCost: 0, heatCost: 0, cooldown: 1.0, baseDamage: 62, range: 30, },
    },
  },
  {
    id: 'avan',
    nameBn: 'এভান',
    roleBn: 'হাই-স্পিড ফ্লেম',
    elementBn: 'ফায়ার স্ট্রাইকার',
    element: 'fire',
    bodyColor: 0xdc2626,
    secondaryColor: 0xf8fafc,
    trimColor: 0x18181b,
    glowColor: 0xfb923c,
    accentHex: '#FB923C',
    maxHp: 240,
    speedBonus: 1.1,
    armorFactor: 1.05,
    physics: {
      maxSpeed: 33.8,
      accel: 46,
      turnRate: 2.75,
      driftGrip: 0.25,
      wallRideAffinity: 1.25,
      ramMass: 0.94,
      hasShield: false,
    },
    skills: {
      laser: { nameBn: 'স্টিল ক্যাননবল', banner: 'স্টিল ক্যাননবল!', colorHex: '#FB923C', colorNum: 0xfb923c, energyCost: 24, heatCost: 28, cooldown: 1.25, baseDamage: 16, range: 28, },
      pulse: { nameBn: 'মাইক্রো মিসাইল', banner: 'মাইক্রো মিসাইল পড!', colorHex: '#F97316', colorNum: 0xf97316, energyCost: 32, heatCost: 26, cooldown: 3.5, baseDamage: 26, range: 24, },
      booster: { nameBn: 'ফায়ার রোপ টার্বো', banner: 'ফায়ার রোপ টার্বো!', colorHex: '#FDBA74', colorNum: 0xfdba74, energyCost: 20, heatCost: 14, cooldown: 3.4, baseDamage: 20, range: 14, },
      shield: { nameBn: 'স্পিন জাম্প', banner: 'স্পিন জাম্প এভেইড!', colorHex: '#F87171', colorNum: 0xf87171, energyCost: 15, heatCost: 0, cooldown: 3.6, baseDamage: 12, range: 6, },
      railgun: { nameBn: 'হুড অফ ফায়ারবল', banner: 'হুড অফ দ্য ফায়ারবল!', colorHex: '#EF4444', colorNum: 0xef4444, energyCost: 42, heatCost: 38, cooldown: 6.2, baseDamage: 40, range: 32, },
      dragon: { nameBn: 'ফায়ার বার্ড', banner: 'পাওয়ার কয়েন: ফায়ার বার্ড!', colorHex: '#FDE047', colorNum: 0xfde047, energyCost: 0, heatCost: 0, cooldown: 1.0, baseDamage: 65, range: 32, },
    },
  },
  {
    id: 'blood',
    nameBn: 'ব্লাড',
    roleBn: 'রাশডাউন ও ট্র্যাপ',
    elementBn: 'ডার্ক ফ্যান্টম',
    element: 'kinetic',
    bodyColor: 0x18181b,
    secondaryColor: 0x94a3b8,
    trimColor: 0x090d16,
    glowColor: 0xef4444,
    accentHex: '#EF4444',
    maxHp: 265,
    speedBonus: 1.02,
    armorFactor: 0.92,
    physics: {
      maxSpeed: 30.6,
      accel: 39,
      turnRate: 2.55,
      driftGrip: 0.3,
      wallRideAffinity: 0.95,
      ramMass: 1.24,
      hasShield: true,
    },
    skills: {
      laser: { nameBn: 'ফ্যান্টম স্ক্রু', banner: 'ফ্যান্টম স্ক্রু!', colorHex: '#EF4444', colorNum: 0xef4444, energyCost: 22, heatCost: 25, cooldown: 1.2, baseDamage: 15, range: 24, },
      pulse: { nameBn: 'ফ্যান্টম স্পাইডার', banner: 'ফ্যান্টম স্পাইডার ট্র্যাপ!', colorHex: '#F87171', colorNum: 0xf87171, energyCost: 30, heatCost: 22, cooldown: 3.8, baseDamage: 22, range: 20, },
      booster: { nameBn: 'ফ্যান্টম বুস্টার', banner: 'ফ্যান্টম বুস্টার অরবিট!', colorHex: '#DC2626', colorNum: 0xdc2626, energyCost: 20, heatCost: 0, cooldown: 3.8, baseDamage: 18, range: 15, },
      shield: { nameBn: 'শিল্ড মোড', banner: 'ফ্যান্টম শিল্ড মোড!', colorHex: '#F43F5E', colorNum: 0xf43f5e, energyCost: 15, heatCost: 0, cooldown: 4.8, baseDamage: 0, range: 5, },
      railgun: { nameBn: 'ডার্ক গ্লো', banner: 'ডার্ক গ্লো!', colorHex: '#EF4444', colorNum: 0xef4444, energyCost: 44, heatCost: 40, cooldown: 6.8, baseDamage: 42, range: 34, },
      dragon: { nameBn: 'ফ্যান্টম ব্লাড', banner: 'পাওয়ার কয়েন: ফ্যান্টম ব্লাড!', colorHex: '#F87171', colorNum: 0xf87171, energyCost: 0, heatCost: 0, cooldown: 1.0, baseDamage: 66, range: 30, },
    },
  },
];

export const WATCH_CARS: Record<WatchCarId, WatchCarProfile> = {
  bluewill: WATCH_CAR_LIST[0],
  avan: WATCH_CAR_LIST[1],
  blood: WATCH_CAR_LIST[2],
};
