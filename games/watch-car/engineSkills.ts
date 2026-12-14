import { CAR_COLLISION_RADIUS, WATCH_SKILLS } from './constants';
import { ProjectileState, SkillId, WatchBattleSnapshot, WatchCarState } from './types';
import { watchCarAudio } from './watchCarAudio';

export function getSkillCooldown(skill: SkillId): number {
  return WATCH_SKILLS.find((s) => s.id === skill)?.cooldown ?? 1.0;
}

export function spawnProjectile(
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

export function applyDamage(
  target: WatchCarState,
  attacker: WatchCarState,
  amount: number,
  snap: WatchBattleSnapshot
): void {
  // Dodge i-frames completely evade incoming attacks!
  if (target.invulnTimer > 0) {
    snap.pendingEffects.push({
      kind: 'wind_trail',
      x: target.x,
      y: 0.55,
      z: target.z,
      heading: target.heading,
      color: 0x38bdf8,
      scale: 0.9,
    });
    return;
  }

  // Energy Shield blocks 75% of incoming damage
  const finalDmg = target.shieldTimer > 0 ? Math.max(1, Math.round(amount * 0.25)) : amount;
  target.hp = Math.max(0, target.hp - finalDmg);
  target.hitFlashTimer = 0.18;
  if (target.shieldTimer <= 0) {
    target.expression = 'hit';
    target.expressionTimer = 0.45;
  }
  attacker.powerCoin = Math.min(100, attacker.powerCoin + finalDmg * 0.85);
  if (attacker.isPlayer) snap.comboCount += 1;
  watchCarAudio.playHit();
}

export function fireRailgunBeam(
  car: WatchCarState,
  opponent: WatchCarState,
  snap: WatchBattleSnapshot
): void {
  car.railgunFireTimer = 0.4;
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);

  car.vx -= fx * 7.5;
  car.vz -= fz * 7.5;
  snap.cameraShake = Math.max(snap.cameraShake, 0.55);
  // Cinematic cartoon slow-motion on Blue Buster Railgun impact!
  snap.slowMoTimer = 0.55;
  snap.slowMoScale = 0.34;

  snap.pendingEffects.push({
    kind: 'railgun_beam',
    x: car.x + fx * 1.4,
    y: 0.62,
    z: car.z + fz * 1.4,
    heading: car.heading,
    color: car.isPlayer ? 0x38bdf8 : 0xef4444,
    scale: 1.0,
  });

  const dx = opponent.x - car.x;
  const dz = opponent.z - car.z;
  const proj = dx * fx + dz * fz;
  if (proj > 0 && proj < 34) {
    const perp = Math.abs(dx * -fz + dz * fx);
    if (perp < CAR_COLLISION_RADIUS + 1.4) {
      applyDamage(opponent, car, 36, snap);
      opponent.vx += fx * 17;
      opponent.vz += fz * 17;
      snap.pendingEffects.push({
        kind: 'shockwave',
        x: opponent.x,
        y: 0.6,
        z: opponent.z,
        heading: car.heading,
        color: 0xe0f2fe,
        scale: 2.5,
      });
    }
  }

  if (car.isPlayer) watchCarAudio.playRailgunFire();
}

export function triggerSkillForCar(
  car: WatchCarState,
  opponent: WatchCarState,
  skill: SkillId,
  snap: WatchBattleSnapshot
): void {
  if (car.stunTimer > 0 || car.cooldowns[skill] > 0) return;

  if (skill === 'dragon') {
    if (car.powerCoin < 100) return;
    car.powerCoin = 0;
    car.dragonTimer = 1.6;
    car.invulnTimer = 1.6;
    car.cooldowns.dragon = getSkillCooldown('dragon');
    car.expression = 'dragon';
    car.expressionTimer = 1.7;
    const angleToOpp = Math.atan2(opponent.x - car.x, opponent.z - car.z);
    car.heading = angleToOpp;
    car.vx = Math.sin(angleToOpp) * 36;
    car.vz = Math.cos(angleToOpp) * 36;
    snap.slowMoTimer = 0.72;
    snap.slowMoScale = 0.3;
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

  car.cooldowns[skill] = getSkillCooldown(skill);
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);

  if (skill === 'shield') {
    car.shieldTimer = 1.4;
    if (car.isPlayer) {
      snap.lastSkillBanner = { label: 'এনার্জি শিল্ড!', color: '#34D399', timer: 1.1 };
      watchCarAudio.playPulse();
    }
    return;
  }

  if (skill === 'laser') {
    car.expression = 'attack';
    car.expressionTimer = 0.45;
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);
    const kind = car.isPlayer ? 'laser' : 'enemy_bolt';
    spawnProjectile(snap.projectiles, kind, car.id, car.x + fx * 1.9 + rx * 0.48, car.z + fz * 1.9 + rz * 0.48, fx * 42, fz * 42, 6, 0.55, 1.15);
    spawnProjectile(snap.projectiles, kind, car.id, car.x + fx * 1.9 - rx * 0.48, car.z + fz * 1.9 - rz * 0.48, fx * 42, fz * 42, 6, 0.55, 1.15);
    if (car.isPlayer) watchCarAudio.playLaser();
  } else if (skill === 'pulse') {
    car.expression = 'attack';
    car.expressionTimer = 0.7;
    car.bayOpen = 0.85;
    const kind = car.isPlayer ? 'pulse' : 'enemy_plasma';
    spawnProjectile(snap.projectiles, kind, car.id, car.x + fx * 2.1, car.z + fz * 2.1, fx * 30, fz * 30, 14, 0.95, 1.4);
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
    car.boostTimer = 1.45;
    car.invulnTimer = Math.max(car.invulnTimer, 0.35);
    car.expression = 'boost';
    car.expressionTimer = 1.45;
    car.vx += fx * 26;
    car.vz += fz * 26;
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
    car.railgunCharge = 0.01;
    car.expression = 'attack';
    car.expressionTimer = 1.2;
    if (car.isPlayer) {
      snap.lastSkillBanner = { label: 'ব্লু বাস্টার রেলগান!', color: '#38BDF8', timer: 1.5 };
      watchCarAudio.playRailgunCharge();
    }
  }
}
