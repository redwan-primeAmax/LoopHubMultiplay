import { PLAYER_PALETTE, PlayerInfo } from '@/lib/p2p/types';
import {
  BluffCard,
  PowerCardKind,
  ResourceCardKind,
  VaultClientAction,
  VaultPlayerState,
  VaultWorldSnapshot,
} from './types';

let cardSeq = 1;
let logSeq = 1;

const RESOURCE_DEFS: Record<ResourceCardKind, { label: string; value: number; subtitle: string }> = {
  gold: { label: 'Gold Bar', value: 10, subtitle: '+10 Vault' },
  cash: { label: 'Cash Stack', value: 20, subtitle: '+20 Vault' },
  diamond: { label: 'Diamond Case', value: 30, subtitle: '+30 Vault' },
};

const POWER_DEFS: Record<PowerCardKind, { label: string; subtitle: string }> = {
  smuggler: { label: 'Smuggler', subtitle: '+10 Bonus if Unraided' },
  police: { label: 'Police', subtitle: 'Free Inspection Raid' },
  raid: { label: 'Raid', subtitle: 'Intercept & Steal Loot' },
  bribe: { label: 'Bribe', subtitle: 'Blocks Raid Penalty' },
};

function makeResourceCard(kind: ResourceCardKind): BluffCard {
  const def = RESOURCE_DEFS[kind];
  return {
    id: `rc-${cardSeq++}`,
    group: 'resource',
    kind,
    label: def.label,
    value: def.value,
    subtitle: def.subtitle,
  };
}

function makePowerCard(kind: PowerCardKind): BluffCard {
  const def = POWER_DEFS[kind];
  return {
    id: `pc-${cardSeq++}`,
    group: 'power',
    kind,
    label: def.label,
    value: 0,
    subtitle: def.subtitle,
  };
}

function dealRoundHand(existingHand: BluffCard[]): BluffCard[] {
  const powerKinds: PowerCardKind[] = ['smuggler', 'police', 'raid', 'bribe'];
  const resKinds: ResourceCardKind[] = ['gold', 'cash', 'diamond'];

  const powers = existingHand.filter((c) => c.group === 'power').slice(0, 3);
  while (powers.length < 3) {
    const pick = powerKinds[Math.floor(Math.random() * powerKinds.length)];
    powers.push(makePowerCard(pick));
  }

  const resources = existingHand.filter((c) => c.group === 'resource').slice(0, 2);
  while (resources.length < 2) {
    const roll = Math.random();
    const rk: ResourceCardKind = roll < 0.45 ? 'gold' : roll < 0.8 ? 'cash' : 'diamond';
    resources.push(makeResourceCard(rk));
  }

  return [...resources, ...powers];
}

function pushLog(
  world: VaultWorldSnapshot,
  text: string,
  tone: 'neutral' | 'success' | 'danger' | 'amber' = 'neutral'
) {
  world.logs = [{ id: logSeq++, text, tone }, ...world.logs].slice(0, 8);
}

export function createInitialVaultWorld(roomPlayers: PlayerInfo[]): VaultWorldSnapshot {
  const players: VaultPlayerState[] = roomPlayers.map((p) => ({
    id: p.id,
    slot: p.slot,
    name: p.name,
    color: p.color,
    isBot: false,
    score: 0,
    hand: dealRoundHand([]),
    successfulBluffs: 0,
    caughtRaids: 0,
    shielded: false,
  }));

  const botNames = ['Rafi Bot', 'Nadia Bot', 'Tariq Bot', 'Zara Bot'];
  while (players.length < 4) {
    const idx = players.length;
    const palette = PLAYER_PALETTE[idx % PLAYER_PALETTE.length];
    players.push({
      id: `bot-vault-${idx + 1}`,
      slot: idx + 1,
      name: botNames[idx % botNames.length],
      color: palette.hex,
      isBot: true,
      score: 0,
      hand: dealRoundHand([]),
      successfulBluffs: 0,
      caughtRaids: 0,
      shielded: false,
    });
  }

  return {
    round: 1,
    maxRounds: 10,
    phase: 'CLAIM_TURN',
    activeTurnIndex: 0,
    phaseTimer: 16,
    players,
    activeClaim: null,
    lastOutcome: 'Round 1 started · 3 Power + 2 Resource cards dealt.',
    potBonus: 0,
    logs: [
      {
        id: logSeq++,
        text: 'Round 1: Select a resource card and declare Honest or Bluff.',
        tone: 'amber',
      },
    ],
    winnerId: null,
  };
}

