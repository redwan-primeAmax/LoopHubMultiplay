import { PlayerInfo } from '@/lib/p2p/types';
import {
  CityBuilding,
  CityStar,
  OpenWorldInput,
  OpenWorldPlayer,
  OpenWorldSnapshot,
  OpenWorldVehicle,
  StuntRamp,
  WORLD_HALF_SIZE,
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
  treeSpots: Array<{ x: number; z: number; scale: number }>;
}

export function generateCityLayout(seed: number): CityLayout {
  const rng = mulberry32(seed);
  const buildings: CityBuilding[] = [];
  const treeSpots: Array<{ x: number; z: number; scale: number }> = [];

  // City blocks placed between wide 16m avenues at x,z in {-60, -20, +20, +60}
  const blockCenters = [-80, -40, 0, 40, 80];
  const wallColors = [0x475569, 0x64748b, 0x3b4d63, 0x6b7280, 0x52525b, 0x334155];
  const roofColors = [0xf59e0b, 0x38bdf8, 0x10b981, 0x94a3b8, 0xf43f5e];
  let bId = 1;

  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      // Keep central plaza (0, 0) open for spawn & fountain!
      if (bx === 0 && bz === 0) continue;
      // Make two city parks with trees instead of towers
      if ((bx === -40 && bz === 40) || (bx === 40 && bz === -40)) {
        for (let t = 0; t < 7; t++) {
          treeSpots.push({
            x: bx + (rng() - 0.5) * 20,
            z: bz + (rng() - 0.5) * 20,
            scale: 0.85 + rng() * 0.45,
          });
        }
        continue;
      }

      // 1 or 2 crisp low-poly buildings per block
      const w = 10 + rng() * 7;
      const d = 10 + rng() * 7;
      const h = 8 + rng() * 20;
      buildings.push({
        id: bId++,
        x: bx,
        z: bz,
        w,
        d,
        h,
        color: wallColors[Math.floor(rng() * wallColors.length)],
        roofAccent: roofColors[Math.floor(rng() * roofColors.length)],
      });

      // Street-corner trees around blocks
      if (rng() > 0.35) {
        treeSpots.push({
          x: bx + (w / 2 + 2.4) * (rng() > 0.5 ? 1 : -1),
          z: bz + (d / 2 + 2.4) * (rng() > 0.5 ? 1 : -1),
          scale: 0.8 + rng() * 0.35,
        });
      }
    }
  }

  // Outer perimeter ring of pine groves (natural boundary, never boxed indoor walls)
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    const radius = WORLD_HALF_SIZE + 8 + rng() * 14;
    treeSpots.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      scale: 1.0 + rng() * 0.6,
    });
  }

  // 4 Stunt Jump Ramps on the main avenues
  const ramps: StuntRamp[] = [
    { id: 1, x: 20, z: 0, w: 6.5, l: 11, h: 3.4, rotY: 0 },
    { id: 2, x: -20, z: 0, w: 6.5, l: 11, h: 3.4, rotY: Math.PI },
    { id: 3, x: 0, z: -20, w: 6.5, l: 11, h: 3.4, rotY: Math.PI / 2 },
    { id: 4, x: 0, z: 20, w: 6.5, l: 11, h: 3.4, rotY: -Math.PI / 2 },
  ];

  return { buildings, ramps, treeSpots };
}

