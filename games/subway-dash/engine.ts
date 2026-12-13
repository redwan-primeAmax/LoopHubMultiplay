import { PlayerInfo } from '@/lib/p2p/types';
import {
  LANE_SPACING,
  SubwayInputAction,
  SubwayObstacle,
  SubwayPhase,
  SubwayRunnerState,
  SubwayWorldSnapshot,
  TRACK_FINISH_Z,
  TRAIN_ROOF_Y,
  TrackLane,
} from './types';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LANES: TrackLane[] = [-1, 0, 1];

export function generateSubwayTrack(
  seed: number,
  raceDistance = TRACK_FINISH_Z
): SubwayObstacle[] {
  const rng = mulberry32(seed);
  const items: SubwayObstacle[] = [];
  let id = 1;
  let cursor = 55;
  const finishZ = Math.max(400, raceDistance);

  while (cursor < finishZ - 65) {
    const pattern = rng();

    if (pattern < 0.44) {
      // Train station block: 1 or 2 lanes have trains, at least 1 lane always passable or rampable
      const shuffled = [...LANES].sort(() => rng() - 0.5);
      const trainCount = rng() < 0.55 ? 2 : 1;

      for (let i = 0; i < trainCount; i++) {
        const lane = shuffled[i];
        const isRamp = i === 0 && rng() < 0.6;
        const trainLen = 14 + Math.floor(rng() * 2) * 8; // 14m or 22m
        const isMoving = !isRamp && rng() < 0.35;

        items.push({
          id: id++,
          lane,
          z: cursor,
          length: trainLen,
          kind: isRamp ? 'train_ramp' : isMoving ? 'train_moving' : 'train_static',
          colorIndex: Math.floor(rng() * 4),
        });

        // Put roof coins on ramp trains to reward surfing train roofs!
        if (isRamp) {
          for (let c = 0; c < 4; c++) {
            items.push({
              id: id++,
              lane,
              z: cursor + 3 + c * 3.2,
              length: 1,
              kind: 'coin',
              colorIndex: 0,
              y: TRAIN_ROOF_Y + 0.9,
            });
          }
        }
      }

      // Line of coins on the open lane
      const openLane = shuffled[trainCount] ?? shuffled[2];
      for (let c = 0; c < 4; c++) {
        items.push({
          id: id++,
          lane: openLane,
          z: cursor + c * 3.2,
          length: 1,
          kind: 'coin',
          colorIndex: 0,
          y: 0.95,
        });
      }

      cursor += 36 + rng() * 14;
    } else if (pattern < 0.78) {
      // Barrier wave across 2 lanes (mix of low jump barriers & high slide barriers)
      const shuffled = [...LANES].sort(() => rng() - 0.5);
      for (let i = 0; i < 2; i++) {
        const kind = rng() < 0.5 ? 'low_barrier' : 'high_barrier';
        items.push({
          id: id++,
          lane: shuffled[i],
          z: cursor,
          length: 1.5,
          kind,
          colorIndex: 0,
        });
      }
      // Coins in the open lane
      for (let c = 0; c < 3; c++) {
        items.push({
          id: id++,
          lane: shuffled[2],
          z: cursor - 3 + c * 3.2,
          length: 1,
          kind: 'coin',
          colorIndex: 0,
          y: 0.95,
        });
      }
      cursor += 24 + rng() * 10;
    } else {
      // Coin sprint line
      const lane = LANES[Math.floor(rng() * 3)];
      for (let c = 0; c < 5; c++) {
        items.push({
          id: id++,
          lane,
          z: cursor + c * 3,
          length: 1,
          kind: 'coin',
          colorIndex: 0,
          y: 0.95,
        });
      }
      cursor += 22 + rng() * 8;
    }
  }

  return items;
}

/**
 * Staggered starting grid across the 3 tracks so player bodies NEVER overlap/merge!
 * Player 1 leads slightly, Player 2 slightly behind, etc., distributed cleanly across lanes -1, 0, +1.
 */
