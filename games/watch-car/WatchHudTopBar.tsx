'use client';

import React from 'react';
import { ArrowLeft, Flame, Gamepad2, HelpCircle, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import { WatchBattleSnapshot, WatchControlMode } from './types';

interface WatchHudTopBarProps {
  snapshot: WatchBattleSnapshot;
  controlMode: WatchControlMode;
  muted: boolean;
  onExitToLobby: () => void;
  onToggleControlMode: () => void;
  onToggleGuide: (open: boolean) => void;
  onToggleMute: () => void;
  rivalLabel?: string;
}

export function WatchHudTopBar({
  snapshot,
  controlMode,
  muted,
  onExitToLobby,
  onToggleControlMode,
  onToggleGuide,
  onToggleMute,
  rivalLabel,
}: WatchHudTopBarProps) {
  const { player, rival, round, playerRounds, rivalRounds, timeRemaining } = snapshot;

  return (
    <div className="pointer-events-auto flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
      {/* Player Gauges: HP, Energy, Heat, Power Coin */}
      <div className="w-[38%] max-w-[245px] rounded-xl border border-sky-400/30 bg-slate-950/78 p-2 backdrop-blur-md">
        <div className="flex items-center justify-between text-[11px] font-bold text-sky-200">
          <span className="truncate">{player.name}</span>
          <span className="tabular-nums text-sky-300">{Math.ceil(player.hp)}</span>
        </div>
        <div className="relative mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-800/95 ring-1 ring-white/10">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-amber-300/80 transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(0, (player.hp / player.maxHp) * 100)}%` }}
          />
          <div
            className="relative h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-sky-200 transition-[width] duration-100"
            style={{ width: `${Math.max(0, (player.hp / player.maxHp) * 100)}%` }}
          />
        </div>
        {/* Energy Gauge */}
        <div className="mt-1.5 flex items-center gap-1.5">
          <Zap className="h-3 w-3 shrink-0 text-cyan-400" />
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full rounded-full bg-cyan-400 transition-[width] duration-100" style={{ width: `${Math.min(100, player.energy)}%` }} />
          </div>
          <span className="text-[10px] font-bold tabular-nums text-cyan-300">{Math.floor(player.energy)}</span>
        </div>
        {/* Power Coin + Core Heat */}
        <div className="mt-1 grid grid-cols-2 gap-2">
          <div className="flex items-center gap-1">
            <Sparkles className={`h-3 w-3 shrink-0 ${player.powerCoin >= 100 ? 'animate-pulse text-amber-300' : 'text-amber-400/70'}`} />
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.min(100, player.powerCoin)}%` }} />
            </div>
            <span className="text-[9px] font-bold tabular-nums text-amber-300">{Math.floor(player.powerCoin)}%</span>
          </div>
          <div className="flex items-center gap-1">
            <Flame className={`h-3 w-3 shrink-0 ${player.overheatedTimer > 0 ? 'animate-pulse text-rose-400' : 'text-orange-400/70'}`} />
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full ${player.overheatedTimer > 0 ? 'bg-rose-500' : player.weaponHeat >= 70 ? 'bg-amber-500' : 'bg-orange-400'}`}
                style={{ width: `${Math.min(100, player.weaponHeat)}%` }}
              />
            </div>
            <span className="text-[9px] font-bold tabular-nums text-orange-300">{player.overheatedTimer > 0 ? 'HOT' : `${Math.floor(player.weaponHeat)}%`}</span>
          </div>
        </div>
      </div>

      {/* Center Round & Timer */}
      <div className="mt-9 flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/85 px-3 py-1 text-xs font-extrabold text-white shadow backdrop-blur-md">
          <span className="text-sky-300">●{playerRounds}</span>
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-amber-300">R{round}</span>
          <span className="tabular-nums">{Math.ceil(timeRemaining)}s</span>
          <span className="text-rose-400">{rivalRounds}●</span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={onExitToLobby} title="লবি" aria-label="লবিতে ফিরুন" className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-950/75 text-slate-200 hover:bg-slate-800">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleControlMode}
            aria-label="কন্ট্রোল মোড পরিবর্তন"
            className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold ${
              controlMode === 'watch' ? 'border-sky-400/50 bg-sky-500/20 text-sky-200' : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{controlMode === 'watch' ? 'ওয়াচ মোড' : 'ডাইরেক্ট'}</span>
          </button>
          <button type="button" onClick={() => onToggleGuide(true)} title="কন্ট্রোল গাইড" aria-label="কন্ট্রোল গাইড" className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-950/75 text-sky-300 hover:bg-slate-800">
            <HelpCircle className="h-4 w-4" />
          </button>
          <button type="button" onClick={onToggleMute} title="সাউন্ড" aria-label="সাউন্ড টগল" className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-950/75 text-slate-200 hover:bg-slate-800">
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Rival Gauges */}
      <div className="w-[38%] max-w-[245px] rounded-xl border border-rose-500/30 bg-slate-950/78 p-2 text-right backdrop-blur-md">
        <div className="flex items-center justify-between text-[11px] font-bold text-rose-200">
          <span className="tabular-nums text-rose-300">{Math.ceil(rival.hp)}</span>
          <span className="truncate">{rivalLabel ?? `${rival.name} (AI)`}</span>
        </div>
        <div className="relative mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-800/95 ring-1 ring-white/10">
          <div
            className="absolute inset-y-0 right-0 rounded-full bg-amber-300/80 transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(0, (rival.hp / rival.maxHp) * 100)}%` }}
          />
          <div
            className="relative ml-auto h-full rounded-full bg-gradient-to-l from-rose-500 via-orange-400 to-amber-300 transition-[width] duration-100"
            style={{ width: `${Math.max(0, (rival.hp / rival.maxHp) * 100)}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-end gap-2 text-[10px] text-rose-300/80">
          <span className="tabular-nums">EN {Math.floor(rival.energy)}</span>
          <span className="tabular-nums text-amber-300">COIN {Math.floor(rival.powerCoin)}%</span>
        </div>
      </div>
    </div>
  );
}
