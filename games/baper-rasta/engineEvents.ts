import { getDhakaZoneForZ, wrappedDeltaZ } from './engineInit';
import {
  BaperInput,
  BaperPlayer,
  BaperSnapshot,
  ChaosFeedItem,
  DHAKA_ZONES,
  RoadProp,
  StreetAlertState,
} from './types';

let feedCounter = 50;

export function pushFeed(
  feed: ChaosFeedItem[],
  text: string,
  tone: ChaosFeedItem['tone']
): ChaosFeedItem[] {
  feedCounter += 1;
  return [{ id: feedCounter, text, tone }, ...feed].slice(0, 6);
}

export function buildNavPrompt(destZ: number, playerZ: number): { bn: string; en: string } {
  const dz = wrappedDeltaZ(destZ, playerZ);
  const absDist = Math.round(Math.abs(dz));
  const zone = getDhakaZoneForZ(destZ);
  if (absDist < 28) {
    return {
      bn: `এখনই থামান! ${zone.bn} গন্তব্য এসে গেছে (${absDist}মি)`,
      en: `Stop now! Arrived at ${zone.name} (${absDist}m)`,
    };
  }
  const dirBn = dz < 0 ? 'সোজা এগিয়ে যান' : 'ইউ-টার্ন নিন';
  const dirEn = dz < 0 ? 'Keep straight ahead' : 'Take a U-turn';
  return {
    bn: `${dirBn} · ${zone.bn} (${absDist}মি বাকি)`,
    en: `${dirEn} · ${zone.name} (${absDist}m left)`,
  };
}

