import { WATCH_CARS, WATCH_SKILLS } from './constants';
import { ElementType, ProjectileKind, SkillId, WatchBattleSnapshot, WatchCarState } from './types';
import { watchCarAudio } from './watchCarAudio';

export function spawnProjectile(
  snap: WatchBattleSnapshot,
  ownerId: string,
  kind: ProjectileKind,
  element: ElementType,
  x: number,
  z: number,
  heading: number,
  speed: number,
  damage: number,
  radius: number,
  ttl: number,
  power: number
): void {
  for (let i = 0; i < snap.projectiles.length; i++) {
    const p = snap.projectiles[i];
    if (!p.active) {
      p.active = true;
      p.kind = kind;
      p.element = element;
      p.ownerId = ownerId;
      p.x = x;
      p.y = 0.58;
      p.z = z;
      p.vx = Math.sin(heading) * speed;
      p.vz = Math.cos(heading) * speed;
      p.damage = damage;
      p.radius = radius;
      p.ttl = ttl;
      p.power = power;
      return;
    }
  }
}

export function applyDamage(
  target: WatchCarState,
  attacker: WatchCarState,
  amount: number,
  snap: WatchBattleSnapshot,
  element: ElementType = WATCH_CARS[attacker.carId].element
): void {
  if (target.invulnTimer > 0) {
    if (target.isPlayer) {
      target.powerCoin = Math.min(100, target.powerCoin + 20);
      snap.slowMoTimer = 0.32;
      snap.slowMoScale = 0.4;
      snap.lastSkillBanner = { label: 'পারফেক্ট ডজ! +20%', color: '#38BDF8', timer: 1.1 };
    }
    snap.pendingEffects.push({
      kind: 'wind_trail',
      x: target.x,
      y: 0.7,
      z: target.z,
      heading: target.heading,
      color: 0x38bdf8,
      scale: 1.1,
    });
    return;
  }

  let finalDmg = amount * WATCH_CARS[target.carId].armorFactor;
  if (element === 'electric' && target.carId === 'blood') finalDmg *= 1.22;
  else if (element === 'fire' && target.carId === 'bluewill') finalDmg *= 1.15;

  if (target.shieldTimer > 0) {
    const isPerfect = target.shieldTimer > 1.0;
    finalDmg = isPerfect ? 0 : finalDmg * 0.25;
    if (isPerfect && target.isPlayer) {
      target.powerCoin = Math.min(100, target.powerCoin + 25);
      snap.slowMoTimer = 0.35;
      snap.slowMoScale = 0.38;
      snap.lastSkillBanner = { label: 'পারফেক্ট শিল্ড! +25%', color: '#34D399', timer: 1.2 };
    }
    snap.pendingEffects.push({
      kind: 'electric_ring',
      x: target.x,
      y: 0.7,
      z: target.z,
      heading: 0,
      color: 0x34d399,
      scale: isPerfect ? 2.1 : 1.5,
    });
    if (finalDmg === 0) return;
  }

  target.hp = Math.max(0, target.hp - finalDmg);
  target.hitFlashTimer = 0.25;
  target.expression = 'hit';
  target.expressionTimer = 0.65;
  attacker.powerCoin = Math.min(100, attacker.powerCoin + finalDmg * 0.45);
  target.powerCoin = Math.min(100, target.powerCoin + finalDmg * 0.3);
  if (attacker.isPlayer) snap.comboCount += 1;
}

