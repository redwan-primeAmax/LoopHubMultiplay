import { PlayerInfo } from '@/lib/p2p/types';
import {
  MAP_TELEPORTS,
  OUTFIT_CATALOG,
  resolveVehicleCheat,
  STORE_ITEMS,
  VEHICLE_CHEATS,
  WEAPON_CATALOG,
} from './cheats';
import {
  CityBuilding,
  CityStar,
  GlooWall,
  HitEvent,
  LootChest,
  LootChestReward,
  OpenWorldCommand,
  OpenWorldFastDelta,
  OpenWorldInput,
  OpenWorldPlayer,
  OpenWorldSnapshot,
  OpenWorldVehicle,
  OutfitId,
  PoliceUnit,
  RgsProp,
  RgsPropKind,
  StreetRaceState,
  StuntRamp,
  StuntRing,
  TrainState,
  VehicleCategory,
  VehicleSpec,
  WeaponId,
  WORLD_BORDER,
  WORLD_HALF_SIZE,
  WorldCreature,
  WorldExplosion,
  WorldProjectile,
} from './types';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CityLayout {
  buildings: CityBuilding[];
  ramps: StuntRamp[];
  treeSpots: Array<{ x: number; z: number; scale: number; variant: number }>;
  lampSpots: Array<{ x: number; z: number; rotY: number }>;
}

export const RAIL_TRACK_HALF = 188;
export const RAIL_CORNER_RADIUS = 28;
export const DINO_PARK_CENTER = { x: -130, z: -112 };
export const WEAPON_STORE_POS = { x: -30, z: 42 };
export const OWN_HOUSE_BED_POS = { x: -5.8, z: -8.2 };

const MAX_WORLD_VEHICLES = 36;
const TARGET_TRAFFIC_NPCS = 14;
const MAX_DYNAMIC_RAMPS = 16;
const MAX_RGS_PROPS = 28;
const MAX_CREATURES = 20;
const MAX_LOOT_CHESTS = 5;
const CHEST_SPAWN_INTERVAL_MS = 20000;

export const AVENUE_X = [-63, -21, 0, 21, 63];
export const AVENUE_Z = [-105, -63, -21, 21, 63, 105];
export const RACE_START_POS = { x: 0, z: 63 };
export const STREET_RACE_CHECKPOINTS: Array<{ x: number; z: number }> = [
  { x: 63, z: 63 },
  { x: 63, z: -63 },
  { x: 0, z: -63 },
  { x: -63, z: -63 },
  { x: -63, z: 63 },
  { x: 0, z: 63 },
];

export function getRailwayLoopLength(): number {
  const straightLen = (RAIL_TRACK_HALF - RAIL_CORNER_RADIUS) * 2;
  const arcLen = (Math.PI / 2) * RAIL_CORNER_RADIUS;
  return 4 * (straightLen + arcLen);
}

function lerpAngleShortest(current: number, target: number, maxStep: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

export function sampleTrainTransform(progress: number): TrainState {
  const p = ((progress % 1) + 1) % 1;
  const H = RAIL_TRACK_HALF;
  const R = RAIL_CORNER_RADIUS;
  const S = H - R;
  const straightLen = S * 2;
  const arcLen = (Math.PI / 2) * R;
  const segLen = straightLen + arcLen;
  const totalLen = segLen * 4;
  let d = p * totalLen;

  let x = 0;
  let z = -H;
  let tx = 1;
  let tz = 0;

  if (d < straightLen) {
    x = -S + d;
    z = -H;
    tx = 1;
    tz = 0;
  } else if ((d -= straightLen) < arcLen) {
    const a = -Math.PI / 2 + d / R;
    x = S + Math.cos(a) * R;
    z = -S + Math.sin(a) * R;
    tx = -Math.sin(a);
    tz = Math.cos(a);
  } else if ((d -= arcLen) < straightLen) {
    x = H;
    z = -S + d;
    tx = 0;
    tz = 1;
  } else if ((d -= straightLen) < arcLen) {
    const a = d / R;
    x = S + Math.cos(a) * R;
    z = S + Math.sin(a) * R;
    tx = -Math.sin(a);
    tz = Math.cos(a);
  } else if ((d -= arcLen) < straightLen) {
    x = S - d;
    z = H;
    tx = -1;
    tz = 0;
  } else if ((d -= straightLen) < arcLen) {
    const a = Math.PI / 2 + d / R;
    x = -S + Math.cos(a) * R;
    z = S + Math.sin(a) * R;
    tx = -Math.sin(a);
    tz = Math.cos(a);
  } else if ((d -= arcLen) < straightLen) {
    x = -H;
    z = S - d;
    tx = 0;
    tz = -1;
  } else {
    d -= straightLen;
    const a = Math.PI + d / R;
    x = -S + Math.cos(a) * R;
    z = -S + Math.sin(a) * R;
    tx = -Math.sin(a);
    tz = Math.cos(a);
  }

  return { progress: p, x, z, rotY: Math.atan2(-tx, -tz) };
}

export function generateCityLayout(seed: number): CityLayout {
  const rng = mulberry32(seed);
  const buildings: CityBuilding[] = [];
  const treeSpots: Array<{ x: number; z: number; scale: number; variant: number }> = [];
  const lampSpots: Array<{ x: number; z: number; rotY: number }> = [];

  let bId = 1;

  // 1. Hollow Enterable Own Safehouse Mansion Walls (group placed at (0, 0, -2))
  // Ground-floor interior: x in [-9.5..+5.5], z in [-11.0..-0.05] with OPEN doorway at x in [0.25..3.9], z = +0.2!
  const mansionWallColor = 0xf8fafc;
  const mansionAccent = 0x1e293b;
  const mansionPieces: Array<Omit<CityBuilding, 'id' | 'color' | 'roofAccent'>> = [
    // Back bedroom wall
    { x: -2.0, z: -11.2, w: 16.0, d: 0.65, h: 4.7, isMansion: true, skipRender: true },
    // Left bedroom wall
    { x: -9.75, z: -5.5, w: 0.65, d: 11.8, h: 4.7, isMansion: true, skipRender: true },
    // Right bedroom wall
    { x: 5.75, z: -5.5, w: 0.65, d: 11.8, h: 4.7, isMansion: true, skipRender: true },
    // Front-Left wall (leaves open doorway on right!)
    { x: -4.85, z: 0.2, w: 10.2, d: 0.65, h: 4.7, isMansion: true, skipRender: true },
    // Front-Right wall
    { x: 4.9, z: 0.2, w: 2.0, d: 0.65, h: 4.7, isMansion: true, skipRender: true },
    // King Bed inside bedroom (-5.8, -8.15 world)
    { x: -5.8, z: -8.15, w: 2.6, d: 3.4, h: 0.95, isMansion: true, skipRender: true },
    // Upper 2nd floor block (starts above y = 4.6 so ground-floor interior is completely walkable!)
    { x: -1.5, z: -5.2, w: 14.2, d: 11.2, h: 9.2, minY: 4.6, isMansion: true, skipRender: true },
    // Compound Courtyard Walls (back, left, right)
    { x: 0, z: -14.0, w: 28.2, d: 0.55, h: 1.9, isMansion: true, skipRender: true },
    { x: -14.0, z: -2.0, w: 0.55, d: 24.0, h: 1.9, isMansion: true, skipRender: true },
    { x: 14.0, z: -2.0, w: 0.55, d: 24.0, h: 1.9, isMansion: true, skipRender: true },
  ];
  for (const mp of mansionPieces) {
    buildings.push({
      id: bId++,
      color: mansionWallColor,
      roofAccent: mansionAccent,
      ...mp,
    });
  }

  // 2. Arsenal Weapons & Gear Store on Central Park West Edge (-30, 42)
  buildings.push({
    id: bId++,
    x: WEAPON_STORE_POS.x,
    z: WEAPON_STORE_POS.z,
    w: 16,
    d: 14,
    h: 7.8,
    color: 0x0f172a,
    roofAccent: 0xf59e0b,
    isStore: true,
  });

  // 3. Airport Control Tower & Hangar on the East Runway Zone
  buildings.push({
    id: bId++,
    x: 164,
    z: -42,
    w: 10,
    d: 10,
    h: 24,
    color: 0xe2e8f0,
    roofAccent: 0x0284c7,
    isAirportTower: true,
  });
  buildings.push({
    id: bId++,
    x: 164,
    z: 18,
    w: 16,
    d: 26,
    h: 10.5,
    color: 0x64748b,
    roofAccent: 0xf59e0b,
    isHangar: true,
  });

  // 4. City Downtown Blocks
  const blockCentersX = [-84, -42, 42, 84];
  const blockCentersZ = [-126, -84, -42, 42, 84, 126];
  const wallPalette = [0xe2e8f0, 0xfde68a, 0xcbd5e1, 0xfed7aa, 0x94a3b8, 0xd6d3d1];
  const accentPalette = [0xf59e0b, 0x0ea5e9, 0x10b981, 0xef4444, 0x334155];

  for (const bx of blockCentersX) {
    for (const bz of blockCentersZ) {
      if ((bx === -42 && bz === 42) || (bx === 42 && bz === -42)) {
        for (let t = 0; t < 5; t++) {
          const tx = bx + (bx === -42 ? 8 : 0) + (rng() - 0.5) * 14;
          const tz = bz + (rng() - 0.5) * 16;
          treeSpots.push({
            x: tx,
            z: tz,
            scale: 0.95 + rng() * 0.45,
            variant: t % 2,
          });
        }
        continue;
      }

      const isShowroom = bx === 42 && bz === 42;
      const isHospital = bx === -42 && bz === -42;
      const isPoliceStation = bx === 42 && bz === -84;
      const isConstruction = bx === -84 && bz === -84;

      const glbVariant = Math.floor(rng() * 9);
      const isHouse = glbVariant >= 7;
      const w = isShowroom
        ? 20
        : isHospital
        ? 22
        : isPoliceStation
        ? 18
        : isConstruction
        ? 18
        : isHouse
        ? 14
        : 15 + rng() * 6;
      const d = isShowroom
        ? 18
        : isHospital
        ? 18
        : isPoliceStation
        ? 16
        : isConstruction
        ? 18
        : isHouse
        ? 14
        : 15 + rng() * 6;
      const h = isShowroom
        ? 8.5
        : isHospital
        ? 14
        : isPoliceStation
        ? 9
        : isConstruction
        ? 22
        : isHouse
        ? 10.5
        : 14 + rng() * 14;

      const hasFixedLandmarkMesh =
        isShowroom || isHospital || isPoliceStation || isConstruction;
      buildings.push({
        id: bId++,
        x: bx,
        z: bz,
        w,
        d,
        h,
        color: wallPalette[Math.floor(rng() * wallPalette.length)],
        roofAccent: accentPalette[Math.floor(rng() * accentPalette.length)],
        glbVariant,
        rotY: hasFixedLandmarkMesh ? 0 : Math.floor(rng() * 4) * (Math.PI / 2),
        isShowroom,
        isHospital,
        isPoliceStation,
        isConstruction,
      });

      if (rng() > 0.35) {
        treeSpots.push({
          x: bx + (w / 2 + 3.4) * (rng() > 0.5 ? 1 : -1),
          z: bz + (d / 2 + 3.4) * (rng() > 0.5 ? 1 : -1),
          scale: 0.9 + rng() * 0.4,
          variant: bId % 2,
        });
      }
    }
  }

  // Dense streetlights along both curbs of city avenues (skip intersections & Safehouse driveway)
  for (const ax of AVENUE_X) {
    for (let z = -120; z <= 120; z += 24) {
      if (AVENUE_Z.some((az) => Math.abs(z - az) < 8.5)) continue;
      if (Math.abs(ax) < 2 && z > -18 && z < 8) continue;
      lampSpots.push({ x: ax - 7.6, z, rotY: Math.PI / 2 });
      lampSpots.push({ x: ax + 7.6, z, rotY: -Math.PI / 2 });
    }
  }
  for (const az of AVENUE_Z) {
    for (let x = -114; x <= 114; x += 28) {
      if (AVENUE_X.some((ax) => Math.abs(x - ax) < 8.5)) continue;
      if (x > 110) continue;
      lampSpots.push({ x, z: az - 7.6, rotY: 0 });
      lampSpots.push({ x, z: az + 7.6, rotY: Math.PI });
    }
  }

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = 34 + rng() * 8;
    treeSpots.push({
      x: DINO_PARK_CENTER.x + Math.cos(a) * r,
      z: DINO_PARK_CENTER.z + Math.sin(a) * r,
      scale: 1.3 + rng() * 0.5,
      variant: i % 2,
    });
  }

  for (let i = 0; i < 52; i++) {
    const angle = (i / 52) * Math.PI * 2;
    const radius = WORLD_HALF_SIZE - 14 + rng() * 24;
    treeSpots.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      scale: 1.2 + rng() * 0.65,
      variant: i % 2,
    });
  }

  const ramps: StuntRamp[] = [
    { id: 1, x: 0, z: -38, w: 7.5, l: 13, h: 4.0, rotY: 0, color: 0xf59e0b },
    { id: 2, x: 63, z: -21, w: 7.0, l: 12, h: 3.8, rotY: Math.PI / 2, color: 0x06b6d4 },
    { id: 3, x: -63, z: 21, w: 7.0, l: 12, h: 3.8, rotY: -Math.PI / 2, color: 0x10b981 },
    { id: 4, x: 140, z: -92, w: 12, l: 20, h: 7.5, rotY: 0, color: 0xef4444 },
    { id: 5, x: -128, z: -8, w: 11, l: 24, h: 10.0, rotY: 0, color: 0xf97316 },
    { id: 6, x: -146, z: 22, w: 8.5, l: 15, h: 5.5, rotY: 0, color: 0xa855f7 },
    { id: 7, x: -112, z: 22, w: 8.5, l: 15, h: 5.5, rotY: Math.PI, color: 0x38bdf8 },
  ];

  return { buildings, ramps, treeSpots, lampSpots };
}

function getBaseVehicleHp(cat: VehicleCategory): number {
  if (cat === 'tank') return 420;
  if (cat === 'monster' || cat === 'truck' || cat === 'plane') return 260;
  if (cat === 'suv' || cat === 'police' || cat === 'helicopter' || cat === 'supercar') return 180;
  return 120;
}

function makeVehicleFromSpec(
  id: string,
  spec: VehicleSpec,
  x: number,
  z: number,
  rotY: number,
  spawnedByCheat = false
): OpenWorldVehicle {
  const maxSeats =
    spec.category === 'suv' ||
    spec.category === 'police' ||
    spec.category === 'truck' ||
    spec.category === 'helicopter' ||
    spec.category === 'monster'
      ? 4
      : 2;
  const maxHp = getBaseVehicleHp(spec.category);
  return {
    id,
    modelId: spec.modelId,
    name: spec.name,
    category: spec.category,
    x,
    y: 0,
    z,
    vy: 0,
    rotY,
    pitch: 0,
    roll: 0,
    speed: 0,
    maxSpeed: spec.maxSpeed,
    boostSpeed: spec.boostSpeed,
    accel: spec.accel,
    turnRate: spec.turnRate,
    canWheelie: Boolean(spec.canWheelie),
    canFly: Boolean(spec.canFly),
    canDropMissiles: Boolean(spec.canDropMissiles),
    fx: spec.fx ?? 'none',
    color: spec.defaultColor,
    accentColor: spec.accentColor,
    hp: maxHp,
    maxHp,
    turretYaw: rotY,
    driverId: null,
    maxSeats,
    passengerIds: [],
    steerAngle: 0,
    spawnedByCheat,
    brakeHoldSec: 0,
  };
}

function createLootChestEntity(
  id: number,
  x: number,
  z: number,
  rngVal: number,
  isAirdrop = false
): LootChest {
  const roll = rngVal % 5;
  let reward: LootChestReward = 'cash';
  let amount = isAirdrop ? 350 : 240;
  if (roll === 0) {
    reward = 'ak47';
    amount = 1;
  } else if (roll === 1) {
    reward = 'rpg';
    amount = 1;
  } else if (roll === 2) {
    reward = 'grenades';
    amount = isAirdrop ? 5 : 3;
  } else if (roll === 3) {
    reward = 'medkit';
    amount = isAirdrop ? 65 : 45;
  }
  return {
    id,
    x,
    y: isAirdrop ? 46 : 0.4,
    z,
    reward,
    amount,
    ttl: isAirdrop ? 65 : 55,
    isAirdrop,
  };
}

const TRAFFIC_CHEAT_CODES = [
  '9000',
  '0000',
  '5000',
  '333',
  '1000',
  '9191',
  '2244',
  '8811',
  '3000',
  '6666',
  '9999',
  '444',
  '1212',
  '8888',
];

