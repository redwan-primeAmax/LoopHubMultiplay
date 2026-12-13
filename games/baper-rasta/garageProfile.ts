export interface BaperGarageLoadout {
  // 1. মামা
  head: 'classic' | 'cap' | 'bandana' | 'bald';
  eyes: 'normal' | 'sunglass' | 'round' | 'fire';
  gamcha: 'red_check' | 'green_check' | 'gold' | 'none';
  lungi: 'blue_check' | 'red_check' | 'green_check' | 'gold_silk';
  shirt: 'white_genji' | 'striped' | 'panjabi' | 'neon_jersey';

  // 2. অটো/রিকশা
  board: 'classic_dhaka' | 'baper_rasta' | 'mama_express' | 'gold_vip';
  hood: 'red_classic' | 'teal_dhaka' | 'yellow_taxi' | 'royal_purple';
  lights: 'standard' | 'disco_led' | 'halogen_gold' | 'cyber_blue';
  jhalor: 'none' | 'red_gold' | 'rainbow' | 'emerald';
  sticker: 'none' | 'ma_er_doa' | 'brake_nai' | 'dhaka_king';

  // 3. বাড়তি
  roofGoat: 'none' | 'educated_goat';
  rearTail: 'none' | 'tiger_tail' | 'peacock_plume';
  extraHorn: 'classic' | 'bus_airhorn' | 'musical_dhaka';

  // 4. হ্যান্ডেল
  mirror: 'none' | 'round_chrome' | 'sport_twin';
  meter: 'none' | 'analog_meter' | 'digital_meter';
  flag: 'none' | 'bd_flag' | 'victory_flag';
  display: 'broken' | 'patched' | 'hd_lcd';

  // 5. পার্টস
  battery: 'stock' | 'lithium_pro' | 'tesla_deshi';
  tires: 'stock' | 'grip_master' | 'racing_slick';
}

export interface BaperGarageProfile {
  coins: number;
  owned: string[]; // "slot:value"
  loadout: BaperGarageLoadout;
}

export type GarageCategoryId = 'mama' | 'auto' | 'extra' | 'handle' | 'parts';

export interface GarageOption {
  value: string;
  label: string;
  cost: number;
  desc?: string;
}

export interface GarageSlotDef {
  slot: keyof BaperGarageLoadout;
  label: string;
  options: GarageOption[];
}

export interface GarageCategoryDef {
  id: GarageCategoryId;
  label: string;
  slots: GarageSlotDef[];
}

export const DEFAULT_BAPER_LOADOUT: BaperGarageLoadout = {
  head: 'classic',
  eyes: 'normal',
  gamcha: 'red_check',
  lungi: 'blue_check',
  shirt: 'white_genji',
  board: 'classic_dhaka',
  hood: 'teal_dhaka',
  lights: 'standard',
  jhalor: 'none',
  sticker: 'none',
  roofGoat: 'none',
  rearTail: 'none',
  extraHorn: 'classic',
  mirror: 'none',
  meter: 'none',
  flag: 'none',
  display: 'broken', // ডিফল্ট ভাঙা ডিসপ্লে
  battery: 'stock',
  tires: 'stock',
};

