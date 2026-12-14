import { PlayerInfo } from '@/lib/p2p/types';

export {
  BAPER_VEHICLE_ORDER,
  BAPER_VEHICLES,
  DHAKA_ZONES,
  SATIRICAL_BILLBOARDS,
  SHOWCASE_CHALLENGES,
  SOUND_BOMB_LINES,
  ZONE_BY_ID,
} from './constants';

export type BaperVehicleType =
  | 'rickshaw'
  | 'auto'
  | 'cng'
  | 'leguna'
  | 'pickup'
  | 'bus'
  | 'supercar';

export type DhakaTimeOfDay = 'morning' | 'noon' | 'evening' | 'night';
export type DhakaWeatherKind = 'clear' | 'rain' | 'fog';
export type DhakaWeatherMode = 'morning' | 'afternoon' | 'rain' | 'night';
export type DhakaLang = 'bn' | 'en';

export type BaperZoneId =
  | 'shahbagh'
  | 'gulistan'
  | 'mirpur10'
  | 'uttara'
  | 'padma_bridge'
  | 'chattogram'
  | 'sylhet'
  | 'rajshahi'
  | 'khulna'
  | 'barishal'
  | 'rangpur'
  | 'mymensingh';

export type BaperGameMode =
  | 'free_roam'
  | 'don_vs_mama'
  | 'future_park'
  | 'tesla_vs_plane';

export type CameraViewMode = 0 | 1 | 2 | 3 | 4 | 5;

export interface BaperVehicleSpec {
  type: BaperVehicleType;
  name: string;
  bnName: string;
  unlockCost: number;
  maxSpeed: number;
  accel: number;
  turnSpeed: number;
  drainRate: number;
  mass: number;
  width: number;
  length: number;
}

export interface DhakaZoneDef {
  id: BaperZoneId;
  name: string;
  bn: string;
  landmark: string;
  landmarkBn: string;
  start: number;
  end: number;
  spawnZ: number;
}

export interface ShowcaseChallengeDef {
  id: Exclude<BaperGameMode, 'free_roam'>;
  titleBn: string;
  titleEn: string;
  routeBn: string;
  routeEn: string;
  descBn: string;
  descEn: string;
  targetDistM: number;
  timeLimitSec: number;
  rewardPocket: number;
  startZone: BaperZoneId;
}

export interface SatiricalBillboardDef {
  id: string;
  brand: string;
  headline: string;
  subline: string;
  bg: string;
  border: string;
}

export interface PassengerOffer {
  zoneName: string;
  zoneBn: string;
  destZ: number;
  baseFare: number;
  haggled: boolean;
  patienceSec: number;
  maxPatienceSec: number;
  navPromptBn: string;
  navPromptEn: string;
  archetypeLabel?: string;
  speedWeight?: boolean;
  noCrashBonus?: boolean;
}

export interface BaperPlayer {
  id: string;
  slot: number;
  name: string;
  color: string;
  kind: PlayerInfo['kind'];
  x: number;
  z: number;
  distanceDriven: number;
  speed: number;
  rotY: number;
  brakeHoldSec: number;
  vehicleType: BaperVehicleType;
  battery: number;
  isCharging: boolean;
  chargingPoleX: number;
  chargingPoleZ: number;
  nearPoleId: string | null;
  nearBribeBayId: string | null;
  pocketCash: number;
  nationalLoss: number;
  comboMult: number;
  comboTimer: number;
  mobAnger: number;
  mobDistance: number;
  publicChaseMeters: number;
  mobCount: number;
  sandalAlertTimer: number;
  publicHitCount: number;
  carsBikesSmashed: number;
  soundBombsNearTraffic: number;
  wrecked: boolean;
  wreckReason: 'bus_truck' | 'mob_beating' | 'admin_bust' | 'showcase_win' | 'showcase_fail' | 'time_up' | null;
  jumpY?: number;
  jumpVy?: number;
  mobGrabbers?: number;
  nearMissCooldown?: number;
  wrongSideActive: boolean;
  sergeantStop: boolean;
  sergeantCooldown: number;
  bribeCost: number;
  fotaStoppedTimer: number;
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
  wrongSideMeters: number;
  wrecks: number;
  hornPulse: number;
  boardText: string;
  hoodArt: string;
  ledStyle: string;
  stickerStyle: string;
}

