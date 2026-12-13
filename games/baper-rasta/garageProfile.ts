import { BAPER_GARAGE_CATEGORIES } from './garageCatalog';
import { BAPER_VEHICLES, BaperVehicleType, DhakaLang } from './types';

export { BAPER_GARAGE_CATEGORIES };

export type HoodArtId = 'lal_ful' | 'moyur' | 'nodi_nouka' | 'urojahaj' | 'sundarban_bagh';
export type LedStyleId = 'four_color' | 'biye_bari' | 'rainbow' | 'lal_sobuj';
export type StickerStyleId = 'none' | 'press' | 'doctor' | 'applied_plate' | 'ma_er_doa' | 'brake_nai';
export type BatteryKitId = 'four_battery' | 'five_battery' | 'lithium';

export interface BaperGarageLoadout {
  head: 'classic' | 'cap' | 'bandana' | 'bald';
  eyes: 'normal' | 'sunglass' | 'round' | 'fire';
  gamcha: 'red_check' | 'green_check' | 'gold' | 'none';
  lungi: 'blue_check' | 'red_check' | 'green_check' | 'gold_silk';
  shirt: 'white_genji' | 'striped' | 'panjabi' | 'neon_jersey';
  board: 'classic_dhaka' | 'baper_rasta' | 'mama_express' | 'gold_vip' | 'custom';
  customBoardText: string;
  hood: 'red_classic' | 'teal_dhaka' | 'yellow_taxi' | 'royal_purple';
  hoodArt: HoodArtId;
  lights: LedStyleId;
  jhalor: 'none' | 'red_gold' | 'rainbow' | 'emerald';
  sticker: StickerStyleId;
  roofGoat: 'none' | 'educated_goat';
  rearTail: 'none' | 'tiger_tail' | 'peacock_plume';
  extraHorn: 'classic' | 'bus_airhorn' | 'musical_dhaka';
  mirror: 'none' | 'round_chrome' | 'sport_twin';
  meter: 'none' | 'analog_meter' | 'digital_meter';
  flag: 'none' | 'bd_flag' | 'victory_flag';
  display: 'broken' | 'patched' | 'hd_lcd';
  battery: BatteryKitId;
  tires: 'stock' | 'grip_master' | 'racing_slick';
}

export interface BaperDailyTaskProgress {
  id: string;
  titleBn: string;
  titleEn: string;
  target: number;
  progress: number;
  rewardPocket: number;
  claimed: boolean;
}

export interface BaperDailyState {
  dateKey: string;
  tasks: BaperDailyTaskProgress[];
}

export interface TouchHudPrefs {
  scale: 'small' | 'large';
  swapped: boolean;
  opacity: number;
  tiltToSteer: boolean;
  leftPadOffset: { x: number; y: number };
  rightPadOffset: { x: number; y: number };
}

export interface BaperGarageProfile {
  coins: number;
  totalLifetimeLoss: number;
  bestRunLoss: number;
  owned: string[];
  unlockedVehicles: BaperVehicleType[];
  selectedVehicle: BaperVehicleType;
  loadout: BaperGarageLoadout;
}

export type GarageCategoryId = 'vehicles' | 'auto' | 'parts' | 'mama' | 'extra' | 'handle';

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
  customBoardText: 'বাপের রাস্তা',
  hood: 'teal_dhaka',
  hoodArt: 'lal_ful',
  lights: 'four_color',
  jhalor: 'none',
  sticker: 'none',
  roofGoat: 'none',
  rearTail: 'none',
  extraHorn: 'classic',
  mirror: 'none',
  meter: 'none',
  flag: 'none',
  display: 'broken',
  battery: 'four_battery',
  tires: 'stock',
};

const STORAGE_KEY = 'lanplay_baper_garage_v3';
const DAILY_KEY = 'lanplay_baper_daily_v1';
const HUD_KEY = 'lanplay_baper_touch_hud_v1';
const LANG_KEY = 'lanplay_baper_lang_v1';

export const DEFAULT_TOUCH_HUD: TouchHudPrefs = {
  scale: 'large',
  swapped: false,
  opacity: 0.9,
  tiltToSteer: false,
  leftPadOffset: { x: 0, y: 0 },
  rightPadOffset: { x: 0, y: 0 },
};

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
    coins: 400,
    totalLifetimeLoss: 0,
    bestRunLoss: 0,
    owned: buildDefaultOwned(),
    unlockedVehicles: ['auto', 'rickshaw'],
    selectedVehicle: 'auto',
    loadout: { ...DEFAULT_BAPER_LOADOUT },
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem('lanplay_baper_garage_v2');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<BaperGarageProfile>;
    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.floor(parsed.coins))
          : 400,
      totalLifetimeLoss:
        typeof parsed.totalLifetimeLoss === 'number'
          ? Math.max(0, Math.floor(parsed.totalLifetimeLoss))
          : 0,
      bestRunLoss:
        typeof parsed.bestRunLoss === 'number' ? Math.max(0, Math.floor(parsed.bestRunLoss)) : 0,
      owned: Array.isArray(parsed.owned)
        ? Array.from(new Set([...buildDefaultOwned(), ...parsed.owned]))
        : buildDefaultOwned(),
      unlockedVehicles: Array.isArray(parsed.unlockedVehicles)
        ? (Array.from(
            new Set(['auto', 'rickshaw', ...parsed.unlockedVehicles])
          ) as BaperVehicleType[])
        : ['auto', 'rickshaw'],
      selectedVehicle:
        parsed.selectedVehicle && BAPER_VEHICLES[parsed.selectedVehicle]
          ? parsed.selectedVehicle
          : 'auto',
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

