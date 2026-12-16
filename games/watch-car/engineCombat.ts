import {
  CONSECUTIVE_SHOT_WINDOW_SEC,
  INITIAL_ENERGY,
  R1_TO_R2_COIN_CARRY,
  ROUND_1_DURATION_SEC,
  ROUND_2_DURATION_SEC,
  FALLOFF_DISTANCE_M,
  FALLOFF_MULTIPLIER,
  GUARD_BREAK_DMG_MULT,
  GUARD_BREAK_STAGGER_SEC,
  OVERHEAT_STALL_SEC,
  R1_COIN_CAP,
  REDLINE_DMG_MULT,
  REDLINE_THRESHOLD,
  WATCH_CARS,
} from './constants';
import { ElementType, WatchBattleSnapshot, WatchCarState } from './types';

export function grantEnergy(car: WatchCarState, delta: number): void {
  car.energy = Math.max(0, Math.min(100, car.energy + delta));
}

export function grantPowerCoin(car: WatchCarState, delta: number, snap: WatchBattleSnapshot): void {
  const cap = snap.round === 1 ? R1_COIN_CAP : 100;
  car.powerCoin = Math.max(0, Math.min(cap, car.powerCoin + delta));
}

export function applyWeaponHeat(car: WatchCarState, baseHeat: number, snap: WatchBattleSnapshot): boolean {
  if (baseHeat <= 0) return false;
  const taxMult = car.lastShotTimer > 0
    ? car.consecutiveShots >= 2 ? 1.8 : 1.35
    : 1.0;
  car.consecutiveShots = car.lastShotTimer > 0 ? Math.min(4, car.consecutiveShots + 1) : 1;
  car.lastShotTimer = CONSECUTIVE_SHOT_WINDOW_SEC;
  car.weaponHeat = Math.min(100, car.weaponHeat + baseHeat * taxMult);
  if (car.weaponHeat >= 100) {
    car.overheatedTimer = OVERHEAT_STALL_SEC;
    snap.pendingAudio.push('overheat');
    if (car.isPlayer) {
      snap.lastSkillBanner = { label: 'ওয়েপন ওভারহিট! (2.2s)', color: '#EF4444', timer: 1.4 };
    }
    return true;
  }
  return false;
}

export function computeDamageOutput(
  attacker: WatchCarState,
  target: WatchCarState,
  baseDamage: number,
  distanceM: number
): number {
  let dmg = baseDamage;
  if (distanceM > FALLOFF_DISTANCE_M) {
    dmg *= FALLOFF_MULTIPLIER;
  }
  if (attacker.weaponHeat >= REDLINE_THRESHOLD && attacker.overheatedTimer <= 0) {
    dmg *= REDLINE_DMG_MULT;
  }
  if (target.guardBreakTimer > 0) {
    dmg *= GUARD_BREAK_DMG_MULT;
  }
  return dmg;
}

export function applyDamage(
  target: WatchCarState,
  attacker: WatchCarState,
  amount: number,
  snap: WatchBattleSnapshot,
  element: ElementType = WATCH_CARS[attacker.carId].element,
  isHeavy = false
): void {
  // Perfect 2-Wheel Tilt / Evade i-frames
  if (target.invulnTimer > 0) {
    grantEnergy(target, 25);
    grantPowerCoin(target, 16, snap);
    if (target.isPlayer) {
      snap.counterWindow = 0.65;
      snap.slowMoTimer = 0.34;
      snap.slowMoScale = 0.28;
      snap.lastSkillBanner = { label: 'পারফেক্ট ডজ! COUNTER!', color: '#38BDF8', timer: 1.15 };
    }
    snap.pendingAudio.push('dodge');
    snap.pendingEffects.push({
      kind: 'wind_trail',
      x: target.x,
      y: 0.7,
      z: target.z,
      heading: target.heading,
      color: 0x38bdf8,
      scale: 1.2,
    });
    return;
  }

  let finalDmg = amount * WATCH_CARS[target.carId].armorFactor;
  if (element === 'electric' && target.carId === 'blood') finalDmg *= 1.18;
  else if (element === 'fire' && target.carId === 'bluewill') finalDmg *= 1.14;

  // Guard / Just-Guard resolution
  if (target.shieldTimer > 0) {
    const isJustGuard = target.shieldTimer > 1.15;
    if (isJustGuard) {
      finalDmg = 0;
      grantEnergy(target, 20);
      grantPowerCoin(target, 18, snap);
      if (target.isPlayer) {
        snap.counterWindow = 0.65;
        snap.slowMoTimer = 0.32;
        snap.slowMoScale = 0.32;
        snap.lastSkillBanner = { label: 'জাস্ট-গার্ড! COUNTER!', color: '#34D399', timer: 1.15 };
      }
      snap.pendingAudio.push('shield');
    } else {
      target.guardMeter = Math.max(0, target.guardMeter - (isHeavy ? 42 : 22));
      finalDmg *= 0.25;
      if (target.guardMeter <= 0) {
        target.shieldTimer = 0;
        target.guardBreakTimer = GUARD_BREAK_STAGGER_SEC;
        target.stunTimer = 1.2;
        snap.hitStopTimer = 0.08;
        snap.lastSkillBanner = { label: 'গার্ড ব্রেক!', color: '#F87171', timer: 1.25 };
      }
    }
    snap.pendingEffects.push({
      kind: 'electric_ring',
      x: target.x,
      y: 0.7,
      z: target.z,
      heading: 0,
      color: isJustGuard ? 0x34d399 : 0xf87171,
      scale: isJustGuard ? 2.1 : 1.5,
    });
    if (finalDmg === 0) return;
  }

  target.hp = Math.max(0, target.hp - finalDmg);
  target.hitFlashTimer = 0.25;
  target.expression = 'hit';
  target.expressionTimer = 0.65;

  const rdx = target.x - attacker.x;
  const rdz = target.z - attacker.z;
  const rDist = Math.hypot(rdx, rdz);
  const recoilMag = isHeavy ? 0.85 : 0.38;
  if (rDist > 0.001) {
    target.hitRecoilX += (rdx / rDist) * recoilMag;
    target.hitRecoilZ += (rdz / rDist) * recoilMag;
  } else {
    target.hitRecoilX += Math.sin(attacker.heading) * recoilMag;
    target.hitRecoilZ += Math.cos(attacker.heading) * recoilMag;
  }

  snap.pendingAudio.push('hit');
  if (isHeavy) {
    snap.hitStopTimer = Math.max(snap.hitStopTimer, 0.065);
    snap.pendingAudio.push('blast');
  }
  if (element === 'electric') {
    target.electrifiedTimer = Math.max(target.electrifiedTimer, isHeavy ? 0.9 : 0.45);
    snap.pendingAudio.push('electric_crackle');
  }

  grantPowerCoin(attacker, finalDmg * 0.42, snap);
  grantPowerCoin(target, finalDmg * 0.35, snap);

  // Round 2+ Anime Clutch Stand-Up once at <= 10% HP
  if (snap.round >= 2 && !target.clutchUsed && target.hp > 0 && target.hp <= target.maxHp * 0.1) {
    target.clutchUsed = true;
    target.invulnTimer = 0.9;
    grantEnergy(target, 35);
    snap.lastSkillBanner = {
      label: `${target.name}: হাল ছাড়ব না!`,
      color: WATCH_CARS[target.carId].accentHex,
      timer: 1.4,
    };
  }

  if (attacker.isPlayer) snap.comboCount += 1;
  else snap.comboCount = 0;
}

