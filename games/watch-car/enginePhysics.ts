import { ARENA_RADIUS, BOOST_PAD_COORDS, CAR_COLLISION_RADIUS, WATCH_CARS } from './constants';
import { applyDamage, computeDamageOutput, grantEnergy } from './engineCombat';
import { fireRailgunBeam, spawnProjectile } from './engineSkills';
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
  driftHeld: boolean,
  dt: number,
  snap: WatchBattleSnapshot
): void {
  const profile = WATCH_CARS[car.carId];
  const phys = profile.physics;

  (Object.keys(car.cooldowns) as SkillId[]).forEach((k) => {
    if (car.cooldowns[k] > 0) car.cooldowns[k] = Math.max(0, car.cooldowns[k] - dt);
  });
  if (car.expressionTimer > 0) {
    car.expressionTimer = Math.max(0, car.expressionTimer - dt);
    if (car.expressionTimer === 0) car.expression = 'determined';
  }
  if (car.lastShotTimer > 0) {
    car.lastShotTimer = Math.max(0, car.lastShotTimer - dt);
    if (car.lastShotTimer === 0) car.consecutiveShots = 0;
  }

  // Ram-air cooling: high speed cools faster, camping cools slowly
  const speedRatioMax = car.speed / phys.maxSpeed;
  if (car.overheatedTimer > 0) {
    car.overheatedTimer = Math.max(0, car.overheatedTimer - dt);
    if (car.overheatedTimer === 0) car.weaponHeat = 30;
  } else if (car.weaponHeat > 0) {
    const coolRate = car.isDrifting ? 44 : speedRatioMax > 0.6 ? 34 : speedRatioMax < 0.35 ? 10 : 20;
    car.weaponHeat = Math.max(0, car.weaponHeat - coolRate * dt);
  }

  if (car.boostTimer > 0) car.boostTimer = Math.max(0, car.boostTimer - dt);
  if (car.dragonTimer > 0) car.dragonTimer = Math.max(0, car.dragonTimer - dt);
  if (car.dodgeTimer > 0) car.dodgeTimer = Math.max(0, car.dodgeTimer - dt);
  if (car.invulnTimer > 0) car.invulnTimer = Math.max(0, car.invulnTimer - dt);
  if (car.shieldTimer > 0) car.shieldTimer = Math.max(0, car.shieldTimer - dt);
  if (car.guardBreakTimer > 0) car.guardBreakTimer = Math.max(0, car.guardBreakTimer - dt);
  if (car.stunTimer > 0) car.stunTimer = Math.max(0, car.stunTimer - dt);
  if (car.hitFlashTimer > 0) car.hitFlashTimer = Math.max(0, car.hitFlashTimer - dt);
  if (car.railgunFireTimer > 0) car.railgunFireTimer = Math.max(0, car.railgunFireTimer - dt);
  if (car.slipstreamTimer > 0) car.slipstreamTimer = Math.max(0, car.slipstreamTimer - dt);
  if (car.wallRideTimer > 0) car.wallRideTimer = Math.max(0, car.wallRideTimer - dt);
  if (car.electrifiedTimer > 0) car.electrifiedTimer = Math.max(0, car.electrifiedTimer - dt);

  if (car.gunShotCooldown > 0) car.gunShotCooldown = Math.max(0, car.gunShotCooldown - dt);
  if (car.sideBayHoldTimer > 0) car.sideBayHoldTimer = Math.max(0, car.sideBayHoldTimer - dt);
  if (car.quickShotCooldown > 0) car.quickShotCooldown = Math.max(0, car.quickShotCooldown - dt);
  if (car.drillAttackTimer > 0) car.drillAttackTimer = Math.max(0, car.drillAttackTimer - dt);
  if (car.fireRainTimer > 0) {
    car.fireRainTimer = Math.max(0, car.fireRainTimer - dt);
    car.fireRainTick -= dt;
    if (car.fireRainTick <= 0) {
      car.fireRainTick = 0.24;
      const ox = opponent.x + (Math.random() - 0.5) * 7.5;
      const oz = opponent.z + (Math.random() - 0.5) * 7.5;
      spawnProjectile(snap, car.id, car.carId, 'fire_rain', ox, oz, car.heading, 0, 12, 1.15, 1.8, 2, -6.5, 9.2);
    }
  }
  if (car.lightningStreamActive && car.carId === 'bluewill') {
    car.lightningStreamTick -= dt;
    if (car.lightningStreamTick <= 0) {
      car.lightningStreamTick = 0.18;
      const fx = Math.sin(car.heading);
      const fz = Math.cos(car.heading);
      const dx = opponent.x - car.x;
      const dz = opponent.z - car.z;
      const proj = dx * fx + dz * fz;
      const perp = Math.abs(dx * -fz + dz * fx);
      if (proj > 0 && proj < 24 && perp < 2.4) {
        const dmg = computeDamageOutput(car, opponent, 4.5, proj);
        applyDamage(opponent, car, dmg, snap, 'electric', false);
      }
      for (let i = 0; i < snap.projectiles.length; i++) {
        const pr = snap.projectiles[i];
        if (!pr.active || pr.ownerId === car.id) continue;
        const pdx = pr.x - car.x;
        const pdz = pr.z - car.z;
        const pProj = pdx * fx + pdz * fz;
        const pPerp = Math.abs(pdx * -fz + pdz * fx);
        if (pProj > 0 && pProj < 24 && pPerp < 2.2) {
          pr.active = false;
          snap.pendingEffects.push({ kind: 'spark', x: pr.x, y: 0.6, z: pr.z, heading: 0, color: 0x38bdf8, scale: 1.0 });
        }
      }
    }
  }

  if (car.gunPhase === 'opening') {
    car.gunPhaseTimer = Math.max(0, car.gunPhaseTimer - dt);
    const elapsed = 0.75 - car.gunPhaseTimer;
    car.sideBayOpen = Math.min(1, elapsed / 0.35);
    car.gunCharge = elapsed > 0.35 ? Math.min(1, (elapsed - 0.35) / 0.4) : 0;
    if (car.gunPhaseTimer <= 0) {
      car.gunPhase = 'ready';
      car.gunAmmo = 7;
      car.gunWindowTimer = 6.5;
      car.gunCharge = 1;
      car.sideBayOpen = 1;
    }
  } else if (car.gunPhase === 'ready') {
    car.sideBayOpen = 1;
    car.gunWindowTimer = Math.max(0, car.gunWindowTimer - dt);
    if (car.gunWindowTimer <= 0 || car.gunAmmo <= 0) {
      car.gunPhase = 'closing';
      car.gunPhaseTimer = 0.42;
      car.gunCharge = 0;
      car.cooldowns.laser = 3.2;
    }
  } else if (car.gunPhase === 'closing') {
    car.gunPhaseTimer = Math.max(0, car.gunPhaseTimer - dt);
    car.sideBayOpen = Math.max(0, car.gunPhaseTimer / 0.42);
    if (car.gunPhaseTimer <= 0) {
      car.gunPhase = 'closed';
      car.sideBayOpen = 0;
    }
  } else if (car.sideBayHoldTimer > 0) {
    car.sideBayOpen = Math.min(1, car.sideBayOpen + dt * 9);
  } else {
    car.sideBayOpen = Math.max(0, car.sideBayOpen - dt * 4.5);
  }
  if (car.trunkHoldTimer > 0) {
    car.trunkHoldTimer = Math.max(0, car.trunkHoldTimer - dt);
    car.trunkOpen = Math.min(1, car.trunkOpen + dt * 8);
  } else {
    car.trunkOpen = Math.max(0, car.trunkOpen - dt * 4);
  }
  const recoilDecay = Math.exp(-12 * dt);
  car.hitRecoilX *= recoilDecay;
  car.hitRecoilZ *= recoilDecay;

  if (car.shieldTimer <= 0 && car.guardBreakTimer <= 0) {
    car.guardMeter = Math.min(100, car.guardMeter + 14 * dt);
  }

  if (car.railgunCharge > 0) {
    const chargeDuration = car.carId === 'blood' ? 3.0 : car.isPlayer ? 0.78 : 0.85;
    car.railgunCharge += dt / chargeDuration;
    if (car.carId === 'blood') car.darkGlowWaveTimer += dt;
    car.bayOpen = Math.min(1, car.bayOpen + dt * 7);
    if (car.railgunCharge >= 1) {
      car.railgunCharge = 0;
      fireRailgunBeam(car, opponent, snap);
    }
  } else if (car.railgunFireTimer > 0 || car.fireRainTimer > 0 || car.armedWeapon === 'railgun') {
    car.bayOpen = Math.min(1, car.bayOpen + dt * 6);
  } else {
    car.bayOpen = Math.max(0, car.bayOpen - dt * 3.5);
  }

  // 2-Wheel Tilt Dodge with i-frames
  if (dodgeDir !== 0 && car.dodgeTimer <= 0 && car.stunTimer <= 0 && car.guardBreakTimer <= 0) {
    car.dodgeTimer = 0.55;
    car.invulnTimer = 0.38;
    car.tiltAngle = dodgeDir * 0.78;
    const rx = Math.cos(car.heading) * dodgeDir;
    const rz = -Math.sin(car.heading) * dodgeDir;
    car.vx += rx * 21;
    car.vz += rz * 21;
    snap.pendingAudio.push('dodge');
    snap.pendingEffects.push({
      kind: 'wind_trail',
      x: car.x,
      y: 0.45,
      z: car.z,
      heading: car.heading,
      color: profile.glowColor,
      scale: 0.9,
    });
  }
  if (car.dodgeTimer <= 0) {
    car.tiltAngle *= Math.exp(-10 * dt);
  }

  // Slipstream / Drafting check (18m behind opponent within 14° cone)
  const dxFromOpp = car.x - opponent.x;
  const dzFromOpp = car.z - opponent.z;
  const distOpp = Math.hypot(dxFromOpp, dzFromOpp);
  if (distOpp > 2.5 && distOpp < 18 && opponent.speed > 10) {
    const oppBackX = -Math.sin(opponent.heading);
    const oppBackZ = -Math.cos(opponent.heading);
    const dot = (dxFromOpp / distOpp) * oppBackX + (dzFromOpp / distOpp) * oppBackZ;
    if (dot > 0.94) {
      car.slipstreamTimer = 0.35;
      car.boostFuel = Math.min(100, car.boostFuel + 15 * dt);
      grantEnergy(car, 15 * dt);
    }
  } else if (distOpp < 15 && car.speed > 10) {
    grantEnergy(car, 8 * dt);
  }

  // Drift-Boost state machine
  const wantsDrift = driftHeld && car.speed > 10 && car.stunTimer <= 0;
  if (wantsDrift && Math.abs(steer) > 0.15) {
    car.isDrifting = true;
    car.driftDir = steer > 0 ? 1 : -1;
    car.driftTime += dt;
    grantEnergy(car, 12 * dt);
    car.boostFuel = Math.min(100, car.boostFuel + 10 * dt);
    if (car.driftTime > 0.5) car.consecutiveShots = 0;
    if (Math.random() < dt * 7) {
      snap.pendingEffects.push({
        kind: 'spark',
        x: car.x - Math.sin(car.heading) * 1.1,
        y: 0.18,
        z: car.z - Math.cos(car.heading) * 1.1,
        heading: car.heading,
        color: car.driftTime >= 1.65 ? 0xfacc15 : profile.glowColor,
        scale: 0.65,
      });
    }
  } else if (car.isDrifting) {
    if (car.driftTime >= 0.75) {
      const tier2 = car.driftTime >= 1.65;
      const impulse = tier2 ? 15.5 : 10.5;
      car.vx += Math.sin(car.heading) * impulse;
      car.vz += Math.cos(car.heading) * impulse;
      car.boostTimer = Math.max(car.boostTimer, tier2 ? 1.15 : 0.65);
      snap.pendingAudio.push('booster');
      snap.pendingEffects.push({
        kind: 'wind_trail',
        x: car.x,
        y: 0.4,
        z: car.z,
        heading: car.heading,
        color: tier2 ? 0xfacc15 : profile.glowColor,
        scale: tier2 ? 1.5 : 1.1,
      });
    }
    car.isDrifting = false;
    car.driftTime = 0;
    car.driftDir = 0;
  }

  // Speed-gated steering (fixes speed=0 turret spinning)
  const stunnedFactor = car.guardBreakTimer > 0 ? 0.25 : car.stunTimer > 0 ? 0.45 : 1.0;
  const wheelFactor = car.wheelsIntact >= 4 ? 1.0 : car.wheelsIntact === 3 ? 0.88 : 0.72;
  const overheatFactor = car.overheatedTimer > 0 ? 0.7 : 1.0;
  const speedTurnGate = 0.26 + 0.74 * Math.min(1, car.speed / 9);
  const fx = Math.sin(car.heading);
  const fz = Math.cos(car.heading);
  const forwardSpeed = car.vx * fx + car.vz * fz;
  const steerSign = throttle < -0.1 && forwardSpeed < -0.5 ? -1 : 1;
  const driftTurnMult = car.isDrifting ? 1.28 : 1.0;
  const effectiveSteer = car.carId === 'avan' && car.dodgeTimer > 0 ? 0 : steer;
  car.heading = normalizeAngle(
    car.heading - effectiveSteer * steerSign * phys.turnRate * driftTurnMult * speedTurnGate * stunnedFactor * dt
  );

  const nfx = Math.sin(car.heading);
  const nfz = Math.cos(car.heading);
  const nrx = Math.cos(car.heading);
  const nrz = -Math.sin(car.heading);

  const slipMult = car.slipstreamTimer > 0 ? 1.12 : 1.0;
  const boostMult = car.dragonTimer > 0 ? 1.5 : car.boostTimer > 0 ? 1.28 : 1.0;
  const accel = phys.accel * boostMult * slipMult * stunnedFactor * wheelFactor * overheatFactor;
  car.vx += nfx * throttle * accel * dt;
  car.vz += nfz * throttle * accel * dt;

  // Drift lateral-to-forward conversion vs normal grip
  if (car.dodgeTimer <= 0) {
    const lateralSpeed = car.vx * nrx + car.vz * nrz;
    const gripFactor = car.isDrifting ? phys.driftGrip : 0.88;
    const grip = Math.min(1, dt * gripFactor * 12);
    car.vx -= nrx * lateralSpeed * grip;
    car.vz -= nrz * lateralSpeed * grip;
    if (car.isDrifting) {
      const convert = Math.abs(lateralSpeed) * 0.35 * dt;
      car.vx += nfx * convert;
      car.vz += nfz * convert;
    }
  }

  const dragRate = car.slipstreamTimer > 0 ? 1.85 : 2.55;
  const drag = Math.exp(-dragRate * dt);
  car.vx *= drag;
  car.vz *= drag;

  const capSpeed = phys.maxSpeed * boostMult * slipMult * wheelFactor * overheatFactor;
  const curSpeed = Math.hypot(car.vx, car.vz);
  if (curSpeed > capSpeed) {
    const scale = capSpeed / curSpeed;
    car.vx *= scale;
    car.vz *= scale;
  }

  car.x += car.vx * dt;
  car.z += car.vz * dt;
  car.speed = Math.hypot(car.vx, car.vz);

  // Outer Banked Wall-Ride & Arena Boundary
  const dist = Math.hypot(car.x, car.z);
  const maxR = ARENA_RADIUS - CAR_COLLISION_RADIUS;
  if (dist > ARENA_RADIUS - 3.6 && car.speed > phys.maxSpeed * 0.55) {
    car.wallRideTimer = 0.25;
    car.vx *= 1 + 0.08 * phys.wallRideAffinity * dt;
    car.vz *= 1 + 0.08 * phys.wallRideAffinity * dt;
  }
  if (dist > maxR && dist > 0.001) {
    const nx = car.x / dist;
    const nz = car.z / dist;
    car.x = nx * maxR;
    car.z = nz * maxR;
    const dot = car.vx * nx + car.vz * nz;
    if (dot > 0) {
      car.vx -= 1.35 * dot * nx;
      car.vz -= 1.35 * dot * nz;
      if (dot > 5.5) {
        snap.cameraShake = Math.max(snap.cameraShake, Math.min(0.45, dot * 0.025));
        snap.pendingEffects.push({
          kind: 'spark',
          x: car.x + nx * 1.2,
          y: 0.5,
          z: car.z + nz * 1.2,
          heading: car.heading,
          color: 0xfacc15,
          scale: 0.95,
        });
        snap.pendingAudio.push('hit');
      }
    }
  }

  // Boost pad surge reaction
  for (let i = 0; i < BOOST_PAD_COORDS.length; i++) {
    const [bx, bz] = BOOST_PAD_COORDS[i];
    if (Math.hypot(car.x - bx, car.z - bz) < 2.65 && car.boostTimer < 0.45) {
      car.boostTimer = 0.85;
      car.boostFuel = Math.min(100, car.boostFuel + 18);
      car.vx += nfx * 11;
      car.vz += nfz * 11;
      snap.pendingAudio.push('booster');
      snap.pendingEffects.push({
        kind: 'shockwave',
        x: bx,
        y: 0.25,
        z: bz,
        heading: car.heading,
        color: 0x38bdf8,
        scale: 1.35,
      });
      break;
    }
  }

  // Low-HP damage spark feedback (<50% light, <25% frequent)
  const hpRatio = car.maxHp > 0 ? car.hp / car.maxHp : 1;
  if (hpRatio < 0.5) {
    const sparkRate = hpRatio < 0.25 ? 4.2 : 1.6;
    if (Math.random() < dt * sparkRate) {
      snap.pendingEffects.push({
        kind: 'spark',
        x: car.x + (Math.random() - 0.5) * 1.1,
        y: 0.65,
        z: car.z + (Math.random() - 0.5) * 1.1,
        heading: car.heading,
        color: hpRatio < 0.25 ? 0xef4444 : 0x94a3b8,
        scale: 0.55,
      });
    }
  }
}
