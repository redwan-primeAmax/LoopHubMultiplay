import { OPENING_CHASE_LOCK_SEC, WATCH_CARS } from './constants';
import { applyDamage, applyWeaponHeat, computeDamageOutput, grantEnergy } from './engineCombat';
import { ProjectileKind, SkillId, SkillVariant, WatchBattleSnapshot, WatchCarState } from './types';

export function spawnProjectile(
  snap: WatchBattleSnapshot,
  ownerId: string,
  carId: WatchCarState['carId'],
  kind: ProjectileKind,
  x: number,
  z: number,
  heading: number,
  speed: number,
  damage: number,
  radius: number,
  ttl: number,
  power: number,
  vy = 0,
  yOverride?: number
): void {
  const element = WATCH_CARS[carId].element;
  for (let i = 0; i < snap.projectiles.length; i++) {
    const p = snap.projectiles[i];
    if (!p.active) {
      p.active = true;
      p.kind = kind;
      p.element = element;
      p.ownerId = ownerId;
      p.carId = carId;
      p.x = x;
      p.y = yOverride ?? (kind === 'mine' ? 0.28 : kind === 'blue_rain' ? 0.88 : kind === 'fire_rain' ? 9.2 : 0.58);
      p.z = z;
      p.vx = Math.sin(heading) * speed;
      p.vy = vy;
      p.vz = Math.cos(heading) * speed;
      p.damage = damage;
      p.radius = radius;
      p.ttl = ttl;
      p.power = power;
      return;
    }
  }
}

export function triggerQuickStarterAttack(
  car: WatchCarState,
  opponent: WatchCarState,
  snap: WatchBattleSnapshot
): void {
  if (car.stunTimer > 0 || car.guardBreakTimer > 0) return;
  if (car.quickShotCooldown > 0) return;
  car.quickShotCooldown = 0.36;
  car.expression = 'attack';
  car.expressionTimer = 0.35;
  snap.pendingAudio.push('laser');

  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const dist = Math.hypot(opponent.x - car.x, opponent.z - car.z);
  const dmg = computeDamageOutput(car, opponent, 7, dist);
  snap.pendingEffects.push({
    kind: 'muzzle_flash',
    x: car.x + fx * 2.0,
    y: 0.65,
    z: car.z + fz * 2.0,
    heading: car.heading,
    color: WATCH_CARS[car.carId].glowColor,
    scale: 0.85,
  });
  spawnProjectile(
    snap,
    car.id,
    car.carId,
    'quick_bolt',
    car.x + fx * 2.0,
    car.z + fz * 2.0,
    car.heading,
    38,
    dmg,
    0.5,
    1.15,
    1
  );
}

