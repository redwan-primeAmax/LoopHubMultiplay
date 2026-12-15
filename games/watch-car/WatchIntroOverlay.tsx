'use client';

import React from 'react';
import { AlertTriangle, FastForward, Shield, Zap } from 'lucide-react';
import { WATCH_CARS } from './constants';
import { WatchBattleSnapshot } from './types';

interface WatchIntroOverlayProps {
  snapshot: WatchBattleSnapshot;
  onSkipIntro: () => void;
}

function getSpeedPct(speedBonus: number): number {
  return Math.max(40, Math.min(100, Math.round((speedBonus - 0.9) * 500)));
}

function getArmorPct(armorFactor: number): number {
  return Math.max(40, Math.min(100, Math.round((1.12 - armorFactor) * 500)));
}

export function WatchIntroOverlay({ snapshot, onSkipIntro }: WatchIntroOverlayProps) {
  const { phase, introTimer, countdown, player, rival, playerCarId, rivalCarId } = snapshot;

  if (phase === 'intro') {
    const elapsed = 6.0 - introTimer;
    const pCar = WATCH_CARS[playerCarId];
    const rCar = WATCH_CARS[rivalCarId];
    const showVsCard = elapsed >= 4.5;

    const title =
      elapsed < 1.4
        ? 'হিরোজ কাপ — ওয়াচ কার ব্যাটল লিগ!'
        : elapsed < 3.0
        ? `${player.name} — BATTLE MODE ON!`
        : `${rival.name} — RIVAL ENTRY!`;
    const sub =
      elapsed < 1.4
        ? 'স্টেডিয়াম ফ্লাইওভার ও ম্যাচ প্রিভিউ...'
        : elapsed < 3.0
        ? 'ব্লু গেট থেকে প্লেয়ার এন্ট্রি...'
        : 'রেড গেট থেকে রাইভাল এন্ট্রি...';

    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-end px-3 pb-6 sm:pb-8">
        {showVsCard ? (
          <div className="w-full max-w-xl rounded-2xl border border-amber-400/50 bg-slate-950/90 p-3 shadow-2xl backdrop-blur-md sm:p-4">
            <div className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
              <Zap className="h-3.5 w-3.5" /> Jumbotron VS Spec Face-Off
            </div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 sm:gap-4">
              <div className="rounded-xl border border-sky-400/40 bg-sky-950/40 p-2.5 text-left">
                <div className="text-sm font-black text-white sm:text-base">{pCar.nameBn}</div>
                <div className="text-[10px] font-semibold text-sky-300">{pCar.elementBn}</div>
                <div className="mt-1.5 text-[11px] font-bold text-slate-200">HP: {pCar.maxHp}</div>
                <div className="mt-1.5 space-y-1 text-[10px] text-slate-300">
                  <div>
                    <div className="flex justify-between">
                      <span>স্পিড</span>
                      <span>{getSpeedPct(pCar.speedBonus)}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full rounded-full bg-sky-400" style={{ width: `${getSpeedPct(pCar.speedBonus)}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span className="flex items-center gap-0.5"><Shield className="h-2.5 w-2.5" /> আর্মার</span>
                      <span>{getArmorPct(pCar.armorFactor)}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full rounded-full bg-emerald-400" style={{ width: `${getArmorPct(pCar.armorFactor)}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-400 bg-gradient-to-br from-amber-500 to-rose-600 text-sm font-black italic text-white shadow-lg sm:h-12 sm:w-12 sm:text-base">
                VS
              </div>

              <div className="rounded-xl border border-rose-400/40 bg-rose-950/40 p-2.5 text-right">
                <div className="text-sm font-black text-white sm:text-base">{rCar.nameBn}</div>
                <div className="text-[10px] font-semibold text-rose-300">{rCar.elementBn}</div>
                <div className="mt-1.5 text-[11px] font-bold text-slate-200">HP: {rCar.maxHp}</div>
                <div className="mt-1.5 space-y-1 text-[10px] text-slate-300">
                  <div>
                    <div className="flex justify-between">
                      <span>{getSpeedPct(rCar.speedBonus)}%</span>
                      <span>স্পিড</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="ml-auto h-full rounded-full bg-rose-400" style={{ width: `${getSpeedPct(rCar.speedBonus)}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span>{getArmorPct(rCar.armorFactor)}%</span>
                      <span className="flex items-center gap-0.5">আর্মার <Shield className="h-2.5 w-2.5" /></span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="ml-auto h-full rounded-full bg-amber-400" style={{ width: `${getArmorPct(rCar.armorFactor)}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-sky-400/50 bg-slate-950/85 px-6 py-3 text-center shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-widest text-amber-300">
              <Zap className="h-3.5 w-3.5" /> Battle League Intro
            </div>
            <div className="mt-1 text-lg font-black tracking-wide text-white sm:text-xl">{title}</div>
            <div className="text-[11px] font-semibold text-sky-300">{sub}</div>
          </div>
        )}

        <button
          type="button"
          onClick={onSkipIntro}
          className="pointer-events-auto mt-2.5 flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/80 px-3.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
        >
          <FastForward className="h-3.5 w-3.5" /> স্কিপ ইন্ট্রো
        </button>
      </div>
    );
  }

  if (phase === 'countdown') {
    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
        <div className="rounded-3xl border border-sky-400/40 bg-slate-950/80 px-8 py-4 text-center backdrop-blur-md">
          <div className="text-xs font-bold uppercase tracking-widest text-sky-300">
            {player.name} বনাম {rival.name}
          </div>
          <div className="mt-1 text-5xl font-black tabular-nums text-white">
            {Math.max(1, Math.ceil(countdown))}
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'fighting' && (rival.railgunCharge > 0 || rival.dragonTimer > 0)) {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-24 z-20 flex justify-center">
        <div className="flex animate-pulse items-center gap-1.5 rounded-full border border-rose-400 bg-rose-600/90 px-4 py-1 text-xs font-extrabold text-white shadow-lg">
          <AlertTriangle className="h-4 w-4" />
          সতর্কতা! হেভি অ্যাটাক — ডজ (Q/E) বা শিল্ড (R/F) চাপুন!
        </div>
      </div>
    );
  }

  return null;
}