export function createInitialOpenWorld(
  players: PlayerInfo[],
  seed: number
): OpenWorldSnapshot {
  const sorted = [...players].sort((a, b) => a.slot - b.slot);

  const worldPlayers: OpenWorldPlayer[] = sorted.map((p, idx) => {
    if (idx === 0) {
      return {
        id: p.id,
        slot: p.slot,
        name: p.name,
        color: p.color,
        kind: p.kind,
        x: 0,
        y: 0,
        z: 7.5,
        vy: 0,
        rotY: 0,
        speed: 0,
        vehicleId: null,
        stars: 0,
      };
    }
    const angle = (idx / Math.max(1, sorted.length)) * Math.PI * 2;
    const radius = 7.5 + (idx % 2) * 1.8;
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color,
      kind: p.kind,
      x: Math.cos(angle) * radius,
      y: 0,
      z: Math.sin(angle) * radius,
      vy: 0,
      rotY: 0,
      speed: 0,
      vehicleId: null,
      stars: 0,
    };
  });

  // 8 parked drivable low-poly city vehicles (4 right by the spawn plaza for instant boarding)
  const carColors = [
    '#F59E0B',
    '#EF4444',
    '#38BDF8',
    '#10B981',
    '#A78BFA',
    '#FB923C',
    '#F8FAFC',
    '#EC4899',
  ];
  const carSpawns: Array<[number, number, number]> = [
    [5.2, 6.5, 0],
    [-5.2, 6.5, 0],
    [9.5, -5.5, -Math.PI / 2],
    [-9.5, -5.5, Math.PI / 2],
    [20, 38, 0],
    [-20, -38, Math.PI],
    [58, 20, Math.PI / 2],
    [-58, -20, -Math.PI / 2],
  ];

  const vehicles: OpenWorldVehicle[] = carSpawns.map(([x, z, rotY], i) => ({
    id: `car_${i + 1}`,
    x,
    y: 0,
    z,
    vy: 0,
    rotY,
    speed: 0,
    color: carColors[i % carColors.length],
    driverId: null,
  }));

  // 12 glowing exploration stars across avenues, parks & stunt jump arcs
  const starSpots: Array<[number, number, number]> = [
    [20, 4.5, -6],
    [-20, 4.5, 6],
    [-6, 4.5, -20],
    [6, 4.5, 20],
    [-40, 1.5, 40],
    [40, 1.5, -40],
    [60, 1.5, 60],
    [-60, 1.5, -60],
    [60, 1.5, -60],
    [-60, 1.5, 60],
    [20, 1.5, -60],
    [-20, 1.5, 60],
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
    players: worldPlayers,
    vehicles,
    stars,
  };
}

function resolveBuildingCollision(
  x: number,
  z: number,
  radius: number,
  buildings: CityBuilding[]
): { x: number; z: number; hit: boolean } {
  let nx = Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, x));
  let nz = Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, z));
  let hit = false;

  for (const b of buildings) {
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

function getRampHeight(x: number, z: number, ramps: StuntRamp[]): number {
  let maxY = 0;
  for (const r of ramps) {
    const dx = x - r.x;
    const dz = z - r.z;
    const cos = Math.cos(-r.rotY);
    const sin = Math.sin(-r.rotY);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= r.w / 2 && Math.abs(lz) <= r.l / 2) {
      // Slopes upward toward -Z in local ramp space
      const t = (r.l / 2 - lz) / r.l;
      maxY = Math.max(maxY, Math.max(0, Math.min(1, t)) * r.h);
    }
  }
  return maxY;
}

