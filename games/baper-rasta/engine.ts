import { DEFAULT_CHARACTER_PROFILE } from '@/lib/character/characterProfile';
import { pushFeed, stepStreetEventsForPlayer } from './engineEvents';
import {
  BAPER_LOOP_LEN,
  buildBaperFastDelta,
  createInitialBaperWorld,
  getDhakaZoneForZ,
  isDividerBreak,
  mergeBaperFastDelta,
  toLegacyWeatherMode,
  wrapZ,
  wrappedDeltaZ,
} from './engineInit';
import {
  computeBotInput,
  integratePlayerMotion,
  stepLocalBaperPlayer,
  stepPlayerCollisions,
} from './enginePhysics';
import {
  BAPER_VEHICLES,
  BAPER_VEHICLE_ORDER,
  BaperInput,
  BaperPlayer,
  BaperSnapshot,
  ChaosFeedItem,
  SHOWCASE_CHALLENGES,
  SOUND_BOMB_LINES,
} from './types';

export interface BaperSeqTracker {
  bribeNowSeq: Map<string, number>;
  hornSeq: Map<string, number>;
  soundBombSeq: Map<string, number>;
  switchVehicleSeq: Map<string, number>;
  weatherSeq: Map<string, number>;
  haggleSeq: Map<string, number>;
  bribeSeq: Map<string, number>;
  startModeSeq: Map<string, number>;
}

export function createBaperSeqTracker(): BaperSeqTracker {
  return {
    bribeNowSeq: new Map(),
    hornSeq: new Map(),
    soundBombSeq: new Map(),
    switchVehicleSeq: new Map(),
    weatherSeq: new Map(),
    haggleSeq: new Map(),
    bribeSeq: new Map(),
    startModeSeq: new Map(),
  };
}

