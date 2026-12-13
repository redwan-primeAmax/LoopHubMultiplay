'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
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
import { GameActionButton, JoystickVector, VirtualJoystick } from '@/components/VirtualGamepad';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import { createBumperKart, createStudioRenderer } from '@/lib/three/sceneKit';
import { createInitialBumperWorld, stepBumperWorld, stepLocalBumperKart } from './engine';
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

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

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
  const lastRemoteSnapAtRef = useRef(0);
  const inputsRef = useRef<Map<string, BumperInput>>(new Map());
  const joystickRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const localInputRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    ramQueued: false,
    ramLocalQueued: false,
  });
  const roomPlayersRef = useRef(room.players);
  useEffect(() => {
    roomPlayersRef.current = room.players;
  }, [room.players]);

  // Live Join-in-Progress & Kick/Leave Roster Sync on Host
  useEffect(() => {
    if (!isHost) return;
    const activeIds = new Set(room.players.map((p) => p.id));
    let changed = false;
    const kept = worldRef.current.karts.filter((k) => {
      if (!activeIds.has(k.id)) {
        changed = true;
        return false;
      }
      return true;
    });
    const keptIds = new Set(kept.map((k) => k.id));
    const safeR = Math.max(2, worldRef.current.arenaRadius * 0.45);
    for (const p of room.players) {
      if (!keptIds.has(p.id)) {
        changed = true;
        const ang = (p.slot / 10) * Math.PI * 2;
        const sx = Math.cos(ang) * safeR;
        const sz = Math.sin(ang) * safeR;
        kept.push({
          id: p.id,
          slot: p.slot,
          name: p.name,
          color: p.color,
          kind: p.kind,
          x: sx,
          y: 0,
          z: sz,
          vx: 0,
          vy: 0,
          vz: 0,
          rotY: Math.atan2(sx, sz),
          ramTimer: 0,
          ramCooldown: 0,
          eliminated: false,
          eliminatedAtMs: null,
          knockouts: 0,
          lastHitBy: null,
        });
      }
    }
    if (changed) {
      worldRef.current = { ...worldRef.current, karts: kept };
      controller.broadcastGameState(
        Date.now() & 0xfffff,
        { ...worldRef.current, __full: true },
        { reliable: true }
      );
      setSnapshot({ ...worldRef.current });
    }
  }, [isHost, room.players, controller]);

  const toggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  const triggerRam = useCallback(() => {
    localInputRef.current.ramQueued = true;
    localInputRef.current.ramLocalQueued = true;
    soundFx.playDash();
  }, []);

  // Release button focus on mount so Space/Arrows always control the kart
  useEffect(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  // Capture-phase keyboard listeners + blur safety reset
  useEffect(() => {
    const clearKeys = () => {
      localInputRef.current.up = false;
      localInputRef.current.down = false;
      localInputRef.current.left = false;
      localInputRef.current.right = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const key = e.key.toLowerCase();

      if (e.code === 'KeyW' || e.code === 'ArrowUp' || key === 'w' || key === 'arrowup') {
        e.preventDefault();
        localInputRef.current.up = true;
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown' || key === 's' || key === 'arrowdown') {
        e.preventDefault();
        localInputRef.current.down = true;
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft' || key === 'a' || key === 'arrowleft') {
        e.preventDefault();
        localInputRef.current.left = true;
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || key === 'd' || key === 'arrowright') {
        e.preventDefault();
        localInputRef.current.right = true;
      } else if (
        e.code === 'Space' ||
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        key === ' '
      ) {
        e.preventDefault();
        if (!e.repeat) {
          triggerRam();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (e.code === 'KeyW' || e.code === 'ArrowUp' || key === 'w' || key === 'arrowup') {
        localInputRef.current.up = false;
      }
      if (e.code === 'KeyS' || e.code === 'ArrowDown' || key === 's' || key === 'arrowdown') {
        localInputRef.current.down = false;
      }
      if (e.code === 'KeyA' || e.code === 'ArrowLeft' || key === 'a' || key === 'arrowleft') {
        localInputRef.current.left = false;
      }
      if (e.code === 'KeyD' || e.code === 'ArrowRight' || key === 'd' || key === 'arrowright') {
        localInputRef.current.right = false;
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', clearKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', clearKeys);
    };
  }, [triggerRam]);

  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameInput: (playerId, payload) => {
        if (!isHost) return;
        const inc = payload as BumperInput;
        const prev = inputsRef.current.get(playerId);
        inputsRef.current.set(playerId, {
          moveX: inc.moveX,
          moveZ: inc.moveZ,
          ram: Boolean(prev?.ram || inc.ram),
          clientPose: inc.clientPose ?? prev?.clientPose,
        });
      },
      onGameState: (_tick, payload) => {
        if (isHost) return;
        const remote = payload as BumperWorldSnapshot;
        if (remote && Array.isArray(remote.karts)) {
          remoteTargetRef.current = remote;
          lastRemoteSnapAtRef.current = performance.now();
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
      const joy = joystickRef.current;
      const keyX = (li.right ? 1 : 0) - (li.left ? 1 : 0);
      const keyZ = (li.down ? 1 : 0) - (li.up ? 1 : 0);
      const payload: BumperInput = {
        moveX: Math.max(-1, Math.min(1, keyX + joy.x)),
        moveZ: Math.max(-1, Math.min(1, keyZ - joy.y)),
        ram: li.ramQueued,
      };
      if (!isHost && worldRef.current.phase === 'PLAYING') {
        const me = worldRef.current.karts.find((k) => k.id === localPlayerId);
        if (me && !me.eliminated) {
          payload.clientPose = {
            x: me.x,
            z: me.z,
            vx: me.vx,
            vz: me.vz,
            rotY: me.rotY,
          };
        }
      }
      li.ramQueued = false;
      controller.sendGameInput(payload);
    }, isHost ? 33 : 40);
    return () => window.clearInterval(timer);
  }, [controller, isHost, localPlayerId]);

  useEffect(() => {
    if (!isHost) return;
    let lastTime = performance.now();
    let tick = 0;

    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.5, Math.max(0.005, (now - lastTime) / 1000));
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
      if (tick % 2 === 0 || bumpOccurred || knockoutOccurred || next.phase !== 'PLAYING') {
        controller.broadcastGameState(tick, next);
      }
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

    // Build Bumper Karts (with custom CharacterProfile colors)
    const kartMeshes = new Map<string, THREE.Group>();
    const ensureKart = (k: BumperKartState) => {
      let m = kartMeshes.get(k.id);
      if (!m) {
        const rp = roomPlayersRef.current.find((pl) => pl.id === k.id);
        m = createBumperKart(k.color, `P${k.slot} ${k.name}`, rp?.avatar);
        scene.add(m);
        kartMeshes.set(k.id, m);
      }
      return m;
    };
    worldRef.current.karts.forEach(ensureKart);

    camera.position.set(0, 24, 28);
    camera.lookAt(0, 0, 0);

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
        // 60fps Distributed Local Kart Physics for Guest + Authoritative Knockback Sync
        const target = remoteTargetRef.current;
        const cur = worldRef.current;
        const snapAge = lastRemoteSnapAtRef.current > 0
          ? Math.min(0.14, Math.max(0, (now - lastRemoteSnapAtRef.current) / 1000))
          : 0;
        const lerp = 1 - Math.exp(-15 * dt);
        const soft = 1 - Math.exp(-3.5 * dt);
        const li = localInputRef.current;
        const joy = joystickRef.current;
        const localMx = Math.max(-1, Math.min(1, (li.right ? 1 : 0) - (li.left ? 1 : 0) + joy.x));
        const localMz = Math.max(-1, Math.min(1, (li.down ? 1 : 0) - (li.up ? 1 : 0) - joy.y));
        const localRam = li.ramLocalQueued;
        li.ramLocalQueued = false;

        const blended = target.karts.map((tk) => {
          const ck = cur.karts.find((x) => x.id === tk.id);
          if (!ck) return tk;

          if (tk.id === localPlayerId && !tk.eliminated && target.phase === 'PLAYING') {
            const stepped = stepLocalBumperKart(
              {
                ...ck,
                knockouts: tk.knockouts,
                lastHitBy: tk.lastHitBy,
                eliminated: tk.eliminated,
                eliminatedAtMs: tk.eliminatedAtMs,
              },
              { moveX: localMx, moveZ: localMz, ram: localRam },
              dt
            );
            const predX = tk.x + tk.vx * snapAge;
            const predZ = tk.z + tk.vz * snapAge;
            const posErr = Math.hypot(predX - stepped.x, predZ - stepped.z);
            const velErr = Math.hypot(tk.vx - stepped.vx, tk.vz - stepped.vz);
            // If Host triggered a strong bumper knockback, adopt Host velocity immediately!
            if (velErr > 9.5 || posErr > 5.0) {
              stepped.x = stepped.x + (predX - stepped.x) * lerp;
              stepped.z = stepped.z + (predZ - stepped.z) * lerp;
              stepped.vx = stepped.vx + (tk.vx - stepped.vx) * lerp;
              stepped.vz = stepped.vz + (tk.vz - stepped.vz) * lerp;
            } else if (posErr > 0.35) {
              stepped.x = stepped.x + (predX - stepped.x) * soft;
              stepped.z = stepped.z + (predZ - stepped.z) * soft;
            }
            return stepped;
          }

          const predX = tk.x + tk.vx * snapAge;
          const predZ = tk.z + tk.vz * snapAge;
          const predY = tk.y + tk.vy * snapAge;
          return {
            ...tk,
            x: ck.x + (predX - ck.x) * lerp,
            y: ck.y + (predY - ck.y) * lerp,
            z: ck.z + (predZ - ck.z) * lerp,
            rotY: lerpAngle(ck.rotY, tk.rotY, lerp),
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

      // Tight Player-Tracking Camera: follows your kart right up to & beyond the arena border!
      const me = world.karts.find((k) => k.id === localPlayerId);
      if (me && (!me.eliminated || me.y > -16)) {
        const clampedY = Math.max(-12, me.y);
        _camPos.set(me.x * 0.98, clampedY + 17.5, me.z * 0.98 + 19.5);
        _camTarget.set(me.x, clampedY + 0.4, me.z);
      } else {
        const alive = world.karts.find((k) => !k.eliminated);
        if (alive) {
          _camPos.set(alive.x * 0.92, 18.5, alive.z * 0.92 + 21);
          _camTarget.set(alive.x, 0.4, alive.z);
        } else {
          _camPos.set(0, 24, 26);
          _camTarget.set(0, 0, 0);
        }
      }
      camera.position.lerp(_camPos, 1 - Math.exp(-9.5 * dt));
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

  return (
    <LandscapeGameShell gameTitle="Bumper Ring 3D">
      <div className="relative h-full w-full overflow-hidden bg-[#0B1120]">
        <div ref={mountRef} className="h-full w-full touch-none select-none" />

      {/* Top HUD */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-[#0B1120]/90 px-3.5 py-2">
          <button
            type="button"
            tabIndex={-1}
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
            tabIndex={-1}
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
              {Math.max(1, Math.ceil(snapshot.countdownSec * 2))}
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

      {/* Ergonomic Multi-Touch Virtual Gamepad & Collapsible Controls */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-10">
        <div className="mb-1 flex justify-center">
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setDockCollapsed((v) => !v)}
            className="pointer-events-auto inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B1120]/90 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
          >
            {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
          </button>
        </div>

        {!dockCollapsed && (
          <div className="mx-auto flex max-w-4xl items-end justify-between gap-3">
            {/* Left 360° Steer Thumbstick */}
            <div className="pointer-events-auto rounded-2xl border border-white/15 bg-[#0B1120]/85 p-2.5">
              <VirtualJoystick
                label="Steer"
                onChange={(vec) => {
                  joystickRef.current = vec;
                }}
              />
            </div>

            {/* Center Status & Keyboard Hint */}
            <div className="hidden md:flex flex-col items-center gap-1 rounded-xl border border-white/15 bg-[#0B1120]/90 px-4 py-2 text-[11px] text-slate-300">
              <span>WASD / Arrows Move Anywhere · Space Turbo Ram</span>
              <span className="font-mono text-amber-400 tabular-nums">
                {me && me.ramCooldown > 0 ? `Ram CD ${me.ramCooldown.toFixed(1)}s` : 'Ram READY'}
              </span>
            </div>

            {/* Right Icon-Only Turbo Ram Button */}
            <div className="pointer-events-auto rounded-2xl border border-white/15 bg-[#0B1120]/85 p-2.5">
              <GameActionButton
                label="Turbo Ram"
                iconOnly
                badge={me && me.ramCooldown > 0 ? `${me.ramCooldown.toFixed(1)}s` : undefined}
                variant={me && me.ramCooldown <= 0 ? 'primary' : 'default'}
                icon={<Zap className="h-7 w-7" />}
                onPress={triggerRam}
                className="h-16 w-16 rounded-2xl"
              />
            </div>
          </div>
        )}
      </div>
    </div>
    </LandscapeGameShell>
  );
}