export function getDriverRank(lifetimeLoss: number): {
  bn: string;
  en: string;
  nextAt: number;
} {
  if (lifetimeLoss >= 1200000)
    return { bn: 'ওস্তাদের ওস্তাদ', en: 'Master of Ostad', nextAt: 1200000 };
  if (lifetimeLoss >= 650000)
    return { bn: 'শব্দবোমা গুরু', en: 'Sound Bomb Guru', nextAt: 1200000 };
  if (lifetimeLoss >= 350000)
    return { bn: 'ফুটপাতের নবাব', en: 'Sidewalk Nawab', nextAt: 650000 };
  if (lifetimeLoss >= 150000)
    return { bn: 'জ্যামের রাজা', en: 'King of Traffic', nextAt: 350000 };
  if (lifetimeLoss >= 50000)
    return { bn: 'উল্টো পথের রাজা', en: 'Wrong-Way King', nextAt: 150000 };
  return { bn: 'নতুন অটো চালক', en: 'Rookie Auto Driver', nextAt: 50000 };
}

export function getBaperPerformanceMods(loadout: BaperGarageLoadout): {
  speedMul: number;
  turnMul: number;
  drainMul: number;
  chargeMul: number;
} {
  const tireSpeed =
    loadout.tires === 'racing_slick' ? 1.28 : loadout.tires === 'grip_master' ? 1.15 : 1.0;
  const battSpeed =
    loadout.battery === 'lithium' ? 1.16 : loadout.battery === 'five_battery' ? 1.05 : 1.0;
  const speedMul = Math.min(1.4, tireSpeed * battSpeed);
  const turnMul =
    loadout.tires === 'racing_slick' ? 1.24 : loadout.tires === 'grip_master' ? 1.12 : 1.0;
  const drainMul =
    loadout.battery === 'lithium' ? 0.62 : loadout.battery === 'five_battery' ? 0.8 : 1.0;
  const chargeMul =
    loadout.battery === 'lithium' ? 2.0 : loadout.battery === 'five_battery' ? 1.25 : 1.0;
  return { speedMul, turnMul, drainMul, chargeMul };
}

export function computeCoinsFromNationalLoss(nationalLoss: number): number {
  if (!Number.isFinite(nationalLoss) || nationalLoss <= 0) return 0;
  return Math.floor(nationalLoss / 100000) * 50;
}

const DAILY_TASK_POOL: Array<Omit<BaperDailyTaskProgress, 'progress' | 'claimed'>> = [
  { id: 'wrong_500', titleBn: 'উল্টো পথে ৫০০ মিটার চালান', titleEn: 'Drive 500m on Wrong Side', target: 500, rewardPocket: 180 },
  { id: 'bomb_5', titleBn: 'ট্রাফিকের কাছে ৫ বার শব্দবোমা ফাটান', titleEn: 'Trigger 5 Sound Bombs near Traffic', target: 5, rewardPocket: 150 },
  { id: 'pax_2', titleBn: '২ জন যাত্রী গন্তব্যে নামান', titleEn: 'Deliver 2 Passengers on time', target: 2, rewardPocket: 220 },
  { id: 'tong_3', titleBn: '৩টি টং দোকান ভেঙে দিন', titleEn: 'Smash 3 Tong Tea Stalls', target: 3, rewardPocket: 160 },
  { id: 'bribe_2', titleBn: 'মামাকে ২ বার চা-পানি দিন', titleEn: 'Pay Cha-Pani 2 times', target: 2, rewardPocket: 140 },
  { id: 'smash_5', titleBn: '৫টি গাড়ি বা বাইক চূর্ণ করুন', titleEn: 'Smash 5 Cars or Bikes', target: 5, rewardPocket: 200 },
];

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function loadDailyTasks(): BaperDailyState {
  const dateKey = todayKey();
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(DAILY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BaperDailyState;
        if (parsed.dateKey === dateKey && Array.isArray(parsed.tasks) && parsed.tasks.length === 3) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
  }
  const dayHash = dateKey.split('-').reduce((acc, v) => acc + parseInt(v, 10) * 13, 0);
  const picked: BaperDailyTaskProgress[] = [];
  for (let i = 0; i < 3; i++) {
    const t = DAILY_TASK_POOL[(dayHash + i * 2) % DAILY_TASK_POOL.length];
    picked.push({ ...t, progress: 0, claimed: false });
  }
  const init: BaperDailyState = { dateKey, tasks: picked };
  saveDailyTasks(init);
  return init;
}

export function saveDailyTasks(state: BaperDailyState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DAILY_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function loadTouchHudPrefs(): TouchHudPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_TOUCH_HUD };
  try {
    const raw = window.localStorage.getItem(HUD_KEY);
    if (!raw) return { ...DEFAULT_TOUCH_HUD };
    return { ...DEFAULT_TOUCH_HUD, ...(JSON.parse(raw) as Partial<TouchHudPrefs>) };
  } catch {
    return { ...DEFAULT_TOUCH_HUD };
  }
}

export function saveTouchHudPrefs(prefs: TouchHudPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HUD_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function loadSavedLang(): DhakaLang {
  if (typeof window === 'undefined') return 'bn';
  try {
    return window.localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'bn';
  } catch {
    return 'bn';
  }
}

export function saveSavedLang(lang: DhakaLang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
}
