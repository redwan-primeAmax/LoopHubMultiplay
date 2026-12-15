'use client';

import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gamepad2,
  HelpCircle,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameActionButton } from '@/components/VirtualGamepad';
import { WATCH_CARS, WATCH_SKILLS } from './constants';
import { QualityPreset, SkillId, WatchBattleSnapshot, WatchCarId, WatchControlMode } from './types';
import { WatchGuideModal, WatchResultModal, WatchSkillIcon } from './WatchGuideModal';
import { WatchIntroOverlay } from './WatchIntroOverlay';

interface WatchHudOverlayProps {
  snapshot: WatchBattleSnapshot;
  selectedCarId: WatchCarId;
  controlMode: WatchControlMode;
  quality: QualityPreset;
  muted: boolean;
  guideOpen: boolean;
  onSelectCar: (id: WatchCarId) => void;
  onStartBattle: () => void;
  onToggleGuide: (open: boolean) => void;
  onToggleControlMode: () => void;
  onChangeQuality: (q: QualityPreset) => void;
  onToggleMute: () => void;
  onExitToLobby: () => void;
  onTriggerSkill: (skill: SkillId) => void;
  onDodge: (dir: -1 | 1) => void;
  onTouchDriveChange: (key: 'gas' | 'brake' | 'left' | 'right', held: boolean) => void;
  onSkipIntro: () => void;
  onPlayAgain: () => void;
}

