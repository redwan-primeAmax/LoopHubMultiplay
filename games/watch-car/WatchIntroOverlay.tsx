'use client';

import React from 'react';
import { AlertTriangle, FastForward, Zap } from 'lucide-react';
import { WatchBattleSnapshot } from './types';

interface WatchIntroOverlayProps {
  snapshot: WatchBattleSnapshot;
  onSkipIntro: () => void;
}

export function WatchIntroOverlay({ snapshot, onSkipIntro }: WatchIntroOverlayProps) {
  const { phase, introTimer, countdown, player, rival } = snapshot;

  if (phase === 'intro') {
    const elapsed = 4.5 - introTimer;
    const title =
      elapsed < 1.5
        ? `${player.name} — BATTLE MODE ON!`
        : elapsed < 3.0
        ? `${rival.name} — RIVAL ENTRY!`
        : `${player.name} VS ${rival.name}`;
    const sub =
      elapsed < 1.5
        ? 'হিরোজ কাপ এরিনায় প্রবেশ...'
        : elapsed < 3.0
        ? 'প্রতিপক্ষ মাঠে নামছে...'
        : 'রাউন্ড ১ শুরু হতে যাচ্ছে!';

    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-end pb-8">
        <div className="rounded-2xl border border-sky-400/50 bg-slate-950/85 px-6 py-3 text-center shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-widest text-amber-300">
            <Zap className="h-3.5 w-3.5" /> Battle League Intro
          </div>
          <div className="mt-1 text-lg font-black tracking-wide text-white sm:text-xl">{title}</div>
          <div className="text-[11px] font-semibold text-sky-300">{sub}</div>
        </div>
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
