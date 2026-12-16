'use client';

import React, { useRef } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronLeft, ChevronRight, Flame, Shield, Sparkles, Zap } from 'lucide-react';
import { GameActionButton } from '@/components/VirtualGamepad';
import { WATCH_CARS, WATCH_SKILLS } from './constants';
import { SkillId, SkillVariant, WatchBattleSnapshot, WatchControlMode } from './types';
import { WatchSkillIcon } from './WatchGuideModal';

interface WatchHudControlsProps {
  snapshot: WatchBattleSnapshot;
  controlMode: WatchControlMode;
  onTriggerSkill: (skill: SkillId, variant?: SkillVariant) => void;
  onDodge: (dir: -1 | 1) => void;
  onTouchDriveChange: (key: 'gas' | 'brake' | 'left' | 'right' | 'drift', held: boolean) => void;
  onClashTap: () => void;
  onFireTap: () => void;
  onFireHoldChange: (held: boolean) => void;
  onQuickAttack: () => void;
}

export function WatchHudControls({
  snapshot,
  controlMode,
  onTriggerSkill,
  onDodge,
  onTouchDriveChange,
  onClashTap,
  onFireTap,
  onFireHoldChange,
  onQuickAttack,
}: WatchHudControlsProps) {
  const { player, clashPrompt, counterWindow } = snapshot;
  const playerProfile = WATCH_CARS[player.carId];
  const gestureRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const handleCoreDown = (e: React.PointerEvent) => {
    e.preventDefault();
    gestureRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  };

  const handleCoreUp = (e: React.PointerEvent) => {
    e.preventDefault();
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    const dur = performance.now() - g.t;
    if (Math.abs(dx) >= 28 && Math.abs(dx) > Math.abs(dy)) {
      onDodge(dx > 0 ? 1 : -1);
      return;
    }
    if (dy <= -28 && player.powerCoin >= 100) {
      onTriggerSkill('dragon', 'special');
      return;
    }
    if (dur >= 190) {
      onTriggerSkill('railgun', 'hold');
    } else {
      onTriggerSkill('laser', 'tap');
    }
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-2.5 sm:p-4">
      {/* Left Thumb: Dodge + Drift + Steer */}
      <div className="pointer-events-auto flex flex-col gap-2" style={{ touchAction: 'none' }}>
        <div className="flex items-center gap-2">
          <button type="button" onPointerDown={(e) => { e.preventDefault(); onDodge(-1); }} aria-label="বামে টিল্ট ডজ" className="flex h-10 w-12 items-center justify-center gap-0.5 rounded-xl border border-sky-400/40 bg-slate-950/75 text-sky-200 active:scale-95">
            <ChevronLeft className="h-4 w-4" /><span className="text-[10px] font-bold text-sky-400">Q</span>
          </button>
          <button type="button" onPointerDown={(e) => { e.preventDefault(); onDodge(1); }} aria-label="ডানে টিল্ট ডজ" className="flex h-10 w-12 items-center justify-center gap-0.5 rounded-xl border border-sky-400/40 bg-slate-950/75 text-sky-200 active:scale-95">
            <span className="text-[10px] font-bold text-sky-400">E</span><ChevronRight className="h-4 w-4" />
          </button>
          <GameActionButton
            label="ড্রিফট"
            iconOnly
            icon={<Flame className="h-4 w-4" />}
            badge="Shift"
            onHoldChange={(held) => onTouchDriveChange('drift', held)}
            className="h-10 w-14 rounded-xl border-amber-400/50 bg-slate-950/80 text-amber-300"
          />
        </div>
        {controlMode === 'direct' && (
          <div className="flex items-center gap-2.5">
            <GameActionButton label="বামে" iconOnly icon={<ArrowLeft className="h-6 w-6" />} badge="A" onHoldChange={(held) => onTouchDriveChange('left', held)} className="h-14 w-16 rounded-2xl border-sky-400/50 bg-slate-950/85" />
            <GameActionButton label="ডানে" iconOnly icon={<ArrowRight className="h-6 w-6" />} badge="D" onHoldChange={(held) => onTouchDriveChange('right', held)} className="h-14 w-16 rounded-2xl border-sky-400/50 bg-slate-950/85" />
          </div>
        )}
      </div>

      {/* Center Contextual Anime Prompts: CLASH! & COUNTER! */}
      <div className="pointer-events-auto mb-4 flex flex-col items-center gap-2">
        {clashPrompt.active && (
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); onClashTap(); }}
            className="animate-bounce rounded-full border-2 border-amber-300 bg-amber-500/90 px-5 py-2 text-sm font-black tracking-wider text-slate-950 shadow-[0_0_24px_rgba(250,204,21,0.75)] active:scale-95"
          >
            CLASH! ট্যাপ করো! ({Math.round(clashPrompt.progress * 100)}%)
          </button>
        )}
        {counterWindow > 0 && !clashPrompt.active && (
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); onTriggerSkill('pulse', 'special'); }}
            className="animate-pulse rounded-full border-2 border-cyan-300 bg-cyan-500/90 px-4 py-1.5 text-xs font-black tracking-wider text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.7)]"
          >
            COUNTER! ফ্রি অ্যাটাক!
          </button>
        )}
      </div>

      {/* Right Thumb: Gesture Combat Core + Quick Skills + Gas/Brake */}
      <div className="pointer-events-auto flex flex-col items-end gap-2" style={{ touchAction: 'none' }}>
        <div className="flex items-center gap-1.5">
          {/* Primary Gesture Core: Tap=Burst, Hold=Heavy, Swipe L/R=Tilt Dodge */}
          <button
            type="button"
            onPointerDown={handleCoreDown}
            onPointerUp={handleCoreUp}
            className="flex h-12 items-center gap-1.5 rounded-2xl border-2 border-sky-400/70 bg-sky-500/20 px-3 text-xs font-extrabold text-sky-100 shadow-lg active:scale-95"
            title="ট্যাপ = প্রাইমারি, হোল্ড = হেভি, সোয়াইপ = ডজ"
          >
            <Zap className="h-4 w-4 text-sky-300" />
            <span>ট্যাপ/হোল্ড/সোয়াইপ</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); onTriggerSkill('shield', 'tap'); }}
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/60 bg-slate-950/85 text-emerald-300 active:scale-95"
            aria-label="গার্ড বা এভেইড"
          >
            <Shield className="h-5 w-5" />
          </button>
          {player.powerCoin >= 100 && (
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); onTriggerSkill('dragon', 'special'); }}
              className="flex h-12 items-center gap-1 rounded-2xl border-2 border-amber-300 bg-amber-500/30 px-3 text-xs font-black text-amber-200 shadow-[0_0_18px_rgba(250,204,21,0.55)] active:scale-95"
            >
              <Sparkles className="h-4 w-4" />
              <span>কয়েন!</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-1.5">
          {WATCH_SKILLS.map((skill, idx) => {
            const cd = player.cooldowns[skill.id];
            const isDragon = skill.id === 'dragon';
            const spec = playerProfile.skills[skill.id];
            const isLaser = skill.id === 'laser';
            const overheated = (isLaser || skill.id === 'pulse' || skill.id === 'railgun') && player.overheatedTimer > 0;
            const gunArmed = isLaser && player.gunPhase === 'ready' && player.gunAmmo > 0;
            const gunBusy = isLaser && (player.gunPhase === 'opening' || player.gunPhase === 'closing');
            const hasEnergy = isDragon || gunArmed || player.energy >= spec.energyCost || counterWindow > 0;
            const ready = (isDragon ? player.powerCoin >= 100 : gunArmed || (cd <= 0 && !gunBusy)) && !overheated && hasEnergy;
            const pct = isDragon
              ? Math.min(100, player.powerCoin)
              : gunArmed
                ? Math.round((player.gunAmmo / 7) * 100)
                : isLaser && player.gunPhase === 'opening'
                  ? Math.round(player.gunCharge * 100)
                  : cd <= 0
                    ? 100
                    : Math.max(0, 100 - (cd / skill.cooldown) * 100);
            const isArmed = player.armedWeapon === skill.id;
            const isMicroPod = skill.id === 'pulse' && player.carId === 'avan' && player.microMissilePodOpen;
            const badgeText = isLaser
              ? player.gunPhase === 'opening'
                ? 'লোড'
                : player.gunPhase === 'ready'
                  ? `${player.gunAmmo}/7`
                  : player.gunPhase === 'closing'
                    ? 'ক্লোজ'
                    : cd > 0
                      ? `${cd.toFixed(1)}`
                      : `${idx + 1}`
              : isMicroPod
                ? `${player.microMissileAmmo}/4`
                : isArmed
                  ? 'রেডি'
                  : cd > 0 && !isDragon
                    ? `${cd.toFixed(1)}`
                    : `${idx + 1}`;
            return (
              <button
                key={skill.id}
                type="button"
                disabled={!ready}
                onPointerDown={(e) => { e.preventDefault(); if (ready) onTriggerSkill(skill.id, 'tap'); }}
                title={`${spec.nameBn} (${skill.keyHint})`}
                aria-label={spec.nameBn}
                className={`relative flex h-10 w-10 flex-col items-center justify-center overflow-hidden rounded-xl border transition active:scale-95 ${
                  isArmed
                    ? 'border-amber-300 bg-sky-500/35 text-white shadow-[0_0_12px_rgba(250,204,21,0.45)]'
                    : ready
                      ? isDragon
                        ? 'border-amber-300 bg-amber-500/25 text-amber-200'
                        : 'border-sky-400/55 bg-slate-950/80 text-sky-200'
                      : 'border-white/10 bg-slate-950/60 text-slate-500'
                }`}
              >
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-sky-400/15" style={{ height: `${pct}%` }} />
                <WatchSkillIcon id={skill.id} className="relative z-10 h-4 w-4" />
                <span className="relative z-10 text-[9px] font-bold tabular-nums opacity-80">{badgeText}</span>
              </button>
            );
          })}
        </div>

        {/* Dedicated Two-Step FIRE Button + Always-Ready Quick Starter Attack */}
        {controlMode === 'direct' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); onQuickAttack(); }}
              className="flex h-11 items-center gap-1 rounded-xl border border-cyan-400/50 bg-slate-950/85 px-2.5 text-[11px] font-bold text-cyan-200 active:scale-95"
            >
              <Zap className="h-3.5 w-3.5 text-cyan-300" />
              <span>কুইক শট</span>
            </button>
            <button
              type="button"
              disabled={player.armedWeapon === 'none'}
              onPointerDown={(e) => {
                e.preventDefault();
                if (player.armedWeapon !== 'none') {
                  onFireTap();
                  onFireHoldChange(true);
                }
              }}
              onPointerUp={(e) => { e.preventDefault(); onFireHoldChange(false); }}
              onPointerCancel={() => onFireHoldChange(false)}
              onPointerLeave={() => onFireHoldChange(false)}
              className={`flex h-11 min-w-[116px] items-center justify-center gap-1.5 rounded-xl border-2 px-3 text-xs font-black transition active:scale-95 ${
                player.armedWeapon !== 'none'
                  ? 'border-rose-400 bg-rose-500/30 text-white shadow-[0_0_16px_rgba(244,63,94,0.5)]'
                  : 'border-white/15 bg-slate-950/70 text-slate-500'
              }`}
            >
              <Flame className="h-4 w-4" />
              <span>
                {player.armedWeapon === 'none'
                  ? 'ফায়ার (লক)'
                  : `ফায়ার: ${playerProfile.skills[player.armedWeapon].nameBn}`}
              </span>
            </button>
          </div>
        )}

        {controlMode === 'direct' && (
          <div className="flex items-center gap-2.5">
            <GameActionButton label="ব্রেক" iconOnly icon={<ArrowDown className="h-6 w-6" />} badge="S" onHoldChange={(held) => onTouchDriveChange('brake', held)} className="h-14 w-16 rounded-2xl border-rose-400/50 bg-slate-950/85 text-rose-200" />
            <GameActionButton label="গ্যাস" iconOnly variant="success" icon={<ArrowUp className="h-6 w-6" />} badge="W" onHoldChange={(held) => onTouchDriveChange('gas', held)} className="h-14 w-20 rounded-2xl" />
          </div>
        )}
      </div>
    </div>
  );
}