export default function WatchHudOverlay({
  snapshot,
  selectedCarId,
  controlMode,
  quality,
  muted,
  guideOpen,
  onSelectCar,
  onStartBattle,
  onToggleGuide,
  onToggleControlMode,
  onChangeQuality,
  onToggleMute,
  onExitToLobby,
  onTriggerSkill,
  onDodge,
  onTouchDriveChange,
  onSkipIntro,
  onPlayAgain,
}: WatchHudOverlayProps) {
  const { player, rival, phase, timeRemaining, lastSkillBanner, comboCount } = snapshot;
  const showGuide = phase === 'guide' || guideOpen;
  const playerProfile = WATCH_CARS[player.carId];

  return (
    <div className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      <div className="pointer-events-auto flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
        <div className="w-[36%] max-w-[230px] rounded-xl border border-sky-400/30 bg-slate-950/75 p-2 backdrop-blur-md">
          <div className="flex items-center justify-between text-[11px] font-bold text-sky-200">
            <span className="truncate">{player.name}</span>
            <span className="tabular-nums text-sky-300">{Math.ceil(player.hp)}</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-[width] duration-150"
              style={{ width: `${Math.max(0, (player.hp / player.maxHp) * 100)}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Sparkles className={`h-3 w-3 shrink-0 ${player.powerCoin >= 100 ? 'animate-pulse text-amber-300' : 'text-amber-400/70'}`} />
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-[width] duration-150 ${
                  player.powerCoin >= 100 ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-cyan-300' : 'bg-amber-400'
                }`}
                style={{ width: `${Math.min(100, player.powerCoin)}%` }}
              />
            </div>
            <span className="text-[10px] font-bold tabular-nums text-amber-300">{Math.floor(player.powerCoin)}%</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <Flame className={`h-3 w-3 shrink-0 ${player.overheatedTimer > 0 ? 'animate-pulse text-rose-400' : 'text-orange-400/70'}`} />
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-[width] duration-100 ${
                  player.overheatedTimer > 0 ? 'bg-rose-500' : 'bg-orange-400'
                }`}
                style={{ width: `${Math.min(100, player.weaponHeat)}%` }}
              />
            </div>
            <span className={`text-[9px] font-bold tabular-nums ${player.overheatedTimer > 0 ? 'text-rose-400' : 'text-orange-300/80'}`}>
              {player.overheatedTimer > 0 ? 'ওভারহিট' : `${Math.floor(player.weaponHeat)}%`}
            </span>
          </div>
        </div>

        <div className="mt-9 flex flex-col items-center gap-1.5">
          <div className="rounded-full border border-white/15 bg-slate-950/80 px-3.5 py-1 text-sm font-extrabold tabular-nums text-white shadow backdrop-blur-md">
            {Math.ceil(timeRemaining)}s
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={onExitToLobby} title="লবি" aria-label="লবিতে ফিরুন" className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-950/75 text-slate-200 hover:bg-slate-800">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleControlMode}
              title={controlMode === 'watch' ? 'Watch Mode' : 'Direct Mode'}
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

        <div className="w-[36%] max-w-[230px] rounded-xl border border-rose-500/30 bg-slate-950/75 p-2 text-right backdrop-blur-md">
          <div className="flex items-center justify-between text-[11px] font-bold text-rose-200">
            <span className="tabular-nums text-rose-300">{Math.ceil(rival.hp)}</span>
            <span className="truncate">{rival.name} (AI)</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="ml-auto h-full rounded-full bg-gradient-to-l from-rose-500 to-orange-400 transition-[width] duration-150" style={{ width: `${Math.max(0, (rival.hp / rival.maxHp) * 100)}%` }} />
          </div>
          <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-rose-300/80">
            <Shield className="h-3 w-3" />
            <span className="tabular-nums">{Math.floor(rival.powerCoin)}%</span>
          </div>
        </div>
      </div>

      {comboCount >= 2 && phase === 'fighting' && (
        <div className="pointer-events-none mt-1 flex justify-center">
          <div className="rounded-full border border-amber-400/50 bg-amber-500/20 px-3 py-0.5 text-[11px] font-black tracking-wider text-amber-300 shadow">
            COMBO x{comboCount}
          </div>
        </div>
      )}
      {lastSkillBanner && phase === 'fighting' && (
        <div className="pointer-events-none flex justify-center">
          <div className="animate-bounce rounded-full border border-white/20 bg-slate-950/85 px-4 py-1 text-xs font-extrabold tracking-wide shadow-lg backdrop-blur" style={{ color: lastSkillBanner.color }}>
            {lastSkillBanner.label}
          </div>
        </div>
      )}

      <WatchIntroOverlay snapshot={snapshot} onSkipIntro={onSkipIntro} />

      {phase === 'fighting' && !showGuide && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-2.5 sm:p-4">
          <div className="pointer-events-auto flex flex-col gap-2" style={{ touchAction: 'none' }}>
            <div className="flex items-center gap-2">
              <button type="button" onPointerDown={(e) => { e.preventDefault(); onDodge(-1); }} aria-label="বামে ডজ" className="flex h-10 w-12 items-center justify-center gap-0.5 rounded-xl border border-sky-400/40 bg-slate-950/75 text-sky-200 active:scale-95">
                <ChevronLeft className="h-4 w-4" />
                <span className="text-[10px] font-bold text-sky-400">Q</span>
              </button>
              <button type="button" onPointerDown={(e) => { e.preventDefault(); onDodge(1); }} aria-label="ডানে ডজ" className="flex h-10 w-12 items-center justify-center gap-0.5 rounded-xl border border-sky-400/40 bg-slate-950/75 text-sky-200 active:scale-95">
                <span className="text-[10px] font-bold text-sky-400">E</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            {controlMode === 'direct' && (
              <div className="flex items-center gap-2.5">
                <GameActionButton
                  label="বামে"
                  iconOnly
                  icon={<ArrowLeft className="h-6 w-6" />}
                  badge="A"
                  onHoldChange={(held) => onTouchDriveChange('left', held)}
                  className="h-14 w-16 rounded-2xl border-sky-400/50 bg-slate-950/85"
                />
                <GameActionButton
                  label="ডানে"
                  iconOnly
                  icon={<ArrowRight className="h-6 w-6" />}
                  badge="D"
                  onHoldChange={(held) => onTouchDriveChange('right', held)}
                  className="h-14 w-16 rounded-2xl border-sky-400/50 bg-slate-950/85"
                />
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex flex-col items-end gap-2" style={{ touchAction: 'none' }}>
            <div className="flex flex-wrap justify-end gap-1.5">
              {WATCH_SKILLS.map((skill, idx) => {
                const cd = player.cooldowns[skill.id];
                const isDragon = skill.id === 'dragon';
                const overheated = (skill.id === 'laser' || skill.id === 'pulse') && player.overheatedTimer > 0;
                const ready = (isDragon ? player.powerCoin >= 100 : cd <= 0) && !overheated;
                const pct = isDragon ? Math.min(100, player.powerCoin) : cd <= 0 ? 100 : Math.max(0, 100 - (cd / skill.cooldown) * 100);
                const label = playerProfile.skills[skill.id].nameBn;

                return (
                  <button
                    key={skill.id}
                    type="button"
                    disabled={!ready}
                    onPointerDown={(e) => { e.preventDefault(); if (ready) onTriggerSkill(skill.id); }}
                    title={`${label} (${skill.keyHint})`}
                    aria-label={label}
                    className={`relative flex h-11 w-11 flex-col items-center justify-center overflow-hidden rounded-xl border transition active:scale-95 sm:h-12 sm:w-12 ${
                      ready
                        ? isDragon
                          ? 'border-amber-300 bg-amber-500/25 text-amber-200 shadow-[0_0_16px_rgba(250,204,21,0.45)]'
                          : 'border-sky-400/55 bg-slate-950/80 text-sky-200 shadow-md'
                        : 'border-white/10 bg-slate-950/60 text-slate-500'
                    }`}
                  >
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-sky-400/15" style={{ height: `${pct}%` }} />
                    <WatchSkillIcon id={skill.id} className="relative z-10 h-4 w-4 sm:h-5 sm:w-5" />
                    <span className="relative z-10 mt-0.5 text-[9px] font-bold tabular-nums opacity-80">
                      {cd > 0 && !isDragon ? `${cd.toFixed(1)}` : idx + 1}
                    </span>
                  </button>
                );
              })}
            </div>
            {controlMode === 'direct' && (
              <div className="flex items-center gap-2.5">
                <GameActionButton
                  label="ব্রেক"
                  iconOnly
                  icon={<ArrowDown className="h-6 w-6" />}
                  badge="S"
                  onHoldChange={(held) => onTouchDriveChange('brake', held)}
                  className="h-14 w-16 rounded-2xl border-rose-400/50 bg-slate-950/85 text-rose-200"
                />
                <GameActionButton
                  label="গ্যাস"
                  iconOnly
                  variant="success"
                  icon={<ArrowUp className="h-6 w-6" />}
                  badge="W"
                  onHoldChange={(held) => onTouchDriveChange('gas', held)}
                  className="h-14 w-20 rounded-2xl"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {showGuide && (
        <WatchGuideModal
          phase={phase}
          selectedCarId={selectedCarId}
          controlMode={controlMode}
          quality={quality}
          onSelectCar={onSelectCar}
          onStartBattle={onStartBattle}
          onClose={() => onToggleGuide(false)}
          onToggleControlMode={onToggleControlMode}
          onChangeQuality={onChangeQuality}
        />
      )}

      {(phase === 'victory' || phase === 'defeat') && (
        <WatchResultModal
          phase={phase}
          playerName={player.name}
          rivalName={rival.name}
          playerHp={player.hp}
          rivalHp={rival.hp}
          onPlayAgain={onPlayAgain}
          onExitToLobby={onExitToLobby}
        />
      )}
    </div>
  );
}
