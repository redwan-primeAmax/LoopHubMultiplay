import { PLAYER_PALETTE, PlayerInfo } from '@/lib/p2p/types';
import {
  BOOST_PADS,
  projectOntoTrack,
  TRACK_CURVE,
  TRACK_WIDTH,
} from './track';
import {
  CarCustomization,
  DEFAULT_CAR_CUSTOMIZATION,
  RacerState,
  TurboInput,
  TurboWorldSnapshot,
} from './types';

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

const BOT_PRESETS: Array<{ name: string; custom: CarCustomization }> = [
  {
    name: 'Viper AI',
    custom: {
      paintColor: '#10B981',
      accentColor: '#FDE047',
      wing: 'twin-aero',
      bodyKit: 'widebody',
      rims: 'mesh-gold',
      hoodScoop: 'supercharger',
      exhaust: 'quad-titanium',
      livery: 'racing-twin',
      underglow: 'emerald',
    },
  },
  {
    name: 'Apex AI',
    custom: {
      paintColor: '#38BDF8',
      accentColor: '#FFFFFF',
      wing: 'gt-carbon',
      bodyKit: 'aero-gt',
      rims: 'sport-5',
      hoodScoop: 'vented',
      exhaust: 'dual-chrome',
      livery: 'side-flash',
      underglow: 'cyan',
    },
  },
  {
    name: 'blaze AI',
    custom: {
      paintColor: '#F59E0B',
      accentColor: '#0F172A',
      wing: 'gt-carbon',
      bodyKit: 'widebody',
      rims: 'deep-dish',
      hoodScoop: 'supercharger',
      exhaust: 'quad-titanium',
      livery: 'racing-twin',
      underglow: 'amber',
    },
  },
  {
    name: 'Nova AI',
    custom: {
      paintColor: '#A78BFA',
      accentColor: '#38BDF8',
      wing: 'street-lip',
      bodyKit: 'aero-gt',
      rims: 'aero-disc',
      hoodScoop: 'vented',
      exhaust: 'dual-chrome',
      livery: 'clean',
      underglow: 'crimson',
    },
  },
];

function computeGridSlot(index: number): { x: number; z: number; rotY: number } {
  const row = Math.floor(index / 2);
  const col = index % 2 === 0 ? -1 : 1;
  const t = (1 - (row * 0.02 + 0.008) + 1) % 1;
  const p = TRACK_CURVE.getPointAt(t);
  const tang = TRACK_CURVE.getTangentAt(t).normalize();
  const nx = -tang.z;
  const nz = tang.x;
  return {
    x: p.x + nx * col * 3.4,
    z: p.z + nz * col * 3.4,
    rotY: Math.atan2(-tang.x, -tang.z),
  };
}

export function createInitialTurboWorld(roomPlayers: PlayerInfo[]): TurboWorldSnapshot {
  const racers: RacerState[] = roomPlayers.map((p, idx) => {
    const pos = computeGridSlot(idx);
    const palette = PLAYER_PALETTE[idx % PLAYER_PALETTE.length];
    const isBot = p.kind === 'bot';
    const preset = BOT_PRESETS[idx % BOT_PRESETS.length];
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      isBot,
      ready: isBot,
      x: pos.x,
      z: pos.z,
      rotY: pos.rotY,
      speed: 0,
      steerAngle: 0,
      boostFuel: 100,
      boosting: false,
      drifting: false,
      lap: 1,
      trackT: 0,
      checkpoint: 0,
      progressScore: 0,
      finished: false,
      finishTime: null,
      customization: isBot
        ? { ...preset.custom, paintColor: p.color || preset.custom.paintColor }
        : {
            ...DEFAULT_CAR_CUSTOMIZATION,
            paintColor: p.avatar?.shirtColor || p.color || palette.hex,
            accentColor: p.avatar?.accentColor || DEFAULT_CAR_CUSTOMIZATION.accentColor,
          },
    };
  });

  return {
    phase: 'GARAGE',
    countdown: 3.0,
    elapsed: 0,
    totalLaps: 3,
    racers,
    winnerId: null,
  };
}

export function startTurboCountdown(world: TurboWorldSnapshot): void {
  world.racers.forEach((r, idx) => {
    const pos = computeGridSlot(idx);
    r.x = pos.x;
    r.z = pos.z;
    r.rotY = pos.rotY;
    r.speed = 0;
    r.steerAngle = 0;
    r.boostFuel = 100;
    r.boosting = false;
    r.drifting = false;
    r.lap = 1;
    r.trackT = 0;
    r.checkpoint = 0;
    r.progressScore = 0;
    r.finished = false;
    r.finishTime = null;
  });
  world.phase = 'COUNTDOWN';
  world.countdown = 3.0;
  world.elapsed = 0;
  world.winnerId = null;
}

