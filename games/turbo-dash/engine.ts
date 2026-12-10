import { PlayerInfo } from '@/lib/p2p/types';
import {
  DashInputAction,
  DashPhase,
  DashWorldSnapshot,
  ObstacleKind,
  RacerState,
  TRACK_LENGTH_M,
  TrackObstacle,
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

export function generateTrackObstacles(seed: number): TrackObstacle[] {
  const rng = mulberry32(seed);
  const items: TrackObstacle[] = [];
  let cursor = 180;
  let id = 1;

  while (cursor < TRACK_LENGTH_M - 130) {
    const roll = rng();
    let kind: ObstacleKind = 'hurdle';
    if (roll < 0.36) kind = 'hurdle';
    else if (roll < 0.64) kind = 'overhead';
    else if (roll < 0.84) kind = 'orb';
    else kind = 'boost_pad';

    items.push({
      id: id++,
      x: Math.round(cursor),
      kind,
      width: kind === 'boost_pad' ? 28 : kind === 'overhead' ? 26 : 18,
    });

    // Gradually tighten spacing slightly toward the final sprint
    const progress = cursor / TRACK_LENGTH_M;
    const minGap = 95 - progress * 22;
    const maxGap = 155 - progress * 30;
    cursor += minGap + rng() * (maxGap - minGap);
  }

  return items;
}

export function createInitialDashWorld(players: PlayerInfo[], seed: number): DashWorldSnapshot {
  const sorted = [...players].sort((a, b) => a.slot - b.slot);
  const racers: RacerState[] = sorted.map((p, index) => ({
    id: p.id,
    slot: p.slot,
    name: p.name,
    color: p.color,
    kind: p.kind,
    x: 0,
    vx: 0,
    y: 0,
    vy: 0,
    slidingTimer: 0,
    dashTimer: 0,
    stunTimer: 0,
    energy: 50,
    finished: false,
    finishTimeMs: null,
    rank: index + 1,
    hitObstacleIds: [],
  }));

  return {
    phase: 'COUNTDOWN',
    countdownSec: 3.0,
    elapsedMs: 0,
    seed,
    racers,
  };
}

function computeBotInput(racer: RacerState, obstacles: TrackObstacle[]): DashInputAction {
  const lookAhead = racer.x + 62;
  const upcoming = obstacles.find((o) => o.x > racer.x + 8 && o.x <= lookAhead);

  // Subtle deterministic variation per slot so bots don't move identically
  if (upcoming) {
    if (upcoming.kind === 'hurdle' && racer.y === 0 && racer.dashTimer <= 0) {
      return { jump: true };
    }
    if (upcoming.kind === 'overhead' && racer.slidingTimer <= 0 && racer.y < 10) {
      return { slide: true };
    }
  }

  // Trigger dash on straightaways when charged
  if (racer.energy >= 65 && racer.dashTimer <= 0 && racer.stunTimer <= 0 && (racer.slot * 17 + Math.floor(racer.x)) % 13 === 0) {
    return { dash: true };
  }

  return {};
}

export function stepDashWorld(
  world: DashWorldSnapshot,
  obstacles: TrackObstacle[],
  pendingInputs: Map<string, DashInputAction>,
  dtSec: number
): { next: DashWorldSnapshot; events: Array<{ type: 'countdown' | 'go' | 'finish'; slot?: number }> } {
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
  const events: Array<{ type: 'countdown' | 'go' | 'finish'; slot?: number }> = [];

  if (world.phase === 'FINISHED') {
    return { next: world, events };
  }

  if (world.phase === 'COUNTDOWN') {
    const prevInt = Math.ceil(world.countdownSec);
    const nextCountdown = world.countdownSec - clampedDt;
    const nextInt = Math.ceil(nextCountdown);
    if (nextInt < prevInt && nextInt >= 1) {
      events.push({ type: 'countdown' });
    }
    if (nextCountdown <= 0) {
      events.push({ type: 'go' });
      return {
        next: {
          ...world,
          phase: 'RACING',
          countdownSec: 0,
        },
        events,
      };
    }
    return {
      next: {
        ...world,
        countdownSec: nextCountdown,
      },
      events,
    };
  }

  const nextElapsed = world.elapsedMs + clampedDt * 1000;
  const baseCruiseSpeed = 68; // m/s (~41s for 2800m)
  const gravity = -920;
  const jumpVelocity = 345;

  const updatedRacers = world.racers.map((r) => {
    if (r.finished) return r;

    const racer: RacerState = {
      ...r,
      hitObstacleIds: r.hitObstacleIds.slice(-12),
    };

    const action: DashInputAction =
      racer.kind === 'bot' ? computeBotInput(racer, obstacles) : pendingInputs.get(racer.id) || {};

    // Timers
    racer.slidingTimer = Math.max(0, racer.slidingTimer - clampedDt);
    racer.dashTimer = Math.max(0, racer.dashTimer - clampedDt);
    racer.stunTimer = Math.max(0, racer.stunTimer - clampedDt);
    racer.energy = Math.min(100, racer.energy + clampedDt * 9);

    // Process controls
    if (action.jump && racer.y <= 1) {
      racer.vy = jumpVelocity;
      racer.slidingTimer = 0;
    }
    if (action.slide && racer.y <= 4) {
      racer.slidingTimer = 0.55;
    } else if (action.slide && racer.y > 4) {
      // Fast drop in midair
      racer.vy = Math.min(racer.vy, -360);
      racer.slidingTimer = 0.4;
    }
    if (action.dash && racer.energy >= 40 && racer.dashTimer <= 0) {
      racer.energy -= 40;
      racer.dashTimer = 1.1;
      racer.stunTimer = 0;
    }

    // Vertical physics
    if (racer.y > 0 || racer.vy !== 0) {
      racer.y += racer.vy * clampedDt;
      racer.vy += gravity * clampedDt;
      if (racer.y <= 0) {
        racer.y = 0;
        racer.vy = 0;
      }
    }

    // Target horizontal speed
    let targetSpeed = baseCruiseSpeed;
    if (racer.stunTimer > 0) {
      targetSpeed = baseCruiseSpeed * 0.42;
    } else if (racer.dashTimer > 0) {
      targetSpeed = baseCruiseSpeed * 1.65;
    } else if (racer.slidingTimer > 0) {
      targetSpeed = baseCruiseSpeed * 1.06;
    }

    // Smooth acceleration
    const accel = racer.dashTimer > 0 ? 12 : 7;
    racer.vx += (targetSpeed - racer.vx) * Math.min(1, accel * clampedDt);
    racer.x += racer.vx * clampedDt;

    // Obstacle checks around racer.x
    for (const obs of obstacles) {
      if (obs.x + obs.width < racer.x - 10) continue;
      if (obs.x > racer.x + 12) break;
      if (racer.hitObstacleIds.includes(obs.id)) continue;

      if (obs.kind === 'hurdle') {
        if (racer.y < 38 && racer.dashTimer <= 0) {
          racer.hitObstacleIds.push(obs.id);
          racer.stunTimer = 0.52;
          racer.vx = baseCruiseSpeed * 0.35;
        }
      } else if (obs.kind === 'overhead') {
        if (racer.slidingTimer <= 0 && racer.dashTimer <= 0) {
          racer.hitObstacleIds.push(obs.id);
          racer.stunTimer = 0.52;
          racer.vx = baseCruiseSpeed * 0.35;
        }
      } else if (obs.kind === 'boost_pad') {
        racer.hitObstacleIds.push(obs.id);
        racer.dashTimer = Math.max(racer.dashTimer, 0.85);
        racer.energy = Math.min(100, racer.energy + 18);
      } else if (obs.kind === 'orb') {
        racer.hitObstacleIds.push(obs.id);
        racer.energy = Math.min(100, racer.energy + 30);
      }
    }

    if (racer.x >= TRACK_LENGTH_M) {
      racer.x = TRACK_LENGTH_M;
      racer.finished = true;
      racer.finishTimeMs = Math.round(nextElapsed);
      events.push({ type: 'finish', slot: racer.slot });
    }

    return racer;
  });

  // Sort ranks: finished racers ordered by finishTimeMs, active racers by distance x
  const ranking = [...updatedRacers].sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
    }
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.x - a.x;
  });

  ranking.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  const finishedRacers = updatedRacers.filter((r) => r.finished);
  const allFinished = finishedRacers.length === updatedRacers.length;
  const firstFinishTime = finishedRacers.reduce(
    (min, r) => (r.finishTimeMs !== null && r.finishTimeMs < min ? r.finishTimeMs : min),
    Infinity
  );
  const mercyTimeout = finishedRacers.length > 0 && nextElapsed - firstFinishTime > 12000;

  let phase: DashPhase = world.phase;
  if (allFinished || mercyTimeout) {
    phase = 'FINISHED';
    for (const r of updatedRacers) {
      if (!r.finished) {
        r.finished = true;
        r.finishTimeMs = Math.round(nextElapsed);
      }
    }
  }

  return {
    next: {
      ...world,
      phase,
      elapsedMs: nextElapsed,
      racers: updatedRacers,
    },
    events,
  };
}