export function createInitialSubwayWorld(
  players: PlayerInfo[],
  seed: number,
  raceDistance = TRACK_FINISH_Z
): SubwayWorldSnapshot {
  const sorted = [...players].sort((a, b) => a.slot - b.slot);
  const laneOrder: TrackLane[] = [0, -1, 1];
  const finishZ = Math.max(400, raceDistance);

  const runners: SubwayRunnerState[] = sorted.map((p, idx) => {
    const lane = laneOrder[idx % 3];
    const startZ = -idx * 2.2;
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color,
      kind: p.kind,
      lane,
      laneX: lane * LANE_SPACING,
      z: startZ,
      y: 0,
      vy: 0,
      speed: 0,
      rollTimer: 0,
      dashTimer: 0,
      stunTimer: 0,
      energy: 45,
      coins: 0,
      finished: false,
      finishTimeMs: null,
      rank: idx + 1,
      avgScore: 0,
      collectedCoins: [],
      hitObstacles: [],
    };
  });

  return {
    phase: 'COUNTDOWN',
    countdownSec: 1.5,
    elapsedMs: 0,
    seed,
    raceDistance: finishZ,
    runners,
  };
}

export function getEffectiveObstacleZ(obs: SubwayObstacle, elapsedSec: number): number {
  if (obs.kind !== 'train_moving') return obs.z;
  // Moving train rolls steadily toward the runners once within range
  const travel = elapsedSec * 12;
  const shifted = obs.z - (travel % 180);
  return shifted;
}

function computeBotAction(
  runner: SubwayRunnerState,
  obstacles: SubwayObstacle[],
  elapsedSec: number
): SubwayInputAction {
  // Find nearest blocking obstacle in current lane
  const danger = obstacles.find((o) => {
    if (o.kind === 'coin' || o.lane !== runner.lane) return false;
    const oz = getEffectiveObstacleZ(o, elapsedSec);
    return oz > runner.z + 2 && oz < runner.z + 20;
  });

  if (danger) {
    if (danger.kind === 'low_barrier' && runner.y <= 0.1) {
      return { jump: true };
    }
    if (danger.kind === 'high_barrier' && runner.rollTimer <= 0) {
      return { roll: true };
    }
    if (danger.kind === 'train_ramp') {
      return {}; // Run straight up the ramp!
    }
    // Dodging a train: pick a clear adjacent track
    const candidates: TrackLane[] =
      runner.lane === 0 ? [-1, 1] : runner.lane === -1 ? [0] : [0];
    for (const targetLane of candidates) {
      const blocked = obstacles.some((o) => {
        if (o.kind === 'coin' || o.lane !== targetLane) return false;
        const oz = getEffectiveObstacleZ(o, elapsedSec);
        return oz + o.length > runner.z - 2 && oz < runner.z + 20;
      });
      if (!blocked) {
        return targetLane < runner.lane ? { left: true } : { right: true };
      }
    }
    return { jump: true };
  }

  // Trigger hoverboard dash when charged
  if (runner.energy >= 80 && runner.dashTimer <= 0 && (runner.slot * 7 + Math.floor(runner.z)) % 23 === 0) {
    return { dash: true };
  }

  return {};
}

