'use client';

import React from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Crosshair,
  Flame,
  Gamepad2,
  HelpCircle,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { VirtualJoystick, JoystickVector } from '@/components/VirtualGamepad';
import { QUALITY_CONFIG, WATCH_SKILLS } from './constants';
import { QualityPreset, SkillId, WatchBattleSnapshot, WatchControlMode } from './types';

interface WatchHudOverlayProps {
  snapshot: WatchBattleSnapshot;
  controlMode: WatchControlMode;
  quality: QualityPreset;
  muted: boolean;
  guideOpen: boolean;
  onStartBattle: () => void;
  onToggleGuide: (open: boolean) => void;
  onToggleControlMode: () => void;
  onChangeQuality: (q: QualityPreset) => void;
  onToggleMute: () => void;
  onExitToLobby: () => void;
  onTriggerSkill: (skill: SkillId) => void;
  onDodge: (dir: -1 | 1) => void;
  onJoystickMove: (vec: JoystickVector) => void;
  onPlayAgain: () => void;
}

function SkillIcon({ id, className }: { id: SkillId; className?: string }) {
  switch (id) {
    case 'laser':
      return <Crosshair className={className} />;
    case 'pulse':
      return <Zap className={className} />;
    case 'booster':
      return <Wind className={className} />;
    case 'railgun':
      return <Flame className={className} />;
    case 'dragon':
      return <Sparkles className={className} />;
  }
}

