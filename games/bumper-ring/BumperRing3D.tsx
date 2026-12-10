'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { soundFx } from '@/lib/audio/soundFx';
import { createBumperKart, createStudioRenderer } from '@/lib/three/sceneKit';
import { createInitialBumperWorld, stepBumperWorld } from './engine';
import { BumperInput, BumperKartState, BumperWorldSnapshot, INITIAL_ARENA_RADIUS } from './types';

interface BumperRing3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  onExitToLobby: () => void;
}

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

export default function BumperRing3D({
  controller,
  room,
  localPlayerId,
  isHost,
  onExitToLobby,
}: BumperRing3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [snapshot, setSnapshot] = useState<BumperWorldSnapshot>(() =>
    createInitialBumperWorld(room.players)
  );

  const worldRef = useRef<BumperWorldSnapshot>(createInitialBumperWorld(room.players));
  const remoteTargetRef = useRef<BumperWorldSnapshot>(createInitialBumperWorld(room.players));
  const inputsRef = useRef<Map<string, BumperInput>>(new Map());
  const localInputRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    ramQueued: false,
  });

  const toggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  const triggerRam = useCallback(() => {
    localInputRef.current.ramQueued = true;
    soundFx.playDash();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') localInputRef.current.up = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') localInputRef.current.down = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') localInputRef.current.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') localInputRef.current.right = true;
      if ((e.code === 'Space' || e.code === 'ShiftLeft') && !e.repeat) {
        e.preventDefault();
        triggerRam();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') localInputRef.current.up = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') localInputRef.current.down = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') localInputRef.current.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') localInputRef.current.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerRam]);

  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameInput: (playerId, payload) => {
        if (!isHost) return;
        const inc = payload as BumperInput;
        const prev = inputsRef.current.get(playerId);
        inputsRef.current.set(playerId, {
          forward: inc.forward,
          turn: inc.turn,
          ram: Boolean(prev?.ram || inc.ram),
        });
      },
      onGameState: (_tick, payload) => {
        if (isHost) return;
        const remote = payload as BumperWorldSnapshot;
        if (remote && Array.isArray(remote.karts)) {
          remoteTargetRef.current = remote;
          if (remote.phase === 'FINISHED' && worldRef.current.phase !== 'FINISHED') {
            soundFx.playFinish();
          }
        }
      },
    });
  }, [controller, isHost]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const li = localInputRef.current;
      const payload: BumperInput = {
        forward: (li.up ? 1 : 0) - (li.down ? 1 : 0),
        turn: (li.right ? 1 : 0) - (li.left ? 1 : 0),
        ram: li.ramQueued,
      };
      li.ramQueued = false;
      controller.sendGameInput(payload);
    }, 33);
    return () => window.clearInterval(timer);
  }, [controller]);

  useEffect(() => {
    if (!isHost) return;
    let lastTime = performance.now();
    let tick = 0;

    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTime) / 1000));
      lastTime = now;

      const { next, bumpOccurred, knockoutOccurred } = stepBumperWorld(
        worldRef.current,
        inputsRef.current,
        dt
      );
      inputsRef.current.forEach((v) => {
        v.ram = false;
      });
      worldRef.current = next;

      if (bumpOccurred) soundFx.playHit();
      if (knockoutOccurred) soundFx.playOrb();
      if (next.phase === 'FINISHED' && tick > 2) soundFx.playFinish();

      tick++;
      controller.broadcastGameState(tick, next);
    }, 33);
    return () => window.clearInterval(timer);
  }, [controller, isHost]);

  // Three.js Floating Sky Arena
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.FogExp2(0x0f172a, 0.009);

    const camera = new THREE.PerspectiveCamera(
      54,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.3,
      260
    );

    const studio = createStudioRenderer(container, scene);

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 1.0);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ed, 1.5);
    key.position.set(20, 42, 18);
    if (!studio.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
    }
    scene.add(key);

    // Distant ocean/cloud floor below the floating ring
    const belowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ color: 0x091020, roughness: 0.9 })
    );
    belowFloor.rotation.x = -Math.PI / 2;
    belowFloor.position.y = -24;
    scene.add(belowFloor);

    // Shrinking Arena Deck (scaled dynamically along X/Z!)
    const arenaGroup = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.03, 1.6, 42),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.35 })
    );
    deck.position.y = -0.8;
    deck.receiveShadow = true;
    arenaGroup.add(deck);

    // Glowing Danger Rim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.99, 0.025, 10, 48),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.7,
        roughness: 0.2,
      })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.04;
    arenaGroup.add(rim);

    // Center Arena Emblem
    const emblem = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.25, 32),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.4,
        side: THREE.DoubleSide,
      })
    );
    emblem.rotation.x = -Math.PI / 2;
    emblem.position.y = 0.03;
    arenaGroup.add(emblem);

    arenaGroup.scale.set(INITIAL_ARENA_RADIUS, 1, INITIAL_ARENA_RADIUS);
    scene.add(arenaGroup);

    // Build Bumper Karts
    const kartMeshes = new Map<string, THREE.Group>();
    const ensureKart = (k: BumperKartState) => {
      let m = kartMeshes.get(k.id);
      if (!m) {
        m = createBumperKart(k.color, `P${k.slot} ${k.name}`);
        scene.add(m);
        kartMeshes.set(k.id, m);
      }
      return m;
    };
    worldRef.current.karts.forEach(ensureKart);

    if (!studio.isSoftwareGl) {
      studio.renderer.compile(scene, camera);
    }

    const onResize = () => {
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      studio.renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    let lastFrame = performance.now();
    let lastUiSync = 0;

    const animate = () => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
      lastFrame = now;

      if (!isHost) {
        const target = remoteTargetRef.current;
        const cur = worldRef.current;
        const lerp = Math.min(1, dt * 16);
        const blended = target.karts.map((tk) => {
          const ck = cur.karts.find((x) => x.id === tk.id);
          if (!ck) return tk;
          return {
            ...tk,
            x: ck.x + (tk.x - ck.x) * lerp,
            y: ck.y + (tk.y - ck.y) * lerp,
            z: ck.z + (tk.z - ck.z) * lerp,
          };
        });
        worldRef.current = { ...target, karts: blended };
      }

      const world = worldRef.current;
      arenaGroup.scale.set(world.arenaRadius, 1, world.arenaRadius);

      for (const k of world.karts) {
        const mesh = ensureKart(k);
        mesh.position.set(k.x, k.y, k.z);
        mesh.rotation.y = k.rotY;
        mesh.rotation.z = k.eliminated ? Math.sin(now * 0.01) * 0.6 : 0;
        mesh.visible = k.y > -22;
      }

      // Dynamic Arena Camera framing local player + ring center
      const me = world.karts.find((k) => k.id === localPlayerId);
      if (me && !me.eliminated) {
        _camPos.set(me.x * 0.65, 22, me.z * 0.65 + 24);
        _camTarget.set(me.x * 0.35, 0, me.z * 0.35);
      } else {
        _camPos.set(0, 26, 28);
        _camTarget.set(0, 0, 0);
      }
      camera.position.lerp(_camPos, Math.min(1, dt * 6));
      camera.lookAt(_camTarget);

      if (now - lastUiSync > 95) {
        lastUiSync = now;
        setSnapshot(world);
      }

      studio.renderer.render(scene, camera);
      studio.scheduleNextFrame(animate);
    };

    studio.scheduleNextFrame(animate);

    return () => {
      window.removeEventListener('resize', onResize);
      studio.dispose();
    };
  }, [isHost, localPlayerId]);

  const aliveCount = snapshot.karts.filter((k) => !k.eliminated).length;
  const me = snapshot.karts.find((k) => k.id === localPlayerId);
  const winner = snapshot.karts.find((k) => k.id === snapshot.winnerId);

  const handlePlayAgain = () => {
    if (!isHost) return;
    controller.startGame(Math.floor(Math.random() * 1_000_000));
  };

  const handleExit = () => {
    if (isHost) controller.returnToLobby();
    else onExitToLobby();
  };

  const holdKey = (key: 'up' | 'down' | 'left' | 'right', val: boolean) => {
    localInputRef.current[key] = val;
  };

  return (
    <div className="relative h-[calc(100vh-76px)] min-h-[540px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0B1120]">
      <div ref={mountRef} className="h-full w-full touch-none select-none" />

      {/* Top HUD */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-[#0B1120]/90 px-3.5 py-2">
          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-amber-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Lobby
          </button>
          <span className="text-slate-600">|</span>
          <span className="font-display text-base font-bold text-white">Bumper Ring 3D</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-4 rounded-xl border border-white/15 bg-[#0B1120]/90 px-4 py-2 text-xs">
          <span className="font-mono text-amber-400 tabular-nums">
            Alive: {aliveCount}/{snapshot.karts.length}
          </span>
          <span className="font-mono text-slate-300 tabular-nums">
            Ring: {Math.round(snapshot.arenaRadius)}m
          </span>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="text-slate-300 hover:text-white"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {snapshot.phase === 'COUNTDOWN' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-slate-950/35">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
              Knock Rivals Off The Ring
            </p>
            <p className="font-display text-8xl font-bold text-white tabular-nums">
              {Math.max(1, Math.ceil(snapshot.countdownSec))}
            </p>
          </div>
        </div>
      )}

      {snapshot.phase === 'FINISHED' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#131C31] p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 border-b border-white/10 pb-3">
              <Trophy className="h-5 w-5 text-amber-400" />
              <h3 className="font-display text-2xl font-bold text-white">
                {winner ? `${winner.name} Wins!` : 'Round Over'}
              </h3>
            </div>
            <div className="my-4 max-h-56 space-y-1.5 overflow-y-auto">
              {[...snapshot.karts]
                .sort((a, b) => Number(a.eliminated) - Number(b.eliminated) || (b.eliminatedAtMs ?? 999999) - (a.eliminatedAtMs ?? 999999))
                .map((k, idx) => (
                  <div
                    key={k.id}
                    className="flex items-center justify-between rounded-lg bg-[#0B1120] px-3 py-2 text-xs text-slate-200"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-amber-400">#{idx + 1}</span>
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950"
                        style={{ backgroundColor: k.color }}
                      >
                        P{k.slot}
                      </span>
                      <span>{k.name}</span>
                    </div>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {k.knockouts} KO
                    </span>
                  </div>
                ))}
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={handleExit}
                className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Lobby
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={handlePlayAgain}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Play Again
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 w-[min(640px,95%)] -translate-x-1/2">
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="pointer-events-auto inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-white/15 bg-[#0B1120]/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
          >
            {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
          </button>
        </div>

        {!dockCollapsed && (
          <div className="pointer-events-auto rounded-xl border border-white/15 bg-[#0B1120]/92 p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
              <span>WASD / Arrows Steer · Space Turbo Ram</span>
              <span className="font-mono text-amber-400 tabular-nums">
                {me && me.ramCooldown > 0 ? `Ram CD ${me.ramCooldown.toFixed(1)}s` : 'Ram READY'}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              <button
                type="button"
                onPointerDown={() => holdKey('left', true)}
                onPointerUp={() => holdKey('left', false)}
                onPointerLeave={() => holdKey('left', false)}
                className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/10 bg-[#1E293B] text-white"
                aria-label="Steer Left"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onPointerDown={() => holdKey('up', true)}
                onPointerUp={() => holdKey('up', false)}
                onPointerLeave={() => holdKey('up', false)}
                className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/10 bg-[#1E293B] text-white"
                aria-label="Accelerate"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                onPointerDown={() => holdKey('down', true)}
                onPointerUp={() => holdKey('down', false)}
                onPointerLeave={() => holdKey('down', false)}
                className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/10 bg-[#1E293B] text-white"
                aria-label="Reverse"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                onPointerDown={() => holdKey('right', true)}
                onPointerUp={() => holdKey('right', false)}
                onPointerLeave={() => holdKey('right', false)}
                className="flex min-h-[44px] items-center justify-center rounded-lg border border-white/10 bg-[#1E293B] text-white"
                aria-label="Steer Right"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerRam();
                }}
                className={`flex min-h-[44px] items-center justify-center gap-1 rounded-lg text-xs font-semibold ${
                  me && me.ramCooldown <= 0
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                <Zap className="h-4 w-4" />
                Ram
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