function resolveCurrentClaim(world: VaultWorldSnapshot, timedOutPass: boolean) {
  const claim = world.activeClaim;
  if (!claim) return;

  const owner = world.players.find((p) => p.id === claim.playerId);
  const raider = claim.raiderId
    ? world.players.find((p) => p.id === claim.raiderId)
    : undefined;

  if (raider && !timedOutPass) {
    // Someone raided!
    if (claim.isBluff) {
      if (claim.powerUsed === 'bribe' && owner) {
        // Bribe halves penalty and blocks full confiscation
        const split = Math.round(claim.claimedValue * 0.5);
        raider.score += split;
        raider.caughtRaids += 1;
        world.lastOutcome = `${raider.name} raided ${owner.name}'s bluff, but Bribe reduced loss (+${split} to Raider).`;
        pushLog(world, world.lastOutcome, 'amber');
      } else {
        const reward = claim.claimedValue + 10 + world.potBonus;
        raider.score += reward;
        raider.caughtRaids += 1;
        if (owner) owner.score = Math.max(0, owner.score - 10);
        world.potBonus = 0;
        world.lastOutcome = `BUSTED! ${raider.name} caught ${claim.playerName} bluffing (+${reward} pts).`;
        pushLog(world, world.lastOutcome, 'danger');
      }
    } else {
      // Honest claim was wrongly raided!
      const ownerGain = claim.claimedValue + 15 + (claim.powerUsed === 'smuggler' ? 10 : 0) + world.potBonus;
      if (owner) owner.score += ownerGain;
      if (claim.raiderPower !== 'police') {
        raider.score = Math.max(0, raider.score - 10);
      }
      world.potBonus = 0;
      world.lastOutcome = `CLEAN RUN! ${claim.playerName} told the truth and beat ${raider.name}'s raid (+${ownerGain} pts).`;
      pushLog(world, world.lastOutcome, 'success');
    }
  } else {
    // Unchallenged claim succeeds!
    const smugglerBonus = claim.powerUsed === 'smuggler' ? 10 : 0;
    const gain = claim.claimedValue + smugglerBonus + world.potBonus;
    if (owner) {
      owner.score += gain;
      if (claim.isBluff) owner.successfulBluffs += 1;
    }
    world.potBonus = 0;
    world.lastOutcome = claim.isBluff
      ? `BLUFF PASSED! ${claim.playerName} slipped ${claim.claimedKind.toUpperCase()} past everyone (+${gain} pts).`
      : `${claim.playerName} banked ${claim.claimedKind.toUpperCase()} safely (+${gain} pts).`;
    pushLog(world, world.lastOutcome, claim.isBluff ? 'amber' : 'success');
  }

  world.phase = 'RESOLUTION';
  world.phaseTimer = 2.4;
}