export function stepStreetEventsForPlayer(
  p: BaperPlayer,
  inp: BaperInput,
  world: BaperSnapshot,
  props: RoadProp[],
  dt: number,
  addFeed: (text: string, tone: ChaosFeedItem['tone']) => void,
  emitEvent: (type: string, text?: string) => void
): { thiefCaught: boolean } {
  let thiefCaught = false;
  let poleInRange: RoadProp | null = null;
  let bribeInRange: RoadProp | null = null;
  const chargeMul = Math.max(0.5, Math.min(2.5, inp.chargeMul ?? 1));

  // Countdown timers
  if (p.fotaStoppedTimer > 0) p.fotaStoppedTimer = Math.max(0, p.fotaStoppedTimer - dt);
  if (p.sandalAlertTimer > 0) p.sandalAlertTimer = Math.max(0, p.sandalAlertTimer - dt);

  // Active passenger offer & delivery patience
  if (p.carryingPassenger) {
    p.carryingPassenger.patienceSec = Math.max(0, p.carryingPassenger.patienceSec - dt);
    const nav = buildNavPrompt(p.carryingPassenger.destZ, p.z);
    p.carryingPassenger.navPromptBn = nav.bn;
    p.carryingPassenger.navPromptEn = nav.en;
    if (Math.abs(wrappedDeltaZ(p.z, p.carryingPassenger.destZ)) < 18) {
      const earned = p.carryingPassenger.baseFare;
      p.pocketCash += earned;
      p.passengersDelivered += 1;
      p.speechText = `ধন্যবাদ মামা! +৳${earned} ভাড়া`;
      p.speechTimer = 2.5;
      addFeed(`${p.name}: যাত্রী নামিয়ে +৳${earned} পকেট ভাড়া পেল!`, 'fare');
      emitEvent('fare', p.speechText);
      p.carryingPassenger = null;
    } else if (p.carryingPassenger.patienceSec <= 0) {
      p.speechText = 'ধৈর্য শেষ! যাত্রী মাঝপথে নেমে গেছে!';
      p.speechTimer = 2.4;
      p.carryingPassenger = null;
      addFeed(`${p.name}: দেরি করায় যাত্রী রাগ করে নেমে গেল!`, 'mob');
    }
  } else if (p.activeOffer) {
    p.activeOffer.patienceSec = Math.max(0, p.activeOffer.patienceSec - dt);
    if (p.activeOffer.patienceSec <= 0) p.activeOffer = null;
  }

  for (const prop of props) {
    if (prop.smashed) continue;
    const dx = Math.abs(p.x - prop.x);
    const dz = Math.abs(wrappedDeltaZ(p.z, prop.z));

    if (prop.kind === 'pole') {
      if (dx < 5.0 && dz < 5.4) poleInRange = prop;
      continue;
    }
    if (prop.kind === 'bribe_bay') {
      if (dx < 5.4 && dz < 5.6) bribeInRange = prop;
      continue;
    }
    if (prop.kind === 'passenger_bay') {
      if (dx < 5.2 && dz < 5.8 && !p.activeOffer && !p.carryingPassenger && Math.abs(p.speed) < 9.5) {
        const destZone = DHAKA_ZONES[Math.floor((world.elapsed * 3 + p.slot) % DHAKA_ZONES.length)];
        const destZ = destZone.spawnZ;
        const nav = buildNavPrompt(destZ, p.z);
        const archetypes = [
          { label: 'খালাম্মা (বাজারের ব্যাগ)', fare: 150, pat: 46, weight: false, noCrash: false },
          { label: 'অফিস যাত্রী (তাড়া)', fare: 210, pat: 30, weight: false, noCrash: false },
          { label: 'ছাত্র (হাফ ভাড়া)', fare: 60, pat: 48, weight: false, noCrash: false },
          { label: 'সড়ক কমিটি (শর্ত: ০ ধাক্কা)', fare: 360, pat: 44, weight: false, noCrash: true },
          { label: 'ঘুষখোর সাহেব (টাকার বস্তা)', fare: 380, pat: 38, weight: true, noCrash: false },
          { label: 'প্রবাসী ভাই', fare: 280, pat: 52, weight: false, noCrash: false },
        ];
        const arch = archetypes[Math.floor(world.elapsed + p.slot) % archetypes.length];
        p.activeOffer = {
          zoneName: destZone.name,
          zoneBn: destZone.bn,
          destZ,
          baseFare: arch.fare,
          haggled: false,
          patienceSec: arch.pat,
          maxPatienceSec: arch.pat,
          navPromptBn: nav.bn,
          navPromptEn: nav.en,
          archetypeLabel: arch.label,
          speedWeight: arch.weight,
          noCrashBonus: arch.noCrash,
        };
      }
      continue;
    }
    if (prop.kind === 'sergeant') {
      if (world.signalRed && dx < 6.4 && dz < 7.0 && p.sergeantCooldown <= 0 && !p.sergeantStop && p.speed > 7) {
        p.sergeantStop = true;
        p.speed = 0;
        p.speechText = `সিগন্যাল ভাঙছোস! ৳${p.bribeCost} চা-পানি দে!`;
        p.speechTimer = 3.0;
        emitEvent('sergeant', p.speechText);
      }
      continue;
    }
    if (prop.kind === 'signal') continue;

    // Collisions with smashable props and dynamic events
    if (dx < 2.2 && dz < 2.4) {
      if (prop.kind === 'pothole' || prop.kind === 'manhole') {
        prop.smashed = true;
        prop.respawnTimer = 10;
        if (Math.abs(p.speed) > 9) {
          p.speed *= 0.56;
          p.nationalLoss += Math.round(4500 * p.comboMult);
          p.speechText = prop.kind === 'manhole' ? 'ম্যানহোলে চাকা আটকে গেছে!' : 'যাত্রাবাড়ীর গর্তে ধাক্কা!';
          p.speechTimer = 1.9;
          emitEvent('pothole', p.speechText);
        }
      } else if (prop.kind === 'oborodh') {
        prop.smashed = true;
        prop.respawnTimer = 18;
        if (Math.abs(p.speed) >= 11) {
          p.jumpVy = 9.8;
          p.jumpY = 0.25;
          p.nationalLoss += Math.round(4500 * p.comboMult);
          p.comboTimer = 4.2;
          p.comboMult = Math.min(5, p.comboMult + 0.5);
          p.mobAnger = Math.min(100, p.mobAnger + 14);
          p.speechText = 'ঠেলাগাড়ি র‍্যাম্পে উড়ে পার! (+৳৪,৫০০)';
          p.speechTimer = 2.0;
          addFeed(`${p.name}: অবরোধের ঠেলাগাড়িতে উড়ে ব্যানার ছিঁড়ল!`, 'event');
          emitEvent('smash', p.speechText);
        } else {
          p.speed = -5;
          p.stunTimer = 0.8;
          p.speechText = 'অবরোধ! গতি তুলে ভাঙুন বা ঘুরে যান!';
          p.speechTimer = 2.0;
          emitEvent('smash', p.speechText);
        }
      } else if (prop.kind === 'fota') {
        prop.smashed = true;
        prop.respawnTimer = 22;
        if (Math.abs(p.speed) >= 15) {
          p.pocketCash += 150;
          p.nationalLoss += 12000;
          p.speechText = 'ফোতা জাহাঙ্গীরকে সাইজ করে +৳১৫০!';
          p.speechTimer = 2.3;
          addFeed(`${p.name}: ফোতা জাহাঙ্গীরকে ধাক্কা দিয়ে +৳১৫০ বোনাস!`, 'event');
          emitEvent('smash', p.speechText);
        } else {
          const stolen = Math.floor(p.pocketCash * 0.5);
          p.pocketCash = Math.max(0, p.pocketCash - stolen);
          p.speed = 0;
          p.fotaStoppedTimer = 2.5;
          p.speechText = 'আপনার চেহারায় একটা চোর চোর ভাব আছে!';
          p.speechTimer = 2.8;
          addFeed(`ফোতা জাহাঙ্গীর ${p.name}-এর পকেট থেকে ৳${stolen} কেটে নিল!`, 'event');
          emitEvent('sergeant', p.speechText);
        }
      } else if (prop.kind === 'thief' && world.thiefActive) {
        prop.smashed = true;
        prop.respawnTimer = 35;
        thiefCaught = true;
        p.pocketCash += 350;
        p.nationalLoss += 10000;
        p.speechText = 'ছিনতাইকারী ধরা পড়ছে! +৳৩৫০ পকেট!';
        p.speechTimer = 2.8;
        addFeed(`${p.name}: ছিনতাইকারীকে পাকড়াও করে +৳৩৫০ পুরস্কার জিতল!`, 'fare');
        emitEvent('fare', p.speechText);
      } else if (prop.kind === 'tong' || prop.kind === 'cone' || prop.kind === 'pedestrian') {
        prop.smashed = true;
        prop.respawnTimer = prop.kind === 'pedestrian' ? 14 : 11;
        if (prop.kind === 'tong') {
          p.tongSmashed += 1;
          p.nationalLoss += Math.round(8500 * p.comboMult);
          p.mobAnger = Math.min(100, p.mobAnger + 12);
          p.speechText = 'টং দোকান চুরমার!';
          p.speechTimer = 1.6;
          addFeed(`${p.name}: মামার টং দোকান ভেঙে দিল!`, 'chaos');
        } else if (prop.kind === 'cone') {
          p.conesSmashed += 1;
          p.nationalLoss += Math.round(1200 * p.comboMult);
        } else {
          p.publicHitCount += 1;
          p.nationalLoss += Math.round(14000 * p.comboMult);
          p.mobAnger = Math.min(100, p.mobAnger + 22);
          p.speechText = 'অ্যাই রিকশা! পায়ে লাগে রে!';
          p.speechTimer = 1.8;
          addFeed(`${p.name}: পথচারীকে ধাক্কা! পাবলিক ক্ষেপছে!`, 'mob');
        }
        p.comboTimer = 4.2;
        p.comboMult = Math.min(5, p.comboMult + 0.45);
        emitEvent('smash', p.speechText);
      }
    }
  }

  p.nearPoleId = poleInRange ? poleInRange.id : null;
  p.nearBribeBayId = bribeInRange ? bribeInRange.id : null;

  if (poleInRange) {
    p.chargingPoleX = poleInRange.x;
    p.chargingPoleZ = poleInRange.z;
    const isHooking = !!inp.hookCharge || (Math.abs(p.speed) < 3.0 && p.battery < 98);
    if (isHooking) {
      p.isCharging = true;
      const before = p.battery;
      p.battery = Math.min(100, p.battery + 32 * chargeMul * dt);
      p.nationalLoss += Math.round(900 * dt);
      if (before < 45 && p.battery >= 45) emitEvent('charge');
    } else {
      p.isCharging = false;
    }
  } else {
    p.isCharging = false;
  }

  // Angry mob chase + 3-grabber public beating (baperrasta.com rule) + sandal throwing
  p.mobCount = Math.min(18, 4 + Math.floor(p.mobAnger / 8));
  if (p.wrongSideActive && Math.abs(p.speed) > 4) {
    p.mobAnger = Math.min(100, p.mobAnger + 2.8 * dt);
  } else {
    p.mobAnger = Math.max(4, p.mobAnger - 1.6 * dt);
  }
  const chaseSpeed = 12 + (p.mobAnger / 100) * 20;
  p.mobDistance = Math.max(1.5, Math.min(26, p.mobDistance + (Math.abs(p.speed) - chaseSpeed) * dt * 0.45));
  if (p.mobAnger > 35 && p.mobDistance < 4.5 && !p.wrecked) {
    if (inp.boost || Math.abs(inp.turn || 0) > 0.72) {
      p.mobGrabbers = Math.max(0, (p.mobGrabbers ?? 0) - 1.8 * dt);
    } else {
      p.mobGrabbers = Math.min(3.2, (p.mobGrabbers ?? 0) + 0.55 * dt);
    }
    const grabCount = Math.floor(p.mobGrabbers ?? 0);
    if (grabCount >= 3 || (grabCount >= 1 && Math.abs(p.speed) < 1.2 && !p.isCharging)) {
      p.wrecked = true;
      p.wreckReason = 'mob_beating';
      p.wrecks += 1;
      p.speed = 0;
      p.speechText = 'পাবলিক ধরে ধোলাই দিছে! খেলা শেষ!';
      p.speechTimer = 4.0;
      addFeed(`${p.name}: ৩ জন পাবলিক অটো ধরে ধোলাই দিয়ে খেলা শেষ করে দিল!`, 'mob');
      emitEvent('wreck', p.speechText);
    }
  } else {
    p.mobGrabbers = Math.max(0, (p.mobGrabbers ?? 0) - 2.0 * dt);
  }
  if (p.mobAnger > 35 && Math.abs(p.speed) > 4) {
    p.publicChaseMeters += Math.abs(p.speed) * dt;
  }
  if (p.mobAnger >= 55 && p.sandalAlertTimer <= 0 && Math.floor(world.elapsed * 2) % 9 === 0) {
    p.sandalAlertTimer = 2.0;
    emitEvent('sandal', 'অটোর দিকে স্যান্ডেল ছুড়ল ক্ষুব্ধ জনতা!');
  }

  return { thiefCaught };
}