export const BAPER_GARAGE_CATEGORIES: GarageCategoryDef[] = [
  {
    id: 'mama',
    label: 'মামা',
    slots: [
      {
        slot: 'head',
        label: 'মাথা',
        options: [
          { value: 'classic', label: 'দেশি চুল', cost: 0 },
          { value: 'cap', label: 'লাল টুপি', cost: 40 },
          { value: 'bandana', label: 'ফিতা বাঁধা', cost: 60 },
          { value: 'bald', label: 'চকচকে টাক', cost: 50 },
        ],
      },
      {
        slot: 'eyes',
        label: 'চোখ',
        options: [
          { value: 'normal', label: 'সাধারণ চোখ', cost: 0 },
          { value: 'sunglass', label: 'কালো চশমা', cost: 50 },
          { value: 'round', label: 'গোল চশমা', cost: 70 },
          { value: 'fire', label: 'আগুন চোখ', cost: 120 },
        ],
      },
      {
        slot: 'gamcha',
        label: 'গামছা',
        options: [
          { value: 'red_check', label: 'লাল গামছা', cost: 0 },
          { value: 'green_check', label: 'সবুজ গামছা', cost: 35 },
          { value: 'gold', label: 'সোনালী গামছা', cost: 80 },
          { value: 'none', label: 'গামছা ছাড়া', cost: 0 },
        ],
      },
      {
        slot: 'lungi',
        label: 'লুঙ্গি',
        options: [
          { value: 'blue_check', label: 'নীল চেক লুঙ্গি', cost: 0 },
          { value: 'red_check', label: 'লাল চেক লুঙ্গি', cost: 40 },
          { value: 'green_check', label: 'সবুজ লুঙ্গি', cost: 45 },
          { value: 'gold_silk', label: 'সিল্ক লুঙ্গি', cost: 95 },
        ],
      },
      {
        slot: 'shirt',
        label: 'শার্ট',
        options: [
          { value: 'white_genji', label: 'সাদা গেঞ্জি', cost: 0 },
          { value: 'striped', label: 'ডোরাকাটা শার্ট', cost: 45 },
          { value: 'panjabi', label: 'পাঞ্জাবি', cost: 75 },
          { value: 'neon_jersey', label: 'নিয়ন জার্সি', cost: 110 },
        ],
      },
    ],
  },
  {
    id: 'auto',
    label: 'অটো/রিকশা',
    slots: [
      {
        slot: 'board',
        label: 'বোর্ড',
        options: [
          { value: 'classic_dhaka', label: 'ঢাকা ক্লাসিক', cost: 0 },
          { value: 'baper_rasta', label: 'বাপের রাস্তা', cost: 50 },
          { value: 'mama_express', label: 'মামা এক্সপ্রেস', cost: 75 },
          { value: 'gold_vip', label: 'সোনালী VIP', cost: 140 },
        ],
      },
      {
        slot: 'hood',
        label: 'হুড',
        options: [
          { value: 'teal_dhaka', label: 'ঢাকা টিল', cost: 0 },
          { value: 'red_classic', label: 'লাল রিকশা', cost: 40 },
          { value: 'yellow_taxi', label: 'হলুদ ট্যাক্সি', cost: 65 },
          { value: 'royal_purple', label: 'রয়্যাল পার্পল', cost: 100 },
        ],
      },
      {
        slot: 'lights',
        label: 'বাতি',
        options: [
          { value: 'standard', label: 'সাধারণ বাতি', cost: 0 },
          { value: 'halogen_gold', label: 'সোনালী হ্যালোজেন', cost: 55 },
          { value: 'cyber_blue', label: 'নীল LED', cost: 85 },
          { value: 'disco_led', label: 'ডিস্কো ঝিলিক', cost: 130 },
        ],
      },
      {
        slot: 'jhalor',
        label: 'ঝালর',
        options: [
          { value: 'none', label: 'ঝালর নেই', cost: 0 },
          { value: 'red_gold', label: 'লাল-সোনালী ঝালর', cost: 50 },
          { value: 'emerald', label: 'সবুজ ঝালর', cost: 60 },
          { value: 'rainbow', label: 'রঙধনু ঝালর', cost: 110 },
        ],
      },
      {
        slot: 'sticker',
        label: 'স্টিকার',
        options: [
          { value: 'none', label: 'স্টিকার নেই', cost: 0 },
          { value: 'ma_er_doa', label: 'মায়ের দোয়া', cost: 35 },
          { value: 'brake_nai', label: 'ব্রেক নাই!', cost: 55 },
          { value: 'dhaka_king', label: 'ঢাকা কিং', cost: 90 },
        ],
      },
    ],
  },
  {
    id: 'extra',
    label: 'বাড়তি',
    slots: [
      {
        slot: 'roofGoat',
        label: 'ছাদে শিক্ষিত ছাগল',
        options: [
          { value: 'none', label: 'নেই', cost: 0 },
          {
            value: 'educated_goat',
            label: 'শিক্ষিত ছাগল (চশমা+টুপি)',
            cost: 150,
            desc: 'ছাদে বসে জ্ঞান দেয়',
          },
        ],
      },
      {
        slot: 'rearTail',
        label: 'পেছনে লেজ',
        options: [
          { value: 'none', label: 'নেই', cost: 0 },
          { value: 'tiger_tail', label: 'বাঘের লেজ', cost: 70 },
          { value: 'peacock_plume', label: 'ময়ূর পালক', cost: 110 },
        ],
      },
      {
        slot: 'extraHorn',
        label: 'হর্ন',
        options: [
          { value: 'classic', label: 'টুন-টুন হর্ন', cost: 0 },
          { value: 'bus_airhorn', label: 'বাসের এয়ার হর্ন', cost: 80 },
          { value: 'musical_dhaka', label: 'মিউজিক্যাল হর্ন', cost: 120 },
        ],
      },
    ],
  },
  {
    id: 'handle',
    label: 'হ্যান্ডেল',
    slots: [
      {
        slot: 'mirror',
        label: 'আয়না',
        options: [
          { value: 'none', label: 'আয়না নেই', cost: 0 },
          { value: 'round_chrome', label: 'গোল ক্রোম আয়না', cost: 40 },
          { value: 'sport_twin', label: 'স্পোর্টস ডাবল আয়না', cost: 85 },
        ],
      },
      {
        slot: 'meter',
        label: 'মিটার',
        options: [
          { value: 'none', label: 'মিটার নেই', cost: 0 },
          { value: 'analog_meter', label: 'কাঁটা মিটার', cost: 45 },
          { value: 'digital_meter', label: 'ডিজিটাল মিটার', cost: 90 },
        ],
      },
      {
        slot: 'flag',
        label: 'পতাকা',
        options: [
          { value: 'none', label: 'পতাকা নেই', cost: 0 },
          { value: 'bd_flag', label: 'লাল-সবুজ পতাকা', cost: 35 },
          { value: 'victory_flag', label: 'বিজয় পতাকা', cost: 80 },
        ],
      },
      {
        slot: 'display',
        label: 'ডিসপ্লে',
        options: [
          { value: 'broken', label: 'ভাঙা ডিসপ্লে (ডিফল্ট)', cost: 0 },
          { value: 'patched', label: 'টেপ মারা ডিসপ্লে', cost: 45 },
          { value: 'hd_lcd', label: 'নতুন HD ডিসপ্লে', cost: 110 },
        ],
      },
    ],
  },
  {
    id: 'parts',
    label: 'পার্টস',
    slots: [
      {
        slot: 'battery',
        label: 'ব্যাটারি পাওয়ার',
        options: [
          { value: 'stock', label: 'সাধারণ ব্যাটারি (১×)', cost: 0, desc: 'স্ট্যান্ডার্ড চার্জ' },
          {
            value: 'lithium_pro',
            label: 'লিথিয়াম প্রো (১.৪×)',
            cost: 100,
            desc: 'ধীরে চার্জ কমে ও দ্রুত চার্জ হয়',
          },
          {
            value: 'tesla_deshi',
            label: 'দেশি টেসলা ব্যাটারি (২×)',
            cost: 220,
            desc: 'ডাবল ব্যাকআপ ও টার্বো চার্জ',
          },
        ],
      },
      {
        slot: 'tires',
        label: 'টায়ার',
        options: [
          { value: 'stock', label: 'সাধারণ টায়ার', cost: 0, desc: 'স্ট্যান্ডার্ড স্পিড' },
          {
            value: 'grip_master',
            label: 'গ্রিপ মাস্টার (+১৫%)',
            cost: 90,
            desc: 'বেশি গতি ও স্মুথ টার্ন',
          },
          {
            value: 'racing_slick',
            label: 'রেসিং টায়ার (+৩০%)',
            cost: 200,
            desc: 'সর্বোচ্চ স্পিড ও কন্ট্রোল',
          },
        ],
      },
    ],
  },
];