function advanceTurnOrRound(world: VaultWorldSnapshot) {
  world.activeClaim = null;
  const nextTurn = (world.activeTurnIndex + 1) % world.players.length;
  world.activeTurnIndex = nextTurn;

  if (nextTurn === 0) {
    if (world.round >= world.maxRounds) {
      world.phase = 'GAME_OVER';
      world.phaseTimer = 0;
      const sorted = [...world.players].sort((a, b) => b.score - a.score);
      world.winnerId = sorted[0]?.id ?? null;
      world.lastOutcome = `Heist Complete! ${sorted[0]?.name ?? 'Winner'} takes the Vault Crown with ${sorted[0]?.score ?? 0} pts.`;
      pushLog(world, world.lastOutcome, 'amber');
      return;
    }
    world.round += 1;
    for (const pl of world.players) {
      pl.hand = dealRoundHand(pl.hand);
    }
    pushLog(world, `Round ${world.round}/${world.maxRounds} — Fresh cards dealt!`, 'amber');
  } else {
    // Ensure next active player always has cards
    const curr = world.players[nextTurn];
    if (curr && curr.hand.filter((c) => c.group === 'resource').length === 0) {
      curr.hand = dealRoundHand(curr.hand);
    }
  }

  world.phase = 'CLAIM_TURN';
  world.phaseTimer = 16;
}

export function applyVaultAction(
  world: VaultWorldSnapshot,
  playerId: string,
  action: VaultClientAction,
  roomPlayers: PlayerInfo[]
): void {
  if (action.type === 'PLAY_AGAIN') {
    const fresh = createInitialVaultWorld(roomPlayers);
    Object.assign(world, fresh);
    return;
  }

  const actor = world.players.find((p) => p.id === playerId);
  if (!actor) return;

  if (action.type === 'SUBMIT_CLAIM' && world.phase === 'CLAIM_TURN') {
    const activePlayer = world.players[world.activeTurnIndex];
    if (!activePlayer || activePlayer.id !== playerId) return;

    const resCardIdx = actor.hand.findIndex(
      (c) => c.id === action.resourceCardId && c.group === 'resource'
    );
    const fallbackIdx = resCardIdx >= 0 ? resCardIdx : actor.hand.findIndex((c) => c.group === 'resource');
    if (fallbackIdx < 0) return;
    const [actualCard] = actor.hand.splice(fallbackIdx, 1);

    let powerUsed: PowerCardKind | null = null;
    if (action.powerCardId) {
      const pIdx = actor.hand.findIndex(
        (c) =>
          c.id === action.powerCardId &&
          c.group === 'power' &&
          (c.kind === 'smuggler' || c.kind === 'bribe')
      );
      if (pIdx >= 0) {
        const [pCard] = actor.hand.splice(pIdx, 1);
        powerUsed = pCard.kind as PowerCardKind;
      }
    }

    const claimedDef = RESOURCE_DEFS[action.claimedKind];
    const isBluff = actualCard.kind !== action.claimedKind;

    world.activeClaim = {
      playerId: actor.id,
      playerName: actor.name,
      actualCard,
      claimedKind: action.claimedKind,
      claimedValue: claimedDef.value,
      powerUsed,
      isBluff,
      windowRemaining: 6.0,
      passedPlayerIds: [actor.id],
      raiderId: null,
      raiderName: null,
      raiderPower: null,
    };
    world.phase = 'RAID_WINDOW';
    world.phaseTimer = 6.0;
    const pText = powerUsed ? ` + ${POWER_DEFS[powerUsed].label}` : '';
    pushLog(
      world,
      `${actor.name} claims ${claimedDef.label} (+${claimedDef.value})${pText} — 6s Raid Window!`,
      'neutral'
    );
    return;
  }

  if (action.type === 'CALL_RAID' && world.phase === 'RAID_WINDOW' && world.activeClaim) {
    if (world.activeClaim.playerId === playerId) return;
    if (world.activeClaim.raiderId) return;

    let raiderPower: PowerCardKind | null = null;
    if (action.powerCardId) {
      const pIdx = actor.hand.findIndex(
        (c) =>
          c.id === action.powerCardId &&
          c.group === 'power' &&
          (c.kind === 'raid' || c.kind === 'police')
      );
      if (pIdx >= 0) {
        const [pCard] = actor.hand.splice(pIdx, 1);
        raiderPower = pCard.kind as PowerCardKind;
      }
    }

    world.activeClaim.raiderId = actor.id;
    world.activeClaim.raiderName = actor.name;
    world.activeClaim.raiderPower = raiderPower;
    resolveCurrentClaim(world, false);
    return;
  }

  if (action.type === 'PASS_RAID' && world.phase === 'RAID_WINDOW' && world.activeClaim) {
    if (!world.activeClaim.passedPlayerIds.includes(playerId)) {
      world.activeClaim.passedPlayerIds.push(playerId);
    }
    const nonOwners = world.players.filter((p) => p.id !== world.activeClaim?.playerId);
    const allPassed = nonOwners.every((p) =>
      world.activeClaim?.passedPlayerIds.includes(p.id)
    );
    if (allPassed) {
      resolveCurrentClaim(world, true);
    }
  }
}

