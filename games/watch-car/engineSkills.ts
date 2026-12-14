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
    snap.pendingEffects.push({
      kind: 'wind_trail',
      x: target.x,
      y: 0.7,
      z: target.z,
      heading: target.heading,
      color: 0x38bdf8,
      scale: 0.9,
    });
    return;
  }

  let finalDmg = amount * WATCH_CARS[target.carId].armorFactor;
  // Elemental synergy: Electric deals +22% against Kinetic/Metal armor; Fire deals +15% against Electric
  if (element === 'electric' && target.carId === 'rocky') finalDmg *= 1.22;
  else if (element === 'fire' && target.carId === 'bluewill') finalDmg *= 1.15;

  if (target.shieldTimer > 0) {
    finalDmg *= 0.25;
    snap.pendingEffects.push({
      kind: 'electric_ring',
      x: target.x,
      y: 0.7,
      z: target.z,
      heading: 0,
      color: 0x34d399,
      scale: 1.5,
    });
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

  car.railgunFireTimer = 0.48;
  car.expression = 'attack';
  car.expressionTimer = 0.9;
  snap.cameraShake = 0.65;
  snap.slowMoTimer = 0.52;
  snap.slowMoScale = 0.34;
  snap.lastSkillBanner = { label: skillInfo.banner, color: skillInfo.colorHex, timer: 1.65 };
  watchCarAudio.playRailgunFire();

  snap.pendingEffects.push({
    kind: 'railgun_beam',
    x: car.x + fx * 15,
    y: 0.9,
    z: car.z + fz * 15,
    heading: car.heading,
    color: skillInfo.colorNum,
    scale: 1.45,
  });

  // Railgun destroys opposing mid-air projectiles along its beam!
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
    applyDamage(opponent, car, 34, snap, profile.element);
    opponent.vx += fx * 17;
    opponent.vz += fz * 17;
    snap.pendingEffects.push({
      kind: 'shockwave',
      x: opponent.x,
      y: 0.7,
      z: opponent.z,
      heading: car.heading,
      color: skillInfo.colorNum,
      scale: 2.3,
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

  const meta = WATCH_SKILLS.find((s) => s.id === skillId);
  if (meta) car.cooldowns[skillId] = meta.cooldown;

  const profile = WATCH_CARS[car.carId];
  const skillInfo = profile.skills[skillId];
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const rx = Math.cos(car.heading);
  const rz = -Math.sin(car.heading);

  if (skillId === 'laser') {
    car.expression = 'attack';
    car.expressionTimer = 0.55;
    watchCarAudio.playLaser();
    const kind: ProjectileKind = car.isPlayer ? 'laser' : 'enemy_bolt';
    spawnProjectile(snap, car.id, kind, profile.element, car.x + fx * 1.9 + rx * 0.42, car.z + fz * 1.9 + rz * 0.42, car.heading, 36, 11, 0.55, 1.35, 1);
    spawnProjectile(snap, car.id, kind, profile.element, car.x + fx * 1.9 - rx * 0.42, car.z + fz * 1.9 - rz * 0.42, car.heading, 36, 11, 0.55, 1.35, 1);
    return;
  }

  if (skillId === 'pulse') {
    car.expression = 'attack';
    car.expressionTimer = 0.7;
    watchCarAudio.playPulse();
    const kind: ProjectileKind = car.isPlayer ? 'pulse' : 'enemy_plasma';
    spawnProjectile(snap, car.id, kind, profile.element, car.x + fx * 2.1, car.z + fz * 2.1, car.heading, 29, 20, 0.9, 1.45, 2);
    if (car.isPlayer) snap.lastSkillBanner = { label: skillInfo.banner, color: skillInfo.colorHex, timer: 1.2 };
    return;
  }

  if (skillId === 'booster') {
    car.boostTimer = 1.85;
    car.expression = 'boost';
    car.expressionTimer = 1.2;
    car.vx += fx * 19;
    car.vz += fz * 19;
    watchCarAudio.playBooster();
    snap.pendingEffects.push({ kind: 'wind_trail', x: car.x, y: 0.45, z: car.z, heading: car.heading, color: skillInfo.colorNum, scale: 1.4 });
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
    car.vx = Math.sin(angle) * 28;
    car.vz = Math.cos(angle) * 28;
    snap.cameraShake = 0.65;
    snap.slowMoTimer = 0.65;
    snap.slowMoScale = 0.3;
    snap.lastSkillBanner = { label: skillInfo.banner, color: skillInfo.colorHex, timer: 2.1 };
    watchCarAudio.playDragonRush();
    snap.pendingEffects.push({ kind: 'shockwave', x: car.x, y: 0.7, z: car.z, heading: angle, color: skillInfo.colorNum, scale: 2.4 });
  }
}
