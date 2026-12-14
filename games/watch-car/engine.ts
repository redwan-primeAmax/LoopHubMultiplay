import {
  ARENA_RADIUS,
  CAR_COLLISION_RADIUS,
  MATCH_DURATION_SEC,
  MAX_PROJECTILES,
  WATCH_SKILLS,
} from './constants';
import {
  ProjectileState,
  SkillId,
  WatchBattleSnapshot,
  WatchCarInput,
  WatchCarState,
  WatchControlMode,
} from './types';
import { watchCarAudio } from './watchCarAudio';

function createEmptyCooldowns(): Record<SkillId, number> {
  return {
    laser: 0,
    pulse: 0,
    booster: 0,
    railgun: 0,
    dragon: 0,
  };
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
    hp: 100,
    maxHp: 100,
    powerCoin: 0,
    expression: 'determined',
    expressionTimer: 0,
    bayOpen: 0,
    railgunCharge: 0,
    railgunFireTimer: 0,
    boostTimer: 0,
    dragonTimer: 0,
    dodgeTimer: 0,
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
    player: createCar('player', 'ব্লুউইল', true, 12, Math.PI),
    rival: createCar('rival', 'ব্লাড', false, -12, 0),
    projectiles: createProjectilePool(),
    pendingEffects: [],
    cameraShake: 0,
    comboCount: 0,
    lastSkillBanner: null,
  };
}

function spawnProjectile(
  pool: ProjectileState[],
  kind: ProjectileState['kind'],
  ownerId: string,
  x: number,
  z: number,
  vx: number,
  vz: number,
  damage: number,
  radius: number,
  ttl: number
): void {
  for (let i = 0; i < pool.length; i++) {
    if (!pool[i].active) {
      const p = pool[i];
      p.active = true;
      p.kind = kind;
      p.ownerId = ownerId;
      p.x = x;
      p.y = 0.56;
      p.z = z;
      p.vx = vx;
      p.vz = vz;
      p.damage = damage;
      p.radius = radius;
      p.ttl = ttl;
      return;
    }
  }
}

