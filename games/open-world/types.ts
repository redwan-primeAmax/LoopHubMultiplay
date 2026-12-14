import { PlayerTransportKind } from '@/lib/p2p/types';
import type { CharacterProfile } from '@/lib/character/characterProfile';

export const WORLD_HALF_SIZE = 280; // 560x560 3-Zone Open World: City 1 + Ramp City 2 + Airport/Military/Dino/Waterfront City 3
export const WORLD_BORDER = WORLD_HALF_SIZE - 4;

export type VehicleCategory =
  | 'superbike'
  | 'cruiser'
  | 'scooter'
  | 'cycle'
  | 'cng'
  | 'suv'
  | 'supercar'
  | 'monster'
  | 'helicopter'
  | 'plane'
  | 'tank'
  | 'truck'
  | 'heavy_machinery'
  | 'police'
  | 'boat'
  | 'ufo'
  | 'balloon';

export type VehicleSpecialFx = 'none' | 'flames' | 'neon' | 'invisible';

export type WeaponId =
  | 'fists'
  | 'pistol'
  | 'shotgun'
  | 'ak47'
  | 'sniper'
  | 'minigun'
  | 'rpg'
  | 'stickybomb'
  | 'grenade';

export type OutfitId =
  | 'casual'
  | 'tattoo002'
  | 'police'
  | 'army'
  | 'stunt'
  | 'cyber'
  | 'suit'
  | 'swat'
  | 'punk'
  | 'soldier'
  | 'rgb';

export type PlayerScaleMode = 'normal' | 'small' | 'giant';

export type CameraMode = 0 | 1 | 2 | 3; // 0: TPP Follow, 1: Far/Cinematic, 2: FPP Cockpit/Hands, 3: Free-Fly Drone
export type ControlLayoutMode = 'buttons' | 'wheel' | 'tilt';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type GameModeId = 'freeroam' | 'megaramp' | 'zombies' | 'race' | 'mission' | 'drag' | 'sandbox';
export type MegaRampCourseId = 1 | 2 | 3 | 4 | 5;
export type MissionType = 'coin_run' | 'zombie_wave' | 'dino_hunt';
export type BlockKind = 'block_concrete' | 'block_grass' | 'block_wood' | 'block_tree';

export type RgsPropKind =
  | 'ramp'
  | 'house'
  | 'tree'
  | 'square_prop'
  | 'triangle_prop'
  | 'crate'
  | 'barrier'
  | 'boostpad'
  | 'b1'
  | 'b2'
  | 'b3'
  | 'b4'
  | 'b5'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'p1'
  | 'p2'
  | 'p3'
  | 'p4'
  | 'p5'
  | 'p6'
  | 'p7'
  | 'p8'
  | 'p9'
  | 'p10'
  | 'p11'
  | 'p12'
  | 'p13'
  | 'p14'
  | 'c1'
  | 'c2'
  | 'c3'
  | 'c4'
  | 'c5'
  | 'c6'
  | 'c7'
  | 'm1'
  | 'm2'
  | 'm3'
  | 'm4'
  | 'm5'
  | 't1'
  | 't2'
  | 't3'
  | 't4'
  | 't5';

export type CreatureKind =
  | 'trex'
  | 'raptor'
  | 'spinosaurus'
  | 'brachiosaurus'
  | 'dragon'
  | 'horse'
  | 'elephant'
  | 'buffalo'
  | 'dog'
  | 'npc'
  | 'zombie'
  | 'soldier';

export interface VehicleSpec {
  code: string;
  modelId: string;
  name: string;
  category: VehicleCategory;
  defaultColor: string;
  accentColor: string;
  maxSpeed: number;
  boostSpeed: number;
  accel: number;
  turnRate: number;
  canWheelie?: boolean;
  canFly?: boolean;
  canFloat?: boolean;
  canDropMissiles?: boolean;
  fx?: VehicleSpecialFx;
}

export interface VehicleModState {
  finish: 'gloss' | 'metallic' | 'matte' | 'rgb';
  frontWheelScale: number;
  rearWheelScale: number;
  rimStyle: 'stock' | 'sport' | 'offroad' | 'neon';
  suspensionLift: number;
  underglow: boolean;
  underglowColor: string;
  headlightsOn: boolean;
  invisible?: boolean;
}

