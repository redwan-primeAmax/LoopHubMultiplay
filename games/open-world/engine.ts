import { PlayerInfo } from '@/lib/p2p/types';
import {
  MAP_TELEPORTS,
  OUTFIT_CATALOG,
  resolveVehicleCheat,
  VEHICLE_CHEATS,
  WEAPON_CATALOG,
} from './cheats';
import {
  CityBuilding,
  CityStar,
  OpenWorldCommand,
  OpenWorldInput,
  OpenWorldPlayer,
  OpenWorldSnapshot,
  OpenWorldVehicle,
  OutfitId,
  PoliceUnit,
  RgsProp,
  RgsPropKind,
  StuntRamp,
  TrainState,
  VehicleSpec,
  WeaponId,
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
export const DINO_PARK_CENTER = { x: -130, z: -112 };
const MAX_WORLD_VEHICLES = 20;
const MAX_DYNAMIC_RAMPS = 8;
const MAX_RGS_PROPS = 18;
const MAX_CREATURES = 20;

function lerpAngleShortest(current: number, target: number, maxStep: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

export function sampleTrainTransform(progress: number): TrainState {
  const p = ((progress % 1) + 1) % 1;
  const side = p * 4;
  const H = RAIL_TRACK_HALF;
  let x = 0;
  let z = -H;
  let rotY = Math.PI / 2;

  if (side < 1) {
    x = -H + side * H * 2;
    z = -H;
    rotY = -Math.PI / 2;
  } else if (side < 2) {
    x = H;
    z = -H + (side - 1) * H * 2;
    rotY = Math.PI;
  } else if (side < 3) {
    x = H - (side - 2) * H * 2;
    z = H;
    rotY = Math.PI / 2;
  } else {
    x = -H;
    z = H - (side - 3) * H * 2;
    rotY = 0;
  }
  return { progress: p, x, z, rotY };
}

export function generateCityLayout(seed: number): CityLayout {
  const rng = mulberry32(seed);
  const buildings: CityBuilding[] = [];
  const treeSpots: Array<{ x: number; z: number; scale: number; variant: number }> = [];
  const lampSpots: Array<{ x: number; z: number; rotY: number }> = [];

  let bId = 1;

  // 1. Iconic White Safehouse Mansion collider at (0, -4)
  buildings.push({
    id: bId++,
    x: -1.5,
    z: -4.5,
    w: 17.5,
    d: 13.0,
    h: 9.2,
    color: 0xf8fafc,
    roofAccent: 0x1e293b,
    isMansion: true,
  });

  // 2. Airport Control Tower & Hangar on the East Runway Zone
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

  // 3. City Downtown Blocks — each generic city block gets a REAL Quaternius .glb building variant!
  const blockCentersX = [-84, -42, 42, 84];
  const blockCentersZ = [-126, -84, -42, 42, 84, 126];
  const wallPalette = [0xe2e8f0, 0xfde68a, 0xcbd5e1, 0xfed7aa, 0x94a3b8, 0xd6d3d1];
  const accentPalette = [0xf59e0b, 0x0ea5e9, 0x10b981, 0xef4444, 0x334155];

  for (const bx of blockCentersX) {
    for (const bz of blockCentersZ) {
      // Keep parks open with real .glb trees
      if ((bx === -42 && bz === 42) || (bx === 42 && bz === -42)) {
        for (let t = 0; t < 6; t++) {
          treeSpots.push({
            x: bx + (rng() - 0.5) * 18,
            z: bz + (rng() - 0.5) * 18,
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
        rotY: Math.floor(rng() * 4) * (Math.PI / 2),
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

  // Streetlamps along main N-S and E-W avenues
  for (let i = -130; i <= 130; i += 36) {
    if (Math.abs(i) < 22) continue;
    lampSpots.push({ x: -10.5, z: i, rotY: Math.PI / 2 });
    lampSpots.push({ x: 10.5, z: i, rotY: -Math.PI / 2 });
    lampSpots.push({ x: i, z: -69, rotY: 0 });
  }

  // Jungle Trees around the Jurassic Dino Park (NW Zone!)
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

  // Natural outer tree groves beyond the railway loop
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

  // Iconic Mega Stunt Park & Avenue Ramps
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
    fx: spec.fx ?? 'none',
    color: spec.defaultColor,
    accentColor: spec.accentColor,
    driverId: null,
    maxSeats,
    passengerIds: [],
    steerAngle: 0,
    spawnedByCheat,
    brakeHoldSec: 0,
  };
}

export function createInitialOpenWorld(
  players: PlayerInfo[],
  seed: number
): OpenWorldSnapshot {
  const sorted = [...players].sort((a, b) => a.slot - b.slot);
  const outfitCycle: OutfitId[] = ['casual', 'suit', 'swat', 'punk', 'soldier'];

  const worldPlayers: OpenWorldPlayer[] = sorted.map((p, idx) => {
    const spreadX = idx === 0 ? 0 : ((idx % 2 === 0 ? 1 : -1) * Math.ceil(idx / 2)) * 2.2;
    const spreadZ = 15.5 + Math.floor(idx / 4) * 2.5;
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
      rotY: Math.PI, // Facing out of the White Mansion driveway toward the open avenue
      speed: 0,
      vehicleId: null,
      seatIndex: 0,
      hasJetpack: false,
      jetpackActive: false,
      health: 100,
      infinityHealth: false,
      wastedTimer: 0,
      wantedStars: 0,
      weapon: 'fists',
      outfitId: outfitCycle[idx % outfitCycle.length],
      fireCooldown: 0,
      stars: 0,
      stuntScore: 0,
    };
  });

  // Starter fleet parked outside Safehouse Mansion + Airport + Police Station + Stunt Park!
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

  // Living World: Jurassic Dino Park T-Rex & Velociraptors + Walking City Citizens!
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
      homeX: DINO_PARK_CENTER.x - 6,
      homeZ: DINO_PARK_CENTER.z + 6,
      wanderAngle: 4.0,
      state: 'walk',
      variant: 2,
    },
    // Walking City NPCs along sidewalks
    ...[
      [-12, 30],
      [12, 46],
      [-28, 22],
      [28, -16],
      [-12, -52],
      [12, -74],
      [54, 24],
      [-54, -24],
    ].map(([nx, nz], i) => ({
      id: `npc_${i + 1}`,
      kind: 'npc' as const,
      x: nx,
      y: 0,
      z: nz,
      rotY: (i * 1.1) % (Math.PI * 2),
      speed: 2.6,
      hp: 60,
      homeX: nx,
      homeZ: nz,
      wanderAngle: i * 0.9,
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
    creatures,
    policeUnits: [],
    projectiles: [],
    explosions: [],
    train: sampleTrainTransform(0.08),
    lastToast: null,
  };
}

function resolveBuildingCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  buildings: CityBuilding[]
): { x: number; z: number; hit: boolean } {
  let nx = Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, x));
  let nz = Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, z));
  let hit = false;

  for (const b of buildings) {
    if (y > b.h + 0.6) continue;
    const halfW = b.w / 2 + radius;
    const halfD = b.d / 2 + radius;
    const dx = nx - b.x;
    const dz = nz - b.z;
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
  return { x: nx, z: nz, hit };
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
  const creatures = world.creatures.map((c) => ({ ...c }));
  const policeUnits = world.policeUnits.map((u) => ({ ...u }));
  const projectiles = world.projectiles.map((p) => ({ ...p }));
  const explosions = world.explosions
    .map((e) => ({ ...e, age: e.age + dt }))
    .filter((e) => e.age < 0.72);

  let lastToast = world.lastToast;
  let toastSeq = lastToast?.id ?? 0;

  const setToast = (text: string, byName: string) => {
    toastSeq += 1;
    lastToast = { id: toastSeq, text, byName };
  };

  const spawnCreature = (
    kind: WorldCreature['kind'],
    p: OpenWorldPlayer,
    dist: number,
    label: string
  ) => {
    const sx = Math.max(
      -WORLD_HALF_SIZE + 10,
      Math.min(WORLD_HALF_SIZE - 10, p.x - Math.sin(p.rotY) * dist)
    );
    const sz = Math.max(
      -WORLD_HALF_SIZE + 10,
      Math.min(WORLD_HALF_SIZE - 10, p.z - Math.cos(p.rotY) * dist)
    );
    if (creatures.length >= MAX_CREATURES) {
      const idx = creatures.findIndex((c) => c.ownerId);
      if (idx >= 0) creatures.splice(idx, 1);
    }
    creatures.push({
      id: `${kind}_${Math.floor(world.elapsedMs)}_${p.slot}`,
      kind,
      x: sx,
      y: 0,
      z: sz,
      rotY: p.rotY,
      speed: kind === 'raptor' || kind === 'horse' ? 6.5 : 4.2,
      hp: kind === 'trex' ? 320 : 140,
      ownerId: kind === 'horse' || kind === 'dog' ? p.id : null,
      homeX: sx,
      homeZ: sz,
      wanderAngle: p.rotY,
      state: 'walk',
      variant: Math.floor(world.elapsedMs) % 4,
    });
    setToast(`Spawned ${label}!`, p.name);
    cheatTriggeredBy.push(p.id);
  };

  const allRamps = [...layout.ramps, ...dynamicRamps];
  const rgsBuildings: CityBuilding[] = [
    ...layout.buildings,
    ...rgsProps
      .filter((pr) => pr.kind === 'house' || pr.kind === 'crate' || pr.kind === 'barrier')
      .map((pr) => ({
        id: 5000 + pr.id,
        x: pr.x,
        z: pr.z,
        w: pr.kind === 'house' ? 11 : pr.kind === 'barrier' ? 4.5 : 2.6,
        d: pr.kind === 'house' ? 10 : pr.kind === 'barrier' ? 1.2 : 2.6,
        h: pr.kind === 'house' ? 9 : pr.kind === 'barrier' ? 1.4 : 2.6,
        color: 0xffffff,
        roofAccent: 0xffffff,
      })),
  ];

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
    const p = { ...orig };
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);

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

    // Lightweight bot cruising behavior
    if (p.kind === 'bot') {
      const t = world.elapsedMs * 0.0006 + p.slot * 1.7;
      inp = { forward: 0.72, turn: Math.sin(t) * 0.55 };
    }

    // 1. Handle Phone Cheats, Style/Outfits, Weapons, RGS Sandbox Props & Teleports
    if (inp.command) {
      const cmd: OpenWorldCommand = inp.command;
      const lastSeq = lastCmdSeqByPlayer.get(p.id) ?? 0;
      if (cmd.seq > lastSeq) {
        lastCmdSeqByPlayer.set(p.id, cmd.seq);

        if (cmd.kind === 'cheat') {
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
            const col = resolveBuildingCollision(sx, 0, sz, 2.6, rgsBuildings);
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
            if (p.vehicleId) {
              detachPlayerFromVehicle(p);
            }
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
            p.weapon = validW.id;
          }
        } else if (cmd.kind === 'rgs_prop') {
          const propKind = cmd.value as RgsPropKind;
          const dist = propKind === 'house' ? 14 : propKind === 'ramp' ? 12 : 7;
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
            const nextRampId = 100 + Math.floor(world.elapsedMs) + dynamicRamps.length;
            const ramp: StuntRamp = {
              id: nextRampId,
              x: rx,
              z: rz,
              w: 8.5,
              l: 15,
              h: 5.2,
              rotY: p.rotY,
              color: 0xf97316,
            };
            dynamicRamps.push(ramp);
            allRamps.push(ramp);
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
          setToast(`RGS Placed: ${propKind.toUpperCase()}`, p.name);
          cheatTriggeredBy.push(p.id);
        } else if (cmd.kind === 'rgs_clear') {
          dynamicRamps.length = 0;
          rgsProps.length = 0;
          setToast('RGS Sandbox Cleared!', p.name);
          cheatTriggeredBy.push(p.id);
        } else if (cmd.kind === 'teleport') {
          const spot = MAP_TELEPORTS.find((t) => t.id === cmd.value);
          if (spot) {
            const offset = (p.slot - 1) * 3.0;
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
        }
      }
    }

    // 2. Enter / Exit Vehicle toggle (Supports Driver Seat 0 + Passenger Seats 1..3!)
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

    // 3. Weapon Fire & Tactical TPS Aim (On-Foot Pistol/AK-47/RPG/Fists OR Army Tank Cannon!)
    const activeVeh = p.vehicleId ? vehicles.find((v) => v.id === p.vehicleId) || null : null;
    const isDriverOfVeh = Boolean(activeVeh && activeVeh.driverId === p.id);

    if (!activeVeh && inp.aiming && typeof inp.cameraYaw === 'number') {
      p.rotY = lerpAngleShortest(p.rotY, inp.cameraYaw, 18 * dt);
    }

    if (inp.fire && p.fireCooldown <= 0) {
      if (activeVeh && activeVeh.category === 'tank' && isDriverOfVeh) {
        p.fireCooldown = 0.85;
        const aimYaw = activeVeh.rotY;
        projectiles.push({
          id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
          ownerId: p.id,
          kind: 'rpg',
          x: activeVeh.x - Math.sin(aimYaw) * 3.4,
          y: activeVeh.y + 1.85,
          z: activeVeh.z - Math.cos(aimYaw) * 3.4,
          vx: -Math.sin(aimYaw) * 65,
          vy: 1.5,
          vz: -Math.cos(aimYaw) * 65,
          ttl: 2.0,
        });
        p.wantedStars = Math.min(5, Math.max(p.wantedStars, 2));
      } else if (!activeVeh) {
        const wSpec = WEAPON_CATALOG.find((w) => w.id === p.weapon) || WEAPON_CATALOG[0];
        p.fireCooldown = wSpec.cooldown;
        if (typeof inp.cameraYaw === 'number') {
          p.rotY = inp.cameraYaw;
        }
        let aimYaw = p.rotY;
        // Subtle TPS aim-assist within 12-degree cone up to 42m for responsive shooting
        let bestAssistDist = 42;
        for (const c of creatures) {
          const dx = c.x - p.x;
          const dz = c.z - p.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 1 || dist > bestAssistDist) continue;
          const targetYaw = Math.atan2(-dx, -dz);
          let diff = ((targetYaw - aimYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) < (inp.aiming ? 0.28 : 0.18)) {
            bestAssistDist = dist;
            aimYaw = targetYaw;
            p.rotY = aimYaw;
          }
        }
        if (p.weapon === 'fists') {
          for (const c of creatures) {
            if (Math.hypot(c.x - p.x, c.z - p.z) < 3.6) {
              c.hp -= 38;
              c.state = 'run';
              p.stuntScore += 40;
              if (c.kind === 'npc') p.wantedStars = Math.min(5, p.wantedStars + 1);
            }
          }
        } else {
          const isRpg = p.weapon === 'rpg';
          const projSpeed = isRpg ? 54 : 95;
          const pitchLift = Math.max(-0.4, Math.min(0.4, (0.22 - (inp.cameraPitch ?? 0.22)) * 0.85));
          projectiles.push({
            id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
            ownerId: p.id,
            kind: isRpg ? 'rpg' : 'bullet',
            x: p.x - Math.sin(aimYaw) * 1.1,
            y: p.y + 1.38,
            z: p.z - Math.cos(aimYaw) * 1.1,
            vx: -Math.sin(aimYaw) * projSpeed,
            vy: pitchLift * projSpeed,
            vz: -Math.cos(aimYaw) * projSpeed,
            ttl: isRpg ? 2.2 : 1.1,
          });
          if (isRpg) p.wantedStars = Math.min(5, Math.max(p.wantedStars, 1));
        }
      }
    }

    // 4. Vehicle Physics (Only the Driver steers/accelerates; passengers follow vehicle transform!)
    if (activeVeh && isDriverOfVeh) {
      const veh = activeVeh;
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
        const col = resolveBuildingCollision(nextX, veh.y, nextZ, 3.0, rgsBuildings);
        veh.x = col.x;
        veh.z = col.z;
        if (col.hit) veh.speed *= 0.25;

        const targetPitch = Math.max(-0.35, Math.min(0.42, veh.vy * 0.02));
        const targetRoll = -inp.turn * (veh.y > 1.5 ? 0.48 : 0.08);
        veh.pitch += (targetPitch - veh.pitch) * Math.min(1, dt * 6);
        veh.roll += (targetRoll - veh.roll) * Math.min(1, dt * 6);
        veh.steerAngle = (veh.steerAngle ?? 0) + (-inp.turn * 0.38 - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8);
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
        const col = resolveBuildingCollision(nextX, veh.y, nextZ, 2.6, rgsBuildings);
        veh.x = col.x;
        veh.z = col.z;
        if (col.hit) veh.speed *= -0.25;

        const targetPitch = -Math.max(-0.26, Math.min(0.26, veh.speed * 0.008));
        const targetRoll = -inp.turn * 0.32;
        veh.pitch += (targetPitch - veh.pitch) * Math.min(1, dt * 6);
        veh.roll += (targetRoll - veh.roll) * Math.min(1, dt * 6);
        veh.steerAngle = 0;
      } else {
        // MOTORCYCLES, SUVS, SUPERCARS, POLICE, TRUCK, TANK & MONSTER TRUCKS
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

        // Smooth front-wheel steer ramp + speed-sensitive steering
        const targetSteer = -inp.turn * 0.44;
        veh.steerAngle = (veh.steerAngle ?? 0) + (targetSteer - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8.5);

        const absSpd = Math.abs(veh.speed);
        if (absSpd > 0.4) {
          const dirSign = veh.speed >= 0 ? 1 : -1;
          const speedRatio = Math.min(1, absSpd / 14);
          const highSpeedDamp = 1 - Math.min(0.28, Math.max(0, absSpd - 22) / 90);
          const turnFactor = (0.52 + speedRatio * 0.48) * highSpeedDamp;
          veh.rotY -= inp.turn * veh.turnRate * turnFactor * dt * dirSign;
        } else if (veh.category === 'tank' && Math.abs(inp.turn) > 0.1) {
          veh.rotY -= inp.turn * 1.35 * dt;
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

        const col = resolveBuildingCollision(nextX, veh.y, nextZ, colRadius, rgsBuildings);
        veh.x = col.x;
        veh.z = col.z;
        if (col.hit) {
          if (absSpd > 19 && !p.infinityHealth) {
            p.health = Math.max(0, p.health - Math.round((absSpd - 16) * 0.9));
          }
          veh.speed *= -0.22;
        }

        const ramp = getRampHeight(veh.x, veh.z, allRamps);
        if (
          prevRamp.height > 2.2 &&
          ramp.height < 0.6 &&
          Math.abs(veh.speed) > 10 &&
          veh.y > 1.8
        ) {
          veh.vy = Math.max(veh.vy, Math.abs(veh.speed) * 0.48);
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

        if (doingWheelie) {
          p.stuntScore += Math.round(dt * 35);
        }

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
      // 5. UNITY / UNREAL-GRADE CAMERA-RELATIVE 3RD-PERSON ON-FOOT CONTROLLER (Calm & Smooth!)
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
          if (!inp.aiming) {
            const desiredYaw = Math.atan2(-moveX, -moveZ);
            p.rotY = lerpAngleShortest(p.rotY, desiredYaw, 13.0 * dt);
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
      const col = resolveBuildingCollision(nextX, p.y, nextZ, 0.62, rgsBuildings);
      p.x = col.x;
      p.z = col.z;

      const floor = getRampHeight(p.x, p.z, allRamps);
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

    // Hospital Courtyard Heal Zone (-42, -42) + natural out-of-combat health regeneration
    const nearHospital = Math.hypot(p.x - -42, p.z - -42) < 22;
    if (!p.infinityHealth && p.health < 100 && p.health > 0) {
      if (nearHospital) {
        p.health = Math.min(100, p.health + 22 * dt);
      } else if (p.wantedStars === 0) {
        p.health = Math.min(100, p.health + 3.5 * dt);
      }
    }

    // Collect Glowing City & Stunt Stars (+10 HP bonus!)
    for (const s of stars) {
      if (!s.active) continue;
      const dist = Math.hypot(s.x - p.x, s.z - p.z);
      if (dist < (p.vehicleId ? 4.2 : 2.4) && Math.abs(s.y - (p.y + 1.2)) < 4.2) {
        s.active = false;
        p.stars += 1;
        p.stuntScore += 100;
        p.health = Math.min(100, p.health + 12);
        starCollectedBy.push(p.id);
      }
    }

    return p;
  });

  // Sync all vehicle passengers cleanly to their assigned vehicle position & heading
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

  // 6. Update Projectiles & RPG/Tank Explosions
  const triggerExplosion = (x: number, y: number, z: number, ownerId: string) => {
    explosionTriggered = true;
    explosions.push({
      id: Math.floor(world.elapsedMs * 10) + explosions.length + 1,
      x,
      y,
      z,
      age: 0,
    });
    const shooter = players.find((p) => p.id === ownerId);
    // Launch nearby parked vehicles & damage creatures!
    for (const v of vehicles) {
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < 12 && !v.driverId) {
        v.vy = Math.max(v.vy, (12 - d) * 1.4);
      }
    }
    for (const c of creatures) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < 11) {
        c.hp -= 120;
        if (shooter) {
          shooter.stuntScore += 120;
          if (c.kind === 'npc') shooter.wantedStars = Math.min(5, shooter.wantedStars + 1);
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

    let hitSomething = pr.ttl <= 0 || pr.y <= 0.1;
    if (!hitSomething) {
      const bCol = resolveBuildingCollision(pr.x, pr.y, pr.z, 0.4, rgsBuildings);
      if (bCol.hit) hitSomething = true;
    }
    if (!hitSomething) {
      for (const c of creatures) {
        const hitR = c.kind === 'trex' ? 3.0 : 1.4;
        if (Math.hypot(c.x - pr.x, c.z - pr.z) < hitR) {
          c.hp -= pr.kind === 'rpg' ? 140 : 38;
          c.state = 'run';
          hitSomething = true;
          const shooter = players.find((p) => p.id === pr.ownerId);
          if (shooter) {
            shooter.stuntScore += 50;
            if (c.kind === 'npc') shooter.wantedStars = Math.min(5, shooter.wantedStars + 1);
          }
          break;
        }
      }
    }

    if (hitSomething) {
      if (pr.kind === 'rpg') triggerExplosion(pr.x, Math.max(0.5, pr.y), pr.z, pr.ownerId);
      projectiles.splice(i, 1);
    }
  }

  // 7. Update Living World: Jurassic Dinosaurs, Spawned Companions & City NPCs
  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i];
    if (c.hp <= 0) {
      // Respawn Dino Park natives at home after defeat; remove spawned companions
      if (c.ownerId) {
        creatures.splice(i, 1);
        continue;
      } else {
        c.hp = c.kind === 'trex' ? 300 : 100;
        c.x = c.homeX;
        c.z = c.homeZ;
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

    // Dinosaurs chase players who enter close range!
    let chasedPlayer: OpenWorldPlayer | null = null;
    if (c.kind === 'trex' || c.kind === 'raptor') {
      let minDist = 26;
      for (const pl of players) {
        const d = Math.hypot(pl.x - c.x, pl.z - c.z);
        if (d < minDist && pl.y < 5) {
          minDist = d;
          chasedPlayer = pl;
        }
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
        if (!chasedPlayer.infinityHealth && !chasedPlayer.vehicleId) {
          chasedPlayer.health = Math.max(0, chasedPlayer.health - 18 * dt);
        }
      }
    } else {
      // Smooth patrol orbit around home zone
      c.wanderAngle += (c.kind === 'npc' ? 0.35 : 0.45) * dt;
      const orbitR = c.kind === 'npc' ? 14 : 20;
      const tx = c.homeX + Math.cos(c.wanderAngle) * orbitR;
      const tz = c.homeZ + Math.sin(c.wanderAngle) * orbitR;
      const dx = tx - c.x;
      const dz = tz - c.z;
      const desired = Math.atan2(-dx, -dz);
      c.rotY = lerpAngleShortest(c.rotY, desired, 3.5 * dt);
      const nx = c.x - Math.sin(c.rotY) * c.speed * dt;
      const nz = c.z - Math.cos(c.rotY) * c.speed * dt;
      const col = resolveBuildingCollision(nx, 0, nz, 1.1, rgsBuildings);
      c.x = col.x;
      c.z = col.z;
      if (col.hit) c.wanderAngle += 1.2;
      c.state = 'walk';
    }
  }

  // 8. Active Police Car Chase AI (spawns when any player has wantedStars > 0!)
  const wantedPlayers = players.filter((p) => p.wantedStars > 0);
  const desiredPoliceCount = Math.min(
    3,
    wantedPlayers.reduce((acc, p) => Math.max(acc, p.wantedStars), 0)
  );
  while (policeUnits.length < desiredPoliceCount && wantedPlayers.length > 0) {
    const target = wantedPlayers[0];
    const angle = policeUnits.length * 2.1 + 0.5;
    policeUnits.push({
      id: `cop_${Math.floor(world.elapsedMs)}_${policeUnits.length}`,
      x: Math.max(-WORLD_HALF_SIZE + 12, Math.min(WORLD_HALF_SIZE - 12, target.x + Math.cos(angle) * 48)),
      z: Math.max(-WORLD_HALF_SIZE + 12, Math.min(WORLD_HALF_SIZE - 12, target.z + Math.sin(angle) * 48)),
      rotY: 0,
      speed: 22,
      targetPlayerId: target.id,
    });
  }
  if (desiredPoliceCount === 0 && policeUnits.length > 0) {
    policeUnits.length = 0;
  }
  for (const cop of policeUnits) {
    const target = wantedPlayers.find((p) => p.id === cop.targetPlayerId) || wantedPlayers[0];
    if (!target) continue;
    const dx = target.x - cop.x;
    const dz = target.z - cop.z;
    const dist = Math.hypot(dx, dz);
    const desired = Math.atan2(-dx, -dz);
    cop.rotY = lerpAngleShortest(cop.rotY, desired, 3.2 * dt);
    const chaseSpeed = dist > 7 ? 24 + target.wantedStars * 2.2 : 8;
    const nx = cop.x - Math.sin(cop.rotY) * chaseSpeed * dt;
    const nz = cop.z - Math.cos(cop.rotY) * chaseSpeed * dt;
    const col = resolveBuildingCollision(nx, 0, nz, 1.8, rgsBuildings);
    cop.x = col.x;
    cop.z = col.z;
    cop.speed = chaseSpeed;
    if (dist < 4.5 && !target.infinityHealth) {
      target.health = Math.max(0, target.health - 12 * dt);
    }
  }

  // Coast unoccupied vehicles cleanly to stop
  for (const veh of vehicles) {
    if (!veh.driverId) {
      if (Math.abs(veh.speed) > 0.05) {
        veh.speed *= Math.max(0, 1 - dt * 3.5);
        veh.x -= Math.sin(veh.rotY) * veh.speed * dt;
        veh.z -= Math.cos(veh.rotY) * veh.speed * dt;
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

  if (stars.every((s) => !s.active)) {
    for (const s of stars) s.active = true;
  }

  const loopPerimeter = RAIL_TRACK_HALF * 8;
  const nextTrainProgress = (world.train.progress + (24 * dt) / loopPerimeter) % 1;
  const train = sampleTrainTransform(nextTrainProgress);

  return {
    next: {
      elapsedMs: world.elapsedMs + rawDt * 1000,
      seed: world.seed,
      modifiers,
      players,
      vehicles,
      stars,
      dynamicRamps,
      rgsProps,
      creatures,
      policeUnits,
      projectiles,
      explosions,
      train,
      lastToast,
    },
    starCollectedBy,
    cheatTriggeredBy,
    explosionTriggered,
  };
}