export function resetRoundArena(snap: WatchBattleSnapshot): void {
  const nextRound = (snap.round + 1) as 2 | 3;
  snap.round = nextRound;
  snap.roundElapsed = 0;
  snap.timeRemaining = nextRound === 2 ? ROUND_2_DURATION_SEC : ROUND_1_DURATION_SEC;
  snap.coinDrop.active = false;
  snap.clashPrompt.active = false;
  snap.projectiles.forEach((p) => { p.active = false; });
  const resetCar = (car: WatchCarState, z: number, heading: number) => {
    car.x = 0; car.z = z; car.vx = 0; car.vz = 0; car.heading = heading; car.speed = 0;
    car.hp = car.maxHp; car.energy = INITIAL_ENERGY; car.weaponHeat = 0; car.overheatedTimer = 0;
    car.wheelsIntact = 4; car.guardMeter = 100; car.guardBreakTimer = 0; car.stunTimer = 0;
    car.sideBayOpen = 0; car.sideBayHoldTimer = 0; car.trunkOpen = 0; car.trunkHoldTimer = 0;
    car.gunPhase = 'closed'; car.gunPhaseTimer = 0; car.gunAmmo = 0; car.gunWindowTimer = 0; car.gunShotCooldown = 0; car.gunCharge = 0;
    car.armedWeapon = 'none'; car.quickShotCooldown = 0; car.fireRainTimer = 0; car.fireRainTick = 0;
    car.lightningStreamActive = false; car.lightningStreamTick = 0;
    car.microMissileAmmo = 0; car.microMissilePodOpen = false; car.darkGlowWaveTimer = 0; car.drillAttackTimer = 0;
    car.electrifiedTimer = 0; car.hitRecoilX = 0; car.hitRecoilZ = 0;
    car.powerCoin = Math.min(R1_TO_R2_COIN_CARRY, car.powerCoin);
    car.aiState = 'OPENING_LAUNCH';
  };
  resetCar(snap.player, 11.5, Math.PI);
  resetCar(snap.rival, -11.5, 0);
  snap.phase = 'countdown';
  snap.countdown = 1.4;
  snap.lastSkillBanner = { label: `রাউন্ড ${nextRound} — রেডি!`, color: '#FACC15', timer: 1.5 };
}

export function stepIntroPhase(snap: WatchBattleSnapshot, rawDt: number, onFinish: () => void): void {
  snap.introTimer = Math.max(0, snap.introTimer - rawDt);
  const t = 6.0 - snap.introTimer;
  if (t < 1.4) { snap.player.z = 25; snap.rival.z = -25; }
  else if (t < 3.0) {
    const k = Math.min(1, (t - 1.4) / 1.4);
    snap.player.z = 25 - (1 - Math.pow(1 - k, 3)) * 13.5;
    snap.player.speed = k < 0.95 ? 24 : 0; snap.player.boostTimer = k < 0.85 ? 0.2 : 0;
  } else if (t < 4.5) {
    snap.player.z = 11.5; snap.player.speed = 0; snap.player.boostTimer = 0;
    const k = Math.min(1, (t - 3.0) / 1.35);
    snap.rival.z = -25 + (1 - Math.pow(1 - k, 3)) * 13.5;
    snap.rival.speed = k < 0.95 ? 24 : 0; snap.rival.boostTimer = k < 0.85 ? 0.2 : 0;
  } else { snap.rival.z = -11.5; snap.rival.speed = 0; snap.rival.boostTimer = 0; }
  if (snap.introTimer <= 0) onFinish();
}