export interface WorldModifiers {
  nightMode: boolean;
  slowMotion: boolean;
  superJumpLevel: 0 | 1 | 2;
  moonGravity: boolean;
  zombieMode: boolean;
  extraNpcs: boolean;
  extraTraffic: boolean;
  npdanceUntilMs: number;
  houseColor: string;
  phoneColor: string;
  gameMode: GameModeId;
  rampCourse?: MegaRampCourseId;
  horrorMode?: boolean;
}

export interface OpenWorldCommand {
  kind:
    | 'cheat'
    | 'paint'
    | 'mod_vehicle'
    | 'outfit'
    | 'scale'
    | 'rgs_prop'
    | 'rgs_text'
    | 'rgs_preset'
    | 'rgs_clear'
    | 'teleport'
    | 'weapon'
    | 'buy_item'
    | 'start_race'
    | 'train_ctrl'
    | 'detonate_sticky'
    | 'game_mode'
    | 'start_mission'
    | 'select_ramp_course'
    | 'start_drag'
    | 'place_block'
    | 'remove_block'
    | 'hydrate_world';
  value: string;
  seq: number;
}

export interface OpenWorldClientPose {
  x: number;
  y: number;
  z: number;
  vy: number;
  knockVx?: number;
  knockVz?: number;
  knockSpin?: number;
  rotY: number;
  speed: number;
  pitch?: number;
  roll?: number;
  steerAngle?: number;
  turretYaw?: number;
  vehicleId: string | null;
  mountCreatureId?: string | null;
}

export interface OpenWorldInput {
  forward: number;
  turn: number;
  turretTurn?: number;
  cameraYaw?: number;
  cameraPitch?: number;
  aiming?: boolean;
  jump?: boolean;
  boost?: boolean;
  descend?: boolean;
  wheelie?: boolean;
  handbrake?: boolean;
  fire?: boolean;
  punch?: boolean;
  throwGrenade?: boolean;
  deployGloo?: boolean;
  toggleVehicle?: boolean;
  toggleHeadlights?: boolean;
  emoteDance?: boolean;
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
  isHouse2?: boolean;
  isHouse3?: boolean;
  isStore?: boolean;
  isPetrolPump?: boolean;
  isAirportTower?: boolean;
  isAirportTerminal?: boolean;
  isHangar?: boolean;
  isShowroom?: boolean;
  isHospital?: boolean;
  isPoliceStation?: boolean;
  isConstruction?: boolean;
  isMilitaryBase?: boolean;
  isVillageHut?: boolean;
  isRailwayStation?: boolean;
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
  y?: number;
}

export interface RgsProp {
  id: number;
  kind: RgsPropKind;
  x: number;
  z: number;
  rotY: number;
  y?: number;
  color?: string;
  hp?: number;
  maxHp?: number;
}

export interface StickyBomb {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  attachedType: 'ground' | 'vehicle' | 'creature' | 'train';
  targetId?: string;
  localX: number;
  localY: number;
  localZ: number;
  ttl: number;
}

