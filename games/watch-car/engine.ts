import {
  ARENA_RADIUS,
  CAR_COLLISION_RADIUS,
  CAR_MAX_HP,
  MATCH_DURATION_SEC,
  MAX_PROJECTILES,
} from './constants';
import { normalizeAngle, stepCarPhysics } from './enginePhysics';
import { applyDamage, triggerSkillForCar } from './engineSkills';
import {
  ProjectileState,
  SkillId,
  WatchBattleSnapshot,
  WatchCarInput,
  WatchCarState,
  WatchControlMode,
} from './types';

function createEmptyCooldowns(): Record<SkillId, number> {
  return { laser: 0, pulse: 0, booster: 0, shield: 0, railgun: 0, dragon: 0 };
}

function createCar(id: string, name: string, isPlayer: boolean, z: number, heading: number): WatchCarState {
  return {
    id,
    name,
    isPlayer,
    x: 0,
    z,
    vx: 0,
    vz: 0,
    heading,
    speed: 0,
    hp: CAR_MAX_HP,
    maxHp: CAR_MAX_HP,
    powerCoin: 0,
    expression: 'determined',
    expressionTimer: 0,
    bayOpen: 0,
    railgunCharge: 0,
    railgunFireTimer: 0,
    boostTimer: 0,
    dragonTimer: 0,
    dodgeTimer: 0,
    invulnTimer: 0,
    shieldTimer: 0,
    stunTimer: 0,
    hitFlashTimer: 0,
    cooldowns: createEmptyCooldowns(),
  };
}

function createProjectilePool(): ProjectileState[] {
  const pool: ProjectileState[] = [];
  for (let i = 0; i < MAX_PROJECTILES; i++) {
    pool.push({
      active: false,
      kind: 'laser',
      ownerId: '',
      x: 0,
      y: 0.55,
      z: 0,
      vx: 0,
      vz: 0,
      ttl: 0,
      damage: 0,
      radius: 0.5,
    });
  }
  return pool;
}

export function createInitialBattleSnapshot(startImmediately = false): WatchBattleSnapshot {
  return {
    phase: startImmediately ? 'countdown' : 'guide',
    countdown: 2.2,
    timeRemaining: MATCH_DURATION_SEC,
    slowMoTimer: 0,
    slowMoScale: 1.0,
    player: createCar('player', 'ব্লুউইল', true, 12, Math.PI),
    rival: createCar('rival', 'ব্লাড', false, -12, 0),
    projectiles: createProjectilePool(),
    pendingEffects: [],
    cameraShake: 0,
    comboCount: 0,
    lastSkillBanner: null,
  };
}

