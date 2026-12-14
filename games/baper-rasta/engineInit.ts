import { PlayerInfo } from '@/lib/p2p/types';
import {
  BAPER_VEHICLE_ORDER,
  BaperFastDelta,
  BaperGameMode,
  BaperPlayer,
  BaperSnapshot,
  BaperZoneId,
  DHAKA_ZONES,
  DhakaTimeOfDay,
  DhakaWeatherKind,
  DhakaWeatherMode,
  RoadProp,
  SHOWCASE_CHALLENGES,
  TrafficKind,
  TrafficVehicle,
  ZONE_BY_ID,
} from './types';

export const BAPER_LOOP_LEN = 3360;
export const BAPER_ROUND_SECONDS = 120;
export const ROAD_HALF_WIDTH = 15.6;
export const DIVIDER_HALF_WIDTH = 1.05;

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

export function getDhakaZoneForZ(z: number): { id: BaperZoneId; name: string; bn: string; landmark: string } {
  const progress = wrapZ(BAPER_LOOP_LEN - z);
  for (const zone of DHAKA_ZONES) {
    if (progress >= zone.start && progress < zone.end) {
      return { id: zone.id, name: zone.name, bn: zone.bn, landmark: zone.landmark };
    }
  }
  const first = DHAKA_ZONES[0];
  return { id: first.id, name: first.name, bn: first.bn, landmark: first.landmark };
}

export function isDividerBreak(z: number): boolean {
  return wrapZ(z) % 90 < 20;
}