function makeTrafficNpcVehicle(index: number, uniqueTag: number | string): OpenWorldVehicle {
  const code = TRAFFIC_CHEAT_CODES[index % TRAFFIC_CHEAT_CODES.length];
  const spec = VEHICLE_CHEATS[code] || VEHICLE_CHEATS['333'];
  const useXAxis = index % 2 === 1;
  const dir: 1 | -1 = index % 4 < 2 ? 1 : -1;
  let x = 0;
  let z = 0;
  let rotY = 0;
  let laneCoord = 0;

  if (!useXAxis) {
    // Driving along an avenueX (North/South)
    laneCoord = AVENUE_X[index % AVENUE_X.length];
    const progress = -110 + ((index * 37) % 210);
    // dir = 1 => North (-z, rotY=0), right lane is laneCoord + 3.1
    // dir = -1 => South (+z, rotY=PI), right lane is laneCoord - 3.1
    rotY = dir === 1 ? 0 : Math.PI;
    x = laneCoord + (dir === 1 ? 3.1 : -3.1);
    z = progress;
  } else {
    // Driving along an avenueZ (East/West)
    laneCoord = AVENUE_Z[index % AVENUE_Z.length];
    const progress = -100 + ((index * 43) % 200);
    // dir = 1 => East (+x, rotY=-PI/2), right lane is laneCoord + 3.1
    // dir = -1 => West (-x, rotY=+PI/2), right lane is laneCoord - 3.1
    rotY = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    x = progress;
    z = laneCoord + (dir === 1 ? 3.1 : -3.1);
  }

  const veh = makeVehicleFromSpec(`traffic_${uniqueTag}_${index}`, spec, x, z, rotY, false);
  veh.isTrafficNpc = true;
  veh.trafficAxis = useXAxis ? 'x' : 'z';
  veh.trafficDir = dir;
  veh.trafficLaneCoord = laneCoord;
  veh.trafficSpeed = 11 + (index % 5) * 1.1;
  veh.speed = veh.trafficSpeed;
  return veh;
}

const CHEST_SPAWN_ZONES: Array<[number, number]> = [
  [-21, 55],
  [21, 63],
  [0, 63],
  [-42, -10],
  [42, 0],
  [0, -63],
  [-63, -21],
  [63, 21],
  [-124, 34],
  [120, 42],
  [0, 105],
  [-42, -96],
];

// Sidewalk routes keep NPCs orderly on curbs rather than wandering across live traffic lanes
const SIDEWALK_SPOTS: Array<{ x: number; z: number; yaw: number }> = [
  { x: -10.0, z: 32, yaw: 0 },
  { x: 10.0, z: 44, yaw: Math.PI },
  { x: -29.0, z: 12, yaw: Math.PI / 2 },
  { x: 29.0, z: -12, yaw: -Math.PI / 2 },
  { x: -10.0, z: -48, yaw: Math.PI },
  { x: 10.0, z: -72, yaw: 0 },
  { x: 52.0, z: 12, yaw: Math.PI / 2 },
  { x: -52.0, z: -12, yaw: -Math.PI / 2 },
];

export function createInitialOpenWorld(
  players: PlayerInfo[],
  seed: number
): OpenWorldSnapshot {
  const sorted = [...players].sort((a, b) => a.slot - b.slot);
  const outfitCycle: OutfitId[] = ['casual', 'suit', 'swat', 'punk', 'soldier'];

  const worldPlayers: OpenWorldPlayer[] = sorted.map((p, idx) => {
    const spreadX = idx === 0 ? 1.8 : ((idx % 2 === 0 ? 1 : -1) * Math.ceil(idx / 2)) * 2.2;
    const spreadZ = 14.5 + Math.floor(idx / 4) * 2.5;
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color,
      kind: p.kind,
      x: spreadX,
      y: 0,
      z: spreadZ,
      vy: 0,
      rotY: Math.PI,
      speed: 0,
      vehicleId: null,
      seatIndex: 0,
      hasJetpack: false,
      jetpackActive: false,
      health: 100,
      armor: 0,
      infinityHealth: false,
      wastedTimer: 0,
      wantedStars: 0,
      wantedEscapeTimer: 0,
      weapon: 'pistol',
      unlockedWeapons: ['fists', 'pistol', 'grenade'],
      grenades: 5,
      cash: 50,
      glooCooldown: 0,
      punchTimer: 0,
      outfitId: p.avatar ? 'casual' : outfitCycle[idx % outfitCycle.length],
      fireCooldown: 0,
      stars: 0,
      stuntScore: 0,
      avatar: p.avatar,
    };
  });

  const monsterTharSpec = resolveVehicleCheat('09191')!;
  const vehicles: OpenWorldVehicle[] = [
    makeVehicleFromSpec('veh_ninja', VEHICLE_CHEATS['3000'], -4.2, 13.5, Math.PI),
    makeVehicleFromSpec('veh_bullet', VEHICLE_CHEATS['9999'], 4.2, 13.5, Math.PI),
    makeVehicleFromSpec('veh_thar', VEHICLE_CHEATS['9191'], -9.0, 19.5, Math.PI * 0.85),
    makeVehicleFromSpec('veh_duke', VEHICLE_CHEATS['8888'], 8.5, 19.5, -Math.PI * 0.85),
    makeVehicleFromSpec('veh_scorpio', VEHICLE_CHEATS['333'], 21, -24, 0),
    makeVehicleFromSpec('veh_lambo', VEHICLE_CHEATS['3333'], -21, -62, 0),
    makeVehicleFromSpec('veh_police', VEHICLE_CHEATS['100'], 24, -84, -Math.PI / 2),
    makeVehicleFromSpec('veh_bugatti', VEHICLE_CHEATS['4444'], 140, 62, 0),
    makeVehicleFromSpec('veh_heli', VEHICLE_CHEATS['8000'], 142, 32, -Math.PI / 2),
    makeVehicleFromSpec('veh_plane', VEHICLE_CHEATS['555'], 140, -18, 0),
    makeVehicleFromSpec('veh_monster', monsterTharSpec, -124, 34, 0),
  ];

  // Populate 14 moving autonomous AI traffic vehicles across city avenues
  for (let t = 0; t < TARGET_TRAFFIC_NPCS; t++) {
    vehicles.push(makeTrafficNpcVehicle(t, 'init'));
  }

  const creatures: WorldCreature[] = [
    {
      id: 'dino_trex_1',
      kind: 'trex',
      x: DINO_PARK_CENTER.x - 10,
      y: 0,
      z: DINO_PARK_CENTER.z - 8,
      rotY: 0.6,
      speed: 3.4,
      hp: 300,
      maxHp: 300,
      homeX: DINO_PARK_CENTER.x,
      homeZ: DINO_PARK_CENTER.z,
      wanderAngle: 0.4,
      state: 'walk',
      variant: 0,
    },
    {
      id: 'dino_raptor_1',
      kind: 'raptor',
      x: DINO_PARK_CENTER.x + 12,
      y: 0,
      z: DINO_PARK_CENTER.z - 4,
      rotY: -1.1,
      speed: 5.5,
      hp: 140,
      maxHp: 140,
      homeX: DINO_PARK_CENTER.x + 6,
      homeZ: DINO_PARK_CENTER.z,
      wanderAngle: 2.1,
      state: 'run',
      variant: 1,
    },
    {
      id: 'dino_raptor_2',
      kind: 'raptor',
      x: DINO_PARK_CENTER.x + 4,
      y: 0,
      z: DINO_PARK_CENTER.z + 12,
      rotY: 2.3,
      speed: 5.2,
      hp: 140,
      maxHp: 140,
      homeX: DINO_PARK_CENTER.x - 6,
      homeZ: DINO_PARK_CENTER.z + 6,
      wanderAngle: 4.0,
      state: 'walk',
      variant: 2,
    },
    ...SIDEWALK_SPOTS.map((sp, i) => ({
      id: `npc_${i + 1}`,
      kind: 'npc' as const,
      x: sp.x,
      y: 0,
      z: sp.z,
      rotY: sp.yaw,
      speed: 2.35,
      hp: 75,
      maxHp: 75,
      homeX: sp.x,
      homeZ: sp.z,
      wanderAngle: 0,
      patrolLeg: i % 2,
      pauseTimer: 0,
      state: 'walk' as const,
      variant: i % 4,
    })),
  ];

  const starSpots: Array<[number, number, number]> = [
    [0, 5.4, -49],
    [140, 9.5, -108],
    [-128, 12.5, -28],
    [-146, 7.2, 10],
    [-112, 7.2, 34],
    [63, 5.2, -21],
    [-63, 5.2, 21],
    [140, 2.0, 10],
    [140, 2.0, -45],
    [-42, 1.8, 42],
    [42, 1.8, -42],
    [DINO_PARK_CENTER.x, 2.2, DINO_PARK_CENTER.z],
    [0, 1.8, 105],
    [0, 2.0, -172],
  ];

  const stars: CityStar[] = starSpots.map(([x, y, z], i) => ({
    id: i + 1,
    x,
    y,
    z,
    active: true,
  }));

  const stuntRings: StuntRing[] = [
    { id: 1, x: 0, y: 5.8, z: -50, rotY: 0, radius: 3.8, cooldownSec: 0 },
    { id: 2, x: 75, y: 5.4, z: -21, rotY: Math.PI / 2, radius: 3.8, cooldownSec: 0 },
    { id: 3, x: -75, y: 5.4, z: 21, rotY: -Math.PI / 2, radius: 3.8, cooldownSec: 0 },
    { id: 4, x: 140, y: 10.2, z: -108, rotY: 0, radius: 4.5, cooldownSec: 0 },
    { id: 5, x: -128, y: 12.8, z: -28, rotY: 0, radius: 4.5, cooldownSec: 0 },
    { id: 6, x: -146, y: 7.4, z: 9, rotY: 0, radius: 3.8, cooldownSec: 0 },
    { id: 7, x: -112, y: 7.4, z: 35, rotY: Math.PI, radius: 3.8, cooldownSec: 0 },
  ];

  const streetRace: StreetRaceState = {
    status: 'idle',
    raceId: 1,
    checkpoints: STREET_RACE_CHECKPOINTS.map((c) => ({ ...c })),
    checkpointByPlayer: {},
    winnerName: null,
    cooldownSec: 0,
  };

  return {
    elapsedMs: 0,
    seed,
    modifiers: {
      nightMode: false,
      slowMotion: false,
      superJumpLevel: 0,
    },
    players: worldPlayers,
    vehicles,
    stars,
    dynamicRamps: [],
    rgsProps: [],
    glooWalls: [],
    lootChests: [createLootChestEntity(1, -21, 52, seed, false)],
    nextChestAtMs: CHEST_SPAWN_INTERVAL_MS,
    creatures,
    policeUnits: [],
    projectiles: [],
    explosions: [],
    destroyedBuildingIds: [],
    hitEvents: [],
    stuntRings,
    streetRace,
    train: sampleTrainTransform(0.08),
    lastToast: null,
  };
}

function getVehicleRadius(v: OpenWorldVehicle): number {
  if (v.category === 'superbike' || v.category === 'cruiser' || v.category === 'scooter') {
    return 1.05;
  }
  if (v.category === 'monster' || v.category === 'tank' || v.category === 'truck') {
    return 2.45;
  }
  if (v.category === 'plane' || v.category === 'helicopter') {
    return 2.8;
  }
  return 1.9;
}

function resolveBuildingCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  buildings: CityBuilding[],
  glooWalls: GlooWall[] = []
): { x: number; z: number; hit: boolean; hitBorder: boolean } {
  const limit = WORLD_BORDER - radius;
  let nx = x;
  let nz = z;
  let hitBorder = false;
  if (nx < -limit) {
    nx = -limit;
    hitBorder = true;
  } else if (nx > limit) {
    nx = limit;
    hitBorder = true;
  }
  if (nz < -limit) {
    nz = -limit;
    hitBorder = true;
  } else if (nz > limit) {
    nz = limit;
    hitBorder = true;
  }
  let hit = hitBorder;

  for (const b of buildings) {
    const minY = b.minY ?? 0;
    if (y > b.h + 0.5 || y + 1.6 < minY) continue;
    const dx = nx - b.x;
    const dz = nz - b.z;
    if (b.rotY) {
      const cos = Math.cos(-b.rotY);
      const sin = Math.sin(-b.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const halfW = b.w / 2 + radius;
      const halfD = b.d / 2 + radius;
      if (Math.abs(lx) < halfW && Math.abs(lz) < halfD) {
        hit = true;
        const penX = halfW - Math.abs(lx);
        const penZ = halfD - Math.abs(lz);
        let plx = lx;
        let plz = lz;
        if (penX < penZ) plx += lx >= 0 ? penX : -penX;
        else plz += lz >= 0 ? penZ : -penZ;
        const wCos = Math.cos(b.rotY);
        const wSin = Math.sin(b.rotY);
        nx = b.x + (plx * wCos - plz * wSin);
        nz = b.z + (plx * wSin + plz * wCos);
      }
    } else {
      const halfW = b.w / 2 + radius;
      const halfD = b.d / 2 + radius;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        hit = true;
        const penX = halfW - Math.abs(dx);
        const penZ = halfD - Math.abs(dz);
        if (penX < penZ) {
          nx += dx >= 0 ? penX : -penX;
        } else {
          nz += dz >= 0 ? penZ : -penZ;
        }
      }
    }
  }

  for (const gw of glooWalls) {
    if (gw.hp <= 0 || y > gw.y + 2.8) continue;
    const dx = nx - gw.x;
    const dz = nz - gw.z;
    const cos = Math.cos(-gw.rotY);
    const sin = Math.sin(-gw.rotY);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const halfW = 2.45 + radius;
    const halfD = 0.45 + radius;
    if (Math.abs(lx) < halfW && Math.abs(lz) < halfD) {
      hit = true;
      const penX = halfW - Math.abs(lx);
      const penZ = halfD - Math.abs(lz);
      let plx = lx;
      let plz = lz;
      if (penX < penZ) plx += lx >= 0 ? penX : -penX;
      else plz += lz >= 0 ? penZ : -penZ;
      const wCos = Math.cos(gw.rotY);
      const wSin = Math.sin(gw.rotY);
      nx = gw.x + (plx * wCos - plz * wSin);
      nz = gw.z + (plx * wSin + plz * wCos);
    }
  }

  return { x: nx, z: nz, hit, hitBorder };
}

function resolveRampInteraction(
  x: number,
  y: number,
  z: number,
  radius: number,
  ramps: StuntRamp[],
  prevX?: number,
  prevZ?: number
): { x: number; z: number; height: number; slope: number; hitWall: boolean } {
  let nx = x;
  let nz = z;
  let maxY = 0;
  let slope = 0;
  let hitWall = false;

  for (const r of ramps) {
    const dx = nx - r.x;
    const dz = nz - r.z;
    const cos = Math.cos(-r.rotY);
    const sin = Math.sin(-r.rotY);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;

    const halfW = r.w / 2;
    const halfL = r.l / 2;
    const extW = halfW + radius * 0.65;
    const extL = halfL + radius * 0.65;

    if (Math.abs(lx) <= extW && Math.abs(lz) <= extL) {
      const clampedLz = Math.max(-halfL, Math.min(halfL, lz));
      const t = (halfL - clampedLz) / r.l;
      const surfaceH = Math.max(0, Math.min(1, t)) * r.h;

      let prevLz = lz;
      if (typeof prevX === 'number' && typeof prevZ === 'number') {
        const pdx = prevX - r.x;
        const pdz = prevZ - r.z;
        prevLz = pdx * sin + pdz * cos;
      }

      // Allow smooth climb from front slope (+halfL side) even at high vehicle speed;
      // only collide solidly against the vertical back wall (-halfL) or outer sides.
      const onEntryWidth = Math.abs(lx) <= halfW + radius * 0.35;
      const enteringFromFront =
        onEntryWidth &&
        lz > -halfL + 1.2 &&
        (prevLz >= halfL - 2.6 || surfaceH <= y + 2.45);

      if (surfaceH > 0.72 && y < surfaceH - 0.95 && !enteringFromFront) {
        hitWall = true;
        const penLeft = extW + lx;
        const penRight = extW - lx;
        const penBack = extL + lz;
        let pushLx = lx;
        let pushLz = lz;

        if (penBack <= penLeft && penBack <= penRight) {
          pushLz = -extL - 0.05;
        } else if (penLeft <= penRight) {
          pushLx = -extW - 0.05;
        } else {
          pushLx = extW + 0.05;
        }

        const wCos = Math.cos(r.rotY);
        const wSin = Math.sin(r.rotY);
        nx = r.x + (pushLx * wCos - pushLz * wSin);
        nz = r.z + (pushLx * wSin + pushLz * wCos);
      } else if (Math.abs(lx) <= halfW + 0.3 && Math.abs(lz) <= halfL + 0.25) {
        if (surfaceH > maxY) {
          maxY = surfaceH;
          slope = Math.atan2(r.h, r.l);
        }
      }
    }
  }
  return { x: nx, z: nz, height: maxY, slope, hitWall };
}

function getRampHeight(x: number, z: number, ramps: StuntRamp[]): { height: number; slope: number } {
  let maxY = 0;
  let slope = 0;
  for (const r of ramps) {
    const dx = x - r.x;
    const dz = z - r.z;
    const cos = Math.cos(-r.rotY);
    const sin = Math.sin(-r.rotY);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= r.w / 2 && Math.abs(lz) <= r.l / 2) {
      const t = (r.l / 2 - lz) / r.l;
      const h = Math.max(0, Math.min(1, t)) * r.h;
      if (h > maxY) {
        maxY = h;
        slope = Math.atan2(r.h, r.l);
      }
    }
  }
  return { height: maxY, slope };
}

function buildAllRamps(layout: CityLayout, dynamicRamps: StuntRamp[], rgsProps: RgsProp[]): StuntRamp[] {
  const triRamps: StuntRamp[] = rgsProps
    .filter((pr) => pr.kind === 'triangle_prop')
    .map((pr) => ({
      id: 7000 + pr.id,
      x: pr.x,
      z: pr.z,
      w: 5.5,
      l: 7.5,
      h: 3.2,
      rotY: pr.rotY,
      color: 0x10b981,
    }));
  return [...layout.ramps, ...dynamicRamps, ...triRamps];
}

