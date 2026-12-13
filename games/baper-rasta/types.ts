import { PlayerInfo } from '@/lib/p2p/types';

export type BaperVehicleType =
  | 'rickshaw'
  | 'auto'
  | 'cng'
  | 'leguna'
  | 'pickup'
  | 'bus'
  | 'supercar';

export type DhakaWeatherMode = 'morning' | 'afternoon' | 'rain' | 'night';

export interface BaperVehicleSpec {
  type: BaperVehicleType;
  name: string;
  bnName: string;
  maxSpeed: number;
  accel: number;
  turnSpeed: number;
  drainRate: number;
  mass: number;
  width: number;
  length: number;
}

export const BAPER_VEHICLES: Record<BaperVehicleType, BaperVehicleSpec> = {
  rickshaw: {
    type: 'rickshaw',
    name: 'Pedal Rickshaw',
    bnName: 'প্যাডেল রিকশা',
    maxSpeed: 24,
    accel: 26,
    turnSpeed: 3.1,
    drainRate: 1.4,
    mass: 1.0,
    width: 1.35,
    length: 2.5,
  },
  auto: {
    type: 'auto',
    name: 'Battery Auto',
    bnName: 'দেশি টেসলা অটো',
    maxSpeed: 33,
    accel: 28,
    turnSpeed: 2.75,
    drainRate: 2.4,
    mass: 1.4,
    width: 1.75,
    length: 3.0,
  },
  cng: {
    type: 'cng',
    name: 'Dhaka CNG',
    bnName: 'সিএনজি অটো',
    maxSpeed: 37,
    accel: 28,
    turnSpeed: 2.75,
    drainRate: 2.8,
    mass: 1.5,
    width: 1.65,
    length: 2.85,
  },
  leguna: {
    type: 'leguna',
    name: 'Mirpur Leguna',
    bnName: 'মিরপুর লেগুনা',
    maxSpeed: 35,
    accel: 22,
    turnSpeed: 2.1,
    drainRate: 2.6,
    mass: 2.2,
    width: 2.05,
    length: 4.1,
  },
  pickup: {
    type: 'pickup',
    name: 'Pickup Van',
    bnName: 'পিকআপ ভ্যান',
    maxSpeed: 39,
    accel: 24,
    turnSpeed: 2.2,
    drainRate: 2.4,
    mass: 2.8,
    width: 2.15,
    length: 4.5,
  },
  bus: {
    type: 'bus',
    name: 'BRTC City Bus',
    bnName: 'বিআরটিসি বাস',
    maxSpeed: 34,
    accel: 18,
    turnSpeed: 1.75,
    drainRate: 2.2,
    mass: 5.5,
    width: 2.55,
    length: 8.2,
  },
  supercar: {
    type: 'supercar',
    name: 'Gulshan Supercar',
    bnName: 'গুলশান সুপারকার',
    maxSpeed: 48,
    accel: 34,
    turnSpeed: 2.85,
    drainRate: 3.3,
    mass: 2.0,
    width: 2.1,
    length: 4.3,
  },
};

export const BAPER_VEHICLE_ORDER: BaperVehicleType[] = [
  'auto',
  'rickshaw',
  'cng',
  'leguna',
  'pickup',
  'bus',
  'supercar',
];

export const DHAKA_ZONES = [
  { name: 'Shahbagh', bn: 'শাহবাগ', landmark: 'Shaheed Minar', start: 0, end: 240 },
  { name: 'Farmgate', bn: 'ফার্মগেট', landmark: 'Parliament & Ananda Cinema', start: 240, end: 480 },
  { name: 'Mirpur 10', bn: 'মিরপুর ১০', landmark: 'MRT-6 Metro Station', start: 480, end: 720 },
  { name: 'Hatirjheel', bn: 'হাতিরঝিল', landmark: 'Rainbow Arch Bridge', start: 720, end: 960 },
  { name: 'Gulistan', bn: 'গুলিস্তান', landmark: 'Curzon Hall', start: 960, end: 1200 },
  { name: 'Motijheel', bn: 'মতিঝিল', landmark: 'Baitul Mukarram', start: 1200, end: 1440 },
  { name: 'Jatrabari', bn: 'যাত্রাবাড়ী', landmark: 'Flyover Terminal', start: 1440, end: 1680 },
] as const;

export const SOUND_BOMB_LINES: string[] = [
  'রাস্তা কি তোর বাপের?!',
  'সাইড দে মামা, ব্রেক নাই!',
  'চার্জ শেষ, খুঁটি ধর!',
  'উল্টো পথে আসল মজা!',
  'সান্ডে মানডে ক্লোজ! চা-পানি দে!',
  'দেশি টেসলা ফুল স্পিড!',
  'টং দোকান উড়ায় দিলাম!',
  'ভাড়া ২০ টাকা বেশি দে!',
];

