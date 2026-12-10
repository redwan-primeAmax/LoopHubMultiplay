import { PlayerInfo } from '@/lib/p2p/types';
import {
  BumperInput,
  BumperKartState,
  BumperPhase,
  BumperWorldSnapshot,
  INITIAL_ARENA_RADIUS,
  MIN_ARENA_RADIUS,
} from './types';

export function createInitialBumperWorld(players: PlayerInfo[]): BumperWorldSnapshot {
  const sorted = [...players].sort((a, b) => a.slot - b.slot);
  const spawnR = Math.min(14, 7 + sorted.length * 0.7);

  const karts: BumperKartState[] = sorted.map((p, i) => {
    const angle = (i / Math.max(1, sorted.length)) * Math.PI * 2;
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color,
      kind: p.kind,
      x: Math.cos(angle) * spawnR,
      y: 0,
      z: Math.sin(angle) * spawnR,
      vx: 0,
      vy: 0,
      vz: 0,
      // Face inward toward arena center
      rotY: Math.atan2(Math.cos(angle), Math.sin(angle)),
      ramTimer: 0,
      ramCooldown: 0,
      eliminated: false,
      eliminatedAtMs: null,
      knockouts: 0,
      lastHitBy: null,
    };
  });

  return {
    phase: 'COUNTDOWN',
    countdownSec: 3.0,
    elapsedMs: 0,
    arenaRadius: INITIAL_ARENA_RADIUS,
    winnerId: null,
    karts,
  };
}

function computeBotBumperInput(
  bot: BumperKartState,
  allKarts: BumperKartState[],
  arenaRadius: number
): BumperInput {
  const distFromCenter = Math.hypot(bot.x, bot.z);
  let targetX = 0;
  let targetZ = 0;

  if (distFromCenter < arenaRadius * 0.65) {
    // Hunt closest rival
    let bestDist = Infinity;
    for (const other of allKarts) {
      if (other.id === bot.id || other.eliminated) continue;
      const d = Math.hypot(other.x - bot.x, other.z - bot.z);
      if (d < bestDist) {
        bestDist = d;
        targetX = other.x;
        targetZ = other.z;
      }
    }
  }

  const desiredAngle = Math.atan2(bot.x - targetX, bot.z - targetZ);
  let diff = desiredAngle - bot.rotY;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const turn = Math.abs(diff) < 0.12 ? 0 : diff > 0 ? -1 : 1;
  const ram = Math.abs(diff) < 0.35 && bot.ramCooldown <= 0 && distFromCenter < arenaRadius * 0.72;
  return { forward: 1, turn, ram };
}

export function stepBumperWorld(
  world: BumperWorldSnapshot,
  inputs: Map<string, BumperInput>,
  dtSec: number
): { next: BumperWorldSnapshot; bumpOccurred: boolean; knockoutOccurred: boolean } {
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  let bumpOccurred = false;
  let knockoutOccurred = false;

  if (world.phase === 'FINISHED') {
    return { next: world, bumpOccurred, knockoutOccurred };
  }

  if (world.phase === 'COUNTDOWN') {
    const nextCd = world.countdownSec - dt;
    if (nextCd <= 0) {
      return {
        next: { ...world, phase: 'PLAYING', countdownSec: 0 },
        bumpOccurred,
        knockoutOccurred,
      };
    }
    return { next: { ...world, countdownSec: nextCd }, bumpOccurred, knockoutOccurred };
  }

  const nextElapsed = world.elapsedMs + dt * 1000;
  // Shrink arena steadily over 45 seconds
  const shrinkRate = (INITIAL_ARENA_RADIUS - MIN_ARENA_RADIUS) / 48;
  const arenaRadius = Math.max(
    MIN_ARENA_RADIUS,
    INITIAL_ARENA_RADIUS - (nextElapsed / 1000) * shrinkRate
  );

  const karts = world.karts.map((k) => ({ ...k }));

  for (const k of karts) {
    if (k.eliminated) {
      // Falling animation off the sky ring
      k.vy -= 30 * dt;
      k.y += k.vy * dt;
      k.x += k.vx * dt;
      k.z += k.vz * dt;
      continue;
    }

    const inp: BumperInput =
      k.kind === 'bot'
        ? computeBotBumperInput(k, karts, arenaRadius)
        : inputs.get(k.id) || { forward: 0, turn: 0 };

    k.ramTimer = Math.max(0, k.ramTimer - dt);
    k.ramCooldown = Math.max(0, k.ramCooldown - dt);

    k.rotY -= inp.turn * 3.1 * dt;

    if (inp.ram && k.ramCooldown <= 0) {
      k.ramTimer = 0.45;
      k.ramCooldown = 2.4;
      k.vx -= Math.sin(k.rotY) * 24;
      k.vz -= Math.cos(k.rotY) * 24;
    }

    const thrust = k.ramTimer > 0 ? 34 : 24;
    if (inp.forward !== 0) {
      k.vx -= Math.sin(k.rotY) * inp.forward * thrust * dt;
      k.vz -= Math.cos(k.rotY) * inp.forward * thrust * dt;
    }

    // Damping
    const drag = Math.max(0, 1 - dt * 2.1);
    k.vx *= drag;
    k.vz *= drag;

    k.x += k.vx * dt;
    k.z += k.vz * dt;
  }

  // Elastic Kart-to-Kart Bumper Collisions!
  const kartRadius = 1.35;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      if (a.eliminated || b.eliminated) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minDist = kartRadius * 2;
      if (dist > 0.001 && dist < minDist) {
        bumpOccurred = true;
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minDist - dist) / 2;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const relVel = rvx * nx + rvz * nz;
        if (relVel < 0) {
          const aBoost = a.ramTimer > 0 ? 1.85 : 1.0;
          const bBoost = b.ramTimer > 0 ? 1.85 : 1.0;
          const baseImpulse = -relVel * 1.15 + 6.5;
          a.vx -= nx * baseImpulse * bBoost;
          a.vz -= nz * baseImpulse * bBoost;
          b.vx += nx * baseImpulse * aBoost;
          b.vz += nz * baseImpulse * aBoost;
          a.lastHitBy = b.id;
          b.lastHitBy = a.id;
        }
      }
    }
  }

  // Check ring fall-offs
  for (const k of karts) {
    if (k.eliminated) continue;
    const dist = Math.hypot(k.x, k.z);
    if (dist > arenaRadius + 0.65) {
      k.eliminated = true;
      k.eliminatedAtMs = Math.round(nextElapsed);
      k.vy = -2;
      knockoutOccurred = true;
      if (k.lastHitBy) {
        const attacker = karts.find((o) => o.id === k.lastHitBy);
        if (attacker) attacker.knockouts += 1;
      }
    }
  }

  const survivors = karts.filter((k) => !k.eliminated);
  let phase: BumperPhase = world.phase;
  let winnerId = world.winnerId;

  if (karts.length > 1 && survivors.length <= 1) {
    phase = 'FINISHED';
    winnerId = survivors[0]?.id ?? null;
  } else if (karts.length === 1 && survivors.length === 0) {
    phase = 'FINISHED';
    winnerId = null;
  }

  return {
    next: {
      phase,
      countdownSec: 0,
      elapsedMs: nextElapsed,
      arenaRadius,
      winnerId,
      karts,
    },
    bumpOccurred,
    knockoutOccurred,
  };
}