export function toLegacyWeatherMode(
  timeOfDay: DhakaTimeOfDay,
  weatherKind: DhakaWeatherKind
): DhakaWeatherMode {
  if (weatherKind === 'rain') return 'rain';
  if (timeOfDay === 'night') return 'night';
  if (timeOfDay === 'noon' || timeOfDay === 'evening') return 'afternoon';
  return 'morning';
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

export interface BaperWorldInitOptions {
  mode?: BaperGameMode;
  startZone?: BaperZoneId | 'random';
  timeOfDay?: DhakaTimeOfDay;
  weatherKind?: DhakaWeatherKind;
}

export function createInitialBaperWorld(
  players: PlayerInfo[],
  seed: number,
  options: BaperWorldInitOptions = {}
): BaperSnapshot {
  const rand = mulberry32(seed + 771);
  const mode: BaperGameMode = options.mode || 'free_roam';
  const challenge = SHOWCASE_CHALLENGES.find((c) => c.id === mode);
  const pickedRandom = DHAKA_ZONES[Math.floor(rand() * DHAKA_ZONES.length)].id;
  const startZone: BaperZoneId = challenge?.startZone || (options.startZone === 'random' || !options.startZone ? pickedRandom : options.startZone);
  const baseSpawnZ = ZONE_BY_ID[startZone]?.spawnZ ?? 1640;
  const timeOfDay: DhakaTimeOfDay = options.timeOfDay || 'noon';
  const weatherKind: DhakaWeatherKind = options.weatherKind || 'clear';
  const roundSecs = challenge ? challenge.timeLimitSec : BAPER_ROUND_SECONDS;

  const baperPlayers: BaperPlayer[] = players.map((p, idx) => {
    const laneChoices = [4.2, 7.4, 10.2, 5.6, 8.8];
    const startX = laneChoices[idx % laneChoices.length];
    const startZ = wrapZ(baseSpawnZ - idx * 6.5);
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
      vehicleType:
        mode === 'tesla_vs_plane'
          ? 'auto'
          : idx === 0
            ? 'auto'
            : BAPER_VEHICLE_ORDER[idx % BAPER_VEHICLE_ORDER.length],
      battery: 100,
      isCharging: false,
      chargingPoleX: 0,
      chargingPoleZ: 0,
      nearPoleId: null,
      nearBribeBayId: null,
      pocketCash: 400,
      nationalLoss: 0,
      comboMult: 1,
      comboTimer: 0,
      mobAnger: mode === 'future_park' ? 52 : 6,
      mobDistance: mode === 'future_park' ? 9 : 18,
      publicChaseMeters: 0,
      mobCount: mode === 'future_park' ? 8 : 4,
      sandalAlertTimer: 0,
      publicHitCount: 0,
      carsBikesSmashed: 0,
      soundBombsNearTraffic: 0,
      wrecked: false,
      wreckReason: null,
      wrongSideActive: false,
      sergeantStop: false,
      sergeantCooldown: 6,
      bribeCost: 500,
      fotaStoppedTimer: 0,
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
      wrongSideMeters: 0,
      wrecks: 0,
      hornPulse: 0,
      jumpY: 0,
      jumpVy: 0,
      mobGrabbers: 0,
      nearMissCooldown: 0,
      boardText: 'বাপের রাস্তা',
      hoodArt: 'lal_ful',
      ledStyle: 'four_color',
      stickerStyle: 'none',
    };
  });

  const traffic: TrafficVehicle[] = [];
  const busColors = ['#e11d48', '#ec4899', '#16a34a', '#2563eb', '#ea580c'];
  const carColors = ['#e2e8f0', '#38bdf8', '#facc15', '#c084fc', '#fb7185'];

  for (let i = 0; i < 42; i++) {
    const roll = rand();
    let kind: TrafficKind =
      roll < 0.2 ? 'bus' : roll < 0.34 ? 'truck' : roll < 0.56 ? 'rickshaw' : roll < 0.78 ? 'car' : 'bike';
    if (i === 5 || i === 19) kind = 'vip';
    const onWrongLane = rand() < 0.45;
    const laneX = onWrongLane ? -(3.4 + rand() * 9.5) : 3.4 + rand() * 9.5;
    const dir: 1 | -1 = onWrongLane ? 1 : -1;
    const z = wrapZ(i * (BAPER_LOOP_LEN / 42) + rand() * 24);
    traffic.push({
      id: `tf_${i}`,
      kind,
      x: Number(laneX.toFixed(2)),
      z: Number(z.toFixed(2)),
      speed:
        kind === 'vip'
          ? 24
          : kind === 'bus' || kind === 'truck'
            ? 14 + rand() * 7
            : kind === 'rickshaw'
              ? 7 + rand() * 3
              : 15 + rand() * 9,
      dir,
      color:
        kind === 'vip'
          ? '#0f172a'
          : kind === 'bus'
            ? busColors[i % busColors.length]
            : kind === 'truck'
              ? '#ca8a04'
              : carColors[i % carColors.length],
      width: kind === 'bus' || kind === 'truck' ? 2.5 : kind === 'vip' || kind === 'car' ? 2.0 : 1.15,
      length: kind === 'bus' || kind === 'truck' ? 8.2 : kind === 'vip' || kind === 'car' ? 4.3 : 2.1,
      smashedTimer: 0,
    });
  }

  const props: RoadProp[] = [];
  for (let i = 0; i < 16; i++) {
    const z = wrapZ(1580 - i * 102);
    const side = i % 2 === 0 ? 1 : -1;
    props.push({ id: `tong_${i}`, kind: 'tong', x: side * (13.4 + (i % 3) * 0.45), z, smashed: false, respawnTimer: 0 });
  }
  for (let i = 0; i < 20; i++) {
    const z = wrapZ(1605 - i * 82);
    props.push({ id: `cone_${i}`, kind: 'cone', x: i % 3 === 0 ? -1.4 : i % 3 === 1 ? 1.4 : 11.4, z, smashed: false, respawnTimer: 0 });
  }
  for (let i = 0; i < 10; i++) {
    props.push({ id: `pole_${i}`, kind: 'pole', x: 14.5, z: wrapZ(1555 - i * 165), smashed: false, respawnTimer: 0 });
  }
  for (let i = 0; i < 7; i++) {
    const z = wrapZ(1470 - i * 235);
    props.push({ id: `sig_${i}`, kind: 'signal', x: 14.4, z, smashed: false, respawnTimer: 0 });
    props.push({ id: `sgt_${i}`, kind: 'sergeant', x: 11.6, z: wrapZ(z + 8), smashed: false, respawnTimer: 0 });
  }
  for (let i = 0; i < 12; i++) {
    const z = wrapZ(1590 - i * 138);
    props.push({ id: `pax_${i}`, kind: 'passenger_bay', x: i % 2 === 0 ? 13.0 : -13.0, z, smashed: false, respawnTimer: 0 });
  }
  for (let i = 0; i < 6; i++) {
    props.push({ id: `bribe_${i}`, kind: 'bribe_bay', x: 13.1, z: wrapZ(1500 - i * 270), smashed: false, respawnTimer: 0 });
  }
  const pedShirts = ['#38bdf8', '#f43f5e', '#facc15', '#4ade80', '#c084fc', '#fb923c', '#f8fafc'];
  // 32 footpath walkers in natural clusters across all 12 Bangladesh regions
  for (let i = 0; i < 32; i++) {
    const onLeft = i % 2 === 0;
    const clusterZ = wrapZ(3300 - Math.floor(i / 2) * 205 - (i % 2) * 11);
    props.push({
      id: `ped_walk_${i}`,
      kind: 'pedestrian',
      x: onLeft ? -(16.2 + rand() * 2.0) : 16.2 + rand() * 2.0,
      z: clusterZ,
      smashed: false,
      respawnTimer: 0,
      color: pedShirts[i % pedShirts.length],
      speed: (i % 3 === 0 ? -1 : 1) * (1.4 + rand() * 0.9),
    });
  }
  // 16 rule-breaking jaywalkers crossing unpredictably around markets & junctions
  const jayZones = [3270, 3000, 2720, 2440, 2160, 1880, 1600, 1320, 1040, 760, 480, 200, 3150, 2580, 1740, 890];
  for (let i = 0; i < 16; i++) {
    props.push({
      id: `ped_jay_${i}`,
      kind: 'pedestrian',
      x: (i % 2 === 0 ? -1 : 1) * (3.2 + rand() * 10.5),
      z: wrapZ(jayZones[i]),
      smashed: false,
      respawnTimer: 0,
      color: pedShirts[(i + 2) % pedShirts.length],
      speed: (i % 2 === 0 ? 1 : -1) * (2.1 + rand() * 1.2),
    });
  }
  // Jatrabari potholes & manholes + Dhaka street events (oborodh, fota, thief)
  for (let i = 0; i < 6; i++) {
    props.push({ id: `pot_${i}`, kind: 'pothole', x: i % 2 === 0 ? 5.2 : -6.2, z: wrapZ(540 - i * 44), smashed: false, respawnTimer: 0 });
  }
  for (let i = 0; i < 4; i++) {
    props.push({ id: `man_${i}`, kind: 'manhole', x: i % 2 === 0 ? 8.6 : 3.2, z: wrapZ(520 - i * 62), smashed: false, respawnTimer: 0 });
  }
  props.push({ id: 'ob_1', kind: 'oborodh', x: 6.2, z: wrapZ(baseSpawnZ - 175), smashed: false, respawnTimer: 0 });
  props.push({ id: 'ob_2', kind: 'oborodh', x: -6.4, z: wrapZ(baseSpawnZ - 640), smashed: false, respawnTimer: 0 });
  props.push({ id: 'fota_1', kind: 'fota', x: 7.4, z: wrapZ(baseSpawnZ - 260), smashed: false, respawnTimer: 0 });
  props.push({ id: 'thief_1', kind: 'thief', x: 4.5, z: wrapZ(baseSpawnZ - 140), smashed: false, respawnTimer: 0, speed: 15 });

  return {
    __full: true,
    phase: 'RACING',
    mode,
    startZone,
    timeLeft: roundSecs,
    elapsed: 0,
    timeOfDay,
    weatherKind,
    weather: toLegacyWeatherMode(timeOfDay, weatherKind),
    signalRed: false,
    metroTrainZ: 900,
    planeZ: 880,
    showcasePlaneZ: baseSpawnZ - 12,
    thiefClockSec: 36,
    thiefActive: true,
    players: baperPlayers,
    traffic,
    props,
    feed: [
      {
        id: 1,
        text: challenge
          ? `${challenge.titleBn}: ${challenge.descBn}`
          : `${ZONE_BY_ID[startZone]?.bn || 'শাহবাগ'} থেকে বাপের রাস্তা শুরু!`,
        tone: 'event',
      },
    ],
  };
}

