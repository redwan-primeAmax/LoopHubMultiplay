import { PlayerInfo } from '@/lib/p2p/types';
import {
  BAPER_VEHICLES,
  BAPER_VEHICLE_ORDER,
  BaperFastDelta,
  BaperInput,
  BaperPlayer,
  BaperSnapshot,
  BaperVehicleType,
  ChaosFeedItem,
  DHAKA_ZONES,
  DhakaWeatherMode,
  RoadProp,
  SOUND_BOMB_LINES,
  TrafficVehicle,
} from './types';

export const BAPER_LOOP_LEN = 1680; // Full 7-Hub Dhaka Corridor (Shahbagh -> Jatrabari)
export const BAPER_ROUND_SECONDS = 90;
export const ROAD_HALF_WIDTH = 15.6;
export const DIVIDER_HALF_WIDTH = 1.05;

const WEATHER_ORDER: DhakaWeatherMode[] = ['morning', 'afternoon', 'rain', 'night'];

export function wrapZ(z: number): number {
  const m = z % BAPER_LOOP_LEN;
  return m < 0 ? m + BAPER_LOOP_LEN : m;
}

export function wrappedDeltaZ(targetZ: number, refZ: number): number {
  let d = targetZ - refZ;
  const half = BAPER_LOOP_LEN * 0.5;
  if (d > half) d -= BAPER_LOOP_LEN;
  if (d < -half) d += BAPER_LOOP_LEN;
  return d;
}

export function getDhakaZoneForZ(z: number): { name: string; bn: string; landmark: string } {
  const progress = wrapZ(BAPER_LOOP_LEN - z);
  for (const zone of DHAKA_ZONES) {
    if (progress >= zone.start && progress < zone.end) {
      return { name: zone.name, bn: zone.bn, landmark: zone.landmark };
    }
  }
  return {
    name: DHAKA_ZONES[0].name,
    bn: DHAKA_ZONES[0].bn,
    landmark: DHAKA_ZONES[0].landmark,
  };
}