export function computeStreetAlerts(
  world: BaperSnapshot,
  player: BaperPlayer
): StreetAlertState | null {
  let best: StreetAlertState | null = null;
  let bestDist = 95;

  for (const tf of world.traffic) {
    if (tf.smashedTimer > 0) continue;
    const dz = wrappedDeltaZ(tf.z, player.z);
    if (dz < -85 || dz > 12) continue;
    const dist = Math.abs(dz);
    const sameLane = Math.abs(tf.x - player.x) < 4.5;
    if (tf.kind === 'vip' && dist < bestDist) {
      bestDist = dist;
      best = {
        kind: 'vip',
        textBn: `ভিআইপি প্রোটোকল গাড়ি সামনে (${Math.round(dist)}মি)!`,
        textEn: `VIP Convoy ahead (${Math.round(dist)}m)!`,
        distM: Math.round(dist),
        dirArrow: tf.x < player.x - 1.2 ? 'left' : tf.x > player.x + 1.2 ? 'right' : 'center',
      };
    } else if (sameLane && (tf.kind === 'bus' || tf.kind === 'truck') && tf.dir > 0 && dist < 68 && dist < bestDist) {
      bestDist = dist;
      best = {
        kind: 'wrong_way_hazard',
        textBn: `⚠ উল্টো পথে আসছে ${tf.kind === 'bus' ? 'বাস' : 'ট্রাক'}!`,
        textEn: `⚠ Oncoming Wrong-Way ${tf.kind.toUpperCase()}!`,
        distM: Math.round(dist),
        dirArrow: tf.x < player.x - 1 ? 'left' : tf.x > player.x + 1 ? 'right' : 'center',
      };
    }
  }

  for (const pr of world.props) {
    if (pr.smashed) continue;
    if (pr.kind !== 'oborodh' && pr.kind !== 'fota' && pr.kind !== 'thief') continue;
    const dz = wrappedDeltaZ(pr.z, player.z);
    if (dz < -80 || dz > 14) continue;
    const dist = Math.abs(dz);
    if (dist < bestDist) {
      bestDist = dist;
      const dirArrow = pr.x < player.x - 1.2 ? 'left' : pr.x > player.x + 1.2 ? 'right' : 'center';
      if (pr.kind === 'oborodh') {
        best = { kind: 'oborodh', textBn: `সামনে অবরোধ! (${Math.round(dist)}মি)`, textEn: `Road Blockade ahead (${Math.round(dist)}m)`, distM: Math.round(dist), dirArrow };
      } else if (pr.kind === 'fota') {
        best = { kind: 'fota', textBn: `ফোতা জাহাঙ্গীর সামনে (${Math.round(dist)}মি)!`, textEn: `Fota Jahangir ahead (${Math.round(dist)}m)!`, distM: Math.round(dist), dirArrow };
      } else if (world.thiefActive) {
        best = { kind: 'thief', textBn: `ছিনতাইকারী পালাচ্ছে · ধরুন (${Math.round(dist)}মি)`, textEn: `Chase the Thief! +৳350 (${Math.round(dist)}m)`, distM: Math.round(dist), dirArrow };
      }
    }
  }

  return best;
}
