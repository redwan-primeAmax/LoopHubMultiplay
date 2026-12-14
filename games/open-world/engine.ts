import { PlayerInfo } from '@/lib/p2p/types';
import {
  COLOR_NAME_MAP,
  GARAGE_PAINTS,
  MAP_TELEPORTS,
  OUTFIT_CATALOG,
  resolveColorToken,
  resolveVehicleCheat,
  SCALE_CATALOG,
  STORE_ITEMS,
  VEHICLE_CHEATS,
  WEAPON_CATALOG,
} from './cheats';
import {
  AiRaceOpponent,
  BlockKind,
  CityBuilding,
  CityStar,
  DragRaceState,
  ExplosiveProp,
  GameModeId,
  GlooWall,
  HitEvent,
  LootChest,
  LootChestReward,
  MegaRampCourseId,
  MissionState,
  MissionType,
  OpenWorldCommand,
  OpenWorldFastDelta,
  OpenWorldInput,
  OpenWorldPlayer,
  OpenWorldSnapshot,
  OpenWorldVehicle,
  OutfitId,
  PlayerScaleMode,
  PoliceUnit,
  RgsProp,
  RgsPropKind,
  SandboxBlock,
  StickyBomb,
  StreetRaceState,
  StuntRamp,
  StuntRing,
  TrainState,
  VehicleCategory,
  VehicleModState,
  VehicleSpec,
  WeaponId,
  WORLD_BORDER,
  WORLD_HALF_SIZE,
  WorldCreature,
  WorldExplosion,
  WorldProjectile,
} from './types';
import { buildEnterableInteriorData, isInHouse1Pool } from './worldInteriors';
import {
  buildMegaRampCourse,
  createIdleDragState,
  createIdleMissionState,
  createSandboxBlockData,
  sandboxBlocksToBuildings,
  startMissionByType,
  stepHighwayDragMode,
  stepMissionState,
} from './missionsAndModes';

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

export const RAIL_TRACK_HALF = 236;
export const RAIL_CORNER_RADIUS = 32;
export const DINO_PARK_CENTER = { x: -182, z: -135 };
export const WEAPON_STORE_POS = { x: -84, z: 42 };
export const OWN_HOUSE_BED_POS = { x: -5.8, z: -8.2 };
export const HOUSE2_POS = { x: 84, z: 84 };
export const HOUSE3_POS = { x: -84, z: 84 };
export const PETROL_PUMP_POS = { x: -84, z: -84 };
export const MILITARY_BASE_CENTER = { x: 185, z: -155 };
export const AIRPORT_CENTER = { x: 188, z: -20 };
export const RAIL_STATION_POS = { x: 0, z: -236 };
export const HILL_TUNNEL_POS = { x: 236, z: 0 };
export const VILLAGE_CENTER = { x: -182, z: 130 };
export const WATER_ZONE = { minX: -195, maxX: 195, minZ: 168, maxZ: 224 };
export const PLAYGROUND_CENTER = { x: 0, z: 58 };

const MAX_WORLD_VEHICLES = 48;
const MAX_DYNAMIC_RAMPS = 40;
const MAX_RGS_PROPS = 120;
const MAX_CREATURES = 36;
const MAX_LOOT_CHESTS = 6;
const MAX_STICKY_BOMBS = 24;
const CHEST_SPAWN_INTERVAL_MS = 20000;

export const AVENUE_X = [-147, -105, -63, 0, 63, 105, 147];
export const AVENUE_Z = [-147, -105, -63, -21, 21, 63, 105, 147];
export const RING_AVENUE_Z = [-147, 21, 147];
export const TRAFFIC_AVENUE_X = [-147, -105, -63, 63, 105, 147];

function isInsideSafehouseZone(x: number, z: number): boolean {
  return Math.abs(x) < 22 && z > -22 && z < 20;
}
export const RACE_START_POS = { x: 0, z: 21 };
export const STREET_RACE_CHECKPOINTS: Array<{ x: number; z: number }> = [
  { x: 63, z: 21 },
  { x: 147, z: 21 },
  { x: 147, z: -147 },
  { x: -147, z: -147 },
  { x: -147, z: 147 },
  { x: 147, z: 147 },
  { x: 63, z: 147 },
  { x: 63, z: 21 },
];

export function isInWaterZone(x: number, z: number): boolean {
  return (
    x >= WATER_ZONE.minX &&
    x <= WATER_ZONE.maxX &&
    z >= WATER_ZONE.minZ &&
    z <= WATER_ZONE.maxZ
  );
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Rolling / undulating hills in the outer countryside (IBD3D-style hills)
 * while keeping the city road grid, Safehouse, airport, stunt pad, waterfront,
 * and railway track corridor completely flat at y = 0.
 */
export function getTerrainHeight(x: number, z: number): number {
  // Open Rolling Green Field behind Safehouse Front Playground (flat pitch z: 28..88, rolling hills z: 92..138)
  if (Math.abs(x) < 52 && z > 90 && z < 140) {
    const dSideX = 52 - Math.abs(x);
    const dFront = z - 90;
    const dBack = 140 - z;
    const parkClear = Math.min(dSideX, dFront, dBack);
    if (parkClear > 0.01) {
      const b = smoothstep01(parkClear / 8.0);
      const w = 0.65 + 0.55 * Math.sin(x * 0.12) * Math.cos(z * 0.11) + 0.35 * Math.sin(z * 0.08);
      return Math.max(0, w) * 2.2 * b;
    }
  }

  // Distance outside flat city road & building grid (x: -158..158, z: -158..158)
  const dxCity = Math.max(0, Math.max(-158 - x, x - 158));
  const dzCity = Math.max(0, Math.max(-158 - z, z - 158));
  const dCity = Math.hypot(dxCity, dzCity);
  if (dCity <= 0.01) return 0;

  // Distance outside Airport runway & terminal (x: 158..224, z: -132..115)
  const dxAir = Math.max(0, Math.max(158 - x, x - 224));
  const dzAir = Math.max(0, Math.max(-132 - z, z - 115));
  const dAir = Math.hypot(dxAir, dzAir);

  // Distance outside StuntPad (x: -224..-158, z: -76..76)
  const dxStunt = Math.max(0, Math.max(-224 - x, x - -158));
  const dzStunt = Math.max(0, Math.max(-76 - z, z - 76));
  const dStunt = Math.hypot(dxStunt, dzStunt);

  // Distance outside Waterfront & Beach (x: -205..205, z: 162..232)
  const dxWater = Math.max(0, Math.max(-205 - x, x - 205));
  const dzWater = Math.max(0, Math.max(162 - z, z - 232));
  const dWater = Math.hypot(dxWater, dzWater);

  // Distance outside Railway Track loop corridor (RAIL_TRACK_HALF = 236 ± 12)
  const railDist = Math.abs(Math.max(Math.abs(x), Math.abs(z)) - RAIL_TRACK_HALF);
  const dRail = Math.max(0, railDist - 12);

  const clearance = Math.min(dCity, dAir, dStunt, dWater, dRail);
  if (clearance <= 0.01) return 0;

  const blend = smoothstep01(clearance / 18);
  const wave =
    Math.sin(x * 0.032) * Math.cos(z * 0.028) +
    0.55 * Math.sin((x + z) * 0.019) +
    0.45 * Math.cos(z * 0.045) +
    0.85;
  return Math.max(0, wave) * 2.35 * blend;
}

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

export function sampleTrainTransform(
  progress: number,
  direction: -1 | 0 | 1 = 1,
  speedTier: 'slow' | 'express' | 'bullet' = 'express',
  hornAtMs = 0,
  trainKind: 'express' | 'freight' = 'express'
): TrainState {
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

  return { progress: p, x, z, rotY: Math.atan2(-tx, -tz), direction, speedTier, trainKind, hornAtMs };
}

export function generateCityLayout(seed: number): CityLayout {
  const rng = mulberry32(seed);
  const buildings: CityBuilding[] = [];
  const treeSpots: Array<{ x: number; z: number; scale: number; variant: number }> = [];
  const lampSpots: Array<{ x: number; z: number; rotY: number }> = [];

  let bId = 1;

  // 1. Hollow Enterable Own Safehouse Mansion Walls (group placed at (0, 0, -2))
  const mansionWallColor = 0xf8fafc;
  const mansionAccent = 0x1e293b;
  const mansionPieces: Array<Omit<CityBuilding, 'id' | 'color' | 'roofAccent'>> = [
    { x: -2.0, z: -11.2, w: 16.0, d: 0.65, h: 4.7, isMansion: true, skipRender: true },
    { x: -9.75, z: -5.5, w: 0.65, d: 11.8, h: 4.7, isMansion: true, skipRender: true },
    { x: 5.75, z: -5.5, w: 0.65, d: 11.8, h: 4.7, isMansion: true, skipRender: true },
    { x: -4.85, z: 0.2, w: 10.2, d: 0.65, h: 4.7, isMansion: true, skipRender: true },
    { x: 4.9, z: 0.2, w: 2.0, d: 0.65, h: 4.7, isMansion: true, skipRender: true },
    { x: -5.8, z: -8.15, w: 2.6, d: 3.4, h: 0.95, isMansion: true, skipRender: true },
    { x: -1.5, z: -5.2, w: 14.2, d: 11.2, h: 9.2, minY: 4.6, isMansion: true, skipRender: true },
    { x: 0, z: -14.0, w: 28.2, d: 0.55, h: 1.9, isMansion: true, skipRender: true },
    { x: -14.0, z: -2.0, w: 0.55, d: 24.0, h: 1.9, isMansion: true, skipRender: true },
    { x: 14.0, z: -2.0, w: 0.55, d: 24.0, h: 1.9, isMansion: true, skipRender: true },
    { x: -11.4, z: 3.0, w: 4.6, d: 0.45, h: 3.2, isMansion: true, skipRender: true },
    { x: -13.55, z: 5.8, w: 0.45, d: 5.6, h: 3.2, isMansion: true, skipRender: true },
    { x: -8.5, z: 9.8, w: 1.15, d: 1.15, h: 2.9, isMansion: true, skipRender: true },
    { x: 8.5, z: 9.8, w: 1.15, d: 1.15, h: 2.9, isMansion: true, skipRender: true },
  ];
  for (const mp of mansionPieces) {
    buildings.push({ id: bId++, color: mansionWallColor, roofAccent: mansionAccent, ...mp });
  }

  // Enterable House 2 & House 3 Villa Wall Colliders
  for (const [hx, hz, isH2] of [[HOUSE2_POS.x, HOUSE2_POS.z, true], [HOUSE3_POS.x, HOUSE3_POS.z, false]] as const) {
    const pieces = [
      { x: hx, z: hz - 5.2, w: 13, d: 0.55, h: 4.5 },
      { x: hx - 6.3, z: hz, w: 0.55, d: 10.6, h: 4.5 },
      { x: hx + 6.3, z: hz, w: 0.55, d: 10.6, h: 4.5 },
      { x: hx - 4.3, z: hz + 5.2, w: 4.4, d: 0.55, h: 4.5 },
      { x: hx + 4.3, z: hz + 5.2, w: 4.4, d: 0.55, h: 4.5 },
      { x: hx, z: hz, w: 14.2, d: 11.4, h: 9.6, minY: 4.6 },
    ];
    for (const p of pieces) {
      buildings.push({
        id: bId++,
        ...p,
        color: isH2 ? 0xfef3c7 : 0xe0f2fe,
        roofAccent: 0x0f172a,
        isHouse2: isH2,
        isHouse3: !isH2,
        skipRender: true,
      });
    }
  }

  // 2. Arsenal Store (-30, 42)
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

  // 3. Petrol Pump (-21, -84) kiosk + pillars
  buildings.push({
    id: bId++,
    x: PETROL_PUMP_POS.x,
    z: PETROL_PUMP_POS.z - 5.8,
    w: 4.5,
    d: 3.6,
    h: 3.4,
    color: 0xdc2626,
    roofAccent: 0xfacc15,
    isPetrolPump: true,
    skipRender: true,
  });

  // 4. International Airport Control Tower (hollow Terminal & open Hangar added via worldInteriors)
  buildings.push({
    id: bId++,
    x: 204,
    z: -62,
    w: 10,
    d: 10,
    h: 24,
    color: 0xe2e8f0,
    roofAccent: 0x0284c7,
    isAirportTower: true,
  });
  const enterableData = buildEnterableInteriorData(bId);
  bId = enterableData.nextId;
  buildings.push(...enterableData.buildings);

  // 5. Military Base Bunker & Walls (City 3 Northeast)
  buildings.push({
    id: bId++,
    x: MILITARY_BASE_CENTER.x,
    z: MILITARY_BASE_CENTER.z - 16,
    w: 16,
    d: 12,
    h: 7.0,
    color: 0x3f6212,
    roofAccent: 0xa8a29e,
    isMilitaryBase: true,
    skipRender: true,
  });
  buildings.push(
    { id: bId++, x: MILITARY_BASE_CENTER.x, z: MILITARY_BASE_CENTER.z - 28, w: 56, d: 0.7, h: 3.2, color: 0x3f6212, roofAccent: 0x3f6212, isMilitaryBase: true, skipRender: true },
    { id: bId++, x: MILITARY_BASE_CENTER.x - 28, z: MILITARY_BASE_CENTER.z, w: 0.7, d: 56, h: 3.2, color: 0x3f6212, roofAccent: 0x3f6212, isMilitaryBase: true, skipRender: true },
    { id: bId++, x: MILITARY_BASE_CENTER.x + 28, z: MILITARY_BASE_CENTER.z, w: 0.7, d: 56, h: 3.2, color: 0x3f6212, roofAccent: 0x3f6212, isMilitaryBase: true, skipRender: true }
  );

  // 6. Railway Station Hall (0, -222.5)
  buildings.push({
    id: bId++,
    x: RAIL_STATION_POS.x,
    z: RAIL_STATION_POS.z + 13.5,
    w: 22,
    d: 6.2,
    h: 5.4,
    color: 0xf1f5f9,
    roofAccent: 0x059669,
    isRailwayStation: true,
    skipRender: true,
  });

  // 7. West City (City 1: x=-126,-84) & East City (City 2: x=84,126) Blocks (center x:-63..63 stays open!)
  const blockCentersX = [-126, -84, 84, 126];
  const blockCentersZ = [-126, -84, -42, 42, 84, 126];
  const wallPalette = [0xe2e8f0, 0xfde68a, 0xcbd5e1, 0xfed7aa, 0x94a3b8, 0xd6d3d1];
  const accentPalette = [0xf59e0b, 0x0ea5e9, 0x10b981, 0xef4444, 0x334155];

  for (const bx of blockCentersX) {
    for (const bz of blockCentersZ) {
      if (
        (bx === HOUSE2_POS.x && bz === HOUSE2_POS.z) ||
        (bx === HOUSE3_POS.x && bz === HOUSE3_POS.z) ||
        (bx === PETROL_PUMP_POS.x && bz === PETROL_PUMP_POS.z)
      ) {
        continue;
      }
      if (bx === WEAPON_STORE_POS.x && bz === WEAPON_STORE_POS.z) {
        const storeCornerTrees: Array<[number, number]> = [
          [-95, 31],
          [-73, 31],
          [-95, 53],
          [-73, 53],
          [-95, 42],
        ];
        storeCornerTrees.forEach(([tx, tz], t) => {
          treeSpots.push({
            x: tx,
            z: tz,
            scale: 0.95 + rng() * 0.35,
            variant: t % 2,
          });
        });
        continue;
      }
      if (bx === 84 && bz === -42) {
        for (let t = 0; t < 5; t++) {
          treeSpots.push({
            x: bx + (rng() - 0.5) * 14,
            z: bz + (rng() - 0.5) * 16,
            scale: 0.95 + rng() * 0.45,
            variant: t % 2,
          });
        }
        continue;
      }

      const isShowroom = bx === 84 && bz === 42;
      const isHospital = bx === -84 && bz === -42;
      const isPoliceStation = bx === 84 && bz === -84;
      const isConstruction = bx === -126 && bz === -84;

      if (isShowroom) {
        // Back wall + upper floor collider so showroom front & 2F ramp are drive-in!
        buildings.push({
          id: bId++,
          x: bx,
          z: bz - 9.2,
          w: 20.5,
          d: 0.8,
          h: 9.2,
          color: 0xf1f5f9,
          roofAccent: 0xf59e0b,
          isShowroom: true,
          skipRender: true,
        });
        buildings.push({
          id: bId++,
          x: bx + 10.0,
          z: bz,
          w: 0.8,
          d: 18.8,
          h: 9.2,
          color: 0xf1f5f9,
          roofAccent: 0xf59e0b,
          isShowroom: true,
          skipRender: true,
        });
        buildings.push(
          {
            id: bId++,
            x: bx - 10.0,
            z: bz - 6.2,
            w: 0.6,
            d: 4.8,
            h: 9.2,
            color: 0x38bdf8,
            roofAccent: 0xf59e0b,
            isShowroom: true,
            skipRender: true,
          },
          {
            id: bId++,
            x: bx - 10.0,
            z: bz + 6.2,
            w: 0.6,
            d: 4.8,
            h: 9.2,
            color: 0x38bdf8,
            roofAccent: 0xf59e0b,
            isShowroom: true,
            skipRender: true,
          }
        );
        continue;
      }

      const glbVariant = Math.floor(rng() * 9);
      const isHouse = glbVariant >= 7;
      const w = isHospital ? 22 : isPoliceStation ? 18 : isConstruction ? 18 : isHouse ? 12 : 12 + rng() * 4;
      const d = isHospital ? 18 : isPoliceStation ? 16 : isConstruction ? 18 : isHouse ? 12 : 12 + rng() * 4;
      const h = isHospital ? 14 : isPoliceStation ? 9 : isConstruction ? 22 : isHouse ? 10.5 : 14 + rng() * 16;
      const hasFixedLandmarkMesh = isHospital || isPoliceStation || isConstruction;

      if (hasFixedLandmarkMesh) {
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
          rotY: 0,
          isHospital,
          isPoliceStation,
          skipRender: isPoliceStation ? true : undefined,
          minY: isPoliceStation ? 50 : undefined,
          isConstruction,
        });
      } else {
        // Multi-building dense city block (main tower + companion shop/mid-rise + lush corner trees)
        const offX = (rng() > 0.5 ? 1 : -1) * 4.5;
        const offZ = (rng() > 0.5 ? 1 : -1) * 4.2;
        buildings.push({
          id: bId++,
          x: bx + offX,
          z: bz + offZ,
          w,
          d,
          h,
          color: wallPalette[Math.floor(rng() * wallPalette.length)],
          roofAccent: accentPalette[Math.floor(rng() * accentPalette.length)],
          glbVariant,
          rotY: Math.floor(rng() * 4) * (Math.PI / 2),
        });
        buildings.push({
          id: bId++,
          x: bx - offX * 1.45,
          z: bz - offZ * 1.45,
          w: 7.5 + rng() * 2.5,
          d: 7.5 + rng() * 2.5,
          h: 6.5 + rng() * 7.5,
          color: wallPalette[Math.floor(rng() * wallPalette.length)],
          roofAccent: accentPalette[Math.floor(rng() * accentPalette.length)],
          glbVariant: (glbVariant + 3) % 9,
          rotY: 0,
        });
        // Add 2-3 sidewalk trees in the block's open corners
        for (let tc = 0; tc < 3; tc++) {
          const sx = tc === 0 ? 11.5 : tc === 1 ? -11.5 : 11.5;
          const sz = tc === 0 ? -11.5 : tc === 1 ? 11.5 : 11.5;
          if (Math.hypot((bx + sx) - (bx + offX), (bz + sz) - (bz + offZ)) > 9.5) {
            treeSpots.push({
              x: bx + sx,
              z: bz + sz,
              scale: 0.9 + rng() * 0.45,
              variant: (bId + tc) % 2,
            });
          }
        }
      }
    }
  }

  // Streetlights along city avenues (skipping Safehouse compound)
  const pushLamp = (lx: number, lz: number, rotY: number) => {
    if (Math.abs(lx) < 18 && lz > -18 && lz < 16) return;
    lampSpots.push({ x: lx, z: lz, rotY });
  };
  for (const ax of AVENUE_X) {
    for (let z = -132; z <= 132; z += 24) {
      if (AVENUE_Z.some((az) => Math.abs(z - az) < 8.5)) continue;
      if (ax === 0 && z > -22) continue;
      pushLamp(ax - 7.6, z, Math.PI / 2);
      pushLamp(ax + 7.6, z, -Math.PI / 2);
    }
  }
  for (const az of AVENUE_Z) {
    const isRing = RING_AVENUE_Z.includes(az);
    for (let x = -140; x <= 140; x += 28) {
      if (!isRing && Math.abs(x) < 60) continue;
      if (AVENUE_X.some((ax) => Math.abs(x - ax) < 8.5)) continue;
      pushLamp(x, az - 7.6, 0);
      pushLamp(x, az + 7.6, Math.PI);
    }
  }

  // Safehouse Front Open Playground Border & Rolling Hill Trees (keeping football pitch clear!)
  for (const [tx, tz, sc] of [
    [-50, 34, 1.2],
    [50, 34, 1.2],
    [-50, 58, 1.15],
    [50, 58, 1.25],
    [-50, 82, 1.2],
    [50, 82, 1.15],
    [-34, 114, 1.3],
    [34, 116, 1.25],
    [-14, 128, 1.2],
    [16, 130, 1.25],
  ] as const) {
    treeSpots.push({ x: tx, z: tz, scale: sc, variant: Math.abs(Math.round(tx)) % 2 });
  }

  // Dino Park + Rural Village + Outer Perimeter Trees
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = 35 + rng() * 10;
    treeSpots.push({
      x: DINO_PARK_CENTER.x + Math.cos(a) * r,
      z: DINO_PARK_CENTER.z + Math.sin(a) * r,
      scale: 1.3 + rng() * 0.5,
      variant: i % 2,
    });
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    treeSpots.push({
      x: VILLAGE_CENTER.x + Math.cos(a) * (18 + rng() * 14),
      z: VILLAGE_CENTER.z + Math.sin(a) * (18 + rng() * 14),
      scale: 1.15 + rng() * 0.4,
      variant: i % 2,
    });
  }
  for (let i = 0; i < 56; i++) {
    const angle = (i / 56) * Math.PI * 2;
    const maxR = WORLD_BORDER - 6;
    const radius = maxR - 14 + rng() * 14;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    if (Math.abs(tx) > maxR || Math.abs(tz) > maxR) continue;
    if (tz > 165) continue;
    treeSpots.push({
      x: tx,
      z: tz,
      scale: 1.2 + rng() * 0.65,
      variant: i % 2,
    });
  }

  const ramps: StuntRamp[] = [
    { id: 1, x: -42, z: 0, w: 7.5, l: 13, h: 4.0, rotY: 0, color: 0xf59e0b },
    { id: 2, x: 42, z: 0, w: 7.0, l: 12, h: 3.8, rotY: Math.PI / 2, color: 0x06b6d4 },
    { id: 3, x: 160, z: 0, w: 7.0, l: 12, h: 3.8, rotY: -Math.PI / 2, color: 0x10b981 },
    { id: 4, x: 160, z: -92, w: 12, l: 20, h: 7.5, rotY: 0, color: 0xef4444 },
    // West Mega Ramp Stunt Park (x = -188)
    { id: 5, x: -188, z: -12, w: 12, l: 28, h: 12.0, rotY: 0, color: 0xf97316 },
    { id: 6, x: -206, z: 22, w: 9.0, l: 16, h: 6.2, rotY: 0, color: 0xa855f7 },
    { id: 7, x: -170, z: 22, w: 9.0, l: 16, h: 6.2, rotY: Math.PI, color: 0x38bdf8 },
    { id: 8, x: -188, z: -48, w: 11, l: 22, h: 9.5, rotY: Math.PI, color: 0xec4899 },
    // Car Showroom Interior 2F Ramp (East City x=84, z=42)
    { id: 9, x: 86.2, z: 48.2, w: 4.2, l: 10.5, h: 4.6, rotY: Math.PI / 2, color: 0x64748b },
    ...enterableData.ramps,
  ];

  // Solid Trunk Colliders for every Tree & Pole Colliders for every Streetlight
  for (const t of treeSpots) {
    const ty = getTerrainHeight(t.x, t.z);
    buildings.push({
      id: bId++,
      x: t.x,
      z: t.z,
      w: 1.1 * t.scale,
      d: 1.1 * t.scale,
      h: ty + 5.8 * t.scale,
      minY: ty,
      color: 0x78350f,
      roofAccent: 0x15803d,
      skipRender: true,
    });
  }
  for (const l of lampSpots) {
    const ly = getTerrainHeight(l.x, l.z);
    buildings.push({
      id: bId++,
      x: l.x,
      z: l.z,
      w: 0.65,
      d: 0.65,
      h: ly + 6.0,
      minY: ly,
      color: 0x334155,
      roofAccent: 0xfef08a,
      skipRender: true,
    });
  }

  return { buildings, ramps, treeSpots, lampSpots };
}

