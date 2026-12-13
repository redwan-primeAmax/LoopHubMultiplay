import { PlayerTransportKind } from '@/lib/p2p/types';
import type { CharacterProfile } from '@/lib/character/characterProfile';

export const WORLD_HALF_SIZE = 220; // Expanded city + airport + Jurassic Dino Park + stunt park + railway
export const WORLD_BORDER = WORLD_HALF_SIZE - 4; // Visible solid perimeter border wall

export type VehicleCategory =
  | 'superbike'
  | 'cruiser'
  | 'scooter'
  | 'suv'
  | 'supercar'
  | 'monster'
  | 'helicopter'
  | 'plane'
  | 'tank'
  | 'truck'
  | 'police';

export type VehicleSpecialFx = 'none' | 'flames' | 'neon';

export type WeaponId = 'fists' | 'pistol' | 'ak47' | 'rpg' | 'grenade';

export type OutfitId = 'casual' | 'suit' | 'swat' | 'punk' | 'soldier' | 'rgb';

export type RgsPropKind =
  | 'ramp'
  | 'house'
  | 'tree'
  | 'square_prop'
  | 'triangle_prop'
  | 'crate'
  | 'barrier'
  | 'boostpad';

export type CreatureKind = 'trex' | 'raptor' | 'horse' | 'dog' | 'npc';

export interface VehicleSpec {
  code: string;
  modelId: string;
  name: string;
  category: VehicleCategory;
  defaultColor: string;
  accentColor: string;
  maxSpeed: number; // world units/sec (~x3.8 for km/h display)
  boostSpeed: number;
  accel: number;
  turnRate: number;
  canWheelie?: boolean;
  canFly?: boolean;
  canDropMissiles?: boolean;
  fx?: VehicleSpecialFx;
}

export interface WorldModifiers {
  nightMode: boolean;
  slowMotion: boolean;
  superJumpLevel: 0 | 1 | 2; // 0 normal, 1 super jump (1215), 2 ultra jump (1216)
}

export interface OpenWorldCommand {
  kind:
    | 'cheat'
    | 'paint'
    | 'outfit'
    | 'rgs_prop'
    | 'rgs_clear'
    | 'teleport'
    | 'weapon'
    | 'buy_item'
    | 'start_race'
    | 'hydrate_world';
  value: string;
  seq: number;
}

export interface OpenWorldClientPose {
  x: number;
  y: number;
  z: number;
  vy: number;
  rotY: number;
  speed: number;
  pitch?: number;
  roll?: number;
  steerAngle?: number;
  turretYaw?: number;
  vehicleId: string | null;
}

export interface OpenWorldInput {
  forward: number; // -1..+1 (throttle/brake in vehicle, camera-forward on foot)
  turn: number; // -1 (left) .. +1 (right) (steer in vehicle, camera-strafe on foot)
  turretTurn?: number; // -1..+1 Tank 360-degree turret rotation joystick
  cameraYaw?: number; // Player camera yaw (radians)
  cameraPitch?: number; // Camera vertical pitch for aiming bullets/RPG!
  aiming?: boolean; // ADS Tactical Aim toggle
  jump?: boolean;
  boost?: boolean; // Nitro / Sprint / Climb (Heli/Plane/Jetpack)
  descend?: boolean; // Brake / Wheelie (on bikes) / Descend (Heli/Plane)
  wheelie?: boolean;
  fire?: boolean; // Punch / Shoot Pistol / AK-47 / RPG / Grenade / Tank Cannon
  punch?: boolean; // Dedicated Fist melee swing
  throwGrenade?: boolean; // Quick Grenade toss
  deployGloo?: boolean; // Deploy protective Gloo Wall (5s recharge)
  toggleVehicle?: boolean;
  startRace?: boolean;
  command?: OpenWorldCommand;
  clientPose?: OpenWorldClientPose;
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
  minY?: number;
  skipRender?: boolean;
  glbVariant?: number;
  rotY?: number;
  isMansion?: boolean;
  isStore?: boolean;
  isAirportTower?: boolean;
  isHangar?: boolean;
  isShowroom?: boolean;
  isHospital?: boolean;
  isPoliceStation?: boolean;
  isConstruction?: boolean;
}

export interface StuntRamp {
  id: number;
  x: number;
  z: number;
  w: number;
  l: number;
  h: number;
  rotY: number;
  color: number;
}

export interface RgsProp {
  id: number;
  kind: RgsPropKind;
  x: number;
  z: number;
  rotY: number;
}

export interface GlooWall {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  ttl: number;
}

export type LootChestReward = 'ak47' | 'rpg' | 'grenades' | 'cash' | 'medkit';

export interface LootChest {
  id: number;
  x: number;
  y: number;
  z: number;
  reward: LootChestReward;
  amount: number;
  ttl: number;
  isAirdrop?: boolean;
}

export interface StuntRing {
  id: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  radius: number;
  cooldownSec: number;
}

export interface StreetRaceState {
  status: 'idle' | 'active' | 'finished';
  raceId: number;
  checkpoints: Array<{ x: number; z: number }>;
  checkpointByPlayer: Record<string, number>;
  winnerName?: string | null;
  cooldownSec: number;
}