export function fireRailgunBeam(
  car: WatchCarState,
  opponent: WatchCarState,
  snap: WatchBattleSnapshot
): void {
  const profile = WATCH_CARS[car.carId];
  const spec = profile.skills.railgun;
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const dx = opponent.x - car.x;
  const dz = opponent.z - car.z;
  const proj = dx * fx + dz * fz;
  const perp = Math.abs(dx * -fz + dz * fx);

  car.railgunFireTimer = 0.55;
  car.darkGlowWaveTimer = 0;
  // Tactile recoil pushback on heavy beam release
  car.vx -= fx * 6.5;
  car.vz -= fz * 6.5;
  car.hitRecoilZ = -0.35;
  car.expression = 'attack';
  car.expressionTimer = 0.9;
  // Blood's Dark Glow has a 2.0s cooldown after firing
  car.cooldowns.railgun = car.carId === 'blood' ? 2.0 : spec.cooldown;
  car.armedWeapon = 'none';
  snap.cameraShake = car.carId === 'blood' ? 0.92 : 0.72;
  snap.slowMoTimer = 0.48;
  snap.slowMoScale = 0.34;
  snap.lastSkillBanner = { label: spec.banner, color: spec.colorHex, timer: 1.5 };
  snap.pendingAudio.push('railgun_fire');

  snap.pendingEffects.push({
    kind: 'railgun_beam',
    x: car.x + fx * 15,
    y: 0.9,
    z: car.z + fz * 15,
    heading: car.heading,
    color: spec.colorNum,
    scale: car.carId === 'blood' ? 1.95 : 1.55,
  });

  // Railgun / Dark Glow beam destroys enemy projectiles & Phantom Spiders in path
  for (let i = 0; i < snap.projectiles.length; i++) {
    const p = snap.projectiles[i];
    if (!p.active || p.ownerId === car.id) continue;
    const pdx = p.x - car.x;
    const pdz = p.z - car.z;
    const pProj = pdx * fx + pdz * fz;
    const pPerp = Math.abs(pdx * -fz + pdz * fx);
    if (pProj > 0 && pProj < spec.range && pPerp < 2.4) {
      p.active = false;
      snap.pendingEffects.push({ kind: 'spark', x: p.x, y: 0.65, z: p.z, heading: 0, color: spec.colorNum, scale: 1.15 });
    }
  }

  if (proj > 0 && proj < spec.range && perp < (car.carId === 'blood' ? 3.3 : 2.95)) {
    const dmg = computeDamageOutput(car, opponent, spec.baseDamage, proj);
    applyDamage(opponent, car, dmg, snap, profile.element, true);
    const knock = car.carId === 'blood' ? 24 : 19;
    opponent.vx += fx * knock;
    opponent.vz += fz * knock;
    if (car.carId === 'bluewill') {
      opponent.electrifiedTimer = Math.max(opponent.electrifiedTimer, 0.95);
    }
    snap.hitStopTimer = Math.max(snap.hitStopTimer, 0.085);
    snap.pendingEffects.push({
      kind: 'shockwave',
      x: opponent.x,
      y: 0.7,
      z: opponent.z,
      heading: car.heading,
      color: spec.colorNum,
      scale: 2.5,
    });
    snap.pendingEffects.push({
      kind: 'electric_blast',
      x: opponent.x,
      y: 0.85,
      z: opponent.z,
      heading: car.heading,
      color: spec.colorNum,
      scale: 2.4,
    });
  }
}