export interface PassengerOffer {
  zoneName: string;
  zoneBn: string;
  destZ: number;
  baseFare: number;
  haggled: boolean;
  patienceSec: number;
}

export interface BaperPlayer {
  id: string;
  slot: number;
  name: string;
  color: string;
  kind: PlayerInfo['kind'];
  x: number;
  z: number; // modular position in [0, LOOP_LEN) — driving forward decreases z
  distanceDriven: number;
  speed: number;
  rotY: number;
  brakeHoldSec: number;
  vehicleType: BaperVehicleType;
  battery: number; // 0..100
  isCharging: boolean;
  chargingPoleX: number;
  chargingPoleZ: number;
  nearPoleId: string | null;
  nearBribeBayId: string | null;
  pocketCash: number; // ৳ Earned passenger fares & hustles
  nationalLoss: number; // ৳ জাতীয় ক্ষতি
  comboMult: number; // 1..5
  comboTimer: number;
  mobAnger: number; // 0..100 প্রশাসনের ক্ষিপ্ততা (Admin Anger)
  mobDistance: number; // visual trailing distance behind rickshaw
  publicChaseMeters: number; // Remaining meters (starts at 100m when hitting a pedestrian, stops at 0)
  publicHitCount: number;
  carsBikesSmashed: number;
  wrecked: boolean;
  wreckReason: 'bus_truck' | 'admin_bust' | null;
  wrongSideActive: boolean;
  sergeantStop: boolean;
  sergeantCooldown: number;
  stunTimer: number;
  speechText: string;
  speechTimer: number;
  activeOffer: PassengerOffer | null;
  carryingPassenger: PassengerOffer | null;
  passengersDelivered: number;
  tongSmashed: number;
  conesSmashed: number;
  bribesPaid: number;
  wrongSideSec: number;
  wrecks: number;
  hornPulse: number;
}

export type TrafficKind = 'bus' | 'truck' | 'rickshaw' | 'car' | 'bike';

export interface TrafficVehicle {
  id: string;
  kind: TrafficKind;
  x: number;
  z: number; // modular [0, LOOP_LEN)
  speed: number;
  dir: 1 | -1; // -1 forward with player (-z); +1 oncoming (+z)
  color: string;
  width: number;
  length: number;
  smashedTimer: number; // > 0 when knocked out after car/bike smash
}

export type PropKind =
  | 'tong'
  | 'cone'
  | 'pole'
  | 'signal'
  | 'sergeant'
  | 'passenger_bay'
  | 'bribe_bay'
  | 'pedestrian';

export interface RoadProp {
  id: string;
  kind: PropKind;
  x: number;
  z: number; // modular [0, LOOP_LEN)
  smashed: boolean;
  respawnTimer: number;
  color?: string;
}

export interface BaperClientPose {
  x: number;
  z: number;
  rotY: number;
  speed: number;
}

export interface BaperInput {
  forward: number; // -1..1
  turn: number; // -1..1
  boost?: boolean;
  hookCharge?: boolean;
  bribeNowSeq?: number;
  hornSeq?: number;
  soundBombSeq?: number;
  switchVehicleSeq?: number;
  selectVehicle?: BaperVehicleType;
  weatherSeq?: number;
  haggleChoice?: { action: 'accept' | 'haggle' | 'decline'; seq: number };
  bribeChoice?: { choice: 'pay' | 'flee'; seq: number };
  speedMul?: number;
  turnMul?: number;
  drainMul?: number;
  chargeMul?: number;
  clientPose?: BaperClientPose;
}

export interface ChaosFeedItem {
  id: number;
  text: string;
  tone: 'chaos' | 'sergeant' | 'charge' | 'mob' | 'fare';
}

export interface BaperSnapshot {
  __full?: true;
  phase: 'RACING' | 'FINISHED';
  timeLeft: number;
  elapsed: number;
  weather: DhakaWeatherMode;
  signalRed: boolean;
  metroTrainZ: number;
  players: BaperPlayer[];
  traffic: TrafficVehicle[];
  props: RoadProp[];
  feed: ChaosFeedItem[];
}

export interface BaperFastDelta {
  __full: false;
  phase: 'RACING' | 'FINISHED';
  timeLeft: number;
  elapsed: number;
  weather: DhakaWeatherMode;
  signalRed: boolean;
  metroTrainZ: number;
  players: BaperPlayer[];
  trafficZ: number[];
  trafficSmashed: number[];
  smashedPropIds: string[];
  feed: ChaosFeedItem[];
}
