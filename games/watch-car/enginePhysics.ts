import { ARENA_RADIUS, CAR_COLLISION_RADIUS } from './constants';
import { fireRailgunBeam } from './engineSkills';
import { SkillId, WatchBattleSnapshot, WatchCarState } from './types';

export function normalizeAngle(a: number): number {
  let res = ((a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export function stepCarPhysics(
  car: WatchCarState,
  opponent: WatchCarState,
  throttle: number,
  steer: number,
  dodgeDir: -1 | 0 | 1,
  dt: number,
  snap: WatchBattleSnapshot
): void {
  (Object.keys(car.cooldowns) as SkillId[]).forEach((k) => {
    if (car.cooldowns[k] > 0) car.cooldowns[k] = Math.max(0, car.cooldowns[k] - dt);
  });
  if (car.expressionTimer > 0) {
    car.expressionTimer = Math.max(0, car.expressionTimer - dt);
    if (car.expressionTimer === 0) car.expression = 'determined';
  }
  if (car.boostTimer > 0) car.boostTimer = Math.max(0, car.boostTimer - dt);
  if (car.dragonTimer > 0) car.dragonTimer = Math.max(0, car.dragonTimer - dt);
  if (car.dodgeTimer > 0) car.dodgeTimer = Math.max(0, car.dodgeTimer - dt);
  if (car.invulnTimer > 0) car.invulnTimer = Math.max(0, car.invulnTimer - dt);
  if (car.shieldTimer > 0) car.shieldTimer = Math.max(0, car.shieldTimer - dt);
  if (car.stunTimer > 0) car.stunTimer = Math.max(0, car.stunTimer - dt);
  if (car.hitFlashTimer > 0) car.hitFlashTimer = Math.max(0, car.hitFlashTimer - dt);
  if (car.railgunFireTimer > 0) car.railgunFireTimer = Math.max(0, car.railgunFireTimer - dt);

  if (car.railgunCharge > 0) {
    car.railgunCharge += dt / 0.24;
    car.bayOpen = Math.min(1, car.bayOpen + dt * 7);
    if (car.railgunCharge >= 1) {
      car.railgunCharge = 0;
      fireRailgunBeam(car, opponent, snap);
    }
  } else if (car.railgunFireTimer > 0) {
    car.bayOpen = 1;
  } else {
    car.bayOpen = Math.max(0, car.bayOpen - dt * 3.5);
  }

  // Crisp side dodge with invulnerability frames (i-frames)
  if (dodgeDir !== 0 && car.dodgeTimer <= 0 && car.stunTimer <= 0) {
    car.dodgeTimer = 0.55;
    car.invulnTimer = 0.35;
    const rx = Math.cos(car.heading) * dodgeDir;
    const rz = -Math.sin(car.heading) * dodgeDir;
    car.vx += rx * 21;
    car.vz += rz * 21;
    car.powerCoin = Math.min(100, car.powerCoin + 6);
    snap.pendingEffects.push({
      kind: 'wind_trail',
      x: car.x,
      y: 0.45,
      z: car.z,
      heading: car.heading,
      color: 0x38bdf8,
      scale: 0.85,
    });
  }

  const stunnedFactor = car.stunTimer > 0 ? 0.38 : 1.0;
  // Responsive arcade steering
  car.heading = normalizeAngle(car.heading - steer * 3.9 * stunnedFactor * dt);

  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const rx = Math.cos(car.heading);
  const rz = -Math.sin(car.heading);

  const accel = (car.boostTimer > 0 ? 54 : car.dragonTimer > 0 ? 68 : 42) * stunnedFactor;
  car.vx += fx * throttle * accel * dt;
  car.vz += fz * throttle * accel * dt;

  // Lateral tire grip so the car carves smoothly where steered instead of sliding sideways
  if (car.dodgeTimer <= 0) {
    const lateralSpeed = car.vx * rx + car.vz * rz;
    const grip = Math.min(1, dt * 8.5);
    car.vx -= rx * lateralSpeed * grip;
    car.vz -= rz * lateralSpeed * grip;
  }

  const drag = Math.exp(-2.8 * dt);
  car.vx *= drag;
  car.vz *= drag;
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  car.speed = Math.hypot(car.vx, car.vz);

  const dist = Math.hypot(car.x, car.z);
  const maxR = ARENA_RADIUS - CAR_COLLISION_RADIUS;
  if (dist > maxR && dist > 0.001) {
    const nx = car.x / dist;
    const nz = car.z / dist;
    car.x = nx * maxR;
    car.z = nz * maxR;
    const dot = car.vx * nx + car.vz * nz;
    if (dot > 0) {
      car.vx -= 1.65 * dot * nx;
      car.vz -= 1.65 * dot * nz;
    }
  }
}