export function stepBattleWorld(
  snap: WatchBattleSnapshot,
  playerInput: WatchCarInput,
  controlMode: WatchControlMode,
  rawDt: number
): void {
  snap.pendingEffects.length = 0;

  if (snap.slowMoTimer > 0) {
    snap.slowMoTimer = Math.max(0, snap.slowMoTimer - rawDt);
    if (snap.slowMoTimer === 0) snap.slowMoScale = 1.0;
  }
  const dt = rawDt * snap.slowMoScale;
  snap.cameraShake = Math.max(0, snap.cameraShake - rawDt * 1.9);

  if (snap.lastSkillBanner) {
    snap.lastSkillBanner.timer -= rawDt;
    if (snap.lastSkillBanner.timer <= 0) snap.lastSkillBanner = null;
  }

  if (snap.phase === 'guide') return;
  if (snap.phase === 'countdown') {
    snap.countdown -= rawDt;
    if (snap.countdown <= 0) {
      snap.countdown = 0;
      snap.phase = 'fighting';
    }
    return;
  }
  if (snap.phase !== 'fighting') return;

  snap.timeRemaining = Math.max(0, snap.timeRemaining - dt);
  const { player, rival } = snap;

  let pThrottle = playerInput.throttle;
  let pSteer = playerInput.steer;

  if (controlMode === 'watch') {
    const dx = rival.x - player.x;
    const dz = rival.z - player.z;
    const dist = Math.hypot(dx, dz);
    const angleToRival = Math.atan2(dx, dz);
    const aimOffset =
      player.railgunCharge > 0 || player.dragonTimer > 0 || playerInput.triggerSkill !== null
        ? 0
        : dist > 15
        ? 0.25
        : -0.38;
    const desiredHeading = normalizeAngle(angleToRival + aimOffset);
    pSteer = Math.max(-1, Math.min(1, -normalizeAngle(desiredHeading - player.heading) * 2.3));
    pThrottle = player.dragonTimer > 0 ? 1 : dist > 14 ? 0.94 : dist < 8 ? -0.35 : 0.72;
  } else if (
    playerInput.joyX !== undefined &&
    playerInput.joyY !== undefined &&
    Math.hypot(playerInput.joyX, playerInput.joyY) > 0.12
  ) {
    // 360-degree camera-relative mobile thumbstick steering
    const camFx = playerInput.camFx ?? Math.sin(player.heading);
    const camFz = playerInput.camFz ?? Math.cos(player.heading);
    const dirX = camFx * playerInput.joyY + -camFz * playerInput.joyX;
    const dirZ = camFz * playerInput.joyY + camFx * playerInput.joyX;
    const desiredHeading = Math.atan2(dirX, dirZ);
    const diff = normalizeAngle(desiredHeading - player.heading);
    const mag = Math.min(1, Math.hypot(playerInput.joyX, playerInput.joyY));
    pSteer = Math.max(-1, Math.min(1, -diff * 2.2));
    pThrottle = mag * (0.45 + 0.55 * Math.max(0, Math.cos(diff)));
  }

  if (playerInput.triggerSkill) {
    const angleToRival = Math.atan2(rival.x - player.x, rival.z - player.z);
    if (controlMode === 'watch') {
      player.heading = angleToRival;
    } else if (playerInput.triggerSkill !== 'shield' && playerInput.triggerSkill !== 'booster') {
      // Soft aim-assist within 40 degrees so manual skill shots connect cleanly
      const diff = normalizeAngle(angleToRival - player.heading);
      if (Math.abs(diff) < 0.7) {
        player.heading = normalizeAngle(player.heading + diff * 0.85);
      }
    }
    triggerSkillForCar(player, rival, playerInput.triggerSkill, snap);
  }
  stepCarPhysics(player, rival, pThrottle, pSteer, playerInput.dodgeDir, dt, snap);

  const rdx = player.x - rival.x;
  const rdz = player.z - rival.z;
  const rDist = Math.hypot(rdx, rdz);
  const rDiff = normalizeAngle(Math.atan2(rdx, rdz) - rival.heading);
  const rSteer = Math.max(-1, Math.min(1, -rDiff * 2.1));
  const rThrottle = rDist > 13 ? 0.85 : rDist < 7 ? -0.25 : 0.62;
  const rDodge: -1 | 0 | 1 =
    player.railgunCharge > 0.4 && rival.dodgeTimer <= 0 ? (Math.random() > 0.5 ? 1 : -1) : 0;

  if (player.railgunCharge > 0.5 && rival.cooldowns.shield <= 0 && Math.random() < 0.35) {
    triggerSkillForCar(rival, player, 'shield', snap);
  } else if (Math.abs(rDiff) < 0.32 && rDist < 24) {
    if (rival.cooldowns.pulse <= 0 && rDist < 17) triggerSkillForCar(rival, player, 'pulse', snap);
    else if (rival.cooldowns.laser <= 0) triggerSkillForCar(rival, player, 'laser', snap);
  }
  if (rival.powerCoin >= 100) triggerSkillForCar(rival, player, 'dragon', snap);
  stepCarPhysics(rival, player, rThrottle, rSteer, rDodge, dt, snap);

  const cdx = rival.x - player.x;
  const cdz = rival.z - player.z;
  const cDist = Math.hypot(cdx, cdz);
  const minDist = CAR_COLLISION_RADIUS * 2;
  if (cDist < minDist && cDist > 0.001) {
    const nx = cdx / cDist;
    const nz = cdz / cDist;
    const overlap = minDist - cDist;
    player.x -= nx * overlap * 0.5;
    player.z -= nz * overlap * 0.5;
    rival.x += nx * overlap * 0.5;
    rival.z += nz * overlap * 0.5;

    if (player.dragonTimer > 0) {
      player.dragonTimer = 0;
      applyDamage(rival, player, 65, snap);
      rival.vx += nx * 26;
      rival.vz += nz * 26;
      snap.cameraShake = 0.85;
      snap.slowMoTimer = 0.65;
      snap.slowMoScale = 0.28;
      snap.pendingEffects.push({ kind: 'shockwave', x: rival.x, y: 0.7, z: rival.z, heading: player.heading, color: 0xfacc15, scale: 3.4 });
    } else if (player.boostTimer > 0) {
      player.boostTimer = 0;
      applyDamage(rival, player, 18, snap);
      rival.vx += nx * 16;
      rival.vz += nz * 16;
      snap.pendingEffects.push({ kind: 'shockwave', x: rival.x, y: 0.6, z: rival.z, heading: player.heading, color: 0x22d3ee, scale: 1.8 });
    } else if (rival.dragonTimer > 0) {
      rival.dragonTimer = 0;
      applyDamage(player, rival, 45, snap);
      player.vx -= nx * 20;
      player.vz -= nz * 20;
    } else {
      player.vx -= nx * 6;
      player.vz -= nz * 6;
      rival.vx += nx * 6;
      rival.vz += nz * 6;
    }
  }

  for (let i = 0; i < snap.projectiles.length; i++) {
    const p = snap.projectiles[i];
    if (!p.active) continue;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.ttl -= dt;
    if (p.ttl <= 0 || Math.hypot(p.x, p.z) > ARENA_RADIUS + 1) {
      p.active = false;
      continue;
    }
    const target = p.ownerId === player.id ? rival : player;
    const attacker = p.ownerId === player.id ? player : rival;
    if (Math.hypot(target.x - p.x, target.z - p.z) < CAR_COLLISION_RADIUS + p.radius) {
      p.active = false;
      applyDamage(target, attacker, p.damage, snap);
      if (p.kind === 'pulse' || p.kind === 'enemy_plasma') {
        if (target.shieldTimer <= 0 && target.invulnTimer <= 0) target.stunTimer = 0.85;
        snap.pendingEffects.push({ kind: 'electric_ring', x: p.x, y: 0.6, z: p.z, heading: 0, color: p.kind === 'pulse' ? 0x60a5fa : 0xf87171, scale: 1.6 });
      } else {
        snap.pendingEffects.push({ kind: 'spark', x: p.x, y: 0.6, z: p.z, heading: 0, color: p.kind === 'laser' ? 0x38bdf8 : 0xf87171, scale: 1.0 });
      }
    }
  }

  player.powerCoin = Math.min(100, player.powerCoin + dt * 3.5);
  rival.powerCoin = Math.min(100, rival.powerCoin + dt * 2.6);

  if (rival.hp <= 0) snap.phase = 'victory';
  else if (player.hp <= 0) snap.phase = 'defeat';
  else if (snap.timeRemaining <= 0) snap.phase = player.hp >= rival.hp ? 'victory' : 'defeat';
}
