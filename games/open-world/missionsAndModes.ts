import {
  BlockKind,
  CityBuilding,
  DragRaceState,
  MegaRampCourseId,
  MissionState,
  MissionType,
  OpenWorldPlayer,
  OpenWorldVehicle,
  RgsProp,
  SandboxBlock,
  StuntRamp,
  WorldCreature,
} from './types';

export const MEGA_RAMP_COURSES: Array<{
  id: MegaRampCourseId;
  title: string;
  desc: string;
}> = [
  { id: 1, title: '1. Classic Mega Ramp', desc: 'High-speed stunt launch & boost pads' },
  { id: 2, title: '2. Container Obstacle', desc: 'Swinging & spinning containers mid-air' },
  { id: 3, title: '3. Pipe & Slide Track', desc: 'Suspended multi-stage sky ramp slides' },
  { id: 4, title: '4. Dummy Jump Challenge', desc: 'Distance-metered leap over stunt dummies' },
  { id: 5, title: '5. Horror Godzilla Mode', desc: 'Blood moon fog + giant Godzilla boss' },
];

export const MISSION_CATALOG: Array<{
  type: MissionType;
  label: string;
  desc: string;
  reward: number;
}> = [
  { type: 'coin_run', label: 'City Coin Run', desc: 'Collect 10 coins across Dhaka streets', reward: 450 },
  { type: 'zombie_wave', label: 'Zombie Wave Clear', desc: 'Eliminate 10 outbreak zombies', reward: 550 },
  { type: 'dino_hunt', label: 'Apex Dino Hunt', desc: 'Neutralize 4 escaped Jurassic dinos', reward: 700 },
];

export function createIdleMissionState(): MissionState {
  return {
    type: 'coin_run',
    status: 'idle',
    collected: 0,
    target: 10,
    timeLeftSec: 0,
    rewardCash: 450,
    coins: [],
  };
}

export function createIdleDragState(): DragRaceState {
  return {
    status: 'idle',
    countdownSec: 0,
    distanceM: 0,
    targetDistM: 240,
    startZ: 112,
    bestDistM: 0,
  };
}

export function startMissionByType(
  type: MissionType,
  creatures: WorldCreature[],
  elapsedMs: number
): MissionState {
  if (type === 'coin_run') {
    const spots: Array<[number, number, number]> = [
      [0, 1.4, 24],
      [21, 1.4, 21],
      [42, 1.4, 42],
      [21, 1.4, -21],
      [0, 5.2, -46],
      [-21, 1.4, -42],
      [-42, 1.4, 0],
      [-21, 1.4, 42],
      [0, 1.4, 72],
      [63, 1.4, -21],
    ];
    return {
      type: 'coin_run',
      status: 'active',
      collected: 0,
      target: spots.length,
      timeLeftSec: 95,
      rewardCash: 450,
      coins: spots.map(([x, y, z], i) => ({ id: i + 1, x, y, z, collected: false })),
    };
  }

  if (type === 'zombie_wave') {
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      creatures.push({
        id: `m_zomb_${Math.floor(elapsedMs)}_${i}`,
        kind: 'zombie',
        x: Math.cos(ang) * 28,
        y: 0,
        z: 18 + Math.sin(ang) * 28,
        rotY: ang,
        speed: 5.4,
        hp: 90,
        maxHp: 90,
        homeX: 0,
        homeZ: 18,
        wanderAngle: ang,
        state: 'run',
        variant: i % 3,
      });
    }
    return {
      type: 'zombie_wave',
      status: 'active',
      collected: 0,
      target: 10,
      timeLeftSec: 110,
      rewardCash: 550,
      coins: [],
    };
  }

  // dino_hunt
  const dinoSpots: Array<[number, number, 'raptor' | 'trex']> = [
    [-21, 48, 'raptor'],
    [21, -24, 'raptor'],
    [-63, -21, 'trex'],
    [63, 42, 'raptor'],
  ];
  dinoSpots.forEach(([dx, dz, kind], i) => {
    creatures.push({
      id: `m_dino_${Math.floor(elapsedMs)}_${i}`,
      kind,
      x: dx,
      y: 0,
      z: dz,
      rotY: i * 1.1,
      speed: kind === 'raptor' ? 6.5 : 4.2,
      hp: kind === 'raptor' ? 140 : 280,
      maxHp: kind === 'raptor' ? 140 : 280,
      homeX: dx,
      homeZ: dz,
      wanderAngle: i,
      state: 'run',
      variant: i % 2,
    });
  });

  return {
    type: 'dino_hunt',
    status: 'active',
    collected: 0,
    target: 4,
    timeLeftSec: 120,
    rewardCash: 700,
    coins: [],
  };
}