export function firePulseSkill(
  car: WatchCarState,
  opponent: WatchCarState,
  snap: WatchBattleSnapshot
): void {
  const profile = WATCH_CARS[car.carId];
  const spec = profile.skills.pulse;
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const rx = Math.cos(car.heading);
  const rz = -Math.sin(car.heading);
  const dist = Math.hypot(opponent.x - car.x, opponent.z - car.z);
  const kind: ProjectileKind = car.isPlayer ? 'pulse' : 'enemy_plasma';
  const dmg = computeDamageOutput(car, opponent, spec.baseDamage, dist);

  car.expression = 'attack';
  car.expressionTimer = 0.7;
  snap.pendingAudio.push('pulse');

  if (car.carId === 'avan') {
    if (!car.microMissilePodOpen || car.microMissileAmmo <= 0) return;
    const side = car.microMissileAmmo % 2 === 0 ? 1 : -1;
    car.microMissileAmmo -= 1;
    car.sideBayHoldTimer = 1.5;
    const mx = car.x + fx * 1.4 + rx * 1.35 * side;
    const mz = car.z + fz * 1.4 + rz * 1.35 * side;
    snap.pendingEffects.push({ kind: 'muzzle_flash', x: mx, y: 0.85, z: mz, heading: car.heading, color: spec.colorNum, scale: 1.05 });
    // Homing micro missile: tracks up to 10s at dodgeable speed (15.5 m/s)
    spawnProjectile(snap, car.id, car.carId, 'homing_missile', mx, mz, car.heading + side * 0.14, 15.5, dmg * 0.48, 0.65, 10.0, 2, 0, 0.75);
    if (car.microMissileAmmo <= 0) {
      car.microMissilePodOpen = false;
      car.armedWeapon = 'none';
      car.cooldowns.pulse = spec.cooldown;
      if (car.isPlayer) snap.lastSkillBanner = { label: 'মাইক্রো মিসাইল খালি! পড ক্লোজ...', color: spec.colorHex, timer: 1.0 };
    } else if (car.isPlayer) {
      snap.lastSkillBanner = { label: `মাইক্রো মিসাইল লঞ্চ! (${car.microMissileAmmo}/4 বাকি)`, color: spec.colorHex, timer: 0.8 };
    }
    return;
  }

  if (car.carId === 'blood') {
    car.cooldowns.pulse = spec.cooldown;
    car.armedWeapon = 'none';
    spawnProjectile(snap, car.id, car.carId, 'mine', car.x - fx * 1.8 + rx * 0.9, car.z - fz * 1.8 + rz * 0.9, car.heading, 0, dmg * 1.15, 1.1, 10.0, 2);
    spawnProjectile(snap, car.id, car.carId, 'mine', car.x - fx * 1.8 - rx * 0.9, car.z - fz * 1.8 - rz * 0.9, car.heading, 0, dmg * 1.15, 1.1, 10.0, 2);
    if (car.isPlayer) snap.lastSkillBanner = { label: spec.banner, color: spec.colorHex, timer: 1.25 };
    return;
  }

  // Bluewill tactical pulse: Blue Rain at long range or Electric Pulse Bomb
  car.cooldowns.pulse = spec.cooldown;
  car.armedWeapon = 'none';
  if (dist > 10.5) {
    car.trunkHoldTimer = 1.15;
    const spreads = [-0.34, -0.2, -0.07, 0.07, 0.2, 0.34];
    for (let i = 0; i < 6; i++) {
      const vy = 11.5 + i * 0.6;
      const flightTime = (2 * vy) / 26;
      const hSpd = Math.max(11, Math.min(27, dist / flightTime));
      const lat = (i - 2.5) * 0.26;
      spawnProjectile(snap, car.id, car.carId, 'blue_rain', car.x - fx * 1.52 + rx * lat, car.z - fz * 1.52 + rz * lat, car.heading + spreads[i], hSpd, dmg * 0.34, 0.85, 2.2, 2, vy);
    }
    if (car.isPlayer) snap.lastSkillBanner = { label: 'ব্লু রেইন! (6-সেল)', color: spec.colorHex, timer: 1.25 };
  } else {
    car.sideBayHoldTimer = 0.75;
    spawnProjectile(snap, car.id, car.carId, kind, car.x + fx * 2.1, car.z + fz * 2.1, car.heading, 33, dmg, 0.95, 1.45, 2);
    if (car.isPlayer) snap.lastSkillBanner = { label: 'ইলেকট্রিক পালস বম্ব!', color: spec.colorHex, timer: 1.25 };
  }
}

export function fireGunBayShot(
  car: WatchCarState,
  opponent: WatchCarState,
  snap: WatchBattleSnapshot,
  variant: SkillVariant = 'tap'
): void {
  if (car.gunPhase !== 'ready' || car.gunAmmo <= 0 || car.gunShotCooldown > 0) return;
  const profile = WATCH_CARS[car.carId];
  const spec = profile.skills.laser;
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const rx = Math.cos(car.heading);
  const rz = -Math.sin(car.heading);
  const dist = Math.hypot(opponent.x - car.x, opponent.z - car.z);

  car.gunAmmo -= 1;
  car.gunShotCooldown = 0.22;
  applyWeaponHeat(car, 7, snap);
  car.expression = 'attack';
  car.expressionTimer = 0.55;
  snap.pendingAudio.push('laser');

  const kind: ProjectileKind = car.isPlayer ? 'laser' : 'enemy_bolt';
  const dmg = computeDamageOutput(car, opponent, spec.baseDamage, dist);

  if (car.carId === 'avan') {
    const spd = variant === 'hold' ? 42 : 34;
    car.vx -= fx * 2.4;
    car.vz -= fz * 2.4;
    spawnProjectile(snap, car.id, car.carId, kind, car.x + fx * 2.0, car.z + fz * 2.0, car.heading, spd, dmg * 1.15, 0.72, 1.35, 2);
  } else if (car.carId === 'blood') {
    spawnProjectile(snap, car.id, car.carId, kind, car.x + fx * 1.9 + rx * 0.55, car.z + fz * 1.9 + rz * 0.55, car.heading - 0.04, 33, dmg * 0.6, 0.62, 1.15, 1);
    spawnProjectile(snap, car.id, car.carId, kind, car.x + fx * 1.9 - rx * 0.55, car.z + fz * 1.9 - rz * 0.55, car.heading + 0.04, 33, dmg * 0.6, 0.62, 1.15, 1);
  } else {
    car.sideBayHoldTimer = 0.65;
    for (const side of [1, -1]) {
      const bx = car.x + fx * 2.15 + rx * 1.68 * side;
      const bz = car.z + fz * 2.15 + rz * 1.68 * side;
      snap.pendingEffects.push({ kind: 'muzzle_flash', x: bx, y: 0.78, z: bz, heading: car.heading, color: spec.colorNum, scale: 1.15 });
      spawnProjectile(snap, car.id, car.carId, kind, bx, bz, car.heading, 42, dmg * 0.55, 0.52, 1.25, 1);
    }
  }

  if (car.gunAmmo <= 0) {
    car.gunPhase = 'closing';
    car.gunPhaseTimer = 0.42;
    car.gunCharge = 0;
    car.cooldowns.laser = 3.2;
    if (car.armedWeapon === 'laser') car.armedWeapon = 'none';
  }
}