function buildCollisionBuildings(
  layout: CityLayout,
  destroyedSet: Set<number>,
  rgsProps: RgsProp[]
): CityBuilding[] {
  return [
    ...layout.buildings.filter((b) => !destroyedSet.has(b.id)),
    ...rgsProps
      .filter(
        (pr) =>
          pr.kind === 'house' ||
          pr.kind === 'square_prop' ||
          pr.kind === 'crate' ||
          pr.kind === 'barrier'
      )
      .map((pr) => ({
        id: 5000 + pr.id,
        x: pr.x,
        z: pr.z,
        w:
          pr.kind === 'house'
            ? 10.5
            : pr.kind === 'barrier'
            ? 4.5
            : pr.kind === 'square_prop'
            ? 3.2
            : 2.6,
        d:
          pr.kind === 'house'
            ? 9.5
            : pr.kind === 'barrier'
            ? 0.9
            : pr.kind === 'square_prop'
            ? 3.2
            : 2.6,
        h:
          pr.kind === 'house'
            ? 9.0
            : pr.kind === 'barrier'
            ? 1.3
            : pr.kind === 'square_prop'
            ? 3.2
            : 2.6,
        rotY: pr.rotY,
        color: 0xffffff,
        roofAccent: 0xffffff,
      })),
  ];
}

function applyDamageToPlayer(pl: OpenWorldPlayer, dmg: number) {
  if (pl.infinityHealth || dmg <= 0) return;
  let rem = dmg;
  if (pl.armor > 0) {
    const absorbed = Math.min(pl.armor, Math.ceil(dmg * 0.65));
    pl.armor = Math.max(0, pl.armor - absorbed);
    rem = Math.max(0, dmg - absorbed);
  }
  pl.health = Math.max(0, pl.health - rem);
}