export function isDividerBreak(z: number): boolean {
  const mod = wrapZ(z) % 90;
  return mod < 20;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createInitialBaperWorld(
  players: PlayerInfo[],
  seed: number
): BaperSnapshot {
  const rand = mulberry32(seed + 771);

  const baperPlayers: BaperPlayer[] = players.map((p, idx) => {
    const laneChoices = [3.8, 7.0, 9.8, 5.2, 8.4];
    const startX = laneChoices[idx % laneChoices.length];
    const startZ = wrapZ(1640 - idx * 6.5);
    return {
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.avatar?.shirtColor || p.color,
      kind: p.kind,
      x: startX,
      z: startZ,
      distanceDriven: 0,
      speed: 0,
      rotY: 0,
      brakeHoldSec: 0,
      vehicleType: idx === 0 ? 'auto' : BAPER_VEHICLE_ORDER[idx % BAPER_VEHICLE_ORDER.length],
      battery: 100,
      isCharging: false,
      chargingPoleX: 0,
      chargingPoleZ: 0,
      nearPoleId: null,
      nearBribeBayId: null,
      pocketCash: 500,
      nationalLoss: 0,
      comboMult: 1,
      comboTimer: 0,
      mobAnger: 8,
      mobDistance: 16,
      wrongSideActive: false,
      sergeantStop: false,
      sergeantCooldown: 5,
      stunTimer: 0,
      speechText: '',
      speechTimer: 0,
      activeOffer: null,
      carryingPassenger: null,
      passengersDelivered: 0,
      tongSmashed: 0,
      conesSmashed: 0,
      bribesPaid: 0,
      wrongSideSec: 0,
      wrecks: 0,
      hornPulse: 0,
    };
  });

  // Generate lively Dhaka traffic across 1,680m corridor
  const traffic: TrafficVehicle[] = [];
  const busColors = ['#DC2626', '#16A34A', '#EA580C', '#0284C7', '#B91C1C'];
  const truckColors = ['#D97706', '#7C3AED', '#0D9488', '#E11D48'];
  const carColors = ['#E2E8F0', '#38BDF8', '#94A3B8', '#F59E0B'];

  for (let i = 0; i < 36; i++) {
    const onWrongSide = i % 2 === 0;
    const z = wrapZ((i * 46 + rand() * 14) % BAPER_LOOP_LEN);
    const roll = rand();
    let kind: TrafficVehicle['kind'] = 'bus';
    if (onWrongSide) {
      kind = roll < 0.44 ? 'bus' : roll < 0.78 ? 'truck' : 'car';
    } else {
      kind = roll < 0.24 ? 'bus' : roll < 0.56 ? 'rickshaw' : 'car';
    }

    const lanes = onWrongSide ? [-3.9, -7.2, -10.2] : [3.9, 7.2, 10.4];
    const x = lanes[Math.floor(rand() * lanes.length)];
    const spec =
      kind === 'bus'
        ? {
            w: 2.55,
            l: 8.6,
            speed: onWrongSide ? 17 + rand() * 6 : 13 + rand() * 4,
            color: busColors[i % busColors.length],
          }
        : kind === 'truck'
          ? {
              w: 2.5,
              l: 7.4,
              speed: onWrongSide ? 15 + rand() * 5 : 12 + rand() * 4,
              color: truckColors[i % truckColors.length],
            }
          : kind === 'rickshaw'
            ? {
                w: 1.35,
                l: 2.5,
                speed: 7 + rand() * 3,
                color: '#10B981',
              }
            : {
                w: 1.9,
                l: 4.2,
                speed: onWrongSide ? 19 + rand() * 6 : 15 + rand() * 5,
                color: carColors[i % carColors.length],
              };

    traffic.push({
      id: `tf_${i}`,
      kind,
      x,
      z,
      speed: spec.speed,
      dir: onWrongSide ? 1 : -1,
      color: spec.color,
      width: spec.w,
      length: spec.l,
    });
  }

  // Roadside Dhaka Props: Yellow Hook-Charging Poles, Green Passenger Pickup Bays, Pink Bribe Bays, Tong Shops, Cones, Signals
  const props: RoadProp[] = [];
  let pId = 0;

  // Yellow Line Illegal Charging Bays beside Electric Poles
  for (let z = 45; z < BAPER_LOOP_LEN; z += 95) {
    props.push({
      id: `pole_${pId++}`,
      kind: 'pole',
      x: 13.6,
      z,
      smashed: false,
      respawnTimer: 0,
    });
    props.push({
      id: `pole_${pId++}`,
      kind: 'pole',
      x: -13.6,
      z: wrapZ(z + 45),
      smashed: false,
      respawnTimer: 0,
    });
  }

  // Green Bay Passenger Pickup Stops every 160m
  for (let z = 105; z < BAPER_LOOP_LEN; z += 160) {
    props.push({
      id: `pax_${pId++}`,
      kind: 'passenger_bay',
      x: 12.2,
      z,
      smashed: false,
      respawnTimer: 0,
    });
  }

  // Pink Bay Traffic Police "Mama" Bribe Clearance Zones every 280m
  for (let z = 185; z < BAPER_LOOP_LEN; z += 280) {
    props.push({
      id: `bribe_${pId++}`,
      kind: 'bribe_bay',
      x: 12.2,
      z,
      smashed: false,
      respawnTimer: 0,
    });
  }

  // Roadside Tong Tea Shops every 90m
  for (let z = 62; z < BAPER_LOOP_LEN; z += 90) {
    const rightSide = pId % 2 === 0;
    props.push({
      id: `tong_${pId++}`,
      kind: 'tong',
      x: rightSide ? 13.2 : -13.2,
      z,
      smashed: false,
      respawnTimer: 0,
    });
  }

  // Traffic Cones
  for (let z = 22; z < BAPER_LOOP_LEN; z += 56) {
    const side = (pId % 3) - 1;
    const x = side === 0 ? (rand() > 0.5 ? 2.1 : -2.1) : side > 0 ? 11.9 : -11.9;
    props.push({
      id: `cone_${pId++}`,
      kind: 'cone',
      x,
      z,
      smashed: false,
      respawnTimer: 0,
    });
  }

  // Traffic Signals + Sergeants at each of the 7 Dhaka Intersections
  for (let z = 120; z < BAPER_LOOP_LEN; z += 240) {
    props.push({
      id: `sig_${pId++}`,
      kind: 'signal',
      x: 12.8,
      z,
      smashed: false,
      respawnTimer: 0,
    });
    props.push({
      id: `sgt_${pId++}`,
      kind: 'sergeant',
      x: 11.4,
      z: wrapZ(z - 4),
      smashed: false,
      respawnTimer: 0,
    });
  }

  return {
    phase: 'RACING',
    timeLeft: BAPER_ROUND_SECONDS,
    elapsed: 0,
    weather: 'afternoon',
    signalRed: false,
    metroTrainZ: 280,
    players: baperPlayers,
    traffic,
    props,
    feed: [
      {
        id: 1,
        text: 'Dhaka LIVE! Yellow Bay = Hook Charge · Green Bay = Passenger Fare · Pink Bay = Clear Mob!',
        tone: 'chaos',
      },
    ],
  };
}

export interface BaperSeqTracker {
  horn: Map<string, number>;
  soundBomb: Map<string, number>;
  switchVeh: Map<string, number>;
  selectVeh: Map<string, BaperVehicleType>;
  weatherSeq: Map<string, number>;
  haggle: Map<string, number>;
  bribe: Map<string, number>;
  feedCounter: number;
}

export function createBaperSeqTracker(): BaperSeqTracker {
  return {
    horn: new Map(),
    soundBomb: new Map(),
    switchVeh: new Map(),
    selectVeh: new Map(),
    weatherSeq: new Map(),
    haggle: new Map(),
    bribe: new Map(),
    feedCounter: 10,
  };
}

export function stepBaperWorld(
  world: BaperSnapshot,
  inputs: Map<string, BaperInput>,
  dt: number,
  tracker: BaperSeqTracker
): { next: BaperSnapshot; localEvents: string[] } {
  const localEvents: string[] = [];
  if (world.phase === 'FINISHED') {
    return { next: world, localEvents };
  }

  const clampedDt = Math.min(dt, 0.05);
  const nextElapsed = world.elapsed + clampedDt;
  const nextTimeLeft = Math.max(0, world.timeLeft - clampedDt);
  let nextWeather = world.weather;

  const cyclePos = nextElapsed % 14;
  const signalRed = cyclePos >= 9;
  const metroTrainZ = wrapZ(world.metroTrainZ - 36 * clampedDt);

  const feed: ChaosFeedItem[] = [...world.feed];
  const pushFeed = (text: string, tone: ChaosFeedItem['tone']) => {
    tracker.feedCounter += 1;
    feed.unshift({ id: tracker.feedCounter, text, tone });
    if (feed.length > 5) feed.length = 5;
  };

  const traffic = world.traffic.map((t) => ({
    ...t,
    z: wrapZ(t.z + t.dir * t.speed * clampedDt),
  }));

  const props = world.props.map((pr) => {
    if (!pr.smashed) return pr;
    const rem = pr.respawnTimer - clampedDt;
    if (rem <= 0) return { ...pr, smashed: false, respawnTimer: 0 };
    return { ...pr, respawnTimer: rem };
  });

  const players = world.players.map((p) => {
    const next = { ...p };
    next.hornPulse = Math.max(0, next.hornPulse - clampedDt * 2.5);
    next.sergeantCooldown = Math.max(0, next.sergeantCooldown - clampedDt);
    if (next.speechTimer > 0) {
      next.speechTimer = Math.max(0, next.speechTimer - clampedDt);
      if (next.speechTimer === 0) next.speechText = '';
    }
    if (next.comboTimer > 0) {
      next.comboTimer = Math.max(0, next.comboTimer - clampedDt);
      if (next.comboTimer === 0) next.comboMult = 1;
    }

    let inp: BaperInput = inputs.get(p.id) || { forward: 0, turn: 0 };

    // Weather Cycle Toggle from any player
    if (inp.weatherSeq && inp.weatherSeq > (tracker.weatherSeq.get(next.id) || 0)) {
      tracker.weatherSeq.set(next.id, inp.weatherSeq);
      const wIdx = WEATHER_ORDER.indexOf(nextWeather);
      nextWeather = WEATHER_ORDER[(wIdx + 1) % WEATHER_ORDER.length];
      pushFeed(`Dhaka Weather shifted to ${nextWeather.toUpperCase()}!`, 'chaos');
    }

    // Smart traffic-aware AI Bot logic
    if (next.kind === 'bot') {
      const candidateLanes =
        next.battery < 28
          ? [12.4, 9.6, 6.8]
          : next.x < -DIVIDER_HALF_WIDTH && !isDividerBreak(next.z)
            ? [-4.2, -7.2, -10.2]
            : [3.8, 7.0, 10.2];

      let bestLane = candidateLanes[0];
      let bestScore = -Infinity;
      let blockedAhead = false;

      for (const laneX of candidateLanes) {
        let score = -Math.abs(laneX - next.x) * 0.35;
        let minClearAhead = 60;
        for (const tv of traffic) {
          const dzAhead = -wrappedDeltaZ(tv.z, next.z); // positive when traffic is ahead
          if (dzAhead < -4 || dzAhead > 44) continue;
          const latDist = Math.abs(tv.x - laneX);
          if (latDist < tv.width * 0.5 + 1.45) {
            if (dzAhead > 0 && dzAhead < minClearAhead) minClearAhead = dzAhead;
            score -= (48 - Math.max(0, dzAhead)) * (tv.kind === 'bus' || tv.kind === 'truck' ? 4.2 : 2.5);
          }
        }
        if (Math.abs(laneX - next.x) < 1.8 && minClearAhead < 14) {
          blockedAhead = true;
        }
        if (score > bestScore) {
          bestScore = score;
          bestLane = laneX;
        }
      }

      const needCharge = next.battery < 28;
      const turnDir = bestLane - next.x;
      const steer = Math.abs(turnDir) > 0.45 ? Math.max(-1, Math.min(1, turnDir * 0.65)) : 0;
      const shouldSlow = (blockedAhead && bestScore < -40) || (needCharge && Math.abs(next.x - 12.4) < 2.2);

      inp = {
        forward: shouldSlow ? -0.4 : 1,
        turn: steer,
        boost: !blockedAhead && next.battery > 55 && Math.abs(steer) < 0.25,
        hookCharge: next.battery < 35,
      };
      if (next.sergeantStop) {
        next.sergeantStop = false;
        next.bribesPaid += 1;
        next.nationalLoss += 500;
        next.sergeantCooldown = 12;
      }
    }

    // Traffic Sergeant "Cha-Pani" Bribe Choice
    if (next.sergeantStop && inp.bribeChoice) {
      const prevSeq = tracker.bribe.get(next.id) || 0;
      if (inp.bribeChoice.seq > prevSeq) {
        tracker.bribe.set(next.id, inp.bribeChoice.seq);
        next.sergeantStop = false;
        next.sergeantCooldown = 12;
        if (inp.bribeChoice.choice === 'pay') {
          next.bribesPaid += 1;
          next.pocketCash = Math.max(0, next.pocketCash - 200);
          next.nationalLoss += 500;
          next.mobAnger = Math.max(0, next.mobAnger - 18);
          next.speechText = 'চা-পানি দিলাম মামা, ছাড়েন!';
          next.speechTimer = 2.6;
          pushFeed(`${next.name} paid ৳500 Cha-Pani to Traffic Mama!`, 'sergeant');
          localEvents.push(`bribe:${next.id}`);
        } else {
          next.mobAnger = Math.min(100, next.mobAnger + 35);
          next.speed = Math.max(next.speed, 26);
          next.nationalLoss += 1200;
          next.speechText = 'ধরতে পারলে ধরেন মামা!';
          next.speechTimer = 2.6;
          pushFeed(`${next.name} FLED Traffic Mama! (+৳1,200 Chaos!)`, 'mob');
          localEvents.push(`flee:${next.id}`);
        }
      }
    }

    // Interactive Green Bay Passenger Fare Haggling!
    if (next.activeOffer) {
      next.activeOffer = {
        ...next.activeOffer,
        patienceSec: Math.max(0, next.activeOffer.patienceSec - clampedDt),
      };
      if (next.activeOffer.patienceSec <= 0) {
        next.speechText = 'যাত্রী রাগ করে নেমে গেছে!';
        next.speechTimer = 2.0;
        next.activeOffer = null;
      } else if (inp.haggleChoice) {
        const prevH = tracker.haggle.get(next.id) || 0;
        if (inp.haggleChoice.seq > prevH) {
          tracker.haggle.set(next.id, inp.haggleChoice.seq);
          if (inp.haggleChoice.action === 'accept') {
            next.carryingPassenger = { ...next.activeOffer };
            next.activeOffer = null;
            next.speechText = `চলুন ${next.carryingPassenger.zoneBn} (৳${next.carryingPassenger.baseFare})!`;
            next.speechTimer = 2.4;
            pushFeed(
              `${next.name} picked up passenger to ${next.carryingPassenger.zoneName} for ৳${next.carryingPassenger.baseFare}!`,
              'fare'
            );
          } else if (inp.haggleChoice.action === 'haggle' && !next.activeOffer.haggled) {
            // 75% chance to successfully haggle +৳60; 25% passenger walks off!
            const roll = ((Math.floor(nextElapsed * 10) + next.slot) % 4) !== 0;
            if (roll) {
              next.activeOffer = {
                ...next.activeOffer,
                baseFare: next.activeOffer.baseFare + 60,
                haggled: true,
              };
              next.speechText = 'ঠিক আছে মামা, ৬০ টাকা বাড়ায় দিলাম!';
              next.speechTimer = 2.0;
            } else {
              next.activeOffer = null;
              next.speechText = 'এত ভাড়া দিলে যামু না!';
              next.speechTimer = 2.0;
            }
          } else {
            next.activeOffer = null;
          }
        }
      }
    }

    // Horn & Sound Bomb
    if (inp.hornSeq && inp.hornSeq > (tracker.horn.get(next.id) || 0)) {
      tracker.horn.set(next.id, inp.hornSeq);
      next.hornPulse = 1;
      localEvents.push(`horn:${next.id}`);
    }

    if (inp.soundBombSeq && inp.soundBombSeq > (tracker.soundBomb.get(next.id) || 0)) {
      tracker.soundBomb.set(next.id, inp.soundBombSeq);
      const lineIdx = (inp.soundBombSeq + next.slot) % SOUND_BOMB_LINES.length;
      next.speechText = SOUND_BOMB_LINES[lineIdx];
      next.speechTimer = 3.2;
      next.hornPulse = 1;
      next.nationalLoss += 150;
      localEvents.push(`bomb:${next.id}`);
    }

    // Vehicle Switching (7 Vehicles cycle OR direct pick!)
    if (inp.selectVehicle && inp.selectVehicle !== tracker.selectVeh.get(next.id)) {
      tracker.selectVeh.set(next.id, inp.selectVehicle);
      next.vehicleType = inp.selectVehicle;
      next.speechText = `${BAPER_VEHICLES[inp.selectVehicle].bnName}!`;
      next.speechTimer = 2.0;
    } else if (inp.switchVehicleSeq && inp.switchVehicleSeq > (tracker.switchVeh.get(next.id) || 0)) {
      tracker.switchVeh.set(next.id, inp.switchVehicleSeq);
      const curIdx = BAPER_VEHICLE_ORDER.indexOf(next.vehicleType);
      const nextType = BAPER_VEHICLE_ORDER[(curIdx + 1) % BAPER_VEHICLE_ORDER.length];
      next.vehicleType = nextType;
      tracker.selectVeh.set(next.id, nextType);
      next.speechText = `Switched: ${BAPER_VEHICLES[nextType].bnName}!`;
      next.speechTimer = 2.0;
    }

    const spec = BAPER_VEHICLES[next.vehicleType];

    // Check Yellow Charging Pole / Bay proximity
    let nearestPole: RoadProp | null = null;
    let nearestPoleDist = Infinity;
    let nearBribeBay: RoadProp | null = null;
    for (const pr of props) {
      const dz = wrappedDeltaZ(pr.z, next.z);
      if (Math.abs(dz) > 12) continue;
      const d = Math.hypot(pr.x - next.x, dz);
      if (pr.kind === 'pole' && d < nearestPoleDist) {
        nearestPoleDist = d;
        nearestPole = pr;
      } else if (pr.kind === 'bribe_bay' && d < 6.0) {
        nearBribeBay = pr;
      } else if (
        pr.kind === 'passenger_bay' &&
        !pr.smashed &&
        !next.carryingPassenger &&
        !next.activeOffer &&
        next.kind !== 'bot' &&
        d < 6.5 &&
        Math.abs(next.speed) < 16
      ) {
        // Trigger Interactive Fare Offer!
        const destZ = wrapZ(pr.z - 420);
        const zInfo = getDhakaZoneForZ(destZ);
        next.activeOffer = {
          zoneName: zInfo.name,
          zoneBn: zInfo.bn,
          destZ,
          baseFare: 120 + (p.slot % 3) * 30,
          haggled: false,
          patienceSec: 7.5,
        };
        pr.smashed = true;
        pr.respawnTimer = 18;
      }
    }

    next.nearPoleId = nearestPole && nearestPoleDist < 9.5 ? nearestPole.id : null;
    next.nearBribeBayId = nearBribeBay ? nearBribeBay.id : null;

    // Auto-clear Police & Mob Heat inside Pink Bay (if mobAnger >= 30 and slowing down)
    if (nearBribeBay && next.mobAnger >= 25 && !next.sergeantStop) {
      next.mobAnger = 0;
      next.mobDistance = 18;
      next.bribesPaid += 1;
      next.pocketCash = Math.max(0, next.pocketCash - 100);
      next.nationalLoss += 500;
      next.speechText = 'পিংক বে-তে মামাকে চা-পানি দিয়ে ক্লিয়ার!';
      next.speechTimer = 2.4;
      pushFeed(`${next.name} cleared Mob Heat at Pink Mama Bay!`, 'sergeant');
      nearBribeBay.smashed = true;
      nearBribeBay.respawnTimer = 20;
    }

    // Auto-Dropoff Carried Passenger at Destination Zone!
    if (next.carryingPassenger) {
      const distToDrop = Math.abs(wrappedDeltaZ(next.carryingPassenger.destZ, next.z));
      if (distToDrop < 16) {
        const earn = next.carryingPassenger.baseFare + 40;
        next.pocketCash += earn;
        next.passengersDelivered += 1;
        next.nationalLoss += earn * 2;
        next.speechText = `ড্রপ কমপ্লিট! +৳${earn} ভাড়া!`;
        next.speechTimer = 2.6;
        pushFeed(
          `${next.name} dropped passenger at ${next.carryingPassenger.zoneName}! (+৳${earn})`,
          'fare'
        );
        next.carryingPassenger = null;
        localEvents.push(`fare:${next.id}`);
      }
    }

    // Yellow Bay / Pole Hook Charging (Auto charges when stopped in bay OR pressing Hook Charge [C]!)
    const autoYellowBay = nearestPole && nearestPoleDist < 5.5 && Math.abs(next.speed) < 9 && next.battery < 98;
    if ((inp.hookCharge || autoYellowBay) && nearestPole && nearestPoleDist < 9.5 && !next.sergeantStop) {
      next.isCharging = true;
      next.chargingPoleX = nearestPole.x;
      next.chargingPoleZ = nearestPole.z;
      const prevBatt = next.battery;
      next.battery = Math.min(100, next.battery + 48 * clampedDt);
      next.nationalLoss += Math.round(240 * clampedDt);
      next.mobAnger = Math.min(100, next.mobAnger + 5 * clampedDt);
      if (prevBatt < 99 && next.battery >= 99) {
        pushFeed(`${next.name} hooked DESCO Yellow Pole for 100% illegal charge!`, 'charge');
      }
      localEvents.push(`charge:${next.id}`);
    } else {
      next.isCharging = false;
    }

    // Clean Unity-style Brake-to-Stop Before Reverse + Smooth Dhaka Steering!
    if (next.stunTimer > 0) {
      next.stunTimer = Math.max(0, next.stunTimer - clampedDt);
      next.speed *= Math.max(0, 1 - 6 * clampedDt);
    } else if (next.sergeantStop) {
      next.speed *= Math.max(0, 1 - 8 * clampedDt);
    } else {
      const hasBattery = next.battery > 0.5;
      const rainGrip = nextWeather === 'rain' ? 0.88 : 1.0;
      const boostMul = inp.boost && hasBattery ? 1.32 : 1.0;
      const maxSpd = hasBattery ? spec.maxSpeed * boostMul : 6.0;

      const cp = inp.clientPose;
      const canAdoptGuestPose =
        next.kind !== 'host' &&
        next.kind !== 'bot' &&
        Boolean(cp) &&
        Number.isFinite(cp!.x) &&
        Number.isFinite(cp!.z) &&
        Number.isFinite(cp!.speed) &&
        Math.abs(wrappedDeltaZ(cp!.z, next.z)) < 36;

      if (canAdoptGuestPose && cp) {
        const moveDz = Math.max(0, -wrappedDeltaZ(cp.z, next.z));
        next.x = Math.max(-ROAD_HALF_WIDTH, Math.min(ROAD_HALF_WIDTH, cp.x));
        next.z = wrapZ(cp.z);
        next.rotY = Math.max(-0.4, Math.min(0.4, cp.rotY || 0));
        next.speed = Math.max(-12, Math.min(maxSpd * 1.08, cp.speed));
        if (moveDz > 0 && moveDz < 28) next.distanceDriven += moveDz;
        if (!next.isCharging && Math.abs(next.speed) > 1.5) {
          const drain =
            spec.drainRate * (inp.boost ? 1.85 : 1.0) * (Math.abs(next.speed) / spec.maxSpeed);
          next.battery = Math.max(0, next.battery - drain * clampedDt);
        }
      } else {
        if (inp.forward > 0.05) {
          next.brakeHoldSec = 0;
          if (next.speed < -0.5) {
            next.speed = Math.min(0, next.speed + spec.accel * 2.1 * clampedDt);
          } else {
            next.speed += spec.accel * boostMul * inp.forward * clampedDt;
          }
        } else if (inp.forward < -0.05) {
          if (next.speed > 1.0) {
            next.speed = Math.max(0, next.speed - spec.accel * 2.1 * clampedDt);
            next.brakeHoldSec = 0;
          } else if (next.brakeHoldSec < 0.2) {
            next.speed = 0;
            next.brakeHoldSec += clampedDt;
          } else {
            next.speed += spec.accel * 0.7 * inp.forward * clampedDt;
          }
        } else {
          next.brakeHoldSec = 0;
          next.speed *= Math.max(0, 1 - 2.1 * clampedDt);
          if (Math.abs(next.speed) < 0.2) next.speed = 0;
        }

        if (next.isCharging) next.speed = Math.min(next.speed, 11);
        next.speed = Math.max(-10, Math.min(maxSpd, next.speed));

        if (!next.isCharging && Math.abs(next.speed) > 1.5) {
          const drain = spec.drainRate * (inp.boost ? 1.85 : 1.0) * (Math.abs(next.speed) / spec.maxSpeed);
          next.battery = Math.max(0, next.battery - drain * clampedDt);
        }

        const steerAuth = Math.min(1, 0.36 + Math.abs(next.speed) / 14);
        const lateralMove = inp.turn * spec.turnSpeed * 5.9 * steerAuth * rainGrip * clampedDt;
        const prevX = next.x;
        let targetX = next.x + lateralMove;

        if (!isDividerBreak(next.z)) {
          const halfVeh = spec.width * 0.5;
          if (prevX >= DIVIDER_HALF_WIDTH && targetX < DIVIDER_HALF_WIDTH + halfVeh) {
            targetX = DIVIDER_HALF_WIDTH + halfVeh;
          } else if (prevX <= -DIVIDER_HALF_WIDTH && targetX > -DIVIDER_HALF_WIDTH - halfVeh) {
            targetX = -DIVIDER_HALF_WIDTH - halfVeh;
          }
        }

        next.x = Math.max(-ROAD_HALF_WIDTH, Math.min(ROAD_HALF_WIDTH, targetX));
        next.rotY = -inp.turn * 0.22 * steerAuth;

        const moveDz = next.speed * clampedDt;
        next.z = wrapZ(next.z - moveDz);
        if (moveDz > 0) next.distanceDriven += moveDz;
      }
    }

    // Wrong Side 2x + Combo Chain Multiplier (1x..5x)!
    next.wrongSideActive = next.x < -DIVIDER_HALF_WIDTH;
    const totalMult = (next.wrongSideActive ? 2 : 1) * next.comboMult;
    const addChaos = (basePts: number) => {
      next.nationalLoss += Math.round(basePts * totalMult);
      next.comboTimer = 4.2;
      next.comboMult = Math.min(5, next.comboMult + 1);
    };

    if (next.wrongSideActive && next.speed > 7 && !next.sergeantStop && next.stunTimer <= 0) {
      next.wrongSideSec += clampedDt;
      next.nationalLoss += Math.round(180 * clampedDt * totalMult);
      next.mobAnger = Math.min(100, next.mobAnger + 4.2 * clampedDt);
    } else if (next.speed > 10 && !next.sergeantStop) {
      next.nationalLoss += Math.round(35 * clampedDt * next.comboMult);
      next.mobAnger = Math.max(0, next.mobAnger - 2.2 * clampedDt);
    }

    // Collide with Props (Tong Tea Shops, Cones, Traffic Signals / Sergeants)
    for (const pr of props) {
      if (pr.smashed) continue;
      const dz = wrappedDeltaZ(pr.z, next.z);
      if (Math.abs(dz) > 6) continue;
      const dx = pr.x - next.x;

      if (pr.kind === 'tong' && Math.abs(dx) < 2.3 && Math.abs(dz) < 2.5) {
        pr.smashed = true;
        pr.respawnTimer = 14;
        addChaos(2500);
        next.tongSmashed += 1;
        next.pocketCash += 80;
        next.mobAnger = Math.min(100, next.mobAnger + 22);
        next.speechText = 'টং দোকান উড়ায় দিলাম!';
        next.speechTimer = 2.4;
        pushFeed(
          `${next.name} smashed a Tong Shop! (${next.comboMult}× Combo!)`,
          'chaos'
        );
        localEvents.push(`smash:${next.id}`);
      } else if (pr.kind === 'cone' && Math.abs(dx) < 1.35 && Math.abs(dz) < 1.6) {
        pr.smashed = true;
        pr.respawnTimer = 10;
        addChaos(400);
        next.conesSmashed += 1;
        next.mobAnger = Math.min(100, next.mobAnger + 4);
        localEvents.push(`smash:${next.id}`);
      } else if (
        (pr.kind === 'sergeant' || pr.kind === 'signal') &&
        signalRed &&
        next.sergeantCooldown <= 0 &&
        !next.sergeantStop &&
        Math.abs(dz) < 2.8 &&
        next.speed > 10
      ) {
        next.sergeantStop = true;
        next.speed = 0;
        next.speechText = 'হায় হায়, সার্জেন্ট মামা ধরছে!';
        next.speechTimer = 2.8;
        pushFeed(`Traffic Sergeant stopped ${next.name} at Red Signal!`, 'sergeant');
        localEvents.push(`sergeant:${next.id}`);
      }
    }

    // Traffic Collisions (BRTC Bus plows right through smaller traffic!)
    if (next.stunTimer <= 0 && !next.sergeantStop) {
      for (const tv of traffic) {
        const dz = wrappedDeltaZ(tv.z, next.z);
        if (Math.abs(dz) > 7) continue;
        const dx = Math.abs(tv.x - next.x);
        const hitX = (tv.width + spec.width) * 0.45;
        const hitZ = (tv.length + spec.length) * 0.45;

        if (dx < hitX && Math.abs(dz) < hitZ) {
          if ((tv.kind === 'bus' || tv.kind === 'truck') && spec.mass < 5.0) {
            next.stunTimer = 1.4;
            next.speed = -4;
            next.wrecks += 1;
            next.comboMult = 1;
            next.x =
              next.x >= tv.x
                ? Math.min(ROAD_HALF_WIDTH, tv.x + hitX + 1.4)
                : Math.max(-ROAD_HALF_WIDTH, tv.x - hitX - 1.4);
            next.nationalLoss += 850 * totalMult;
            next.mobAnger = Math.min(100, next.mobAnger + 16);
            next.speechText = 'ওরে বাবা, বাসে মাইরা দিছে!';
            next.speechTimer = 2.6;
            pushFeed(
              `${next.name} crashed into a Dhaka ${tv.kind === 'bus' ? 'City Bus' : 'Heavy Truck'}!`,
              'mob'
            );
            localEvents.push(`wreck:${next.id}`);
            break;
          } else {
            // Plowing / bumping smaller vehicle!
            addChaos(750);
            next.speed *= spec.mass >= 5.0 ? 0.92 : 0.72;
            next.x =
              next.x >= tv.x
                ? Math.min(ROAD_HALF_WIDTH, next.x + 1.4)
                : Math.max(-ROAD_HALF_WIDTH, next.x - 1.4);
            next.mobAnger = Math.min(100, next.mobAnger + 8);
            localEvents.push(`smash:${next.id}`);
            break;
          }
        } else if (dx < hitX + 1.4 && Math.abs(dz) < 1.2 && next.speed > 18) {
          next.nationalLoss += Math.round(130 * totalMult);
          next.comboTimer = Math.max(next.comboTimer, 2.5);
        }
      }
    }

    // Angry Mob Chase
    if (next.mobAnger >= 55 && !next.sergeantStop) {
      const mobSpeed = 13.5 + (next.mobAnger - 55) * 0.14;
      const gapDelta = (next.speed - mobSpeed) * clampedDt;
      next.mobDistance = Math.max(0.8, Math.min(18, next.mobDistance + gapDelta));
      if (next.mobDistance <= 1.25 && next.stunTimer <= 0) {
        next.stunTimer = 1.6;
        next.mobAnger = 25;
        next.mobDistance = 15;
        next.comboMult = 1;
        next.battery = Math.max(next.battery, 40);
        next.nationalLoss = Math.max(0, next.nationalLoss - 1000);
        next.wrecks += 1;
        next.speechText = 'গণধোলাই খাইয়া গেলাম রে!';
        next.speechTimer = 2.8;
        pushFeed(`ANGRY MOB caught ${next.name}! Gono-Dholai!`, 'mob');
        localEvents.push(`wreck:${next.id}`);
      }
    } else {
      next.mobDistance = Math.min(18, next.mobDistance + 4 * clampedDt);
    }

    return next;
  });

  // Gentle player-to-player bump physics for 1–10 local P2P players
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dz = wrappedDeltaZ(b.z, a.z);
      const dx = b.x - a.x;
      if (Math.abs(dz) < 2.6 && Math.abs(dx) < 1.8) {
        const push = dx >= 0 ? 0.55 : -0.55;
        a.x = Math.max(-ROAD_HALF_WIDTH, Math.min(ROAD_HALF_WIDTH, a.x - push));
        b.x = Math.max(-ROAD_HALF_WIDTH, Math.min(ROAD_HALF_WIDTH, b.x + push));
      }
    }
  }

  return {
    next: {
      phase: nextTimeLeft <= 0 ? 'FINISHED' : 'RACING',
      timeLeft: nextTimeLeft,
      elapsed: nextElapsed,
      weather: nextWeather,
      signalRed,
      metroTrainZ,
      players,
      traffic,
      props,
      feed,
    },
    localEvents,
  };
}