export function handleWeaponFireInput(
  car: WatchCarState,
  opponent: WatchCarState,
  snap: WatchBattleSnapshot,
  fireTap: boolean,
  fireHeld: boolean,
  _dt: number
): void {
  if (car.stunTimer > 0 || car.guardBreakTimer > 0) {
    car.lightningStreamActive = false;
    return;
  }

  // Bluewill continuous Blue Lightning stream while Fire is held when Pulse is armed
  if (car.carId === 'bluewill' && car.armedWeapon === 'pulse') {
    car.lightningStreamActive = fireHeld;
    if (fireHeld) {
      car.sideBayHoldTimer = 0.35;
      car.expression = 'attack';
      car.expressionTimer = 0.4;
      return;
    }
  } else {
    car.lightningStreamActive = false;
  }

  if (!fireTap && !fireHeld) return;

  if (car.armedWeapon === 'laser') {
    if (fireTap) fireGunBayShot(car, opponent, snap, 'tap');
    return;
  }

  if (car.armedWeapon === 'pulse') {
    if (fireTap) firePulseSkill(car, opponent, snap);
    return;
  }

  if (car.armedWeapon === 'railgun') {
    if (car.carId === 'avan') {
      if (fireHeld && car.fireRainTimer <= 0 && car.cooldowns.railgun <= 0) {
        car.fireRainTimer = 3.5;
        car.fireRainTick = 0.24;
        car.cooldowns.railgun = 5.5;
        car.armedWeapon = 'none';
        car.expression = 'attack';
        car.expressionTimer = 1.4;
        if (car.isPlayer) snap.lastSkillBanner = { label: 'ফায়ার রেইন! অবিরাম ফায়ারবল!', color: '#FB923C', timer: 1.4 };
      } else if (fireTap && car.railgunCharge <= 0 && car.cooldowns.railgun <= 0) {
        car.railgunCharge = 0.01;
        snap.pendingAudio.push('railgun_charge');
      }
    } else if (fireTap && car.railgunCharge <= 0 && car.cooldowns.railgun <= 0) {
      car.railgunCharge = 0.01;
      if (car.carId === 'blood') car.darkGlowWaveTimer = 0.01;
      snap.pendingAudio.push('railgun_charge');
      if (car.isPlayer) {
        const msg = car.carId === 'blood' ? 'ডার্ক গ্লো: ৩ সেকেন্ড ওয়েভ চার্জ...' : 'ব্লু বাস্টার: পাওয়ার লোড হচ্ছে...';
        snap.lastSkillBanner = { label: msg, color: WATCH_CARS[car.carId].skills.railgun.colorHex, timer: 1.2 };
      }
    }
  }
}