export function stepOpenWorld(
  world: OpenWorldSnapshot,
  layout: CityLayout,
  inputs: Map<string, OpenWorldInput>,
  dtSec: number,
  lastCmdSeqByPlayer: Map<string, number> = new Map()
): {
  next: OpenWorldSnapshot;
  starCollectedBy: string[];
  cheatTriggeredBy: string[];
  explosionTriggered: boolean;
} {
  const rawDt = Math.min(0.05, Math.max(0.001, dtSec));
  const timeScale = world.modifiers.slowMotion ? 0.42 : 1.0;
  const dt = rawDt * timeScale;
  const gravity = 28.0;

  const starCollectedBy: string[] = [];
  const cheatTriggeredBy: string[] = [];
  let explosionTriggered = false;

  const modifiers = { ...world.modifiers };
  const vehicles = world.vehicles.map((v) => ({ ...v }));
  const stars = world.stars.map((s) => ({ ...s }));
  const dynamicRamps = world.dynamicRamps.map((r) => ({ ...r }));
  const rgsProps = world.rgsProps.map((p) => ({ ...p }));
  const glooWalls = (world.glooWalls ?? [])
    .map((gw) => ({ ...gw, ttl: gw.ttl - rawDt }))
    .filter((gw) => gw.ttl > 0 && gw.hp > 0);
  const lootChests = (world.lootChests ?? [])
    .map((lc) => ({
      ...lc,
      y: lc.isAirdrop && lc.y > 0.4 ? Math.max(0.4, lc.y - 8.5 * rawDt) : lc.y,
      ttl: lc.ttl - rawDt,
    }))
    .filter((lc) => lc.ttl > 0);
  let nextChestAtMs = world.nextChestAtMs ?? CHEST_SPAWN_INTERVAL_MS;

  const stuntRings = (world.stuntRings ?? []).map((sr) => ({
    ...sr,
    cooldownSec: Math.max(0, sr.cooldownSec - rawDt),
  }));

  const prevRace = world.streetRace ?? {
    status: 'idle' as const,
    raceId: 1,
    checkpoints: STREET_RACE_CHECKPOINTS.map((c) => ({ ...c })),
    checkpointByPlayer: {},
    winnerName: null,
    cooldownSec: 0,
  };
  const streetRace: StreetRaceState = {
    status: prevRace.status,
    raceId: prevRace.raceId,
    checkpoints: prevRace.checkpoints.map((c) => ({ ...c })),
    checkpointByPlayer: { ...prevRace.checkpointByPlayer },
    winnerName: prevRace.winnerName ?? null,
    cooldownSec: Math.max(0, prevRace.cooldownSec - rawDt),
  };
  if (streetRace.status === 'finished' && streetRace.cooldownSec <= 0) {
    streetRace.status = 'idle';
    streetRace.checkpointByPlayer = {};
    streetRace.winnerName = null;
  }

  const creatures = world.creatures.map((c) => ({ ...c }));
  const policeUnits = world.policeUnits.map((u) => ({ ...u }));
  const projectiles = world.projectiles.map((p) => ({ ...p }));
  const explosions = world.explosions
    .map((e) => ({ ...e, age: e.age + dt }))
    .filter((e) => e.age < 0.72);
  const destroyedBuildingIds = [...(world.destroyedBuildingIds ?? [])];
  const destroyedSet = new Set<number>(destroyedBuildingIds);
  const hitEvents: HitEvent[] = [];
  let hitSeq = Math.floor(world.elapsedMs * 10);
  const pushHit = (shooterId: string, targetType: HitEvent['targetType']) => {
    hitSeq += 1;
    hitEvents.push({ id: hitSeq, shooterId, targetType });
  };

  let lastToast = world.lastToast;
  let toastSeq = lastToast?.id ?? 0;
  const setToast = (text: string, byName: string) => {
    toastSeq += 1;
    lastToast = { id: toastSeq, text, byName };
  };

  // Spawn a random Loot Chest or Sky Supply Airdrop every 20 seconds
  const nextElapsedMs = world.elapsedMs + rawDt * 1000;
  if (nextElapsedMs >= nextChestAtMs) {
    nextChestAtMs = nextElapsedMs + CHEST_SPAWN_INTERVAL_MS;
    if (lootChests.length < MAX_LOOT_CHESTS) {
      const idx = Math.floor((nextElapsedMs / 1000) % CHEST_SPAWN_ZONES.length);
      const [cx, cz] = CHEST_SPAWN_ZONES[idx];
      const jitterX = Math.sin(nextElapsedMs * 0.013) * 4;
      const jitterZ = Math.cos(nextElapsedMs * 0.017) * 4;
      const spawnAsAirdrop = Math.floor(nextElapsedMs / CHEST_SPAWN_INTERVAL_MS) % 2 === 0;
      lootChests.push(
        createLootChestEntity(
          Math.floor(nextElapsedMs) + lootChests.length + 1,
          cx + jitterX,
          cz + jitterZ,
          Math.floor(nextElapsedMs / 100),
          spawnAsAirdrop
        )
      );
      if (spawnAsAirdrop) {
        setToast('Supply Airdrop Inbound!', 'City Air Drop');
      }
    }
  }

  const spawnCreature = (
    kind: WorldCreature['kind'],
    p: OpenWorldPlayer,
    dist: number,
    label: string
  ) => {
    const sx = Math.max(
      -WORLD_BORDER + 10,
      Math.min(WORLD_BORDER - 10, p.x - Math.sin(p.rotY) * dist)
    );
    const sz = Math.max(
      -WORLD_BORDER + 10,
      Math.min(WORLD_BORDER - 10, p.z - Math.cos(p.rotY) * dist)
    );
    if (creatures.length >= MAX_CREATURES) {
      const idx = creatures.findIndex((c) => c.ownerId);
      if (idx >= 0) creatures.splice(idx, 1);
    }
    const maxHp = kind === 'trex' ? 320 : 140;
    creatures.push({
      id: `${kind}_${Math.floor(world.elapsedMs)}_${p.slot}`,
      kind,
      x: sx,
      y: 0,
      z: sz,
      rotY: p.rotY,
      speed: kind === 'raptor' || kind === 'horse' ? 6.5 : 4.2,
      hp: maxHp,
      maxHp,
      ownerId: kind === 'horse' || kind === 'dog' ? p.id : null,
      homeX: sx,
      homeZ: sz,
      wanderAngle: p.rotY,
      state: 'walk',
      variant: Math.floor(world.elapsedMs) % 4,
      aggroTargetId: null,
      aggroTimer: 0,
    });
    setToast(`Spawned ${label}!`, p.name);
    cheatTriggeredBy.push(p.id);
  };

  let allRamps = buildAllRamps(layout, dynamicRamps, rgsProps);
  let rgsBuildings = buildCollisionBuildings(layout, destroyedSet, rgsProps);

  const detachPlayerFromVehicle = (p: OpenWorldPlayer) => {
    if (!p.vehicleId) return;
    const veh = vehicles.find((v) => v.id === p.vehicleId);
    if (veh) {
      if (veh.driverId === p.id) {
        veh.driverId = null;
        veh.pitch = 0;
        veh.roll = 0;
        veh.brakeHoldSec = 0;
      }
      veh.passengerIds = (veh.passengerIds || []).filter((pid) => pid !== p.id);
      const exitDist =
        veh.category === 'superbike' ||
        veh.category === 'cruiser' ||
        veh.category === 'scooter'
          ? 1.75
          : 2.85;
      const side = (p.seatIndex ?? 0) % 2 === 1 ? -1 : 1;
      p.x = veh.x + Math.cos(veh.rotY) * exitDist * side;
      p.z = veh.z - Math.sin(veh.rotY) * exitDist * side;
      p.y = Math.max(0, veh.y);
      p.vy = 0;
      p.speed = 0;
    }
    p.vehicleId = null;
    p.seatIndex = 0;
  };

  const players = world.players.map((orig) => {
    const p: OpenWorldPlayer = {
      ...orig,
      unlockedWeapons: orig.unlockedWeapons ? [...orig.unlockedWeapons] : ['fists', 'pistol', 'grenade'],
    };
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.glooCooldown = Math.max(0, (p.glooCooldown ?? 0) - rawDt);
    p.punchTimer = Math.max(0, (p.punchTimer ?? 0) - rawDt);

    if (p.wastedTimer && p.wastedTimer > 0) {
      p.wastedTimer = Math.max(0, p.wastedTimer - dt);
      if (p.wastedTimer <= 0) {
        p.x = -24 + ((p.slot - 1) % 3) * 2.5;
        p.z = -42;
        p.y = 0;
        p.vy = 0;
        p.speed = 0;
        p.health = 100;
        p.wantedStars = 0;
        setToast('Discharged from City Hospital (+100 HP)', p.name);
      }
      return p;
    }

    if (!p.infinityHealth && p.health <= 0) {
      detachPlayerFromVehicle(p);
      p.health = 0;
      p.wastedTimer = 2.6;
      p.wantedStars = 0;
      setToast('WASTED! City Hospital Ambulance dispatched', p.name);
      return p;
    }

    let inp: OpenWorldInput = inputs.get(p.id) || { forward: 0, turn: 0 };

    if (p.kind === 'bot') {
      const orbitAngle = world.elapsedMs * 0.00028 + p.slot * 1.4;
      const targetX = Math.cos(orbitAngle) * 24;
      const targetZ = 22 + Math.sin(orbitAngle) * 18;
      const dx = targetX - p.x;
      const dz = targetZ - p.z;
      const desiredYaw = Math.atan2(-dx, -dz);
      let diff = ((desiredYaw - p.rotY + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      inp = {
        forward: 0.72,
        turn: Math.max(-0.85, Math.min(0.85, -diff * 1.6)),
      };
    }

    // 1. Handle Phone Cheats, Style/Outfits, Weapons, Store Purchases, RGS Props & Teleports
    if (inp.command) {
      const cmd: OpenWorldCommand = inp.command;
      const lastSeq = lastCmdSeqByPlayer.get(p.id) ?? 0;
      if (cmd.seq > lastSeq) {
        lastCmdSeqByPlayer.set(p.id, cmd.seq);

        if (cmd.kind === 'hydrate_world') {
          try {
            const parsed = JSON.parse(cmd.value) as {
              timeMode?: 'day' | 'sunset' | 'night';
              ramps?: Array<{ x: number; z: number; yaw: number }>;
              props?: Array<{ kind: string; x: number; z: number; yaw: number }>;
            };
            if (parsed.timeMode === 'night') modifiers.nightMode = true;
            if (Array.isArray(parsed.ramps)) {
              dynamicRamps.length = 0;
              parsed.ramps.slice(0, MAX_DYNAMIC_RAMPS).forEach((rmp, idx) => {
                dynamicRamps.push({
                  id: 100 + idx,
                  x: rmp.x,
                  z: rmp.z,
                  w: 8.5,
                  l: 15,
                  h: 5.2,
                  rotY: rmp.yaw,
                  color: 0xf97316,
                });
              });
            }
            if (Array.isArray(parsed.props)) {
              rgsProps.length = 0;
              parsed.props.slice(0, MAX_RGS_PROPS).forEach((pr, idx) => {
                const mappedKind: RgsPropKind =
                  pr.kind === 'boost_pad' ? 'boostpad' : (pr.kind as RgsPropKind);
                if (mappedKind !== 'ramp') {
                  rgsProps.push({
                    id: 200 + idx,
                    kind: mappedKind,
                    x: pr.x,
                    z: pr.z,
                    rotY: pr.yaw,
                  });
                }
              });
            }
            allRamps = buildAllRamps(layout, dynamicRamps, rgsProps);
            rgsBuildings = buildCollisionBuildings(layout, destroyedSet, rgsProps);
          } catch {
            // Ignore malformed hydration
          }
        } else if (cmd.kind === 'cheat') {
          const code = cmd.value.trim();
          const vehSpec = resolveVehicleCheat(code);
          if (vehSpec) {
            const spawnDist =
              vehSpec.category === 'helicopter' || vehSpec.category === 'plane'
                ? 9.5
                : vehSpec.category === 'tank' || vehSpec.category === 'truck'
                ? 7.5
                : 5.6;
            const sx = Math.max(
              -WORLD_HALF_SIZE + 8,
              Math.min(WORLD_HALF_SIZE - 8, p.x - Math.sin(p.rotY) * spawnDist)
            );
            const sz = Math.max(
              -WORLD_HALF_SIZE + 8,
              Math.min(WORLD_HALF_SIZE - 8, p.z - Math.cos(p.rotY) * spawnDist)
            );
            const col = resolveBuildingCollision(sx, 0, sz, 2.6, rgsBuildings, glooWalls);
            const newId = `cheat_${vehSpec.modelId}_${Math.floor(world.elapsedMs)}_${p.slot}`;
            const spawned = makeVehicleFromSpec(newId, vehSpec, col.x, col.z, p.rotY, true);

            if (vehicles.length >= MAX_WORLD_VEHICLES) {
              const evictIdx = vehicles.findIndex((v) => !v.driverId && v.spawnedByCheat);
              if (evictIdx >= 0) vehicles.splice(evictIdx, 1);
              else {
                const anyFree = vehicles.findIndex((v) => !v.driverId);
                if (anyFree >= 0) vehicles.splice(anyFree, 1);
              }
            }
            vehicles.push(spawned);
            setToast(`Spawned ${vehSpec.name} (${code})`, p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '51') {
            spawnCreature('trex', p, 9.5, 'T-Rex Dinosaur (51)');
          } else if (code === '50') {
            spawnCreature('raptor', p, 7.0, 'Velociraptor (50)');
          } else if (code === '200') {
            spawnCreature('horse', p, 5.5, 'Horse Companion (200)');
          } else if (code === '600') {
            spawnCreature('dog', p, 4.5, 'Guard Dog (600)');
          } else if (code === '9129') {
            p.infinityHealth = !p.infinityHealth;
            if (p.infinityHealth) p.health = 100;
            setToast(
              p.infinityHealth ? 'Infinity Health ON (9129)' : 'Infinity Health OFF',
              p.name
            );
            cheatTriggeredBy.push(p.id);
          } else if (code === '0') {
            p.wantedStars = 0;
            setToast('Police Wanted Cleared! (0)', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '9') {
            modifiers.nightMode = !modifiers.nightMode;
            setToast(modifiers.nightMode ? 'Night Mode ON (9)' : 'Day Mode ON (9)', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '1215') {
            modifiers.superJumpLevel = modifiers.superJumpLevel === 1 ? 0 : 1;
            setToast(
              modifiers.superJumpLevel === 1 ? 'Super Jump ON (1215)' : 'Normal Jump',
              p.name
            );
            cheatTriggeredBy.push(p.id);
          } else if (code === '1216') {
            modifiers.superJumpLevel = modifiers.superJumpLevel === 2 ? 0 : 2;
            setToast(
              modifiers.superJumpLevel === 2 ? 'Ultra Super Jump ON (1216)' : 'Normal Jump',
              p.name
            );
            cheatTriggeredBy.push(p.id);
          } else if (code === '1112') {
            modifiers.slowMotion = !modifiers.slowMotion;
            setToast(modifiers.slowMotion ? 'Slow Motion ON (1112)' : 'Normal Speed', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '1120') {
            if (p.vehicleId) detachPlayerFromVehicle(p);
            p.y = 92;
            p.vy = -2;
            setToast('Skyfall Activated! (1120)', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '320' || code === '330') {
            p.hasJetpack = !p.hasJetpack;
            p.jetpackActive = false;
            setToast(
              p.hasJetpack ? 'Jetpack Equipped! Hold Boost to Fly' : 'Jetpack Removed',
              p.name
            );
            cheatTriggeredBy.push(p.id);
          } else {
            setToast(`Unknown Code: ${code}`, p.name);
          }
        } else if (cmd.kind === 'paint') {
          let targetVeh = p.vehicleId ? vehicles.find((v) => v.id === p.vehicleId) : null;
          if (!targetVeh) {
            let bestDist = 14;
            for (const v of vehicles) {
              const d = Math.hypot(v.x - p.x, v.z - p.z);
              if (d < bestDist) {
                bestDist = d;
                targetVeh = v;
              }
            }
          }
          if (targetVeh) {
            targetVeh.color = cmd.value;
            setToast(`Repainted ${targetVeh.name}`, p.name);
            cheatTriggeredBy.push(p.id);
          }
        } else if (cmd.kind === 'outfit') {
          const valid = OUTFIT_CATALOG.find((o) => o.id === cmd.value);
          if (valid) {
            p.outfitId = valid.id;
            setToast(`Outfit: ${valid.label}`, p.name);
            cheatTriggeredBy.push(p.id);
          }
        } else if (cmd.kind === 'weapon') {
          const validW = WEAPON_CATALOG.find((w) => w.id === cmd.value);
          if (validW) {
            if (p.unlockedWeapons.includes(validW.id)) {
              p.weapon = validW.id;
            } else {
              setToast(`Buy ${validW.label} at Store or find a Chest!`, p.name);
            }
          }
        } else if (cmd.kind === 'buy_item') {
          const item = STORE_ITEMS.find((si) => si.id === cmd.value);
          if (item) {
            if (p.cash < item.price) {
              setToast(`Need ৳${item.price} Cash for ${item.label}`, p.name);
            } else {
              p.cash -= item.price;
              if (item.id === 'ak47') {
                if (!p.unlockedWeapons.includes('ak47')) p.unlockedWeapons.push('ak47');
                p.weapon = 'ak47';
              } else if (item.id === 'rpg') {
                if (!p.unlockedWeapons.includes('rpg')) p.unlockedWeapons.push('rpg');
                p.weapon = 'rpg';
              } else if (item.id === 'grenades') {
                p.grenades += 4;
                if (!p.unlockedWeapons.includes('grenade')) p.unlockedWeapons.push('grenade');
              } else if (item.id === 'armor') {
                p.armor = Math.min(100, p.armor + 50);
              } else if (item.id === 'medkit') {
                p.health = Math.min(100, p.health + 60);
              }
              setToast(`Bought ${item.label}!`, p.name);
              cheatTriggeredBy.push(p.id);
            }
          }
        } else if (cmd.kind === 'rgs_prop') {
          const propKind = cmd.value as RgsPropKind;
          const dist = propKind === 'house' ? 14 : propKind === 'ramp' ? 12 : 7.5;
          const rx = Math.max(
            -WORLD_HALF_SIZE + 14,
            Math.min(WORLD_HALF_SIZE - 14, p.x - Math.sin(p.rotY) * dist)
          );
          const rz = Math.max(
            -WORLD_HALF_SIZE + 14,
            Math.min(WORLD_HALF_SIZE - 14, p.z - Math.cos(p.rotY) * dist)
          );
          if (propKind === 'ramp') {
            if (dynamicRamps.length >= MAX_DYNAMIC_RAMPS) dynamicRamps.shift();
            dynamicRamps.push({
              id: 100 + Math.floor(world.elapsedMs) + dynamicRamps.length,
              x: rx,
              z: rz,
              w: 8.5,
              l: 15,
              h: 5.2,
              rotY: p.rotY,
              color: 0xf97316,
            });
          } else {
            if (rgsProps.length >= MAX_RGS_PROPS) rgsProps.shift();
            rgsProps.push({
              id: 200 + Math.floor(world.elapsedMs) + rgsProps.length,
              kind: propKind,
              x: rx,
              z: rz,
              rotY: p.rotY,
            });
          }
          allRamps = buildAllRamps(layout, dynamicRamps, rgsProps);
          rgsBuildings = buildCollisionBuildings(layout, destroyedSet, rgsProps);
          setToast(`RGS Placed: ${propKind.replace('_', ' ').toUpperCase()}`, p.name);
          cheatTriggeredBy.push(p.id);
        } else if (cmd.kind === 'rgs_clear') {
          dynamicRamps.length = 0;
          rgsProps.length = 0;
          allRamps = buildAllRamps(layout, dynamicRamps, rgsProps);
          rgsBuildings = buildCollisionBuildings(layout, destroyedSet, rgsProps);
          setToast('RGS Sandbox Cleared!', p.name);
          cheatTriggeredBy.push(p.id);
        } else if (cmd.kind === 'teleport') {
          const spot = MAP_TELEPORTS.find((t) => t.id === cmd.value);
          if (spot) {
            const offset = (p.slot - 1) * 2.5;
            if (p.vehicleId) {
              const v = vehicles.find((car) => car.id === p.vehicleId);
              if (v) {
                v.x = spot.x + offset;
                v.z = spot.z;
                v.y = 0.4;
                v.vy = 0;
                v.speed = 0;
                v.brakeHoldSec = 0;
                v.rotY = spot.rotY;
                v.turretYaw = spot.rotY;
              }
            }
            p.x = spot.x + offset;
            p.z = spot.z;
            p.y = 0.4;
            p.vy = 0;
            p.speed = 0;
            p.rotY = spot.rotY;
            setToast(`Teleported to ${spot.label}`, p.name);
            cheatTriggeredBy.push(p.id);
          }
        } else if (cmd.kind === 'start_race') {
          if (streetRace.status !== 'active') {
            streetRace.status = 'active';
            streetRace.raceId += 1;
            streetRace.checkpointByPlayer = {};
            for (const rp of world.players) {
              streetRace.checkpointByPlayer[rp.id] = 0;
            }
            streetRace.winnerName = null;
            streetRace.cooldownSec = 0;
            setToast('City Street Race Started!', p.name);
            cheatTriggeredBy.push(p.id);
          }
        }
      }
    }

    if (inp.startRace && streetRace.status === 'idle' && streetRace.cooldownSec <= 0) {
      streetRace.status = 'active';
      streetRace.raceId += 1;
      streetRace.checkpointByPlayer = {};
      for (const rp of world.players) {
        streetRace.checkpointByPlayer[rp.id] = 0;
      }
      streetRace.winnerName = null;
      setToast('City Street Race Started!', p.name);
      cheatTriggeredBy.push(p.id);
    }

    // 2. Enter / Exit Vehicle toggle
    if (inp.toggleVehicle) {
      if (p.vehicleId) {
        detachPlayerFromVehicle(p);
      } else {
        let bestVeh: OpenWorldVehicle | null = null;
        let bestDist = 9.5;
        for (const veh of vehicles) {
          const maxSeats = veh.maxSeats ?? 2;
          const hasFreeSeat = !veh.driverId || (veh.passengerIds?.length ?? 0) < maxSeats - 1;
          if (!hasFreeSeat) continue;
          const dist = Math.hypot(veh.x - p.x, veh.z - p.z);
          if (dist < bestDist) {
            bestDist = dist;
            bestVeh = veh;
          }
        }
        if (bestVeh) {
          if (!bestVeh.driverId) {
            bestVeh.driverId = p.id;
            bestVeh.isTrafficNpc = false;
            p.seatIndex = 0;
          } else {
            bestVeh.passengerIds = [...(bestVeh.passengerIds || []), p.id];
            p.seatIndex = bestVeh.passengerIds.length;
          }
          bestVeh.brakeHoldSec = 0;
          if (Math.abs(bestVeh.speed) < 2.0) bestVeh.speed = 0;
          p.vehicleId = bestVeh.id;
          p.jetpackActive = false;
          p.speed = bestVeh.speed;
        }
      }
    }

    const activeVeh = p.vehicleId ? vehicles.find((v) => v.id === p.vehicleId) || null : null;
    const isDriverOfVeh = Boolean(activeVeh && activeVeh.driverId === p.id);
    const vehOccupants = activeVeh
      ? (activeVeh.driverId ? 1 : 0) + (activeVeh.passengerIds?.length ?? 0)
      : 0;
    const canFireFromVehicle = Boolean(
      activeVeh && (vehOccupants <= 1 ? isDriverOfVeh : !isDriverOfVeh)
    );

    if (!activeVeh && typeof inp.cameraYaw === 'number') {
      p.rotY = lerpAngleShortest(p.rotY, inp.cameraYaw, 18 * dt);
    }

    // Deploy Gloo Wall (5s recharge, works on foot!)
    if (inp.deployGloo && !activeVeh && p.glooCooldown <= 0) {
      const gx = p.x - Math.sin(p.rotY) * 3.1;
      const gz = p.z - Math.cos(p.rotY) * 3.1;
      glooWalls.push({
        id: Math.floor(world.elapsedMs * 10) + glooWalls.length + 1,
        ownerId: p.id,
        x: gx,
        y: Math.max(0, p.y),
        z: gz,
        rotY: p.rotY,
        hp: 220,
        maxHp: 220,
        ttl: 25,
      });
      p.glooCooldown = 5.0;
    }

    const computeAimAssistedVector = (
      originX: number,
      originY: number,
      originZ: number,
      baseYaw: number,
      basePitch: number,
      maxRange: number,
      coneRad: number
    ) => {
      let bestYaw = baseYaw;
      let bestPitch = basePitch;
      let bestDist = maxRange;

      for (const other of world.players) {
        if (other.id === p.id || (other.wastedTimer && other.wastedTimer > 0)) continue;
        if (p.vehicleId && other.vehicleId === p.vehicleId) continue;
        const dx = other.x - originX;
        const dz = other.z - originZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.2 || dist > bestDist) continue;
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = ((targetYaw - baseYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < coneRad) {
          bestDist = dist;
          bestYaw = targetYaw;
          const dy = other.y + 1.15 - originY;
          bestPitch = Math.max(-0.55, Math.min(0.45, Math.atan2(dy, dist)));
        }
      }

      for (const cop of policeUnits) {
        const dx = cop.x - originX;
        const dz = cop.z - originZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.2 || dist > bestDist) continue;
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = ((targetYaw - baseYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < coneRad) {
          bestDist = dist;
          bestYaw = targetYaw;
          bestPitch = Math.max(-0.4, Math.min(0.35, Math.atan2(1.0 - originY, dist)));
        }
      }

      for (const c of creatures) {
        const dx = c.x - originX;
        const dz = c.z - originZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.0 || dist > bestDist) continue;
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = ((targetYaw - baseYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < coneRad) {
          bestDist = dist;
          bestYaw = targetYaw;
          const dy = c.y + (c.kind === 'trex' ? 2.2 : 1.05) - originY;
          bestPitch = Math.max(-0.55, Math.min(0.45, Math.atan2(dy, dist)));
        }
      }

      return { yaw: bestYaw, pitch: bestPitch };
    };

    const performFistMelee = () => {
      p.fireCooldown = 0.35;
      p.punchTimer = 0.28;
      for (const c of creatures) {
        if (Math.hypot(c.x - p.x, c.z - p.z) < 3.6) {
          c.hp -= 38;
          c.state = 'run';
          if (c.kind === 'trex' || c.kind === 'raptor') {
            c.aggroTargetId = p.id;
            c.aggroTimer = 14;
          }
          p.stuntScore += 40;
          pushHit(p.id, 'creature');
          if (c.kind === 'npc') {
            p.wantedStars = Math.min(5, Math.max(1, p.wantedStars + 1));
            p.wantedEscapeTimer = 0;
          }
        }
      }
      for (const cop of policeUnits) {
        if (Math.hypot(cop.x - p.x, cop.z - p.z) < 4.2) {
          cop.hp -= 35;
          pushHit(p.id, 'police');
        }
      }
      for (const targetP of world.players) {
        if (targetP.id === p.id || (targetP.wastedTimer && targetP.wastedTimer > 0)) continue;
        if (Math.hypot(targetP.x - p.x, targetP.z - p.z) < 3.2 && Math.abs(targetP.y - p.y) < 2.2) {
          projectiles.push({
            id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
            ownerId: p.id,
            kind: 'bullet',
            damage: 24,
            x: targetP.x,
            y: targetP.y + 1.2,
            z: targetP.z,
            vx: 0,
            vy: 0,
            vz: 0,
            ttl: 0.08,
          });
        }
      }
    };

    const throwGrenade = () => {
      if (p.grenades <= 0) {
        setToast('Out of Grenades! Buy at Store or loot Chests', p.name);
        p.fireCooldown = 0.45;
        return;
      }
      p.grenades -= 1;
      p.fireCooldown = 0.65;
      const yaw = typeof inp.cameraYaw === 'number' ? inp.cameraYaw : p.rotY;
      const originX = p.x - Math.sin(yaw) * 1.1;
      const originY = p.y + 1.55;
      const originZ = p.z - Math.cos(yaw) * 1.1;
      const spd = 22;
      projectiles.push({
        id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
        ownerId: p.id,
        kind: 'grenade',
        damage: 90,
        x: originX,
        y: originY,
        z: originZ,
        vx: -Math.sin(yaw) * spd,
        vy: 8.5,
        vz: -Math.cos(yaw) * spd,
        ttl: 1.5,
      });
    };

    // Dedicated quick Punch or Grenade action
    if (!activeVeh && inp.punch && p.fireCooldown <= 0) {
      performFistMelee();
    } else if (inp.throwGrenade && p.fireCooldown <= 0) {
      throwGrenade();
    } else if (inp.fire && p.fireCooldown <= 0) {
      if (activeVeh && canFireFromVehicle) {
        if (activeVeh.canDropMissiles) {
          // Military Helicopter / Fighter Jet missile drop OR Army Tank 360-turret cannon!
          p.fireCooldown = activeVeh.category === 'tank' ? 0.85 : 0.7;
          const aimYaw =
            activeVeh.category === 'tank'
              ? activeVeh.turretYaw ?? activeVeh.rotY
              : isDriverOfVeh
              ? activeVeh.rotY
              : typeof inp.cameraYaw === 'number'
              ? inp.cameraYaw
              : activeVeh.rotY;
          const isAir = activeVeh.canFly;
          const speed = isAir ? Math.max(48, Math.abs(activeVeh.speed) + 34) : 72;
          const dropVy = isAir ? Math.min(-10, -activeVeh.y * 0.45 - 6) : 1.0;
          projectiles.push({
            id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
            ownerId: p.id,
            kind: isAir ? 'missile' : 'rpg',
            damage: 95,
            x: activeVeh.x - Math.sin(aimYaw) * (isAir ? 2.2 : 4.2),
            y: isAir ? Math.max(1.2, activeVeh.y - 0.35) : activeVeh.y + 1.85,
            z: activeVeh.z - Math.cos(aimYaw) * (isAir ? 2.2 : 4.2),
            vx: -Math.sin(aimYaw) * speed,
            vy: dropVy,
            vz: -Math.cos(aimYaw) * speed,
            ttl: 3.2,
          });
        } else if (p.weapon === 'grenade') {
          throwGrenade();
        } else {
          const vehWeapon: WeaponId = p.weapon === 'fists' ? 'pistol' : p.weapon;
          const wSpec = WEAPON_CATALOG.find((w) => w.id === vehWeapon) || WEAPON_CATALOG[1];
          p.fireCooldown = wSpec.cooldown;
          const baseYaw = typeof inp.cameraYaw === 'number' ? inp.cameraYaw : activeVeh.rotY;
          const basePitch = Math.max(
            -0.55,
            Math.min(0.4, (0.22 - (inp.cameraPitch ?? 0.22)) * 0.9)
          );
          const ox = activeVeh.x - Math.sin(baseYaw) * 1.9;
          const oy = activeVeh.y + 1.65;
          const oz = activeVeh.z - Math.cos(baseYaw) * 1.9;
          const assisted = computeAimAssistedVector(ox, oy, oz, baseYaw, basePitch, 68, 0.28);
          const isRpg = vehWeapon === 'rpg';
          const projSpeed = isRpg ? 58 : 108;
          const cosP = Math.cos(assisted.pitch);
          projectiles.push({
            id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
            ownerId: p.id,
            kind: isRpg ? 'rpg' : 'bullet',
            damage: isRpg ? 80 : vehWeapon === 'ak47' ? 16 : 19,
            x: ox,
            y: oy,
            z: oz,
            vx: -Math.sin(assisted.yaw) * projSpeed * cosP,
            vy: Math.sin(assisted.pitch) * projSpeed,
            vz: -Math.cos(assisted.yaw) * projSpeed * cosP,
            ttl: isRpg ? 2.5 : 1.25,
          });
        }
      } else if (!activeVeh) {
        const wSpec = WEAPON_CATALOG.find((w) => w.id === p.weapon) || WEAPON_CATALOG[0];
        p.fireCooldown = wSpec.cooldown;
        if (typeof inp.cameraYaw === 'number') {
          p.rotY = inp.cameraYaw;
        }

        if (p.weapon === 'fists') {
          performFistMelee();
        } else if (p.weapon === 'grenade') {
          throwGrenade();
        } else {
          const ox = p.x - Math.sin(p.rotY) * 1.0;
          const oy = p.y + 1.38;
          const oz = p.z - Math.cos(p.rotY) * 1.0;
          const basePitch = Math.max(
            -0.45,
            Math.min(0.45, (0.22 - (inp.cameraPitch ?? 0.22)) * 0.9)
          );
          const assisted = computeAimAssistedVector(
            ox,
            oy,
            oz,
            p.rotY,
            basePitch,
            58,
            inp.aiming ? 0.34 : 0.24
          );
          p.rotY = assisted.yaw;
          const isRpg = p.weapon === 'rpg';
          const projSpeed = isRpg ? 56 : 108;
          const cosP = Math.cos(assisted.pitch);
          projectiles.push({
            id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
            ownerId: p.id,
            kind: isRpg ? 'rpg' : 'bullet',
            damage: isRpg ? 80 : p.weapon === 'ak47' ? 16 : 19,
            x: ox,
            y: oy,
            z: oz,
            vx: -Math.sin(assisted.yaw) * projSpeed * cosP,
            vy: Math.sin(assisted.pitch) * projSpeed,
            vz: -Math.cos(assisted.yaw) * projSpeed * cosP,
            ttl: isRpg ? 2.4 : 1.2,
          });
        }
      }
    }

    // 4. Vehicle / On-Foot Physics + Tank 360 Turret Control
    const cp = inp.clientPose;
    const canAdoptGuestPose =
      p.kind !== 'host' &&
      p.kind !== 'bot' &&
      Boolean(cp) &&
      !inp.toggleVehicle &&
      !inp.command &&
      cp!.vehicleId === p.vehicleId &&
      Number.isFinite(cp!.x) &&
      Number.isFinite(cp!.y) &&
      Number.isFinite(cp!.z) &&
      Number.isFinite(cp!.rotY) &&
      Number.isFinite(cp!.speed);

    if (activeVeh && isDriverOfVeh) {
      const veh = activeVeh;
      if (veh.category === 'tank' && typeof inp.turretTurn === 'number' && Math.abs(inp.turretTurn) > 0.04) {
        veh.turretYaw = (veh.turretYaw ?? veh.rotY) - inp.turretTurn * 2.1 * dt;
      }

      if (canAdoptGuestPose && cp && Math.hypot(cp.x - veh.x, cp.z - veh.z) < 42) {
        const limit = WORLD_BORDER - getVehicleRadius(veh);
        veh.x = Math.max(-limit, Math.min(limit, cp.x));
        veh.y = Math.max(0, Math.min(100, cp.y));
        veh.z = Math.max(-limit, Math.min(limit, cp.z));
        veh.vy = Math.max(-45, Math.min(45, cp.vy || 0));
        veh.rotY = cp.rotY;
        veh.speed = Math.max(-18, Math.min(veh.boostSpeed * 1.15, cp.speed));
        if (typeof cp.pitch === 'number' && Number.isFinite(cp.pitch)) veh.pitch = cp.pitch;
        if (typeof cp.roll === 'number' && Number.isFinite(cp.roll)) veh.roll = cp.roll;
        if (typeof cp.steerAngle === 'number' && Number.isFinite(cp.steerAngle)) {
          veh.steerAngle = cp.steerAngle;
        }
        if (typeof cp.turretYaw === 'number' && Number.isFinite(cp.turretYaw)) {
          veh.turretYaw = cp.turretYaw;
        }
      } else if (veh.category === 'plane') {
        const targetThrottle = inp.forward > 0.05 ? 1 : inp.forward < -0.05 ? -0.4 : 0.22;
        const maxSpd = inp.boost ? veh.boostSpeed : veh.maxSpeed;
        veh.speed += targetThrottle * veh.accel * dt;
        veh.speed = Math.max(0, Math.min(maxSpd, veh.speed));

        const canLift = veh.speed > 16;
        const climbInput = inp.boost ? 1 : inp.descend ? -1 : 0;
        const targetVy = canLift
          ? climbInput * 18 + (veh.y < 1.5 && inp.forward > 0.3 ? 5 : 0)
          : -9;
        veh.vy += (targetVy - veh.vy) * Math.min(1, dt * 4.5);
        veh.y = Math.max(0, Math.min(95, veh.y + veh.vy * dt));

        veh.rotY -= inp.turn * veh.turnRate * dt;
        const nextX = veh.x - Math.sin(veh.rotY) * veh.speed * dt;
        const nextZ = veh.z - Math.cos(veh.rotY) * veh.speed * dt;
        const col = resolveBuildingCollision(nextX, veh.y, nextZ, 3.0, rgsBuildings, glooWalls);
        veh.x = col.x;
        veh.z = col.z;
        if (col.hit) veh.speed *= 0.25;

        const targetPitch = Math.max(-0.35, Math.min(0.42, veh.vy * 0.02));
        const targetRoll = -inp.turn * (veh.y > 1.5 ? 0.48 : 0.08);
        veh.pitch += (targetPitch - veh.pitch) * Math.min(1, dt * 6);
        veh.roll += (targetRoll - veh.roll) * Math.min(1, dt * 6);
        veh.steerAngle =
          (veh.steerAngle ?? 0) + (-inp.turn * 0.38 - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8);
      } else if (veh.canFly) {
        const targetClimb = inp.boost ? 20 : inp.descend ? -16 : 0;
        veh.vy += (targetClimb - veh.vy) * Math.min(1, dt * 5.0);
        veh.y = Math.max(0, Math.min(82, veh.y + veh.vy * dt));

        const maxFly = inp.boost ? veh.boostSpeed : veh.maxSpeed;
        if (Math.abs(inp.forward) > 0.05) {
          veh.speed += inp.forward * veh.accel * dt;
        } else {
          veh.speed *= Math.max(0, 1 - dt * 2.4);
        }
        veh.speed = Math.max(-14, Math.min(maxFly, veh.speed));
        veh.rotY -= inp.turn * veh.turnRate * dt;

        const nextX = veh.x - Math.sin(veh.rotY) * veh.speed * dt;
        const nextZ = veh.z - Math.cos(veh.rotY) * veh.speed * dt;
        const col = resolveBuildingCollision(nextX, veh.y, nextZ, 2.6, rgsBuildings, glooWalls);
        veh.x = col.x;
        veh.z = col.z;
        if (col.hit) veh.speed *= -0.25;

        const targetPitch = -Math.max(-0.26, Math.min(0.26, veh.speed * 0.008));
        const targetRoll = -inp.turn * 0.32;
        veh.pitch += (targetPitch - veh.pitch) * Math.min(1, dt * 6);
        veh.roll += (targetRoll - veh.roll) * Math.min(1, dt * 6);
        veh.steerAngle = 0;
      } else {
        const topSpeed = inp.boost ? veh.boostSpeed : veh.maxSpeed;
        const brakeHold = veh.brakeHoldSec ?? 0;

        if (inp.forward > 0.05) {
          veh.brakeHoldSec = 0;
          if (veh.speed < -0.5) {
            veh.speed = Math.min(0, veh.speed + veh.accel * 2.2 * dt);
          } else {
            veh.speed += inp.forward * veh.accel * (inp.boost ? 1.25 : 1.0) * dt;
          }
        } else if (inp.forward < -0.05) {
          if (veh.speed > 0.9) {
            veh.speed = Math.max(0, veh.speed - veh.accel * 2.3 * dt);
            veh.brakeHoldSec = 0;
          } else if (brakeHold < 0.2) {
            veh.speed = 0;
            veh.brakeHoldSec = brakeHold + dt;
          } else {
            veh.speed += inp.forward * veh.accel * 0.6 * dt;
          }
        } else {
          veh.brakeHoldSec = 0;
          veh.speed *= Math.max(0, 1 - dt * 3.2);
          if (Math.abs(veh.speed) < 0.2) veh.speed = 0;
        }
        veh.speed = Math.max(-12, Math.min(topSpeed, veh.speed));

        for (const pr of rgsProps) {
          if (pr.kind === 'boostpad' && Math.hypot(pr.x - veh.x, pr.z - veh.z) < 4.0) {
            veh.speed = Math.max(veh.speed, veh.boostSpeed * 1.05);
          }
        }

        const targetSteer = -inp.turn * 0.44;
        veh.steerAngle =
          (veh.steerAngle ?? 0) + (targetSteer - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8.5);

        const absSpd = Math.abs(veh.speed);
        if (absSpd > 0.4) {
          const dirSign = veh.speed >= 0 ? 1 : -1;
          const speedRatio = Math.min(1, absSpd / 14);
          const highSpeedDamp = 1 - Math.min(0.28, Math.max(0, absSpd - 22) / 90);
          const turnFactor = (0.52 + speedRatio * 0.48) * highSpeedDamp;
          const deltaRot = inp.turn * veh.turnRate * turnFactor * dt * dirSign;
          veh.rotY -= deltaRot;
          if (veh.category === 'tank' && Math.abs(inp.turretTurn ?? 0) < 0.05) {
            veh.turretYaw = (veh.turretYaw ?? veh.rotY) - deltaRot;
          }
        } else if (veh.category === 'tank' && Math.abs(inp.turn) > 0.1) {
          const deltaRot = inp.turn * 1.35 * dt;
          veh.rotY -= deltaRot;
          if (Math.abs(inp.turretTurn ?? 0) < 0.05) {
            veh.turretYaw = (veh.turretYaw ?? veh.rotY) - deltaRot;
          }
        }

        const prevRamp = getRampHeight(veh.x, veh.z, allRamps);
        const nextX = veh.x - Math.sin(veh.rotY) * veh.speed * dt;
        const nextZ = veh.z - Math.cos(veh.rotY) * veh.speed * dt;
        const colRadius =
          veh.category === 'superbike' ||
          veh.category === 'cruiser' ||
          veh.category === 'scooter'
            ? 0.9
            : veh.category === 'monster' || veh.category === 'tank' || veh.category === 'truck'
            ? 2.25
            : 1.75;

        const col = resolveBuildingCollision(nextX, veh.y, nextZ, colRadius, rgsBuildings, glooWalls);
        const rampRes = resolveRampInteraction(
          col.x,
          veh.y,
          col.z,
          colRadius,
          allRamps,
          veh.x,
          veh.z
        );
        veh.x = rampRes.x;
        veh.z = rampRes.z;
        if (col.hit || rampRes.hitWall) {
          if (absSpd > 19 && !col.hitBorder) {
            applyDamageToPlayer(p, Math.round((absSpd - 16) * 0.65));
            veh.hp = Math.max(0, veh.hp - Math.round((absSpd - 16) * 1.2));
          }
          veh.speed *= -0.18;
        }

        const ramp = { height: rampRes.height, slope: rampRes.slope };
        if (prevRamp.height > 1.8 && ramp.height < 0.5 && veh.speed > 8 && veh.y > 1.6) {
          veh.vy = Math.max(veh.vy, veh.speed * 0.48);
        }

        veh.y += veh.vy * dt;
        veh.vy -= gravity * dt;
        const onGround = veh.y <= ramp.height + 0.08;
        if (veh.y <= ramp.height) {
          veh.y = ramp.height;
          veh.vy = 0;
        }

        if (veh.y > 2.6 && !onGround) {
          p.stuntScore += Math.round(dt * 45);
        }

        const isBike =
          veh.category === 'superbike' ||
          veh.category === 'cruiser' ||
          veh.category === 'scooter';
        const doingWheelie =
          veh.canWheelie &&
          onGround &&
          veh.speed > 6 &&
          Boolean(inp.wheelie || (inp.boost && inp.forward > 0.5 && inp.descend));

        if (doingWheelie) p.stuntScore += Math.round(dt * 35);

        const targetPitch = doingWheelie
          ? 0.46
          : !onGround
          ? Math.max(-0.35, Math.min(0.42, veh.vy * 0.025))
          : ramp.height > 0.1
          ? ramp.slope
          : inp.forward < -0.1 && veh.speed > 2
          ? -0.05
          : 0;
        const targetRoll = isBike
          ? -inp.turn * Math.min(0.42, Math.abs(veh.speed) * 0.014)
          : -inp.turn * Math.min(0.07, Math.abs(veh.speed) * 0.002);

        veh.pitch += (targetPitch - veh.pitch) * Math.min(1, dt * 8.5);
        veh.roll += (targetRoll - veh.roll) * Math.min(1, dt * 9.0);
      }

      p.x = veh.x;
      p.y = veh.y;
      p.z = veh.z;
      p.rotY = veh.rotY;
      p.speed = veh.speed;
    } else if (!activeVeh) {
      if (canAdoptGuestPose && cp && Math.hypot(cp.x - p.x, cp.z - p.z) < 28) {
        const limit = WORLD_BORDER - 0.62;
        p.x = Math.max(-limit, Math.min(limit, cp.x));
        p.y = Math.max(0, Math.min(110, cp.y));
        p.z = Math.max(-limit, Math.min(limit, cp.z));
        p.vy = Math.max(-45, Math.min(45, cp.vy || 0));
        if (!inp.fire) p.rotY = cp.rotY;
        p.speed = Math.max(-14, Math.min(14, cp.speed));
        p.jetpackActive = Boolean(p.hasJetpack && inp.boost);
      } else {
        const maxWalkSpeed = inp.boost ? 9.6 : 5.6;
        let moveX = 0;
        let moveZ = 0;

        if (typeof inp.cameraYaw === 'number') {
          const fwdX = -Math.sin(inp.cameraYaw);
          const fwdZ = -Math.cos(inp.cameraYaw);
          const rightX = Math.cos(inp.cameraYaw);
          const rightZ = -Math.sin(inp.cameraYaw);
          moveX = fwdX * inp.forward + rightX * inp.turn;
          moveZ = fwdZ * inp.forward + rightZ * inp.turn;
          const mag = Math.hypot(moveX, moveZ);
          if (mag > 0.06) {
            const clampedMag = Math.min(1, mag);
            moveX /= mag;
            moveZ /= mag;
            if (typeof inp.cameraYaw === 'number') {
              p.rotY = lerpAngleShortest(p.rotY, inp.cameraYaw, 18 * dt);
            }
            const targetSpd = clampedMag * maxWalkSpeed;
            p.speed += (targetSpd - p.speed) * Math.min(1, dt * 12);
          } else {
            p.speed *= Math.max(0, 1 - dt * 14);
            if (Math.abs(p.speed) < 0.15) p.speed = 0;
          }
        } else {
          p.rotY -= inp.turn * 2.8 * dt;
          p.speed = inp.forward * maxWalkSpeed;
          moveX = -Math.sin(p.rotY);
          moveZ = -Math.cos(p.rotY);
        }

        const nextX = p.x + moveX * p.speed * dt;
        const nextZ = p.z + moveZ * p.speed * dt;
        const col = resolveBuildingCollision(nextX, p.y, nextZ, 0.52, rgsBuildings, glooWalls);
        const floor = resolveRampInteraction(col.x, p.y, col.z, 0.52, allRamps, p.x, p.z);
        p.x = floor.x;
        p.z = floor.z;

        if (p.hasJetpack && inp.boost) {
          p.jetpackActive = true;
          p.vy = Math.min(18, p.vy + 42 * dt);
        } else {
          p.jetpackActive = false;
          if (inp.jump && p.y <= floor.height + 0.16) {
            const jumpVel =
              modifiers.superJumpLevel === 2
                ? 30
                : modifiers.superJumpLevel === 1
                ? 19
                : 10.8;
            p.vy = jumpVel;
          }
        }

        p.y += p.vy * dt;
        p.vy -= gravity * dt;
        if (p.y <= floor.height) {
          p.y = floor.height;
          p.vy = 0;
        }
        if (p.y > 110) {
          p.y = 110;
          p.vy = Math.min(0, p.vy);
        }
      }
    }

    // Own House Bedroom Bed Heal (+15 HP/s) OR Hospital Heal Zone (-42, -42)
    const nearBed = Math.hypot(p.x - OWN_HOUSE_BED_POS.x, p.z - OWN_HOUSE_BED_POS.z) < 3.4;
    const nearHospital = Math.hypot(p.x - -42, p.z - -42) < 22;
    if (!p.infinityHealth && p.health < 100 && p.health > 0) {
      if (nearBed) {
        p.health = Math.min(100, p.health + 18 * dt);
      } else if (nearHospital) {
        p.health = Math.min(100, p.health + 22 * dt);
      } else if (p.wantedStars === 0) {
        p.health = Math.min(100, p.health + 3.5 * dt);
      }
    }

    // Collect Glowing City & Stunt Stars
    for (const s of stars) {
      if (!s.active) continue;
      const dist = Math.hypot(s.x - p.x, s.z - p.z);
      if (dist < (p.vehicleId ? 4.2 : 2.4) && Math.abs(s.y - (p.y + 1.2)) < 4.2) {
        s.active = false;
        p.stars += 1;
        p.stuntScore += 100;
        p.cash += 100;
        p.health = Math.min(100, p.health + 12);
        starCollectedBy.push(p.id);
      }
    }

    // Collect Glowing Stunt Rings (+৳150 & +200 Stunt Points!)
    for (const sr of stuntRings) {
      if (sr.cooldownSec > 0) continue;
      const dXZ = Math.hypot(sr.x - p.x, sr.z - p.z);
      if (dXZ < sr.radius + 1.5 && Math.abs(sr.y - (p.y + 1.2)) < sr.radius + 2.2) {
        sr.cooldownSec = 20;
        p.cash += 150;
        p.stuntScore += 200;
        p.stars += 1;
        starCollectedBy.push(p.id);
        setToast('Stunt Ring Cleared! +৳150', p.name);
      }
    }

    // Street Race Proximity Auto-Start & Checkpoint Progression
    if (streetRace.status === 'idle' && streetRace.cooldownSec <= 0) {
      if (Math.hypot(RACE_START_POS.x - p.x, RACE_START_POS.z - p.z) < 5.5 && p.vehicleId) {
        streetRace.status = 'active';
        streetRace.raceId += 1;
        streetRace.checkpointByPlayer = {};
        for (const rp of world.players) {
          streetRace.checkpointByPlayer[rp.id] = 0;
        }
        streetRace.winnerName = null;
        setToast('Street Race Started! Follow Checkpoints!', p.name);
      }
    } else if (streetRace.status === 'active') {
      const cpIdx = streetRace.checkpointByPlayer[p.id] ?? 0;
      const targetCp = streetRace.checkpoints[cpIdx];
      if (targetCp && Math.hypot(targetCp.x - p.x, targetCp.z - p.z) < 8.5) {
        const nextIdx = cpIdx + 1;
        if (nextIdx >= streetRace.checkpoints.length) {
          p.cash += 400;
          p.stuntScore += 500;
          streetRace.status = 'finished';
          streetRace.winnerName = p.name;
          streetRace.cooldownSec = 8;
          starCollectedBy.push(p.id);
          setToast('RACE WINNER! +৳400 Cash!', p.name);
        } else {
          streetRace.checkpointByPlayer[p.id] = nextIdx;
          p.cash += 40;
          p.stuntScore += 60;
          starCollectedBy.push(p.id);
        }
      }
    }

    // Collect Random Map Loot Chests & Landed Supply Airdrops
    for (let ci = lootChests.length - 1; ci >= 0; ci--) {
      const ch = lootChests[ci];
      if (ch.y > 3.2) continue;
      if (Math.hypot(ch.x - p.x, ch.z - p.z) < (p.vehicleId ? 4.2 : 2.8)) {
        const prefix = ch.isAirdrop ? 'Airdrop Loot' : 'Chest Loot';
        if (ch.reward === 'ak47') {
          if (!p.unlockedWeapons.includes('ak47')) p.unlockedWeapons.push('ak47');
          p.weapon = 'ak47';
          setToast(`${prefix}: AK-47 Rifle!`, p.name);
        } else if (ch.reward === 'rpg') {
          if (!p.unlockedWeapons.includes('rpg')) p.unlockedWeapons.push('rpg');
          p.weapon = 'rpg';
          setToast(`${prefix}: RPG Launcher!`, p.name);
        } else if (ch.reward === 'grenades') {
          p.grenades += ch.amount;
          setToast(`${prefix}: +${ch.amount} Grenades!`, p.name);
        } else if (ch.reward === 'medkit') {
          p.health = Math.min(100, p.health + ch.amount);
          p.armor = Math.min(100, p.armor + 35);
          setToast(`${prefix}: Medkit & Armor!`, p.name);
        } else {
          p.cash += ch.amount;
          setToast(`${prefix}: +৳${ch.amount} Cash!`, p.name);
        }
        p.stuntScore += ch.isAirdrop ? 250 : 150;
        pushHit(p.id, 'chest');
        starCollectedBy.push(p.id);
        lootChests.splice(ci, 1);
      }
    }

    return p;
  });

  // 5b. Vehicle-to-Vehicle Collisions with Realistic Momentum + Vehicle HP Damage
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      const a = vehicles[i];
      const b = vehicles[j];
      if (Math.abs(a.y - b.y) > 2.6) continue;
      const minDist = getVehicleRadius(a) + getVehicleRadius(b);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < minDist * minDist) {
        const d = Math.sqrt(d2);
        const overlap = minDist - d;
        const nx = dx / d;
        const nz = dz / d;
        const aMove = a.driverId ? 0.45 : 0.65;
        const bMove = b.driverId ? 0.45 : 0.65;
        const sum = aMove + bMove;
        a.x = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, a.x - nx * overlap * (aMove / sum)));
        a.z = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, a.z - nz * overlap * (aMove / sum)));
        b.x = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, b.x + nx * overlap * (bMove / sum)));
        b.z = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, b.z + nz * overlap * (bMove / sum)));
        const impactSpd = Math.abs(a.speed) + Math.abs(b.speed);
        if (impactSpd > 14) {
          const dmg = Math.round((impactSpd - 12) * 0.9);
          a.hp = Math.max(0, a.hp - dmg);
          b.hp = Math.max(0, b.hp - dmg);
        }
        if (Math.abs(a.speed) > 4 || Math.abs(b.speed) > 4) {
          a.speed *= 0.58;
          b.speed *= 0.58;
        }
      }
    }
  }

  // 5c. On-Foot Player vs Vehicle Collisions
  for (const p of players) {
    if (p.vehicleId || (p.wastedTimer && p.wastedTimer > 0)) continue;
    for (const v of vehicles) {
      if (Math.abs(p.y - v.y) > 2.4) continue;
      const minDist = getVehicleRadius(v) + 0.55;
      const dx = p.x - v.x;
      const dz = p.z - v.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < minDist * minDist) {
        const d = Math.sqrt(d2);
        const push = minDist - d;
        p.x = Math.max(-WORLD_BORDER + 1, Math.min(WORLD_BORDER - 1, p.x + (dx / d) * push));
        p.z = Math.max(-WORLD_BORDER + 1, Math.min(WORLD_BORDER - 1, p.z + (dz / d) * push));
      }
    }
  }

  // Sync vehicle passengers cleanly
  for (const p of players) {
    if (p.vehicleId) {
      const veh = vehicles.find((v) => v.id === p.vehicleId);
      if (veh) {
        p.x = veh.x;
        p.y = veh.y;
        p.z = veh.z;
        p.rotY = veh.rotY;
        p.speed = veh.speed;
        if (veh.driverId === p.id) {
          p.seatIndex = 0;
        } else {
          const pIdx = (veh.passengerIds || []).indexOf(p.id);
          p.seatIndex = pIdx >= 0 ? pIdx + 1 : 1;
        }
      } else {
        p.vehicleId = null;
        p.seatIndex = 0;
      }
    }
  }

  // 6. Explosions, Vehicles Destruction, Gloo Walls, Projectiles, PvP & Police Damage
  const triggerExplosion = (x: number, y: number, z: number, ownerId: string, isMissile = false) => {
    explosionTriggered = true;
    explosions.push({
      id: Math.floor(world.elapsedMs * 10) + explosions.length + 1,
      x,
      y,
      z,
      age: 0,
    });
    const shooter = players.find((p) => p.id === ownerId);
    const blastRadius = isMissile ? 16 : 12.5;

    for (const gw of glooWalls) {
      if (Math.hypot(gw.x - x, gw.z - z) < blastRadius) {
        gw.hp -= 120;
      }
    }

    for (const v of vehicles) {
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < blastRadius) {
        if (!v.driverId) v.vy = Math.max(v.vy, (blastRadius - d) * 1.45);
        v.hp = Math.max(0, v.hp - Math.round((1 - d / blastRadius) * (isMissile ? 150 : 110)));
      }
    }

    for (const cop of policeUnits) {
      const d = Math.hypot(cop.x - x, cop.z - z);
      if (d < blastRadius) {
        cop.hp -= Math.round((1 - d / blastRadius) * (isMissile ? 160 : 125));
        if (shooter) pushHit(shooter.id, 'police');
      }
    }

    for (const pl of players) {
      if (pl.id === ownerId || pl.infinityHealth || (pl.wastedTimer && pl.wastedTimer > 0)) continue;
      const d = Math.hypot(pl.x - x, pl.z - z);
      if (d < blastRadius && Math.abs(pl.y - y) < 8) {
        const dmg = Math.round((1 - d / blastRadius) * (isMissile ? 78 : 65));
        if (dmg > 4) {
          applyDamageToPlayer(pl, dmg);
          if (shooter) {
            shooter.stuntScore += 80;
            pushHit(shooter.id, 'player');
          }
        }
      }
    }

    for (const c of creatures) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < blastRadius) {
        c.hp -= isMissile ? 160 : 120;
        if (c.kind === 'trex' || c.kind === 'raptor') {
          c.aggroTargetId = ownerId;
          c.aggroTimer = 16;
        }
        if (shooter) {
          shooter.stuntScore += 120;
          pushHit(shooter.id, 'creature');
          if (c.kind === 'npc') {
            shooter.wantedStars = Math.min(5, Math.max(1, shooter.wantedStars + 1));
            shooter.wantedEscapeTimer = 0;
          }
        }
      }
    }

    for (const b of layout.buildings) {
      if (destroyedSet.has(b.id)) continue;
      if (
        b.isMansion ||
        b.isStore ||
        b.isHospital ||
        b.isPoliceStation ||
        b.isAirportTower ||
        b.isHangar
      ) {
        continue;
      }
      if (
        Math.abs(b.x - x) < b.w / 2 + (isMissile ? 8.5 : 6.5) &&
        Math.abs(b.z - z) < b.d / 2 + (isMissile ? 8.5 : 6.5)
      ) {
        destroyedSet.add(b.id);
        destroyedBuildingIds.push(b.id);
        if (shooter) {
          shooter.stuntScore += 250;
          shooter.cash += 120;
          pushHit(shooter.id, 'building');
          setToast('Building Demolished! (+250)', shooter.name);
        }
      }
    }
  };

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.ttl -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.z += pr.vz * dt;
    if (pr.kind === 'rpg') pr.vy -= 4.5 * dt;
    if (pr.kind === 'missile') pr.vy -= 14.0 * dt;
    if (pr.kind === 'grenade') {
      pr.vy -= 22.0 * dt;
      if (pr.y <= 0.25) {
        pr.y = 0.25;
        pr.vy = Math.abs(pr.vy) * 0.42;
        pr.vx *= 0.65;
        pr.vz *= 0.65;
      }
    }

    let hitSomething = pr.ttl <= 0 || (pr.kind !== 'grenade' && pr.y <= 0.15);

    // Gloo wall projectile block
    if (!hitSomething) {
      for (const gw of glooWalls) {
        if (gw.hp <= 0 || pr.y > gw.y + 2.8) continue;
        const dx = pr.x - gw.x;
        const dz = pr.z - gw.z;
        const cos = Math.cos(-gw.rotY);
        const sin = Math.sin(-gw.rotY);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (Math.abs(lx) < 2.55 && Math.abs(lz) < 0.65) {
          gw.hp -= pr.damage ?? 22;
          if (pr.kind === 'grenade') {
            pr.vx *= -0.45;
            pr.vz *= -0.45;
          } else {
            hitSomething = true;
          }
          break;
        }
      }
    }

    if (!hitSomething && pr.kind !== 'grenade') {
      const bCol = resolveBuildingCollision(pr.x, pr.y, pr.z, 0.45, rgsBuildings, []);
      if (bCol.hit) hitSomething = true;
    }

    if (!hitSomething && pr.kind !== 'grenade') {
      for (const pl of players) {
        if (pl.id === pr.ownerId || (pl.wastedTimer && pl.wastedTimer > 0)) continue;
        const shooter = players.find((s) => s.id === pr.ownerId);
        if (shooter?.vehicleId && pl.vehicleId === shooter.vehicleId) continue;
        const hitR = pl.vehicleId ? 2.4 : 1.55;
        if (
          Math.hypot(pl.x - pr.x, pl.z - pr.z) < hitR &&
          pr.y >= pl.y - 0.6 &&
          pr.y <= pl.y + 2.5
        ) {
          const dmg = pr.damage ?? (pr.kind === 'missile' ? 90 : pr.kind === 'rpg' ? 75 : 18);
          applyDamageToPlayer(pl, dmg);
          hitSomething = true;
          if (shooter) {
            shooter.stuntScore += 60;
            pushHit(shooter.id, 'player');
          }
          break;
        }
      }
    }

    // Hit Police Units directly
    if (!hitSomething && pr.kind !== 'grenade') {
      for (const cop of policeUnits) {
        if (Math.hypot(cop.x - pr.x, cop.z - pr.z) < 2.4 && pr.y <= 2.5) {
          cop.hp -= pr.kind === 'missile' ? 140 : pr.kind === 'rpg' ? 110 : (pr.damage ?? 22);
          hitSomething = true;
          const shooter = players.find((p) => p.id === pr.ownerId);
          if (shooter) pushHit(shooter.id, 'police');
          break;
        }
      }
    }

    // Hit Vehicles directly (reduces Vehicle HP!)
    if (!hitSomething && pr.kind !== 'grenade') {
      for (const v of vehicles) {
        const shooter = players.find((p) => p.id === pr.ownerId);
        if (shooter?.vehicleId === v.id) continue;
        const hitR = getVehicleRadius(v);
        if (Math.hypot(v.x - pr.x, v.z - pr.z) < hitR && pr.y >= v.y - 0.5 && pr.y <= v.y + 2.8) {
          v.hp = Math.max(0, v.hp - (pr.damage ?? 22));
          hitSomething = true;
          if (shooter) pushHit(shooter.id, 'vehicle');
          break;
        }
      }
    }

    if (!hitSomething && pr.kind !== 'grenade') {
      for (const c of creatures) {
        const hitR = c.kind === 'trex' ? 3.2 : 1.55;
        if (Math.hypot(c.x - pr.x, c.z - pr.z) < hitR) {
          c.hp -= pr.kind === 'missile' ? 180 : pr.kind === 'rpg' ? 140 : (pr.damage ?? 28);
          c.state = 'run';
          if (c.kind === 'trex' || c.kind === 'raptor') {
            c.aggroTargetId = pr.ownerId;
            c.aggroTimer = 14;
          }
          hitSomething = true;
          const shooter = players.find((p) => p.id === pr.ownerId);
          if (shooter) {
            shooter.stuntScore += 50;
            pushHit(shooter.id, 'creature');
            if (c.kind === 'npc') {
              shooter.wantedStars = Math.min(5, Math.max(1, shooter.wantedStars + 1));
              shooter.wantedEscapeTimer = 0;
            }
          }
          break;
        }
      }
    }

    if (hitSomething) {
      if (pr.kind === 'rpg' || pr.kind === 'missile' || pr.kind === 'grenade') {
        triggerExplosion(pr.x, Math.max(0.5, pr.y), pr.z, pr.ownerId, pr.kind === 'missile');
      }
      projectiles.splice(i, 1);
    }
  }

  // Handle Destroyed Vehicles (explode, eject occupants, restore non-cheat starter or remove cheat!)
  for (let vi = vehicles.length - 1; vi >= 0; vi--) {
    const v = vehicles[vi];
    if (v.hp <= 0) {
      explosions.push({
        id: Math.floor(world.elapsedMs * 10) + explosions.length + 1,
        x: v.x,
        y: v.y + 0.8,
        z: v.z,
        age: 0,
      });
      explosionTriggered = true;
      for (const pl of players) {
        if (pl.vehicleId === v.id) {
          detachPlayerFromVehicle(pl);
          applyDamageToPlayer(pl, 24);
        }
      }
      if (v.spawnedByCheat) {
        vehicles.splice(vi, 1);
      } else {
        v.hp = v.maxHp;
        v.speed = 0;
        v.y = 0;
        v.vy = 0;
        v.driverId = null;
        v.passengerIds = [];
      }
    }
  }

  // 7. Update Creatures: Dinosaurs + Sidewalk Traffic-Rule NPCs
  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i];
    if (c.aggroTimer && c.aggroTimer > 0) {
      c.aggroTimer = Math.max(0, c.aggroTimer - dt);
      if (c.aggroTimer <= 0) c.aggroTargetId = null;
    }

    if (c.hp <= 0) {
      if (c.ownerId) {
        creatures.splice(i, 1);
        continue;
      } else {
        c.hp = c.maxHp;
        c.x = c.homeX;
        c.z = c.homeZ;
        c.aggroTargetId = null;
        c.aggroTimer = 0;
      }
    }

    if (c.ownerId && (c.kind === 'dog' || c.kind === 'horse')) {
      const owner = players.find((p) => p.id === c.ownerId);
      if (owner) {
        const dx = owner.x - c.x;
        const dz = owner.z - c.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 4.5) {
          const desired = Math.atan2(-dx, -dz);
          c.rotY = lerpAngleShortest(c.rotY, desired, 6 * dt);
          const spd = dist > 14 ? 13 : 6.5;
          c.x -= Math.sin(c.rotY) * spd * dt;
          c.z -= Math.cos(c.rotY) * spd * dt;
          c.state = dist > 10 ? 'run' : 'walk';
        } else {
          c.state = 'idle';
        }
        continue;
      }
    }

    let chasedPlayer: OpenWorldPlayer | null = null;
    if ((c.kind === 'trex' || c.kind === 'raptor') && c.aggroTargetId && (c.aggroTimer ?? 0) > 0) {
      const aggressor = players.find((pl) => pl.id === c.aggroTargetId);
      if (
        aggressor &&
        !(aggressor.wastedTimer && aggressor.wastedTimer > 0) &&
        aggressor.y < 6 &&
        Math.hypot(aggressor.x - c.x, aggressor.z - c.z) < 48
      ) {
        chasedPlayer = aggressor;
      } else {
        c.aggroTargetId = null;
        c.aggroTimer = 0;
      }
    }

    if (chasedPlayer) {
      const dx = chasedPlayer.x - c.x;
      const dz = chasedPlayer.z - c.z;
      const dist = Math.hypot(dx, dz);
      const desired = Math.atan2(-dx, -dz);
      c.rotY = lerpAngleShortest(c.rotY, desired, 5 * dt);
      if (dist > 3.2) {
        const chaseSpd = c.kind === 'raptor' ? 10.5 : 8.2;
        c.x -= Math.sin(c.rotY) * chaseSpd * dt;
        c.z -= Math.cos(c.rotY) * chaseSpd * dt;
        c.state = 'run';
      } else {
        c.state = 'attack';
        applyDamageToPlayer(chasedPlayer, 15 * dt);
      }
    } else if (c.kind === 'npc') {
      // Traffic-Rule Sidewalk Walk: stay straight along block curb & pause briefly at corners
      if (c.pauseTimer && c.pauseTimer > 0) {
        c.pauseTimer = Math.max(0, c.pauseTimer - dt);
        c.state = 'idle';
      } else {
        const leg = c.patrolLeg ?? 0;
        const axisAlongZ = c.variant % 2 === 0;
        const sign = leg % 2 === 0 ? 1 : -1;
        const targetX = axisAlongZ ? c.homeX : c.homeX + sign * 24;
        const targetZ = axisAlongZ ? c.homeZ + sign * 24 : c.homeZ;
        const dx = targetX - c.x;
        const dz = targetZ - c.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.2) {
          c.patrolLeg = (leg + 1) % 2;
          c.pauseTimer = 1.6;
          c.state = 'idle';
        } else {
          const desired = Math.atan2(-dx, -dz);
          c.rotY = lerpAngleShortest(c.rotY, desired, 6 * dt);
          const nx = c.x - Math.sin(c.rotY) * c.speed * dt;
          const nz = c.z - Math.cos(c.rotY) * c.speed * dt;
          const col = resolveBuildingCollision(nx, 0, nz, 0.85, rgsBuildings, glooWalls);
          c.x = col.x;
          c.z = col.z;
          if (col.hit) {
            c.patrolLeg = (leg + 1) % 2;
            c.pauseTimer = 0.8;
          }
          c.state = 'walk';
        }
      }
    } else {
      c.wanderAngle += 0.32 * dt;
      const orbitR = 20;
      const tx = c.homeX + Math.cos(c.wanderAngle) * orbitR;
      const tz = c.homeZ + Math.sin(c.wanderAngle) * orbitR;
      const dx = tx - c.x;
      const dz = tz - c.z;
      const desired = Math.atan2(-dx, -dz);
      c.rotY = lerpAngleShortest(c.rotY, desired, 3.5 * dt);
      const nx = c.x - Math.sin(c.rotY) * c.speed * dt;
      const nz = c.z - Math.cos(c.rotY) * c.speed * dt;
      const col = resolveBuildingCollision(nx, 0, nz, 1.1, rgsBuildings, glooWalls);
      c.x = col.x;
      c.z = col.z;
      if (col.hit) c.wanderAngle += 1.2;
      c.state = 'walk';
    }
  }

  // 8. Crime-Only Police Chase AI (Killable, 120 HP, spawns ONLY when wantedStars > 0)
  for (let ci = policeUnits.length - 1; ci >= 0; ci--) {
    const cop = policeUnits[ci];
    if (cop.hp <= 0) {
      explosions.push({
        id: Math.floor(world.elapsedMs * 10) + explosions.length + 1,
        x: cop.x,
        y: 0.9,
        z: cop.z,
        age: 0,
      });
      explosionTriggered = true;
      const target = players.find((p) => p.id === cop.targetPlayerId);
      if (target) {
        target.cash += 200;
        target.stuntScore += 150;
      }
      policeUnits.splice(ci, 1);
    }
  }

  const wantedPlayers = players.filter((p) => p.wantedStars > 0);
  const desiredPoliceCount = wantedPlayers.length > 0 ? Math.min(2, wantedPlayers.length) : 0;
  while (policeUnits.length < desiredPoliceCount && wantedPlayers.length > 0) {
    const target = wantedPlayers[policeUnits.length % wantedPlayers.length];
    const angle = policeUnits.length * 2.4 + 0.6;
    policeUnits.push({
      id: `cop_${Math.floor(world.elapsedMs)}_${policeUnits.length}`,
      x: Math.max(-WORLD_BORDER + 14, Math.min(WORLD_BORDER - 14, target.x + Math.cos(angle) * 58)),
      z: Math.max(-WORLD_BORDER + 14, Math.min(WORLD_BORDER - 14, target.z + Math.sin(angle) * 58)),
      rotY: 0,
      speed: 19,
      hp: 120,
      maxHp: 120,
      targetPlayerId: target.id,
      hitCooldown: 1.5,
    });
  }
  if (desiredPoliceCount === 0 && policeUnits.length > 0) {
    policeUnits.length = 0;
  }
  for (const cop of policeUnits) {
    cop.hitCooldown = Math.max(0, (cop.hitCooldown ?? 0) - dt);
    const target = wantedPlayers.find((p) => p.id === cop.targetPlayerId) || wantedPlayers[0];
    if (!target) continue;
    const dx = target.x - cop.x;
    const dz = target.z - cop.z;
    const dist = Math.hypot(dx, dz);
    const desired = Math.atan2(-dx, -dz);
    cop.rotY = lerpAngleShortest(cop.rotY, desired, 2.8 * dt);
    const chaseSpeed = dist > 9 ? 19 + target.wantedStars * 1.6 : 7;
    const nx = cop.x - Math.sin(cop.rotY) * chaseSpeed * dt;
    const nz = cop.z - Math.cos(cop.rotY) * chaseSpeed * dt;
    const col = resolveBuildingCollision(nx, 0, nz, 1.8, rgsBuildings, glooWalls);
    cop.x = col.x;
    cop.z = col.z;
    cop.speed = chaseSpeed;
    if (dist < 4.2 && cop.hitCooldown <= 0) {
      applyDamageToPlayer(target, 10);
      cop.hitCooldown = 1.4;
    }
  }

  for (const wp of wantedPlayers) {
    let minCopDist = Infinity;
    for (const cop of policeUnits) {
      const d = Math.hypot(cop.x - wp.x, cop.z - wp.z);
      if (d < minCopDist) minCopDist = d;
    }
    if (minCopDist > 44 || wp.y > 12) {
      wp.wantedEscapeTimer = (wp.wantedEscapeTimer ?? 0) + dt;
      if (wp.wantedEscapeTimer >= 10) {
        wp.wantedStars = 0;
        wp.wantedEscapeTimer = 0;
        setToast('Police Escaped! Wanted Cleared', wp.name);
      }
    } else {
      wp.wantedEscapeTimer = Math.max(0, (wp.wantedEscapeTimer ?? 0) - dt * 0.5);
    }
  }

  for (const veh of vehicles) {
    if (!veh.driverId) {
      if (veh.isTrafficNpc) {
        // Autonomous City Avenue Traffic Driver (lane keeping, intersection turns, obstacle braking)
        const fwdX = -Math.sin(veh.rotY);
        const fwdZ = -Math.cos(veh.rotY);
        let blocked = false;

        for (const other of vehicles) {
          if (other.id === veh.id || Math.abs(other.y - veh.y) > 2.5) continue;
          const dx = other.x - veh.x;
          const dz = other.z - veh.z;
          const along = dx * fwdX + dz * fwdZ;
          if (along > 0 && along < 11.5) {
            const lat = Math.abs(-dx * fwdZ + dz * fwdX);
            if (lat < 3.4) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) {
          for (const pl of players) {
            if (pl.vehicleId) continue;
            const dx = pl.x - veh.x;
            const dz = pl.z - veh.z;
            const along = dx * fwdX + dz * fwdZ;
            if (along > 0 && along < 9.5) {
              const lat = Math.abs(-dx * fwdZ + dz * fwdX);
              if (lat < 3.0) {
                blocked = true;
                break;
              }
            }
          }
        }

        const cruise = veh.trafficSpeed ?? 12.5;
        const targetSpd = blocked ? 0 : cruise;
        veh.speed += (targetSpd - veh.speed) * Math.min(1, dt * (blocked ? 7.0 : 3.0));

        const nx = veh.x + fwdX * veh.speed * dt;
        const nz = veh.z + fwdZ * veh.speed * dt;
        const col = resolveBuildingCollision(nx, veh.y, nz, 1.5, rgsBuildings, glooWalls);
        veh.x = col.x;
        veh.z = col.z;
        if (col.hit) {
          veh.trafficDir = veh.trafficDir === -1 ? 1 : -1;
          veh.rotY =
            veh.trafficAxis === 'z'
              ? veh.trafficDir === 1
                ? 0
                : Math.PI
              : veh.trafficDir === 1
              ? -Math.PI / 2
              : Math.PI / 2;
          veh.speed = 3;
        }

        // Wrap cleanly around city outer avenues & keep right-hand lane center
        if (veh.trafficAxis === 'x') {
          if (veh.x > 128) veh.x = -124;
          else if (veh.x < -128) veh.x = 124;
          const laneTargetZ =
            (veh.trafficLaneCoord ?? 21) + (veh.trafficDir === 1 ? 3.1 : -3.1);
          veh.z += (laneTargetZ - veh.z) * Math.min(1, dt * 4.5);
          veh.rotY = lerpAngleShortest(
            veh.rotY,
            veh.trafficDir === 1 ? -Math.PI / 2 : Math.PI / 2,
            6 * dt
          );
        } else {
          if (veh.z > 136) veh.z = -132;
          else if (veh.z < -136) veh.z = 132;
          const laneTargetX =
            (veh.trafficLaneCoord ?? 21) + (veh.trafficDir === 1 ? 3.1 : -3.1);
          veh.x += (laneTargetX - veh.x) * Math.min(1, dt * 4.5);
          veh.rotY = lerpAngleShortest(
            veh.rotY,
            veh.trafficDir === 1 ? 0 : Math.PI,
            6 * dt
          );
        }
        veh.steerAngle = 0;
        veh.pitch *= Math.max(0, 1 - dt * 5);
        veh.roll *= Math.max(0, 1 - dt * 5);
        continue;
      }

      if (Math.abs(veh.speed) > 0.05) {
        veh.speed *= Math.max(0, 1 - dt * 3.5);
        veh.x = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, veh.x - Math.sin(veh.rotY) * veh.speed * dt));
        veh.z = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, veh.z - Math.cos(veh.rotY) * veh.speed * dt));
      } else {
        veh.speed = 0;
      }
      if (veh.y > 0) {
        veh.vy = veh.canFly ? -5 : veh.vy - gravity * dt;
        veh.y = Math.max(0, veh.y + veh.vy * dt);
        if (veh.y === 0) veh.vy = 0;
      }
      veh.pitch *= Math.max(0, 1 - dt * 5);
      veh.roll *= Math.max(0, 1 - dt * 5);
      veh.steerAngle = (veh.steerAngle ?? 0) * Math.max(0, 1 - dt * 6);
      veh.brakeHoldSec = 0;
    }
  }

  // Keep steady living city traffic (14 active AI vehicles)
  const currentTrafficCount = vehicles.filter((v) => v.isTrafficNpc && !v.driverId).length;
  if (currentTrafficCount < TARGET_TRAFFIC_NPCS && vehicles.length < MAX_WORLD_VEHICLES) {
    const slotIdx = Math.floor(nextElapsedMs / 350) + currentTrafficCount;
    const spawnedTraffic = makeTrafficNpcVehicle(slotIdx, Math.floor(nextElapsedMs));
    const tooClose = vehicles.some((v) => Math.hypot(v.x - spawnedTraffic.x, v.z - spawnedTraffic.z) < 10);
    if (!tooClose) {
      vehicles.push(spawnedTraffic);
    }
  }

  if (stars.every((s) => !s.active)) {
    for (const s of stars) s.active = true;
  }

  const loopPerimeter = getRailwayLoopLength();
  const nextTrainProgress = (world.train.progress + (24 * dt) / loopPerimeter) % 1;
  const train = sampleTrainTransform(nextTrainProgress);

  return {
    next: {
      elapsedMs: nextElapsedMs,
      seed: world.seed,
      modifiers,
      players,
      vehicles,
      stars,
      dynamicRamps,
      rgsProps,
      glooWalls,
      lootChests,
      nextChestAtMs,
      creatures,
      policeUnits,
      projectiles,
      explosions,
      destroyedBuildingIds,
      hitEvents,
      stuntRings,
      streetRace,
      train,
      lastToast,
    },
    starCollectedBy,
    cheatTriggeredBy,
    explosionTriggered,
  };
}