export function stepVaultWorld(
  world: VaultWorldSnapshot,
  dt: number,
  roomPlayers: PlayerInfo[]
): void {
  if (world.phase === 'GAME_OVER') return;

  world.phaseTimer = Math.max(0, world.phaseTimer - dt);

  if (world.phase === 'CLAIM_TURN') {
    const activePlayer = world.players[world.activeTurnIndex];
    // Bot makes a claim smoothly after ~1.3s
    if (activePlayer?.isBot && world.phaseTimer < 14.7) {
      const resCards = activePlayer.hand.filter((c) => c.group === 'resource');
      if (resCards.length > 0) {
        const chosen = resCards[Math.floor(Math.random() * resCards.length)];
        const bluffChance = chosen.kind === 'gold' ? 0.45 : 0.2;
        const claimedKind: ResourceCardKind =
          Math.random() < bluffChance ? 'diamond' : (chosen.kind as ResourceCardKind);
        const smugOrBribe = activePlayer.hand.find(
          (c) => c.group === 'power' && (c.kind === 'smuggler' || c.kind === 'bribe')
        );
        applyVaultAction(
          world,
          activePlayer.id,
          {
            type: 'SUBMIT_CLAIM',
            resourceCardId: chosen.id,
            claimedKind,
            powerCardId: Math.random() < 0.45 && smugOrBribe ? smugOrBribe.id : null,
          },
          roomPlayers
        );
      }
      return;
    }

    // Timeout auto-claim for AFK human
    if (world.phaseTimer <= 0 && activePlayer) {
      const res = activePlayer.hand.find((c) => c.group === 'resource');
      if (res) {
        applyVaultAction(
          world,
          activePlayer.id,
          {
            type: 'SUBMIT_CLAIM',
            resourceCardId: res.id,
            claimedKind: res.kind as ResourceCardKind,
          },
          roomPlayers
        );
      } else {
        advanceTurnOrRound(world);
      }
    }
    return;
  }

  if (world.phase === 'RAID_WINDOW' && world.activeClaim) {
    world.activeClaim.windowRemaining = world.phaseTimer;

    // Bots decide whether to Raid or Pass once window passes 4.4s remaining
    if (world.phaseTimer <= 4.4) {
      for (const p of world.players) {
        if (!p.isBot || p.id === world.activeClaim.playerId) continue;
        if (world.activeClaim.passedPlayerIds.includes(p.id)) continue;

        const raidCard = p.hand.find(
          (c) => c.group === 'power' && (c.kind === 'raid' || c.kind === 'police')
        );
        const suspicion =
          world.activeClaim.claimedKind === 'diamond' ? 0.34 : 0.16;
        if (raidCard && Math.random() < suspicion) {
          applyVaultAction(
            world,
            p.id,
            { type: 'CALL_RAID', powerCardId: raidCard.id },
            roomPlayers
          );
          return;
        }
        applyVaultAction(world, p.id, { type: 'PASS_RAID' }, roomPlayers);
      }
    }

    if (world.phaseTimer <= 0) {
      resolveCurrentClaim(world, true);
    }
    return;
  }

  if (world.phase === 'RESOLUTION' && world.phaseTimer <= 0) {
    advanceTurnOrRound(world);
  }
}
