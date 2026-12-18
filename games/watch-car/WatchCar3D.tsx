'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { MAX_PROJECTILES } from './constants';
import { createInitialBattleSnapshot, finishIntroNow, stepBattleWorld } from './engine';
import {
  ProjectileState,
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

interface WatchNetSnapshot {
  seq: number;
  phase: WatchBattleSnapshot['phase'];
  introTimer: number;
  countdown: number;
  round: WatchBattleSnapshot['round'];
  playerRounds: number;
  rivalRounds: number;
  intermissionTimer: number;
  roundElapsed: number;
  timeRemaining: number;
  slowMoTimer: number;
  slowMoScale: number;
  hitStopTimer: number;
  playerCarId: WatchCarId;
  rivalCarId: WatchCarId;
  player: WatchBattleSnapshot['player'];
  rival: WatchBattleSnapshot['rival'];
  activeProjectiles: ProjectileState[];
  pendingEffects: WatchBattleSnapshot['pendingEffects'];
  pendingAudio: WatchBattleSnapshot['pendingAudio'];
  coinDrop: WatchBattleSnapshot['coinDrop'];
  clashPrompt: WatchBattleSnapshot['clashPrompt'];
  counterWindow: number;
  cameraShake: number;
  comboCount: number;
  lastSkillBanner: WatchBattleSnapshot['lastSkillBanner'];
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function serializeNetSnapshot(snap: WatchBattleSnapshot, seq: number): WatchNetSnapshot {
  const activeProjectiles: ProjectileState[] = [];
  for (let i = 0; i < snap.projectiles.length; i++) {
    const p = snap.projectiles[i];
    if (p.active) {
      activeProjectiles.push({
        ...p,
        x: r2(p.x),
        y: r2(p.y),
        z: r2(p.z),
        vx: r2(p.vx),
        vy: r2(p.vy),
        vz: r2(p.vz),
        ttl: r2(p.ttl),
      });
    }
  }
  return {
    seq,
    phase: snap.phase,
    introTimer: r2(snap.introTimer),
    countdown: r2(snap.countdown),
    round: snap.round,
    playerRounds: snap.playerRounds,
    rivalRounds: snap.rivalRounds,
    intermissionTimer: r2(snap.intermissionTimer),
    roundElapsed: r2(snap.roundElapsed),
    timeRemaining: r2(snap.timeRemaining),
    slowMoTimer: r2(snap.slowMoTimer),
    slowMoScale: snap.slowMoScale,
    hitStopTimer: r2(snap.hitStopTimer),
    playerCarId: snap.playerCarId,
    rivalCarId: snap.rivalCarId,
    player: {
      ...snap.player,
      x: r2(snap.player.x),
      z: r2(snap.player.z),
      vx: r2(snap.player.vx),
      vz: r2(snap.player.vz),
      heading: r2(snap.player.heading),
      speed: r2(snap.player.speed),
      hp: r2(snap.player.hp),
      energy: r2(snap.player.energy),
      cooldowns: { ...snap.player.cooldowns },
    },
    rival: {
      ...snap.rival,
      x: r2(snap.rival.x),
      z: r2(snap.rival.z),
      vx: r2(snap.rival.vx),
      vz: r2(snap.rival.vz),
      heading: r2(snap.rival.heading),
      speed: r2(snap.rival.speed),
      hp: r2(snap.rival.hp),
      energy: r2(snap.rival.energy),
      cooldowns: { ...snap.rival.cooldowns },
    },
    activeProjectiles,
    pendingEffects: snap.pendingEffects,
    pendingAudio: snap.pendingAudio,
    coinDrop: snap.coinDrop,
    clashPrompt: snap.clashPrompt,
    counterWindow: r2(snap.counterWindow),
    cameraShake: r2(snap.cameraShake),
    comboCount: snap.comboCount,
    lastSkillBanner: snap.lastSkillBanner,
  };
}

function hydrateGuestProjectiles(targetPool: ProjectileState[], active: ProjectileState[]): void {
  const n = Math.min(targetPool.length, active.length);
  for (let i = 0; i < n; i++) {
    Object.assign(targetPool[i], active[i]);
    targetPool[i].active = true;
  }
  for (let i = n; i < targetPool.length; i++) {
    targetPool[i].active = false;
  }
}

function createEmptyProjectiles(): ProjectileState[] {
  return Array.from({ length: MAX_PROJECTILES }, () => ({
    active: false,
    kind: 'laser',
    element: 'electric',
    ownerId: '',
    carId: 'bluewill',
    x: 0,
    y: 0.58,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    ttl: 0,
    damage: 0,
    radius: 0.5,
    power: 1,
  }));
}

function toGuestView(net: WatchNetSnapshot, existingPool?: ProjectileState[]): WatchBattleSnapshot {
  const phase =
    net.phase === 'victory'
      ? 'defeat'
      : net.phase === 'defeat'
        ? 'victory'
        : net.phase;
  const pool = existingPool ?? createEmptyProjectiles();
  hydrateGuestProjectiles(pool, Array.isArray(net.activeProjectiles) ? net.activeProjectiles : []);
  return {
    phase,
    introTimer: net.introTimer,
    countdown: net.countdown,
    round: net.round,
    playerRounds: net.rivalRounds,
    rivalRounds: net.playerRounds,
    intermissionTimer: net.intermissionTimer,
    roundElapsed: net.roundElapsed,
    timeRemaining: net.timeRemaining,
    slowMoTimer: net.slowMoTimer,
    slowMoScale: net.slowMoScale,
    hitStopTimer: net.hitStopTimer,
    playerCarId: net.rivalCarId,
    rivalCarId: net.playerCarId,
    player: { ...net.rival, isPlayer: true, cooldowns: { ...net.rival.cooldowns } },
    rival: { ...net.player, isPlayer: false, cooldowns: { ...net.player.cooldowns } },
    projectiles: pool,
    pendingEffects: Array.isArray(net.pendingEffects) ? net.pendingEffects : [],
    pendingAudio: Array.isArray(net.pendingAudio) ? net.pendingAudio : [],
    coinDrop: net.coinDrop,
    clashPrompt: {
      ...net.clashPrompt,
      progress: 1 - (net.clashPrompt?.progress ?? 0.5),
    },
    counterWindow: net.counterWindow,
    cameraShake: net.cameraShake,
    comboCount: net.comboCount,
    lastSkillBanner: net.lastSkillBanner,
  };
}

function detectInitialQuality(): QualityPreset {
  if (typeof window === 'undefined') return 'low';
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return isTouch || window.innerWidth < 900 ? 'low' : 'balanced';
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

  const remotePlayer = room.players.find((p) => p.id !== localPlayerId && p.kind !== 'bot');
  const isMultiplayer = Boolean(remotePlayer);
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
  const guestTargetRef = useRef<WatchBattleSnapshot | null>(null);
  const lastGuestSeqRef = useRef<number>(-1);
  const lastHostBroadcastSeqRef = useRef<number>(0);
  const lastHostPhaseRef = useRef<WatchBattleSnapshot['phase']>('guide');

  const selectedCarIdRef = useRef<WatchCarId>('bluewill');
  const remoteCarIdRef = useRef<WatchCarId>('avan');
  const remoteControlModeRef = useRef<WatchControlMode>('direct');
  const remoteInputRef = useRef<WatchCarInput | null>(null);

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

  const broadcastCompact = useCallback((snap: WatchBattleSnapshot, reliable = false) => {
    if (!isMultiplayerRef.current || !isHostRef.current) return;
    lastHostBroadcastSeqRef.current += 1;
    const seq = lastHostBroadcastSeqRef.current;
    controller.broadcastGameState(seq, serializeNetSnapshot(snap, seq), { reliable });
  }, [controller]);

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
    lastHostPhaseRef.current = next.phase;
    setSnapshot({ ...next });
    setGuideOpen(false);
    broadcastCompact(next, true);
  }, [broadcastCompact]);

  // Multiplayer callbacks (Host receives Guest inputs, Guest receives Host compact snapshots)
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
          broadcastCompact(worldRef.current, true);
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
        const net = payload as WatchNetSnapshot;
        if (!net || !net.player || !net.rival) return;
        if (typeof net.seq === 'number') {
          if (net.seq <= lastGuestSeqRef.current) return;
          lastGuestSeqRef.current = net.seq;
        }

        const guestSnap = toGuestView(net, worldRef.current.projectiles);
        guestTargetRef.current = guestSnap;

        // First packet or phase change snaps immediately so intro/countdown/fight never lag behind
        const cur = worldRef.current;
        if (cur.phase !== guestSnap.phase || cur.round !== guestSnap.round) {
          worldRef.current = {
            ...guestSnap,
            player: { ...guestSnap.player, cooldowns: { ...guestSnap.player.cooldowns } },
            rival: { ...guestSnap.rival, cooldowns: { ...guestSnap.rival.cooldowns } },
          };
          if (guestSnap.phase !== 'guide' && guideOpenRef.current) {
            setGuideOpen(false);
          }
          setSnapshot(worldRef.current);
        }

        if (guestSnap.pendingAudio.length > 0) {
          for (let i = 0; i < guestSnap.pendingAudio.length; i++) {
            watchCarAudio.playEvent(guestSnap.pendingAudio[i], guestSnap.player.carId);
          }
        }
      },
    });
  }, [controller, localPlayerId, startHostMatch, broadcastCompact]);

  // Guest periodic input sync (16 Hz)
  useEffect(() => {
    if (!isMultiplayer || isHost) return;
    const timer = window.setInterval(() => {
      const payload = buildLocalNetInput();
      const hasDiscrete = Boolean(
        payload.triggerSkill || payload.dodgeDir || payload.clashTap || payload.fireTap || payload.quickAttack
      );
      pendingSkillRef.current = null;
      pendingDodgeRef.current = 0;
      pendingClashTapRef.current = false;
      pendingFireTapRef.current = false;
      pendingQuickRef.current = false;
      controller.sendGameInput(payload, hasDiscrete ? { forceReliable: true } : undefined);
    }, 60);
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
      controller.sendGameInput(
        { throttle: 0, steer: 0, dodgeDir: 0, triggerSkill: null, carId },
        { forceReliable: true }
      );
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
      controller.sendGameInput(
        {
          throttle: 0,
          steer: 0,
          dodgeDir: 0,
          triggerSkill: null,
          carId: selectedCarIdRef.current,
          startMatch: true,
        },
        { forceReliable: true }
      );
      setGuideOpen(false);
      return;
    }
    startHostMatch(selectedCarIdRef.current);
  }, [controller, startHostMatch]);

  const handleSkipIntro = useCallback(() => {
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(
        { throttle: 0, steer: 0, dodgeDir: 0, triggerSkill: null, skipIntro: true },
        { forceReliable: true }
      );
      return;
    }
    finishIntroNow(worldRef.current);
    setSnapshot({ ...worldRef.current });
    broadcastCompact(worldRef.current, true);
  }, [controller, broadcastCompact]);

  const handlePlayAgain = useCallback(() => {
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(
        {
          throttle: 0,
          steer: 0,
          dodgeDir: 0,
          triggerSkill: null,
          carId: selectedCarIdRef.current,
          startMatch: true,
        },
        { forceReliable: true }
      );
      return;
    }
    startHostMatch(selectedCarIdRef.current);
  }, [controller, startHostMatch]);

  const handleTriggerSkill = useCallback((skill: SkillId, variant: SkillVariant = 'tap') => {
    pendingSkillRef.current = { skill, variant };
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ triggerSkill: skill, skillVariant: variant }), { forceReliable: true });
      pendingSkillRef.current = null;
    }
  }, [controller, buildLocalNetInput]);

  const handleDodge = useCallback((dir: -1 | 1) => {
    pendingDodgeRef.current = dir;
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ dodgeDir: dir }), { forceReliable: true });
      pendingDodgeRef.current = 0;
    }
  }, [controller, buildLocalNetInput]);

  const handleClashTap = useCallback(() => {
    pendingClashTapRef.current = true;
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ clashTap: true }), { forceReliable: true });
      pendingClashTapRef.current = false;
    }
  }, [controller, buildLocalNetInput]);

  const handleFireTap = useCallback(() => {
    pendingFireTapRef.current = true;
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ fireTap: true }), { forceReliable: true });
      pendingFireTapRef.current = false;
    }
  }, [controller, buildLocalNetInput]);

  const handleFireHoldChange = useCallback((held: boolean) => {
    fireHeldRef.current = held;
    if (isMultiplayerRef.current && !isHostRef.current) {
      controller.sendGameInput(buildLocalNetInput({ fireHeld: held }), { forceReliable: true });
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

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const world = worldRef.current;
      const isGuestLive = isMultiplayerRef.current && !isHostRef.current;

      if (isGuestLive) {
        // Smooth guest interpolation toward latest authoritative host snapshot
        const target = guestTargetRef.current;
        if (target) {
          const alpha = Math.min(1, dt * 15);
          for (const key of ['player', 'rival'] as const) {
            const c = world[key];
            const t = target[key];
            const dist = Math.hypot(t.x - c.x, t.z - c.z);
            if (dist > 8) {
              Object.assign(c, t);
            } else {
              const nx = c.x + (t.x - c.x) * alpha;
              const nz = c.z + (t.z - c.z) * alpha;
              const nh = lerpAngle(c.heading, t.heading, alpha);
              Object.assign(c, t);
              c.x = nx;
              c.z = nz;
              c.heading = nh;
            }
          }
          world.phase = target.phase;
          world.round = target.round;
          world.playerRounds = target.playerRounds;
          world.rivalRounds = target.rivalRounds;
          world.timeRemaining = target.timeRemaining;
          world.roundElapsed = target.roundElapsed;
          world.introTimer = target.introTimer;
          world.countdown = target.countdown;
          world.intermissionTimer = target.intermissionTimer;
          world.coinDrop = target.coinDrop;
          world.clashPrompt = target.clashPrompt;
          world.counterWindow = target.counterWindow;
          world.cameraShake = target.cameraShake;
          world.comboCount = target.comboCount;
          world.lastSkillBanner = target.lastSkillBanner;
          world.pendingEffects = target.pendingEffects;
          world.pendingAudio = [];
        }
      } else if (!guideOpenRef.current) {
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
          remoteIn = r ?? { throttle: 0, steer: 0, dodgeDir: 0, triggerSkill: null };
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
          const phaseChanged = world.phase !== lastHostPhaseRef.current;
          netTimer += dt;
          if (phaseChanged || netTimer >= 0.083) {
            lastHostPhaseRef.current = world.phase;
            netTimer = 0;
            broadcastCompact(world, phaseChanged);
          }
        }
      }

      mgr.update(world, dt);

      hudTimer += dt;
      if (hudTimer >= (isGuestLive ? 0.065 : 0.055)) {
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