export function stepTurboWorld(
  world: TurboWorldSnapshot,
  dt: number,
  inputsMap: Map<string, TurboInput>
): void {
  // Always apply customization updates in Garage
  for (const r of world.racers) {
    if (r.isBot) continue;
    const inp = inputsMap.get(r.id);
    if (inp?.customization) {
      r.customization = inp.customization;
    }
    if (typeof inp?.garageReady === 'boolean') {
      r.ready = inp.garageReady;
    }
  }

  if (world.phase === 'GARAGE' || world.phase === 'FINISHED') return;

  if (world.phase === 'COUNTDOWN') {
    world.countdown = Math.max(0, world.countdown - dt);
    if (world.countdown <= 0) {
      world.phase = 'RACING';
    }
    return;
  }

  world.elapsed += dt;

  for (const r of world.racers) {
    if (r.finished) {
      r.speed *= Math.max(0, 1 - dt * 2.5);
      r.boosting = false;
      continue;
    }

    let gas = false;
    let brake = false;
    let steerInput = 0;
    let wantBoost = false;
    const rawInp = !r.isBot ? inputsMap.get(r.id) : undefined;
    const cp = rawInp?.clientPose;
    const canAdoptGuestPose =
      !r.isBot &&
      Boolean(cp) &&
      Number.isFinite(cp!.x) &&
      Number.isFinite(cp!.z) &&
      Number.isFinite(cp!.rotY) &&
      Number.isFinite(cp!.speed) &&
      Math.hypot(cp!.x - r.x, cp!.z - r.z) < 34;

    if (canAdoptGuestPose && cp) {
      r.x = cp.x;
      r.z = cp.z;
      r.rotY = cp.rotY;
      r.speed = Math.max(-16, Math.min(72, cp.speed));
      r.steerAngle = Math.max(-0.5, Math.min(0.5, cp.steerAngle));
      r.boostFuel = Math.max(0, Math.min(100, cp.boostFuel));
      r.boosting = Boolean(cp.boosting);
      r.drifting = Boolean(cp.drifting);
    } else {
    if (r.isBot) {
      const proj = projectOntoTrack(r.x, r.z);
      const speedNorm = Math.min(1, Math.abs(r.speed) / 48);
      const lookAhead = 0.022 + speedNorm * 0.024;
      const lookT = (proj.t + lookAhead) % 1;
      const farT = (proj.t + lookAhead * 2.1) % 1;
      const targetPt = TRACK_CURVE.getPointAt(lookT);
      const tangNear = TRACK_CURVE.getTangentAt(lookT).normalize();
      const tangFar = TRACK_CURVE.getTangentAt(farT).normalize();
      const cornerSharpness = 1 - Math.max(-1, Math.min(1, tangNear.dot(tangFar)));

      // Preferred racing lane + rival avoidance
      let laneOffset = ((r.slot % 3) - 1) * 2.3;
      for (const other of world.racers) {
        if (other.id === r.id) continue;
        const odx = other.x - r.x;
        const odz = other.z - r.z;
        const od2 = odx * odx + odz * odz;
        if (od2 < 64) {
          const fwdX = -Math.sin(r.rotY);
          const fwdZ = -Math.cos(r.rotY);
          const ahead = odx * fwdX + odz * fwdZ;
          if (ahead > 0.5 && ahead < 7.5) {
            const side = odx * proj.nx + odz * proj.nz;
            laneOffset += side >= 0 ? -3.0 : 3.0;
          }
        }
      }
      laneOffset = Math.max(-TRACK_WIDTH * 0.34, Math.min(TRACK_WIDTH * 0.34, laneOffset));

      const lookNx = -tangNear.z;
      const lookNz = tangNear.x;
      const dx = targetPt.x + lookNx * laneOffset - r.x;
      const dz = targetPt.z + lookNz * laneOffset - r.z;
      const desiredRotY = Math.atan2(-dx, -dz);
      const diff = wrapAngle(desiredRotY - r.rotY);

      // Stuck recovery: gently realign toward track tangent if wedged against a barrier
      if (Math.abs(r.speed) < 3.5 && Math.abs(diff) > 1.25) {
        r.rotY = wrapAngle(r.rotY + Math.sign(diff) * Math.min(Math.abs(diff), dt * 3.8));
        r.x += (proj.nearestX - r.x) * Math.min(1, dt * 2.5);
        r.z += (proj.nearestZ - r.z) * Math.min(1, dt * 2.5);
      }

      // Note: r.rotY -= steerInput * ... so positive diff requires NEGATIVE steerInput!
      steerInput = Math.max(-1, Math.min(1, -diff * 2.35));
      const needsCornerBrake = (cornerSharpness > 0.14 || Math.abs(diff) > 0.55) && r.speed > 26;
      gas = !needsCornerBrake;
      brake = needsCornerBrake && r.speed > 34;
      wantBoost = Math.abs(diff) < 0.14 && cornerSharpness < 0.05 && r.boostFuel > 45;
    } else if (rawInp) {
      gas = rawInp.gas;
      brake = rawInp.brake;
      wantBoost = rawInp.boost;
      if (typeof rawInp.steerAxis === 'number' && Math.abs(rawInp.steerAxis) > 0.04) {
        steerInput = Math.max(-1, Math.min(1, rawInp.steerAxis));
      } else {
        steerInput = (rawInp.right ? 1 : 0) - (rawInp.left ? 1 : 0);
      }
    }

    // Nitro Booster + Auto-refill system (1-tap fires instant explosive surge even from standstill!)
    const canBoost = wantBoost && r.boostFuel > 4;
    r.boosting = canBoost;
    if (canBoost) {
      r.boostFuel = Math.max(0, r.boostFuel - 25 * dt);
    } else {
      // Auto-refills over time!
      r.boostFuel = Math.min(100, r.boostFuel + 16 * dt);
    }

    // Acceleration & Top speed (explosive nitro surge on tap!)
    const botPace = r.isBot ? 0.87 + (r.slot % 4) * 0.025 : 1.0;
    const baseMaxSpeed = 48 * botPace;
    const maxSpeed = canBoost ? baseMaxSpeed * 1.52 : baseMaxSpeed;
    const accel = (canBoost ? 68 : 29) * botPace;

    if (canBoost && !brake) {
      r.speed = Math.max(r.speed, baseMaxSpeed * 0.65);
      r.speed += accel * dt;
    } else if (gas) {
      r.speed += accel * dt;
    } else if (brake) {
      if (r.speed > 1.5) r.speed -= 42 * dt;
      else r.speed -= 18 * dt;
    } else {
      r.speed *= Math.max(0, 1 - dt * 1.15);
    }

    r.speed = Math.max(-14, Math.min(maxSpeed, r.speed));

    // Natural front wheel visual steerAngle + car yaw turning
    const targetSteerAngle = -steerInput * 0.44;
    r.steerAngle += (targetSteerAngle - r.steerAngle) * Math.min(1, dt * 10);

    const speedRatio = Math.min(1, Math.abs(r.speed) / 20);
    const turnDir = r.speed >= -0.5 ? 1 : -1;
    r.rotY -= steerInput * 2.25 * speedRatio * turnDir * dt;
    r.drifting = Math.abs(steerInput) > 0.7 && r.speed > 26;

    const fwdX = -Math.sin(r.rotY);
    const fwdZ = -Math.cos(r.rotY);
    r.x += fwdX * r.speed * dt;
    r.z += fwdZ * r.speed * dt;

    // Check Boost Pads on track
    for (const pad of BOOST_PADS) {
      const dx = r.x - pad.x;
      const dz = r.z - pad.z;
      if (dx * dx + dz * dz < 14) {
        r.boostFuel = Math.min(100, r.boostFuel + 36);
        r.speed = Math.max(r.speed, baseMaxSpeed * 1.32);
        r.boosting = true;
      }
    }
    }

    // Track barrier guardrail clamping & lap progress
    const proj = projectOntoTrack(r.x, r.z);
    const maxLateral = TRACK_WIDTH * 0.56;
    if (Math.abs(proj.lateral) > maxLateral) {
      const sign = Math.sign(proj.lateral);
      r.x = proj.nearestX + proj.nx * sign * maxLateral;
      r.z = proj.nearestZ + proj.nz * sign * maxLateral;
      r.speed *= 0.86;
    }

    r.trackT = proj.t;
    const sector = Math.floor(proj.t * 4); // 0, 1, 2, 3
    if (sector === (r.checkpoint + 1) % 4) {
      if (r.checkpoint === 3 && sector === 0) {
        if (r.lap >= world.totalLaps) {
          r.finished = true;
          r.finishTime = Number(world.elapsed.toFixed(2));
          if (!world.winnerId) {
            world.winnerId = r.id;
          }
        } else {
          r.lap += 1;
        }
      }
      r.checkpoint = sector;
    }

    r.progressScore = r.finished
      ? 10000 - (r.finishTime ?? 999)
      : (r.lap - 1) * 100 + r.checkpoint * 20 + r.trackT * 20;
  }

  // Car-to-car soft bumper collision
  for (let i = 0; i < world.racers.length; i++) {
    for (let j = i + 1; j < world.racers.length; j++) {
      const a = world.racers[i];
      const b = world.racers[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      const minDist = 2.6;
      if (d2 > 0.001 && d2 < minDist * minDist) {
        const d = Math.sqrt(d2);
        const push = (minDist - d) * 0.5;
        const nx = dx / d;
        const nz = dz / d;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }

  // Check if all human racers finished
  const humans = world.racers.filter((r) => !r.isBot);
  if (humans.length > 0 && humans.every((h) => h.finished)) {
    world.phase = 'FINISHED';
  }
}

/**
 * Zero-Lag Local Guest Physics for Turbo Circuit 3D:
 * Simulates the Guest's own race car at 60fps directly on their device!
 */
export function stepLocalTurboRacer(
  world: TurboWorldSnapshot,
  localPlayerId: string,
  inp: TurboInput,
  dt: number
): void {
  if (world.phase !== 'RACING') return;
  const r = world.racers.find((rc) => rc.id === localPlayerId);
  if (!r || r.finished) return;

  const steerInput =
    typeof inp.steerAxis === 'number' && Math.abs(inp.steerAxis) > 0.04
      ? Math.max(-1, Math.min(1, inp.steerAxis))
      : (inp.right ? 1 : 0) - (inp.left ? 1 : 0);

  const canBoost = inp.boost && r.boostFuel > 4;
  r.boosting = canBoost;
  if (canBoost) {
    r.boostFuel = Math.max(0, r.boostFuel - 25 * dt);
  } else {
    r.boostFuel = Math.min(100, r.boostFuel + 16 * dt);
  }

  const baseMaxSpeed = 48;
  const maxSpeed = canBoost ? baseMaxSpeed * 1.52 : baseMaxSpeed;
  const accel = canBoost ? 68 : 29;

  if (canBoost && !inp.brake) {
    r.speed = Math.max(r.speed, baseMaxSpeed * 0.65);
    r.speed += accel * dt;
  } else if (inp.gas) {
    r.speed += accel * dt;
  } else if (inp.brake) {
    if (r.speed > 1.5) r.speed -= 42 * dt;
    else r.speed -= 18 * dt;
  } else {
    r.speed *= Math.max(0, 1 - dt * 1.15);
  }
  r.speed = Math.max(-14, Math.min(maxSpeed, r.speed));

  const targetSteerAngle = -steerInput * 0.44;
  r.steerAngle += (targetSteerAngle - r.steerAngle) * Math.min(1, dt * 10);

  const speedRatio = Math.min(1, Math.abs(r.speed) / 20);
  const turnDir = r.speed >= -0.5 ? 1 : -1;
  r.rotY -= steerInput * 2.25 * speedRatio * turnDir * dt;
  r.drifting = Math.abs(steerInput) > 0.7 && r.speed > 26;

  r.x += -Math.sin(r.rotY) * r.speed * dt;
  r.z += -Math.cos(r.rotY) * r.speed * dt;

  for (const pad of BOOST_PADS) {
    const dx = r.x - pad.x;
    const dz = r.z - pad.z;
    if (dx * dx + dz * dz < 14) {
      r.boostFuel = Math.min(100, r.boostFuel + 36);
      r.speed = Math.max(r.speed, baseMaxSpeed * 1.32);
      r.boosting = true;
    }
  }

  const proj = projectOntoTrack(r.x, r.z);
  const maxLateral = TRACK_WIDTH * 0.56;
  if (Math.abs(proj.lateral) > maxLateral) {
    const sign = Math.sign(proj.lateral);
    r.x = proj.nearestX + proj.nx * sign * maxLateral;
    r.z = proj.nearestZ + proj.nz * sign * maxLateral;
    r.speed *= 0.86;
  }

  // Soft local bumper avoidance against rival cars
  for (const other of world.racers) {
    if (other.id === r.id) continue;
    const dx = r.x - other.x;
    const dz = r.z - other.z;
    const d2 = dx * dx + dz * dz;
    const minDist = 2.6;
    if (d2 > 0.001 && d2 < minDist * minDist) {
      const d = Math.sqrt(d2);
      const push = (minDist - d) * 0.55;
      r.x += (dx / d) * push;
      r.z += (dz / d) * push;
    }
  }
}