const STORAGE_KEY = 'lanplay_baper_garage_v2';

function buildDefaultOwned(): string[] {
  const owned: string[] = [];
  for (const cat of BAPER_GARAGE_CATEGORIES) {
    for (const s of cat.slots) {
      for (const opt of s.options) {
        if (opt.cost === 0) owned.push(`${s.slot}:${opt.value}`);
      }
    }
  }
  return owned;
}

export function loadBaperGarageProfile(): BaperGarageProfile {
  const fallback: BaperGarageProfile = {
    coins: 120,
    owned: buildDefaultOwned(),
    loadout: { ...DEFAULT_BAPER_LOADOUT },
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<BaperGarageProfile>;
    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : 120,
      owned: Array.isArray(parsed.owned)
        ? Array.from(new Set([...buildDefaultOwned(), ...parsed.owned]))
        : buildDefaultOwned(),
      loadout: {
        ...DEFAULT_BAPER_LOADOUT,
        ...(parsed.loadout || {}),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveBaperGarageProfile(profile: BaperGarageProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * 50 Coins per ৳1,00,000 National Loss
 */
export function computeCoinsFromNationalLoss(nationalLoss: number): number {
  if (!Number.isFinite(nationalLoss) || nationalLoss <= 0) return 0;
  return Math.floor(nationalLoss / 100000) * 50;
}

export function getBaperPerformanceMods(loadout: BaperGarageLoadout): {
  speedMul: number;
  turnMul: number;
  drainMul: number;
  chargeMul: number;
} {
  const speedMul =
    loadout.tires === 'racing_slick' ? 1.3 : loadout.tires === 'grip_master' ? 1.15 : 1.0;
  const turnMul =
    loadout.tires === 'racing_slick' ? 1.24 : loadout.tires === 'grip_master' ? 1.12 : 1.0;
  const drainMul =
    loadout.battery === 'tesla_deshi' ? 0.52 : loadout.battery === 'lithium_pro' ? 0.72 : 1.0;
  const chargeMul =
    loadout.battery === 'tesla_deshi' ? 1.85 : loadout.battery === 'lithium_pro' ? 1.35 : 1.0;
  return { speedMul, turnMul, drainMul, chargeMul };
}
