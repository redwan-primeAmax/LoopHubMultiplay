'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { createInitialBattleSnapshot, finishIntroNow, stepBattleWorld } from './engine';
import {
  QualityPreset,
  SkillId,
  SkillVariant,
  WatchBattleSnapshot,
  WatchCarId,
  WatchCarInput,
  WatchControlMode,
} from './types';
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

interface WatchNetInput extends WatchCarInput {
  carId?: WatchCarId;
  controlMode?: WatchControlMode;
  startMatch?: boolean;
  skipIntro?: boolean;
}

function detectInitialQuality(): QualityPreset {
  if (typeof window === 'undefined') return 'low';
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return isTouch || window.innerWidth < 900 ? 'low' : 'balanced';
}

function toGuestView(hostSnap: WatchBattleSnapshot): WatchBattleSnapshot {
  const phase =
    hostSnap.phase === 'victory'
      ? 'defeat'
      : hostSnap.phase === 'defeat'
        ? 'victory'
        : hostSnap.phase;
  return {
    ...hostSnap,
    phase,
    playerCarId: hostSnap.rivalCarId,
    rivalCarId: hostSnap.playerCarId,
    playerRounds: hostSnap.rivalRounds,
    rivalRounds: hostSnap.playerRounds,
    player: { ...hostSnap.rival, isPlayer: true, cooldowns: { ...hostSnap.rival.cooldowns } },
    rival: { ...hostSnap.player, isPlayer: false, cooldowns: { ...hostSnap.player.cooldowns } },
    clashPrompt: {
      ...hostSnap.clashPrompt,
      progress: 1 - hostSnap.clashPrompt.progress,
    },
  };
}

