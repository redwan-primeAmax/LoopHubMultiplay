import { normalizeAngle, stepCarPhysics } from './enginePhysics';
import { triggerSkillForCar } from './engineSkills';
import { WatchBattleSnapshot, WatchCarState } from './types';

export function stepRivalAi(
  rival: WatchCarState,
  player: WatchCarState,
  snap: WatchBattleSnapshot,
  dt: number
): void {
  const rdx = player.x - rival.x;
  const rdz = player.z - rival.z;
  const rDist = Math.hypot(rdx, rdz);
  const flankOffset = rDist > 16 ? 0.15 : Math.sin(snap.timeRemaining * 1.3) * 0.42;
  const desiredHeading = normalizeAngle(Math.atan2(rdx, rdz) + flankOffset);
  const rDiff = normalizeAngle(desiredHeading - rival.heading);
  const aimDiff = normalizeAngle(Math.atan2(rdx, rdz) - rival.heading);
  const rSteer = Math.max(-1, Math.min(1, -rDiff * 2.2));
  const rThrottle = rival.dragonTimer > 0 ? 1 : rDist > 14 ? 0.92 : rDist < 6.5 ? -0.3 : 0.7;

  let incomingShot = false;
  for (let i = 0; i < snap.projectiles.length; i++) {
    const p = snap.projectiles[i];
    if (p.active && p.ownerId === player.id && Math.hypot(p.x - rival.x, p.z - rival.z) < 7.5) {
      incomingShot = true;
      break;
    }
  }
  const rDodge: -1 | 0 | 1 =
    (player.railgunCharge > 0.35 || incomingShot) && rival.dodgeTimer <= 0 && Math.random() < 0.25
      ? Math.random() > 0.5
        ? 1
        : -1
      : 0;

  if ((player.railgunCharge > 0.45 || incomingShot) && rival.cooldowns.shield <= 0 && Math.random() < 0.25) {
    triggerSkillForCar(rival, player, 'shield', snap);
  } else if (rival.powerCoin >= 100) {
    triggerSkillForCar(rival, player, 'dragon', snap);
  } else if (Math.abs(aimDiff) < 0.32 && rDist < 24) {
    if (rival.cooldowns.railgun <= 0 && rDist > 10 && Math.random() < 0.08) {
      triggerSkillForCar(rival, player, 'railgun', snap);
    } else if (rival.cooldowns.pulse <= 0 && rDist < 18) {
      triggerSkillForCar(rival, player, 'pulse', snap);
    } else if (rival.cooldowns.laser <= 0) {
      triggerSkillForCar(rival, player, 'laser', snap);
    }
  } else if (rDist > 17 && rival.cooldowns.booster <= 0 && Math.random() < 0.06) {
    triggerSkillForCar(rival, player, 'booster', snap);
  }

  stepCarPhysics(rival, player, rThrottle, rSteer, rDodge, dt, snap);
}
