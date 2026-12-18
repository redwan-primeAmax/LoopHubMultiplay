import {
  ARENA_RADIUS,
  BOOST_PAD_COORDS,
  CAR_COLLISION_RADIUS,
  INITIAL_BOOST_FUEL,
  INITIAL_ENERGY,
  INITIAL_GUARD_METER,
  MAX_PROJECTILES,
  ROUND_1_DURATION_SEC,
  WATCH_CARS,
  WATCH_CAR_LIST,
} from './constants';
import { applyDamage, grantEnergy, grantPowerCoin, resetRoundArena, stepIntroPhase } from './engineCombat';
import { stepRivalAi } from './engineAi';
import { normalizeAngle, stepCarPhysics } from './enginePhysics';
import { handleWeaponFireInput, triggerQuickStarterAttack, triggerSkillForCar } from './engineSkills';
import {
  ProjectileState,
  SkillId,
  WatchBattleSnapshot,
  WatchCarId,
  WatchCarInput,
  WatchCarState,
  WatchControlMode,
} from './types';

function createEmptyCooldowns(): Record<SkillId, number> {
  return { laser: 0, pulse: 0, booster: 0, shield: 0, railgun: 0, dragon: 0 };
}

function createCar(id: string, carId: WatchCarId, isPlayer: boolean, z: number, heading: number): WatchCarState {
  const profile = WATCH_CARS[carId];
  return {
    id, carId, name: profile.nameBn, isPlayer,
    x: 0, z, vx: 0, vz: 0, heading, speed: 0,
    hp: profile.maxHp, maxHp: profile.maxHp,
    energy: INITIAL_ENERGY, boostFuel: INITIAL_BOOST_FUEL, guardMeter: INITIAL_GUARD_METER,
    powerCoin: 0, weaponHeat: 0, overheatedTimer: 0, consecutiveShots: 0, lastShotTimer: 0,
    isDrifting: false, driftTime: 0, driftDir: 0, slipstreamTimer: 0, wallRideTimer: 0,
    tiltAngle: 0, wheelsIntact: 4, clutchUsed: false,
    expression: 'determined', expressionTimer: 0,
    bayOpen: 0, sideBayOpen: 0, sideBayHoldTimer: 0, trunkOpen: 0, trunkHoldTimer: 0,
    gunPhase: 'closed', gunPhaseTimer: 0, gunAmmo: 0, gunWindowTimer: 0, gunShotCooldown: 0, gunCharge: 0,
    armedWeapon: 'none', quickShotCooldown: 0, fireRainTimer: 0, fireRainTick: 0,
    lightningStreamActive: false, lightningStreamTick: 0,
    microMissileAmmo: 0, microMissilePodOpen: false, darkGlowWaveTimer: 0, drillAttackTimer: 0,
    electrifiedTimer: 0, hitRecoilX: 0, hitRecoilZ: 0,
    railgunCharge: 0, railgunFireTimer: 0,
    boostTimer: 0, dragonTimer: 0, dodgeTimer: 0, invulnTimer: 0,
    shieldTimer: 0, guardBreakTimer: 0, stunTimer: 0, hitFlashTimer: 0,
    aiState: 'OPENING_LAUNCH', aiStateTimer: 1.5, aiReactionTimer: 0,
    cooldowns: createEmptyCooldowns(),
  };
}

function createProjectilePool(): ProjectileState[] {
  const pool: ProjectileState[] = [];
  for (let i = 0; i < MAX_PROJECTILES; i++) {
    pool.push({
      active: false, kind: 'laser', element: 'electric', ownerId: '', carId: 'bluewill',
      x: 0, y: 0.58, z: 0, vx: 0, vy: 0, vz: 0, ttl: 0, damage: 0, radius: 0.5, power: 1,
    });
  }
  return pool;
}

function pickRandomRivalCar(playerCarId: WatchCarId): WatchCarId {
  const others = WATCH_CAR_LIST.filter((c) => c.id !== playerCarId);
  return others[Math.floor(Math.random() * others.length)].id;
}

