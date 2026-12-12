'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  BadgeDollarSign,
  Check,
  Crown,
  Diamond,
  Gem,
  RotateCcw,
  Shield,
  ShieldAlert,
  Swords,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { soundFx } from '@/lib/audio/soundFx';
import { applyVaultAction, createInitialVaultWorld, stepVaultWorld } from './engine';
import { BluffCard, ResourceCardKind, VaultClientAction, VaultWorldSnapshot } from './types';

interface VaultBluffGameProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  onExitToLobby: () => void;
}

const RESOURCE_OPTIONS: Array<{ kind: ResourceCardKind; label: string; value: number }> = [
  { kind: 'gold', label: 'Gold +10', value: 10 },
  { kind: 'cash', label: 'Cash +20', value: 20 },
  { kind: 'diamond', label: 'Diamond +30', value: 30 },
];

function CardIcon({ card }: { card: BluffCard }) {
  if (card.kind === 'diamond') return <Diamond className="h-5 w-5 text-sky-400" />;
  if (card.kind === 'cash') return <BadgeDollarSign className="h-5 w-5 text-emerald-400" />;
  if (card.kind === 'gold') return <Gem className="h-5 w-5 text-amber-400" />;
  if (card.kind === 'smuggler') return <Crown className="h-5 w-5 text-amber-300" />;
  if (card.kind === 'police') return <Shield className="h-5 w-5 text-sky-300" />;
  if (card.kind === 'raid') return <Swords className="h-5 w-5 text-rose-400" />;
  return <ShieldAlert className="h-5 w-5 text-emerald-300" />;
}