function normalizeAngle(a: number): number {
  let res = ((a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (res < -Math.PI) res += Math.PI * 2;
  return res;
}

function getCooldown(skill: SkillId): number {
  return WATCH_SKILLS.find((s) => s.id === skill)?.cooldown ?? 1.0;
}

function applyDamage(
  target: WatchCarState,
  attacker: WatchCarState,
  amount: number,
  snap: WatchBattleSnapshot
): void {
  target.hp = Math.max(0, target.hp - amount);
  target.hitFlashTimer = 0.18;
  target.expression = 'hit';
  target.expressionTimer = 0.5;
  attacker.powerCoin = Math.min(100, attacker.powerCoin + amount * 1.45);
  if (attacker.isPlayer) {
    snap.comboCount += 1;
  }
  watchCarAudio.playHit();
}

function triggerSkillForCar(
  car: WatchCarState,
  opponent: WatchCarState,
  skill: SkillId,
  snap: WatchBattleSnapshot
): void {
  if (car.stunTimer > 0) return;
  if (car.cooldowns[skill] > 0) return;

  if (skill === 'dragon') {
    if (car.powerCoin < 100) return;
    car.powerCoin = 0;
    car.dragonTimer = 1.45;
    car.cooldowns.dragon = getCooldown('dragon');
    car.expression = 'dragon';
    car.expressionTimer = 1.6;
    const angleToOpp = Math.atan2(opponent.x - car.x, opponent.z - car.z);
    car.heading = angleToOpp;
    car.vx = Math.sin(angleToOpp) * 34;
    car.vz = Math.cos(angleToOpp) * 34;
    snap.pendingEffects.push({
      kind: 'dragon_aura',
      x: car.x,
      y: 0.65,
      z: car.z,
      heading: car.heading,
      color: 0xfacc15,
      scale: 1.4,
    });
    if (car.isPlayer) {
      snap.lastSkillBanner = { label: 'পাওয়ার কয়েন: ব্লু ড্রাগন রাশ!', color: '#FACC15', timer: 1.6 };
      watchCarAudio.playDragonRush();
    }
    return;
  }

  car.cooldowns[skill] = getCooldown(skill);

  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);

  if (skill === 'laser') {
    car.expression = 'attack';
    car.expressionTimer = 0.45;
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);
    const kind = car.isPlayer ? 'laser' : 'enemy_bolt';
    spawnProjectile(
      snap.projectiles,
      kind,
      car.id,
      car.x + fx * 1.9 + rx * 0.48,
      car.z + fz * 1.9 + rz * 0.48,
      fx * 42,
      fz * 42,
      5,
      0.55,
      1.15
    );
    spawnProjectile(
      snap.projectiles,
      kind,
      car.id,
      car.x + fx * 1.9 - rx * 0.48,
      car.z + fz * 1.9 - rz * 0.48,
      fx * 42,
      fz * 42,
      5,
      0.55,
      1.15
    );
    if (car.isPlayer) watchCarAudio.playLaser();
  } else if (skill === 'pulse') {
    car.expression = 'attack';
    car.expressionTimer = 0.7;
    car.bayOpen = 0.8;
    const kind = car.isPlayer ? 'pulse' : 'enemy_plasma';
    spawnProjectile(
      snap.projectiles,
      kind,
      car.id,
      car.x + fx * 2.1,
      car.z + fz * 2.1,
      fx * 30,
      fz * 30,
      12,
      0.95,
      1.4
    );
    snap.pendingEffects.push({
      kind: 'electric_ring',
      x: car.x + fx * 1.8,
      y: 0.55,
      z: car.z + fz * 1.8,
      heading: car.heading,
      color: car.isPlayer ? 0x60a5fa : 0xf87171,
      scale: 1.0,
    });
    if (car.isPlayer) {
      snap.lastSkillBanner = { label: 'ইলেকট্রিক পালস!', color: '#60A5FA', timer: 1.1 };
      watchCarAudio.playPulse();
    }
  } else if (skill === 'booster') {
    car.boostTimer = 1.35;
    car.expression = 'boost';
    car.expressionTimer = 1.35;
    car.vx += fx * 24;
    car.vz += fz * 24;
    snap.pendingEffects.push({
      kind: 'wind_trail',
      x: car.x,
      y: 0.5,
      z: car.z,
      heading: car.heading,
      color: 0x22d3ee,
      scale: 1.2,
    });
    if (car.isPlayer) {
      snap.lastSkillBanner = { label: 'ব্লু উইন্ড বুস্টার!', color: '#22D3EE', timer: 1.2 };
      watchCarAudio.playBooster();
    }
  } else if (skill === 'railgun') {
    // Initiate 0.24s charge-up, weapon bays slide open, then fire beam!
    car.railgunCharge = 0.01;
    car.expression = 'attack';
    car.expressionTimer = 1.1;
    if (car.isPlayer) {
      snap.lastSkillBanner = { label: 'ব্লু বাস্টার রেলগান!', color: '#38BDF8', timer: 1.5 };
      watchCarAudio.playRailgunCharge();
    }
  }
}

function fireRailgunBeam(
  car: WatchCarState,
  opponent: WatchCarState,
  snap: WatchBattleSnapshot
): void {
  car.railgunFireTimer = 0.34;
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);

  // Recoil kickback
  car.vx -= fx * 7.5;
  car.vz -= fz * 7.5;
  snap.cameraShake = Math.max(snap.cameraShake, 0.55);

  snap.pendingEffects.push({
    kind: 'railgun_beam',
    x: car.x + fx * 1.4,
    y: 0.62,
    z: car.z + fz * 1.4,
    heading: car.heading,
    color: car.isPlayer ? 0x38bdf8 : 0xef4444,
    scale: 1.0,
  });

  // Ray-circle hit check along 32m forward corridor
  const dx = opponent.x - car.x;
  const dz = opponent.z - car.z;
  const proj = dx * fx + dz * fz;
  if (proj > 0 && proj < 34) {
    const perp = Math.abs(dx * -fz + dz * fx);
    if (perp < CAR_COLLISION_RADIUS + 1.35) {
      applyDamage(opponent, car, 24, snap);
      opponent.vx += fx * 16;
      opponent.vz += fz * 16;
      snap.pendingEffects.push({
        kind: 'shockwave',
        x: opponent.x,
        y: 0.6,
        z: opponent.z,
        heading: car.heading,
        color: 0xe0f2fe,
        scale: 2.4,
      });
    }
  }

  if (car.isPlayer) watchCarAudio.playRailgunFire();
}

