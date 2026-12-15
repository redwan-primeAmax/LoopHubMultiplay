'use client';

import React from 'react';
import {
  Car,
  Cpu,
  Crosshair,
  Flame,
  Gamepad2,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Wind,
  Zap,
} from 'lucide-react';
import { QUALITY_CONFIG, WATCH_CARS, WATCH_CAR_LIST, WATCH_SKILLS } from './constants';
import { QualityPreset, SkillId, WatchBattleSnapshot, WatchCarId, WatchControlMode } from './types';
import { WatchCarPreview } from './WatchCarPreview';

export function WatchSkillIcon({ id, className }: { id: SkillId; className?: string }) {
  switch (id) {
    case 'laser':
      return <Crosshair className={className} />;
    case 'pulse':
      return <Zap className={className} />;
    case 'booster':
      return <Wind className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'railgun':
      return <Flame className={className} />;
    case 'dragon':
      return <Sparkles className={className} />;
  }
}

interface WatchGuideModalProps {
  phase: WatchBattleSnapshot['phase'];
  selectedCarId: WatchCarId;
  controlMode: WatchControlMode;
  quality: QualityPreset;
  onSelectCar: (id: WatchCarId) => void;
  onStartBattle: () => void;
  onClose: () => void;
  onToggleControlMode: () => void;
  onChangeQuality: (q: QualityPreset) => void;
}

export function WatchGuideModal({
  phase,
  selectedCarId,
  controlMode,
  quality,
  onSelectCar,
  onStartBattle,
  onClose,
  onToggleControlMode,
  onChangeQuality,
}: WatchGuideModalProps) {
  const activeProfile = WATCH_CARS[selectedCarId];

  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-2.5 backdrop-blur-md">
      <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-sky-400/35 bg-slate-900/95 p-3.5 text-slate-100 shadow-2xl sm:p-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div>
            <h2 className="text-sm font-extrabold text-sky-300 sm:text-base">
              ওয়াচ কার: ব্যাটল লিগ (v0.2.0)
            </h2>
            <p className="text-[11px] text-slate-400">
              গাড়ি ঘুরিয়ে দেখে পছন্দ করুন · এআই র‍্যান্ডম প্রতিপক্ষ নেবে
            </p>
          </div>
          {phase !== 'guide' && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-300 hover:bg-slate-700"
            >
              বন্ধ করুন
            </button>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            {phase === 'guide' && <WatchCarPreview carId={selectedCarId} />}
            <div className="mt-2.5 rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-sky-300">
                <Car className="h-3.5 w-3.5" /> গাড়ি নির্বাচন (৩টি ওয়াচ কার)
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {WATCH_CAR_LIST.map((car) => {
                  const selected = car.id === selectedCarId;
                  return (
                    <button
                      key={car.id}
                      type="button"
                      onClick={() => onSelectCar(car.id)}
                      className={`rounded-xl border p-2 text-left transition ${
                        selected
                          ? 'border-sky-400 bg-sky-500/20 shadow-md'
                          : 'border-white/10 bg-slate-900/80 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: car.accentHex }} />
                        <span className="text-xs font-extrabold text-white">{car.nameBn}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-300">{car.elementBn}</div>
                      <div className="mt-0.5 text-[10px] font-bold text-slate-400">HP {car.maxHp}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-sky-300">
                  <Gamepad2 className="h-3.5 w-3.5" /> কন্ট্রোল মোড
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    onClick={() => controlMode !== 'direct' && onToggleControlMode()}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-bold ${
                      controlMode === 'direct' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    ডাইরেক্ট ড্রাইভ
                  </button>
                  <button
                    type="button"
                    onClick={() => controlMode !== 'watch' && onToggleControlMode()}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-bold ${
                      controlMode === 'watch' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    ওয়াচ কমান্ড
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Cpu className="h-3.5 w-3.5" /> গ্রাফিক্স
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {(['low', 'balanced', 'high'] as QualityPreset[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onChangeQuality(q)}
                      className={`rounded-lg px-1.5 py-1 text-[10px] font-bold ${
                        quality === q ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {QUALITY_CONFIG[q].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5 text-xs">
              <div className="mb-1.5 font-bold text-white">{activeProfile.nameBn}-এর পাওয়ার ও কন্ট্রোল:</div>
              <div className="grid grid-cols-2 gap-1.5">
                {WATCH_SKILLS.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-white/5 bg-slate-900 px-2 py-1"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <WatchSkillIcon id={s.id} className="h-3 w-3 shrink-0 text-sky-300" />
                      <span className="truncate text-[10px] font-semibold text-slate-200">
                        {activeProfile.skills[s.id].nameBn}
                      </span>
                    </div>
                    <span className="ml-1 shrink-0 rounded bg-slate-800 px-1 py-0.5 text-[9px] font-bold text-sky-300">
                      {s.keyHint}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={phase === 'guide' ? onStartBattle : onClose}
              className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:brightness-110 active:scale-[0.99]"
            >
              {phase === 'guide' ? 'ব্যাটল শুরু করুন' : 'খেলায় ফিরে যান'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WatchResultModal({
  phase,
  playerName,
  rivalName,
  playerHp,
  rivalHp,
  onPlayAgain,
  onExitToLobby,
}: {
  phase: 'victory' | 'defeat';
  playerName: string;
  rivalName: string;
  playerHp: number;
  rivalHp: number;
  onPlayAgain: () => void;
  onExitToLobby: () => void;
}) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-5 text-center shadow-2xl">
        <Trophy
          className={`mx-auto h-11 w-11 ${phase === 'victory' ? 'text-amber-400' : 'text-rose-400'}`}
        />
        <h3 className="mt-2 text-xl font-black text-white">
          {phase === 'victory' ? `${playerName} বিজয়ী!` : `${rivalName} জয়ী হয়েছে!`}
        </h3>
        <p className="mt-1 text-xs text-slate-300">
          অবশিষ্ট HP: {playerName} {Math.ceil(playerHp)} · {rivalName} {Math.ceil(rivalHp)}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
          >
            <RotateCcw className="h-4 w-4" /> আবার খেলুন
          </button>
          <button
            type="button"
            onClick={onExitToLobby}
            className="rounded-xl border border-white/15 bg-slate-800 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            লবিতে ফিরুন
          </button>
        </div>
      </div>
    </div>
  );
}