export function stepLocalOpenWorldMovement(
  world: OpenWorldSnapshot,
  layout: CityLayout,
  localPlayerId: string,
  inp: OpenWorldInput,
  dtSec: number
): void {
  const p = world.players.find((pl) => pl.id === localPlayerId);
  if (!p || (p.wastedTimer && p.wastedTimer > 0)) return;

  const rawDt = Math.min(0.05, Math.max(0.001, dtSec));
  const timeScale = world.modifiers.slowMotion ? 0.42 : 1.0;
  const dt = rawDt * timeScale;
  const gravity = 28.0;

  const destroyedSet = new Set<number>(world.destroyedBuildingIds ?? []);
  const allRamps = buildAllRamps(layout, world.dynamicRamps, world.rgsProps);
  const rgsBuildings = buildCollisionBuildings(layout, destroyedSet, world.rgsProps);
  const glooWalls = world.glooWalls ?? [];

  const activeVeh = p.vehicleId ? world.vehicles.find((v) => v.id === p.vehicleId) || null : null;
  const isDriverOfVeh = Boolean(activeVeh && activeVeh.driverId === p.id);

  if (activeVeh && isDriverOfVeh) {
    const veh = activeVeh;
    if (veh.category === 'tank' && typeof inp.turretTurn === 'number' && Math.abs(inp.turretTurn) > 0.04) {
      veh.turretYaw = (veh.turretYaw ?? veh.rotY) - inp.turretTurn * 2.1 * dt;
    }

    if (veh.category === 'plane') {
      const targetThrottle = inp.forward > 0.05 ? 1 : inp.forward < -0.05 ? -0.4 : 0.22;
      const maxSpd = inp.boost ? veh.boostSpeed : veh.maxSpeed;
      veh.speed += targetThrottle * veh.accel * dt;
      veh.speed = Math.max(0, Math.min(maxSpd, veh.speed));

      const canLift = veh.speed > 16;
      const climbInput = inp.boost ? 1 : inp.descend ? -1 : 0;
      const targetVy = canLift
        ? climbInput * 18 + (veh.y < 1.5 && inp.forward > 0.3 ? 5 : 0)
        : -9;
      veh.vy += (targetVy - veh.vy) * Math.min(1, dt * 4.5);
      veh.y = Math.max(0, Math.min(95, veh.y + veh.vy * dt));

      veh.rotY -= inp.turn * veh.turnRate * dt;
      const nextX = veh.x - Math.sin(veh.rotY) * veh.speed * dt;
      const nextZ = veh.z - Math.cos(veh.rotY) * veh.speed * dt;
      const col = resolveBuildingCollision(nextX, veh.y, nextZ, 3.0, rgsBuildings, glooWalls);
      veh.x = col.x;
      veh.z = col.z;
      if (col.hit) veh.speed *= 0.25;

      const targetPitch = Math.max(-0.35, Math.min(0.42, veh.vy * 0.02));
      const targetRoll = -inp.turn * (veh.y > 1.5 ? 0.48 : 0.08);
      veh.pitch += (targetPitch - veh.pitch) * Math.min(1, dt * 6);
      veh.roll += (targetRoll - veh.roll) * Math.min(1, dt * 6);
      veh.steerAngle =
        (veh.steerAngle ?? 0) + (-inp.turn * 0.38 - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8);
    } else if (veh.canFly) {
      const targetClimb = inp.boost ? 20 : inp.descend ? -16 : 0;
      veh.vy += (targetClimb - veh.vy) * Math.min(1, dt * 5.0);
      veh.y = Math.max(0, Math.min(82, veh.y + veh.vy * dt));

      const maxFly = inp.boost ? veh.boostSpeed : veh.maxSpeed;
      if (Math.abs(inp.forward) > 0.05) {
        veh.speed += inp.forward * veh.accel * dt;
      } else {
        veh.speed *= Math.max(0, 1 - dt * 2.4);
      }
      veh.speed = Math.max(-14, Math.min(maxFly, veh.speed));
      veh.rotY -= inp.turn * veh.turnRate * dt;

      const nextX = veh.x - Math.sin(veh.rotY) * veh.speed * dt;
      const nextZ = veh.z - Math.cos(veh.rotY) * veh.speed * dt;
      const col = resolveBuildingCollision(nextX, veh.y, nextZ, 2.6, rgsBuildings, glooWalls);
      veh.x = col.x;
      veh.z = col.z;
      if (col.hit) veh.speed *= -0.25;

      const targetPitch = -Math.max(-0.26, Math.min(0.26, veh.speed * 0.008));
      const targetRoll = -inp.turn * 0.32;
      veh.pitch += (targetPitch - veh.pitch) * Math.min(1, dt * 6);
      veh.roll += (targetRoll - veh.roll) * Math.min(1, dt * 6);
      veh.steerAngle = 0;
    } else {
      const topSpeed = inp.boost ? veh.boostSpeed : veh.maxSpeed;
      const brakeHold = veh.brakeHoldSec ?? 0;

      if (inp.forward > 0.05) {
        veh.brakeHoldSec = 0;
        if (veh.speed < -0.5) {
          veh.speed = Math.min(0, veh.speed + veh.accel * 2.2 * dt);
        } else {
          veh.speed += inp.forward * veh.accel * (inp.boost ? 1.25 : 1.0) * dt;
        }
      } else if (inp.forward < -0.05) {
        if (veh.speed > 0.9) {
          veh.speed = Math.max(0, veh.speed - veh.accel * 2.3 * dt);
          veh.brakeHoldSec = 0;
        } else if (brakeHold < 0.2) {
          veh.speed = 0;
          veh.brakeHoldSec = brakeHold + dt;
        } else {
          veh.speed += inp.forward * veh.accel * 0.6 * dt;
        }
      } else {
        veh.brakeHoldSec = 0;
        veh.speed *= Math.max(0, 1 - dt * 3.2);
        if (Math.abs(veh.speed) < 0.2) veh.speed = 0;
      }
      veh.speed = Math.max(-12, Math.min(topSpeed, veh.speed));

      for (const pr of world.rgsProps) {
        if (pr.kind === 'boostpad' && Math.hypot(pr.x - veh.x, pr.z - veh.z) < 4.0) {
          veh.speed = Math.max(veh.speed, veh.boostSpeed * 1.05);
        }
      }

      const targetSteer = -inp.turn * 0.44;
      veh.steerAngle =
        (veh.steerAngle ?? 0) + (targetSteer - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8.5);

      const absSpd = Math.abs(veh.speed);
      if (absSpd > 0.4) {
        const dirSign = veh.speed >= 0 ? 1 : -1;
        const speedRatio = Math.min(1, absSpd / 14);
        const highSpeedDamp = 1 - Math.min(0.28, Math.max(0, absSpd - 22) / 90);
        const turnFactor = (0.52 + speedRatio * 0.48) * highSpeedDamp;
        const dRot = inp.turn * veh.turnRate * turnFactor * dt * dirSign;
        veh.rotY -= dRot;
        if (veh.category === 'tank' && Math.abs(inp.turretTurn ?? 0) < 0.05) {
          veh.turretYaw = (veh.turretYaw ?? veh.rotY) - dRot;
        }
      } else if (veh.category === 'tank' && Math.abs(inp.turn) > 0.1) {
        const dRot = inp.turn * 1.35 * dt;
        veh.rotY -= dRot;
        if (Math.abs(inp.turretTurn ?? 0) < 0.05) {
          veh.turretYaw = (veh.turretYaw ?? veh.rotY) - dRot;
        }
      }

      const prevRamp = getRampHeight(veh.x, veh.z, allRamps);
      const nextX = veh.x - Math.sin(veh.rotY) * veh.speed * dt;
      const nextZ = veh.z - Math.cos(veh.rotY) * veh.speed * dt;
      const colRadius =
        veh.category === 'superbike' ||
        veh.category === 'cruiser' ||
        veh.category === 'scooter'
          ? 0.9
          : veh.category === 'monster' || veh.category === 'tank' || veh.category === 'truck'
          ? 2.25
          : 1.75;

      const col = resolveBuildingCollision(nextX, veh.y, nextZ, colRadius, rgsBuildings, glooWalls);
      const rampRes = resolveRampInteraction(
        col.x,
        veh.y,
        col.z,
        colRadius,
        allRamps,
        veh.x,
        veh.z
      );
      veh.x = rampRes.x;
      veh.z = rampRes.z;
      if (col.hit || rampRes.hitWall) {
        veh.speed *= -0.18;
      }

      for (const other of world.vehicles) {
        if (other.id === veh.id || Math.abs(other.y - veh.y) > 2.6) continue;
        const minDist = getVehicleRadius(veh) + getVehicleRadius(other);
        const dx = veh.x - other.x;
        const dz = veh.z - other.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const overlap = minDist - d;
          veh.x = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, veh.x + (dx / d) * overlap));
          veh.z = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, veh.z + (dz / d) * overlap));
          if (Math.abs(veh.speed) > 4) veh.speed *= 0.62;
        }
      }

      const ramp = { height: rampRes.height, slope: rampRes.slope };
      if (prevRamp.height > 1.8 && ramp.height < 0.5 && veh.speed > 8 && veh.y > 1.6) {
        veh.vy = Math.max(veh.vy, veh.speed * 0.48);
      }

      veh.y += veh.vy * dt;
      veh.vy -= gravity * dt;
      const onGround = veh.y <= ramp.height + 0.08;
      if (veh.y <= ramp.height) {
        veh.y = ramp.height;
        veh.vy = 0;
      }

      const isBike =
        veh.category === 'superbike' ||
        veh.category === 'cruiser' ||
        veh.category === 'scooter';
      const doingWheelie =
        veh.canWheelie &&
        onGround &&
        veh.speed > 6 &&
        Boolean(inp.wheelie || (inp.boost && inp.forward > 0.5 && inp.descend));

      const targetPitch = doingWheelie
        ? 0.46
        : !onGround
        ? Math.max(-0.35, Math.min(0.42, veh.vy * 0.025))
        : ramp.height > 0.1
        ? ramp.slope
        : inp.forward < -0.1 && veh.speed > 2
        ? -0.05
        : 0;
      const targetRoll = isBike
        ? -inp.turn * Math.min(0.42, Math.abs(veh.speed) * 0.014)
        : -inp.turn * Math.min(0.07, Math.abs(veh.speed) * 0.002);

      veh.pitch += (targetPitch - veh.pitch) * Math.min(1, dt * 8.5);
      veh.roll += (targetRoll - veh.roll) * Math.min(1, dt * 9.0);
    }

    p.x = veh.x;
    p.y = veh.y;
    p.z = veh.z;
    p.vy = veh.vy;
    p.rotY = veh.rotY;
    p.speed = veh.speed;
  } else if (!activeVeh) {
    if (typeof inp.cameraYaw === 'number') {
      p.rotY = lerpAngleShortest(p.rotY, inp.cameraYaw, 18 * dt);
    }

    const maxWalkSpeed = inp.boost ? 9.6 : 5.6;
    let moveX = 0;
    let moveZ = 0;

    if (typeof inp.cameraYaw === 'number') {
      const fwdX = -Math.sin(inp.cameraYaw);
      const fwdZ = -Math.cos(inp.cameraYaw);
      const rightX = Math.cos(inp.cameraYaw);
      const rightZ = -Math.sin(inp.cameraYaw);
      moveX = fwdX * inp.forward + rightX * inp.turn;
      moveZ = fwdZ * inp.forward + rightZ * inp.turn;
      const mag = Math.hypot(moveX, moveZ);
      if (mag > 0.06) {
        const clampedMag = Math.min(1, mag);
        moveX /= mag;
        moveZ /= mag;
        const targetSpd = clampedMag * maxWalkSpeed;
        p.speed += (targetSpd - p.speed) * Math.min(1, dt * 12);
      } else {
        p.speed *= Math.max(0, 1 - dt * 14);
        if (Math.abs(p.speed) < 0.15) p.speed = 0;
      }
    } else {
      p.rotY -= inp.turn * 2.8 * dt;
      p.speed = inp.forward * maxWalkSpeed;
      moveX = -Math.sin(p.rotY);
      moveZ = -Math.cos(p.rotY);
    }

    const nextX = p.x + moveX * p.speed * dt;
    const nextZ = p.z + moveZ * p.speed * dt;
    const col = resolveBuildingCollision(nextX, p.y, nextZ, 0.52, rgsBuildings, glooWalls);
    const floor = resolveRampInteraction(col.x, p.y, col.z, 0.52, allRamps, p.x, p.z);
    p.x = floor.x;
    p.z = floor.z;

    for (const v of world.vehicles) {
      if (Math.abs(p.y - v.y) > 2.4) continue;
      const minDist = getVehicleRadius(v) + 0.55;
      const dx = p.x - v.x;
      const dz = p.z - v.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < minDist * minDist) {
        const d = Math.sqrt(d2);
        const push = minDist - d;
        p.x = Math.max(-WORLD_BORDER + 1, Math.min(WORLD_BORDER - 1, p.x + (dx / d) * push));
        p.z = Math.max(-WORLD_BORDER + 1, Math.min(WORLD_BORDER - 1, p.z + (dz / d) * push));
      }
    }

    if (p.hasJetpack && inp.boost) {
      p.jetpackActive = true;
      p.vy = Math.min(18, p.vy + 42 * dt);
    } else {
      p.jetpackActive = false;
      if (inp.jump && p.y <= floor.height + 0.16) {
        const jumpVel =
          world.modifiers.superJumpLevel === 2
            ? 30
            : world.modifiers.superJumpLevel === 1
            ? 19
            : 10.8;
        p.vy = jumpVel;
      }
    }

    p.y += p.vy * dt;
    p.vy -= gravity * dt;
    if (p.y <= floor.height) {
      p.y = floor.height;
      p.vy = 0;
    }
    if (p.y > 110) {
      p.y = 110;
      p.vy = Math.min(0, p.vy);
    }
  }
}