export function triggerSkillForCar(
  car: WatchCarState,
  opponent: WatchCarState,
  skillId: SkillId,
  snap: WatchBattleSnapshot,
  variant: SkillVariant = 'tap',
  twoStepMode = false
): void {
  if (car.stunTimer > 0 || car.guardBreakTimer > 0) return;
  if (skillId !== 'dragon' && car.cooldowns[skillId] > 0) return;

  const isWeaponSkill = skillId === 'laser' || skillId === 'pulse' || skillId === 'railgun';
  if (isWeaponSkill && snap.roundElapsed < OPENING_CHASE_LOCK_SEC) {
    if (car.isPlayer) {
      const left = Math.ceil(OPENING_CHASE_LOCK_SEC - snap.roundElapsed);
      snap.lastSkillBanner = { label: `চেজ ফেজ! ড্রিফট ও ক্ল্যাশ করো (${left}s)`, color: '#38BDF8', timer: 0.85 };
    }
    return;
  }

  if (isWeaponSkill && car.overheatedTimer > 0) {
    if (car.isPlayer) snap.lastSkillBanner = { label: 'ওয়েপন ওভারহিট!', color: '#F87171', timer: 0.9 };
    return;
  }

  const profile = WATCH_CARS[car.carId];
  const spec = profile.skills[skillId];

  // Physical Power Coin Drop / Rush (Round 2+)
  if (skillId === 'dragon') {
    if (snap.round === 1) {
      if (car.isPlayer) snap.lastSkillBanner = { label: 'রাউন্ড 2-এ পাওয়ার কয়েন আনলক হবে!', color: '#FACC15', timer: 1.1 };
      return;
    }
    if (car.powerCoin < 100 || snap.coinDrop.active) return;
    car.powerCoin = 0;
    snap.coinDrop = { active: true, x: 0, z: 0, ownerId: car.id, ttl: 5.5 };
    snap.pendingAudio.push('coin_drop');
    snap.lastSkillBanner = { label: `${car.name}: পাওয়ার কয়েন ড্রপ! সেন্টারে রেস!`, color: '#FACC15', timer: 1.6 };
    return;
  }

  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const dist = Math.hypot(opponent.x - car.x, opponent.z - car.z);

  if (skillId === 'laser') {
    if (car.gunPhase === 'opening' || car.gunPhase === 'closing') return;
    if (car.gunPhase === 'closed') {
      const isCounter = car.isPlayer && snap.counterWindow > 0;
      if (!isCounter && car.energy < spec.energyCost) {
        if (car.isPlayer) snap.lastSkillBanner = { label: 'এনার্জি কম! ড্রিফট বা চেজ করো', color: '#94A3B8', timer: 0.8 };
        return;
      }
      if (!isCounter) grantEnergy(car, -spec.energyCost);
      else snap.counterWindow = 0;

      car.gunPhase = 'opening';
      car.gunPhaseTimer = 0.75;
      car.gunCharge = 0;
      car.armedWeapon = 'laser';
      car.expression = 'attack';
      car.expressionTimer = 0.9;
      snap.pendingAudio.push('railgun_charge');
      if (car.isPlayer) snap.lastSkillBanner = { label: `${spec.nameBn}: ওপেন ও পাওয়ার লোড...`, color: spec.colorHex, timer: 0.9 };
      return;
    }

    if (twoStepMode) {
      car.armedWeapon = 'laser';
      return;
    }
    fireGunBayShot(car, opponent, snap, variant);
    return;
  }

  // Two-Step Open/Arm for Pulse & Railgun when triggered by player weapon selector
  if (twoStepMode && (skillId === 'pulse' || skillId === 'railgun')) {
    const isCounter = car.isPlayer && snap.counterWindow > 0;
    if (!isCounter && car.energy < spec.energyCost) {
      if (car.isPlayer) snap.lastSkillBanner = { label: 'এনার্জি কম! ড্রিফট বা চেজ করো', color: '#94A3B8', timer: 0.8 };
      return;
    }
    car.armedWeapon = skillId;
    if (skillId === 'pulse') {
      if (car.carId === 'avan') {
        if (!car.microMissilePodOpen) {
          car.microMissilePodOpen = true;
          car.microMissileAmmo = 4;
          car.sideBayHoldTimer = 9.0;
          if (!isCounter) grantEnergy(car, -spec.energyCost);
          else snap.counterWindow = 0;
          if (car.isPlayer) snap.lastSkillBanner = { label: 'মাইক্রো মিসাইল পড ওপেন (4/4)! ফায়ার চাপুন', color: spec.colorHex, timer: 1.1 };
        }
      } else if (car.carId === 'bluewill') {
        car.sideBayHoldTimer = 6.0;
        if (car.isPlayer) snap.lastSkillBanner = { label: 'ব্লু লাইটনিং রেডি! ফায়ার ধরে রাখুন', color: spec.colorHex, timer: 1.1 };
      } else {
        if (car.isPlayer) snap.lastSkillBanner = { label: 'ফ্যান্টম স্পাইডার রেডি! ফায়ার চাপুন', color: spec.colorHex, timer: 1.0 };
      }
    } else {
      car.bayOpen = Math.max(car.bayOpen, 0.25);
      if (car.isPlayer) snap.lastSkillBanner = { label: `${spec.nameBn} ওপেন! ফায়ার চাপুন`, color: spec.colorHex, timer: 1.0 };
    }
    return;
  }

  // Energy check (free if player triggers COUNTER! window)
  const isCounter = car.isPlayer && snap.counterWindow > 0;
  if (!isCounter && car.energy < spec.energyCost) {
    if (car.isPlayer) snap.lastSkillBanner = { label: 'এনার্জি কম! ড্রিফট বা চেজ করো', color: '#94A3B8', timer: 0.8 };
    return;
  }
  if (!isCounter) grantEnergy(car, -spec.energyCost);
  else snap.counterWindow = 0;

  if (spec.heatCost > 0) applyWeaponHeat(car, spec.heatCost, snap);

  if (skillId === 'pulse') {
    if (car.carId === 'avan' && !car.microMissilePodOpen) {
      car.microMissilePodOpen = true;
      car.microMissileAmmo = 4;
      car.sideBayHoldTimer = 9.0;
    }
    firePulseSkill(car, opponent, snap);
    return;
  }

  car.cooldowns[skillId] = spec.cooldown;

  if (skillId === 'booster') {
    car.boostTimer = 1.9;
    car.expression = 'boost';
    car.expressionTimer = 1.2;
    car.vx += fx * 21;
    car.vz += fz * 21;
    if (car.carId === 'blood') {
      car.drillAttackTimer = 2.4;
    }
    snap.pendingAudio.push('booster');
    snap.pendingEffects.push({ kind: 'wind_trail', x: car.x, y: 0.45, z: car.z, heading: car.heading, color: spec.colorNum, scale: 1.55 });
    if (car.isPlayer) snap.lastSkillBanner = { label: spec.banner, color: spec.colorHex, timer: 1.1 };
    return;
  }

  if (skillId === 'shield') {
    if (!profile.physics.hasShield) {
      car.invulnTimer = 0.48;
      car.dodgeTimer = 0.48;
      car.vx += fx * 18;
      car.vz += fz * 18;
      snap.pendingAudio.push('dodge');
      snap.pendingEffects.push({ kind: 'shockwave', x: car.x, y: 0.7, z: car.z, heading: car.heading, color: spec.colorNum, scale: 1.9 });
      if (dist < 6.0) applyDamage(opponent, car, spec.baseDamage, snap, 'fire');
    } else {
      car.shieldTimer = 1.4;
      snap.pendingAudio.push('shield');
      snap.pendingEffects.push({ kind: 'electric_ring', x: car.x, y: 0.65, z: car.z, heading: 0, color: spec.colorNum, scale: 1.8 });
    }
    if (car.isPlayer) snap.lastSkillBanner = { label: spec.banner, color: spec.colorHex, timer: 1.1 };
    return;
  }

  if (skillId === 'railgun') {
    car.railgunCharge = 0.01;
    if (car.carId === 'blood') car.darkGlowWaveTimer = 0.01;
    car.expression = 'attack';
    car.expressionTimer = 1.2;
    snap.pendingAudio.push('railgun_charge');
    if (car.isPlayer) snap.lastSkillBanner = { label: `${spec.nameBn}: পাওয়ার লোড হচ্ছে...`, color: spec.colorHex, timer: 1.1 };
  }
}