export function stepMissionState(
  mission: MissionState,
  players: OpenWorldPlayer[],
  killsThisTick: { zombies: number; dinos: number },
  dt: number
): { finishedText: string | null } {
  if (mission.status !== 'active') return { finishedText: null };

  mission.timeLeftSec = Math.max(0, mission.timeLeftSec - dt);
  if (mission.type === 'coin_run') {
    for (const c of mission.coins) {
      if (c.collected) continue;
      for (const p of players) {
        if (Math.hypot(c.x - p.x, c.z - p.z) < 3.4 && Math.abs(c.y - (p.y + 1)) < 3.5) {
          c.collected = true;
          mission.collected += 1;
          p.cash += 35;
          p.stuntScore += 80;
          break;
        }
      }
    }
  } else if (mission.type === 'zombie_wave') {
    mission.collected = Math.min(mission.target, mission.collected + killsThisTick.zombies);
  } else if (mission.type === 'dino_hunt') {
    mission.collected = Math.min(mission.target, mission.collected + killsThisTick.dinos);
  }

  if (mission.collected >= mission.target) {
    mission.status = 'completed';
    for (const p of players) {
      p.cash += mission.rewardCash;
      p.stuntScore += 500;
    }
    return { finishedText: `MISSION COMPLETE! +৳${mission.rewardCash} Reward!` };
  }

  if (mission.timeLeftSec <= 0) {
    mission.status = 'failed';
    return { finishedText: 'Mission Time Expired! Try again via Phone -> Race/Modes' };
  }
  return { finishedText: null };
}

export function buildMegaRampCourse(
  courseId: MegaRampCourseId,
  elapsedMs: number
): {
  ramps: StuntRamp[];
  props: RgsProp[];
  spawnGodzilla: boolean;
  horrorMode: boolean;
} {
  const baseId = Math.floor(elapsedMs) + 500;
  const props: RgsProp[] = [];
  const ramps: StuntRamp[] = [];

  if (courseId === 1) {
    props.push(
      { id: baseId + 1, kind: 'boostpad', x: -188, y: 0.1, z: 30, rotY: 0 },
      { id: baseId + 2, kind: 'm4', x: -188, y: 0, z: 6, rotY: 0, color: '#f97316', hp: 999, maxHp: 999 },
      { id: baseId + 3, kind: 'p5', x: -188, y: 11, z: -20, rotY: 0, color: '#38bdf8', hp: 999, maxHp: 999 },
      { id: baseId + 4, kind: 'm5', x: -188, y: 11, z: -42, rotY: 0, color: '#a855f7', hp: 999, maxHp: 999 }
    );
  } else if (courseId === 2) {
    props.push(
      { id: baseId + 1, kind: 'm3', x: -188, y: 0, z: 16, rotY: 0, color: '#06b6d4', hp: 999, maxHp: 999 },
      { id: baseId + 2, kind: 'c6', x: -188, y: 8.5, z: -6, rotY: 0, hp: 999, maxHp: 999 },
      { id: baseId + 3, kind: 'c7', x: -188, y: 8.5, z: -24, rotY: 0, hp: 999, maxHp: 999 },
      { id: baseId + 4, kind: 'c6', x: -188, y: 9.0, z: -42, rotY: Math.PI / 4, hp: 999, maxHp: 999 },
      { id: baseId + 5, kind: 'p5', x: -188, y: 9.5, z: -64, rotY: 0, hp: 999, maxHp: 999 }
    );
  } else if (courseId === 3) {
    props.push(
      { id: baseId + 1, kind: 'p6', x: -188, y: 0, z: 22, rotY: 0, color: '#38bdf8', hp: 999, maxHp: 999 },
      { id: baseId + 2, kind: 'p5', x: -188, y: 3.0, z: 8, rotY: 0, color: '#0ea5e9', hp: 999, maxHp: 999 },
      { id: baseId + 3, kind: 'p6', x: -188, y: 3.2, z: -8, rotY: 0, color: '#38bdf8', hp: 999, maxHp: 999 },
      { id: baseId + 4, kind: 'p5', x: -188, y: 6.2, z: -24, rotY: 0, color: '#22c55e', hp: 999, maxHp: 999 },
      { id: baseId + 5, kind: 'm4', x: -188, y: 6.4, z: -46, rotY: 0, color: '#facc15', hp: 999, maxHp: 999 }
    );
  } else if (courseId === 4) {
    props.push(
      { id: baseId + 1, kind: 'boostpad', x: -188, y: 0.1, z: 32, rotY: 0 },
      { id: baseId + 2, kind: 'boostpad', x: -188, y: 0.1, z: 22, rotY: 0 },
      { id: baseId + 3, kind: 'm5', x: -188, y: 0, z: 4, rotY: 0, color: '#ef4444', hp: 999, maxHp: 999 },
      { id: baseId + 4, kind: 'c2', x: -188, y: 0, z: -38, rotY: 0, hp: 999, maxHp: 999 },
      { id: baseId + 5, kind: 'p5', x: -188, y: 0, z: -78, rotY: 0, color: '#22c55e', hp: 999, maxHp: 999 }
    );
  } else {
    // Course 5: Horror / Godzilla Ramp
    props.push(
      { id: baseId + 1, kind: 'boostpad', x: -188, y: 0.1, z: 28, rotY: 0 },
      { id: baseId + 2, kind: 'm4', x: -188, y: 0, z: 6, rotY: 0, color: '#b91c1c', hp: 999, maxHp: 999 },
      { id: baseId + 3, kind: 'c7', x: -188, y: 9.5, z: -26, rotY: 0, hp: 999, maxHp: 999 }
    );
  }

  return {
    ramps,
    props,
    spawnGodzilla: courseId === 5,
    horrorMode: courseId === 5,
  };
}