export interface WorldCreature {
  id: string;
  kind: CreatureKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  hp: number;
  maxHp: number;
  ownerId?: string | null; // For spawned Horse / Dog companion
  homeX: number;
  homeZ: number;
  wanderAngle: number;
  patrolLeg?: number;
  pauseTimer?: number;
  state: 'idle' | 'walk' | 'run' | 'attack';
  variant: number;
  aggroTargetId?: string | null;
  aggroTimer?: number;
}

export interface PoliceUnit {
  id: string;
  x: number;
  z: number;
  rotY: number;
  speed: number;
  hp: number;
  maxHp: number;
  targetPlayerId: string | null;
  hitCooldown?: number;
}

export interface WorldProjectile {
  id: number;
  ownerId: string;
  kind: 'bullet' | 'rpg' | 'missile' | 'grenade';
  damage?: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ttl: number;
}

export interface WorldExplosion {
  id: number;
  x: number;
  y: number;
  z: number;
  age: number; // 0..0.7s
}

export interface HitEvent {
  id: number;
  shooterId: string;
  targetType: 'player' | 'creature' | 'police' | 'vehicle' | 'building' | 'chest';
}

export interface OpenWorldVehicle {
  id: string;
  modelId: string;
  name: string;
  category: VehicleCategory;
  x: number;
  y: number;
  z: number;
  vy: number;
  rotY: number;
  pitch: number; // wheelie / ramp / helicopter / plane nose pitch
  roll: number; // motorcycle corner lean / helicopter / plane bank
  speed: number;
  maxSpeed: number;
  boostSpeed: number;
  accel: number;
  turnRate: number;
  canWheelie: boolean;
  canFly: boolean;
  canDropMissiles?: boolean;
  fx: VehicleSpecialFx;
  color: string;
  accentColor: string;
  hp: number;
  maxHp: number;
  turretYaw?: number;
  driverId: string | null;
  maxSeats: number;
  passengerIds: string[];
  steerAngle?: number;
  spawnedByCheat?: boolean;
  brakeHoldSec?: number; // Smooth brake-to-stop before engaging reverse
  isTrafficNpc?: boolean;
  trafficAxis?: 'x' | 'z';
  trafficDir?: 1 | -1;
  trafficLaneCoord?: number;
  trafficSpeed?: number;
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
  seatIndex?: number; // 0 = Driver, 1..3 = Passenger seats
  hasJetpack: boolean;
  jetpackActive: boolean;
  health: number; // 0..100
  armor: number; // 0..100
  infinityHealth: boolean;
  wastedTimer?: number;
  wantedStars: number; // 0..5
  wantedEscapeTimer?: number;
  weapon: WeaponId;
  unlockedWeapons: WeaponId[];
  grenades: number;
  cash: number;
  glooCooldown: number; // 0..5s
  punchTimer?: number; // >0 while swinging fist
  outfitId: OutfitId;
  fireCooldown: number;
  stars: number;
  stuntScore: number;
  avatar?: CharacterProfile;
}

export interface CityStar {
  id: number;
  x: number;
  y: number;
  z: number;
  active: boolean;
}

export interface TrainState {
  progress: number; // 0..1 around the outer railway loop
  x: number;
  z: number;
  rotY: number;
}

export interface CheatToast {
  id: number;
  text: string;
  byName: string;
}

export interface OpenWorldSnapshot {
  __full?: true;
  elapsedMs: number;
  seed: number;
  modifiers: WorldModifiers;
  players: OpenWorldPlayer[];
  vehicles: OpenWorldVehicle[];
  stars: CityStar[];
  dynamicRamps: StuntRamp[];
  rgsProps: RgsProp[];
  glooWalls: GlooWall[];
  lootChests: LootChest[];
  nextChestAtMs: number;
  creatures: WorldCreature[];
  policeUnits: PoliceUnit[];
  projectiles: WorldProjectile[];
  explosions: WorldExplosion[];
  destroyedBuildingIds?: number[];
  hitEvents?: HitEvent[];
  stuntRings?: StuntRing[];
  streetRace?: StreetRaceState;
  train: TrainState;
  lastToast: CheatToast | null;
}

// Player tuple:
// [id, x, y, z, vy, rotY, speed, vehicleId, seatIndex, flagsBitmask, health, armor, wastedTimer, wantedStars, weaponIdx, outfitIdx, stars, stuntScore, cash, grenades, glooCooldown, punchTimer]
export type CompactOpenWorldPlayerTuple = [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  string | null,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

// Vehicle tuple: [id, x, y, z, vy, rotY, pitch, roll, speed, steerAngle, hp, turretYaw, driverId, passengerIds, color]
export type CompactOpenWorldVehicleTuple = [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string | null,
  string[],
  string,
];

export interface OpenWorldFastDelta {
  __full: false;
  t: number; // elapsedMs
  p: CompactOpenWorldPlayerTuple[];
  v: CompactOpenWorldVehicleTuple[];
  pol?: PoliceUnit[];
  pr?: WorldProjectile[];
  ex?: WorldExplosion[];
  gw?: GlooWall[];
  lc?: LootChest[];
  hi?: HitEvent[];
  sr?: number[]; // StuntRing cooldownSec list
  rc?: {
    s: 'idle' | 'active' | 'finished';
    id: number;
    cp: Record<string, number>;
    w?: string | null;
    cd: number;
  };
  tr: number; // trainProgress
  lt?: CheatToast | null;
}