export function buildBaperFastDelta(snap: BaperSnapshot): BaperFastDelta {
  const thief = snap.props.find((p) => p.kind === 'thief');
  const fota = snap.props.find((p) => p.kind === 'fota');
  return {
    __full: false,
    phase: snap.phase,
    mode: snap.mode,
    startZone: snap.startZone,
    timeLeft: snap.timeLeft,
    elapsed: snap.elapsed,
    timeOfDay: snap.timeOfDay,
    weatherKind: snap.weatherKind,
    weather: snap.weather,
    signalRed: snap.signalRed,
    metroTrainZ: snap.metroTrainZ,
    planeZ: snap.planeZ,
    showcasePlaneZ: snap.showcasePlaneZ,
    thiefClockSec: snap.thiefClockSec,
    thiefActive: snap.thiefActive,
    players: snap.players,
    trafficZ: snap.traffic.map((t) => Math.round(t.z * 100) / 100),
    trafficX: snap.traffic.map((t) => Math.round(t.x * 100) / 100),
    trafficSmashed: snap.traffic.map((t) => Math.round(t.smashedTimer * 10) / 10),
    thiefZ: thief ? Math.round(thief.z * 100) / 100 : undefined,
    fotaZ: fota ? Math.round(fota.z * 100) / 100 : undefined,
    smashedPropIds: snap.props.filter((p) => p.smashed).map((p) => p.id),
    feed: snap.feed,
  };
}

export function mergeBaperFastDelta(prev: BaperSnapshot, delta: BaperFastDelta): BaperSnapshot {
  const smashedSet = new Set(delta.smashedPropIds);
  return {
    ...prev,
    phase: delta.phase,
    mode: delta.mode,
    startZone: delta.startZone,
    timeLeft: delta.timeLeft,
    elapsed: delta.elapsed,
    timeOfDay: delta.timeOfDay,
    weatherKind: delta.weatherKind,
    weather: delta.weather,
    signalRed: delta.signalRed,
    metroTrainZ: delta.metroTrainZ,
    planeZ: delta.planeZ,
    showcasePlaneZ: delta.showcasePlaneZ,
    thiefClockSec: delta.thiefClockSec,
    thiefActive: delta.thiefActive,
    players: delta.players,
    feed: delta.feed,
    traffic: prev.traffic.map((t, i) => ({
      ...t,
      z: delta.trafficZ[i] ?? t.z,
      x: delta.trafficX[i] ?? t.x,
      smashedTimer: delta.trafficSmashed[i] ?? t.smashedTimer,
    })),
    props: prev.props.map((pr) => ({
      ...pr,
      z: pr.kind === 'thief' && delta.thiefZ !== undefined ? delta.thiefZ : pr.kind === 'fota' && delta.fotaZ !== undefined ? delta.fotaZ : pr.z,
      smashed: smashedSet.has(pr.id),
    })),
  };
}