export default function WatchHudOverlay({
  snapshot,
  controlMode,
  quality,
  muted,
  guideOpen,
  onStartBattle,
  onToggleGuide,
  onToggleControlMode,
  onChangeQuality,
  onToggleMute,
  onExitToLobby,
  onTriggerSkill,
  onDodge,
  onJoystickMove,
  onPlayAgain,
}: WatchHudOverlayProps) {
  const { player, rival, phase, countdown, timeRemaining, lastSkillBanner } = snapshot;
  const showGuide = phase === 'guide' || guideOpen;

  return (
    <div className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      {/* Top Bar: Compact HP Bars, Power Coin Gauge, Timer & Icon Controls */}
      <div className="pointer-events-auto flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
        {/* Player (Bluewill) Status */}
        <div className="w-[36%] max-w-[230px] rounded-xl border border-sky-400/30 bg-slate-950/75 p-2 backdrop-blur-md">
          <div className="flex items-center justify-between text-[11px] font-bold text-sky-200">
            <span className="truncate">ব্লুউইল</span>
            <span className="tabular-nums text-sky-300">{Math.ceil(player.hp)}</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-[width] duration-150"
              style={{ width: `${Math.max(0, (player.hp / player.maxHp) * 100)}%` }}
            />
          </div>
          {/* Power Coin Gauge */}
          <div className="mt-1.5 flex items-center gap-1.5">
            <Sparkles
              className={`h-3 w-3 shrink-0 ${
                player.powerCoin >= 100 ? 'animate-pulse text-amber-300' : 'text-amber-400/70'
              }`}
            />
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-[width] duration-150 ${
                  player.powerCoin >= 100
                    ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-cyan-300'
                    : 'bg-amber-400'
                }`}
                style={{ width: `${Math.min(100, player.powerCoin)}%` }}
              />
            </div>
            <span className="text-[10px] font-bold tabular-nums text-amber-300">
              {Math.floor(player.powerCoin)}%
            </span>
          </div>
        </div>

        {/* Center Timer + Quick Icon Toolbar */}
        <div className="mt-9 flex flex-col items-center gap-1.5">
          <div className="rounded-full border border-white/15 bg-slate-950/80 px-3.5 py-1 text-sm font-extrabold tabular-nums text-white shadow backdrop-blur-md">
            {Math.ceil(timeRemaining)}s
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onExitToLobby}
              title="লবি"
              aria-label="লবিতে ফিরুন"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-950/75 text-slate-200 hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleControlMode}
              title={controlMode === 'watch' ? 'Watch Mode' : 'Direct Mode'}
              aria-label="কন্ট্রোল মোড পরিবর্তন"
              className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold ${
                controlMode === 'watch'
                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                  : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {controlMode === 'watch' ? 'ওয়াচ মোড' : 'ডাইরেক্ট'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onToggleGuide(true)}
              title="কন্ট্রোল গাইড"
              aria-label="কন্ট্রোল গাইড"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-950/75 text-sky-300 hover:bg-slate-800"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title="সাউন্ড"
              aria-label="সাউন্ড টগল"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-950/75 text-slate-200 hover:bg-slate-800"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Rival (Blood) Status */}
        <div className="w-[36%] max-w-[230px] rounded-xl border border-rose-500/30 bg-slate-950/75 p-2 text-right backdrop-blur-md">
          <div className="flex items-center justify-between text-[11px] font-bold text-rose-200">
            <span className="tabular-nums text-rose-300">{Math.ceil(rival.hp)}</span>
            <span className="truncate">ব্লাড (AI)</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="ml-auto h-full rounded-full bg-gradient-to-l from-rose-500 to-orange-400 transition-[width] duration-150"
              style={{ width: `${Math.max(0, (rival.hp / rival.maxHp) * 100)}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-rose-300/80">
            <Shield className="h-3 w-3" />
            <span className="tabular-nums">{Math.floor(rival.powerCoin)}%</span>
          </div>
        </div>
      </div>

      {/* Skill Activation Banner */}
      {lastSkillBanner && phase === 'fighting' && (
        <div className="pointer-events-none flex justify-center">
          <div
            className="animate-bounce rounded-full border border-white/20 bg-slate-950/85 px-4 py-1 text-xs font-extrabold tracking-wide shadow-lg backdrop-blur"
            style={{ color: lastSkillBanner.color }}
          >
            {lastSkillBanner.label}
          </div>
        </div>
      )}

      {/* Countdown Overlay */}
      {phase === 'countdown' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="rounded-3xl border border-sky-400/40 bg-slate-950/80 px-8 py-4 text-center backdrop-blur-md">
            <div className="text-xs font-bold uppercase tracking-widest text-sky-300">
              পাওয়ার ব্যাটল শুরু হচ্ছে
            </div>
            <div className="mt-1 text-5xl font-black tabular-nums text-white">
              {Math.max(1, Math.ceil(countdown))}
            </div>
          </div>
        </div>
      )}

      {/* Active Battle Touch / Watch-Dial Controls */}
      {phase === 'fighting' && !showGuide && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-3 sm:p-4">
          {/* Bottom-Left: Direct Joystick OR Watch Dodge L/R */}
          <div className="pointer-events-auto" style={{ touchAction: 'none' }}>
            {controlMode === 'direct' ? (
              <VirtualJoystick onChange={onJoystickMove} label="ড্রাইভ" />
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onDodge(-1);
                  }}
                  aria-label="বামে ডজ"
                  className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-sky-400/40 bg-slate-950/75 text-sky-200 active:scale-95"
                >
                  <ChevronLeft className="h-6 w-6" />
                  <span className="text-[9px] font-bold text-sky-400">Q</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onDodge(1);
                  }}
                  aria-label="ডানে ডজ"
                  className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-sky-400/40 bg-slate-950/75 text-sky-200 active:scale-95"
                >
                  <ChevronRight className="h-6 w-6" />
                  <span className="text-[9px] font-bold text-sky-400">E</span>
                </button>
              </div>
            )}
          </div>

          {/* Bottom-Right: SVG Watch-Dial Skill Buttons (Zero Text Clutter) */}
          <div
            className="pointer-events-auto flex flex-wrap justify-end gap-2 max-w-[260px] sm:max-w-none"
            style={{ touchAction: 'none' }}
          >
            {WATCH_SKILLS.map((skill, idx) => {
              const cd = player.cooldowns[skill.id];
              const isDragon = skill.id === 'dragon';
              const ready = isDragon ? player.powerCoin >= 100 : cd <= 0;
              const pct = isDragon
                ? Math.min(100, player.powerCoin)
                : cd <= 0
                ? 100
                : Math.max(0, 100 - (cd / skill.cooldown) * 100);

              return (
                <button
                  key={skill.id}
                  type="button"
                  disabled={!ready}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    if (ready) onTriggerSkill(skill.id);
                  }}
                  title={`${skill.nameBn} (${skill.keyHint})`}
                  aria-label={skill.nameBn}
                  className={`relative flex h-13 w-13 sm:h-14 sm:w-14 flex-col items-center justify-center overflow-hidden rounded-2xl border transition active:scale-95 ${
                    ready
                      ? isDragon
                        ? 'border-amber-300 bg-amber-500/25 text-amber-200 shadow-[0_0_18px_rgba(250,204,21,0.45)]'
                        : 'border-sky-400/55 bg-slate-950/80 text-sky-200 shadow-md'
                      : 'border-white/10 bg-slate-950/60 text-slate-500'
                  }`}
                >
                  {/* Fill level indicator */}
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 bg-sky-400/15"
                    style={{ height: `${pct}%` }}
                  />
                  <SkillIcon id={skill.id} className="relative z-10 h-5 w-5" />
                  <span className="relative z-10 mt-0.5 text-[9px] font-bold tabular-nums opacity-80">
                    {cd > 0 && !isDragon ? `${cd.toFixed(1)}` : idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Pre-Match Control Guide & Quality Modal */}
      {showGuide && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-sky-400/35 bg-slate-900/95 p-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <h2 className="text-base font-extrabold text-sky-300">
                  ওয়াচ কার: ব্যাটল লিগ (v0.2.0)
                </h2>
                <p className="text-[11px] text-slate-400">
                  ব্লুউইল বনাম ব্লাড · কন্ট্রোল ও গ্রাফিক্স সেটিংস
                </p>
              </div>
              {phase !== 'guide' && (
                <button
                  type="button"
                  onClick={() => onToggleGuide(false)}
                  className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-300 hover:bg-slate-700"
                >
                  বন্ধ করুন
                </button>
              )}
            </div>

            {/* Control Mode + Quality Selector */}
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-sky-300">
                  <Gamepad2 className="h-3.5 w-3.5" /> কন্ট্রোল মোড
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => controlMode !== 'watch' && onToggleControlMode()}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-bold ${
                      controlMode === 'watch'
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    ওয়াচ কমান্ড
                  </button>
                  <button
                    type="button"
                    onClick={() => controlMode !== 'direct' && onToggleControlMode()}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-bold ${
                      controlMode === 'direct'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    ডাইরেক্ট ড্রাইভ
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Cpu className="h-3.5 w-3.5" /> গ্রাফিক্স (Zero-Lag)
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['low', 'balanced', 'high'] as QualityPreset[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onChangeQuality(q)}
                      className={`rounded-lg px-1.5 py-1.5 text-[10px] font-bold ${
                        quality === q
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {QUALITY_CONFIG[q].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* PC & Mobile Key Guide */}
            <div className="mt-3 rounded-xl border border-white/10 bg-slate-950/60 p-3 text-xs">
              <div className="font-bold text-white mb-1.5">
                কিবোর্ড ও মোবাইল কন্ট্রোল গাইড:
              </div>
              <ul className="space-y-1 text-[11px] text-slate-300">
                <li>
                  <span className="font-bold text-sky-300">পিসি ড্রাইভ (Direct):</span> W A S D বা Arrow Keys ·{' '}
                  <span className="font-bold text-sky-300">ডজ:</span> Q / E ·{' '}
                  <span className="font-bold text-sky-300">মোড:</span> Tab / M
                </li>
                <li>
                  <span className="font-bold text-sky-300">মোবাইল টাচ:</span> বামে জয়স্টিক / ডজ বাটন, ডানে ওয়াচ-ডায়াল পাওয়ার আইকন
                </li>
              </ul>
              <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {WATCH_SKILLS.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-lg bg-slate-900 px-2.5 py-1.5 border border-white/5"
                  >
                    <div className="flex items-center gap-2">
                      <SkillIcon id={s.id} className="h-3.5 w-3.5 text-sky-300" />
                      <span className="text-[11px] font-semibold text-slate-200">
                        {s.nameBn}
                      </span>
                    </div>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                      {s.keyHint}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={phase === 'guide' ? onStartBattle : () => onToggleGuide(false)}
              className="mt-3.5 w-full rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:brightness-110 active:scale-[0.99]"
            >
              {phase === 'guide' ? 'ব্যাটল শুরু করুন' : 'খেলায় ফিরে যান'}
            </button>
          </div>
        </div>
      )}

      {/* Victory / Defeat Result Modal */}
      {(phase === 'victory' || phase === 'defeat') && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-5 text-center shadow-2xl">
            <Trophy
              className={`mx-auto h-11 w-11 ${
                phase === 'victory' ? 'text-amber-400' : 'text-rose-400'
              }`}
            />
            <h3 className="mt-2 text-xl font-black text-white">
              {phase === 'victory' ? 'ব্লুউইল বিজয়ী!' : 'ব্লাড জয়ী হয়েছে!'}
            </h3>
            <p className="mt-1 text-xs text-slate-300">
              অবশিষ্ট HP: ব্লুউইল {Math.ceil(player.hp)} · ব্লাড {Math.ceil(rival.hp)}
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
      )}
    </div>
  );
}