export function createInitialBattleSnapshot(
  startImmediately = false,
  playerCarId: WatchCarId = 'bluewill',
  explicitRivalCarId?: WatchCarId
): WatchBattleSnapshot {
  const rivalCarId = explicitRivalCarId ?? pickRandomRivalCar(playerCarId);
  return {
    phase: startImmediately ? 'intro' : 'guide',
    introTimer: startImmediately ? 6.0 : 0, countdown: 1.6,
    round: 1, playerRounds: 0, rivalRounds: 0, intermissionTimer: 0,
    roundElapsed: 0, timeRemaining: ROUND_1_DURATION_SEC,
    slowMoTimer: 0, slowMoScale: 1.0, hitStopTimer: 0,
    playerCarId, rivalCarId,
    player: createCar('player', playerCarId, true, startImmediately ? 25 : 12, Math.PI),
    rival: createCar('rival', rivalCarId, false, startImmediately ? -25 : -12, 0),
    projectiles: createProjectilePool(), pendingEffects: [], pendingAudio: [],
    coinDrop: { active: false, x: 0, z: 0, ownerId: 'neutral', ttl: 0 },
    clashPrompt: { active: false, timer: 0, progress: 0 },
    counterWindow: 0, cameraShake: 0, comboCount: 0, lastSkillBanner: null,
  };
}

export function finishIntroNow(snap: WatchBattleSnapshot): void {
  if (snap.phase !== 'intro') return;
  snap.introTimer = 0; snap.phase = 'countdown'; snap.countdown = 1.5;
  snap.player.x = 0; snap.player.z = 11.5; snap.player.speed = 0; snap.player.boostTimer = 0;
  snap.rival.x = 0; snap.rival.z = -11.5; snap.rival.speed = 0; snap.rival.boostTimer = 0;
}

function driveCarWithInput(
  car: WatchCarState,
  opp: WatchCarState,
  input: WatchCarInput,
  controlMode: WatchControlMode,
  dt: number,
  snap: WatchBattleSnapshot
): void {
  let throttle = input.throttle;
  let steer = input.steer;
  const dx = opp.x - car.x;
  const dz = opp.z - car.z;
  const dist = Math.hypot(dx, dz);
  const angleToOpp = Math.atan2(dx, dz);
  if (controlMode === 'watch') {
    const desired = normalizeAngle(angleToOpp + (input.triggerSkill ? 0 : dist > 15 ? 0.25 : -0.38));
    steer = Math.max(-1, Math.min(1, -normalizeAngle(desired - car.heading) * 2.2));
    throttle = car.dragonTimer > 0 ? 1 : dist > 14 ? 0.94 : dist < 7 ? -0.25 : 0.78;
  } else if (Math.abs(steer) > 0.1 && Math.abs(throttle) < 0.2) {
    throttle = 0.65;
  }

  if (input.quickAttack) {
    const diff = normalizeAngle(angleToOpp - car.heading);
    if (Math.abs(diff) < 0.9) car.heading = normalizeAngle(car.heading + diff * 0.75);
    triggerQuickStarterAttack(car, opp, snap);
  }

  if (input.triggerSkill) {
    const diff = normalizeAngle(angleToOpp - car.heading);
    if (controlMode === 'watch') car.heading = angleToOpp;
    else if (input.triggerSkill !== 'shield' && input.triggerSkill !== 'booster' && Math.abs(diff) < 0.9) {
      car.heading = normalizeAngle(car.heading + diff * 0.75);
    }
    const twoStep = controlMode === 'direct' && input.skillVariant !== 'special';
    triggerSkillForCar(car, opp, input.triggerSkill, snap, input.skillVariant ?? 'tap', twoStep);
  }

  handleWeaponFireInput(car, opp, snap, !!input.fireTap, !!input.fireHeld, dt);
  stepCarPhysics(car, opp, throttle, steer, input.dodgeDir, !!input.driftHeld, dt, snap);
}