function stepCarPhysics(
  car: WatchCarState,
  opponent: WatchCarState,
  throttle: number,
  steer: number,
  dodgeDir: -1 | 0 | 1,
  dt: number,
  snap: WatchBattleSnapshot
): void {
  // Cooldowns & status timers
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
  if (car.stunTimer > 0) car.stunTimer = Math.max(0, car.stunTimer - dt);
  if (car.hitFlashTimer > 0) car.hitFlashTimer = Math.max(0, car.hitFlashTimer - dt);
  if (car.railgunFireTimer > 0) car.railgunFireTimer = Math.max(0, car.railgunFireTimer - dt);

  // Railgun charge sequence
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

  // Dodge impulse
  if (dodgeDir !== 0 && car.dodgeTimer <= 0 && car.stunTimer <= 0) {
    car.dodgeTimer = 0.55;
    const rx = Math.cos(car.heading) * dodgeDir;
    const rz = -Math.sin(car.heading) * dodgeDir;
    car.vx += rx * 19;
    car.vz += rz * 19;
    car.powerCoin = Math.min(100, car.powerCoin + 5);
    snap.pendingEffects.push({
      kind: 'wind_trail',
      x: car.x,
      y: 0.45,
      z: car.z,
      heading: car.heading,
      color: 0x38bdf8,
      scale: 0.8,
    });
  }

  const stunnedFactor = car.stunTimer > 0 ? 0.35 : 1.0;
  const maxTurn = 3.2 * stunnedFactor;
  car.heading = normalizeAngle(car.heading - steer * maxTurn * dt);

  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const accel = (car.boostTimer > 0 ? 48 : car.dragonTimer > 0 ? 60 : 30) * stunnedFactor;
  car.vx += fx * throttle * accel * dt;
  car.vz += fz * throttle * accel * dt;

  // Damping
  const drag = Math.exp(-3.1 * dt);
  car.vx *= drag;
  car.vz *= drag;

  car.x += car.vx * dt;
  car.z += car.vz * dt;
  car.speed = Math.hypot(car.vx, car.vz);

  // Arena circular barrier bounce
  const distFromCenter = Math.hypot(car.x, car.z);
  const maxR = ARENA_RADIUS - CAR_COLLISION_RADIUS;
  if (distFromCenter > maxR && distFromCenter > 0.001) {
    const nx = car.x / distFromCenter;
    const nz = car.z / distFromCenter;
    car.x = nx * maxR;
    car.z = nz * maxR;
    const dot = car.vx * nx + car.vz * nz;
    if (dot > 0) {
      car.vx -= 1.65 * dot * nx;
      car.vz -= 1.65 * dot * nz;
    }
  }
}

