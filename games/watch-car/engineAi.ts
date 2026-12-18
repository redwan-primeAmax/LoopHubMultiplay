import { ARENA_RADIUS, BOOST_PAD_COORDS, OPENING_CHASE_LOCK_SEC, WATCH_CARS } from './constants';
import { normalizeAngle, stepCarPhysics } from './enginePhysics';
import { triggerSkillForCar } from './engineSkills';
import { AiState, WatchBattleSnapshot, WatchCarState } from './types';

function frameChance(probPerSec: number, dt: number): boolean {
  return Math.random() < 1 - Math.pow(1 - Math.min(0.99, probPerSec), dt);
}

export function stepRivalAi(
  rival: WatchCarState,
  player: WatchCarState,
  snap: WatchBattleSnapshot,
  dt: number
): void {
  const dx = player.x - rival.x;
  const dz = player.z - rival.z;
  const dist = Math.hypot(dx, dz);
  const angleToPlayer = Math.atan2(dx, dz);
  const aimDiff = normalizeAngle(angleToPlayer - rival.heading);
  const profile = WATCH_CARS[rival.carId];

  if (rival.aiStateTimer > 0) rival.aiStateTimer = Math.max(0, rival.aiStateTimer - dt);
  if (rival.aiReactionTimer > 0) rival.aiReactionTimer = Math.max(0, rival.aiReactionTimer - dt);

  let incomingThreat = player.railgunCharge > 0.35;
  if (!incomingThreat) {
    for (let i = 0; i < snap.projectiles.length; i++) {
      const p = snap.projectiles[i];
      if (p.active && p.ownerId === player.id && Math.hypot(p.x - rival.x, p.z - rival.z) < 8.5) {
        incomingThreat = true;
        break;
      }
    }
  }

  // 7-State Utility FSM transitions
  let nextState: AiState = rival.aiState;
  if (snap.coinDrop.active) {
    nextState = 'COIN_RUSH';
  } else if (snap.roundElapsed < OPENING_CHASE_LOCK_SEC) {
    nextState = 'OPENING_LAUNCH';
  } else if (rival.weaponHeat >= 72 || rival.overheatedTimer > 0) {
    nextState = 'COOLING_DISENGAGE';
  } else if (incomingThreat && rival.dodgeTimer <= 0) {
    nextState = 'EVADE_AND_DEFEND';
  } else if (player.overheatedTimer > 0 || player.guardBreakTimer > 0) {
    nextState = 'PUNISH_WINDOW';
  } else if (rival.aiState === 'ALIGN_AND_STRIKE' && rival.aiStateTimer <= 0) {
    nextState = 'CHASE_AND_ORBIT';
  } else if (rival.aiState === 'CHASE_AND_ORBIT' && dist < 21 && rival.energy >= 24 && rival.aiStateTimer <= 0) {
    nextState = frameChance(0.35, dt) ? 'FEINT_AND_BAIT' : 'ALIGN_AND_STRIKE';
  } else if (rival.aiState === 'FEINT_AND_BAIT' && rival.aiStateTimer <= 0) {
    nextState = 'ALIGN_AND_STRIKE';
  }

  if (nextState !== rival.aiState) {
    rival.aiState = nextState;
    rival.aiStateTimer =
      nextState === 'ALIGN_AND_STRIKE' ? 0.42
      : nextState === 'FEINT_AND_BAIT' ? 0.75
      : nextState === 'COOLING_DISENGAGE' ? 1.6
      : 1.2;
    if (nextState === 'EVADE_AND_DEFEND') {
      rival.aiReactionTimer = 0.18 + Math.random() * 0.14; // Human 180-320ms delay
    }
  }

  let targetX = player.x;
  let targetZ = player.z;
  let throttle = 0.85;
  let driftHeld = false;
  let dodgeDir: -1 | 0 | 1 = 0;

  if (rival.aiState === 'COIN_RUSH') {
    targetX = snap.coinDrop.x;
    targetZ = snap.coinDrop.z;
    throttle = 1.0;
    if (rival.cooldowns.booster <= 0 && rival.energy >= profile.skills.booster.energyCost) {
      triggerSkillForCar(rival, player, 'booster', snap);
    }
  } else if (rival.aiState === 'OPENING_LAUNCH') {
    const orbitAngle = Math.atan2(rival.x, rival.z) + 0.65;
    targetX = Math.sin(orbitAngle) * (ARENA_RADIUS - 5);
    targetZ = Math.cos(orbitAngle) * (ARENA_RADIUS - 5);
    throttle = 1.0;
    driftHeld = dist < 14;
    if (dist < 10 && rival.cooldowns.booster <= 0 && rival.energy >= profile.skills.booster.energyCost && frameChance(0.6, dt)) {
      triggerSkillForCar(rival, player, 'booster', snap);
    }
  } else if (rival.aiState === 'COOLING_DISENGAGE') {
    const awayAngle = angleToPlayer + Math.PI + 0.75;
    targetX = rival.x + Math.sin(awayAngle) * 14;
    targetZ = rival.z + Math.cos(awayAngle) * 14;
    throttle = 0.95;
    driftHeld = true;
  } else if (rival.aiState === 'EVADE_AND_DEFEND') {
    driftHeld = false;
    if (rival.aiReactionTimer <= 0) {
      if (rival.dodgeTimer <= 0 && frameChance(3.2, dt)) {
        dodgeDir = Math.random() > 0.5 ? 1 : -1;
      } else if (rival.cooldowns.shield <= 0 && rival.energy >= profile.skills.shield.energyCost && frameChance(2.4, dt)) {
        triggerSkillForCar(rival, player, 'shield', snap);
      }
      rival.aiState = 'CHASE_AND_ORBIT';
    }
  } else if (rival.aiState === 'PUNISH_WINDOW' || rival.aiState === 'ALIGN_AND_STRIKE') {
    throttle = dist > 16 ? 0.92 : 0.62;
    if (Math.abs(aimDiff) < 0.45 && dist < 24) {
      if (rival.powerCoin >= 100 && snap.round >= 2 && !snap.coinDrop.active) {
        triggerSkillForCar(rival, player, 'dragon', snap);
      } else if (rival.cooldowns.railgun <= 0 && rival.energy >= profile.skills.railgun.energyCost && (rival.aiState === 'PUNISH_WINDOW' || frameChance(0.85, dt))) {
        triggerSkillForCar(rival, player, 'railgun', snap);
      } else if (rival.cooldowns.pulse <= 0 && rival.energy >= profile.skills.pulse.energyCost && dist < 18) {
        triggerSkillForCar(rival, player, 'pulse', snap);
      } else if (rival.cooldowns.laser <= 0 && rival.energy >= profile.skills.laser.energyCost) {
        triggerSkillForCar(rival, player, 'laser', snap);
      }
      rival.aiState = 'CHASE_AND_ORBIT';
      rival.aiStateTimer = 1.4;
    }
  } else {
    // CHASE_AND_ORBIT / FEINT_AND_BAIT (seek boost pad when energy is low)
    if (rival.energy < 30 && BOOST_PAD_COORDS.length > 0) {
      let best = BOOST_PAD_COORDS[0];
      let bestD = Infinity;
      for (let i = 0; i < BOOST_PAD_COORDS.length; i++) {
        const [bx, bz] = BOOST_PAD_COORDS[i];
        const d = Math.hypot(bx - rival.x, bz - rival.z);
        if (d < bestD) { bestD = d; best = BOOST_PAD_COORDS[i]; }
      }
      targetX = best[0];
      targetZ = best[1];
      throttle = 1.0;
    } else {
      const flank = dist > 16 ? 0.24 : Math.sin(snap.roundElapsed * 1.4) * 0.55;
      const orbitHeading = normalizeAngle(angleToPlayer + flank);
      targetX = rival.x + Math.sin(orbitHeading) * 12;
      targetZ = rival.z + Math.cos(orbitHeading) * 12;
      throttle = dist > 15 ? 0.96 : 0.78;
      driftHeld = dist < 13 && Math.abs(aimDiff) > 0.4;
    }
  }

  const desiredHeading = Math.atan2(targetX - rival.x, targetZ - rival.z);
  const hDiff = normalizeAngle(desiredHeading - rival.heading);
  const steer = Math.max(-1, Math.min(1, -hDiff * 2.1));

  stepCarPhysics(rival, player, throttle, steer, dodgeDir, driftHeld, dt, snap);
}