export function fireRailgunBeam(
  car: WatchCarState,
  opponent: WatchCarState,
  snap: WatchBattleSnapshot
): void {
  const profile = WATCH_CARS[car.carId];
  const skillInfo = profile.skills.railgun;
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const dx = opponent.x - car.x;
  const dz = opponent.z - car.z;
  const proj = dx * fx + dz * fz;
  const perp = Math.abs(dx * -fz + dz * fx);

  car.railgunFireTimer = 0.52;
  car.expression = 'attack';
  car.expressionTimer = 0.9;
  snap.cameraShake = 0.72;
  snap.slowMoTimer = 0.55;
  snap.slowMoScale = 0.32;
  snap.lastSkillBanner = { label: skillInfo.banner, color: skillInfo.colorHex, timer: 1.65 };
  watchCarAudio.playRailgunFire();

  snap.pendingEffects.push({
    kind: 'railgun_beam',
    x: car.x + fx * 15,
    y: 0.9,
    z: car.z + fz * 15,
    heading: car.heading,
    color: skillInfo.colorNum,
    scale: 1.55,
  });

  for (let i = 0; i < snap.projectiles.length; i++) {
    const p = snap.projectiles[i];
    if (!p.active || p.ownerId === car.id) continue;
    const pdx = p.x - car.x;
    const pdz = p.z - car.z;
    const pProj = pdx * fx + pdz * fz;
    const pPerp = Math.abs(pdx * -fz + pdz * fx);
    if (pProj > 0 && pProj < 34 && pPerp < 2.2) {
      p.active = false;
      snap.pendingEffects.push({ kind: 'spark', x: p.x, y: 0.65, z: p.z, heading: 0, color: skillInfo.colorNum, scale: 1.1 });
    }
  }

  if (proj > 0 && proj < 34 && perp < 2.95) {
    applyDamage(opponent, car, 36, snap, profile.element);
    opponent.vx += fx * 19;
    opponent.vz += fz * 19;
    snap.pendingEffects.push({
      kind: 'shockwave',
      x: opponent.x,
      y: 0.7,
      z: opponent.z,
      heading: car.heading,
      color: skillInfo.colorNum,
      scale: 2.5,
    });
  }
}