/**
 * Zero-Lag Local Guest Driving for Baper Rasta 3D (runs at 60fps directly on Guest's device!)
 */
export function stepLocalBaperPlayer(
  world: BaperSnapshot,
  localPlayerId: string,
  inp: BaperInput,
  dt: number
): void {
  if (world.phase !== 'RACING') return;
  const p = world.players.find((pl) => pl.id === localPlayerId);
  if (!p || p.stunTimer > 0 || p.sergeantStop) return;

  const clampedDt = Math.min(dt, 0.05);
  const spec = BAPER_VEHICLES[p.vehicleType];
  const hasBattery = p.battery > 0.5;
  const rainGrip = world.weather === 'rain' ? 0.88 : 1.0;
  const boostMul = inp.boost && hasBattery ? 1.32 : 1.0;
  const maxSpd = hasBattery ? spec.maxSpeed * boostMul : 6.0;

  if (inp.forward > 0.05) {
    p.brakeHoldSec = 0;
    if (p.speed < -0.5) {
      p.speed = Math.min(0, p.speed + spec.accel * 2.1 * clampedDt);
    } else {
      p.speed += spec.accel * boostMul * inp.forward * clampedDt;
    }
  } else if (inp.forward < -0.05) {
    if (p.speed > 1.0) {
      p.speed = Math.max(0, p.speed - spec.accel * 2.1 * clampedDt);
      p.brakeHoldSec = 0;
    } else if (p.brakeHoldSec < 0.2) {
      p.speed = 0;
      p.brakeHoldSec += clampedDt;
    } else {
      p.speed += spec.accel * 0.7 * inp.forward * clampedDt;
    }
  } else {
    p.brakeHoldSec = 0;
    p.speed *= Math.max(0, 1 - 2.1 * clampedDt);
    if (Math.abs(p.speed) < 0.2) p.speed = 0;
  }

  if (p.isCharging) p.speed = Math.min(p.speed, 11);
  p.speed = Math.max(-10, Math.min(maxSpd, p.speed));

  const steerAuth = Math.min(1, 0.36 + Math.abs(p.speed) / 14);
  const lateralMove = inp.turn * spec.turnSpeed * 5.9 * steerAuth * rainGrip * clampedDt;
  const prevX = p.x;
  let targetX = p.x + lateralMove;

  if (!isDividerBreak(p.z)) {
    const halfVeh = spec.width * 0.5;
    if (prevX >= DIVIDER_HALF_WIDTH && targetX < DIVIDER_HALF_WIDTH + halfVeh) {
      targetX = DIVIDER_HALF_WIDTH + halfVeh;
    } else if (prevX <= -DIVIDER_HALF_WIDTH && targetX > -DIVIDER_HALF_WIDTH - halfVeh) {
      targetX = -DIVIDER_HALF_WIDTH - halfVeh;
    }
  }

  p.x = Math.max(-ROAD_HALF_WIDTH, Math.min(ROAD_HALF_WIDTH, targetX));
  p.rotY = -inp.turn * 0.22 * steerAuth;
  p.z = wrapZ(p.z - p.speed * clampedDt);
}

