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
  const spawnR = sorted.length === 1 ? 5 : Math.min(14, 7 + sorted.length * 0.7);

  const karts: BumperKartState[] = sorted.map((p, i) => {
    if (sorted.length === 1) {
      return {
        id: p.id,
        slot: p.slot,
        name: p.name,
        color: p.color,
        kind: p.kind,
        x: 0,
        y: 0,
        z: spawnR,
        vx: 0,
        vy: 0,
        vz: 0,
        rotY: 0,
        ramTimer: 0,
        ramCooldown: 0,
        eliminated: false,
        eliminatedAtMs: null,
        knockouts: 0,
        lastHitBy: null,
      };
    }
    const angle = (i / Math.max(1, sorted.length)) * Math.PI * 2;
    const sx = Math.cos(angle) * spawnR;
    const sz = Math.sin(angle) * spawnR;
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color,
      kind: p.kind,
      x: sx,
      y: 0,
      z: sz,
      vx: 0,
      vy: 0,
      vz: 0,
      // Face inward toward arena center
      rotY: Math.atan2(sx, sz),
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
    countdownSec: 1.5,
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
  let bestDist = Infinity;

  if (distFromCenter < arenaRadius * 0.68) {
    // Hunt closest rival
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

  const dx = targetX - bot.x;
  const dz = targetZ - bot.z;
  const dist = Math.hypot(dx, dz) || 1;
  const moveX = dx / dist;
  const moveZ = dz / dist;
  const ram = bestDist < 10 && bot.ramCooldown <= 0 && distFromCenter < arenaRadius * 0.7;
  return { moveX, moveZ, ram };
}

export function stepBumperWorld(
  world: BumperWorldSnapshot,
  inputs: Map<string, BumperInput>,
  dtSec: number
): { next: BumperWorldSnapshot; bumpOccurred: boolean; knockoutOccurred: boolean } {
  const countdownDt = Math.min(0.5, Math.max(0.001, dtSec));
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  let bumpOccurred = false;
  let knockoutOccurred = false;

  if (world.phase === 'FINISHED') {
    return { next: world, bumpOccurred, knockoutOccurred };
  }

  if (world.phase === 'COUNTDOWN') {
    const nextCd = world.countdownSec - countdownDt;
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
  // Shrink arena steadily over 48 seconds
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
        : inputs.get(k.id) || { moveX: 0, moveZ: 0 };

    k.ramTimer = Math.max(0, k.ramTimer - dt);
    k.ramCooldown = Math.max(0, k.ramCooldown - dt);

    const cp = k.kind !== 'host' && k.kind !== 'bot' ? inp.clientPose : undefined;
    const poseValid =
      Boolean(cp) &&
      Number.isFinite(cp!.x) &&
      Number.isFinite(cp!.z) &&
      Number.isFinite(cp!.vx) &&
      Number.isFinite(cp!.vz) &&
      Number.isFinite(cp!.rotY) &&
      Math.hypot(cp!.x - k.x, cp!.z - k.z) < 6.0 &&
      Math.hypot(cp!.vx - k.vx, cp!.vz - k.vz) < 12.5;

    if (poseValid && cp) {
      k.x = Math.max(-40, Math.min(40, cp.x));
      k.z = Math.max(-40, Math.min(40, cp.z));
      k.vx = Math.max(-42, Math.min(42, cp.vx));
      k.vz = Math.max(-42, Math.min(42, cp.vz));
      k.rotY = cp.rotY;
      if (inp.ram && k.ramCooldown <= 0) {
        k.ramTimer = 0.45;
        k.ramCooldown = 2.2;
      }
    } else {
      const mag = Math.hypot(inp.moveX, inp.moveZ);
      let dirX = 0;
      let dirZ = 0;
      if (mag > 0.08) {
        const clampedMag = Math.min(1, mag);
        dirX = (inp.moveX / mag) * clampedMag;
        dirZ = (inp.moveZ / mag) * clampedMag;
        // Rotate kart nose smoothly toward desired travel vector (-sin(rotY), -cos(rotY))
        const targetRotY = Math.atan2(-dirX, -dirZ);
        let diff = targetRotY - k.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        k.rotY += diff * Math.min(1, dt * 12);
      }

      if (inp.ram && k.ramCooldown <= 0) {
        k.ramTimer = 0.45;
        k.ramCooldown = 2.2;
        const burstX = mag > 0.08 ? inp.moveX / mag : -Math.sin(k.rotY);
        const burstZ = mag > 0.08 ? inp.moveZ / mag : -Math.cos(k.rotY);
        k.vx += burstX * 26;
        k.vz += burstZ * 26;
      }

      const thrust = k.ramTimer > 0 ? 40 : 30;
      if (mag > 0.08) {
        k.vx += dirX * thrust * dt;
        k.vz += dirZ * thrust * dt;
      }

      // Damping
      const drag = Math.max(0, 1 - dt * 2.2);
      k.vx *= drag;
      k.vz *= drag;

      k.x += k.vx * dt;
      k.z += k.vz * dt;
    }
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

/**
 * 60fps Local Guest kart physics for instant steering & turbo ram response with 0ms lag.
 */
export function stepLocalBumperKart(
  kart: BumperKartState,
  inp: BumperInput,
  dtSec: number
): BumperKartState {
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  if (kart.eliminated) return kart;

  const k: BumperKartState = { ...kart };
  k.ramTimer = Math.max(0, k.ramTimer - dt);
  k.ramCooldown = Math.max(0, k.ramCooldown - dt);

  const mag = Math.hypot(inp.moveX, inp.moveZ);
  let dirX = 0;
  let dirZ = 0;
  if (mag > 0.08) {
    const clampedMag = Math.min(1, mag);
    dirX = (inp.moveX / mag) * clampedMag;
    dirZ = (inp.moveZ / mag) * clampedMag;
    const targetRotY = Math.atan2(-dirX, -dirZ);
    let diff = targetRotY - k.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    k.rotY += diff * Math.min(1, dt * 12);
  }

  if (inp.ram && k.ramCooldown <= 0) {
    k.ramTimer = 0.45;
    k.ramCooldown = 2.2;
    const burstX = mag > 0.08 ? inp.moveX / mag : -Math.sin(k.rotY);
    const burstZ = mag > 0.08 ? inp.moveZ / mag : -Math.cos(k.rotY);
    k.vx += burstX * 26;
    k.vz += burstZ * 26;
  }

  const thrust = k.ramTimer > 0 ? 40 : 30;
  if (mag > 0.08) {
    k.vx += dirX * thrust * dt;
    k.vz += dirZ * thrust * dt;
  }

  const drag = Math.max(0, 1 - dt * 2.2);
  k.vx *= drag;
  k.vz *= drag;

  k.x += k.vx * dt;
  k.z += k.vz * dt;
  return k;
}