export function stepBaperWorld(
  prev: BaperSnapshot,
  inputs: Map<string, BaperInput>,
  dt: number,
  tracker: BaperSeqTracker
): { next: BaperSnapshot; events: Array<{ type: string; playerId: string; text?: string }> } {
  const events: Array<{ type: string; playerId: string; text?: string }> = [];
  if (prev.phase === 'FINISHED') {
    for (const [pid, inp] of inputs.entries()) {
      if (inp.startMode && inp.startMode.seq > (tracker.startModeSeq.get(pid) || 0)) {
        tracker.startModeSeq.set(pid, inp.startMode.seq);
        const infoList = prev.players.map((pl, idx) => ({
          id: pl.id, slot: pl.slot, name: pl.name, color: pl.color, kind: pl.kind, ready: true, connected: true, pingMs: 0,
          avatar: idx >= 0 ? { ...DEFAULT_CHARACTER_PROFILE, skinTone: '#F1C27D', shirtColor: pl.color, accessory: 'none' as const } : undefined,
        }));
        return {
          next: createInitialBaperWorld(infoList, Math.floor(Date.now() % 99999), {
            mode: inp.startMode.mode,
            startZone: inp.startMode.zone,
            timeOfDay: prev.timeOfDay,
            weatherKind: prev.weatherKind,
          }),
          events,
        };
      }
    }
    return { next: prev, events };
  }

  // Handle mid-run mode/zone restart requests
  for (const [pid, inp] of inputs.entries()) {
    if (inp.startMode && inp.startMode.seq > (tracker.startModeSeq.get(pid) || 0)) {
      tracker.startModeSeq.set(pid, inp.startMode.seq);
      const infoList = prev.players.map((pl) => ({
        id: pl.id, slot: pl.slot, name: pl.name, color: pl.color, kind: pl.kind, ready: true, connected: true, pingMs: 0,
      }));
      return {
        next: createInitialBaperWorld(infoList, Math.floor(Date.now() % 99999), {
          mode: inp.startMode.mode,
          startZone: inp.startMode.zone,
          timeOfDay: inp.setTimeOfDay || prev.timeOfDay,
          weatherKind: inp.setWeatherKind || prev.weatherKind,
        }),
        events,
      };
    }
  }

  let feed = prev.feed;
  const addFeed = (text: string, tone: ChaosFeedItem['tone']) => {
    feed = pushFeed(feed, text, tone);
  };

  let timeOfDay = prev.timeOfDay;
  let weatherKind = prev.weatherKind;
  let elapsed = prev.elapsed + dt;
  const timeLeft = Math.max(0, prev.timeLeft - dt);
  const signalRed = Math.floor(elapsed / 12) % 2 === 1;
  const metroTrainZ = wrapZ(prev.metroTrainZ - 26 * dt);
  const planeZ = wrapZ(prev.planeZ - 64 * dt);
  const showcasePlaneZ = prev.mode === 'tesla_vs_plane' ? wrapZ(prev.showcasePlaneZ - 37.5 * dt) : prev.showcasePlaneZ;
  let thiefClockSec = prev.thiefActive ? Math.max(0, prev.thiefClockSec - dt) : 0;
  let thiefActive = prev.thiefActive && thiefClockSec > 0;

  const traffic = prev.traffic.map((tf) => {
    if (tf.smashedTimer > 0) return { ...tf, smashedTimer: Math.max(0, tf.smashedTimer - dt) };
    return { ...tf, z: wrapZ(tf.z + tf.dir * tf.speed * dt) };
  });

  const props = prev.props.map((pr) => {
    if (pr.smashed) {
      const nr = Math.max(0, pr.respawnTimer - dt);
      return nr === 0 && pr.kind !== 'thief' ? { ...pr, smashed: false, respawnTimer: 0 } : { ...pr, respawnTimer: nr };
    }
    if (pr.kind === 'thief' && thiefActive) {
      return { ...pr, z: wrapZ(pr.z - (pr.speed ?? 15) * dt) };
    }
    if (pr.kind === 'pedestrian') {
      const spd = pr.speed ?? 1.6;
      if (pr.id.startsWith('ped_jay_')) {
        let nx = pr.x + spd * dt;
        let nspd = spd;
        if (nx > 15.2) { nx = 15.2; nspd = -Math.abs(spd); }
        else if (nx < -15.2) { nx = -15.2; nspd = Math.abs(spd); }
        return { ...pr, x: nx, speed: nspd };
      }
      return { ...pr, z: wrapZ(pr.z + spd * dt) };
    }
    return pr;
  });

  const players: BaperPlayer[] = prev.players.map((orig) => {
    const p: BaperPlayer = { ...orig };
    const inp: BaperInput =
      p.kind === 'bot' ? computeBotInput(p, { ...prev, elapsed, signalRed, traffic }) : inputs.get(p.id) || { forward: 0, turn: 0 };

    if (p.kind !== 'bot' && inp.setTimeOfDay) timeOfDay = inp.setTimeOfDay;
    if (p.kind !== 'bot' && inp.setWeatherKind) weatherKind = inp.setWeatherKind;
    if (p.kind !== 'bot' && inp.weatherSeq && inp.weatherSeq > (tracker.weatherSeq.get(p.id) || 0)) {
      tracker.weatherSeq.set(p.id, inp.weatherSeq);
      const order: Array<typeof timeOfDay> = ['morning', 'noon', 'evening', 'night'];
      timeOfDay = order[(order.indexOf(timeOfDay) + 1) % order.length];
    }

    if (inp.selectVehicle && BAPER_VEHICLES[inp.selectVehicle]) {
      p.vehicleType = inp.selectVehicle;
    }
    if (inp.switchVehicleSeq && inp.switchVehicleSeq > (tracker.switchVehicleSeq.get(p.id) || 0)) {
      tracker.switchVehicleSeq.set(p.id, inp.switchVehicleSeq);
      const idx = BAPER_VEHICLE_ORDER.indexOf(p.vehicleType);
      p.vehicleType = BAPER_VEHICLE_ORDER[(idx + 1) % BAPER_VEHICLE_ORDER.length];
      p.speechText = `${BAPER_VEHICLES[p.vehicleType].bnName} রেডি!`;
      p.speechTimer = 1.8;
    }

    if (inp.boardText) p.boardText = inp.boardText;
    if (inp.hoodArt) p.hoodArt = inp.hoodArt;
    if (inp.ledStyle) p.ledStyle = inp.ledStyle;
    if (inp.stickerStyle) p.stickerStyle = inp.stickerStyle;

    if (inp.hornSeq && inp.hornSeq > (tracker.hornSeq.get(p.id) || 0)) {
      tracker.hornSeq.set(p.id, inp.hornSeq);
      p.hornPulse = 0.55;
      p.nationalLoss += 500;
      events.push({ type: 'horn', playerId: p.id });
    }

    if (inp.soundBombSeq && inp.soundBombSeq > (tracker.soundBombSeq.get(p.id) || 0)) {
      tracker.soundBombSeq.set(p.id, inp.soundBombSeq);
      const line = SOUND_BOMB_LINES[Math.floor((elapsed * 7 + p.slot) % SOUND_BOMB_LINES.length)];
      p.speechText = line;
      p.speechTimer = 2.6;
      const nearTraffic = traffic.some((tf) => tf.smashedTimer <= 0 && Math.abs(wrappedDeltaZ(tf.z, p.z)) < 18);
      if (nearTraffic) {
        p.soundBombsNearTraffic += 1;
        p.nationalLoss += Math.round(3500 * p.comboMult);
      }
      addFeed(`${p.name}: "${line}"`, 'chaos');
      events.push({ type: 'soundbomb', playerId: p.id, text: line });
    }

    if (inp.bribeNowSeq && inp.bribeNowSeq > (tracker.bribeNowSeq.get(p.id) || 0)) {
      tracker.bribeNowSeq.set(p.id, inp.bribeNowSeq);
      if (p.pocketCash >= p.bribeCost) {
        p.pocketCash -= p.bribeCost;
        p.bribesPaid += 1;
        p.sergeantStop = false;
        p.sergeantCooldown = 9;
        p.speechText = p.bribesPaid > 1 ? 'চায়ে চিনি একটু কম ছিল মামা!' : `৳${p.bribeCost} চা-পানি দিয়েছি মামা!`;
        p.speechTimer = 2.4;
        p.bribeCost = Math.round(p.bribeCost * 1.1);
        addFeed(`${p.name}: মামাকে চা-পানি দিল (পরবর্তী রেট ৳${p.bribeCost})`, 'sergeant');
        events.push({ type: 'sergeant', playerId: p.id, text: p.speechText });
      }
    }

    if (inp.bribeChoice && inp.bribeChoice.seq > (tracker.bribeSeq.get(p.id) || 0)) {
      tracker.bribeSeq.set(p.id, inp.bribeChoice.seq);
      if (p.sergeantStop) {
        if (inp.bribeChoice.choice === 'pay' && p.pocketCash >= p.bribeCost) {
          p.pocketCash -= p.bribeCost;
          p.bribesPaid += 1;
          p.sergeantStop = false;
          p.sergeantCooldown = 10;
          p.speechText = p.bribesPaid > 1 ? 'চায়ে চিনি একটু কম ছিল!' : 'সান্ডে মানডে ক্লোজ! যান!';
          p.speechTimer = 2.4;
          p.bribeCost = Math.round(p.bribeCost * 1.1);
          addFeed(`${p.name}: মামাকে চা-পানি দিয়ে ছাড় পেল! (পরের বার ৳${p.bribeCost})`, 'sergeant');
        } else {
          p.sergeantStop = false;
          p.sergeantCooldown = 6;
          p.mobAnger = Math.min(100, p.mobAnger + 24);
          p.speed = 24;
          p.speechText = 'মামার হাত থেকে পালালাম!';
          p.speechTimer = 2.2;
          addFeed(`${p.name}: চা-পানি না দিয়ে পালালো!`, 'mob');
        }
      }
    }

    if (inp.haggleChoice && inp.haggleChoice.seq > (tracker.haggleSeq.get(p.id) || 0)) {
      tracker.haggleSeq.set(p.id, inp.haggleChoice.seq);
      if (p.activeOffer) {
        if (inp.haggleChoice.action === 'accept') {
          p.carryingPassenger = p.activeOffer;
          p.activeOffer = null;
          p.speechText = 'চলেন মামা, উঠে বসেন!';
          p.speechTimer = 1.8;
          events.push({ type: 'fare', playerId: p.id });
        } else if (inp.haggleChoice.action === 'haggle' && !p.activeOffer.haggled) {
          p.activeOffer = { ...p.activeOffer, baseFare: Math.round(p.activeOffer.baseFare * 1.25), haggled: true };
          p.carryingPassenger = p.activeOffer;
          p.activeOffer = null;
          p.speechText = `৳${p.carryingPassenger.baseFare} ফাইনাল! চলেন!`;
          p.speechTimer = 1.8;
          events.push({ type: 'fare', playerId: p.id });
        } else {
          p.activeOffer = null;
        }
      }
    }

    if (p.kind !== 'bot' && inp.clientPose && !p.wrecked && !p.sergeantStop && p.fotaStoppedTimer <= 0) {
      p.x = Math.max(-14.8, Math.min(14.8, inp.clientPose.x));
      p.z = wrapZ(inp.clientPose.z);
      p.rotY = inp.clientPose.rotY;
      p.speed = inp.clientPose.speed;
      const moved = Math.abs(p.speed) * dt;
      p.distanceDriven += moved;
      p.wrongSideActive = p.x < -1.05;
      if (moved > 0.05) {
        const mult = (p.wrongSideActive ? 2.0 : 1.0) * p.comboMult;
        p.nationalLoss += Math.round(moved * 42 * mult);
        if (p.wrongSideActive) {
          p.wrongSideSec += dt;
          p.wrongSideMeters += moved;
        }
        p.battery = Math.max(0, p.battery - BAPER_VEHICLES[p.vehicleType].drainRate * (inp.drainMul ?? 1) * dt);
      }
    } else {
      integratePlayerMotion(p, inp, dt, signalRed);
    }

    const evtRes = stepStreetEventsForPlayer(
      p,
      inp,
      { ...prev, elapsed, signalRed, thiefActive },
      props,
      dt,
      addFeed,
      (type, text) => events.push({ type, playerId: p.id, text })
    );
    if (evtRes.thiefCaught) {
      thiefActive = false;
      thiefClockSec = 0;
    }
    stepPlayerCollisions(p, traffic, addFeed, (type, text) => events.push({ type, playerId: p.id, text }));
    return p;
  });

  // Check end conditions (time up, all wrecked, or showcase completion)
  let phase: BaperSnapshot['phase'] = prev.phase;
  const challenge = SHOWCASE_CHALLENGES.find((c) => c.id === prev.mode);
  if (challenge) {
    for (const pl of players) {
      if (pl.kind === 'bot') continue;
      if (pl.distanceDriven >= challenge.targetDistM) {
        if (prev.mode === 'future_park' && pl.nationalLoss < 150000) continue;
        pl.pocketCash += challenge.rewardPocket;
        pl.wreckReason = 'showcase_win';
        phase = 'FINISHED';
        addFeed(`${pl.name}: ${challenge.titleBn} জিতে +৳${challenge.rewardPocket} পেল!`, 'fare');
      } else if (prev.mode === 'don_vs_mama' && pl.bribesPaid > 0 && pl.sergeantStop) {
        pl.wreckReason = 'showcase_fail';
      }
    }
  }
  const anyAliveHuman = players.some((pl) => pl.kind !== 'bot' && !pl.wrecked);
  if (timeLeft <= 0 || !anyAliveHuman) {
    phase = 'FINISHED';
    players.forEach((pl) => {
      if (!pl.wreckReason) pl.wreckReason = timeLeft <= 0 ? 'time_up' : 'bus_truck';
    });
  }

  return {
    next: {
      __full: true,
      phase,
      mode: prev.mode,
      startZone: prev.startZone,
      timeLeft,
      elapsed,
      timeOfDay,
      weatherKind,
      weather: toLegacyWeatherMode(timeOfDay, weatherKind),
      signalRed,
      metroTrainZ,
      planeZ,
      showcasePlaneZ,
      thiefClockSec,
      thiefActive,
      players,
      traffic,
      props,
      feed,
    },
    events,
  };
}

export {
  BAPER_LOOP_LEN,
  buildBaperFastDelta,
  createInitialBaperWorld,
  getDhakaZoneForZ,
  isDividerBreak,
  mergeBaperFastDelta,
  stepLocalBaperPlayer,
  wrapZ,
  wrappedDeltaZ,
};