export function stepBattleWorld(
  snap: WatchBattleSnapshot,
  playerInput: WatchCarInput,
  controlMode: WatchControlMode,
  dt: number
): void {
  snap.pendingEffects.length = 0;
  snap.cameraShake = Math.max(0, snap.cameraShake - dt * 1.9);

  if (snap.lastSkillBanner) {
    snap.lastSkillBanner.timer -= dt;
    if (snap.lastSkillBanner.timer <= 0) snap.lastSkillBanner = null;
  }

  if (snap.phase === 'guide') return;

  if (snap.phase === 'countdown') {
    snap.countdown -= dt;
    if (snap.countdown <= 0) {
      snap.countdown = 0;
      snap.phase = 'fighting';
    }
    return;
  }

  if (snap.phase !== 'fighting') return;

  snap.timeRemaining = Math.max(0, snap.timeRemaining - dt);

  const { player, rival } = snap;

  // 1. Player control (Watch Command Auto-Orbit vs Direct Manual Control)
  let pThrottle = playerInput.throttle;
  let pSteer = playerInput.steer;

  if (controlMode === 'watch') {
    const dx = rival.x - player.x;
    const dz = rival.z - player.z;
    const dist = Math.hypot(dx, dz);
    const angleToRival = Math.atan2(dx, dz);

    // If charging railgun or dragon rushing, lock aim straight at rival!
    const aimOffset =
      player.railgunCharge > 0 || player.dragonTimer > 0 || playerInput.triggerSkill !== null
        ? 0
        : dist > 15
        ? 0.22
        : -0.35;
    const desiredHeading = normalizeAngle(angleToRival + aimOffset);
    const diff = normalizeAngle(desiredHeading - player.heading);
    pSteer = Math.max(-1, Math.min(1, -diff * 2.4));
    pThrottle = player.dragonTimer > 0 ? 1 : dist > 14 ? 0.92 : dist < 8 ? -0.35 : 0.68;
  }

  if (playerInput.triggerSkill) {
    // Auto-align slightly toward rival when triggering skill in Watch Mode
    if (controlMode === 'watch') {
      player.heading = Math.atan2(rival.x - player.x, rival.z - player.z);
    }
    triggerSkillForCar(player, rival, playerInput.triggerSkill, snap);
  }

  stepCarPhysics(player, rival, pThrottle, pSteer, playerInput.dodgeDir, dt, snap);

  // 2. Rival AI (Blood)
  const rdx = player.x - rival.x;
  const rdz = player.z - rival.z;
  const rDist = Math.hypot(rdx, rdz);
  const angleToPlayer = Math.atan2(rdx, rdz);
  const rDiff = normalizeAngle(angleToPlayer - rival.heading);
  const rSteer = Math.max(-1, Math.min(1, -rDiff * 2.1));
  const rThrottle = rDist > 13 ? 0.85 : rDist < 7 ? -0.25 : 0.62;
  const rDodge: -1 | 0 | 1 =
    player.railgunCharge > 0.45 && rival.dodgeTimer <= 0
      ? Math.random() > 0.5
        ? 1
        : -1
      : 0;

  if (Math.abs(rDiff) < 0.32 && rDist < 24) {
    if (rival.cooldowns.pulse <= 0 && rDist < 17) {
      triggerSkillForCar(rival, player, 'pulse', snap);
    } else if (rival.cooldowns.laser <= 0) {
      triggerSkillForCar(rival, player, 'laser', snap);
    }
  }
  if (rival.powerCoin >= 100) {
    triggerSkillForCar(rival, player, 'dragon', snap);
  }

  stepCarPhysics(rival, player, rThrottle, rSteer, rDodge, dt, snap);

  // 3. Car-to-Car collision & ramming damage (Booster / Dragon Rush)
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
      applyDamage(rival, player, 38, snap);
      rival.vx += nx * 24;
      rival.vz += nz * 24;
      snap.cameraShake = 0.75;
      snap.pendingEffects.push({
        kind: 'shockwave',
        x: rival.x,
        y: 0.7,
        z: rival.z,
        heading: player.heading,
        color: 0xfacc15,
        scale: 3.2,
      });
    } else if (player.boostTimer > 0) {
      player.boostTimer = 0;
      applyDamage(rival, player, 14, snap);
      rival.vx += nx * 16;
      rival.vz += nz * 16;
      snap.pendingEffects.push({
        kind: 'shockwave',
        x: rival.x,
        y: 0.6,
        z: rival.z,
        heading: player.heading,
        color: 0x22d3ee,
        scale: 1.8,
      });
    } else if (rival.dragonTimer > 0) {
      rival.dragonTimer = 0;
      applyDamage(player, rival, 26, snap);
      player.vx -= nx * 20;
      player.vz -= nz * 20;
    } else {
      player.vx -= nx * 6;
      player.vz -= nz * 6;
      rival.vx += nx * 6;
      rival.vz += nz * 6;
    }
  }

  // 4. Projectiles update & hit detection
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
    const hitDist = Math.hypot(target.x - p.x, target.z - p.z);
    if (hitDist < CAR_COLLISION_RADIUS + p.radius) {
      p.active = false;
      applyDamage(target, attacker, p.damage, snap);
      if (p.kind === 'pulse' || p.kind === 'enemy_plasma') {
        target.stunTimer = 0.85;
        snap.pendingEffects.push({
          kind: 'electric_ring',
          x: p.x,
          y: 0.6,
          z: p.z,
          heading: 0,
          color: p.kind === 'pulse' ? 0x60a5fa : 0xf87171,
          scale: 1.6,
        });
      } else {
        snap.pendingEffects.push({
          kind: 'spark',
          x: p.x,
          y: 0.6,
          z: p.z,
          heading: 0,
          color: p.kind === 'laser' ? 0x38bdf8 : 0xf87171,
          scale: 1.0,
        });
      }
    }
  }

  // 5. Passive Power Coin trickle
  player.powerCoin = Math.min(100, player.powerCoin + dt * 3.5);
  rival.powerCoin = Math.min(100, rival.powerCoin + dt * 2.8);

  // 6. Victory / Defeat check
  if (rival.hp <= 0) {
    snap.phase = 'victory';
  } else if (player.hp <= 0) {
    snap.phase = 'defeat';
  } else if (snap.timeRemaining <= 0) {
    snap.phase = player.hp >= rival.hp ? 'victory' : 'defeat';
  }
}
