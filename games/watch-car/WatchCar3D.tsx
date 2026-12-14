'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import { JoystickVector } from '@/components/VirtualGamepad';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { createInitialBattleSnapshot, stepBattleWorld } from './engine';
import { QualityPreset, SkillId, WatchBattleSnapshot, WatchControlMode } from './types';
import { watchCarAudio } from './watchCarAudio';
import { WatchCarSceneManager } from './watchCarScene';
import WatchHudOverlay from './WatchHudOverlay';

interface WatchCar3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  onExitToLobby: () => void;
}

function detectInitialQuality(): QualityPreset {
  if (typeof window === 'undefined') return 'low';
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return isTouch || window.innerWidth < 900 ? 'low' : 'balanced';
}

export default function WatchCar3D({ onExitToLobby }: WatchCar3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneMgrRef = useRef<WatchCarSceneManager | null>(null);

  const [quality, setQuality] = useState<QualityPreset>(() => detectInitialQuality());
  const [controlMode, setControlMode] = useState<WatchControlMode>('watch');
  const [muted, setMuted] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<WatchBattleSnapshot>(() =>
    createInitialBattleSnapshot(false)
  );

  const worldRef = useRef<WatchBattleSnapshot>(createInitialBattleSnapshot(false));
  const controlModeRef = useRef<WatchControlMode>('watch');
  const guideOpenRef = useRef(false);
  const keysRef = useRef<Set<string>>(new Set());
  const joystickRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const pendingSkillRef = useRef<SkillId | null>(null);
  const pendingDodgeRef = useRef<-1 | 0 | 1>(0);

  useEffect(() => {
    controlModeRef.current = controlMode;
  }, [controlMode]);

  useEffect(() => {
    guideOpenRef.current = guideOpen;
  }, [guideOpen]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      watchCarAudio.muted = next;
      return next;
    });
  }, []);

  const handleChangeQuality = useCallback((q: QualityPreset) => {
    setQuality(q);
    sceneMgrRef.current?.setQuality(q);
  }, []);

  const handleToggleControlMode = useCallback(() => {
    setControlMode((prev) => (prev === 'watch' ? 'direct' : 'watch'));
  }, []);

  const handleStartBattle = useCallback(() => {
    const next = createInitialBattleSnapshot(true);
    worldRef.current = next;
    setSnapshot({ ...next });
    setGuideOpen(false);
  }, []);

  const handlePlayAgain = useCallback(() => {
    const next = createInitialBattleSnapshot(true);
    worldRef.current = next;
    setSnapshot({ ...next });
  }, []);

  const handleTriggerSkill = useCallback((skill: SkillId) => {
    pendingSkillRef.current = skill;
  }, []);

  const handleDodge = useCallback((dir: -1 | 1) => {
    pendingDodgeRef.current = dir;
  }, []);

  const handleJoystickMove = useCallback((vec: JoystickVector) => {
    joystickRef.current = vec;
  }, []);

  // Desktop keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const code = e.code;
      keysRef.current.add(code);

      if (code === 'Tab' || code === 'KeyM') {
        e.preventDefault();
        setControlMode((prev) => (prev === 'watch' ? 'direct' : 'watch'));
        return;
      }

      if (code === 'KeyQ') pendingDodgeRef.current = -1;
      else if (code === 'KeyE') pendingDodgeRef.current = 1;
      else if (code === 'Digit1' || code === 'KeyJ') pendingSkillRef.current = 'laser';
      else if (code === 'Digit2' || code === 'KeyK') pendingSkillRef.current = 'pulse';
      else if (code === 'Digit3' || code === 'KeyL' || code === 'ShiftLeft') {
        pendingSkillRef.current = 'booster';
      } else if (code === 'Digit4' || code === 'KeyU') pendingSkillRef.current = 'railgun';
      else if (code === 'Digit5' || code === 'Space') {
        e.preventDefault();
        pendingSkillRef.current = 'dragon';
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Three.js mount + simulation loop
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const mgr = new WatchCarSceneManager(mount, quality);
    sceneMgrRef.current = mgr;

    const ro = new ResizeObserver(() => {
      if (!mount) return;
      mgr.resize(mount.clientWidth, mount.clientHeight);
    });
    ro.observe(mount);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const world = worldRef.current;
      if (!guideOpenRef.current) {
        const keys = keysRef.current;
        let throttle = joystickRef.current.y;
        let steer = joystickRef.current.x;

        if (keys.has('KeyW') || keys.has('ArrowUp')) throttle = 1;
        else if (keys.has('KeyS') || keys.has('ArrowDown')) throttle = -1;

        if (keys.has('KeyA') || keys.has('ArrowLeft')) steer = -1;
        else if (keys.has('KeyD') || keys.has('ArrowRight')) steer = 1;

        const skill = pendingSkillRef.current;
        pendingSkillRef.current = null;
        const dodge = pendingDodgeRef.current;
        pendingDodgeRef.current = 0;

        stepBattleWorld(
          world,
          { throttle, steer, dodgeDir: dodge, triggerSkill: skill },
          controlModeRef.current,
          dt
        );
      }

      mgr.update(world, dt);

      hudTimer += dt;
      if (hudTimer >= 0.055) {
        hudTimer = 0;
        setSnapshot({
          ...world,
          player: { ...world.player, cooldowns: { ...world.player.cooldowns } },
          rival: { ...world.rival, cooldowns: { ...world.rival.cooldowns } },
        });
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      mgr.dispose();
      sceneMgrRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <LandscapeGameShell gameTitle="Watch Car: Battle League">
      <div className="relative h-full w-full overflow-hidden rounded-2xl bg-slate-950">
        <div ref={mountRef} className="h-full w-full" />
        <WatchHudOverlay
          snapshot={snapshot}
          controlMode={controlMode}
          quality={quality}
          muted={muted}
          guideOpen={guideOpen}
          onStartBattle={handleStartBattle}
          onToggleGuide={setGuideOpen}
          onToggleControlMode={handleToggleControlMode}
          onChangeQuality={handleChangeQuality}
          onToggleMute={handleToggleMute}
          onExitToLobby={onExitToLobby}
          onTriggerSkill={handleTriggerSkill}
          onDodge={handleDodge}
          onJoystickMove={handleJoystickMove}
          onPlayAgain={handlePlayAgain}
        />
      </div>
    </LandscapeGameShell>
  );
}
