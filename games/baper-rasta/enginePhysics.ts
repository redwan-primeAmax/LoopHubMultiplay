import {
  DIVIDER_HALF_WIDTH,
  isDividerBreak,
  ROAD_HALF_WIDTH,
  wrapZ,
  wrappedDeltaZ,
} from './engineInit';
import {
  BAPER_VEHICLES,
  BaperInput,
  BaperPlayer,
  BaperSnapshot,
  ChaosFeedItem,
  TrafficVehicle,
} from './types';

export function computeBotInput(p: BaperPlayer, world: BaperSnapshot): BaperInput {
  if (p.sergeantStop) return { forward: 0, turn: 0, bribeChoice: { choice: 'pay', seq: Math.floor(world.elapsed * 2) } };
  if (p.battery < 18 && p.nearPoleId) return { forward: 0, turn: 0, hookCharge: true };
  let targetX = p.slot % 2 === 0 ? 6.2 : 9.4;
  for (const tf of world.traffic) {
    if (tf.smashedTimer > 0) continue;
    const dz = wrappedDeltaZ(tf.z, p.z);
    if (dz < 0 && dz > -28 && Math.abs(tf.x - p.x) < 3.4) {
      targetX = p.x < 7 ? p.x + 3.6 : p.x - 3.6;
      break;
    }
  }
  const dx = targetX - p.x;
  const turn = Math.max(-1, Math.min(1, -dx * 0.35));
  return { forward: 0.9, turn, boost: p.battery > 35 && Math.sin(world.elapsed + p.slot) > 0.7 };
}

export function integratePlayerMotion(
  p: BaperPlayer,
  inp: BaperInput,
  dt: number,
  signalRed: boolean
): void {
  const spec = BAPER_VEHICLES[p.vehicleType];
  const speedMul = Math.max(0.7, Math.min(1.5, inp.speedMul ?? 1));
  const turnMul = Math.max(0.7, Math.min(1.5, inp.turnMul ?? 1));
  const drainMul = Math.max(0.45, Math.min(1.4, inp.drainMul ?? 1));

  if (p.hornPulse > 0) p.hornPulse = Math.max(0, p.hornPulse - dt);
  if (p.speechTimer > 0) p.speechTimer = Math.max(0, p.speechTimer - dt);
  if (p.sergeantCooldown > 0) p.sergeantCooldown = Math.max(0, p.sergeantCooldown - dt);
  if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
  if ((p.nearMissCooldown ?? 0) > 0) p.nearMissCooldown = Math.max(0, (p.nearMissCooldown ?? 0) - dt);
  if ((p.jumpY ?? 0) > 0 || (p.jumpVy ?? 0) > 0) {
    p.jumpVy = (p.jumpVy ?? 0) - 24 * dt;
    p.jumpY = Math.max(0, (p.jumpY ?? 0) + p.jumpVy * dt);
    if (p.jumpY <= 0) {
      p.jumpY = 0;
      p.jumpVy = 0;
    }
  }

  if (p.wrecked || p.sergeantStop || p.fotaStoppedTimer > 0) {
    p.speed *= Math.max(0, 1 - 6 * dt);
    return;
  }

  const batteryFactor = p.battery > 6 ? 1 : 0.38;
  const maxSpd = spec.maxSpeed * speedMul * (inp.boost && p.battery > 12 ? 1.24 : 1.0) * batteryFactor;
  const rawFwd = Math.max(-1, Math.min(1, inp.forward || 0));

  if (rawFwd > 0.05) {
    p.brakeHoldSec = 0;
    p.speed = Math.min(maxSpd, p.speed + spec.accel * rawFwd * dt);
  } else if (rawFwd < -0.05) {
    if (p.speed > 0.8) {
      p.brakeHoldSec = 0;
      p.speed = Math.max(0, p.speed + rawFwd * spec.accel * 1.9 * dt);
    } else {
      p.brakeHoldSec += dt;
      if (p.brakeHoldSec >= 0.45) {
        p.speed = Math.max(-maxSpd * 0.48, p.speed + rawFwd * spec.accel * 0.9 * dt);
      } else {
        p.speed = 0;
      }
    }
  } else {
    p.brakeHoldSec = 0;
    p.speed *= Math.max(0, 1 - 1.9 * dt);
  }

  const steerInput = Math.max(-1, Math.min(1, inp.turn || 0));
  const steerFlip = p.speed < -0.35 ? -1 : 1;
  const speedRatio = Math.min(1, Math.abs(p.speed) / 9 + 0.25);
  p.rotY = Math.max(-0.55, Math.min(0.55, p.rotY + steerInput * steerFlip * spec.turnSpeed * turnMul * speedRatio * dt));
  if (Math.abs(steerInput) < 0.08) {
    p.rotY *= Math.max(0, 1 - 4.2 * dt);
  }

  const nextX = p.x - Math.sin(p.rotY) * p.speed * dt;
  const nextZ = wrapZ(p.z - Math.cos(p.rotY) * p.speed * dt);

  // Road divider & sidewalk barrier
  if (!isDividerBreak(nextZ) && Math.abs(nextX) < DIVIDER_HALF_WIDTH + spec.width * 0.42) {
    p.x = nextX < 0 ? -(DIVIDER_HALF_WIDTH + spec.width * 0.45) : DIVIDER_HALF_WIDTH + spec.width * 0.45;
    p.rotY *= 0.4;
  } else {
    p.x = Math.max(-ROAD_HALF_WIDTH + spec.width * 0.45, Math.min(ROAD_HALF_WIDTH - spec.width * 0.45, nextX));
  }
  p.z = nextZ;

  const moved = Math.abs(p.speed) * dt;
  p.distanceDriven += moved;
  p.wrongSideActive = p.x < -DIVIDER_HALF_WIDTH;

  if (p.comboTimer > 0) {
    p.comboTimer = Math.max(0, p.comboTimer - dt);
    if (p.comboTimer === 0) p.comboMult = 1;
  }

  if (moved > 0.05) {
    const mult = (p.wrongSideActive ? 2.0 : 1.0) * p.comboMult;
    p.nationalLoss += Math.round(moved * 42 * mult);
    if (p.wrongSideActive) {
      p.wrongSideSec += dt;
      p.wrongSideMeters += moved;
    }
    const boostDrain = inp.boost ? 1.55 : 1.0;
    p.battery = Math.max(0, p.battery - spec.drainRate * drainMul * boostDrain * dt);
  }

  if (signalRed && Math.abs(p.speed) < 0.8 && p.x > 0 && p.x < 11) {
    p.nationalLoss = Math.max(0, p.nationalLoss);
  }
}