function defaultVehicleMods(): VehicleModState {
  return {
    finish: 'gloss',
    frontWheelScale: 1,
    rearWheelScale: 1,
    rimStyle: 'stock',
    suspensionLift: 0,
    underglow: false,
    underglowColor: '#22D3EE',
    headlightsOn: false,
  };
}

function getBaseVehicleHp(cat: VehicleCategory): number {
  if (cat === 'tank') return 420;
  if (cat === 'monster' || cat === 'truck' || cat === 'plane' || cat === 'heavy_machinery') return 260;
  if (cat === 'suv' || cat === 'police' || cat === 'helicopter' || cat === 'supercar' || cat === 'ufo') return 180;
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
    spec.category === 'heavy_machinery' ||
    spec.category === 'helicopter' ||
    spec.category === 'monster'
      ? 4
      : spec.category === 'cng'
      ? 3
      : spec.category === 'cycle'
      ? 1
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
    canFloat: Boolean(spec.canFloat),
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
    isDrifting: false,
    mods: {
      ...defaultVehicleMods(),
      underglow: spec.fx === 'neon',
      invisible: spec.fx === 'invisible',
    },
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
  const roll = rngVal % 7;
  let reward: LootChestReward = 'cash';
  let amount = isAirdrop ? 350 : 240;
  if (roll === 0) {
    reward = 'ak47';
    amount = 1;
  } else if (roll === 1) {
    reward = 'rpg';
    amount = 1;
  } else if (roll === 2) {
    reward = 'sniper';
    amount = 1;
  } else if (roll === 3) {
    reward = 'minigun';
    amount = 1;
  } else if (roll === 4) {
    reward = 'grenades';
    amount = isAirdrop ? 5 : 3;
  } else if (roll === 5) {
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
  '8370',
  '5599',
];

function pickTrafficSpawnSlot(
  seedIdx: number,
  avoidPlayers?: OpenWorldPlayer[],
  existingVehicles?: OpenWorldVehicle[]
): { x: number; z: number; rotY: number; axis: 'x' | 'z'; dir: 1 | -1; laneCoord: number } {
  for (let attempt = 0; attempt < 16; attempt++) {
    const idx = seedIdx + attempt * 7;
    const useXAxis = idx % 2 === 1;
    const dir: 1 | -1 = idx % 4 < 2 ? 1 : -1;
    let x = 0;
    let z = 0;
    let rotY = 0;
    let laneCoord = 0;

    if (!useXAxis) {
      laneCoord = TRAFFIC_AVENUE_X[idx % TRAFFIC_AVENUE_X.length];
      const progress = -112 + ((idx * 37) % 224);
      rotY = dir === 1 ? 0 : Math.PI;
      x = laneCoord + (dir === 1 ? 3.1 : -3.1);
      z = progress;
    } else {
      laneCoord = RING_AVENUE_Z[idx % RING_AVENUE_Z.length];
      let progress = -136 + ((idx * 43) % 272);
      if (Math.abs(laneCoord) <= 21 && Math.abs(progress) < 26) {
        progress = progress >= 0 ? 34 + (idx % 40) : -34 - (idx % 40);
      }
      rotY = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      x = progress;
      z = laneCoord + (dir === 1 ? 3.1 : -3.1);
    }

    if (isInsideSafehouseZone(x, z)) continue;
    if (avoidPlayers && avoidPlayers.some((pl) => Math.hypot(pl.x - x, pl.z - z) < 34)) continue;
    if (existingVehicles && existingVehicles.some((ov) => Math.hypot(ov.x - x, ov.z - z) < 14)) continue;
    return { x, z, rotY, axis: useXAxis ? 'x' : 'z', dir, laneCoord };
  }

  const fallbackX = TRAFFIC_AVENUE_X[seedIdx % TRAFFIC_AVENUE_X.length];
  const fallbackDir: 1 | -1 = seedIdx % 2 === 0 ? 1 : -1;
  return {
    x: fallbackX + (fallbackDir === 1 ? 3.1 : -3.1),
    z: fallbackDir === 1 ? 84 : -84,
    rotY: fallbackDir === 1 ? 0 : Math.PI,
    axis: 'z',
    dir: fallbackDir,
    laneCoord: fallbackX,
  };
}

function makeTrafficNpcVehicle(
  index: number,
  uniqueTag: number | string,
  avoidPlayers?: OpenWorldPlayer[],
  existingVehicles?: OpenWorldVehicle[]
): OpenWorldVehicle {
  const code = TRAFFIC_CHEAT_CODES[index % TRAFFIC_CHEAT_CODES.length];
  const spec = VEHICLE_CHEATS[code] || VEHICLE_CHEATS['333'];
  const slot = pickTrafficSpawnSlot(index, avoidPlayers, existingVehicles);
  const veh = makeVehicleFromSpec(`traffic_${uniqueTag}_${index}`, spec, slot.x, slot.z, slot.rotY, false);
  veh.isTrafficNpc = true;
  veh.trafficAxis = slot.axis;
  veh.trafficDir = slot.dir;
  veh.trafficLaneCoord = slot.laneCoord;
  veh.trafficSpeed = 11.5 + (index % 5) * 1.1;
  veh.speed = veh.trafficSpeed;
  veh.trafficStuckSec = 0;
  veh.trafficTurnCooldown = 1.5;
  return veh;
}

const CHEST_SPAWN_ZONES: Array<[number, number]> = [
  [-63, 21],
  [63, 21],
  [0, 58],
  [-84, -10],
  [84, 0],
  [0, -147],
  [-105, -21],
  [105, 21],
  [-188, 34],
  [178, 42],
  [0, 147],
  [185, -135],
];

const SIDEWALK_SPOTS: Array<{ x: number; z: number; yaw: number }> = [
  { x: -10.0, z: 32, yaw: 0 },
  { x: 10.0, z: 44, yaw: Math.PI },
  { x: -29.0, z: 12, yaw: Math.PI / 2 },
  { x: 29.0, z: -12, yaw: -Math.PI / 2 },
  { x: -10.0, z: -48, yaw: Math.PI },
  { x: 10.0, z: -72, yaw: 0 },
  { x: 52.0, z: 12, yaw: Math.PI / 2 },
  { x: -52.0, z: -12, yaw: -Math.PI / 2 },
  { x: -10.0, z: 76, yaw: 0 },
  { x: 10.0, z: 76, yaw: Math.PI },
  { x: -140, z: 118, yaw: 0 },
  { x: 32, z: 102, yaw: Math.PI / 2 },
];

export function createInitialOpenWorld(
  players: PlayerInfo[],
  seed: number
): OpenWorldSnapshot {
  const sorted = [...players].sort((a, b) => a.slot - b.slot);
  const outfitCycle: OutfitId[] = ['casual', 'suit', 'swat', 'punk', 'soldier'];

  const worldPlayers: OpenWorldPlayer[] = sorted.map((p, idx) => {
    const spreadX = idx === 0 ? 1.8 : Math.max(-2.0, Math.min(3.8, 1.8 + ((idx % 2 === 0 ? 1 : -1) * Math.ceil(idx / 2)) * 1.1));
    const spreadZ = -3.8 - Math.floor(idx / 4) * 1.2;
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color,
      kind: p.kind,
      x: spreadX,
      y: 0.22,
      z: spreadZ,
      vy: 0,
      rotY: Math.PI,
      speed: 0,
      vehicleId: null,
      mountCreatureId: null,
      seatIndex: 0,
      hasJetpack: false,
      jetpackActive: false,
      health: 100,
      armor: 25,
      stamina: 100,
      infinityHealth: false,
      wastedTimer: 0,
      ragdollTimer: 0,
      danceTimer: 0,
      wantedStars: 0,
      wantedEscapeTimer: 0,
      weapon: 'pistol',
      unlockedWeapons: ['fists', 'pistol', 'shotgun', 'ak47', 'sniper', 'minigun', 'rpg', 'stickybomb', 'grenade'],
      grenades: 5,
      cash: 150,
      glooCooldown: 0,
      punchTimer: 0,
      outfitId: p.avatar ? 'casual' : outfitCycle[idx % outfitCycle.length],
      scaleMode: 'normal',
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
    makeVehicleFromSpec('veh_lambo', VEHICLE_CHEATS['3333'], -63, -62, 0),
    makeVehicleFromSpec('veh_police', VEHICLE_CHEATS['100'], 66, -84, -Math.PI / 2),
    makeVehicleFromSpec('veh_police_2', VEHICLE_CHEATS['101'] || VEHICLE_CHEATS['100'], 76, -73, Math.PI),
    makeVehicleFromSpec('veh_police_3', VEHICLE_CHEATS['101'] || VEHICLE_CHEATS['100'], 92, -73, Math.PI),
    makeVehicleFromSpec('veh_bugatti', VEHICLE_CHEATS['4444'], 176, 62, 0),
    makeVehicleFromSpec('veh_heli', VEHICLE_CHEATS['8000'], 190, 8, -Math.PI / 2),
    makeVehicleFromSpec('veh_plane', VEHICLE_CHEATS['555'], 202, 28, Math.PI / 2),
    makeVehicleFromSpec('veh_jet', VEHICLE_CHEATS['8002'], 185, -140, 0),
    makeVehicleFromSpec('veh_tank', VEHICLE_CHEATS['4040'], 195, -142, 0),
    makeVehicleFromSpec('veh_boat', VEHICLE_CHEATS['3001'], 0, 178, Math.PI),
    makeVehicleFromSpec('veh_monster', monsterTharSpec, -188, 44, 0),
    // Stocked 2-Story Showroom Supercars & Superbikes (GF + 2F at East City x=84, z=42)
    makeVehicleFromSpec('veh_show_1', VEHICLE_CHEATS['4444'], 79, 37, -Math.PI / 2),
    makeVehicleFromSpec('veh_show_2', VEHICLE_CHEATS['8811'], 79, 44, -Math.PI / 2),
    makeVehicleFromSpec('veh_show_3', VEHICLE_CHEATS['3333'], 84, 37, -Math.PI / 2),
    { ...makeVehicleFromSpec('veh_show_4', VEHICLE_CHEATS['7000'], 81, 38, -Math.PI / 2), y: 4.82 },
    { ...makeVehicleFromSpec('veh_show_5', VEHICLE_CHEATS['3000'], 86, 38, -Math.PI / 2), y: 4.82 },
  ];

  for (let t = 0; t < 14; t++) {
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
      rideable: true,
      homeX: DINO_PARK_CENTER.x,
      homeZ: DINO_PARK_CENTER.z,
      wanderAngle: 0.4,
      state: 'walk',
      variant: 0,
    },
    {
      id: 'dino_spino_1',
      kind: 'spinosaurus',
      x: DINO_PARK_CENTER.x + 10,
      y: 0,
      z: DINO_PARK_CENTER.z + 8,
      rotY: -0.9,
      speed: 3.8,
      hp: 320,
      maxHp: 320,
      rideable: true,
      homeX: DINO_PARK_CENTER.x + 4,
      homeZ: DINO_PARK_CENTER.z + 4,
      wanderAngle: 1.5,
      state: 'walk',
      variant: 1,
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
      rideable: true,
      homeX: DINO_PARK_CENTER.x + 6,
      homeZ: DINO_PARK_CENTER.z,
      wanderAngle: 2.1,
      state: 'run',
      variant: 1,
    },
    {
      id: 'dino_brachio_1',
      kind: 'brachiosaurus',
      x: DINO_PARK_CENTER.x - 12,
      y: 0,
      z: DINO_PARK_CENTER.z + 14,
      rotY: 2.3,
      speed: 2.6,
      hp: 420,
      maxHp: 420,
      rideable: true,
      homeX: DINO_PARK_CENTER.x - 8,
      homeZ: DINO_PARK_CENTER.z + 8,
      wanderAngle: 3.2,
      state: 'walk',
      variant: 0,
    },
    // Military Base Hostile Guards
    {
      id: 'mil_guard_1',
      kind: 'soldier',
      x: MILITARY_BASE_CENTER.x - 10,
      y: 0,
      z: MILITARY_BASE_CENTER.z + 16,
      rotY: Math.PI,
      speed: 3.2,
      hp: 120,
      maxHp: 120,
      homeX: MILITARY_BASE_CENTER.x - 10,
      homeZ: MILITARY_BASE_CENTER.z + 16,
      wanderAngle: 0,
      state: 'walk',
      variant: 0,
    },
    {
      id: 'mil_guard_2',
      kind: 'soldier',
      x: MILITARY_BASE_CENTER.x + 10,
      y: 0,
      z: MILITARY_BASE_CENTER.z + 16,
      rotY: Math.PI,
      speed: 3.2,
      hp: 120,
      maxHp: 120,
      homeX: MILITARY_BASE_CENTER.x + 10,
      homeZ: MILITARY_BASE_CENTER.z + 16,
      wanderAngle: 2,
      state: 'walk',
      variant: 1,
    },
    ...SIDEWALK_SPOTS.slice(0, 8).map((sp, i) => ({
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

  // Explosive Petrol Pump Dispensers at (-21, -84)
  const explosiveProps: ExplosiveProp[] = [
    { id: 1, kind: 'petrol_pump', x: PETROL_PUMP_POS.x - 4.5, y: 0, z: PETROL_PUMP_POS.z, hp: 40, respawnTimer: 0 },
    { id: 2, kind: 'petrol_pump', x: PETROL_PUMP_POS.x, y: 0, z: PETROL_PUMP_POS.z, hp: 40, respawnTimer: 0 },
    { id: 3, kind: 'petrol_pump', x: PETROL_PUMP_POS.x + 4.5, y: 0, z: PETROL_PUMP_POS.z, hp: 40, respawnTimer: 0 },
  ];

  const starSpots: Array<[number, number, number]> = [
    [0, 5.4, -49],
    [176, 9.5, -108],
    [-188, 13.5, -28],
    [-206, 7.2, 10],
    [-170, 7.2, 34],
    [63, 5.2, -21],
    [-63, 5.2, 21],
    [176, 2.0, 10],
    [176, 2.0, -45],
    [-84, 1.8, 42],
    [84, 1.8, -42],
    [DINO_PARK_CENTER.x, 2.2, DINO_PARK_CENTER.z],
    [0, 1.8, 105],
    [0, 2.0, -172],
    [0, 2.0, 195],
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
    { id: 4, x: 176, y: 10.2, z: -108, rotY: 0, radius: 4.5, cooldownSec: 0 },
    { id: 5, x: -188, y: 14.5, z: -34, rotY: 0, radius: 4.5, cooldownSec: 0 },
    { id: 6, x: -206, y: 7.4, z: 9, rotY: 0, radius: 3.8, cooldownSec: 0 },
    { id: 7, x: -170, y: 7.4, z: 35, rotY: Math.PI, radius: 3.8, cooldownSec: 0 },
  ];

  const streetRace: StreetRaceState = {
    status: 'idle',
    raceId: 1,
    countdownSec: 0,
    checkpoints: STREET_RACE_CHECKPOINTS.map((c) => ({ ...c })),
    checkpointByPlayer: {},
    aiRacers: [],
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
      moonGravity: false,
      zombieMode: false,
      extraNpcs: false,
      extraTraffic: false,
      npdanceUntilMs: 0,
      houseColor: '#F8FAFC',
      phoneColor: '#0F172A',
      gameMode: 'freeroam',
      rampCourse: 1,
      horrorMode: false,
    },
    players: worldPlayers,
    vehicles,
    stars,
    dynamicRamps: [],
    rgsProps: [],
    blocks: [],
    stickyBombs: [],
    explosiveProps,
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
    missionState: createIdleMissionState(),
    dragRace: createIdleDragState(),
    train: sampleTrainTransform(0.08, 1, 'express', 0, 'express'),
    lastToast: null,
  };
}

function getVehicleMass(v: OpenWorldVehicle): number {
  if (v.category === 'cycle' || v.category === 'scooter') return 0.45;
  if (v.category === 'superbike' || v.category === 'cruiser') return 0.85;
  if (v.category === 'monster' || v.category === 'tank' || v.category === 'heavy_machinery') return 6.8;
  if (v.category === 'truck') return 4.6;
  if (v.category === 'suv' || v.category === 'boat') return 2.4;
  if (v.canFly) return 5.2;
  return 1.6;
}

function getVehicleRadius(v: OpenWorldVehicle): number {
  if (v.category === 'superbike' || v.category === 'cruiser' || v.category === 'scooter' || v.category === 'cycle') {
    return 1.05;
  }
  if (v.category === 'monster' || v.category === 'tank' || v.category === 'truck' || v.category === 'heavy_machinery') {
    return 2.45;
  }
  if (v.category === 'plane' || v.category === 'helicopter' || v.category === 'ufo' || v.category === 'balloon') {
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
        if (penX < penZ) nx += dx >= 0 ? penX : -penX;
        else nz += dz >= 0 ? penZ : -penZ;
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

function getEffectiveRgsRamp(pr: RgsProp, elapsedMs: number): StuntRamp | null {
  const kind = pr.kind;
  const baseY = pr.y ?? 0;
  if (kind.startsWith('m') || kind === 'triangle_prop') {
    const idx = kind === 'triangle_prop' ? 1 : Number(kind.slice(1)) || 1;
    const l = kind === 'triangle_prop' ? 7.5 : 14 + idx * 3;
    const h = kind === 'triangle_prop' ? 3.2 : 4.2 + idx * 1.4;
    return {
      id: 7000 + pr.id,
      x: pr.x,
      y: baseY,
      z: pr.z,
      w: kind === 'triangle_prop' ? 5.5 : 6.8,
      l,
      h,
      rotY: pr.rotY,
      color: 0x7c3aed,
    };
  }
  if (kind === 'p6') {
    return { id: 7000 + pr.id, x: pr.x, y: baseY, z: pr.z, w: 5.2, l: 8.5, h: 2.8, rotY: pr.rotY, color: 0x3b82f6 };
  }
  if (kind === 'p5') {
    return { id: 7000 + pr.id, x: pr.x, y: baseY, z: pr.z, w: 8, l: 8, h: 0.35, rotY: pr.rotY, color: 0x64748b };
  }
  if (kind === 'c6') {
    const swingX = Math.sin(elapsedMs * 0.0016 + pr.id) * 6.5;
    return {
      id: 7000 + pr.id,
      x: pr.x + Math.cos(pr.rotY) * swingX,
      y: baseY,
      z: pr.z - Math.sin(pr.rotY) * swingX,
      w: 3.4,
      l: 9.6,
      h: 3.2,
      rotY: pr.rotY,
      color: 0x06b6d4,
    };
  }
  return null;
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
  let maxY = getTerrainHeight(nx, nz);
  let slope = 0;
  let hitWall = false;

  for (const r of ramps) {
    const baseY = r.y ?? 0;
    if (baseY > 0.5 && y + 1.8 < baseY) continue;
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
      const surfaceH = baseY + Math.max(0, Math.min(1, t)) * r.h;

      let prevLz = lz;
      if (typeof prevX === 'number' && typeof prevZ === 'number') {
        const pdx = prevX - r.x;
        const pdz = prevZ - r.z;
        prevLz = pdx * sin + pdz * cos;
      }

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

        if (penBack <= penLeft && penBack <= penRight) pushLz = -extL - 0.05;
        else if (penLeft <= penRight) pushLx = -extW - 0.05;
        else pushLx = extW + 0.05;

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
    const baseY = r.y ?? 0;
    const dx = x - r.x;
    const dz = z - r.z;
    const cos = Math.cos(-r.rotY);
    const sin = Math.sin(-r.rotY);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= r.w / 2 && Math.abs(lz) <= r.l / 2) {
      const t = (r.l / 2 - lz) / r.l;
      const h = baseY + Math.max(0, Math.min(1, t)) * r.h;
      if (h > maxY) {
        maxY = h;
        slope = Math.atan2(r.h, r.l);
      }
    }
  }
  return { height: maxY, slope };
}

function buildAllRamps(layout: CityLayout, dynamicRamps: StuntRamp[], rgsProps: RgsProp[], elapsedMs: number): StuntRamp[] {
  const extra: StuntRamp[] = [];
  for (const pr of rgsProps) {
    const r = getEffectiveRgsRamp(pr, elapsedMs);
    if (r) extra.push(r);
  }
  return [...layout.ramps, ...dynamicRamps, ...extra];
}

function buildCollisionBuildings(
  layout: CityLayout,
  destroyedSet: Set<number>,
  rgsProps: RgsProp[],
  elapsedMs: number
): CityBuilding[] {
  const extra: CityBuilding[] = [];
  for (const pr of rgsProps) {
    const k = pr.kind;
    if (k.startsWith('m') || k === 'triangle_prop' || k === 'p5' || k === 'p6' || k === 'boostpad' || k === 'p1') continue;
    let w = 2.8;
    let d = 2.8;
    let h = 2.8;
    let rotY = pr.rotY;
    let x = pr.x;
    let z = pr.z;

    if (k.startsWith('b')) {
      const idx = Number(k.slice(1)) || 1;
      w = 9 + idx * 0.8;
      d = 9 + idx * 0.8;
      h = 10 + idx * 4.5;
    } else if (k.startsWith('h') || k === 'house') {
      w = 9.5;
      d = 8.5;
      h = 8.0;
    } else if (k.startsWith('c')) {
      const idx = Number(k.slice(1)) || 1;
      w = idx === 7 ? 3.2 : 3.4;
      d = idx === 7 ? 3.2 : 9.6;
      h = idx === 7 ? 6.8 : 3.2;
      if (idx === 6) {
        const swingX = Math.sin(elapsedMs * 0.0016 + pr.id) * 6.5;
        x += Math.cos(pr.rotY) * swingX;
        z -= Math.sin(pr.rotY) * swingX;
      } else if (idx === 7) {
        rotY += elapsedMs * 0.0015;
      }
    } else if (k === 'barrier' || k === 'p2') {
      w = 5.2;
      d = 0.9;
      h = 1.35;
    } else if (k.startsWith('t') || k === 'tree') {
      w = 1.4;
      d = 1.4;
      h = 5.5;
    }

    extra.push({
      id: 5000 + pr.id,
      x,
      z,
      w,
      d,
      h,
      minY: pr.y ?? 0,
      rotY,
      color: 0xffffff,
      roofAccent: 0xffffff,
    });
  }
  return [...layout.buildings.filter((b) => !destroyedSet.has(b.id)), ...extra];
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

function spawnAiRaceOpponents(checkpoints: Array<{ x: number; z: number }>): AiRaceOpponent[] {
  const models = [
    { name: 'Racer Kabir', modelId: 'bugatti', color: '#2563EB' },
    { name: 'Racer Zara', modelId: 'lamborghini', color: '#FACC15' },
    { name: 'Racer Rafi', modelId: 'jesko', color: '#F8FAFC' },
    { name: 'Racer Nila', modelId: 'ferrari', color: '#EF4444' },
  ];
  const cp0 = checkpoints[0] ?? { x: 63, z: 63 };
  return models.map((m, i) => {
    const x = RACE_START_POS.x + (i % 2 === 0 ? -3.4 : 3.4);
    const z = RACE_START_POS.z + Math.floor(i / 2) * 5.2;
    return {
      id: `ai_race_${i}`,
      name: m.name,
      color: m.color,
      modelId: m.modelId,
      x,
      y: 0,
      z,
      rotY: Math.atan2(-(cp0.x - x), -(cp0.z - z)),
      speed: 0,
      cpIndex: 0,
      finished: false,
    };
  });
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
  const gravity = world.modifiers.moonGravity ? 9.5 : 28.0;

  const starCollectedBy: string[] = [];
  const cheatTriggeredBy: string[] = [];
  let explosionTriggered = false;

  const modifiers = { ...world.modifiers };
  const vehicles: OpenWorldVehicle[] = world.vehicles.map((v) => ({
    ...v,
    mods: v.mods ? { ...v.mods } : defaultVehicleMods(),
  }));
  const stars = world.stars.map((s) => ({ ...s }));
  const dynamicRamps = world.dynamicRamps.map((r) => ({ ...r }));
  const rgsProps = world.rgsProps.map((p) => ({ ...p }));
  const blocks: SandboxBlock[] = (world.blocks ?? []).map((bk) => ({ ...bk }));
  const missionState: MissionState = world.missionState
    ? { ...world.missionState, coins: world.missionState.coins.map((c) => ({ ...c })) }
    : createIdleMissionState();
  const dragRace: DragRaceState = world.dragRace ? { ...world.dragRace } : createIdleDragState();
  const stickyBombs: StickyBomb[] = (world.stickyBombs ?? [])
    .map((sb) => ({ ...sb, ttl: sb.ttl - rawDt }))
    .filter((sb) => sb.ttl > 0);
  const explosiveProps: ExplosiveProp[] = (world.explosiveProps ?? []).map((ep) => ({
    ...ep,
    respawnTimer: Math.max(0, ep.respawnTimer - rawDt),
  }));
  for (const ep of explosiveProps) {
    if (ep.hp <= 0 && ep.respawnTimer <= 0 && ep.kind === 'petrol_pump') {
      ep.hp = 40;
    }
  }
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
    countdownSec: 0,
    checkpoints: STREET_RACE_CHECKPOINTS.map((c) => ({ ...c })),
    checkpointByPlayer: {},
    aiRacers: [],
    winnerName: null,
    cooldownSec: 0,
  };
  const streetRace: StreetRaceState = {
    status: prevRace.status,
    raceId: prevRace.raceId,
    countdownSec: Math.max(0, (prevRace.countdownSec ?? 0) - rawDt),
    checkpoints: prevRace.checkpoints.map((c) => ({ ...c })),
    checkpointByPlayer: { ...prevRace.checkpointByPlayer },
    aiRacers: (prevRace.aiRacers ?? []).map((a) => ({ ...a })),
    winnerName: prevRace.winnerName ?? null,
    cooldownSec: Math.max(0, prevRace.cooldownSec - rawDt),
  };

  let lastToast = world.lastToast;
  let toastSeq = lastToast?.id ?? 0;
  const setToast = (text: string, byName: string) => {
    toastSeq += 1;
    lastToast = { id: toastSeq, text, byName };
  };

  if (streetRace.status === 'countdown' && streetRace.countdownSec <= 0) {
    streetRace.status = 'active';
    setToast('GO! Street Race LIVE!', 'Race Control');
  }
  if (streetRace.status === 'finished' && streetRace.cooldownSec <= 0) {
    streetRace.status = 'idle';
    streetRace.checkpointByPlayer = {};
    streetRace.aiRacers = [];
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

  let trainDir: -1 | 0 | 1 = world.train.direction ?? 1;
  let trainSpeedTier: 'slow' | 'express' | 'bullet' = world.train.speedTier ?? 'express';
  let trainKind: 'express' | 'freight' = world.train.trainKind ?? 'express';
  let trainHornAtMs = world.train.hornAtMs ?? 0;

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
      if (spawnAsAirdrop) setToast('Supply Airdrop Inbound!', 'City Air Drop');
    }
  }

  const spawnCreature = (
    kind: WorldCreature['kind'],
    p: OpenWorldPlayer,
    dist: number,
    label: string,
    extraOpts?: { rideable?: boolean; canFly?: boolean; owner?: boolean; maxHp?: number; xOff?: number }
  ) => {
    const sx = Math.max(
      -WORLD_BORDER + 10,
      Math.min(WORLD_BORDER - 10, p.x - Math.sin(p.rotY) * dist + (extraOpts?.xOff ?? 0))
    );
    const sz = Math.max(
      -WORLD_BORDER + 10,
      Math.min(WORLD_BORDER - 10, p.z - Math.cos(p.rotY) * dist)
    );
    if (creatures.length >= MAX_CREATURES) {
      const idx = creatures.findIndex((c) => !c.riderId && (c.ownerId || c.kind === 'zombie'));
      if (idx >= 0) creatures.splice(idx, 1);
    }
    const maxHp = extraOpts?.maxHp ?? (kind === 'trex' || kind === 'spinosaurus' || kind === 'dragon' ? 340 : 160);
    creatures.push({
      id: `${kind}_${Math.floor(world.elapsedMs)}_${p.slot}_${creatures.length}`,
      kind,
      x: sx,
      y: 0,
      z: sz,
      rotY: p.rotY,
      speed: kind === 'raptor' || kind === 'horse' || kind === 'dragon' ? 7.2 : 4.4,
      hp: maxHp,
      maxHp,
      ownerId: extraOpts?.owner ? p.id : null,
      riderId: null,
      rideable: extraOpts?.rideable ?? false,
      canFly: extraOpts?.canFly ?? false,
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

  let allRamps = buildAllRamps(layout, dynamicRamps, rgsProps, nextElapsedMs);
  let rgsBuildings = [
    ...buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs),
    ...sandboxBlocksToBuildings(blocks),
  ];

  const detachPlayerFromVehicle = (p: OpenWorldPlayer) => {
    if (p.mountCreatureId) {
      const cr = creatures.find((c) => c.id === p.mountCreatureId);
      if (cr) {
        cr.riderId = null;
        cr.y = 0;
        p.x = cr.x + 2.2;
        p.z = cr.z;
        p.y = 0;
      }
      p.mountCreatureId = null;
    }
    if (!p.vehicleId) return;
    const veh = vehicles.find((v) => v.id === p.vehicleId);
    if (veh) {
      if (veh.driverId === p.id) {
        veh.driverId = null;
        veh.pitch = 0;
        veh.roll = 0;
        veh.brakeHoldSec = 0;
        veh.isDrifting = false;
      }
      veh.passengerIds = (veh.passengerIds || []).filter((pid) => pid !== p.id);
      const exitDist =
        veh.category === 'superbike' ||
        veh.category === 'cruiser' ||
        veh.category === 'scooter' ||
        veh.category === 'cycle'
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

  const pendingStickyDetonations: Array<{ x: number; y: number; z: number; ownerId: string }> = [];

  const players = world.players.map((orig) => {
    const p: OpenWorldPlayer = {
      ...orig,
      unlockedWeapons: orig.unlockedWeapons
        ? [...orig.unlockedWeapons]
        : ['fists', 'pistol', 'shotgun', 'ak47', 'sniper', 'minigun', 'rpg', 'stickybomb', 'grenade'],
    };
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.glooCooldown = Math.max(0, (p.glooCooldown ?? 0) - rawDt);
    p.punchTimer = Math.max(0, (p.punchTimer ?? 0) - rawDt);
    p.ragdollTimer = Math.max(0, (p.ragdollTimer ?? 0) - rawDt);
    p.danceTimer = Math.max(0, (p.danceTimer ?? 0) - rawDt);

    if (p.wastedTimer && p.wastedTimer > 0) {
      p.wastedTimer = Math.max(0, p.wastedTimer - dt);
      if (p.wastedTimer <= 0) {
        p.x = -24 + ((p.slot - 1) % 3) * 2.5;
        p.z = -42;
        p.y = 0;
        p.vy = 0;
        p.speed = 0;
        p.health = 100;
        p.stamina = 100;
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
      inp = { forward: 0.72, turn: Math.max(-0.85, Math.min(0.85, -diff * 1.6)) };
    }

    if (inp.emoteDance) {
      p.danceTimer = 4.5;
    }

    const findNearestPlayerVehicle = () => {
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
      return targetVeh;
    };

    const spawnVehicleBySpec = (spec: VehicleSpec, labelPrefix = 'Spawned') => {
      const spawnDist =
        spec.category === 'helicopter' || spec.category === 'plane' || spec.category === 'ufo' || spec.category === 'balloon'
          ? 9.5
          : spec.category === 'tank' || spec.category === 'truck' || spec.category === 'heavy_machinery'
          ? 7.5
          : 5.6;
      const sx = Math.max(-WORLD_HALF_SIZE + 8, Math.min(WORLD_HALF_SIZE - 8, p.x - Math.sin(p.rotY) * spawnDist));
      const sz = Math.max(-WORLD_HALF_SIZE + 8, Math.min(WORLD_HALF_SIZE - 8, p.z - Math.cos(p.rotY) * spawnDist));
      const col = resolveBuildingCollision(sx, 0, sz, 2.6, rgsBuildings, glooWalls);
      const newId = `cheat_${spec.modelId}_${Math.floor(world.elapsedMs)}_${p.slot}_${vehicles.length}`;
      const spawned = makeVehicleFromSpec(newId, spec, col.x, col.z, p.rotY, true);
      if (vehicles.length >= MAX_WORLD_VEHICLES) {
        const evictIdx = vehicles.findIndex((v) => !v.driverId && v.spawnedByCheat);
        if (evictIdx >= 0) vehicles.splice(evictIdx, 1);
        else {
          const anyFree = vehicles.findIndex((v) => !v.driverId);
          if (anyFree >= 0) vehicles.splice(anyFree, 1);
        }
      }
      vehicles.push(spawned);
      setToast(`${labelPrefix} ${spec.name} (${spec.code})`, p.name);
      cheatTriggeredBy.push(p.id);
    };

    const placeRgsProp = (propKind: RgsPropKind, colorHex?: string, customPos?: { x: number; y?: number; z: number; rotY?: number }) => {
      const dist = propKind.startsWith('h') || propKind === 'house' || propKind.startsWith('b') ? 14 : propKind.startsWith('m') || propKind === 'ramp' ? 12 : 7.5;
      const rx = customPos?.x ?? Math.max(-WORLD_HALF_SIZE + 14, Math.min(WORLD_HALF_SIZE - 14, p.x - Math.sin(p.rotY) * dist));
      const rz = customPos?.z ?? Math.max(-WORLD_HALF_SIZE + 14, Math.min(WORLD_HALF_SIZE - 14, p.z - Math.cos(p.rotY) * dist));
      const ry = customPos?.rotY ?? p.rotY;
      if (propKind === 'ramp') {
        if (dynamicRamps.length >= MAX_DYNAMIC_RAMPS) dynamicRamps.shift();
        dynamicRamps.push({
          id: 100 + Math.floor(world.elapsedMs) + dynamicRamps.length,
          x: rx,
          y: customPos?.y ?? 0,
          z: rz,
          w: 8.5,
          l: 15,
          h: 5.2,
          rotY: ry,
          color: colorHex ? parseInt(colorHex.replace('#', ''), 16) : 0xf97316,
        });
      } else {
        if (rgsProps.length >= MAX_RGS_PROPS) rgsProps.shift();
        rgsProps.push({
          id: 200 + Math.floor(world.elapsedMs) + rgsProps.length,
          kind: propKind,
          x: rx,
          y: customPos?.y ?? 0,
          z: rz,
          rotY: ry,
          color: colorHex,
          hp: 120,
          maxHp: 120,
        });
      }
    };

    // 1. Handle Phone Cheats, Car Mods, RGS Text Console, Train Controller, Sticky Detonator, Modes & Teleports
    if (inp.command) {
      const cmd: OpenWorldCommand = inp.command;
      const lastSeq = lastCmdSeqByPlayer.get(p.id) ?? 0;
      if (cmd.seq > lastSeq) {
        lastCmdSeqByPlayer.set(p.id, cmd.seq);

        if (cmd.kind === 'hydrate_world') {
          try {
            const parsed = JSON.parse(cmd.value) as {
              timeMode?: 'day' | 'sunset' | 'night';
              houseColor?: string;
              phoneColor?: string;
              ramps?: Array<{ x: number; z: number; yaw: number }>;
              props?: Array<{ kind: string; x: number; z: number; yaw: number }>;
              blocks?: Array<{ kind: string; x: number; y: number; z: number }>;
            };
            if (parsed.timeMode === 'night') modifiers.nightMode = true;
            if (parsed.houseColor) modifiers.houseColor = parsed.houseColor;
            if (parsed.phoneColor) modifiers.phoneColor = parsed.phoneColor;
            if (Array.isArray(parsed.ramps)) {
              dynamicRamps.length = 0;
              parsed.ramps.slice(0, MAX_DYNAMIC_RAMPS).forEach((rmp, idx) => {
                dynamicRamps.push({ id: 100 + idx, x: rmp.x, z: rmp.z, w: 8.5, l: 15, h: 5.2, rotY: rmp.yaw, color: 0xf97316 });
              });
            }
            if (Array.isArray(parsed.props)) {
              rgsProps.length = 0;
              parsed.props.slice(0, MAX_RGS_PROPS).forEach((pr, idx) => {
                const mappedKind: RgsPropKind = pr.kind === 'boost_pad' ? 'boostpad' : (pr.kind as RgsPropKind);
                if (mappedKind !== 'ramp') {
                  rgsProps.push({ id: 200 + idx, kind: mappedKind, x: pr.x, z: pr.z, rotY: pr.yaw, hp: 120, maxHp: 120 });
                }
              });
            }
            if (Array.isArray(parsed.blocks)) {
              blocks.length = 0;
              parsed.blocks.slice(0, 120).forEach((bk, idx) => {
                blocks.push({ id: 900 + idx, kind: (bk.kind as BlockKind) || 'block_concrete', x: bk.x, y: bk.y, z: bk.z });
              });
            }
            allRamps = buildAllRamps(layout, dynamicRamps, rgsProps, nextElapsedMs);
            rgsBuildings = [
              ...buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs),
              ...sandboxBlocksToBuildings(blocks),
            ];
          } catch {
            // Ignore malformed hydration
          }
        } else if (cmd.kind === 'cheat') {
          const code = cmd.value.trim();
          const vehSpec = resolveVehicleCheat(code);
          if (vehSpec) {
            spawnVehicleBySpec(vehSpec);
          } else if (code === '0701') {
            spawnCreature('dragon', p, 9.0, 'Flying Dragon (0701)', { rideable: true, canFly: true, maxHp: 380 });
          } else if (code === '51') {
            spawnCreature('trex', p, 9.5, 'T-Rex Dinosaur (51)', { rideable: true });
          } else if (code === '50') {
            spawnCreature('raptor', p, 7.0, 'Velociraptor (50)', { rideable: true });
          } else if (code === '52') {
            spawnCreature('spinosaurus', p, 9.5, 'Spinosaurus (52)', { rideable: true });
          } else if (code === '53') {
            spawnCreature('brachiosaurus', p, 11.0, 'Brachiosaurus (53)', { rideable: true, maxHp: 450 });
          } else if (code === '5050') {
            spawnCreature('trex', p, 9.5, 'Dino Pack (5050)', { rideable: true, xOff: -4 });
            spawnCreature('raptor', p, 7.5, 'Dino Pack (5050)', { rideable: true, xOff: 4 });
            spawnCreature('spinosaurus', p, 12.5, 'Dino Pack (5050)', { rideable: true });
          } else if (code === '200') {
            spawnCreature('horse', p, 5.5, 'Horse Companion (200)', { rideable: true, owner: true });
          } else if (code === '10') {
            spawnCreature('elephant', p, 7.5, 'Elephant (10)', { rideable: true, maxHp: 380 });
          } else if (code === '6') {
            spawnCreature('buffalo', p, 6.0, 'Buffalo (6)', { rideable: true, maxHp: 220 });
          } else if (code === '600') {
            spawnCreature('dog', p, 4.5, 'Guard Dog (600)', { owner: true });
          } else if (code === '0' || code === '00') {
            const epKind = code === '00' ? 'fuel_tank' : 'gas_cylinder';
            explosiveProps.push({
              id: Math.floor(world.elapsedMs * 10) + explosiveProps.length + 10,
              kind: epKind,
              x: p.x - Math.sin(p.rotY) * 4.2,
              y: Math.max(0, p.y),
              z: p.z - Math.cos(p.rotY) * 4.2,
              hp: 30,
              respawnTimer: 0,
            });
            setToast(`Spawned ${code === '00' ? 'Fuel Tank (00)' : 'Gas Cylinder (0)'}`, p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '002') {
            p.outfitId = p.outfitId === 'tattoo002' ? 'casual' : 'tattoo002';
            setToast(`Tattoo Skin Outfit ${p.outfitId === 'tattoo002' ? 'ON' : 'OFF'} (002)`, p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '9110') {
            p.wantedStars = 0;
            setToast('Police Wanted Cleared! (9110)', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '9129') {
            p.infinityHealth = !p.infinityHealth;
            if (p.infinityHealth) p.health = 100;
            setToast(p.infinityHealth ? 'Infinity Health ON (9129)' : 'Infinity Health OFF', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '7112') {
            modifiers.moonGravity = !modifiers.moonGravity;
            setToast(modifiers.moonGravity ? 'Moon Gravity ON (7112)' : 'Earth Gravity Restored', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '2030') {
            modifiers.zombieMode = !modifiers.zombieMode;
            setToast(modifiers.zombieMode ? 'Zombie Horde Mode ON (2030)' : 'Zombie Mode OFF', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '12345') {
            modifiers.extraNpcs = !modifiers.extraNpcs;
            setToast(modifiers.extraNpcs ? 'More NPCs ON (12345)' : 'Standard NPCs', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '54321') {
            modifiers.extraTraffic = !modifiers.extraTraffic;
            setToast(modifiers.extraTraffic ? 'Heavy City Traffic ON (54321)' : 'Normal Traffic', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '9') {
            modifiers.nightMode = !modifiers.nightMode;
            setToast(modifiers.nightMode ? 'Night Mode ON (9)' : 'Day Mode ON (9)', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '1215') {
            modifiers.superJumpLevel = modifiers.superJumpLevel === 1 ? 0 : 1;
            setToast(modifiers.superJumpLevel === 1 ? 'Super Jump ON (1215)' : 'Normal Jump', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (code === '1216') {
            modifiers.superJumpLevel = modifiers.superJumpLevel === 2 ? 0 : 2;
            setToast(modifiers.superJumpLevel === 2 ? 'Ultra Super Jump ON (1216)' : 'Normal Jump', p.name);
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
            setToast(p.hasJetpack ? 'Jetpack Equipped! Hold Boost to Fly' : 'Jetpack Removed', p.name);
            cheatTriggeredBy.push(p.id);
          } else {
            setToast(`Invalid Code: ${code}`, p.name);
          }
        } else if (cmd.kind === 'paint') {
          const targetVeh = findNearestPlayerVehicle();
          if (targetVeh) {
            targetVeh.color = cmd.value;
            setToast(`Repainted ${targetVeh.name}`, p.name);
            cheatTriggeredBy.push(p.id);
          }
        } else if (cmd.kind === 'mod_vehicle') {
          const targetVeh = findNearestPlayerVehicle();
          if (targetVeh) {
            try {
              const patch = JSON.parse(cmd.value) as Partial<VehicleModState> & { color?: string };
              if (patch.color) targetVeh.color = patch.color;
              targetVeh.mods = { ...(targetVeh.mods ?? defaultVehicleMods()), ...patch };
              setToast(`Modified ${targetVeh.name}`, p.name);
              cheatTriggeredBy.push(p.id);
            } catch {
              // ignore invalid JSON
            }
          }
        } else if (cmd.kind === 'outfit') {
          const valid = OUTFIT_CATALOG.find((o) => o.id === cmd.value);
          if (valid) {
            p.outfitId = valid.id;
            setToast(`Outfit: ${valid.label}`, p.name);
            cheatTriggeredBy.push(p.id);
          }
        } else if (cmd.kind === 'scale') {
          const validS = SCALE_CATALOG.find((s) => s.id === cmd.value);
          if (validS) {
            p.scaleMode = validS.id as PlayerScaleMode;
            setToast(`Player Size: ${validS.label}`, p.name);
            cheatTriggeredBy.push(p.id);
          }
        } else if (cmd.kind === 'weapon') {
          const validW = WEAPON_CATALOG.find((w) => w.id === cmd.value);
          if (validW) {
            if (!p.unlockedWeapons.includes(validW.id)) p.unlockedWeapons.push(validW.id);
            p.weapon = validW.id;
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
          placeRgsProp(cmd.value as RgsPropKind);
          allRamps = buildAllRamps(layout, dynamicRamps, rgsProps, nextElapsedMs);
          rgsBuildings = buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs);
          setToast(`RGS Placed: ${cmd.value.toUpperCase()}`, p.name);
          cheatTriggeredBy.push(p.id);
        } else if (cmd.kind === 'rgs_text') {
          const raw = cmd.value.trim().toLowerCase();
          const parts = raw.split(/\s+/);
          const tok = parts[0] || '';
          const arg = parts[1] || '';
          if (tok === 'npdance') {
            modifiers.npdanceUntilMs = nextElapsedMs + 10000;
            p.danceTimer = 10;
            setToast('RGS: NPC Dance Party!', p.name);
            cheatTriggeredBy.push(p.id);
          } else if (tok === 'clear') {
            dynamicRamps.length = 0;
            rgsProps.length = 0;
            allRamps = buildAllRamps(layout, dynamicRamps, rgsProps, nextElapsedMs);
            rgsBuildings = buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs);
            setToast('RGS Props Cleared!', p.name);
          } else if (tok === 'house' && arg) {
            const hex = resolveColorToken(arg);
            if (hex) {
              modifiers.houseColor = hex;
              setToast(`Safehouse Painted ${arg.toUpperCase()}`, p.name);
              cheatTriggeredBy.push(p.id);
            }
          } else if (tok === 'car' && arg) {
            const targetVeh = findNearestPlayerVehicle();
            if (arg === 'rgb') {
              if (targetVeh) {
                targetVeh.mods = { ...(targetVeh.mods ?? defaultVehicleMods()), finish: 'rgb' };
                setToast(`RGB Paint Applied to ${targetVeh.name}`, p.name);
                cheatTriggeredBy.push(p.id);
              }
            } else {
              const hex = resolveColorToken(arg);
              if (hex && targetVeh) {
                targetVeh.color = hex;
                targetVeh.mods = { ...(targetVeh.mods ?? defaultVehicleMods()), finish: 'gloss' };
                setToast(`Vehicle Painted ${arg.toUpperCase()}`, p.name);
                cheatTriggeredBy.push(p.id);
              }
            }
          } else if (tok === 'phone' && arg) {
            const hex = resolveColorToken(arg);
            if (hex) {
              modifiers.phoneColor = hex;
              setToast(`Phone Frame: ${arg.toUpperCase()}`, p.name);
            }
          } else if (tok === 'drone') {
            setToast('Drone Camera Activated! (RGS)', p.name);
          } else if (
            /^([bhmt][1-5]|c[1-7]|p([1-9]|1[0-4]))$/.test(tok)
          ) {
            const colorHex = arg && COLOR_NAME_MAP[arg] ? COLOR_NAME_MAP[arg] : arg.startsWith('#') ? arg : undefined;
            placeRgsProp(tok as RgsPropKind, colorHex);
            allRamps = buildAllRamps(layout, dynamicRamps, rgsProps, nextElapsedMs);
            rgsBuildings = buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs);
            setToast(`RGS Spawned: ${tok.toUpperCase()}`, p.name);
            cheatTriggeredBy.push(p.id);
          } else {
            setToast(`Unknown RGS Command: ${raw}`, p.name);
          }
        } else if (cmd.kind === 'rgs_preset') {
          if (cmd.value === 'showroom') {
            const showSpecs = ['4444', '3333', '8811', '2244', '3000', '7000'];
            showSpecs.forEach((sc, idx) => {
              const sp = VEHICLE_CHEATS[sc];
              if (!sp) return;
              const onUpper = idx >= 4;
              const vx = 38 + (idx % 2) * 5;
              const vz = 37 + (idx % 3) * 4.5;
              const veh = makeVehicleFromSpec(`preset_show_${idx}_${Math.floor(world.elapsedMs)}`, sp, vx, vz, -Math.PI / 2, true);
              veh.y = onUpper ? 4.8 : 0;
              vehicles.push(veh);
            });
            setToast('Loaded Car Showroom Pack!', p.name);
          } else if (cmd.value === 'airport') {
            ['555', '8000', '8001', '8002', '0601'].forEach((ac, idx) => {
              const sp = VEHICLE_CHEATS[ac];
              if (!sp) return;
              const veh = makeVehicleFromSpec(`preset_air_${idx}_${Math.floor(world.elapsedMs)}`, sp, 146, -40 + idx * 24, -Math.PI / 2, true);
              vehicles.push(veh);
            });
            setToast('Loaded Airport Fleet Pack!', p.name);
          } else if (cmd.value === 'megaramp') {
            placeRgsProp('m3', '#ec4899', { x: -188, y: 0, z: -20, rotY: 0 });
            placeRgsProp('p5', '#38bdf8', { x: -188, y: 8.5, z: -42, rotY: 0 });
            placeRgsProp('c6', '#06b6d4', { x: -188, y: 9.0, z: -58, rotY: 0 });
            placeRgsProp('c7', '#facc15', { x: -188, y: 9.0, z: -74, rotY: 0 });
            placeRgsProp('m4', '#22c55e', { x: -188, y: 9.5, z: -92, rotY: 0 });
            allRamps = buildAllRamps(layout, dynamicRamps, rgsProps, nextElapsedMs);
            rgsBuildings = buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs);
            setToast('Loaded Extreme Mega Ramp Pack!', p.name);
          }
          cheatTriggeredBy.push(p.id);
        } else if (cmd.kind === 'rgs_clear') {
          dynamicRamps.length = 0;
          rgsProps.length = 0;
          allRamps = buildAllRamps(layout, dynamicRamps, rgsProps, nextElapsedMs);
          rgsBuildings = buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs);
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
        } else if (cmd.kind === 'train_ctrl') {
          const action = cmd.value;
          if (action === 'forward') trainDir = 1;
          else if (action === 'reverse') trainDir = -1;
          else if (action === 'stop') trainDir = 0;
          else if (action === 'slow') trainSpeedTier = 'slow';
          else if (action === 'express') trainSpeedTier = 'express';
          else if (action === 'bullet') trainSpeedTier = 'bullet';
          else if (action === 'express_train') {
            trainKind = 'express';
            setToast('Switched to Passenger Express Train', p.name);
          } else if (action === 'freight_train') {
            trainKind = 'freight';
            setToast('Switched to Goods Freight Train', p.name);
          } else if (action === 'horn') {
            trainHornAtMs = nextElapsedMs;
            setToast(`${trainKind === 'freight' ? 'Freight' : 'Express'} Train Horn Sounded!`, p.name);
          }
        } else if (cmd.kind === 'detonate_sticky') {
          for (let si = stickyBombs.length - 1; si >= 0; si--) {
            const sb = stickyBombs[si];
            if (sb.ownerId === p.id) {
              pendingStickyDetonations.push({ x: sb.x, y: sb.y, z: sb.z, ownerId: sb.ownerId });
              stickyBombs.splice(si, 1);
            }
          }
          if (pendingStickyDetonations.length > 0) {
            setToast(`Detonated ${pendingStickyDetonations.length} Sticky Bomb(s)!`, p.name);
          }
        } else if (cmd.kind === 'game_mode') {
          const mode = cmd.value as GameModeId;
          modifiers.gameMode = mode;
          modifiers.horrorMode = false;
          for (let vi = vehicles.length - 1; vi >= 0; vi--) {
            if (vehicles[vi].id.startsWith('drag_tr_')) vehicles.splice(vi, 1);
          }
          if (mode === 'zombies') {
            modifiers.zombieMode = true;
            setToast('Mode: Zombie Survival!', p.name);
          } else {
            modifiers.zombieMode = false;
            if (mode === 'megaramp') {
              p.x = -188;
              p.z = 46;
              p.rotY = 0;
              setToast(`Mode: Mega Ramp Course ${modifiers.rampCourse ?? 1}!`, p.name);
            } else if (mode === 'race') {
              p.x = RACE_START_POS.x;
              p.z = RACE_START_POS.z + 6;
              p.rotY = 0;
              streetRace.status = 'countdown';
              streetRace.countdownSec = 3.2;
              streetRace.raceId += 1;
              streetRace.checkpointByPlayer = {};
              for (const rp of world.players) streetRace.checkpointByPlayer[rp.id] = 0;
              streetRace.aiRacers = spawnAiRaceOpponents(streetRace.checkpoints);
              setToast('Mode: Street Race 3-2-1!', p.name);
            } else if (mode === 'mission') {
              const started = startMissionByType('coin_run', creatures, nextElapsedMs);
              Object.assign(missionState, started);
              setToast('Mission Started: City Coin Run!', p.name);
            } else if (mode === 'drag') {
              const dragStartVeh = p.vehicleId ? vehicles.find((v) => v.id === p.vehicleId) : null;
              if (dragStartVeh) {
                dragStartVeh.x = 0;
                dragStartVeh.z = 112;
                dragStartVeh.rotY = 0;
                dragStartVeh.speed = 0;
              }
              p.x = 0;
              p.z = 112;
              p.rotY = 0;
              dragRace.status = 'countdown';
              dragRace.countdownSec = 3.0;
              dragRace.distanceM = 0;
              dragRace.startZ = 112;
              const laneOffsets = [-3.6, 0, 3.6];
              for (let di = 0; di < 6; di++) {
                const sp = VEHICLE_CHEATS[TRAFFIC_CHEAT_CODES[di % TRAFFIC_CHEAT_CODES.length]] || VEHICLE_CHEATS['333'];
                vehicles.push(makeVehicleFromSpec(`drag_tr_${di}`, sp, laneOffsets[di % 3], 60 - di * 36, Math.PI, true));
              }
              setToast('Highway Drag Race — Avoid Oncoming Traffic!', p.name);
            } else if (mode === 'sandbox') {
              setToast('Block Sandbox Mode — Build with Concrete/Grass/Wood/Tree!', p.name);
            } else {
              setToast('Mode: Open World Free Roam', p.name);
            }
          }
        } else if (cmd.kind === 'select_ramp_course') {
          const courseNum = Math.max(1, Math.min(5, Number(cmd.value) || 1)) as MegaRampCourseId;
          modifiers.gameMode = 'megaramp';
          modifiers.rampCourse = courseNum;
          modifiers.zombieMode = false;
          rgsProps.length = 0;
          const course = buildMegaRampCourse(courseNum, nextElapsedMs);
          rgsProps.push(...course.props);
          modifiers.horrorMode = course.horrorMode;
          modifiers.nightMode = course.horrorMode;
          for (let ci = creatures.length - 1; ci >= 0; ci--) {
            if (creatures[ci].id.startsWith('godzilla_')) creatures.splice(ci, 1);
          }
          if (course.spawnGodzilla) {
            creatures.push({
              id: `godzilla_${Math.floor(nextElapsedMs)}`,
              kind: 'trex',
              x: -188,
              y: 0,
              z: -62,
              rotY: 0,
              speed: 3.8,
              hp: 1200,
              maxHp: 1200,
              homeX: -188,
              homeZ: -62,
              wanderAngle: 0,
              state: 'walk',
              variant: 9,
            });
          }
          allRamps = buildAllRamps(layout, dynamicRamps, rgsProps, nextElapsedMs);
          rgsBuildings = [
            ...buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs),
            ...sandboxBlocksToBuildings(blocks),
          ];
          p.x = -188;
          p.z = 46;
          p.y = 0.2;
          p.rotY = 0;
          setToast(`Mega Ramp Course ${courseNum} Loaded!`, p.name);
          cheatTriggeredBy.push(p.id);
        } else if (cmd.kind === 'start_mission') {
          const mType = (cmd.value as MissionType) || 'coin_run';
          modifiers.gameMode = 'mission';
          const started = startMissionByType(mType, creatures, nextElapsedMs);
          Object.assign(missionState, started);
          setToast(`Mission: ${mType.replace('_', ' ').toUpperCase()} Started!`, p.name);
          cheatTriggeredBy.push(p.id);
        } else if (cmd.kind === 'start_drag') {
          modifiers.gameMode = 'drag';
          for (let vi = vehicles.length - 1; vi >= 0; vi--) {
            if (vehicles[vi].id.startsWith('drag_tr_')) vehicles.splice(vi, 1);
          }
          const dragStartVeh = p.vehicleId ? vehicles.find((v) => v.id === p.vehicleId) : null;
          if (dragStartVeh) {
            dragStartVeh.x = 0;
            dragStartVeh.z = 112;
            dragStartVeh.rotY = 0;
            dragStartVeh.speed = 0;
          }
          p.x = 0;
          p.z = 112;
          p.rotY = 0;
          dragRace.status = 'countdown';
          dragRace.countdownSec = 3.0;
          dragRace.distanceM = 0;
          dragRace.startZ = 112;
          const laneOffsets = [-3.6, 0, 3.6];
          for (let di = 0; di < 6; di++) {
            const sp = VEHICLE_CHEATS[TRAFFIC_CHEAT_CODES[di % TRAFFIC_CHEAT_CODES.length]] || VEHICLE_CHEATS['333'];
            vehicles.push(makeVehicleFromSpec(`drag_tr_${di}`, sp, laneOffsets[di % 3], 60 - di * 36, Math.PI, true));
          }
          setToast('Highway Drag Restarted!', p.name);
        } else if (cmd.kind === 'place_block') {
          const bkKind = (cmd.value as BlockKind) || 'block_concrete';
          if (blocks.length >= 120) blocks.shift();
          blocks.push(createSandboxBlockData(bkKind, p.x, p.y, p.z, p.rotY, blocks, nextElapsedMs));
          rgsBuildings = [
            ...buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs),
            ...sandboxBlocksToBuildings(blocks),
          ];
          cheatTriggeredBy.push(p.id);
        } else if (cmd.kind === 'remove_block') {
          if (blocks.length > 0) {
            blocks.pop();
            rgsBuildings = [
              ...buildCollisionBuildings(layout, destroyedSet, rgsProps, nextElapsedMs),
              ...sandboxBlocksToBuildings(blocks),
            ];
          }
        } else if (cmd.kind === 'start_race') {
          if (streetRace.status === 'idle' || streetRace.status === 'finished') {
            streetRace.status = 'countdown';
            streetRace.countdownSec = 3.2;
            streetRace.raceId += 1;
            streetRace.checkpointByPlayer = {};
            for (const rp of world.players) streetRace.checkpointByPlayer[rp.id] = 0;
            streetRace.aiRacers = spawnAiRaceOpponents(streetRace.checkpoints);
            streetRace.winnerName = null;
            streetRace.cooldownSec = 0;
            setToast('Street Race Starting in 3... 2... 1!', p.name);
            cheatTriggeredBy.push(p.id);
          }
        }
      }
    }

    if (inp.startRace && streetRace.status === 'idle' && streetRace.cooldownSec <= 0) {
      streetRace.status = 'countdown';
      streetRace.countdownSec = 3.2;
      streetRace.raceId += 1;
      streetRace.checkpointByPlayer = {};
      for (const rp of world.players) streetRace.checkpointByPlayer[rp.id] = 0;
      streetRace.aiRacers = spawnAiRaceOpponents(streetRace.checkpoints);
      streetRace.winnerName = null;
      setToast('Street Race Starting in 3... 2... 1!', p.name);
      cheatTriggeredBy.push(p.id);
    }

    // 2. Enter / Exit Vehicle OR Mount / Dismount Creature
    if (inp.toggleVehicle) {
      if (p.vehicleId || p.mountCreatureId) {
        detachPlayerFromVehicle(p);
      } else {
        let bestVeh: OpenWorldVehicle | null = null;
        let bestDist = Infinity;
        for (const veh of vehicles) {
          const maxSeats = veh.maxSeats ?? 2;
          const hasFreeSeat = !veh.driverId || (veh.passengerIds?.length ?? 0) < maxSeats - 1;
          if (!hasFreeSeat) continue;
          const allowedDist =
            veh.category === 'plane' || veh.category === 'helicopter' || veh.category === 'ufo' || veh.category === 'balloon' || veh.category === 'tank' || veh.category === 'truck' || veh.category === 'heavy_machinery'
              ? 5.5
              : 3.8;
          const dist = Math.hypot(veh.x - p.x, veh.z - p.z);
          if (dist < allowedDist && dist < bestDist) {
            bestDist = dist;
            bestVeh = veh;
          }
        }
        let bestCreature: WorldCreature | null = null;
        let bestCreatureDist = 3.8;
        for (const cr of creatures) {
          if (!cr.rideable || cr.riderId) continue;
          const dist = Math.hypot(cr.x - p.x, cr.z - p.z);
          if (dist < bestCreatureDist) {
            bestCreatureDist = dist;
            bestCreature = cr;
          }
        }

        if (bestCreature && (!bestVeh || bestCreatureDist <= bestDist)) {
          bestCreature.riderId = p.id;
          p.mountCreatureId = bestCreature.id;
          p.jetpackActive = false;
          setToast(`Mounted ${bestCreature.kind.toUpperCase()}`, p.name);
        } else if (bestVeh) {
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
    const activeMount = p.mountCreatureId ? creatures.find((c) => c.id === p.mountCreatureId) || null : null;
    const isDriverOfVeh = Boolean(activeVeh && activeVeh.driverId === p.id);

    if (activeVeh && isDriverOfVeh && inp.toggleHeadlights) {
      activeVeh.mods = { ...(activeVeh.mods ?? defaultVehicleMods()), headlightsOn: !activeVeh.mods?.headlightsOn };
    }

    const vehOccupants = activeVeh
      ? (activeVeh.driverId ? 1 : 0) + (activeVeh.passengerIds?.length ?? 0)
      : 0;
    const canFireFromVehicle = Boolean(activeVeh && (vehOccupants <= 1 ? isDriverOfVeh : !isDriverOfVeh));

    if (!activeVeh && !activeMount && typeof inp.cameraYaw === 'number') {
      p.rotY = lerpAngleShortest(p.rotY, inp.cameraYaw, 18 * dt);
    }

    if (inp.deployGloo && !activeVeh && !activeMount && p.glooCooldown <= 0) {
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
          bestPitch = Math.max(-0.55, Math.min(0.45, Math.atan2(other.y + 1.15 - originY, dist)));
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
          bestPitch = Math.max(-0.4, Math.min(0.35, Math.atan2(cop.y + 1.0 - originY, dist)));
        }
      }
      for (const c of creatures) {
        if (c.id === p.mountCreatureId) continue;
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
          bestPitch = Math.max(-0.55, Math.min(0.45, Math.atan2(c.y + 1.2 - originY, dist)));
        }
      }
      return { yaw: bestYaw, pitch: bestPitch };
    };

    const performFistMelee = () => {
      p.fireCooldown = 0.34;
      p.punchTimer = 0.28;
      for (const c of creatures) {
        if (Math.hypot(c.x - p.x, c.z - p.z) < 3.6) {
          c.hp -= 38;
          c.state = 'run';
          if (c.kind === 'trex' || c.kind === 'raptor' || c.kind === 'spinosaurus') {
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
      projectiles.push({
        id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
        ownerId: p.id,
        kind: 'grenade',
        damage: 90,
        x: p.x - Math.sin(yaw) * 1.1,
        y: p.y + 1.55,
        z: p.z - Math.cos(yaw) * 1.1,
        vx: -Math.sin(yaw) * 22,
        vy: 8.5,
        vz: -Math.cos(yaw) * 22,
        ttl: 1.5,
      });
    };

    const plantStickyBomb = () => {
      p.fireCooldown = 0.45;
      const yaw = typeof inp.cameraYaw === 'number' ? inp.cameraYaw : p.rotY;
      const px = p.x - Math.sin(yaw) * 2.8;
      const pz = p.z - Math.cos(yaw) * 2.8;
      let attachedType: StickyBomb['attachedType'] = 'ground';
      let targetId: string | undefined;
      let localX = 0;
      let localY = 0;
      let localZ = 0;

      for (const v of vehicles) {
        if (v.id === p.vehicleId) continue;
        if (Math.hypot(v.x - px, v.z - pz) < 3.4) {
          attachedType = 'vehicle';
          targetId = v.id;
          localX = 0;
          localY = 1.25;
          localZ = 0;
          break;
        }
      }
      if (attachedType === 'ground' && Math.hypot(world.train.x - px, world.train.z - pz) < 6.0) {
        attachedType = 'train';
        localY = 2.0;
      }
      if (stickyBombs.length >= MAX_STICKY_BOMBS) stickyBombs.shift();
      stickyBombs.push({
        id: Math.floor(world.elapsedMs * 10) + stickyBombs.length + 1,
        ownerId: p.id,
        x: px,
        y: Math.max(0.15, p.y + 0.25),
        z: pz,
        rotY: yaw,
        attachedType,
        targetId,
        localX,
        localY,
        localZ,
        ttl: 90,
      });
    };

    const fireWeaponProjectile = (weaponId: WeaponId, ox: number, oy: number, oz: number, baseYaw: number, basePitch: number) => {
      const wSpec = WEAPON_CATALOG.find((w) => w.id === weaponId) || WEAPON_CATALOG[1];
      p.fireCooldown = wSpec.cooldown;
      if (weaponId === 'stickybomb') {
        plantStickyBomb();
        return;
      }
      if (weaponId === 'grenade') {
        throwGrenade();
        return;
      }
      const assisted = computeAimAssistedVector(ox, oy, oz, baseYaw, basePitch, wSpec.range, inp.aiming ? 0.34 : 0.24);
      if (!activeVeh && !activeMount) p.rotY = assisted.yaw;

      if (weaponId === 'shotgun') {
        for (let pellet = -2; pellet <= 2; pellet++) {
          const spreadYaw = assisted.yaw + pellet * 0.055;
          projectiles.push({
            id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1 + pellet + 5,
            ownerId: p.id,
            kind: 'bullet',
            damage: 18,
            x: ox,
            y: oy,
            z: oz,
            vx: -Math.sin(spreadYaw) * 95,
            vy: Math.sin(assisted.pitch) * 95,
            vz: -Math.cos(spreadYaw) * 95,
            ttl: 0.55,
          });
        }
        return;
      }

      const isRpg = weaponId === 'rpg';
      const projSpeed = weaponId === 'sniper' ? 165 : isRpg ? 58 : 112;
      const cosP = Math.cos(assisted.pitch);
      projectiles.push({
        id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
        ownerId: p.id,
        kind: isRpg ? 'rpg' : 'bullet',
        damage: wSpec.damage,
        x: ox,
        y: oy,
        z: oz,
        vx: -Math.sin(assisted.yaw) * projSpeed * cosP,
        vy: Math.sin(assisted.pitch) * projSpeed,
        vz: -Math.cos(assisted.yaw) * projSpeed * cosP,
        ttl: isRpg ? 2.6 : weaponId === 'sniper' ? 1.8 : 1.2,
      });
    };

    // 3. Fire / Attack / Dragon Breath
    if (!activeVeh && !activeMount && inp.punch && p.fireCooldown <= 0) {
      performFistMelee();
    } else if (inp.throwGrenade && p.fireCooldown <= 0) {
      throwGrenade();
    } else if (inp.fire && p.fireCooldown <= 0) {
      if (activeMount?.kind === 'dragon') {
        p.fireCooldown = 0.25;
        const yaw = typeof inp.cameraYaw === 'number' ? inp.cameraYaw : activeMount.rotY;
        const spd = 48;
        projectiles.push({
          id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
          ownerId: p.id,
          kind: 'firebreath',
          damage: 65,
          x: activeMount.x - Math.sin(yaw) * 3.2,
          y: activeMount.y + 2.4,
          z: activeMount.z - Math.cos(yaw) * 3.2,
          vx: -Math.sin(yaw) * spd,
          vy: -2.0,
          vz: -Math.cos(yaw) * spd,
          ttl: 1.4,
        });
      } else if (activeVeh && canFireFromVehicle) {
        if (activeVeh.canDropMissiles) {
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
        } else {
          const vehWeapon: WeaponId = p.weapon === 'fists' ? 'pistol' : p.weapon;
          const baseYaw = typeof inp.cameraYaw === 'number' ? inp.cameraYaw : activeVeh.rotY;
          const basePitch = Math.max(-0.55, Math.min(0.4, (0.22 - (inp.cameraPitch ?? 0.22)) * 0.9));
          fireWeaponProjectile(vehWeapon, activeVeh.x - Math.sin(baseYaw) * 1.9, activeVeh.y + 1.65, activeVeh.z - Math.cos(baseYaw) * 1.9, baseYaw, basePitch);
        }
      } else if (!activeVeh) {
        if (p.weapon === 'fists') {
          performFistMelee();
        } else {
          if (typeof inp.cameraYaw === 'number') p.rotY = inp.cameraYaw;
          const basePitch = Math.max(-0.45, Math.min(0.45, (0.22 - (inp.cameraPitch ?? 0.22)) * 0.9));
          fireWeaponProjectile(p.weapon, p.x - Math.sin(p.rotY) * 1.0, p.y + 1.38, p.z - Math.cos(p.rotY) * 1.0, p.rotY, basePitch);
        }
      }
    }

    // 4. Vehicle / Mounted Creature / On-Foot Physics
    const cp = inp.clientPose;
    const canAdoptGuestPose =
      p.kind !== 'host' &&
      p.kind !== 'bot' &&
      Boolean(cp) &&
      !inp.toggleVehicle &&
      !inp.command &&
      cp!.vehicleId === p.vehicleId &&
      (cp!.mountCreatureId ?? null) === (p.mountCreatureId ?? null) &&
      Number.isFinite(cp!.x) &&
      Number.isFinite(cp!.y) &&
      Number.isFinite(cp!.z) &&
      Number.isFinite(cp!.rotY) &&
      Number.isFinite(cp!.speed);

    if (activeMount) {
      if (canAdoptGuestPose && cp && Math.hypot(cp.x - activeMount.x, cp.z - activeMount.z) < 40) {
        activeMount.x = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, cp.x));
        activeMount.y = Math.max(0, Math.min(90, cp.y));
        activeMount.z = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, cp.z));
        activeMount.rotY = cp.rotY;
      } else {
        const topMountSpd = activeMount.kind === 'dragon' ? (inp.boost ? 28 : 19) : activeMount.kind === 'raptor' || activeMount.kind === 'horse' ? (inp.boost ? 18 : 12) : 10;
        const targetSpd = inp.forward * topMountSpd;
        activeMount.speed += (targetSpd - activeMount.speed) * Math.min(1, dt * 8);
        activeMount.rotY -= inp.turn * 2.1 * dt;
        const nx = activeMount.x - Math.sin(activeMount.rotY) * activeMount.speed * dt;
        const nz = activeMount.z - Math.cos(activeMount.rotY) * activeMount.speed * dt;
        const col = resolveBuildingCollision(nx, activeMount.y, nz, 1.4, rgsBuildings, glooWalls);
        activeMount.x = col.x;
        activeMount.z = col.z;
        if (activeMount.canFly) {
          const climb = inp.boost ? 14 : inp.descend ? -14 : 0;
          activeMount.y = Math.max(0, Math.min(82, activeMount.y + climb * dt));
        } else {
          const rmp = resolveRampInteraction(activeMount.x, activeMount.y, activeMount.z, 1.4, allRamps);
          activeMount.y = rmp.height;
        }
        activeMount.state = Math.abs(activeMount.speed) > 1.5 ? 'run' : 'idle';
      }
      p.x = activeMount.x;
      p.y = activeMount.y + 1.4;
      p.z = activeMount.z;
      p.rotY = activeMount.rotY;
      p.speed = activeMount.speed;
    } else if (activeVeh && isDriverOfVeh) {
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
        if (typeof cp.steerAngle === 'number' && Number.isFinite(cp.steerAngle)) veh.steerAngle = cp.steerAngle;
        if (typeof cp.turretYaw === 'number' && Number.isFinite(cp.turretYaw)) veh.turretYaw = cp.turretYaw;
      } else if (veh.category === 'plane') {
        const targetThrottle = inp.forward > 0.05 ? 1 : inp.forward < -0.05 ? -0.4 : 0.22;
        const maxSpd = inp.boost ? veh.boostSpeed : veh.maxSpeed;
        veh.speed += targetThrottle * veh.accel * dt;
        veh.speed = Math.max(0, Math.min(maxSpd, veh.speed));

        const canLift = veh.speed > 16;
        const climbInput = inp.boost ? 1 : inp.descend ? -1 : 0;
        const targetVy = canLift ? climbInput * 18 + (veh.y < 1.5 && inp.forward > 0.3 ? 5 : 0) : -9;
        veh.vy += (targetVy - veh.vy) * Math.min(1, dt * 4.5);
        veh.y = Math.max(0, Math.min(95, veh.y + veh.vy * dt));

        veh.rotY -= inp.turn * veh.turnRate * dt;
        const nextX = veh.x - Math.sin(veh.rotY) * veh.speed * dt;
        const nextZ = veh.z - Math.cos(veh.rotY) * veh.speed * dt;
        const col = resolveBuildingCollision(nextX, veh.y, nextZ, 3.0, rgsBuildings, glooWalls);
        veh.x = col.x;
        veh.z = col.z;
        if (col.hit) veh.speed *= 0.25;

        veh.pitch += (Math.max(-0.35, Math.min(0.42, veh.vy * 0.02)) - veh.pitch) * Math.min(1, dt * 6);
        veh.roll += (-inp.turn * (veh.y > 1.5 ? 0.48 : 0.08) - veh.roll) * Math.min(1, dt * 6);
        veh.steerAngle = (veh.steerAngle ?? 0) + (-inp.turn * 0.38 - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8);
      } else if (veh.canFly) {
        const targetClimb = inp.boost ? 20 : inp.descend ? -16 : 0;
        veh.vy += (targetClimb - veh.vy) * Math.min(1, dt * 5.0);
        veh.y = Math.max(0, Math.min(82, veh.y + veh.vy * dt));

        const maxFly = inp.boost ? veh.boostSpeed : veh.maxSpeed;
        if (Math.abs(inp.forward) > 0.05) veh.speed += inp.forward * veh.accel * dt;
        else veh.speed *= Math.max(0, 1 - dt * 2.4);
        veh.speed = Math.max(-14, Math.min(maxFly, veh.speed));
        veh.rotY -= inp.turn * veh.turnRate * dt;

        const nextX = veh.x - Math.sin(veh.rotY) * veh.speed * dt;
        const nextZ = veh.z - Math.cos(veh.rotY) * veh.speed * dt;
        const col = resolveBuildingCollision(nextX, veh.y, nextZ, 2.6, rgsBuildings, glooWalls);
        veh.x = col.x;
        veh.z = col.z;
        if (col.hit) veh.speed *= -0.25;

        veh.pitch += (-Math.max(-0.26, Math.min(0.26, veh.speed * 0.008)) - veh.pitch) * Math.min(1, dt * 6);
        veh.roll += (-inp.turn * 0.32 - veh.roll) * Math.min(1, dt * 6);
        veh.steerAngle = 0;
      } else {
        const inWater = isInWaterZone(veh.x, veh.z);
        const boatSpeedMul = veh.category === 'boat' ? (inWater ? 1.05 : 0.25) : (inWater ? 0.42 : 1.0);
        const topSpeed = (inp.boost ? veh.boostSpeed : veh.maxSpeed) * boatSpeedMul;
        const brakeHold = veh.brakeHoldSec ?? 0;
        const drifting = Boolean(inp.handbrake && Math.abs(veh.speed) > 6 && veh.category !== 'boat');
        veh.isDrifting = drifting;

        if (inp.forward > 0.05 && !drifting) {
          veh.brakeHoldSec = 0;
          if (veh.speed < -0.5) veh.speed = Math.min(0, veh.speed + veh.accel * 2.2 * dt);
          else veh.speed += inp.forward * veh.accel * (inp.boost ? 1.25 : 1.0) * dt;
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
          veh.speed *= Math.max(0, 1 - dt * (drifting ? 1.6 : 3.2));
          if (Math.abs(veh.speed) < 0.2) veh.speed = 0;
        }
        veh.speed = Math.max(-12, Math.min(topSpeed, veh.speed));

        for (const pr of rgsProps) {
          if (pr.kind === 'boostpad' && Math.hypot(pr.x - veh.x, pr.z - veh.z) < 4.0) {
            veh.speed = Math.max(veh.speed, veh.boostSpeed * 1.05);
          }
        }

        const targetSteer = -inp.turn * (drifting ? 0.62 : 0.44);
        veh.steerAngle = (veh.steerAngle ?? 0) + (targetSteer - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8.5);

        const absSpd = Math.abs(veh.speed);
        if (absSpd > 0.4) {
          const dirSign = veh.speed >= 0 ? 1 : -1;
          const speedRatio = Math.min(1, absSpd / 14);
          const highSpeedDamp = 1 - Math.min(0.28, Math.max(0, absSpd - 22) / 90);
          const turnFactor = (0.52 + speedRatio * 0.48) * highSpeedDamp * (drifting ? 1.48 : 1.0);
          const deltaRot = inp.turn * veh.turnRate * turnFactor * dt * dirSign;
          veh.rotY -= deltaRot;
          if (veh.category === 'tank' && Math.abs(inp.turretTurn ?? 0) < 0.05) {
            veh.turretYaw = (veh.turretYaw ?? veh.rotY) - deltaRot;
          }
        } else if (veh.category === 'tank' && Math.abs(inp.turn) > 0.1) {
          const deltaRot = inp.turn * 1.35 * dt;
          veh.rotY -= deltaRot;
          if (Math.abs(inp.turretTurn ?? 0) < 0.05) veh.turretYaw = (veh.turretYaw ?? veh.rotY) - deltaRot;
        }

        const prevRamp = getRampHeight(veh.x, veh.z, allRamps);
        if (Math.abs(veh.knockSpin ?? 0) > 0.02) {
          veh.rotY += (veh.knockSpin ?? 0) * dt;
          veh.knockSpin = (veh.knockSpin ?? 0) * Math.exp(-5.0 * dt);
        } else {
          veh.knockSpin = 0;
        }
        const kvx = veh.knockVx ?? 0;
        const kvz = veh.knockVz ?? 0;
        if (Math.abs(kvx) > 0.05 || Math.abs(kvz) > 0.05) {
          const damp = Math.exp(-3.4 * dt);
          veh.knockVx = kvx * damp;
          veh.knockVz = kvz * damp;
        } else {
          veh.knockVx = 0;
          veh.knockVz = 0;
        }
        const nextX = veh.x + (-Math.sin(veh.rotY) * veh.speed + kvx) * dt;
        const nextZ = veh.z + (-Math.cos(veh.rotY) * veh.speed + kvz) * dt;
        const colRadius =
          veh.category === 'superbike' || veh.category === 'cruiser' || veh.category === 'scooter' || veh.category === 'cycle'
            ? 0.9
            : veh.category === 'monster' || veh.category === 'tank' || veh.category === 'truck' || veh.category === 'heavy_machinery'
            ? 2.25
            : 1.75;

        const col = resolveBuildingCollision(nextX, veh.y, nextZ, colRadius, rgsBuildings, glooWalls);
        const rampRes = resolveRampInteraction(col.x, veh.y, col.z, colRadius, allRamps, veh.x, veh.z);
        veh.x = rampRes.x;
        veh.z = rampRes.z;

        const isBike = veh.category === 'superbike' || veh.category === 'cruiser' || veh.category === 'scooter' || veh.category === 'cycle';
        if (col.hit || rampRes.hitWall) {
          if (absSpd > 28 && isBike && !col.hitBorder) {
            // High-speed motorcycle crash ejects rider in ragdoll!
            detachPlayerFromVehicle(p);
            p.ragdollTimer = 1.65;
            p.vy = 6.5;
            applyDamageToPlayer(p, Math.round((absSpd - 22) * 0.8));
            setToast('Crash! Ejected from Bike!', p.name);
            veh.speed *= -0.15;
            return p;
          }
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
        const groundFloor = veh.category === 'boat' && inWater ? Math.max(ramp.height, 0.05) : ramp.height;
        const onGround = veh.y <= groundFloor + 0.08;
        if (veh.y <= groundFloor) {
          veh.y = groundFloor;
          veh.vy = 0;
        }

        if (veh.y > 2.6 && !onGround) p.stuntScore += Math.round(dt * 45);

        const doingWheelie =
          veh.canWheelie &&
          onGround &&
          veh.speed > 6 &&
          Boolean(inp.wheelie || (inp.boost && inp.forward > 0.5 && inp.descend));
        const doingStoppie = isBike && onGround && veh.speed > 7 && inp.forward < -0.25;

        if (doingWheelie || doingStoppie) p.stuntScore += Math.round(dt * 35);

        const targetPitch = doingWheelie
          ? 0.46
          : doingStoppie
          ? -0.36
          : !onGround
          ? Math.max(-0.35, Math.min(0.42, veh.vy * 0.025))
          : ramp.height > 0.1
          ? ramp.slope
          : inp.forward < -0.1 && veh.speed > 2
          ? -0.05
          : 0;
        const targetRoll = isBike
          ? -inp.turn * Math.min(0.42, Math.abs(veh.speed) * 0.014)
          : -inp.turn * Math.min(0.09, Math.abs(veh.speed) * (drifting ? 0.004 : 0.002));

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
        const sprinting = Boolean(inp.boost && p.stamina > 2 && Math.hypot(inp.forward, inp.turn) > 0.25);
        if (sprinting && !p.hasJetpack) p.stamina = Math.max(0, p.stamina - 16 * dt);
        else p.stamina = Math.min(100, p.stamina + 22 * dt);

        const maxWalkSpeed = sprinting ? 9.6 : 5.6;
        let moveX = 0;
        let moveZ = 0;

        if ((p.ragdollTimer ?? 0) > 0) {
          p.speed *= Math.max(0, 1 - dt * 2.8);
          moveX = -Math.sin(p.rotY);
          moveZ = -Math.cos(p.rotY);
        } else if (typeof inp.cameraYaw === 'number') {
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
            p.rotY = lerpAngleShortest(p.rotY, inp.cameraYaw, 18 * dt);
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
          if (inp.jump && (p.ragdollTimer ?? 0) <= 0 && p.y <= floor.height + 0.16) {
            p.vy = modifiers.superJumpLevel === 2 ? 30 : modifiers.superJumpLevel === 1 ? 19 : 10.8;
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

    // Swimming Pool (House 1) & Waterfront Water Buoyancy
    const inPool = !activeVeh && !activeMount && isInHouse1Pool(p.x, p.y, p.z);
    const inShallowWater = !activeVeh && !activeMount && p.y < 1.3 && isInWaterZone(p.x, p.z);
    p.isSwimming = inPool || inShallowWater;
    if (p.isSwimming && p.y < 0.35) {
      p.y = 0.35;
      p.vy = Math.max(0, p.vy);
    }

    // Track Big Ramp Jump Distance (Course 4 & Stunt Ramps)
    if (activeVeh && isDriverOfVeh) {
      if (activeVeh.y > 4.2 && activeVeh.vy > 1) {
        p.lastJumpDistM = Math.max(p.lastJumpDistM ?? 0, Math.round(activeVeh.y * 2.2 + Math.abs(activeVeh.speed) * 0.65));
        p.bestJumpDistM = Math.max(p.bestJumpDistM ?? 0, p.lastJumpDistM);
      }
    }

    // House 1 Entry Clears Wanted Stars + Bed/Hospital Healing
    const insideHouse1 = p.x > -9.5 && p.x < 5.5 && p.z > -11.0 && p.z < -0.1 && p.y < 4.2;
    if (insideHouse1 && p.wantedStars > 0) {
      p.wantedStars = 0;
      p.wantedEscapeTimer = 0;
      setToast('Safehouse Entered — Police Wanted Cleared!', p.name);
    }

    const nearBed = Math.hypot(p.x - OWN_HOUSE_BED_POS.x, p.z - OWN_HOUSE_BED_POS.z) < 3.4;
    const nearHospital = Math.hypot(p.x - -42, p.z - -42) < 22;
    if (!p.infinityHealth && p.health < 100 && p.health > 0) {
      if (nearBed) p.health = Math.min(100, p.health + 18 * dt);
      else if (nearHospital) p.health = Math.min(100, p.health + 22 * dt);
      else if (p.wantedStars === 0) p.health = Math.min(100, p.health + 3.5 * dt);
    }

    for (const s of stars) {
      if (!s.active) continue;
      if (Math.hypot(s.x - p.x, s.z - p.z) < (p.vehicleId ? 4.2 : 2.4) && Math.abs(s.y - (p.y + 1.2)) < 4.2) {
        s.active = false;
        p.stars += 1;
        p.stuntScore += 100;
        p.cash += 100;
        p.health = Math.min(100, p.health + 12);
        starCollectedBy.push(p.id);
      }
    }

    for (const sr of stuntRings) {
      if (sr.cooldownSec > 0) continue;
      if (Math.hypot(sr.x - p.x, sr.z - p.z) < sr.radius + 1.5 && Math.abs(sr.y - (p.y + 1.2)) < sr.radius + 2.2) {
        sr.cooldownSec = 20;
        p.cash += 150;
        p.stuntScore += 200;
        p.stars += 1;
        starCollectedBy.push(p.id);
        setToast('Stunt Ring Cleared! +৳150', p.name);
      }
    }

    if (streetRace.status === 'idle' && streetRace.cooldownSec <= 0) {
      if (Math.hypot(RACE_START_POS.x - p.x, RACE_START_POS.z - p.z) < 5.5 && p.vehicleId) {
        streetRace.status = 'countdown';
        streetRace.countdownSec = 3.2;
        streetRace.raceId += 1;
        streetRace.checkpointByPlayer = {};
        for (const rp of world.players) streetRace.checkpointByPlayer[rp.id] = 0;
        streetRace.aiRacers = spawnAiRaceOpponents(streetRace.checkpoints);
        streetRace.winnerName = null;
        setToast('Street Race Countdown Started!', p.name);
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

    for (let ci = lootChests.length - 1; ci >= 0; ci--) {
      const ch = lootChests[ci];
      if (ch.y > 3.2) continue;
      if (Math.hypot(ch.x - p.x, ch.z - p.z) < (p.vehicleId ? 4.2 : 2.8)) {
        const prefix = ch.isAirdrop ? 'Airdrop Loot' : 'Chest Loot';
        if (ch.reward === 'ak47' || ch.reward === 'rpg' || ch.reward === 'sniper' || ch.reward === 'minigun') {
          if (!p.unlockedWeapons.includes(ch.reward)) p.unlockedWeapons.push(ch.reward);
          p.weapon = ch.reward;
          setToast(`${prefix}: ${ch.reward.toUpperCase()}!`, p.name);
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

  // Update AI Street Race Opponents
  if (streetRace.status === 'active') {
    for (const ai of streetRace.aiRacers) {
      if (ai.finished) continue;
      const targetCp = streetRace.checkpoints[ai.cpIndex];
      if (!targetCp) continue;
      const dx = targetCp.x - ai.x;
      const dz = targetCp.z - ai.z;
      const dist = Math.hypot(dx, dz);
      const desired = Math.atan2(-dx, -dz);
      ai.rotY = lerpAngleShortest(ai.rotY, desired, 3.2 * dt);
      const targetSpd = dist < 16 ? 24 : 33;
      ai.speed += (targetSpd - ai.speed) * Math.min(1, dt * 3);
      ai.x -= Math.sin(ai.rotY) * ai.speed * dt;
      ai.z -= Math.cos(ai.rotY) * ai.speed * dt;
      if (dist < 7.5) {
        ai.cpIndex += 1;
        if (ai.cpIndex >= streetRace.checkpoints.length) {
          ai.finished = true;
          if (!streetRace.winnerName) {
            streetRace.status = 'finished';
            streetRace.winnerName = ai.name;
            streetRace.cooldownSec = 8;
            setToast(`${ai.name} won the Street Race!`, ai.name);
          }
        }
      }
    }
  }

  // Update Sticky Bombs attached to moving targets
  for (const sb of stickyBombs) {
    if (sb.attachedType === 'vehicle' && sb.targetId) {
      const v = vehicles.find((veh) => veh.id === sb.targetId);
      if (v) {
        sb.x = v.x + sb.localX;
        sb.y = v.y + sb.localY;
        sb.z = v.z + sb.localZ;
      }
    } else if (sb.attachedType === 'train') {
      sb.x = world.train.x;
      sb.y = 2.1;
      sb.z = world.train.z;
    }
  }

  // Vehicle-to-Vehicle Collisions (Momentum Transfer, Mass-Weighted Knockback & Launch!)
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
        const mA = getVehicleMass(a);
        const mB = getVehicleMass(b);
        const invMassSum = 1 / mA + 1 / mB;

        const aCrush = a.category === 'monster' && b.category !== 'monster' && b.category !== 'tank' && Math.abs(a.speed) > 8;
        const bCrush = b.category === 'monster' && a.category !== 'monster' && a.category !== 'tank' && Math.abs(b.speed) > 8;
        if (aCrush) {
          b.hp = Math.max(0, b.hp - 55);
          b.vy = Math.max(b.vy, 7.2);
          b.knockVx = (b.knockVx ?? 0) + nx * Math.max(14, Math.abs(a.speed) * 0.85);
          b.knockVz = (b.knockVz ?? 0) + nz * Math.max(14, Math.abs(a.speed) * 0.85);
          b.knockSpin = (b.knockSpin ?? 0) + 4.5;
          continue;
        }
        if (bCrush) {
          a.hp = Math.max(0, a.hp - 55);
          a.vy = Math.max(a.vy, 7.2);
          a.knockVx = (a.knockVx ?? 0) - nx * Math.max(14, Math.abs(b.speed) * 0.85);
          a.knockVz = (a.knockVz ?? 0) - nz * Math.max(14, Math.abs(b.speed) * 0.85);
          a.knockSpin = (a.knockSpin ?? 0) - 4.5;
          continue;
        }

        // Separate overlapping vehicles proportionally to inverse mass
        a.x = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, a.x - nx * overlap * ((1 / mA) / invMassSum)));
        a.z = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, a.z - nz * overlap * ((1 / mA) / invMassSum)));
        b.x = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, b.x + nx * overlap * ((1 / mB) / invMassSum)));
        b.z = Math.max(-WORLD_BORDER + 2, Math.min(WORLD_BORDER - 2, b.z + nz * overlap * ((1 / mB) / invMassSum)));

        const vax = -Math.sin(a.rotY) * a.speed + (a.knockVx ?? 0);
        const vaz = -Math.cos(a.rotY) * a.speed + (a.knockVz ?? 0);
        const vbx = -Math.sin(b.rotY) * b.speed + (b.knockVx ?? 0);
        const vbz = -Math.cos(b.rotY) * b.speed + (b.knockVz ?? 0);
        const rvn = (vbx - vax) * nx + (vbz - vaz) * nz;

        if (rvn < -0.5) {
          const restitution = 0.58;
          const jImpulse = -(1 + restitution) * rvn / invMassSum;
          const dvA = jImpulse / mA;
          const dvB = jImpulse / mB;

          a.knockVx = (a.knockVx ?? 0) - nx * dvA;
          a.knockVz = (a.knockVz ?? 0) - nz * dvA;
          b.knockVx = (b.knockVx ?? 0) + nx * dvB;
          b.knockVz = (b.knockVz ?? 0) + nz * dvB;

          const impactSpd = -rvn;
          if (impactSpd > 11) {
            // Launch & spin vehicles on hard impacts so lighter cars fly away realistically!
            const crossSpin = Math.sign(nx * (vaz - vbz) - nz * (vax - vbx)) || 1;
            a.knockSpin = (a.knockSpin ?? 0) - crossSpin * Math.min(5.5, dvA * 0.14);
            b.knockSpin = (b.knockSpin ?? 0) + crossSpin * Math.min(5.5, dvB * 0.14);
            if (dvA > 10) a.vy = Math.max(a.vy, Math.min(7.5, dvA * 0.22));
            if (dvB > 10) b.vy = Math.max(b.vy, Math.min(7.5, dvB * 0.22));
          }
          if (impactSpd > 14) {
            const dmg = Math.round((impactSpd - 12) * 0.9);
            a.hp = Math.max(0, a.hp - Math.round(dmg * (mB / (mA + mB))));
            b.hp = Math.max(0, b.hp - Math.round(dmg * (mA / (mA + mB))));
          }
          a.speed *= 0.45;
          b.speed *= 0.45;
        }
      }
    }
  }

  // On-Foot Player vs Vehicle Collisions (fast vehicles knock down & ragdoll players!)
  for (const p of players) {
    if (p.vehicleId || p.mountCreatureId || (p.wastedTimer && p.wastedTimer > 0)) continue;
    for (const v of vehicles) {
      if (Math.abs(p.y - v.y) > 2.4) continue;
      const minDist = getVehicleRadius(v) + 0.55;
      const dx = p.x - v.x;
      const dz = p.z - v.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < minDist * minDist) {
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const nz = dz / d;
        const push = minDist - d;
        p.x = Math.max(-WORLD_BORDER + 1, Math.min(WORLD_BORDER - 1, p.x + nx * push));
        p.z = Math.max(-WORLD_BORDER + 1, Math.min(WORLD_BORDER - 1, p.z + nz * push));
        const vehSpd = Math.hypot(-Math.sin(v.rotY) * v.speed + (v.knockVx ?? 0), -Math.cos(v.rotY) * v.speed + (v.knockVz ?? 0));
        if (vehSpd > 9 && (p.ragdollTimer ?? 0) <= 0) {
          p.ragdollTimer = 1.15;
          p.vy = Math.max(p.vy, Math.min(7.5, vehSpd * 0.28));
          p.x = Math.max(-WORLD_BORDER + 1, Math.min(WORLD_BORDER - 1, p.x + nx * Math.min(4.2, vehSpd * 0.14)));
          p.z = Math.max(-WORLD_BORDER + 1, Math.min(WORLD_BORDER - 1, p.z + nz * Math.min(4.2, vehSpd * 0.14)));
          applyDamageToPlayer(p, Math.min(35, Math.round((vehSpd - 8) * 1.1)));
        }
      }
    }
  }

  for (const p of players) {
    if (p.vehicleId) {
      const veh = vehicles.find((v) => v.id === p.vehicleId);
      if (veh) {
        p.x = veh.x;
        p.y = veh.y;
        p.z = veh.z;
        p.rotY = veh.rotY;
        p.speed = veh.speed;
        p.seatIndex = veh.driverId === p.id ? 0 : Math.max(1, (veh.passengerIds || []).indexOf(p.id) + 1);
      } else {
        p.vehicleId = null;
        p.seatIndex = 0;
      }
    }
  }

  // 6. Explosions, Destructible RGS Props, Explosive Tanks/Petrol Pumps, Projectiles
  const triggerExplosion = (x: number, y: number, z: number, ownerId: string, isMissile = false) => {
    explosionTriggered = true;
    explosions.push({ id: Math.floor(world.elapsedMs * 10) + explosions.length + 1, x, y, z, age: 0 });
    const shooter = players.find((p) => p.id === ownerId);
    const blastRadius = isMissile ? 16 : 12.5;

    for (const gw of glooWalls) {
      if (Math.hypot(gw.x - x, gw.z - z) < blastRadius) gw.hp -= 120;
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
        if (c.kind === 'trex' || c.kind === 'raptor' || c.kind === 'spinosaurus') {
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
    for (let ri = rgsProps.length - 1; ri >= 0; ri--) {
      const pr = rgsProps[ri];
      if (Math.hypot(pr.x - x, pr.z - z) < blastRadius) {
        rgsProps.splice(ri, 1);
        if (shooter) pushHit(shooter.id, 'rgs');
      }
    }
    for (const b of layout.buildings) {
      if (destroyedSet.has(b.id)) continue;
      if (
        b.isMansion ||
        b.isHouse2 ||
        b.isHouse3 ||
        b.isStore ||
        b.isHospital ||
        b.isPoliceStation ||
        b.isAirportTower ||
        b.isAirportTerminal ||
        b.isHangar ||
        b.isShowroom ||
        b.isPetrolPump ||
        b.isMilitaryBase ||
        b.isRailwayStation
      ) {
        continue;
      }
      if (Math.abs(b.x - x) < b.w / 2 + (isMissile ? 8.5 : 6.5) && Math.abs(b.z - z) < b.d / 2 + (isMissile ? 8.5 : 6.5)) {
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

  for (const det of pendingStickyDetonations) {
    triggerExplosion(det.x, det.y, det.z, det.ownerId, true);
  }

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

    if (!hitSomething && pr.kind !== 'grenade') {
      for (let ei = explosiveProps.length - 1; ei >= 0; ei--) {
        const ep = explosiveProps[ei];
        if (ep.hp <= 0) continue;
        if (Math.hypot(ep.x - pr.x, ep.z - pr.z) < 1.6 && pr.y < ep.y + 2.4) {
          ep.hp -= pr.damage ?? 25;
          hitSomething = true;
          if (ep.hp <= 0) {
            triggerExplosion(ep.x, ep.y + 0.8, ep.z, pr.ownerId, true);
            if (ep.kind === 'petrol_pump') ep.respawnTimer = 25;
            else explosiveProps.splice(ei, 1);
          }
          break;
        }
      }
    }

    if (!hitSomething) {
      for (const gw of glooWalls) {
        if (gw.hp <= 0 || pr.y > gw.y + 2.8) continue;
        const dx = pr.x - gw.x;
        const dz = pr.z - gw.z;
        const cos = Math.cos(-gw.rotY);
        const sin = Math.sin(-gw.rotY);
        if (Math.abs(dx * cos - dz * sin) < 2.55 && Math.abs(dx * sin + dz * cos) < 0.65) {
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
      for (let ri = rgsProps.length - 1; ri >= 0; ri--) {
        const rp = rgsProps[ri];
        if (Math.hypot(rp.x - pr.x, rp.z - pr.z) < 3.2 && pr.y >= (rp.y ?? 0) && pr.y <= (rp.y ?? 0) + 8) {
          rp.hp = (rp.hp ?? 100) - (pr.damage ?? 28);
          hitSomething = true;
          if (rp.hp <= 0) {
            explosions.push({ id: Math.floor(world.elapsedMs * 10) + explosions.length + 1, x: rp.x, y: (rp.y ?? 0) + 1.2, z: rp.z, age: 0 });
            rgsProps.splice(ri, 1);
            const shooter = players.find((p) => p.id === pr.ownerId);
            if (shooter) pushHit(shooter.id, 'rgs');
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
        if (Math.hypot(pl.x - pr.x, pl.z - pr.z) < hitR && pr.y >= pl.y - 0.6 && pr.y <= pl.y + 2.5) {
          applyDamageToPlayer(pl, pr.damage ?? (pr.kind === 'missile' ? 90 : pr.kind === 'rpg' ? 75 : 18));
          hitSomething = true;
          if (shooter) {
            shooter.stuntScore += 60;
            pushHit(shooter.id, 'player');
          }
          break;
        }
      }
    }

    if (!hitSomething && pr.kind !== 'grenade') {
      for (const cop of policeUnits) {
        if (Math.hypot(cop.x - pr.x, cop.z - pr.z) < 2.4 && Math.abs(pr.y - (cop.y + 1.1)) < 2.8) {
          cop.hp -= pr.kind === 'missile' ? 140 : pr.kind === 'rpg' ? 110 : (pr.damage ?? 22);
          hitSomething = true;
          const shooter = players.find((p) => p.id === pr.ownerId);
          if (shooter) pushHit(shooter.id, 'police');
          break;
        }
      }
    }

    if (!hitSomething && pr.kind !== 'grenade') {
      for (const v of vehicles) {
        const shooter = players.find((p) => p.id === pr.ownerId);
        if (shooter?.vehicleId === v.id) continue;
        if (Math.hypot(v.x - pr.x, v.z - pr.z) < getVehicleRadius(v) && pr.y >= v.y - 0.5 && pr.y <= v.y + 2.8) {
          v.hp = Math.max(0, v.hp - (pr.damage ?? 22));
          hitSomething = true;
          if (shooter) pushHit(shooter.id, 'vehicle');
          break;
        }
      }
    }

    if (!hitSomething && pr.kind !== 'grenade') {
      for (const c of creatures) {
        const hitR = c.kind === 'trex' || c.kind === 'spinosaurus' || c.kind === 'dragon' ? 3.2 : 1.55;
        if (Math.hypot(c.x - pr.x, c.z - pr.z) < hitR && Math.abs(pr.y - (c.y + 1.2)) < 4.5) {
          c.hp -= pr.kind === 'missile' ? 180 : pr.kind === 'rpg' ? 140 : (pr.damage ?? 28);
          c.state = 'run';
          if (c.kind === 'trex' || c.kind === 'raptor' || c.kind === 'spinosaurus') {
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
      if (pr.kind === 'rpg' || pr.kind === 'missile' || pr.kind === 'grenade' || pr.kind === 'firebreath') {
        triggerExplosion(pr.x, Math.max(0.5, pr.y), pr.z, pr.ownerId, pr.kind === 'missile');
      }
      projectiles.splice(i, 1);
    }
  }

  // Handle Destroyed Vehicles
  for (let vi = vehicles.length - 1; vi >= 0; vi--) {
    const v = vehicles[vi];
    if (v.hp <= 0) {
      explosions.push({ id: Math.floor(world.elapsedMs * 10) + explosions.length + 1, x: v.x, y: v.y + 0.8, z: v.z, age: 0 });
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

  // Dynamic NPC Count (12345 More NPCs) + Zombie Horde (2030)
  const targetNpcCount = modifiers.extraNpcs ? 14 : 8;
  const activeNpcCount = creatures.filter((c) => c.kind === 'npc').length;
  if (activeNpcCount < targetNpcCount && creatures.length < MAX_CREATURES) {
    const sp = SIDEWALK_SPOTS[activeNpcCount % SIDEWALK_SPOTS.length];
    creatures.push({
      id: `npc_dyn_${Math.floor(world.elapsedMs)}_${activeNpcCount}`,
      kind: 'npc',
      x: sp.x + (activeNpcCount % 3),
      y: 0,
      z: sp.z + (activeNpcCount % 3),
      rotY: sp.yaw,
      speed: 2.35,
      hp: 75,
      maxHp: 75,
      homeX: sp.x,
      homeZ: sp.z,
      wanderAngle: 0,
      patrolLeg: activeNpcCount % 2,
      pauseTimer: 0,
      state: 'walk',
      variant: activeNpcCount % 4,
    });
  }

  const activeZombies = creatures.filter((c) => c.kind === 'zombie').length;
  if (modifiers.zombieMode && activeZombies < 8 && creatures.length < MAX_CREATURES && players.length > 0) {
    const target = players[activeZombies % players.length];
    const ang = activeZombies * 1.1 + nextElapsedMs * 0.001;
    creatures.push({
      id: `zombie_${Math.floor(world.elapsedMs)}_${activeZombies}`,
      kind: 'zombie',
      x: Math.max(-WORLD_BORDER + 10, Math.min(WORLD_BORDER - 10, target.x + Math.cos(ang) * 32)),
      y: 0,
      z: Math.max(-WORLD_BORDER + 10, Math.min(WORLD_BORDER - 10, target.z + Math.sin(ang) * 32)),
      rotY: 0,
      speed: 5.2,
      hp: 95,
      maxHp: 95,
      homeX: 0,
      homeZ: 0,
      wanderAngle: 0,
      state: 'run',
      variant: activeZombies % 3,
    });
  } else if (!modifiers.zombieMode && activeZombies > 0) {
    for (let zi = creatures.length - 1; zi >= 0; zi--) {
      if (creatures[zi].kind === 'zombie') creatures.splice(zi, 1);
    }
  }

  // 7. Update Creatures: Mounted Skip, Dance (`npdance`), Zombie Chase, Military Soldiers, Dinos & Reacting NPCs
  const anyGunfireNearby = projectiles.length > 0;
  const isNpDance = modifiers.npdanceUntilMs > nextElapsedMs;

  const killsThisTick = { zombies: 0, dinos: 0 };

  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i];
    if (c.riderId) continue;

    if (c.aggroTimer && c.aggroTimer > 0) {
      c.aggroTimer = Math.max(0, c.aggroTimer - dt);
      if (c.aggroTimer <= 0) c.aggroTargetId = null;
    }

    if (c.hp <= 0) {
      if (c.kind === 'zombie') {
        killsThisTick.zombies += 1;
        creatures.splice(i, 1);
        continue;
      } else if (c.kind === 'raptor' || c.kind === 'trex' || c.kind === 'spinosaurus') {
        killsThisTick.dinos += 1;
        if (c.id.startsWith('m_dino_') || c.id.startsWith('godzilla_')) {
          creatures.splice(i, 1);
          continue;
        }
        c.hp = c.maxHp;
        c.x = c.homeX;
        c.z = c.homeZ;
        c.aggroTargetId = null;
        c.aggroTimer = 0;
      } else if (c.ownerId) {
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

    if (isNpDance && c.kind === 'npc') {
      c.state = 'dance';
      continue;
    }

    if (c.kind === 'zombie') {
      let nearest: OpenWorldPlayer | null = null;
      let bestD = Infinity;
      for (const pl of players) {
        if (pl.wastedTimer && pl.wastedTimer > 0) continue;
        const d = Math.hypot(pl.x - c.x, pl.z - c.z);
        if (d < bestD) {
          bestD = d;
          nearest = pl;
        }
      }
      if (nearest) {
        c.rotY = lerpAngleShortest(c.rotY, Math.atan2(-(nearest.x - c.x), -(nearest.z - c.z)), 5 * dt);
        if (bestD > 1.8) {
          const col = resolveBuildingCollision(c.x - Math.sin(c.rotY) * c.speed * dt, 0, c.z - Math.cos(c.rotY) * c.speed * dt, 0.7, rgsBuildings, glooWalls);
          c.x = col.x;
          c.z = col.z;
          c.state = 'run';
        } else {
          c.state = 'attack';
          applyDamageToPlayer(nearest, 14 * dt);
        }
      }
      continue;
    }

    if (c.kind === 'soldier') {
      // Attack trespassers inside Military Base unless wearing Army Commando outfit!
      const trespasser = players.find(
        (pl) =>
          !(pl.wastedTimer && pl.wastedTimer > 0) &&
          pl.outfitId !== 'army' &&
          Math.hypot(pl.x - MILITARY_BASE_CENTER.x, pl.z - MILITARY_BASE_CENTER.z) < 34
      );
      if (trespasser) {
        const dx = trespasser.x - c.x;
        const dz = trespasser.z - c.z;
        const d = Math.hypot(dx, dz);
        c.rotY = lerpAngleShortest(c.rotY, Math.atan2(-dx, -dz), 6 * dt);
        if (d > 14) {
          c.x -= Math.sin(c.rotY) * 4.5 * dt;
          c.z -= Math.cos(c.rotY) * 4.5 * dt;
          c.state = 'run';
        } else {
          c.state = 'attack';
          c.pauseTimer = (c.pauseTimer ?? 0) - dt;
          if (c.pauseTimer <= 0) {
            c.pauseTimer = 0.85;
            projectiles.push({
              id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
              ownerId: c.id,
              kind: 'bullet',
              damage: 11,
              x: c.x - Math.sin(c.rotY) * 0.9,
              y: 1.4,
              z: c.z - Math.cos(c.rotY) * 0.9,
              vx: -Math.sin(c.rotY) * 65,
              vy: 0,
              vz: -Math.cos(c.rotY) * 65,
              ttl: 1.0,
            });
          }
        }
        continue;
      }
    }

    if (c.ownerId && (c.kind === 'dog' || c.kind === 'horse')) {
      const owner = players.find((p) => p.id === c.ownerId);
      if (owner) {
        const dx = owner.x - c.x;
        const dz = owner.z - c.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 4.5) {
          c.rotY = lerpAngleShortest(c.rotY, Math.atan2(-dx, -dz), 6 * dt);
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
    if ((c.kind === 'trex' || c.kind === 'raptor' || c.kind === 'spinosaurus') && c.aggroTargetId && (c.aggroTimer ?? 0) > 0) {
      const aggressor = players.find((pl) => pl.id === c.aggroTargetId);
      if (aggressor && !(aggressor.wastedTimer && aggressor.wastedTimer > 0) && aggressor.y < 6 && Math.hypot(aggressor.x - c.x, aggressor.z - c.z) < 48) {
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
      c.rotY = lerpAngleShortest(c.rotY, Math.atan2(-dx, -dz), 5 * dt);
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
      // NPC reacts to nearby gunfire/explosions by fleeing!
      const scareSrc = anyGunfireNearby ? projectiles[0] : explosions[0];
      if (scareSrc && Math.hypot(scareSrc.x - c.x, scareSrc.z - c.z) < 24) {
        const fleeYaw = Math.atan2(-(c.x - scareSrc.x), -(c.z - scareSrc.z));
        c.rotY = lerpAngleShortest(c.rotY, fleeYaw, 8 * dt);
        const col = resolveBuildingCollision(c.x - Math.sin(c.rotY) * 6.5 * dt, 0, c.z - Math.cos(c.rotY) * 6.5 * dt, 0.85, rgsBuildings, glooWalls);
        c.x = col.x;
        c.z = col.z;
        c.state = 'flee';
      } else if (c.pauseTimer && c.pauseTimer > 0) {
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
        if (Math.hypot(dx, dz) < 1.2) {
          c.patrolLeg = (leg + 1) % 2;
          c.pauseTimer = 1.6;
          c.state = 'idle';
        } else {
          c.rotY = lerpAngleShortest(c.rotY, Math.atan2(-dx, -dz), 6 * dt);
          const col = resolveBuildingCollision(c.x - Math.sin(c.rotY) * c.speed * dt, 0, c.z - Math.cos(c.rotY) * c.speed * dt, 0.85, rgsBuildings, glooWalls);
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
      const tx = c.homeX + Math.cos(c.wanderAngle) * 20;
      const tz = c.homeZ + Math.sin(c.wanderAngle) * 20;
      c.rotY = lerpAngleShortest(c.rotY, Math.atan2(-(tx - c.x), -(tz - c.z)), 3.5 * dt);
      const col = resolveBuildingCollision(c.x - Math.sin(c.rotY) * c.speed * dt, 0, c.z - Math.cos(c.rotY) * c.speed * dt, 1.1, rgsBuildings, glooWalls);
      c.x = col.x;
      c.z = col.z;
      if (col.hit) c.wanderAngle += 1.2;
      c.state = 'walk';
    }
  }

  // 8. 1–5 Star Police Wanted Chase (SUVs + Officers + Attack Helicopter at 3★+)
  for (let ci = policeUnits.length - 1; ci >= 0; ci--) {
    const cop = policeUnits[ci];
    if (cop.hp <= 0) {
      explosions.push({ id: Math.floor(world.elapsedMs * 10) + explosions.length + 1, x: cop.x, y: cop.y + 0.9, z: cop.z, age: 0 });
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
  const maxWantedStars = wantedPlayers.reduce((m, p) => Math.max(m, p.wantedStars), 0);
  const desiredPoliceCount = wantedPlayers.length > 0 ? Math.min(4, maxWantedStars) : 0;

  while (policeUnits.length < desiredPoliceCount && wantedPlayers.length > 0) {
    const target = wantedPlayers[policeUnits.length % wantedPlayers.length];
    const angle = policeUnits.length * 2.1 + 0.6;
    const isHeli = maxWantedStars >= 3 && !policeUnits.some((u) => u.kind === 'heli');
    policeUnits.push({
      id: `cop_${Math.floor(world.elapsedMs)}_${policeUnits.length}`,
      kind: isHeli ? 'heli' : policeUnits.length % 2 === 0 ? 'suv' : 'officer',
      gender: policeUnits.length % 2 === 0 ? 'male' : 'female',
      x: Math.max(-WORLD_BORDER + 14, Math.min(WORLD_BORDER - 14, target.x + Math.cos(angle) * 58)),
      y: isHeli ? 18 : 0,
      z: Math.max(-WORLD_BORDER + 14, Math.min(WORLD_BORDER - 14, target.z + Math.sin(angle) * 58)),
      rotY: 0,
      speed: isHeli ? 26 : 19,
      hp: isHeli ? 210 : 120,
      maxHp: isHeli ? 210 : 120,
      targetPlayerId: target.id,
      hitCooldown: 1.5,
    });
  }
  if (desiredPoliceCount === 0 && policeUnits.length > 0) policeUnits.length = 0;

  for (const cop of policeUnits) {
    cop.hitCooldown = Math.max(0, (cop.hitCooldown ?? 0) - dt);
    const target = wantedPlayers.find((p) => p.id === cop.targetPlayerId) || wantedPlayers[0];
    if (!target) continue;
    const dx = target.x - cop.x;
    const dz = target.z - cop.z;
    const dist = Math.hypot(dx, dz);
    cop.rotY = lerpAngleShortest(cop.rotY, Math.atan2(-dx, -dz), 2.8 * dt);
    if (cop.kind === 'heli') {
      const chaseSpeed = dist > 18 ? 27 : 12;
      cop.x -= Math.sin(cop.rotY) * chaseSpeed * dt;
      cop.z -= Math.cos(cop.rotY) * chaseSpeed * dt;
      cop.y = 18;
      if (dist < 42 && cop.hitCooldown <= 0) {
        cop.hitCooldown = 1.6;
        projectiles.push({
          id: Math.floor(world.elapsedMs * 10) + projectiles.length + 1,
          ownerId: cop.id,
          kind: 'bullet',
          damage: 9,
          x: cop.x,
          y: cop.y - 1.2,
          z: cop.z,
          vx: (dx / Math.max(1, dist)) * 55,
          vy: ((target.y + 1.0 - cop.y) / Math.max(1, dist)) * 55,
          vz: (dz / Math.max(1, dist)) * 55,
          ttl: 1.1,
        });
      }
    } else {
      const baseSpd = cop.kind === 'officer' ? 9.5 : 19 + target.wantedStars * 1.6;
      const chaseSpeed = dist > 9 ? baseSpd : 7;
      const col = resolveBuildingCollision(cop.x - Math.sin(cop.rotY) * chaseSpeed * dt, 0, cop.z - Math.cos(cop.rotY) * chaseSpeed * dt, 1.8, rgsBuildings, glooWalls);
      cop.x = col.x;
      cop.z = col.z;
      cop.speed = chaseSpeed;
      if (dist < 4.5 && cop.hitCooldown <= 0) {
        applyDamageToPlayer(target, 10);
        cop.hitCooldown = 1.4;
      }
    }
  }

  for (const wp of wantedPlayers) {
    let minCopDist = Infinity;
    for (const cop of policeUnits) {
      const d = Math.hypot(cop.x - wp.x, cop.z - wp.z);
      if (d < minCopDist) minCopDist = d;
    }
    if (minCopDist > 48 || wp.y > 16) {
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

  // 9. Autonomous AI City Traffic (14 normal, 24 with cheat 54321)
  const targetTrafficCount = modifiers.extraTraffic ? 26 : 18;
  let trafficRelocSeed = Math.floor(nextElapsedMs / 100);
  for (const veh of vehicles) {
    if (!veh.driverId) {
      if (veh.isTrafficNpc) {
        const relocateTraffic = () => {
          trafficRelocSeed += 13;
          const slot = pickTrafficSpawnSlot(trafficRelocSeed, players, vehicles);
          veh.x = slot.x;
          veh.z = slot.z;
          veh.rotY = slot.rotY;
          veh.trafficAxis = slot.axis;
          veh.trafficDir = slot.dir;
          veh.trafficLaneCoord = slot.laneCoord;
          veh.speed = veh.trafficSpeed ?? 12.0;
          veh.trafficStuckSec = 0;
          veh.trafficTurnCooldown = 2.0;
        };

        // Never allow AI traffic onto x=0 (Safehouse avenue) or inside Safehouse compound
        if (
          (veh.trafficAxis === 'z' && Math.abs(veh.trafficLaneCoord ?? 0) < 5) ||
          isInsideSafehouseZone(veh.x, veh.z)
        ) {
          relocateTraffic();
          continue;
        }

        const offLaneDist =
          veh.trafficAxis === 'x'
            ? Math.abs(veh.z - ((veh.trafficLaneCoord ?? 21) + (veh.trafficDir === 1 ? 3.1 : -3.1)))
            : Math.abs(veh.x - ((veh.trafficLaneCoord ?? 21) + (veh.trafficDir === 1 ? 3.1 : -3.1)));
        if (offLaneDist > 7.5) {
          relocateTraffic();
          continue;
        }

        veh.trafficTurnCooldown = Math.max(0, (veh.trafficTurnCooldown ?? 0) - dt);

        // Smooth intersection turning onto perpendicular avenues (never x=0)
        if ((veh.trafficTurnCooldown ?? 0) <= 0 && veh.speed > 5.0) {
          if (veh.trafficAxis === 'x') {
            const nearCrossX = TRAFFIC_AVENUE_X.find((ax) => Math.abs(veh.x - ax) < 1.2);
            if (nearCrossX !== undefined && ((Math.floor(nextElapsedMs * 0.01 + Math.abs(veh.z)) + nearCrossX) & 3) === 0) {
              const turnDir: 1 | -1 = ((nearCrossX + Math.floor(veh.z)) & 1) === 0 ? 1 : -1;
              const targetX = nearCrossX + (turnDir === 1 ? 3.1 : -3.1);
              const clearTurn = !vehicles.some((ov) => ov.id !== veh.id && Math.hypot(ov.x - targetX, ov.z - veh.z) < 12);
              if (clearTurn) {
                veh.trafficAxis = 'z';
                veh.trafficLaneCoord = nearCrossX;
                veh.trafficDir = turnDir;
                veh.x = targetX;
                veh.rotY = turnDir === 1 ? 0 : Math.PI;
                veh.trafficTurnCooldown = 3.2;
              }
            }
          } else {
            const nearCrossZ = RING_AVENUE_Z.find((az) => Math.abs(veh.z - az) < 1.2);
            if (nearCrossZ !== undefined && ((Math.floor(nextElapsedMs * 0.01 + Math.abs(veh.x)) + nearCrossZ) & 3) === 0) {
              const turnDir: 1 | -1 = ((nearCrossZ + Math.floor(veh.x)) & 1) === 0 ? 1 : -1;
              const targetZ = nearCrossZ + (turnDir === 1 ? 3.1 : -3.1);
              const clearTurn = !vehicles.some((ov) => ov.id !== veh.id && Math.hypot(ov.x - veh.x, ov.z - targetZ) < 12);
              if (clearTurn) {
                veh.trafficAxis = 'x';
                veh.trafficLaneCoord = nearCrossZ;
                veh.trafficDir = turnDir;
                veh.z = targetZ;
                veh.rotY = turnDir === 1 ? -Math.PI / 2 : Math.PI / 2;
                veh.trafficTurnCooldown = 3.2;
              }
            }
          }
        }

        const fwdX = -Math.sin(veh.rotY);
        const fwdZ = -Math.cos(veh.rotY);
        let blocked = false;
        for (const other of vehicles) {
          if (other.id === veh.id || Math.abs(other.y - veh.y) > 2.5) continue;
          const dx = other.x - veh.x;
          const dz = other.z - veh.z;
          const along = dx * fwdX + dz * fwdZ;
          if (along > 0 && along < 12.5 && Math.abs(-dx * fwdZ + dz * fwdX) < 3.0) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          for (const pl of players) {
            if (pl.vehicleId) continue;
            const dx = pl.x - veh.x;
            const dz = pl.z - veh.z;
            const along = dx * fwdX + dz * fwdZ;
            if (along > 0 && along < 9.5 && Math.abs(-dx * fwdZ + dz * fwdX) < 2.8) {
              blocked = true;
              break;
            }
          }
        }

        const cruise = veh.trafficSpeed ?? 12.5;
        veh.speed += ((blocked ? 0 : cruise) - veh.speed) * Math.min(1, dt * (blocked ? 7.5 : 3.2));
        const col = resolveBuildingCollision(veh.x + fwdX * veh.speed * dt, veh.y, veh.z + fwdZ * veh.speed * dt, 1.5, rgsBuildings, glooWalls);
        veh.x = col.x;
        veh.z = col.z;

        if (veh.speed < 1.5) {
          veh.trafficStuckSec = (veh.trafficStuckSec ?? 0) + dt;
        } else {
          veh.trafficStuckSec = 0;
        }

        if (col.hit || (veh.trafficStuckSec ?? 0) > 3.2) {
          relocateTraffic();
          continue;
        }

        if (veh.trafficAxis === 'x') {
          if (veh.x > 128) veh.x = -124;
          else if (veh.x < -128) veh.x = 124;
          const laneTargetZ = (veh.trafficLaneCoord ?? 21) + (veh.trafficDir === 1 ? 3.1 : -3.1);
          veh.z += (laneTargetZ - veh.z) * Math.min(1, dt * 5.5);
          veh.rotY = lerpAngleShortest(veh.rotY, veh.trafficDir === 1 ? -Math.PI / 2 : Math.PI / 2, 7 * dt);
        } else {
          if (veh.z > 136) veh.z = -132;
          else if (veh.z < -136) veh.z = 132;
          const laneTargetX = (veh.trafficLaneCoord ?? 21) + (veh.trafficDir === 1 ? 3.1 : -3.1);
          veh.x += (laneTargetX - veh.x) * Math.min(1, dt * 5.5);
          veh.rotY = lerpAngleShortest(veh.rotY, veh.trafficDir === 1 ? 0 : Math.PI, 7 * dt);
        }
        veh.steerAngle = 0;
        veh.pitch *= Math.max(0, 1 - dt * 5);
        veh.roll *= Math.max(0, 1 - dt * 5);
        continue;
      }

      if (Math.abs(veh.knockSpin ?? 0) > 0.02) {
        veh.rotY += (veh.knockSpin ?? 0) * dt;
        veh.knockSpin = (veh.knockSpin ?? 0) * Math.exp(-4.5 * dt);
      } else {
        veh.knockSpin = 0;
      }
      const kvx = veh.knockVx ?? 0;
      const kvz = veh.knockVz ?? 0;
      const hasKnock = Math.abs(kvx) > 0.08 || Math.abs(kvz) > 0.08;
      if (hasKnock) {
        const damp = Math.exp(-3.0 * dt);
        veh.knockVx = kvx * damp;
        veh.knockVz = kvz * damp;
      } else {
        veh.knockVx = 0;
        veh.knockVz = 0;
      }
      if (Math.abs(veh.speed) > 0.05 || hasKnock) {
        veh.speed *= Math.max(0, 1 - dt * 3.5);
        if (Math.abs(veh.speed) <= 0.05) veh.speed = 0;
        const nxPos = veh.x + (-Math.sin(veh.rotY) * veh.speed + kvx) * dt;
        const nzPos = veh.z + (-Math.cos(veh.rotY) * veh.speed + kvz) * dt;
        const col = resolveBuildingCollision(nxPos, veh.y, nzPos, getVehicleRadius(veh), rgsBuildings, glooWalls);
        veh.x = col.x;
        veh.z = col.z;
        if (col.hit) {
          veh.speed *= -0.22;
          veh.knockVx = (veh.knockVx ?? 0) * -0.35;
          veh.knockVz = (veh.knockVz ?? 0) * -0.35;
        }
      } else {
        veh.speed = 0;
      }
      const floorH = getTerrainHeight(veh.x, veh.z);
      if (veh.y > floorH || veh.vy !== 0) {
        veh.vy = veh.canFly ? -5 : veh.vy - gravity * dt;
        veh.y = Math.max(floorH, veh.y + veh.vy * dt);
        if (veh.y <= floorH + 0.01) {
          veh.y = floorH;
          veh.vy = 0;
        }
      }
      veh.pitch *= Math.max(0, 1 - dt * 5);
      veh.roll *= Math.max(0, 1 - dt * 5);
      veh.steerAngle = (veh.steerAngle ?? 0) * Math.max(0, 1 - dt * 6);
      veh.isDrifting = false;
      veh.brakeHoldSec = 0;
    }
  }

  const currentTrafficCount = vehicles.filter((v) => v.isTrafficNpc && !v.driverId).length;
  if (currentTrafficCount < targetTrafficCount && vehicles.length < MAX_WORLD_VEHICLES) {
    const slotIdx = Math.floor(nextElapsedMs / 350) + currentTrafficCount;
    const spawnedTraffic = makeTrafficNpcVehicle(slotIdx, Math.floor(nextElapsedMs), players, vehicles);
    if (!vehicles.some((v) => Math.hypot(v.x - spawnedTraffic.x, v.z - spawnedTraffic.z) < 10)) {
      vehicles.push(spawnedTraffic);
    }
  }

  if (stars.every((s) => !s.active)) {
    for (const s of stars) s.active = true;
  }

  const missionRes = stepMissionState(missionState, players, killsThisTick, dt);
  if (missionRes.finishedText) setToast(missionRes.finishedText, 'Mission Control');

  if (modifiers.gameMode === 'drag') {
    const dragRes = stepHighwayDragMode(dragRace, players, vehicles, dt);
    if (dragRes.toast) setToast(dragRes.toast, 'Highway Drag');
  }

  const loopPerimeter = getRailwayLoopLength();
  const trainSpeed = trainDir === 0 ? 0 : trainSpeedTier === 'bullet' ? 46 : trainSpeedTier === 'slow' ? 12 : 24;
  const nextTrainProgress = (world.train.progress + ((trainSpeed * trainDir * dt) / loopPerimeter) + 1) % 1;
  const train = sampleTrainTransform(nextTrainProgress, trainDir, trainSpeedTier, trainHornAtMs, trainKind);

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
      blocks,
      stickyBombs,
      explosiveProps,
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
      missionState,
      dragRace,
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
  const gravity = world.modifiers.moonGravity ? 9.5 : 28.0;

  const destroyedSet = new Set<number>(world.destroyedBuildingIds ?? []);
  const allRamps = buildAllRamps(layout, world.dynamicRamps, world.rgsProps, world.elapsedMs);
  const rgsBuildings = buildCollisionBuildings(layout, destroyedSet, world.rgsProps, world.elapsedMs);
  const glooWalls = world.glooWalls ?? [];

  const activeVeh = p.vehicleId ? world.vehicles.find((v) => v.id === p.vehicleId) || null : null;
  const activeMount = p.mountCreatureId ? world.creatures.find((c) => c.id === p.mountCreatureId) || null : null;
  const isDriverOfVeh = Boolean(activeVeh && activeVeh.driverId === p.id);

  if (activeMount) {
    const topMountSpd = activeMount.kind === 'dragon' ? (inp.boost ? 28 : 19) : activeMount.kind === 'raptor' || activeMount.kind === 'horse' ? (inp.boost ? 18 : 12) : 10;
    activeMount.speed += (inp.forward * topMountSpd - activeMount.speed) * Math.min(1, dt * 8);
    activeMount.rotY -= inp.turn * 2.1 * dt;
    const col = resolveBuildingCollision(activeMount.x - Math.sin(activeMount.rotY) * activeMount.speed * dt, activeMount.y, activeMount.z - Math.cos(activeMount.rotY) * activeMount.speed * dt, 1.4, rgsBuildings, glooWalls);
    activeMount.x = col.x;
    activeMount.z = col.z;
    if (activeMount.canFly) {
      const climb = inp.boost ? 14 : inp.descend ? -14 : 0;
      activeMount.y = Math.max(0, Math.min(82, activeMount.y + climb * dt));
    } else {
      activeMount.y = resolveRampInteraction(activeMount.x, activeMount.y, activeMount.z, 1.4, allRamps).height;
    }
    p.x = activeMount.x;
    p.y = activeMount.y + 1.4;
    p.z = activeMount.z;
    p.rotY = activeMount.rotY;
    p.speed = activeMount.speed;
  } else if (activeVeh && isDriverOfVeh) {
    const veh = activeVeh;
    if (veh.category === 'tank' && typeof inp.turretTurn === 'number' && Math.abs(inp.turretTurn) > 0.04) {
      veh.turretYaw = (veh.turretYaw ?? veh.rotY) - inp.turretTurn * 2.1 * dt;
    }

    if (veh.category === 'plane') {
      const targetThrottle = inp.forward > 0.05 ? 1 : inp.forward < -0.05 ? -0.4 : 0.22;
      veh.speed += targetThrottle * veh.accel * dt;
      veh.speed = Math.max(0, Math.min(inp.boost ? veh.boostSpeed : veh.maxSpeed, veh.speed));
      const canLift = veh.speed > 16;
      const climbInput = inp.boost ? 1 : inp.descend ? -1 : 0;
      const targetVy = canLift ? climbInput * 18 + (veh.y < 1.5 && inp.forward > 0.3 ? 5 : 0) : -9;
      veh.vy += (targetVy - veh.vy) * Math.min(1, dt * 4.5);
      veh.y = Math.max(0, Math.min(95, veh.y + veh.vy * dt));
      veh.rotY -= inp.turn * veh.turnRate * dt;
      const col = resolveBuildingCollision(veh.x - Math.sin(veh.rotY) * veh.speed * dt, veh.y, veh.z - Math.cos(veh.rotY) * veh.speed * dt, 3.0, rgsBuildings, glooWalls);
      veh.x = col.x;
      veh.z = col.z;
      if (col.hit) veh.speed *= 0.25;
      veh.pitch += (Math.max(-0.35, Math.min(0.42, veh.vy * 0.02)) - veh.pitch) * Math.min(1, dt * 6);
      veh.roll += (-inp.turn * (veh.y > 1.5 ? 0.48 : 0.08) - veh.roll) * Math.min(1, dt * 6);
      veh.steerAngle = (veh.steerAngle ?? 0) + (-inp.turn * 0.38 - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8);
    } else if (veh.canFly) {
      veh.vy += ((inp.boost ? 20 : inp.descend ? -16 : 0) - veh.vy) * Math.min(1, dt * 5.0);
      veh.y = Math.max(0, Math.min(82, veh.y + veh.vy * dt));
      const maxFly = inp.boost ? veh.boostSpeed : veh.maxSpeed;
      if (Math.abs(inp.forward) > 0.05) veh.speed += inp.forward * veh.accel * dt;
      else veh.speed *= Math.max(0, 1 - dt * 2.4);
      veh.speed = Math.max(-14, Math.min(maxFly, veh.speed));
      veh.rotY -= inp.turn * veh.turnRate * dt;
      const col = resolveBuildingCollision(veh.x - Math.sin(veh.rotY) * veh.speed * dt, veh.y, veh.z - Math.cos(veh.rotY) * veh.speed * dt, 2.6, rgsBuildings, glooWalls);
      veh.x = col.x;
      veh.z = col.z;
      if (col.hit) veh.speed *= -0.25;
      veh.pitch += (-Math.max(-0.26, Math.min(0.26, veh.speed * 0.008)) - veh.pitch) * Math.min(1, dt * 6);
      veh.roll += (-inp.turn * 0.32 - veh.roll) * Math.min(1, dt * 6);
      veh.steerAngle = 0;
    } else {
      const inWater = isInWaterZone(veh.x, veh.z);
      const boatSpeedMul = veh.category === 'boat' ? (inWater ? 1.05 : 0.25) : (inWater ? 0.42 : 1.0);
      const topSpeed = (inp.boost ? veh.boostSpeed : veh.maxSpeed) * boatSpeedMul;
      const brakeHold = veh.brakeHoldSec ?? 0;
      const drifting = Boolean(inp.handbrake && Math.abs(veh.speed) > 6 && veh.category !== 'boat');
      veh.isDrifting = drifting;

      if (inp.forward > 0.05 && !drifting) {
        veh.brakeHoldSec = 0;
        if (veh.speed < -0.5) veh.speed = Math.min(0, veh.speed + veh.accel * 2.2 * dt);
        else veh.speed += inp.forward * veh.accel * (inp.boost ? 1.25 : 1.0) * dt;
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
        veh.speed *= Math.max(0, 1 - dt * (drifting ? 1.6 : 3.2));
        if (Math.abs(veh.speed) < 0.2) veh.speed = 0;
      }
      veh.speed = Math.max(-12, Math.min(topSpeed, veh.speed));

      for (const pr of world.rgsProps) {
        if (pr.kind === 'boostpad' && Math.hypot(pr.x - veh.x, pr.z - veh.z) < 4.0) {
          veh.speed = Math.max(veh.speed, veh.boostSpeed * 1.05);
        }
      }

      veh.steerAngle = (veh.steerAngle ?? 0) + (-inp.turn * (drifting ? 0.62 : 0.44) - (veh.steerAngle ?? 0)) * Math.min(1, dt * 8.5);
      const absSpd = Math.abs(veh.speed);
      if (absSpd > 0.4) {
        const dirSign = veh.speed >= 0 ? 1 : -1;
        const speedRatio = Math.min(1, absSpd / 14);
        const highSpeedDamp = 1 - Math.min(0.28, Math.max(0, absSpd - 22) / 90);
        const turnFactor = (0.52 + speedRatio * 0.48) * highSpeedDamp * (drifting ? 1.48 : 1.0);
        const dRot = inp.turn * veh.turnRate * turnFactor * dt * dirSign;
        veh.rotY -= dRot;
        if (veh.category === 'tank' && Math.abs(inp.turretTurn ?? 0) < 0.05) veh.turretYaw = (veh.turretYaw ?? veh.rotY) - dRot;
      } else if (veh.category === 'tank' && Math.abs(inp.turn) > 0.1) {
        const dRot = inp.turn * 1.35 * dt;
        veh.rotY -= dRot;
        if (Math.abs(inp.turretTurn ?? 0) < 0.05) veh.turretYaw = (veh.turretYaw ?? veh.rotY) - dRot;
      }

      const prevRamp = getRampHeight(veh.x, veh.z, allRamps);
      const colRadius =
        veh.category === 'superbike' || veh.category === 'cruiser' || veh.category === 'scooter' || veh.category === 'cycle'
          ? 0.9
          : veh.category === 'monster' || veh.category === 'tank' || veh.category === 'truck' || veh.category === 'heavy_machinery'
          ? 2.25
          : 1.75;

      const col = resolveBuildingCollision(veh.x - Math.sin(veh.rotY) * veh.speed * dt, veh.y, veh.z - Math.cos(veh.rotY) * veh.speed * dt, colRadius, rgsBuildings, glooWalls);
      const rampRes = resolveRampInteraction(col.x, veh.y, col.z, colRadius, allRamps, veh.x, veh.z);
      veh.x = rampRes.x;
      veh.z = rampRes.z;
      if (col.hit || rampRes.hitWall) veh.speed *= -0.18;

      for (const other of world.vehicles) {
        if (other.id === veh.id || Math.abs(other.y - veh.y) > 2.6) continue;
        if (veh.category === 'monster' && other.category !== 'monster' && other.category !== 'tank') continue;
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
      const groundFloor = veh.category === 'boat' && inWater ? Math.max(ramp.height, 0.05) : ramp.height;
      const onGround = veh.y <= groundFloor + 0.08;
      if (veh.y <= groundFloor) {
        veh.y = groundFloor;
        veh.vy = 0;
      }

      const isBike = veh.category === 'superbike' || veh.category === 'cruiser' || veh.category === 'scooter' || veh.category === 'cycle';
      const doingWheelie = veh.canWheelie && onGround && veh.speed > 6 && Boolean(inp.wheelie || (inp.boost && inp.forward > 0.5 && inp.descend));
      const doingStoppie = isBike && onGround && veh.speed > 7 && inp.forward < -0.25;
      const targetPitch = doingWheelie ? 0.46 : doingStoppie ? -0.36 : !onGround ? Math.max(-0.35, Math.min(0.42, veh.vy * 0.025)) : ramp.height > 0.1 ? ramp.slope : inp.forward < -0.1 && veh.speed > 2 ? -0.05 : 0;
      const targetRoll = isBike ? -inp.turn * Math.min(0.42, Math.abs(veh.speed) * 0.014) : -inp.turn * Math.min(0.09, Math.abs(veh.speed) * (drifting ? 0.004 : 0.002));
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
    if (typeof inp.cameraYaw === 'number') p.rotY = lerpAngleShortest(p.rotY, inp.cameraYaw, 18 * dt);
    const maxWalkSpeed = inp.boost && p.stamina > 2 ? 9.6 : 5.6;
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
        moveX /= mag;
        moveZ /= mag;
        p.speed += (Math.min(1, mag) * maxWalkSpeed - p.speed) * Math.min(1, dt * 12);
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

    const col = resolveBuildingCollision(p.x + moveX * p.speed * dt, p.y, p.z + moveZ * p.speed * dt, 0.52, rgsBuildings, glooWalls);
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
        p.vy = world.modifiers.superJumpLevel === 2 ? 30 : world.modifiers.superJumpLevel === 1 ? 19 : 10.8;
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

const WEAPON_LIST: WeaponId[] = ['fists', 'pistol', 'shotgun', 'ak47', 'sniper', 'minigun', 'rpg', 'stickybomb', 'grenade'];
const OUTFIT_LIST: OutfitId[] = ['casual', 'tattoo002', 'police', 'army', 'stunt', 'cyber', 'suit', 'swat', 'punk', 'soldier', 'rgb'];
const SCALE_LIST: PlayerScaleMode[] = ['normal', 'small', 'giant'];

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
      for (const c of world.creatures) {
        if (c.riderId === wp.id) c.riderId = null;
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
        mountCreatureId: null,
        seatIndex: 0,
        hasJetpack: false,
        jetpackActive: false,
        health: 100,
        armor: 25,
        stamina: 100,
        infinityHealth: false,
        wastedTimer: 0,
        ragdollTimer: 0,
        danceTimer: 0,
        wantedStars: 0,
        wantedEscapeTimer: 0,
        weapon: 'pistol',
        unlockedWeapons: ['fists', 'pistol', 'shotgun', 'ak47', 'sniper', 'minigun', 'rpg', 'stickybomb', 'grenade'],
        grenades: 5,
        cash: 150,
        glooCooldown: 0,
        punchTimer: 0,
        outfitId: 'casual',
        scaleMode: 'normal',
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
        v.hp < v.maxHp ||
        v.mods?.headlightsOn ||
        v.mods?.underglow
    )
    .map(
      (v) => {
        const modFlags =
          (v.mods?.headlightsOn ? 1 : 0) |
          (v.mods?.underglow ? 2 : 0) |
          (v.isDrifting ? 4 : 0);
        return [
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
          modFlags,
        ] as OpenWorldFastDelta['v'][number];
      }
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
      const sIdx = Math.max(0, SCALE_LIST.indexOf(p.scaleMode ?? 'normal'));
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
        p.mountCreatureId ?? null,
        r1(p.ragdollTimer ?? 0),
        r1(p.danceTimer ?? 0),
        Math.round(p.stamina ?? 100),
        sIdx,
      ];
    }),
    v: activeVehicles,
    cr: world.creatures.map((c) => [c.id, r2(c.x), r2(c.y), r2(c.z), r2(c.rotY), Math.round(c.hp), c.state, c.riderId ?? null]),
    tr: Math.round(world.train.progress * 10000) / 10000,
    trDir: world.train.direction ?? 1,
    trSpd: world.train.speedTier ?? 'express',
    trKind: world.train.trainKind ?? 'express',
    trHorn: world.train.hornAtMs ?? 0,
  };

  if (world.policeUnits.length > 0) delta.pol = world.policeUnits;
  if (world.projectiles.length > 0) delta.pr = world.projectiles;
  if (world.explosions.length > 0) delta.ex = world.explosions;
  if (world.stickyBombs && world.stickyBombs.length > 0) delta.sb = world.stickyBombs;
  if (world.explosiveProps && world.explosiveProps.length > 0) delta.ep = world.explosiveProps;
  if (world.glooWalls && world.glooWalls.length > 0) delta.gw = world.glooWalls;
  if (world.lootChests && world.lootChests.length > 0) delta.lc = world.lootChests;
  if (world.hitEvents && world.hitEvents.length > 0) delta.hi = world.hitEvents;
  if (world.stuntRings && world.stuntRings.length > 0) delta.sr = world.stuntRings.map((sr) => r1(sr.cooldownSec));
  if (world.missionState && world.missionState.status !== 'idle') delta.ms = world.missionState;
  if (world.dragRace && world.dragRace.status !== 'idle') delta.dr = world.dragRace;
  if (world.streetRace) {
    delta.rc = {
      s: world.streetRace.status,
      id: world.streetRace.raceId,
      cds: r1(world.streetRace.countdownSec),
      cp: world.streetRace.checkpointByPlayer,
      ai: world.streetRace.aiRacers,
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
  const crMap = new Map((delta.cr ?? []).map((row) => [row[0], row]));

  const nextPlayers = prev.players.map((p) => {
    const dp = playerMap.get(p.id);
    if (!dp) return p;
    const flags = dp[9];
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
      mountCreatureId: dp[22] ?? null,
      ragdollTimer: dp[23] ?? 0,
      danceTimer: dp[24] ?? 0,
      stamina: dp[25] ?? 100,
      scaleMode: SCALE_LIST[dp[26] ?? 0] || 'normal',
    };
  });

  const nextVehicles = prev.vehicles.map((v) => {
    const dv = vehMap.get(v.id);
    if (!dv) return v;
    const modFlags = dv[15] ?? 0;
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
      isDrifting: Boolean(modFlags & 4),
      mods: {
        ...(v.mods ?? defaultVehicleMods()),
        headlightsOn: Boolean(modFlags & 1),
        underglow: Boolean(modFlags & 2),
      },
    };
  });

  const nextCreatures = prev.creatures.map((c) => {
    const dc = crMap.get(c.id);
    if (!dc) return c;
    return {
      ...c,
      x: dc[1],
      y: dc[2],
      z: dc[3],
      rotY: dc[4],
      hp: dc[5],
      state: dc[6] as WorldCreature['state'],
      riderId: dc[7],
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
          countdownSec: delta.rc.cds ?? 0,
          checkpointByPlayer: delta.rc.cp,
          aiRacers: delta.rc.ai ?? [],
          winnerName: delta.rc.w ?? null,
          cooldownSec: delta.rc.cd,
        }
      : prev.streetRace;

  return {
    ...prev,
    elapsedMs: delta.t,
    players: nextPlayers,
    vehicles: nextVehicles,
    creatures: nextCreatures,
    policeUnits: delta.pol ?? [],
    projectiles: delta.pr ?? [],
    explosions: delta.ex ?? [],
    stickyBombs: delta.sb ?? [],
    explosiveProps: delta.ep ?? prev.explosiveProps ?? [],
    glooWalls: delta.gw ?? [],
    lootChests: delta.lc ?? [],
    hitEvents: delta.hi ?? [],
    stuntRings: nextRings,
    streetRace: nextRace,
    missionState: delta.ms ?? prev.missionState,
    dragRace: delta.dr ?? prev.dragRace,
    train: sampleTrainTransform(delta.tr, delta.trDir, delta.trSpd, delta.trHorn, delta.trKind ?? prev.train.trainKind ?? 'express'),
    lastToast: delta.lt ?? prev.lastToast,
  };
}