export function stepHighwayDragMode(
  drag: DragRaceState,
  players: OpenWorldPlayer[],
  vehicles: OpenWorldVehicle[],
  dt: number
): { toast: string | null } {
  if (drag.status === 'idle' || drag.status === 'wrecked' || drag.status === 'won') {
    return { toast: null };
  }

  if (drag.status === 'countdown') {
    drag.countdownSec = Math.max(0, drag.countdownSec - dt);
    if (drag.countdownSec <= 0) {
      drag.status = 'active';
      return { toast: 'HIGHWAY DRAG GO! Dodge oncoming traffic!' };
    }
    return { toast: null };
  }

  const lead = players[0];
  if (!lead) return { toast: null };
  drag.distanceM = Math.max(0, Math.round(drag.startZ - lead.z));
  drag.bestDistM = Math.max(drag.bestDistM, drag.distanceM);

  // Move drag traffic lanes continuously toward south (+z) along x=-5..+5
  for (const v of vehicles) {
    if (!v.id.startsWith('drag_tr_')) continue;
    v.z += 24 * dt;
    if (v.z > 130) v.z = -155;
    // Check collision against player
    if (Math.hypot(v.x - lead.x, v.z - lead.z) < 2.9 && Math.abs(v.y - lead.y) < 2.2) {
      drag.status = 'wrecked';
      lead.speed = 0;
      const pv = lead.vehicleId ? vehicles.find((x) => x.id === lead.vehicleId) : null;
      if (pv) pv.speed = 0;
      return { toast: `HIGHWAY WRECK at ${drag.distanceM}m! Tap Drag Retry!` };
    }
  }

  if (drag.distanceM >= drag.targetDistM) {
    drag.status = 'won';
    lead.cash += 500;
    lead.stuntScore += 600;
    return { toast: 'HIGHWAY DRAG VICTORY! +৳500 Prize!' };
  }
  return { toast: null };
}

export function sandboxBlocksToBuildings(blocks: SandboxBlock[], startId = 9000): CityBuilding[] {
  return blocks.map((bk, idx) => ({
    id: startId + idx,
    x: bk.x,
    z: bk.z,
    w: 3.0,
    d: 3.0,
    h: bk.y + (bk.kind === 'block_tree' ? 5.2 : 3.0),
    minY: bk.y,
    color: 0xffffff,
    roofAccent: 0xffffff,
    skipRender: true,
  }));
}

export function createSandboxBlockData(
  kind: BlockKind,
  px: number,
  py: number,
  pz: number,
  rotY: number,
  existing: SandboxBlock[],
  elapsedMs: number
): SandboxBlock {
  const rawX = px - Math.sin(rotY) * 4.5;
  const rawZ = pz - Math.cos(rotY) * 4.5;
  const gx = Math.round(rawX / 3) * 3;
  const gz = Math.round(rawZ / 3) * 3;
  let stackY = Math.max(0, Math.floor(py / 3) * 3);
  for (const b of existing) {
    if (b.x === gx && b.z === gz) {
      stackY = Math.max(stackY, b.y + 3);
    }
  }
  return {
    id: Math.floor(elapsedMs * 10) + existing.length + 1,
    kind,
    x: gx,
    y: Math.min(24, stackY),
    z: gz,
  };
}