export function stepPlayerCollisions(
  p: BaperPlayer,
  traffic: TrafficVehicle[],
  addFeed: (text: string, tone: ChaosFeedItem['tone']) => void,
  emitEvent: (type: string, text?: string) => void
): void {
  if (p.wrecked) return;
  const spec = BAPER_VEHICLES[p.vehicleType];

  for (const tf of traffic) {
    if (tf.smashedTimer > 0) continue;
    if ((p.jumpY ?? 0) > 1.8 && tf.kind !== 'bus' && tf.kind !== 'truck') continue;
    const dx = Math.abs(p.x - tf.x);
    const dz = Math.abs(wrappedDeltaZ(p.z, tf.z));
    // Pink Mohila Bus brakes politely when approaching player
    if (tf.kind === 'bus' && tf.color.toLowerCase() === '#ec4899' && dx < 3.4 && dz < 18) {
      tf.speed = Math.max(3.5, tf.speed * 0.88);
    }
    const hitX = (spec.width + tf.width) * 0.44;
    const hitZ = (spec.length + tf.length) * 0.44;
    if (dx < hitX && dz < hitZ) {
      if (tf.kind === 'bus' || tf.kind === 'truck') {
        if (Math.abs(p.speed) > 9 || tf.speed > 10) {
          p.wrecked = true;
          p.wreckReason = 'bus_truck';
          p.wrecks += 1;
          p.speed = 0;
          p.nationalLoss += 65000;
          p.speechText = tf.kind === 'bus' ? 'সিটি বাসের নিচে চ্যাপ্টা!' : 'হাইওয়ে ট্রাকে ধাক্কা!';
          p.speechTimer = 4.0;
          addFeed(`${p.name}: ${tf.kind === 'bus' ? 'ঢাকা সিটি বাসের' : 'ভারী ট্রাকের'} সাথে মুখোমুখি সংঘর্ষ!`, 'chaos');
          emitEvent('wreck', p.speechText);
          return;
        }
        p.speed = -4;
      } else if (tf.kind === 'vip') {
        tf.smashedTimer = 7.0;
        p.carsBikesSmashed += 1;
        p.nationalLoss += Math.round(85000 * p.comboMult);
        p.comboTimer = 5.0;
        p.comboMult = Math.min(5, p.comboMult + 1.0);
        p.mobAnger = Math.min(100, p.mobAnger + 26);
        p.stunTimer = 0.7;
        p.speed *= 0.45;
        p.speechText = 'ভিআইপি গাড়িতে ধাক্কা! +৳৮৫,০০০ ক্ষতি!';
        p.speechTimer = 2.6;
        addFeed(`${p.name}: ভিআইপি প্রোটোকল গাড়িতে মেরেছে! প্রোটোকল ভাঙচুর!`, 'event');
        emitEvent('vip', p.speechText);
      } else {
        tf.smashedTimer = 6.0;
        p.carsBikesSmashed += 1;
        p.nationalLoss += Math.round(16000 * p.comboMult);
        p.comboTimer = 4.0;
        p.comboMult = Math.min(5, p.comboMult + 0.5);
        p.mobAnger = Math.min(100, p.mobAnger + 10);
        p.speed *= 0.72;
        p.speechText = `${tf.kind === 'bike' ? 'বাইক' : 'গাড়ি'} সাইড করলাম!`;
        p.speechTimer = 1.6;
        emitEvent('smash', p.speechText);
      }
    } else if (
      (tf.kind === 'bus' || tf.kind === 'truck') &&
      (p.nearMissCooldown ?? 0) <= 0 &&
      Math.abs(p.speed) > 15 &&
      dx < hitX + 1.45 &&
      dz < hitZ + 0.8
    ) {
      p.nearMissCooldown = 2.2;
      const bonus = Math.round(2200 * p.comboMult);
      p.nationalLoss += bonus;
      p.comboTimer = 3.5;
      p.comboMult = Math.min(5, p.comboMult + 0.25);
      p.speechText = `গা ঘেঁষে পার! +৳${bonus.toLocaleString()}`;
      p.speechTimer = 1.4;
      emitEvent('smash', p.speechText);
    }
  }
}

export function stepLocalBaperPlayer(
  world: BaperSnapshot,
  localPlayerId: string,
  input: BaperInput,
  dt: number
): BaperPlayer | null {
  const src = world.players.find((pl) => pl.id === localPlayerId);
  if (!src) return null;
  const clone: BaperPlayer = { ...src };
  integratePlayerMotion(clone, input, dt, world.signalRed);
  return clone;
}
