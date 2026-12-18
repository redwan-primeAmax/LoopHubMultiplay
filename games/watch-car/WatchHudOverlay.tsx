'use client';

import React from 'react';
import { ARENA_RADIUS, BOOST_PAD_COORDS, WATCH_CARS } from './constants';
import { QualityPreset, SkillId, SkillVariant, WatchBattleSnapshot, WatchCarId, WatchControlMode } from './types';
import { WatchGuideModal, WatchResultModal } from './WatchGuideModal';
import { WatchHudControls } from './WatchHudControls';
import { WatchHudTopBar } from './WatchHudTopBar';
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
  onTriggerSkill: (skill: SkillId, variant?: SkillVariant) => void;
  onDodge: (dir: -1 | 1) => void;
  onTouchDriveChange: (key: 'gas' | 'brake' | 'left' | 'right' | 'drift', held: boolean) => void;
  onClashTap: () => void;
  onFireTap: () => void;
  onFireHoldChange: (held: boolean) => void;
  onQuickAttack: () => void;
  onSkipIntro: () => void;
  onPlayAgain: () => void;
  rivalLabel?: string;
}

export default function WatchHudOverlay(props: WatchHudOverlayProps) {
  const { snapshot, selectedCarId, controlMode, quality, muted, guideOpen } = props;
  const { player, rival, phase, lastSkillBanner, comboCount, intermissionTimer, round } = snapshot;
  const showGuide = phase === 'guide' || guideOpen;
  return (
    <div className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      {phase === 'fighting' && player.hp / player.maxHp < 0.25 && (
        <div
          className="pointer-events-none absolute inset-0 animate-pulse border-2 border-rose-500/45 shadow-[inset_0_0_26px_rgba(244,63,94,0.28)]"
          aria-hidden="true"
        />
      )}

      <WatchHudTopBar
        snapshot={snapshot}
        controlMode={controlMode}
        muted={muted}
        onExitToLobby={props.onExitToLobby}
        onToggleControlMode={props.onToggleControlMode}
        onToggleGuide={props.onToggleGuide}
        onToggleMute={props.onToggleMute}
        rivalLabel={props.rivalLabel}
      />

      {phase === 'fighting' && !showGuide && (
        <div className="pointer-events-none absolute right-2.5 top-14 hidden rounded-full border border-sky-400/35 bg-slate-950/70 p-1 shadow-lg backdrop-blur sm:block">
          <svg width="74" height="74" viewBox="-32 -32 64 64" aria-label="Arena minimap">
            <circle cx="0" cy="0" r="28" fill="rgba(15,23,42,0.72)" stroke="rgba(56,189,248,0.55)" strokeWidth="1.5" />
            <circle cx="0" cy="0" r="10" fill="none" stroke="rgba(56,189,248,0.22)" strokeWidth="1" />
            {BOOST_PAD_COORDS.map(([bx, bz], idx) => (
              <circle key={idx} cx={(bx / ARENA_RADIUS) * 26} cy={(bz / ARENA_RADIUS) * 26} r="2.2" fill="#38bdf8" opacity="0.65" />
            ))}
            {snapshot.coinDrop.active && (
              <circle
                cx={(snapshot.coinDrop.x / ARENA_RADIUS) * 26}
                cy={(snapshot.coinDrop.z / ARENA_RADIUS) * 26}
                r="3.2"
                fill="#facc15"
              />
            )}
            <g transform={`translate(${(rival.x / ARENA_RADIUS) * 25}, ${(rival.z / ARENA_RADIUS) * 25}) rotate(${(-rival.heading * 180) / Math.PI})`}>
              <polygon points="0,4.8 -3.4,-3.2 0,-1.6 3.4,-3.2" fill={WATCH_CARS[rival.carId].accentHex} stroke="#ffffff" strokeWidth="0.7" />
            </g>
            <g transform={`translate(${(player.x / ARENA_RADIUS) * 25}, ${(player.z / ARENA_RADIUS) * 25}) rotate(${(-player.heading * 180) / Math.PI})`}>
              <polygon points="0,5.2 -3.8,-3.4 0,-1.6 3.8,-3.4" fill={WATCH_CARS[player.carId].accentHex} stroke="#facc15" strokeWidth="0.9" />
            </g>
          </svg>
        </div>
      )}

      {comboCount >= 2 && phase === 'fighting' && (
        <div className="pointer-events-none mt-1 flex justify-center">
          <div className="rounded-full border border-amber-400/50 bg-amber-500/20 px-3 py-0.5 text-[11px] font-black tracking-wider text-amber-300 shadow">
            COMBO x{comboCount}
          </div>
        </div>
      )}

      {lastSkillBanner && (phase === 'fighting' || phase === 'round_end') && (
        <div className="pointer-events-none mt-1 flex justify-center">
          <div className="animate-bounce rounded-full border border-white/20 bg-slate-950/85 px-4 py-1 text-xs font-extrabold tracking-wide shadow-lg backdrop-blur" style={{ color: lastSkillBanner.color }}>
            {lastSkillBanner.label}
          </div>
        </div>
      )}

      {phase === 'round_end' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm">
          <div className="rounded-2xl border border-amber-400/50 bg-slate-950/90 px-8 py-5 text-center shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-amber-300">পিট রিপেয়ার ও টিউন-আপ</div>
            <div className="mt-1 text-3xl font-black text-white">ROUND {round + 1}</div>
            <div className="mt-1 text-sm font-semibold text-sky-300">{Math.ceil(intermissionTimer)}s পর শুরু হবে...</div>
          </div>
        </div>
      )}

      <WatchIntroOverlay snapshot={snapshot} onSkipIntro={props.onSkipIntro} />

      {phase === 'fighting' && !showGuide && (
        <WatchHudControls
          snapshot={snapshot}
          controlMode={controlMode}
          onTriggerSkill={props.onTriggerSkill}
          onDodge={props.onDodge}
          onTouchDriveChange={props.onTouchDriveChange}
          onClashTap={props.onClashTap}
          onFireTap={props.onFireTap}
          onFireHoldChange={props.onFireHoldChange}
          onQuickAttack={props.onQuickAttack}
        />
      )}

      {showGuide && (
        <WatchGuideModal
          phase={phase}
          selectedCarId={selectedCarId}
          controlMode={controlMode}
          quality={quality}
          onSelectCar={props.onSelectCar}
          onStartBattle={props.onStartBattle}
          onClose={() => props.onToggleGuide(false)}
          onToggleControlMode={props.onToggleControlMode}
          onChangeQuality={props.onChangeQuality}
        />
      )}

      {(phase === 'victory' || phase === 'defeat') && (
        <WatchResultModal
          phase={phase}
          playerName={player.name}
          rivalName={rival.name}
          playerHp={player.hp}
          rivalHp={rival.hp}
          onPlayAgain={props.onPlayAgain}
          onExitToLobby={props.onExitToLobby}
        />
      )}
    </div>
  );
}