/**
 * Compresses 14 KB BaperSnapshot down to ~1 KB single-MTU fast delta!
 */
export function buildBaperFastDelta(world: BaperSnapshot): BaperFastDelta {
  return {
    __full: false,
    phase: world.phase,
    timeLeft: world.timeLeft,
    elapsed: world.elapsed,
    weather: world.weather,
    signalRed: world.signalRed,
    metroTrainZ: world.metroTrainZ,
    players: world.players,
    trafficZ: world.traffic.map((t) => t.z),
    smashedPropIds: world.props.filter((pr) => pr.smashed).map((pr) => pr.id),
    feed: world.feed,
  };
}

export function mergeBaperFastDelta(prev: BaperSnapshot, delta: BaperFastDelta): BaperSnapshot {
  const smashedSet = new Set(delta.smashedPropIds);
  return {
    ...prev,
    phase: delta.phase,
    timeLeft: delta.timeLeft,
    elapsed: delta.elapsed,
    weather: delta.weather,
    signalRed: delta.signalRed,
    metroTrainZ: delta.metroTrainZ,
    players: delta.players,
    traffic: prev.traffic.map((t, i) =>
      i < delta.trafficZ.length ? { ...t, z: delta.trafficZ[i] } : t
    ),
    props: prev.props.map((pr) => ({
      ...pr,
      smashed: smashedSet.has(pr.id),
    })),
    feed: delta.feed,
  };
}