export function triggerSkillForCar(
  car: WatchCarState,
  opponent: WatchCarState,
  skillId: SkillId,
  snap: WatchBattleSnapshot
): void {
  if (car.stunTimer > 0) return;
  if (skillId !== 'dragon' && car.cooldowns[skillId] > 0) return;
  if (skillId === 'dragon' && car.powerCoin < 100) return;
  if ((skillId === 'laser' || skillId === 'pulse') && car.overheatedTimer > 0) {
    if (car.isPlayer) snap.lastSkillBanner = { label: 'ওয়েপন ওভারহিট!', color: '#F87171', timer: 0.9 };
    return;
  }

  const meta = WATCH_SKILLS.find((s) => s.id === skillId);
  if (meta) car.cooldowns[skillId] = meta.cooldown;

  const profile = WATCH_CARS[car.carId];
  const skillInfo = profile.skills[skillId];
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const rx = Math.cos(car.heading);
  const rz = -Math.sin(car.heading);

  if (skillId === 'laser') {
    car.weaponHeat = Math.min(100, car.weaponHeat + 24);
    if (car.weaponHeat >= 100) {
      car.overheatedTimer = 2.0;
      if (car.isPlayer) snap.lastSkillBanner = { label: 'ওয়েপন ওভারহিট! (২ সে.)', color: '#EF4444', timer: 1.3 };
    }
    car.expression = 'attack';
    car.expressionTimer = 0.55;
    watchCarAudio.playLaser();
    const kind: ProjectileKind = car.isPlayer ? 'laser' : 'enemy_bolt';
    spawnProjectile(snap, car.id, kind, profile.element, car.x + fx * 1.9 + rx * 0.42, car.z + fz * 1.9 + rz * 0.42, car.heading, 37, 11, 0.55, 1.35, 1);
    spawnProjectile(snap, car.id, kind, profile.element, car.x + fx * 1.9 - rx * 0.42, car.z + fz * 1.9 - rz * 0.42, car.heading, 37, 11, 0.55, 1.35, 1);
    return;
  }

  if (skillId === 'pulse') {
    car.weaponHeat = Math.min(100, car.weaponHeat + 18);
    car.expression = 'attack';
    car.expressionTimer = 0.7;
    watchCarAudio.playPulse();
    const kind: ProjectileKind = car.isPlayer ? 'pulse' : 'enemy_plasma';
    if (car.carId === 'avan') {
      for (const offset of [-0.18, 0, 0.18]) {
        spawnProjectile(snap, car.id, kind, profile.element, car.x + fx * 2.0, car.z + fz * 2.0, car.heading + offset, 31, 11, 0.75, 1.35, 2);
      }
    } else if (car.carId === 'blood') {
      spawnProjectile(snap, car.id, kind, profile.element, car.x + fx * 2.0 + rx * 0.55, car.z + fz * 2.0 + rz * 0.55, car.heading, 28, 13, 0.85, 1.5, 2);
      spawnProjectile(snap, car.id, kind, profile.element, car.x + fx * 2.0 - rx * 0.55, car.z + fz * 2.0 - rz * 0.55, car.heading, 28, 13, 0.85, 1.5, 2);
    } else {
      spawnProjectile(snap, car.id, kind, profile.element, car.x + fx * 2.1, car.z + fz * 2.1, car.heading, 33, 22, 0.95, 1.45, 2);
    }
    if (car.isPlayer) snap.lastSkillBanner = { label: skillInfo.banner, color: skillInfo.colorHex, timer: 1.2 };
    return;
  }

  if (skillId === 'booster') {
    car.boostTimer = 1.95;
    car.expression = 'boost';
    car.expressionTimer = 1.2;
    car.vx += fx * 21;
    car.vz += fz * 21;
    watchCarAudio.playBooster();
    snap.pendingEffects.push({ kind: 'wind_trail', x: car.x, y: 0.45, z: car.z, heading: car.heading, color: skillInfo.colorNum, scale: 1.55 });
    if (car.isPlayer) snap.lastSkillBanner = { label: skillInfo.banner, color: skillInfo.colorHex, timer: 1.1 };
    return;
  }

  if (skillId === 'shield') {
    car.shieldTimer = 1.45;
    car.expression = 'determined';
    car.expressionTimer = 0.9;
    watchCarAudio.playPulse();
    snap.pendingEffects.push({ kind: 'electric_ring', x: car.x, y: 0.65, z: car.z, heading: 0, color: skillInfo.colorNum, scale: 1.8 });
    if (car.isPlayer) snap.lastSkillBanner = { label: skillInfo.banner, color: skillInfo.colorHex, timer: 1.1 };
    return;
  }

  if (skillId === 'railgun') {
    car.railgunCharge = 0.01;
    watchCarAudio.playRailgunCharge();
    car.expression = 'attack';
    car.expressionTimer = 0.9;
    if (car.isPlayer) snap.lastSkillBanner = { label: `${skillInfo.nameBn} চার্জ হচ্ছে...`, color: skillInfo.colorHex, timer: 0.9 };
    return;
  }

  if (skillId === 'dragon') {
    car.powerCoin = 0;
    car.dragonTimer = 2.6;
    car.invulnTimer = 0.8;
    car.expression = 'dragon';
    car.expressionTimer = 2.5;
    const angle = Math.atan2(opponent.x - car.x, opponent.z - car.z);
    car.heading = angle;
    car.vx = Math.sin(angle) * 29;
    car.vz = Math.cos(angle) * 29;
    snap.cameraShake = 0.72;
    snap.slowMoTimer = 0.65;
    snap.slowMoScale = 0.3;
    snap.lastSkillBanner = { label: skillInfo.banner, color: skillInfo.colorHex, timer: 2.1 };
    watchCarAudio.playDragonRush();
    snap.pendingEffects.push({ kind: 'shockwave', x: car.x, y: 0.7, z: car.z, heading: angle, color: skillInfo.colorNum, scale: 2.6 });
  }
}