export function stepSubwayWorld(
  world: SubwayWorldSnapshot,
  obstacles: SubwayObstacle[],
  pendingInputs: Map<string, SubwayInputAction>,
  dtSec: number
): {
  next: SubwayWorldSnapshot;
  events: Array<{ type: 'countdown' | 'go' | 'coin' | 'hit' | 'finish'; playerId?: string }>;
} {
  const countdownDt = Math.min(0.5, Math.max(0.001, dtSec));
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  const events: Array<{ type: 'countdown' | 'go' | 'coin' | 'hit' | 'finish'; playerId?: string }> = [];

  if (world.phase === 'FINISHED') {
    return { next: world, events };
  }

  if (world.phase === 'COUNTDOWN') {
    const prevInt = Math.ceil(world.countdownSec * 2);
    const nextCd = world.countdownSec - countdownDt;
    const nextInt = Math.ceil(nextCd * 2);
    if (nextInt < prevInt && nextInt >= 1) events.push({ type: 'countdown' });

    // Allow players to switch lanes immediately during countdown so controls feel responsive!
    const updatedCountdownRunners = world.runners.map((orig) => {
      const r = { ...orig };
      const act = pendingInputs.get(r.id);
      if (act?.clientPose && r.kind !== 'host' && r.kind !== 'bot') {
        const cp = act.clientPose;
        const clampedLane = (cp.lane <= -1 ? -1 : cp.lane >= 1 ? 1 : 0) as TrackLane;
        r.lane = clampedLane;
        if (Number.isFinite(cp.laneX)) {
          r.laneX = Math.max(-LANE_SPACING, Math.min(LANE_SPACING, cp.laneX));
        }
      } else {
        if (act?.left && r.lane > -1) r.lane = (r.lane - 1) as TrackLane;
        else if (act?.right && r.lane < 1) r.lane = (r.lane + 1) as TrackLane;
        r.laneX += (r.lane * LANE_SPACING - r.laneX) * Math.min(1, dt * 16);
      }
      return r;
    });

    if (nextCd <= 0) {
      events.push({ type: 'go' });
      return {
        next: { ...world, phase: 'RACING', countdownSec: 0, runners: updatedCountdownRunners },
        events,
      };
    }
    return {
      next: { ...world, countdownSec: nextCd, runners: updatedCountdownRunners },
      events,
    };
  }

  const nextElapsedMs = world.elapsedMs + dt * 1000;
  const elapsedSec = nextElapsedMs / 1000;
  const baseSpeed = 30; // m/s (~48s sprint to 1450m)
  const gravity = -34;
  const jumpVel = 14.5;

  const nextRunners = world.runners.map((orig) => {
    if (orig.finished) return orig;

    const r: SubwayRunnerState = {
      ...orig,
      collectedCoins: orig.collectedCoins.slice(-24),
      hitObstacles: orig.hitObstacles.slice(-10),
    };

    const action: SubwayInputAction =
      r.kind === 'bot' ? computeBotAction(r, obstacles, elapsedSec) : pendingInputs.get(r.id) || {};

    // Timers
    r.rollTimer = Math.max(0, r.rollTimer - dt);
    r.dashTimer = Math.max(0, r.dashTimer - dt);
    r.stunTimer = Math.max(0, r.stunTimer - dt);
    r.energy = Math.min(100, r.energy + dt * 6);

    const cp = r.kind !== 'host' && r.kind !== 'bot' ? action.clientPose : undefined;
    const useClientPose =
      Boolean(cp) &&
      r.stunTimer <= 0 &&
      Number.isFinite(cp!.laneX) &&
      Number.isFinite(cp!.y) &&
      Number.isFinite(cp!.vy);

    if (useClientPose && cp) {
      // Adopt Guest's exact lane/jump/roll so obstacle dodging is 0ms responsive on WiFi
      const clampedLane = (cp.lane <= -1 ? -1 : cp.lane >= 1 ? 1 : 0) as TrackLane;
      r.lane = clampedLane;
      r.laneX = Math.max(-LANE_SPACING, Math.min(LANE_SPACING, cp.laneX));
      r.y = Math.max(0, Math.min(10, cp.y));
      r.vy = Math.max(-45, Math.min(24, cp.vy));
      if (Number.isFinite(cp.rollTimer)) {
        r.rollTimer = Math.max(0, Math.min(0.7, cp.rollTimer));
      }
      if (action.dash && r.energy >= 45 && r.dashTimer <= 0) {
        r.energy -= 45;
        r.dashTimer = 2.0;
        r.stunTimer = 0;
      }
    } else {
      // Track lane switching (3 tracks: -1, 0, +1)
      if (action.left && r.lane > -1) {
        r.lane = (r.lane - 1) as TrackLane;
      } else if (action.right && r.lane < 1) {
        r.lane = (r.lane + 1) as TrackLane;
      }

      // Smooth X lateral glide
      const targetX = r.lane * LANE_SPACING;
      r.laneX += (targetX - r.laneX) * Math.min(1, dt * 16);

      // Jump & Roll controls (allow jumping from ground or train roof/ramp cleanly)
      const isNearSurface = r.y <= 0.2 || Math.abs(r.y - TRAIN_ROOF_Y) <= 0.35 || Math.abs(r.vy) < 0.25;
      if (action.jump && isNearSurface) {
        r.vy = jumpVel;
        r.rollTimer = 0;
      }
      if (action.roll) {
        if (r.y > 0.25) {
          r.vy = Math.min(r.vy, -26);
        }
        r.rollTimer = 0.62;
      }
      if (action.dash && r.energy >= 45 && r.dashTimer <= 0) {
        r.energy -= 45;
        r.dashTimer = 2.0;
        r.stunTimer = 0;
      }
    }

    // Forward speed (Host authoritative so race timing & finish ranks stay 100% fair)
    let targetSpeed = baseSpeed;
    if (r.stunTimer > 0) targetSpeed = baseSpeed * 0.44;
    else if (r.dashTimer > 0) targetSpeed = baseSpeed * 1.48;
    else if (r.y >= TRAIN_ROOF_Y - 0.1) targetSpeed = baseSpeed * 1.08; // Slight rooftop speed bonus

    r.speed += (targetSpeed - r.speed) * Math.min(1, dt * 8);
    r.z += r.speed * dt;

    // Determine support floor height (ground = 0, or train roof / ramp surface)
    let supportY = 0;
    for (const obs of obstacles) {
      if (obs.lane !== r.lane) continue;
      if (obs.kind === 'coin') {
        if (r.collectedCoins.includes(obs.id)) continue;
        const dz = Math.abs(obs.z - r.z);
        const dy = Math.abs((obs.y ?? 1) - (r.y + 0.9));
        if (dz < 1.6 && dy < 1.5) {
          r.collectedCoins.push(obs.id);
          r.coins++;
          r.energy = Math.min(100, r.energy + 8);
          events.push({ type: 'coin', playerId: r.id });
        }
        continue;
      }

      const oz = getEffectiveObstacleZ(obs, elapsedSec);

      if (obs.kind === 'train_ramp') {
        const rampStart = oz - 7;
        if (r.z >= rampStart && r.z <= oz) {
          const t = (r.z - rampStart) / 7;
          supportY = Math.max(supportY, t * TRAIN_ROOF_Y);
        } else if (r.z > oz && r.z <= oz + obs.length) {
          if (r.y >= TRAIN_ROOF_Y - 0.85) {
            supportY = Math.max(supportY, TRAIN_ROOF_Y);
          } else if (!r.hitObstacles.includes(obs.id) && r.dashTimer <= 0) {
            r.hitObstacles.push(obs.id);
            r.stunTimer = 0.65;
            r.speed = baseSpeed * 0.35;
            events.push({ type: 'hit', playerId: r.id });
          }
        }
      } else if (obs.kind === 'train_static' || obs.kind === 'train_moving') {
        if (r.z >= oz - 0.8 && r.z <= oz + obs.length) {
          if (r.y >= TRAIN_ROOF_Y - 0.75) {
            supportY = Math.max(supportY, TRAIN_ROOF_Y);
          } else if (!r.hitObstacles.includes(obs.id) && r.dashTimer <= 0) {
            r.hitObstacles.push(obs.id);
            r.stunTimer = 0.7;
            r.speed = baseSpeed * 0.32;
            events.push({ type: 'hit', playerId: r.id });
          }
        }
      } else if (obs.kind === 'low_barrier') {
        if (Math.abs(r.z - oz) < 1.15 && r.y < 1.35 && r.dashTimer <= 0 && !r.hitObstacles.includes(obs.id)) {
          r.hitObstacles.push(obs.id);
          r.stunTimer = 0.55;
          r.speed = baseSpeed * 0.4;
          events.push({ type: 'hit', playerId: r.id });
        }
      } else if (obs.kind === 'high_barrier') {
        if (Math.abs(r.z - oz) < 1.15 && r.rollTimer <= 0 && r.y < 2.3 && r.dashTimer <= 0 && !r.hitObstacles.includes(obs.id)) {
          r.hitObstacles.push(obs.id);
          r.stunTimer = 0.55;
          r.speed = baseSpeed * 0.4;
          events.push({ type: 'hit', playerId: r.id });
        }
      }
    }

    // Vertical physics with landing on ground or train roof
    if (!useClientPose) {
      r.y += r.vy * dt;
      r.vy += gravity * dt;
    }
    if (r.y <= supportY) {
      r.y = supportY;
      r.vy = 0;
    }

    const finishZ = Math.max(400, world.raceDistance || TRACK_FINISH_Z);
    if (r.z >= finishZ) {
      r.z = finishZ;
      r.finished = true;
      r.finishTimeMs = Math.round(nextElapsedMs);
      events.push({ type: 'finish', playerId: r.id });
    }

    return r;
  });

  // Anti-overlap body separation: if two active runners on the same track get within 1.5m Z,
  // gently push the trailing runner slightly back so 3D bodies never merge/mesh together!
  const activeSorted = nextRunners
    .filter((r) => !r.finished)
    .sort((a, b) => b.z - a.z);
  for (let i = 0; i < activeSorted.length; i++) {
    for (let j = i + 1; j < activeSorted.length; j++) {
      const lead = activeSorted[i];
      const trail = activeSorted[j];
      if (Math.abs(lead.laneX - trail.laneX) < 1.1 && Math.abs(lead.y - trail.y) < 1.5) {
        const gap = lead.z - trail.z;
        if (gap < 1.55) {
          trail.z = lead.z - 1.55;
        }
      }
    }
  }

  const finishedCount = nextRunners.filter((r) => r.finished).length;
  const firstFinish = nextRunners.reduce(
    (min, r) => (r.finishTimeMs !== null && r.finishTimeMs < min ? r.finishTimeMs : min),
    Infinity
  );
  const mercyEnd = finishedCount > 0 && nextElapsedMs - firstFinish > 10000;

  let phase: SubwayPhase = world.phase;
  if (finishedCount === nextRunners.length || mercyEnd) {
    phase = 'FINISHED';
    for (const r of nextRunners) {
      if (!r.finished) {
        r.finished = true;
        r.finishTimeMs = Math.round(nextElapsedMs);
      }
    }
  }

  // Compute Average Score (speed/finish score + collected coins score averaged) for 1st, 2nd, 3rd ranking
  const finishZ = Math.max(400, world.raceDistance || TRACK_FINISH_Z);
  const maxCoins = Math.max(1, ...nextRunners.map((r) => r.coins));
  const fastestMs = Math.max(
    1,
    nextRunners.reduce(
      (min, r) => (r.finishTimeMs !== null && r.finishTimeMs < min ? r.finishTimeMs : min),
      Infinity
    )
  );
  for (const r of nextRunners) {
    const progressPct = Math.min(1, Math.max(0, r.z / finishZ));
    const speedScore =
      r.finishTimeMs !== null && Number.isFinite(fastestMs)
        ? Math.min(100, (fastestMs / Math.max(1, r.finishTimeMs)) * 100)
        : progressPct * 100;
    const coinScore = (r.coins / maxCoins) * 100;
    r.avgScore = Math.round(((speedScore + coinScore) / 2) * 10) / 10;
  }

  const ranking = [...nextRunners].sort((a, b) => {
    if (phase === 'FINISHED') {
      return (b.avgScore ?? 0) - (a.avgScore ?? 0);
    }
    if (a.finished && b.finished) return (b.avgScore ?? 0) - (a.avgScore ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.z - a.z;
  });
  ranking.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  return {
    next: {
      ...world,
      phase,
      elapsedMs: nextElapsedMs,
      runners: nextRunners,
    },
    events,
  };
}

/**
 * 60fps Local Guest runner physics so Guests switch lanes, jump, roll, and surf train roofs
 * with 0ms lag on their own screen without waiting for a WiFi round-trip from Host.
 */
export function stepLocalSubwayRunner(
  runner: SubwayRunnerState,
  phase: SubwayPhase,
  elapsedSec: number,
  obstacles: SubwayObstacle[],
  action: SubwayInputAction,
  dtSec: number,
  raceDistance = TRACK_FINISH_Z
): SubwayRunnerState {
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  if (runner.finished || phase === 'FINISHED') return runner;

  const r: SubwayRunnerState = { ...runner };

  if (action.left && r.lane > -1) {
    r.lane = (r.lane - 1) as TrackLane;
  } else if (action.right && r.lane < 1) {
    r.lane = (r.lane + 1) as TrackLane;
  }

  const targetX = r.lane * LANE_SPACING;
  r.laneX += (targetX - r.laneX) * Math.min(1, dt * 16);

  if (phase === 'COUNTDOWN') {
    return r;
  }

  const baseSpeed = 30;
  const gravity = -34;
  const jumpVel = 14.5;

  r.rollTimer = Math.max(0, r.rollTimer - dt);
  r.dashTimer = Math.max(0, r.dashTimer - dt);
  r.stunTimer = Math.max(0, r.stunTimer - dt);
  r.energy = Math.min(100, r.energy + dt * 6);

  const isNearSurface = r.y <= 0.2 || Math.abs(r.y - TRAIN_ROOF_Y) <= 0.35 || Math.abs(r.vy) < 0.25;
  if (action.jump && isNearSurface) {
    r.vy = jumpVel;
    r.rollTimer = 0;
  }
  if (action.roll) {
    if (r.y > 0.25) {
      r.vy = Math.min(r.vy, -26);
    }
    r.rollTimer = 0.62;
  }
  if (action.dash && r.energy >= 45 && r.dashTimer <= 0) {
    r.energy -= 45;
    r.dashTimer = 2.0;
    r.stunTimer = 0;
  }

  let targetSpeed = baseSpeed;
  if (r.stunTimer > 0) targetSpeed = baseSpeed * 0.44;
  else if (r.dashTimer > 0) targetSpeed = baseSpeed * 1.48;
  else if (r.y >= TRAIN_ROOF_Y - 0.1) targetSpeed = baseSpeed * 1.08;

  r.speed += (targetSpeed - r.speed) * Math.min(1, dt * 8);
  const finishZ = Math.max(400, raceDistance);
  r.z = Math.min(finishZ, r.z + r.speed * dt);

  let supportY = 0;
  for (const obs of obstacles) {
    if (obs.lane !== r.lane || obs.kind === 'coin') continue;
    const oz = getEffectiveObstacleZ(obs, elapsedSec);
    if (obs.kind === 'train_ramp') {
      const rampStart = oz - 7;
      if (r.z >= rampStart && r.z <= oz) {
        const t = (r.z - rampStart) / 7;
        supportY = Math.max(supportY, t * TRAIN_ROOF_Y);
      } else if (r.z > oz && r.z <= oz + obs.length && r.y >= TRAIN_ROOF_Y - 0.85) {
        supportY = Math.max(supportY, TRAIN_ROOF_Y);
      }
    } else if (obs.kind === 'train_static' || obs.kind === 'train_moving') {
      if (r.z >= oz - 0.8 && r.z <= oz + obs.length && r.y >= TRAIN_ROOF_Y - 0.75) {
        supportY = Math.max(supportY, TRAIN_ROOF_Y);
      }
    }
  }

  r.y += r.vy * dt;
  r.vy += gravity * dt;
  if (r.y <= supportY) {
    r.y = supportY;
    r.vy = 0;
  }

  return r;
}