export interface ExplosiveProp {
  id: number;
  kind: 'gas_cylinder' | 'fuel_tank' | 'petrol_pump';
  x: number;
  y: number;
  z: number;
  hp: number;
  respawnTimer: number;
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

export type LootChestReward = 'ak47' | 'rpg' | 'sniper' | 'minigun' | 'grenades' | 'cash' | 'medkit';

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

export interface AiRaceOpponent {
  id: string;
  name: string;
  color: string;
  modelId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  cpIndex: number;
  finished?: boolean;
}

export interface StreetRaceState {
  status: 'idle' | 'countdown' | 'active' | 'finished';
  raceId: number;
  countdownSec: number;
  checkpoints: Array<{ x: number; z: number }>;
  checkpointByPlayer: Record<string, number>;
  aiRacers: AiRaceOpponent[];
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
  ownerId?: string | null;
  riderId?: string | null;
  rideable?: boolean;
  canFly?: boolean;
  homeX: number;
  homeZ: number;
  wanderAngle: number;
  patrolLeg?: number;
  pauseTimer?: number;
  state: 'idle' | 'walk' | 'run' | 'attack' | 'dance' | 'flee';
  variant: number;
  aggroTargetId?: string | null;
  aggroTimer?: number;
}

export interface PoliceUnit {
  id: string;
  kind: 'suv' | 'heli' | 'officer';
  gender?: 'male' | 'female';
  x: number;
  y: number;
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
  kind: 'bullet' | 'rpg' | 'missile' | 'grenade' | 'firebreath';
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
  age: number;
}

export interface HitEvent {
  id: number;
  shooterId: string;
  targetType: 'player' | 'creature' | 'police' | 'vehicle' | 'building' | 'chest' | 'rgs';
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
  knockVx?: number;
  knockVz?: number;
  knockSpin?: number;
  rotY: number;
  pitch: number;
  roll: number;
  speed: number;
  maxSpeed: number;
  boostSpeed: number;
  accel: number;
  turnRate: number;
  canWheelie: boolean;
  canFly: boolean;
  canFloat?: boolean;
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
  isDrifting?: boolean;
  mods?: VehicleModState;
  spawnedByCheat?: boolean;
  brakeHoldSec?: number;
  isTrafficNpc?: boolean;
  trafficAxis?: 'x' | 'z';
  trafficDir?: 1 | -1;
  trafficLaneCoord?: number;
  trafficSpeed?: number;
  trafficStuckSec?: number;
  trafficTurnCooldown?: number;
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
  mountCreatureId?: string | null;
  seatIndex?: number;
  hasJetpack: boolean;
  jetpackActive: boolean;
  health: number;
  armor: number;
  stamina: number;
  infinityHealth: boolean;
  wastedTimer?: number;
  ragdollTimer?: number;
  danceTimer?: number;
  wantedStars: number;
  wantedEscapeTimer?: number;
  weapon: WeaponId;
  unlockedWeapons: WeaponId[];
  grenades: number;
  cash: number;
  glooCooldown: number;
  punchTimer?: number;
  outfitId: OutfitId;
  scaleMode: PlayerScaleMode;
  fireCooldown: number;
  stars: number;
  stuntScore: number;
  isSwimming?: boolean;
  lastJumpDistM?: number;
  bestJumpDistM?: number;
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
  progress: number;
  x: number;
  z: number;
  rotY: number;
  direction: -1 | 0 | 1;
  speedTier: 'slow' | 'express' | 'bullet';
  trainKind?: 'express' | 'freight';
  hornAtMs: number;
}

export interface CheatToast {
  id: number;
  text: string;
  byName: string;
}

export interface MissionCoin {
  id: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface MissionState {
  type: MissionType;
  status: 'idle' | 'active' | 'completed' | 'failed';
  collected: number;
  target: number;
  timeLeftSec: number;
  rewardCash: number;
  coins: MissionCoin[];
}

export interface DragRaceState {
  status: 'idle' | 'countdown' | 'active' | 'wrecked' | 'won';
  countdownSec: number;
  distanceM: number;
  targetDistM: number;
  startZ: number;
  bestDistM: number;
}

export interface SandboxBlock {
  id: number;
  kind: BlockKind;
  x: number;
  y: number;
  z: number;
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
  blocks?: SandboxBlock[];
  stickyBombs: StickyBomb[];
  explosiveProps: ExplosiveProp[];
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
  missionState?: MissionState;
  mission?: MissionState;
  dragRace?: DragRaceState;
  train: TrainState;
  lastToast: CheatToast | null;
}

// Player tuple:
// [id, x, y, z, vy, rotY, speed, vehicleId, seatIndex, flagsBitmask, health, armor, wastedTimer, wantedStars, weaponIdx, outfitIdx, stars, stuntScore, cash, grenades, glooCooldown, punchTimer, mountCreatureId, ragdollTimer, danceTimer, stamina, scaleIdx]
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
  string | null,
  number,
  number,
  number,
  number,
];

// Vehicle tuple: [id, x, y, z, vy, rotY, pitch, roll, speed, steerAngle, hp, turretYaw, driverId, passengerIds, color, modFlags]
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
  number,
];

export interface OpenWorldFastDelta {
  __full: false;
  t: number;
  p: CompactOpenWorldPlayerTuple[];
  v: CompactOpenWorldVehicleTuple[];
  pol?: PoliceUnit[];
  pr?: WorldProjectile[];
  ex?: WorldExplosion[];
  sb?: StickyBomb[];
  ep?: ExplosiveProp[];
  gw?: GlooWall[];
  lc?: LootChest[];
  hi?: HitEvent[];
  sr?: number[];
  cr?: Array<[string, number, number, number, number, number, string, string | null]>;
  rc?: {
    s: StreetRaceState['status'];
    id: number;
    cds: number;
    cp: Record<string, number>;
    ai: AiRaceOpponent[];
    w?: string | null;
    cd: number;
  };
  tr: number;
  trDir: -1 | 0 | 1;
  trSpd: 'slow' | 'express' | 'bullet';
  trKind?: 'express' | 'freight';
  trHorn: number;
  ms?: MissionState;
  dr?: DragRaceState;
  lt?: CheatToast | null;
}