export default function VaultBluffGame({
  controller,
  room,
  localPlayerId,
  isHost,
  onExitToLobby,
}: VaultBluffGameProps) {
  const worldRef = useRef<VaultWorldSnapshot>(createInitialVaultWorld(room.players));
  const [snapshot, setSnapshot] = useState<VaultWorldSnapshot>(() =>
    createInitialVaultWorld(room.players)
  );
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  const [selectedPowerId, setSelectedPowerId] = useState<string | null>(null);
  const [claimAsKind, setClaimAsKind] = useState<ResourceCardKind>('cash');
  const [muted, setMuted] = useState(false);

  const toggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  const tickRef = useRef(0);

  // Host simulation & P2P state sync
  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameState: (_tick, payload) => {
        if (!isHost && payload && typeof payload === 'object') {
          const next = payload as VaultWorldSnapshot;
          worldRef.current = next;
          setSnapshot(next);
        }
      },
      onGameInput: (playerId, payload) => {
        if (!isHost) return;
        const action = payload as VaultClientAction;
        if (!action || typeof action !== 'object') return;
        applyVaultAction(worldRef.current, playerId, action, room.players);
        setSnapshot({ ...worldRef.current });
        tickRef.current += 1;
        controller.broadcastGameState(tickRef.current, worldRef.current);
      },
    });

    if (!isHost) {
      return () => {
        controller.setGamePlayCallbacks({ onGameInput: undefined, onGameState: undefined });
      };
    }

    let last = performance.now();
    let syncAcc = 0;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.15, (now - last) / 1000);
      last = now;

      stepVaultWorld(worldRef.current, dt, room.players);
      setSnapshot({ ...worldRef.current });

      syncAcc += dt;
      if (syncAcc >= 0.14) {
        syncAcc = 0;
        tickRef.current += 1;
        controller.broadcastGameState(tickRef.current, worldRef.current);
      }
    }, 80);

    return () => {
      window.clearInterval(timer);
      controller.setGamePlayCallbacks({ onGameInput: undefined, onGameState: undefined });
    };
  }, [controller, isHost, room.players]);

  const sendAction = (action: VaultClientAction) => {
    if (isHost) {
      applyVaultAction(worldRef.current, localPlayerId, action, room.players);
      setSnapshot({ ...worldRef.current });
      tickRef.current += 1;
      controller.broadcastGameState(tickRef.current, worldRef.current);
    } else {
      controller.sendGameInput(action);
    }
  };

  const me = snapshot.players.find((p) => p.id === localPlayerId) ?? snapshot.players[0];
  const activePlayer = snapshot.players[snapshot.activeTurnIndex];
  const isMyTurn = snapshot.phase === 'CLAIM_TURN' && activePlayer?.id === localPlayerId;
  const inRaidWindow =
    snapshot.phase === 'RAID_WINDOW' &&
    snapshot.activeClaim &&
    snapshot.activeClaim.playerId !== localPlayerId &&
    !snapshot.activeClaim.passedPlayerIds.includes(localPlayerId);

  const myResourceCards = me?.hand.filter((c) => c.group === 'resource') ?? [];
  const myPowerCards = me?.hand.filter((c) => c.group === 'power') ?? [];

  const chosenResCard =
    myResourceCards.find((c) => c.id === selectedResourceId) ?? myResourceCards[0] ?? null;

  const handleSubmitClaim = (asBluffChoice?: ResourceCardKind) => {
    if (!isMyTurn || !chosenResCard) return;
    const finalKind = asBluffChoice ?? claimAsKind;
    const chosenPower = myPowerCards.find(
      (c) =>
        c.id === selectedPowerId && (c.kind === 'smuggler' || c.kind === 'bribe')
    );
    soundFx.playOrb();
    sendAction({
      type: 'SUBMIT_CLAIM',
      resourceCardId: chosenResCard.id,
      claimedKind: finalKind,
      powerCardId: chosenPower?.id ?? null,
    });
    setSelectedResourceId(null);
    setSelectedPowerId(null);
  };

  const handleRaid = () => {
    if (!inRaidWindow) return;
    const raidPower = myPowerCards.find(
      (c) =>
        (c.id === selectedPowerId || !selectedPowerId) &&
        (c.kind === 'raid' || c.kind === 'police')
    );
    soundFx.playHit();
    sendAction({
      type: 'CALL_RAID',
      powerCardId: raidPower?.id ?? null,
    });
    setSelectedPowerId(null);
  };

  const handlePass = () => {
    if (!inRaidWindow) return;
    soundFx.playDash();
    sendAction({ type: 'PASS_RAID' });
  };

  const standings = [...snapshot.players].sort((a, b) => b.score - a.score);

  return (
    <div className="min-h-screen bg-[#091318] text-slate-100 flex flex-col">
      {/* Top Bar Scoreboard */}
      <header className="border-b border-white/10 bg-[#0B171D] px-4 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (isHost) controller.returnToLobby();
                onExitToLobby();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Lobby
            </button>
            <div>
              <h1 className="font-display text-lg font-bold text-white">
                Vault Bluff · Smuggler &amp; Raid
              </h1>
              <p className="text-xs text-slate-400 tabular-nums">
                Round {snapshot.round}/{snapshot.maxRounds} ·{' '}
                {snapshot.phase === 'CLAIM_TURN'
                  ? `${activePlayer?.name}'s Turn`
                  : snapshot.phase === 'RAID_WINDOW'
                  ? `Raid Window ${snapshot.phaseTimer.toFixed(1)}s`
                  : snapshot.phase === 'RESOLUTION'
                  ? 'Settling Vault...'
                  : 'Final Vault Standings'}
              </p>
            </div>
          </div>

          {/* Player Scoreboard Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {snapshot.players.map((p, idx) => {
              const isActive = idx === snapshot.activeTurnIndex && snapshot.phase !== 'GAME_OVER';
              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                    isActive
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/10 bg-[#11222B] text-slate-300'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="max-w-[78px] truncate font-medium">
                    {p.name}
                  </span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    {p.score}
                  </span>
                </div>
              );
            })}
            <button
              type="button"
              onClick={toggleMute}
              aria-label="Toggle Audio"
              className="rounded-lg border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-white/10"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Felt Table + Player Hand */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between gap-4 p-4">
        {/* Center Felt Table */}
        <div className="relative flex flex-1 flex-col items-center justify-center rounded-3xl border-4 border-[#3E2723] bg-[#0F5132] p-6 shadow-2xl">
          <div className="grid w-full max-w-4xl grid-cols-1 gap-5 md:grid-cols-3 items-center">
            {/* Left: Action Feed */}
            <div className="rounded-2xl border border-white/15 bg-black/30 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-amber-300">Table Feed</p>
              <div className="space-y-1.5 text-xs">
                {snapshot.logs.slice(0, 4).map((l) => (
                  <p
                    key={l.id}
                    className={
                      l.tone === 'danger'
                        ? 'text-rose-300'
                        : l.tone === 'success'
                        ? 'text-emerald-300'
                        : l.tone === 'amber'
                        ? 'text-amber-200'
                        : 'text-slate-200'
                    }
                  >
                    {l.text}
                  </p>
                ))}
              </div>
            </div>

            {/* Center: Active Vault Stake / Resolution */}
            <div className="flex flex-col items-center justify-center text-center space-y-3">
              <AnimatePresence mode="wait">
                {snapshot.phase === 'GAME_OVER' ? (
                  <motion.div
                    key="gameover"
                    initial={{ scale: 0.94, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="w-full rounded-2xl border border-amber-400/50 bg-[#0B171D]/95 p-5 space-y-3"
                  >
                    <Crown className="mx-auto h-9 w-9 text-amber-400" />
                    <h2 className="font-display text-2xl font-bold text-white">
                      {standings[0]?.name} Wins
                    </h2>
                    <div className="space-y-1 text-xs">
                      {standings.map((s, i) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between border-b border-white/10 py-1"
                        >
                          <span>
                            #{i + 1} {s.name}
                          </span>
                          <span className="font-mono font-bold text-amber-300 tabular-nums">
                            {s.score} pts
                          </span>
                        </div>
                      ))}
                    </div>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => sendAction({ type: 'PLAY_AGAIN' })}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Play Again
                      </button>
                    )}
                  </motion.div>
                ) : snapshot.activeClaim ? (
                  <motion.div
                    key="claim"
                    initial={{ y: -12, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="w-full rounded-2xl border border-white/25 bg-[#0B171D]/90 p-5 shadow-xl space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-amber-300">
                      {snapshot.activeClaim.playerName} Placed in Vault
                    </p>
                    <p className="font-display text-2xl font-bold text-white">
                      Claims {snapshot.activeClaim.claimedKind.toUpperCase()} (+
                      {snapshot.activeClaim.claimedValue})
                    </p>
                    {snapshot.activeClaim.powerUsed && (
                      <p className="text-xs text-emerald-300">
                        Boosted with {snapshot.activeClaim.powerUsed.toUpperCase()}
                      </p>
                    )}

                    {snapshot.phase === 'RAID_WINDOW' ? (
                      <div className="pt-2 space-y-2">
                        <div className="inline-flex items-center gap-1.5 text-sm font-mono font-bold text-amber-300 tabular-nums">
                          <Timer className="h-4 w-4" />
                          {snapshot.phaseTimer.toFixed(1)}s Raid Window
                        </div>
                        {inRaidWindow && (
                          <div className="flex items-center justify-center gap-2.5 pt-1">
                            <button
                              type="button"
                              onClick={handleRaid}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-400"
                            >
                              <Swords className="h-4 w-4" />
                              Raid / Call Bluff
                            </button>
                            <button
                              type="button"
                              onClick={handlePass}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
                            >
                              <Check className="h-4 w-4" />
                              Pass
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-amber-200">
                        {snapshot.lastOutcome}
                      </p>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="waiting"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="rounded-2xl border border-white/20 bg-black/25 px-6 py-5 space-y-2"
                  >
                    <p className="text-xs text-emerald-200">
                      Round {snapshot.round} of {snapshot.maxRounds}
                    </p>
                    <h2 className="font-display text-2xl font-bold text-white">
                      {isMyTurn
                        ? 'Your Move: Claim Truth or Bluff'
                        : `Waiting for ${activePlayer?.name}...`}
                    </h2>
                    {snapshot.lastOutcome && (
                      <p className="text-xs text-amber-200">{snapshot.lastOutcome}</p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Right: Claim Controls (Active when Your Turn) */}
            <div className="rounded-2xl border border-white/15 bg-black/30 p-3.5 space-y-3">
              <p className="text-xs font-semibold text-white">Declare Vault Claim</p>
              <div className="grid grid-cols-3 gap-1.5">
                {RESOURCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    disabled={!isMyTurn}
                    onClick={() => setClaimAsKind(opt.kind)}
                    className={`rounded-lg px-2 py-2 text-[11px] font-semibold transition-colors ${
                      claimAsKind === opt.kind
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20 disabled:opacity-40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!isMyTurn || !chosenResCard}
                  onClick={() =>
                    handleSubmitClaim(
                      chosenResCard ? (chosenResCard.kind as ResourceCardKind) : 'gold'
                    )
                  }
                  className="flex-1 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                >
                  Play Truth
                </button>
                <button
                  type="button"
                  disabled={!isMyTurn || !chosenResCard}
                  onClick={() => handleSubmitClaim(claimAsKind)}
                  className="flex-1 rounded-xl bg-amber-500 px-3 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                >
                  Play Claim
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Player Hand */}
        <section className="rounded-2xl border border-white/10 bg-[#0E1B22] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">
              Your Hand · Select Resource + Optional Power Card
            </h3>
            <span className="text-xs text-slate-400">
              Power Cards: Smuggler · Police · Raid · Bribe
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {myResourceCards.map((card) => {
              const selected = (selectedResourceId ?? myResourceCards[0]?.id) === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    setSelectedResourceId(card.id);
                    setClaimAsKind(card.kind as ResourceCardKind);
                  }}
                  className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition-all ${
                    selected
                      ? 'border-amber-400 bg-slate-800 shadow-lg -translate-y-1'
                      : 'border-white/15 bg-slate-900 hover:border-white/30'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <CardIcon card={card} />
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                      +{card.value}
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-white">{card.label}</p>
                    <p className="text-[11px] text-slate-400">Resource Card</p>
                  </div>
                </button>
              );
            })}

            {myPowerCards.map((card) => {
              const selected = selectedPowerId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() =>
                    setSelectedPowerId((prev) => (prev === card.id ? null : card.id))
                  }
                  className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition-all ${
                    selected
                      ? 'border-emerald-400 bg-emerald-950/60 shadow-lg -translate-y-1'
                      : 'border-white/15 bg-[#13232D] hover:border-white/30'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <CardIcon card={card} />
                    <span className="text-[10px] font-semibold text-emerald-300">
                      POWER
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-white">{card.label}</p>
                    <p className="text-[11px] text-slate-400">{card.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