export type TrafficKind = 'bus' | 'truck' | 'rickshaw' | 'car' | 'bike' | 'vip';

export interface TrafficVehicle {
  id: string;
  kind: TrafficKind;
  x: number;
  z: number;
  speed: number;
  dir: 1 | -1;
  color: string;
  width: number;
  length: number;
  smashedTimer: number;
}

export type PropKind =
  | 'tong'
  | 'cone'
  | 'pole'
  | 'signal'
  | 'sergeant'
  | 'passenger_bay'
  | 'bribe_bay'
  | 'pedestrian'
  | 'pothole'
  | 'manhole'
  | 'oborodh'
  | 'fota'
  | 'thief';

export interface RoadProp {
  id: string;
  kind: PropKind;
  x: number;
  z: number;
  smashed: boolean;
  respawnTimer: number;
  color?: string;
  speed?: number;
}

export interface BaperClientPose {
  x: number;
  z: number;
  rotY: number;
  speed: number;
}

export interface BaperInput {
  forward: number;
  turn: number;
  boost?: boolean;
  hookCharge?: boolean;
  bribeNowSeq?: number;
  hornSeq?: number;
  soundBombSeq?: number;
  switchVehicleSeq?: number;
  selectVehicle?: BaperVehicleType;
  weatherSeq?: number;
  setTimeOfDay?: DhakaTimeOfDay;
  setWeatherKind?: DhakaWeatherKind;
  startMode?: {
    mode: BaperGameMode;
    zone: BaperZoneId | 'random';
    seq: number;
  };
  haggleChoice?: { action: 'accept' | 'haggle' | 'decline'; seq: number };
  bribeChoice?: { choice: 'pay' | 'flee'; seq: number };
  speedMul?: number;
  turnMul?: number;
  drainMul?: number;
  chargeMul?: number;
  boardText?: string;
  hoodArt?: string;
  ledStyle?: string;
  stickerStyle?: string;
  clientPose?: BaperClientPose;
}

export interface ChaosFeedItem {
  id: number;
  text: string;
  tone: 'chaos' | 'sergeant' | 'charge' | 'mob' | 'fare' | 'event';
}

export interface StreetAlertState {
  kind: 'vip' | 'oborodh' | 'fota' | 'thief' | 'wrong_way_hazard' | 'mama';
  textBn: string;
  textEn: string;
  distM: number;
  dirArrow: 'left' | 'center' | 'right';
}

export interface BaperSnapshot {
  __full?: true;
  phase: 'RACING' | 'FINISHED';
  mode: BaperGameMode;
  startZone: BaperZoneId;
  timeLeft: number;
  elapsed: number;
  timeOfDay: DhakaTimeOfDay;
  weatherKind: DhakaWeatherKind;
  weather: DhakaWeatherMode;
  signalRed: boolean;
  metroTrainZ: number;
  planeZ: number;
  showcasePlaneZ: number;
  thiefClockSec: number;
  thiefActive: boolean;
  players: BaperPlayer[];
  traffic: TrafficVehicle[];
  props: RoadProp[];
  feed: ChaosFeedItem[];
}

export interface BaperFastDelta {
  __full: false;
  phase: 'RACING' | 'FINISHED';
  mode: BaperGameMode;
  startZone: BaperZoneId;
  timeLeft: number;
  elapsed: number;
  timeOfDay: DhakaTimeOfDay;
  weatherKind: DhakaWeatherKind;
  weather: DhakaWeatherMode;
  signalRed: boolean;
  metroTrainZ: number;
  planeZ: number;
  showcasePlaneZ: number;
  thiefClockSec: number;
  thiefActive: boolean;
  players: BaperPlayer[];
  trafficZ: number[];
  trafficX: number[];
  trafficSmashed: number[];
  thiefZ?: number;
  fotaZ?: number;
  smashedPropIds: string[];
  feed: ChaosFeedItem[];
}