const WEAPON_LIST: WeaponId[] = ['fists', 'pistol', 'ak47', 'rpg', 'grenade'];
const OUTFIT_LIST: OutfitId[] = ['casual', 'suit', 'swat', 'punk', 'soldier', 'rgb'];

export function syncOpenWorldRoomPlayers(
  world: OpenWorldSnapshot,
  roomPlayers: PlayerInfo[]
): boolean {
  const activeIds = new Set(roomPlayers.map((rp) => rp.id));
  let changed = false;

  const kept: OpenWorldPlayer[] = [];
  for (const wp of world.players) {
    if (!activeIds.has(wp.id)) {
      changed = true;
      for (const v of world.vehicles) {
        if (v.driverId === wp.id) {
          v.driverId = null;
          v.speed *= 0.35;
        }
        if (v.passengerIds && v.passengerIds.includes(wp.id)) {
          v.passengerIds = v.passengerIds.filter((pid) => pid !== wp.id);
        }
      }
    } else {
      kept.push(wp);
    }
  }

  const existingById = new Map(kept.map((p) => [p.id, p]));
  const sorted = [...roomPlayers].sort((a, b) => a.slot - b.slot);
  for (let i = 0; i < sorted.length; i++) {
    const rp = sorted[i];
    const ex = existingById.get(rp.id);
    if (!ex) {
      changed = true;
      const spreadX = ((rp.slot % 2 === 0 ? 1 : -1) * Math.ceil(rp.slot / 2)) * 2.4;
      const spreadZ = 15.5 + Math.floor(rp.slot / 4) * 2.5;
      kept.push({
        id: rp.id,
        slot: rp.slot,
        name: rp.name,
        color: rp.color,
        kind: rp.kind,
        x: spreadX,
        y: 0,
        z: spreadZ,
        vy: 0,
        rotY: Math.PI,
        speed: 0,
        vehicleId: null,
        seatIndex: 0,
        hasJetpack: false,
        jetpackActive: false,
        health: 100,
        armor: 0,
        infinityHealth: false,
        wastedTimer: 0,
        wantedStars: 0,
        wantedEscapeTimer: 0,
        weapon: 'pistol',
        unlockedWeapons: ['fists', 'pistol', 'grenade'],
        grenades: 5,
        cash: 50,
        glooCooldown: 0,
        punchTimer: 0,
        outfitId: 'casual',
        fireCooldown: 0,
        stars: 0,
        stuntScore: 0,
        avatar: rp.avatar,
      });
    } else {
      if (ex.name !== rp.name) {
        ex.name = rp.name;
        changed = true;
      }
      if (rp.avatar && JSON.stringify(ex.avatar) !== JSON.stringify(rp.avatar)) {
        ex.avatar = rp.avatar;
        changed = true;
      }
    }
  }

  if (changed) {
    kept.sort((a, b) => a.slot - b.slot);
    world.players = kept;
  }
  return changed;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

export function buildOpenWorldFastDelta(world: OpenWorldSnapshot): OpenWorldFastDelta {
  const activeVehicles = world.vehicles
    .filter(
      (v) =>
        v.driverId !== null ||
        (v.passengerIds && v.passengerIds.length > 0) ||
        Math.abs(v.speed) > 0.15 ||
        v.y > 0.15 ||
        v.hp < v.maxHp
    )
    .map(
      (v) =>
        [
          v.id,
          r2(v.x),
          r2(v.y),
          r2(v.z),
          r1(v.vy),
          r2(v.rotY),
          r2(v.pitch),
          r2(v.roll),
          r1(v.speed),
          r2(v.steerAngle ?? 0),
          Math.round(v.hp),
          r2(v.turretYaw ?? v.rotY),
          v.driverId,
          v.passengerIds,
          v.color,
        ] as OpenWorldFastDelta['v'][number]
    );

  const delta: OpenWorldFastDelta = {
    __full: false,
    t: Math.round(world.elapsedMs),
    p: world.players.map((p) => {
      const flags =
        (p.hasJetpack ? 1 : 0) |
        (p.jetpackActive ? 2 : 0) |
        (p.infinityHealth ? 4 : 0) |
        (p.unlockedWeapons.includes('ak47') ? 8 : 0) |
        (p.unlockedWeapons.includes('rpg') ? 16 : 0);
      const wIdx = Math.max(0, WEAPON_LIST.indexOf(p.weapon));
      const oIdx = Math.max(0, OUTFIT_LIST.indexOf(p.outfitId));
      return [
        p.id,
        r2(p.x),
        r2(p.y),
        r2(p.z),
        r1(p.vy),
        r2(p.rotY),
        r1(p.speed),
        p.vehicleId,
        p.seatIndex ?? 0,
        flags,
        Math.round(p.health),
        Math.round(p.armor ?? 0),
        r1(p.wastedTimer ?? 0),
        p.wantedStars,
        wIdx,
        oIdx,
        p.stars,
        Math.round(p.stuntScore),
        Math.round(p.cash ?? 0),
        p.grenades ?? 0,
        r1(p.glooCooldown ?? 0),
        r2(p.punchTimer ?? 0),
      ];
    }),
    v: activeVehicles,
    tr: Math.round(world.train.progress * 10000) / 10000,
  };

  if (world.policeUnits.length > 0) delta.pol = world.policeUnits;
  if (world.projectiles.length > 0) delta.pr = world.projectiles;
  if (world.explosions.length > 0) delta.ex = world.explosions;
  if (world.glooWalls && world.glooWalls.length > 0) delta.gw = world.glooWalls;
  if (world.lootChests && world.lootChests.length > 0) delta.lc = world.lootChests;
  if (world.hitEvents && world.hitEvents.length > 0) delta.hi = world.hitEvents;
  if (world.stuntRings && world.stuntRings.length > 0) {
    delta.sr = world.stuntRings.map((sr) => r1(sr.cooldownSec));
  }
  if (world.streetRace) {
    delta.rc = {
      s: world.streetRace.status,
      id: world.streetRace.raceId,
      cp: world.streetRace.checkpointByPlayer,
      w: world.streetRace.winnerName ?? null,
      cd: r1(world.streetRace.cooldownSec),
    };
  }
  if (world.lastToast) delta.lt = world.lastToast;

  return delta;
}

export function mergeOpenWorldFastDelta(
  prev: OpenWorldSnapshot,
  delta: OpenWorldFastDelta
): OpenWorldSnapshot {
  const playerMap = new Map(delta.p.map((row) => [row[0], row]));
  const vehMap = new Map(delta.v.map((row) => [row[0], row]));

  const nextPlayers = prev.players.map((p) => {
    const dp = playerMap.get(p.id);
    if (!dp) return p;
    const flags = dp[9];
    const unlocked: WeaponId[] = ['fists', 'pistol', 'grenade'];
    if (flags & 8) unlocked.push('ak47');
    if (flags & 16) unlocked.push('rpg');
    return {
      ...p,
      x: dp[1],
      y: dp[2],
      z: dp[3],
      vy: dp[4],
      rotY: dp[5],
      speed: dp[6],
      vehicleId: dp[7],
      seatIndex: dp[8],
      hasJetpack: Boolean(flags & 1),
      jetpackActive: Boolean(flags & 2),
      infinityHealth: Boolean(flags & 4),
      unlockedWeapons: unlocked,
      health: dp[10],
      armor: dp[11],
      wastedTimer: dp[12],
      wantedStars: dp[13],
      weapon: WEAPON_LIST[dp[14]] || 'pistol',
      outfitId: OUTFIT_LIST[dp[15]] || 'casual',
      stars: dp[16],
      stuntScore: dp[17],
      cash: dp[18],
      grenades: dp[19],
      glooCooldown: dp[20],
      punchTimer: dp[21],
    };
  });

  const nextVehicles = prev.vehicles.map((v) => {
    const dv = vehMap.get(v.id);
    if (!dv) return v;
    return {
      ...v,
      x: dv[1],
      y: dv[2],
      z: dv[3],
      vy: dv[4],
      rotY: dv[5],
      pitch: dv[6],
      roll: dv[7],
      speed: dv[8],
      steerAngle: dv[9],
      hp: dv[10],
      turretYaw: dv[11],
      driverId: dv[12],
      passengerIds: dv[13],
      color: dv[14],
    };
  });

  const nextRings =
    delta.sr && prev.stuntRings
      ? prev.stuntRings.map((sr, i) => ({
          ...sr,
          cooldownSec: delta.sr?.[i] ?? sr.cooldownSec,
        }))
      : prev.stuntRings;

  const nextRace =
    delta.rc && prev.streetRace
      ? {
          ...prev.streetRace,
          status: delta.rc.s,
          raceId: delta.rc.id,
          checkpointByPlayer: delta.rc.cp,
          winnerName: delta.rc.w ?? null,
          cooldownSec: delta.rc.cd,
        }
      : prev.streetRace;

  return {
    ...prev,
    elapsedMs: delta.t,
    players: nextPlayers,
    vehicles: nextVehicles,
    policeUnits: delta.pol ?? [],
    projectiles: delta.pr ?? [],
    explosions: delta.ex ?? [],
    glooWalls: delta.gw ?? [],
    lootChests: delta.lc ?? [],
    hitEvents: delta.hi ?? [],
    stuntRings: nextRings,
    streetRace: nextRace,
    train: sampleTrainTransform(delta.tr),
    lastToast: delta.lt ?? prev.lastToast,
  };
}