export function stepBattleWorld(
  snap: WatchBattleSnapshot,
  playerInput: WatchCarInput,
  controlMode: WatchControlMode,
  rawDt: number,
  remoteRivalInput?: WatchCarInput | null,
  rivalControlMode: WatchControlMode = 'direct'
): void {
  snap.pendingEffects.length = 0;
  snap.pendingAudio.length = 0;
  if (snap.hitStopTimer > 0) { snap.hitStopTimer = Math.max(0, snap.hitStopTimer - rawDt); return; }
  if (snap.slowMoTimer > 0) {
    snap.slowMoTimer = Math.max(0, snap.slowMoTimer - rawDt);
    if (snap.slowMoTimer === 0) snap.slowMoScale = 1.0;
  }
  const dt = rawDt * snap.slowMoScale;
  if (snap.counterWindow > 0) snap.counterWindow = Math.max(0, snap.counterWindow - rawDt);
  snap.cameraShake = Math.max(0, snap.cameraShake - rawDt * 1.9);
  if (snap.lastSkillBanner) {
    snap.lastSkillBanner.timer -= rawDt;
    if (snap.lastSkillBanner.timer <= 0) snap.lastSkillBanner = null;
  }
  if (snap.phase === 'guide') return;
  if (snap.phase === 'intro') { stepIntroPhase(snap, rawDt, () => finishIntroNow(snap)); return; }
  if (snap.phase === 'round_end') {
    snap.intermissionTimer -= rawDt;
    if (snap.intermissionTimer <= 0) resetRoundArena(snap);
    return;
  }
  if (snap.phase === 'countdown') {
    snap.countdown -= rawDt;
    if (snap.countdown <= 0) { snap.countdown = 0; snap.phase = 'fighting'; }
    return;
  }
  if (snap.phase !== 'fighting') return;

  snap.roundElapsed += dt;
  snap.timeRemaining = Math.max(0, snap.timeRemaining - dt);
  const { player, rival } = snap;
  if (snap.round === 3 && snap.roundElapsed >= 30 && !snap.coinDrop.active && player.dragonTimer <= 0 && rival.dragonTimer <= 0) {
    snap.coinDrop = { active: true, x: 0, z: 0, ownerId: 'neutral', ttl: 8.0 };
    snap.pendingAudio.push('coin_drop');
    snap.lastSkillBanner = { label: 'সাডেন ডেথ গোল্ডেন কয়েন!', color: '#FACC15', timer: 1.7 };
  }

  driveCarWithInput(player, rival, playerInput, controlMode, dt, snap);
  if (remoteRivalInput) {
    driveCarWithInput(rival, player, remoteRivalInput, rivalControlMode, dt, snap);
  } else {
    stepRivalAi(rival, player, snap, dt);
  }

  // 4-Tier Ramming & CLASH!
  const cdx = rival.x - player.x;
  const cdz = rival.z - player.z;
  const cDist = Math.hypot(cdx, cdz);
  const minDist = CAR_COLLISION_RADIUS * 2;
  if (cDist < minDist && cDist > 0.001) {
    const nx = cdx / cDist; const nz = cdz / cDist;
    const overlap = minDist - cDist;
    player.x -= nx * overlap * 0.5; player.z -= nz * overlap * 0.5;
    rival.x += nx * overlap * 0.5; rival.z += nz * overlap * 0.5;
    grantEnergy(player, 10); grantEnergy(rival, 10);
    snap.pendingAudio.push('clash');
    if (player.dragonTimer > 0 && rival.dragonTimer > 0) {
      player.dragonTimer = 0; rival.dragonTimer = 0;
      player.vx -= nx * 24; player.vz -= nz * 24; rival.vx += nx * 24; rival.vz += nz * 24;
      snap.hitStopTimer = 0.09; snap.cameraShake = 0.95;
      snap.lastSkillBanner = { label: 'পাওয়ার কয়েন ক্ল্যাশ!', color: '#FDE047', timer: 1.5 };
    } else if (player.dragonTimer > 0) {
      player.dragonTimer = 0; applyDamage(rival, player, 62, snap, WATCH_CARS[player.carId].element, true);
      rival.vx += nx * 26; rival.vz += nz * 26;
    } else if (rival.dragonTimer > 0) {
      rival.dragonTimer = 0; applyDamage(player, rival, 52, snap, WATCH_CARS[rival.carId].element, true);
      player.vx -= nx * 22; player.vz -= nz * 22;
    } else if (player.boostTimer > 0 && rival.boostTimer > 0) {
      snap.hitStopTimer = 0.06; snap.clashPrompt = { active: true, timer: 1.2, progress: 0.5 };
      player.vx -= nx * 14; player.vz -= nz * 14; rival.vx += nx * 14; rival.vz += nz * 14;
    } else if (player.boostTimer > 0) {
      player.boostTimer = 0; applyDamage(rival, player, 18, snap, 'kinetic', true);
      rival.vx += nx * 18; rival.vz += nz * 18; rival.stunTimer = 0.45;
    } else if (rival.boostTimer > 0) {
      rival.boostTimer = 0; applyDamage(player, rival, 16, snap, 'kinetic', true);
      player.vx -= nx * 16; player.vz -= nz * 16; player.stunTimer = 0.45;
    } else {
      player.vx -= nx * 7; player.vz -= nz * 7; rival.vx += nx * 7; rival.vz += nz * 7;
    }
    if (player.carId === 'blood' && player.drillAttackTimer > 0 && rival.invulnTimer <= 0 && rival.shieldTimer <= 0) {
      rival.wheelsIntact = Math.max(2, rival.wheelsIntact - 1);
      applyDamage(rival, player, 10, snap, 'kinetic', false);
      snap.lastSkillBanner = { label: 'ফ্যান্টম স্ক্রু! টায়ার ড্যামেজ!', color: '#EF4444', timer: 1.0 };
    }
    if (rival.carId === 'blood' && rival.drillAttackTimer > 0 && player.invulnTimer <= 0 && player.shieldTimer <= 0) {
      player.wheelsIntact = Math.max(2, player.wheelsIntact - 1);
      applyDamage(player, rival, 10, snap, 'kinetic', false);
    }
  }

  // CLASH! prompt resolution
  if (snap.clashPrompt.active) {
    snap.clashPrompt.timer -= rawDt;
    if (playerInput.clashTap) snap.clashPrompt.progress = Math.min(1, snap.clashPrompt.progress + 0.18);
    if (remoteRivalInput?.clashTap) snap.clashPrompt.progress = Math.max(0, snap.clashPrompt.progress - 0.18);
    if (snap.clashPrompt.progress >= 1 || snap.clashPrompt.timer <= 0) {
      const playerWon = snap.clashPrompt.progress >= 0.6;
      snap.clashPrompt.active = false;
      applyDamage(playerWon ? rival : player, playerWon ? player : rival, 22, snap, 'kinetic', true);
      snap.lastSkillBanner = { label: playerWon ? 'CLASH জয়!' : 'CLASH পরাজয়!', color: playerWon ? '#FACC15' : '#EF4444', timer: 1.1 };
    }
  }

  // Physical Power Coin pickup
  if (snap.coinDrop.active) {
    snap.coinDrop.ttl -= dt;
    for (const car of [player, rival]) {
      if (Math.hypot(car.x - snap.coinDrop.x, car.z - snap.coinDrop.z) < 3.0) {
        snap.coinDrop.active = false;
        car.dragonTimer = 2.8; car.invulnTimer = 0.8;
        const opp = car.isPlayer ? rival : player;
        const ang = Math.atan2(opp.x - car.x, opp.z - car.z);
        car.heading = ang; car.vx = Math.sin(ang) * 32; car.vz = Math.cos(ang) * 32;
        snap.pendingAudio.push('coin_grab'); snap.pendingAudio.push('dragon');
        snap.lastSkillBanner = { label: WATCH_CARS[car.carId].skills.dragon.banner, color: '#FACC15', timer: 1.8 };
        break;
      }
    }
    if (snap.coinDrop.ttl <= 0) snap.coinDrop.active = false;
  }

  // Projectiles, Mines & 3D Parabolic Blue Rain Missiles
  for (let i = 0; i < snap.projectiles.length; i++) {
    const p = snap.projectiles[i];
    if (!p.active) continue;
    const target = p.ownerId === player.id ? rival : player;
    const attacker = p.ownerId === player.id ? player : rival;
    if (p.kind === 'blue_rain' || p.kind === 'homing_missile') {
      const hdx = target.x - p.x;
      const hdz = target.z - p.z;
      const hdist = Math.hypot(hdx, hdz) || 1;
      const hSpd = p.kind === 'homing_missile' ? 15.5 : (Math.hypot(p.vx, p.vz) || 18);
      const blend = Math.min(1, dt * (p.kind === 'homing_missile' ? 2.1 : 2.4));
      p.vx += ((hdx / hdist) * hSpd - p.vx) * blend;
      p.vz += ((hdz / hdist) * hSpd - p.vz) * blend;
      if (p.kind === 'blue_rain') {
        p.y += p.vy * dt;
        p.vy -= 26 * dt;
      }
    } else if (p.kind === 'fire_rain') {
      p.y += p.vy * dt;
      p.vy -= 22 * dt;
    } else if (p.kind === 'mine') {
      // Phantom Spiders actively scuttle toward the opponent when within 18m
      const sdx = target.x - p.x;
      const sdz = target.z - p.z;
      const sdist = Math.hypot(sdx, sdz) || 1;
      if (sdist < 18) {
        const spiderSpeed = 6.2;
        p.vx = (sdx / sdist) * spiderSpeed;
        p.vz = (sdz / sdist) * spiderSpeed;
      } else {
        p.vx *= 0.9;
        p.vz *= 0.9;
      }
    }
    p.x += p.vx * dt; p.z += p.vz * dt; p.ttl -= dt;
    if (p.ttl <= 0 || Math.hypot(p.x, p.z) > ARENA_RADIUS + 1) { p.active = false; continue; }

    // Destructible Phantom Spider mines: incoming shots can destroy active mines
    if (p.kind !== 'mine') {
      let destroyedMine = false;
      for (let j = 0; j < snap.projectiles.length; j++) {
        const m = snap.projectiles[j];
        if (!m.active || m.kind !== 'mine' || m.ownerId === p.ownerId) continue;
        if (Math.hypot(m.x - p.x, m.z - p.z) < p.radius + m.radius + 0.45 && p.y < 1.8) {
          m.active = false;
          p.active = false;
          destroyedMine = true;
          snap.pendingEffects.push({ kind: 'spark', x: m.x, y: 0.5, z: m.z, heading: 0, color: WATCH_CARS[attacker.carId].glowColor, scale: 1.25 });
          snap.pendingAudio.push('blast');
          break;
        }
      }
      if (destroyedMine) continue;
    }

    const hitDist = Math.hypot(target.x - p.x, target.z - p.z);
    const isAerial = p.kind === 'blue_rain' || p.kind === 'fire_rain';
    const isDirectHit = hitDist < CAR_COLLISION_RADIUS + p.radius && (!isAerial || p.y < 2.4);
    const isGroundImpact = isAerial && p.y <= 0.25;
    if (isDirectHit || isGroundImpact) {
      p.active = false;
      if (isDirectHit || hitDist < CAR_COLLISION_RADIUS + p.radius + 1.8) {
        applyDamage(target, attacker, p.damage, snap, p.element, p.power >= 2);
        if (p.kind === 'mine' && target.invulnTimer <= 0 && target.shieldTimer <= 0) {
          target.wheelsIntact = Math.max(2, target.wheelsIntact - 2);
          target.stunTimer = 1.0;
          snap.lastSkillBanner = { label: 'ফ্যান্টম স্পাইডার! টায়ার ধ্বংস!', color: '#EF4444', timer: 1.2 };
        } else if ((p.kind === 'pulse' || p.kind === 'enemy_plasma') && target.shieldTimer <= 0 && target.invulnTimer <= 0) {
          target.stunTimer = 0.8;
        }
      }
      const isElectricBlast = isAerial || p.kind === 'homing_missile' || p.power >= 2 || p.element === 'electric';
      snap.pendingEffects.push({
        kind: isElectricBlast ? 'electric_blast' : 'spark',
        x: p.x, y: Math.max(0.35, p.y), z: p.z, heading: 0,
        color: WATCH_CARS[attacker.carId].glowColor,
        scale: isAerial ? 1.55 : isElectricBlast ? 1.35 : 1.15,
      });
      if (isAerial || p.kind === 'homing_missile' || p.power >= 2) snap.pendingAudio.push('blast');
    }
  }

  for (const [px, pz] of BOOST_PAD_COORDS) {
    for (const car of [player, rival]) {
      if (car.boostTimer <= 0.2 && Math.hypot(car.x - px, car.z - pz) < 2.2) {
        car.boostTimer = 0.85; grantPowerCoin(car, 8, snap); grantEnergy(car, 12);
        car.vx += Math.sin(car.heading) * 14; car.vz += Math.cos(car.heading) * 14;
      }
    }
  }

  // Best-of-3 Round Resolution
  const roundEnded = rival.hp <= 0 || player.hp <= 0 || snap.timeRemaining <= 0;
  if (roundEnded) {
    const playerWonRound = rival.hp <= 0 || (player.hp > 0 && player.hp >= rival.hp);
    if (playerWonRound) snap.playerRounds += 1;
    else snap.rivalRounds += 1;
    if (snap.playerRounds >= 2) snap.phase = 'victory';
    else if (snap.rivalRounds >= 2) snap.phase = 'defeat';
    else {
      snap.phase = 'round_end';
      snap.intermissionTimer = 4.5;
      snap.lastSkillBanner = { label: playerWonRound ? 'রাউন্ড জয়! পিট রিপেয়ার...' : 'রাউন্ড পরাজয়! পিট রিপেয়ার...', color: '#FACC15', timer: 3.5 };
    }
  }
}