export default function WatchCar3D({
  controller,
  room,
  localPlayerId,
  isHost,
  onExitToLobby,
}: WatchCar3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneMgrRef = useRef<WatchCarSceneManager | null>(null);

  const remotePlayer = room.players.find((p) => p.id !== localPlayerId);
  const isMultiplayer = room.players.length >= 2 && Boolean(remotePlayer);
  const isMultiplayerRef = useRef(isMultiplayer);
  const isHostRef = useRef(isHost);

  useEffect(() => { isMultiplayerRef.current = isMultiplayer; }, [isMultiplayer]);
  useEffect(() => { isHostRef.current = isHost; }, [isHost]);

  const [selectedCarId, setSelectedCarId] = useState<WatchCarId>('bluewill');
  const [quality, setQuality] = useState<QualityPreset>(() => detectInitialQuality());
  const [controlMode, setControlMode] = useState<WatchControlMode>('direct');
  const [muted, setMuted] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<WatchBattleSnapshot>(() => createInitialBattleSnapshot(false, 'bluewill'));

  const worldRef = useRef<WatchBattleSnapshot>(createInitialBattleSnapshot(false, 'bluewill'));
  const selectedCarIdRef = useRef<WatchCarId>('bluewill');
  const remoteCarIdRef = useRef<WatchCarId>('avan');
  const remoteControlModeRef = useRef<WatchControlMode>('direct');
  const remoteInputRef = useRef<WatchCarInput | null>(null);
  const lastRemoteSnapAtRef = useRef<number>(0);

  const controlModeRef = useRef<WatchControlMode>('direct');
  const guideOpenRef = useRef(false);
  const keysRef = useRef<Set<string>>(new Set());
  const touchDriveRef = useRef({ gas: false, brake: false, left: false, right: false, drift: false });
  const pendingSkillRef = useRef<{ skill: SkillId; variant: SkillVariant } | null>(null);
  const pendingDodgeRef = useRef<-1 | 0 | 1>(0);
  const pendingClashTapRef = useRef(false);
  const pendingFireTapRef = useRef(false);
  const fireHeldRef = useRef(false);
  const pendingQuickRef = useRef(false);

  useEffect(() => { controlModeRef.current = controlMode; }, [controlMode]);
  useEffect(() => { selectedCarIdRef.current = selectedCarId; }, [selectedCarId]);
  useEffect(() => { guideOpenRef.current = guideOpen; }, [guideOpen]);
  useEffect(() => { watchCarAudio.preloadCar(selectedCarId); }, [selectedCarId]);

  const buildLocalNetInput = useCallback((extra?: Partial<WatchNetInput>): WatchNetInput => {
    const keys = keysRef.current;
    const touch = touchDriveRef.current;
    let throttle = 0;
    let steer = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp') || touch.gas) throttle += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown') || touch.brake) throttle -= 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft') || touch.left) steer -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight') || touch.right) steer += 1;
    const driftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.drift;

    return {
      throttle,
      steer,
      dodgeDir: pendingDodgeRef.current,
      triggerSkill: pendingSkillRef.current ? pendingSkillRef.current.skill : null,
      skillVariant: pendingSkillRef.current?.variant,
      fireTap: pendingFireTapRef.current,
      fireHeld: fireHeldRef.current,
      quickAttack: pendingQuickRef.current,
      driftHeld,
      clashTap: pendingClashTapRef.current,
      carId: selectedCarIdRef.current,
      controlMode: controlModeRef.current,
      ...extra,
    };
  }, []);

  const startHostMatch = useCallback((hostCarId: WatchCarId) => {
    const rivalCar = isMultiplayerRef.current
      ? (remoteCarIdRef.current === hostCarId ? (hostCarId === 'bluewill' ? 'avan' : 'bluewill') : remoteCarIdRef.current)
      : undefined;
    const next = createInitialBattleSnapshot(true, hostCarId, rivalCar);
    worldRef.current = next;
    setSnapshot({ ...next });
    setGuideOpen(false);
    if (isMultiplayerRef.current) {
      controller.broadcastGameState(1, next);
    }
  }, [controller]);

  // Multiplayer callbacks (Host receives Guest inputs, Guest receives Host snapshots)
  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameInput: (playerId, payload) => {
        if (!isHostRef.current || playerId === localPlayerId) return;
        const inc = payload as WatchNetInput;
        if (!inc) return;
        if (inc.carId) {
          remoteCarIdRef.current = inc.carId;
          if (worldRef.current.phase === 'guide') {
            const next = createInitialBattleSnapshot(false, selectedCarIdRef.current, inc.carId);
            worldRef.current = next;
            setSnapshot({ ...next });
          }
        }
        if (inc.controlMode) remoteControlModeRef.current = inc.controlMode;
        if (inc.startMatch && (worldRef.current.phase === 'guide' || worldRef.current.phase === 'victory' || worldRef.current.phase === 'defeat')) {
          startHostMatch(selectedCarIdRef.current);
          return;
        }
        if (inc.skipIntro && worldRef.current.phase === 'intro') {
          finishIntroNow(worldRef.current);
          controller.broadcastGameState(2, worldRef.current);
          return;
        }
        const prev = remoteInputRef.current;
        remoteInputRef.current = {
          throttle: inc.throttle ?? 0,
          steer: inc.steer ?? 0,
          dodgeDir: inc.dodgeDir || prev?.dodgeDir || 0,
          triggerSkill: inc.triggerSkill ?? prev?.triggerSkill ?? null,
          skillVariant: inc.skillVariant ?? prev?.skillVariant,
          fireTap: Boolean(inc.fireTap || prev?.fireTap),
          fireHeld: Boolean(inc.fireHeld),
          quickAttack: Boolean(inc.quickAttack || prev?.quickAttack),
          driftHeld: Boolean(inc.driftHeld),
          clashTap: Boolean(inc.clashTap || prev?.clashTap),
        };
      },
      onGameState: (_tick, payload) => {
        if (isHostRef.current) return;
        const remote = payload as WatchBattleSnapshot;
        if (!remote || !remote.player || !remote.rival) return;
        lastRemoteSnapAtRef.current = performance.now();
        const guestSnap = toGuestView(remote);
        worldRef.current = guestSnap;
        if (guestSnap.phase !== 'guide' && guideOpenRef.current) {
          setGuideOpen(false);
        }
        if (Array.isArray(guestSnap.pendingAudio) && guestSnap.pendingAudio.length > 0) {
          for (let i = 0; i < guestSnap.pendingAudio.length; i++) {
            watchCarAudio.playEvent(guestSnap.pendingAudio[i], guestSnap.player.carId);
          }
        }
        setSnapshot(guestSnap);
      },
    });
  }, [controller, localPlayerId, startHostMatch]);

  // Guest periodic input sync
  useEffect(() => {
    if (!isMultiplayer || isHost) return;
    const timer = window.setInterval(() => {
      const payload = buildLocalNetInput();
      pendingSkillRef.current = null;
      pendingDodgeRef.current = 0;
      pendingClashTapRef.current = false;
      pendingFireTapRef.current = false;
      pendingQuickRef.current = false;
      controller.sendGameInput(payload);
    }, 40);
    return () => window.clearInterval(timer);
  }, [controller, isMultiplayer, isHost, buildLocalNetInput]);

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

  const handleSelectCar = useCallback((carId: WatchCarId) => {
    setSelectedCarId(carId);
    selectedCarIdRef.current = carId;
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput({ throttle: 0, steer: 0, dodgeDir: 0, triggerSkill: null, carId });
      const preview = createInitialBattleSnapshot(false, carId);
      worldRef.current = preview;
      setSnapshot({ ...preview });
      return;
    }
    const rivalCar = isMultiplayerRef.current ? remoteCarIdRef.current : undefined;
    const preview = createInitialBattleSnapshot(false, carId, rivalCar);
    worldRef.current = preview;
    setSnapshot({ ...preview });
  }, [controller]);

  const handleStartBattle = useCallback(() => {
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput({
        throttle: 0,
        steer: 0,
        dodgeDir: 0,
        triggerSkill: null,
        carId: selectedCarIdRef.current,
        startMatch: true,
      });
      setGuideOpen(false);
      return;
    }
    startHostMatch(selectedCarIdRef.current);
  }, [controller, startHostMatch]);

  const handleSkipIntro = useCallback(() => {
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput({
        throttle: 0,
        steer: 0,
        dodgeDir: 0,
        triggerSkill: null,
        skipIntro: true,
      });
      return;
    }
    finishIntroNow(worldRef.current);
    setSnapshot({ ...worldRef.current });
    if (isMultiplayerRef.current) {
      controller.broadcastGameState(3, worldRef.current);
    }
  }, [controller]);

  const handlePlayAgain = useCallback(() => {
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput({
        throttle: 0,
        steer: 0,
        dodgeDir: 0,
        triggerSkill: null,
        carId: selectedCarIdRef.current,
        startMatch: true,
      });
      return;
    }
    startHostMatch(selectedCarIdRef.current);
  }, [controller, startHostMatch]);

  const handleTriggerSkill = useCallback((skill: SkillId, variant: SkillVariant = 'tap') => {
    pendingSkillRef.current = { skill, variant };
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ triggerSkill: skill, skillVariant: variant }));
      pendingSkillRef.current = null;
    }
  }, [controller, buildLocalNetInput]);

  const handleDodge = useCallback((dir: -1 | 1) => {
    pendingDodgeRef.current = dir;
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ dodgeDir: dir }));
      pendingDodgeRef.current = 0;
    }
  }, [controller, buildLocalNetInput]);

  const handleClashTap = useCallback(() => {
    pendingClashTapRef.current = true;
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ clashTap: true }));
      pendingClashTapRef.current = false;
    }
  }, [controller, buildLocalNetInput]);

  const handleFireTap = useCallback(() => {
    pendingFireTapRef.current = true;
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ fireTap: true }));
      pendingFireTapRef.current = false;
    }
  }, [controller, buildLocalNetInput]);

  const handleFireHoldChange = useCallback((held: boolean) => {
    fireHeldRef.current = held;
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ fireHeld: held }));
    }
  }, [controller, buildLocalNetInput]);

  const handleQuickAttack = useCallback(() => {
    pendingQuickRef.current = true;
  }, []);

  const handleTouchDriveChange = useCallback(
    (key: 'gas' | 'brake' | 'left' | 'right' | 'drift', held: boolean) => {
      touchDriveRef.current[key] = held;
      if (held && controlModeRef.current === 'watch') {
        controlModeRef.current = 'direct';
        setControlMode('direct');
      }
    },
    []
  );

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

      if (
        controlModeRef.current === 'watch' &&
        (code === 'KeyW' || code === 'KeyS' || code === 'KeyA' || code === 'KeyD' ||
         code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight')
      ) {
        controlModeRef.current = 'direct';
        setControlMode('direct');
      }

      if (code === 'KeyQ') pendingDodgeRef.current = -1;
      else if (code === 'KeyE') pendingDodgeRef.current = 1;
      else if (code === 'Digit1' || code === 'KeyJ') pendingSkillRef.current = { skill: 'laser', variant: 'tap' };
      else if (code === 'Digit2' || code === 'KeyK') pendingSkillRef.current = { skill: 'pulse', variant: 'tap' };
      else if (code === 'Digit3' || code === 'KeyL') pendingSkillRef.current = { skill: 'booster', variant: 'tap' };
      else if (code === 'KeyR' || code === 'KeyF' || code === 'Digit6') pendingSkillRef.current = { skill: 'shield', variant: 'tap' };
      else if (code === 'Digit4' || code === 'KeyU') pendingSkillRef.current = { skill: 'railgun', variant: 'hold' };
      else if (code === 'Digit5' || code === 'Space') {
        e.preventDefault();
        if (worldRef.current.clashPrompt.active) pendingClashTapRef.current = true;
        else pendingSkillRef.current = { skill: 'dragon', variant: 'special' };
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
    let netTimer = 0;
    let netTick = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const world = worldRef.current;
      const isGuestLive = isMultiplayerRef.current && !isHostRef.current;

      if (!isGuestLive && !guideOpenRef.current) {
        const keys = keysRef.current;
        const touch = touchDriveRef.current;
        let throttle = 0;
        let steer = 0;

        if (keys.has('KeyW') || keys.has('ArrowUp') || touch.gas) throttle += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown') || touch.brake) throttle -= 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft') || touch.left) steer -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight') || touch.right) steer += 1;
        const driftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.drift;

        const skillObj = pendingSkillRef.current;
        pendingSkillRef.current = null;
        const dodge = pendingDodgeRef.current;
        pendingDodgeRef.current = 0;
        const clashTap = pendingClashTapRef.current;
        pendingClashTapRef.current = false;
        const fireTap = pendingFireTapRef.current;
        pendingFireTapRef.current = false;
        const quickAttack = pendingQuickRef.current;
        pendingQuickRef.current = false;

        let remoteIn: WatchCarInput | null = null;
        if (isMultiplayerRef.current && isHostRef.current) {
          const r = remoteInputRef.current;
          remoteIn = r ?? {
            throttle: 0,
            steer: 0,
            dodgeDir: 0,
            triggerSkill: null,
          };
          if (r) {
            remoteInputRef.current = {
              throttle: r.throttle,
              steer: r.steer,
              dodgeDir: 0,
              triggerSkill: null,
              fireTap: false,
              fireHeld: r.fireHeld,
              quickAttack: false,
              driftHeld: r.driftHeld,
              clashTap: false,
            };
          }
        }

        stepBattleWorld(
          world,
          {
            throttle,
            steer,
            dodgeDir: dodge,
            triggerSkill: skillObj ? skillObj.skill : null,
            skillVariant: skillObj?.variant,
            fireTap,
            fireHeld: fireHeldRef.current,
            quickAttack,
            driftHeld,
            clashTap,
          },
          controlModeRef.current,
          dt,
          remoteIn,
          remoteControlModeRef.current
        );

        for (let i = 0; i < world.pendingAudio.length; i++) {
          watchCarAudio.playEvent(world.pendingAudio[i], world.player.carId);
        }

        if (isMultiplayerRef.current && isHostRef.current) {
          netTimer += dt;
          if (netTimer >= 0.05) {
            netTimer = 0;
            netTick += 1;
            controller.broadcastGameState(netTick, world);
          }
        }
      }

      mgr.update(world, dt);

      if (!isGuestLive) {
        hudTimer += dt;
        if (hudTimer >= 0.055) {
          hudTimer = 0;
          setSnapshot({
            ...world,
            player: { ...world.player, cooldowns: { ...world.player.cooldowns } },
            rival: { ...world.rival, cooldowns: { ...world.rival.cooldowns } },
          });
        }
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

  const rivalLabel = isMultiplayer && remotePlayer ? remotePlayer.name : undefined;

  return (
    <LandscapeGameShell gameTitle="Watch Car: Battle League">
      <div className="relative h-full w-full overflow-hidden rounded-2xl bg-slate-950">
        <div ref={mountRef} className="h-full w-full" />
        <WatchHudOverlay
          snapshot={snapshot}
          selectedCarId={selectedCarId}
          controlMode={controlMode}
          quality={quality}
          muted={muted}
          guideOpen={guideOpen}
          rivalLabel={rivalLabel}
          onSelectCar={handleSelectCar}
          onStartBattle={handleStartBattle}
          onToggleGuide={setGuideOpen}
          onToggleControlMode={handleToggleControlMode}
          onChangeQuality={handleChangeQuality}
          onToggleMute={handleToggleMute}
          onExitToLobby={onExitToLobby}
          onTriggerSkill={handleTriggerSkill}
          onDodge={handleDodge}
          onTouchDriveChange={handleTouchDriveChange}
          onClashTap={handleClashTap}
          onFireTap={handleFireTap}
          onFireHoldChange={handleFireHoldChange}
          onQuickAttack={handleQuickAttack}
          onSkipIntro={handleSkipIntro}
          onPlayAgain={handlePlayAgain}
        />
      </div>
    </LandscapeGameShell>
  );
}