export function stepOpenWorld(
  world: OpenWorldSnapshot,
  layout: CityLayout,
  inputs: Map<string, OpenWorldInput>,
  dtSec: number
): { next: OpenWorldSnapshot; starCollectedBy: string[] } {
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  const starCollectedBy: string[] = [];

  const vehicles = world.vehicles.map((v) => ({ ...v }));
  const stars = world.stars.map((s) => ({ ...s }));

  const players = world.players.map((orig) => {
    const p = { ...orig };
    let inp: OpenWorldInput = inputs.get(p.id) || { forward: 0, turn: 0 };

    // Lightweight bot roaming behavior if user adds bots
    if (p.kind === 'bot') {
      const t = world.elapsedMs * 0.0007 + p.slot * 1.4;
      inp = {
        forward: 0.75,
        turn: Math.sin(t) * 0.65,
      };
    }

    // Handle Enter / Exit Vehicle toggle
    if (inp.toggleVehicle) {
      if (p.vehicleId) {
        const car = vehicles.find((v) => v.id === p.vehicleId);
        if (car) {
          car.driverId = null;
          p.x = car.x + Math.cos(car.rotY) * 2.4;
          p.z = car.z - Math.sin(car.rotY) * 2.4;
          p.y = Math.max(0, car.y);
          p.vy = 0;
        }
        p.vehicleId = null;
      } else {
        // Find nearest unoccupied car within 8.0m
        let bestCar: OpenWorldVehicle | null = null;
        let bestDist = 8.0;
        for (const car of vehicles) {
          if (car.driverId) continue;
          const dist = Math.hypot(car.x - p.x, car.z - p.z);
          if (dist < bestDist) {
            bestDist = dist;
            bestCar = car;
          }
        }
        if (bestCar) {
          bestCar.driverId = p.id;
          p.vehicleId = bestCar.id;
        }
      }
    }

    if (p.vehicleId) {
      // Driving vehicle physics
      const car = vehicles.find((v) => v.id === p.vehicleId);
      if (car) {
        const maxSpeed = inp.boost ? 36 : 25;
        const accel = inp.forward > 0 ? 28 : inp.forward < 0 ? 22 : 0;
        if (Math.abs(inp.forward) > 0.05) {
          car.speed += inp.forward * accel * dt;
        } else {
          // Rolling friction
          car.speed *= Math.max(0, 1 - dt * 3.2);
          if (Math.abs(car.speed) < 0.2) car.speed = 0;
        }
        car.speed = Math.max(-14, Math.min(maxSpeed, car.speed));

        if (Math.abs(car.speed) > 0.15) {
          const dirSign = car.speed >= 0 ? 1 : -1;
          car.rotY -= inp.turn * 2.55 * dt * dirSign;
        } else if (Math.abs(inp.turn) > 0.15) {
          // Gentle pivot steering when stationary so mobile joystick feels responsive immediately
          car.rotY -= inp.turn * 1.4 * dt;
        }

        const prevRampY = getRampHeight(car.x, car.z, layout.ramps);
        const nextX = car.x - Math.sin(car.rotY) * car.speed * dt;
        const nextZ = car.z - Math.cos(car.rotY) * car.speed * dt;
        const col = resolveBuildingCollision(nextX, nextZ, 1.75, layout.buildings);
        car.x = col.x;
        car.z = col.z;
        if (col.hit) car.speed *= -0.3;

        const rampY = getRampHeight(car.x, car.z, layout.ramps);
        // Launch off ramp crest if fast!
        if (prevRampY > 2.2 && rampY < 0.5 && Math.abs(car.speed) > 10 && car.y > 1.8) {
          car.vy = Math.max(car.vy, Math.abs(car.speed) * 0.48);
        }

        car.y += car.vy * dt;
        car.vy -= 26 * dt;
        if (car.y <= rampY) {
          car.y = rampY;
          car.vy = 0;
        }

        p.x = car.x;
        p.y = car.y;
        p.z = car.z;
        p.rotY = car.rotY;
        p.speed = car.speed;
      }
    } else {
      // On-foot character exploration
      const walkSpeed = inp.boost ? 16.5 : 11.0;
      p.rotY -= inp.turn * 3.2 * dt;
      p.speed = inp.forward * walkSpeed;

      const nextX = p.x - Math.sin(p.rotY) * p.speed * dt;
      const nextZ = p.z - Math.cos(p.rotY) * p.speed * dt;
      const col = resolveBuildingCollision(nextX, nextZ, 0.7, layout.buildings);
      p.x = col.x;
      p.z = col.z;

      const floorY = getRampHeight(p.x, p.z, layout.ramps);
      if (inp.jump && p.y <= floorY + 0.14) {
        p.vy = 11.0;
      }
      p.y += p.vy * dt;
      p.vy -= 26 * dt;
      if (p.y <= floorY) {
        p.y = floorY;
        p.vy = 0;
      }
    }

    // Collect glowing City Stars
    for (const s of stars) {
      if (!s.active) continue;
      const dist = Math.hypot(s.x - p.x, s.z - p.z);
      if (dist < (p.vehicleId ? 3.2 : 2.1) && Math.abs(s.y - (p.y + 1.1)) < 3.4) {
        s.active = false;
        p.stars += 1;
        starCollectedBy.push(p.id);
      }
    }

    return p;
  });

  // Coast parked unoccupied vehicles gently to stop
  for (const car of vehicles) {
    if (!car.driverId && Math.abs(car.speed) > 0.05) {
      car.speed *= Math.max(0, 1 - dt * 3.5);
      car.x -= Math.sin(car.rotY) * car.speed * dt;
      car.z -= Math.cos(car.rotY) * car.speed * dt;
    }
  }

  // Respawn all stars when every star is collected
  if (stars.every((s) => !s.active)) {
    for (const s of stars) s.active = true;
  }

  return {
    next: {
      elapsedMs: world.elapsedMs + dt * 1000,
      seed: world.seed,
      players,
      vehicles,
      stars,
    },
    starCollectedBy,
  };
}
