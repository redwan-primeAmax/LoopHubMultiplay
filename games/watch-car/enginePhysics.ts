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
  if (car.overheatedTimer > 0) {
    car.overheatedTimer = Math.max(0, car.overheatedTimer - dt);
    if (car.overheatedTimer === 0) car.weaponHeat = 35;
  } else if (car.weaponHeat > 0) {
    car.weaponHeat = Math.max(0, car.weaponHeat - 28 * dt);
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
    const chargeDuration = car.isPlayer ? 0.24 : 0.85;
    car.railgunCharge += dt / chargeDuration;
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
    car.invulnTimer = 0.38;
    const rx = Math.cos(car.heading) * dodgeDir;
    const rz = -Math.sin(car.heading) * dodgeDir;
    car.vx += rx * 20;
    car.vz += rz * 20;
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

  const stunnedFactor = car.stunTimer > 0 ? 0.42 : 1.0;
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);

  const forwardSpeed = car.vx * fx + car.vz * fz;
  const steerSign = throttle < -0.1 && forwardSpeed < -0.5 ? -1 : 1;
  const turnRate = 2.65;
  car.heading = normalizeAngle(car.heading - steer * steerSign * turnRate * stunnedFactor * dt);

  const nfx = Math.sin(car.heading);
  const nfz = Math.cos(car.heading);
  const nrx = Math.cos(car.heading);
  const nrz = -Math.sin(car.heading);

  const accel = (car.boostTimer > 0 ? 52 : car.dragonTimer > 0 ? 64 : 40) * stunnedFactor;
  car.vx += nfx * throttle * accel * dt;
  car.vz += nfz * throttle * accel * dt;

  if (car.dodgeTimer <= 0) {
    const lateralSpeed = car.vx * nrx + car.vz * nrz;
    const grip = Math.min(1, dt * 11);
    car.vx -= nrx * lateralSpeed * grip;
    car.vz -= nrz * lateralSpeed * grip;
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
      car.vx -= 1.55 * dot * nx;
      car.vz -= 1.55 * dot * nz;
    }
  }
}
