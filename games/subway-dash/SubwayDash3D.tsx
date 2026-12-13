'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { GameActionButton } from '@/components/VirtualGamepad';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import {
  createRunnerAvatar,
  createStudioRenderer,
  createSubwayTrainCar,
  RunnerRig,
} from '@/lib/three/sceneKit';
import {
  createInitialSubwayWorld,
  generateSubwayTrack,
  getEffectiveObstacleZ,
  stepLocalSubwayRunner,
  stepSubwayWorld,
} from './engine';
import {
  LANE_SPACING,
  SubwayInputAction,
  SubwayRunnerState,
  SubwayWorldSnapshot,
  TRACK_FINISH_Z,
  TRAIN_ROOF_Y,
} from './types';

interface SubwayDash3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  seed: number;
  onExitToLobby: () => void;
}

const TRAIN_PALETTES: Array<[number, number]> = [
  [0x1d4ed8, 0xf59e0b],
  [0x0f766e, 0x38bdf8],
  [0xb91c1c, 0xfef08a],
  [0x334155, 0x10b981],
];

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

export default function SubwayDash3D({
  controller,
  room,
  localPlayerId,
  isHost,
  seed,
  onExitToLobby,
}: SubwayDash3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(true);
  const [reqSent, setReqSent] = useState(false);
  const raceDistance = Math.max(400, room.settings?.subwayRaceDistance || TRACK_FINISH_Z);
  const [snapshot, setSnapshot] = useState<SubwayWorldSnapshot>(() =>
    createInitialSubwayWorld(room.players, seed, raceDistance)
  );

  const obstacles = useMemo(
    () => generateSubwayTrack(seed, raceDistance),
    [seed, raceDistance]
  );
  const worldRef = useRef<SubwayWorldSnapshot>(
    createInitialSubwayWorld(room.players, seed, raceDistance)
  );
  const remoteTargetRef = useRef<SubwayWorldSnapshot>(
    createInitialSubwayWorld(room.players, seed, raceDistance)
  );
  const lastRemoteSnapAtRef = useRef(0);
  const pendingInputsRef = useRef<Map<string, SubwayInputAction>>(new Map());
  const localGuestActionRef = useRef<SubwayInputAction>({});
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const showNamesRef = useRef(controller.getShowPlayerNames());
  const roomPlayersRef = useRef(room.players);
  useEffect(() => {
    roomPlayersRef.current = room.players;
  }, [room.players]);
  useEffect(() => {
    return controller.subscribeShowPlayerNames((v) => {
      showNamesRef.current = v;
    });
  }, [controller]);

  // Live Join-in-Progress & Kick/Leave Roster Sync on Host
  useEffect(() => {
    if (!isHost) return;
    const activeIds = new Set(room.players.map((p) => p.id));
    let changed = false;
    const prevRunners = worldRef.current.runners;
    const kept = prevRunners.filter((r) => {
      if (!activeIds.has(r.id)) {
        changed = true;
        return false;
      }
      return true;
    });
    const keptIds = new Set(kept.map((r) => r.id));
    const medianZ = kept.length > 0 ? kept[0].z : 0;
    const laneOrder: Array<-1 | 0 | 1> = [0, -1, 1];
    for (const p of room.players) {
      if (!keptIds.has(p.id)) {
        changed = true;
        const lane = laneOrder[p.slot % 3];
        kept.push({
          id: p.id,
          slot: p.slot,
          name: p.name,
          color: p.color,
          kind: p.kind,
          lane,
          laneX: lane * LANE_SPACING,
          z: Math.max(0, medianZ - 4),
          y: 0,
          vy: 0,
          speed: 0,
          rollTimer: 0,
          dashTimer: 0,
          stunTimer: 0,
          energy: 50,
          coins: 0,
          finished: false,
          finishTimeMs: null,
          rank: kept.length + 1,
          collectedCoins: [],
          hitObstacles: [],
        });
      }
    }
    if (changed) {
      worldRef.current = { ...worldRef.current, runners: kept };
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

  const dispatchAction = useCallback(
    (action: SubwayInputAction) => {
      if (action.jump) soundFx.playJump();
      if (action.roll) soundFx.playSlide();
      if (action.dash) soundFx.playDash();
      if (!isHost) {
        // Queue immediately for 60fps local Guest simulation (0ms response!)
        const cur = localGuestActionRef.current;
        localGuestActionRef.current = {
          left: cur.left || action.left,
          right: cur.right || action.right,
          jump: cur.jump || action.jump,
          roll: cur.roll || action.roll,
          dash: cur.dash || action.dash,
        };
        const me = worldRef.current.runners.find((r) => r.id === localPlayerId);
        if (me) {
          controller.sendGameInput({
            ...action,
            clientPose: {
              lane: me.lane,
              laneX: me.laneX,
              z: me.z,
              y: me.y,
              vy: me.vy,
              speed: me.speed,
              rollTimer: me.rollTimer,
            },
          });
          return;
        }
      }
      controller.sendGameInput(action);
    },
    [controller, isHost, localPlayerId]
  );

  // Release button focus on mount so Space/Arrows always control the game
  useEffect(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  // Keyboard controls (capture phase + both e.code and e.key support)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        if (!e.repeat) dispatchAction({ left: true });
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || key === 'arrowright' || key === 'd') {
        e.preventDefault();
        if (!e.repeat) dispatchAction({ right: true });
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || key === 'arrowup' || key === 'w') {
        e.preventDefault();
        if (!e.repeat) dispatchAction({ jump: true });
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS' || key === 'arrowdown' || key === 's') {
        e.preventDefault();
        if (!e.repeat) dispatchAction({ roll: true });
      } else if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || key === ' ') {
        e.preventDefault();
        if (!e.repeat) dispatchAction({ dash: true });
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [dispatchAction]);

  // Network handlers
  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameInput: (playerId, payload) => {
        if (!isHost) return;
        const inc = payload as SubwayInputAction;
        const prev = pendingInputsRef.current.get(playerId) || {};
        pendingInputsRef.current.set(playerId, {
          left: prev.left || inc.left,
          right: prev.right || inc.right,
          jump: prev.jump || inc.jump,
          roll: prev.roll || inc.roll,
          dash: prev.dash || inc.dash,
          clientPose: inc.clientPose ?? prev.clientPose,
        });
      },
      onGameState: (_tick, payload) => {
        if (isHost) return;
        const remote = payload as SubwayWorldSnapshot;
        if (remote && Array.isArray(remote.runners)) {
          if (
            remote.phase === 'RACING' &&
            remoteTargetRef.current.phase === 'RACING' &&
            remote.elapsedMs < remoteTargetRef.current.elapsedMs
          ) {
            return;
          }
          remoteTargetRef.current = remote;
          lastRemoteSnapAtRef.current = performance.now();
          if (remote.phase === 'FINISHED' && worldRef.current.phase !== 'FINISHED') {
            soundFx.playFinish();
          }
        }
      },
    });
  }, [controller, isHost]);

  // Guest 30Hz lightweight pose heartbeat so Host always sees Guest's exact lane/jump/roll
  useEffect(() => {
    if (isHost) return;
    const timer = window.setInterval(() => {
      const world = worldRef.current;
      if (world.phase === 'FINISHED') return;
      const me = world.runners.find((r) => r.id === localPlayerId);
      if (!me || me.finished) return;
      controller.sendGameInput({
        clientPose: {
          lane: me.lane,
          laneX: me.laneX,
          z: me.z,
          y: me.y,
          vy: me.vy,
          speed: me.speed,
          rollTimer: me.rollTimer,
        },
      });
    }, 33);
    return () => window.clearInterval(timer);
  }, [controller, isHost, localPlayerId]);

  // Authoritative 30Hz Host physics loop
  useEffect(() => {
    if (!isHost) return;
    let lastTime = performance.now();
    let lastBroadcast = 0;
    let tick = 0;

    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.5, Math.max(0.005, (now - lastTime) / 1000));
      lastTime = now;

      const { next, events } = stepSubwayWorld(
        worldRef.current,
        obstacles,
        pendingInputsRef.current,
        dt
      );
      pendingInputsRef.current.clear();
      worldRef.current = next;

      for (const ev of events) {
        if (ev.type === 'countdown') soundFx.playCountdown(false);
        if (ev.type === 'go') soundFx.playCountdown(true);
        if (ev.type === 'coin' && ev.playerId === localPlayerId) soundFx.playOrb();
        if (ev.type === 'hit' && ev.playerId === localPlayerId) soundFx.playHit();
        if (ev.type === 'finish' && ev.playerId === localPlayerId) soundFx.playFinish();
      }

      tick++;
      const syncMs = controller.getRecommendedSyncIntervalMs();
      if (now - lastBroadcast >= syncMs || events.length > 0 || next.phase !== 'RACING') {
        lastBroadcast = now;
        controller.broadcastGameState(tick, next);
      }
    }, 33);

    return () => window.clearInterval(timer);
  }, [controller, isHost, localPlayerId, obstacles]);

  // Dedicated Three.js 3D Scene Lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x93c5fd);
    scene.fog = new THREE.Fog(0x93c5fd, 42, 165);

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      260
    );

    const studio = createStudioRenderer(container, scene);

    // Balanced daylight 3-point lighting
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7ed, 1.45);
    sun.position.set(18, 36, 22);
    if (!studio.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    scene.add(sun);

    // Ground gravel corridor (extends well beyond playable finish)
    const finishZ = raceDistance;
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x3f4756, roughness: 0.92 });
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(36, finishZ + 220),
      groundMat
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -(finishZ / 2 - 40));
    ground.receiveShadow = true;
    scene.add(ground);

    // 3 Railway Track beds + gleaming steel rails
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.85,
    });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x262d3a, roughness: 0.95 });
    for (const lane of [-1, 0, 1]) {
      const lx = lane * LANE_SPACING;
      const bed = new THREE.Mesh(
        new THREE.BoxGeometry(2.7, 0.06, finishZ + 160),
        bedMat
      );
      bed.position.set(lx, 0.03, -(finishZ / 2 - 40));
      scene.add(bed);

      for (const offset of [-0.75, 0.75]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.14, finishZ + 160),
          railMat
        );
        rail.position.set(lx + offset, 0.11, -(finishZ / 2 - 40));
        scene.add(rail);
      }
    }

    // Wooden railway sleepers (InstancedMesh for crisp 60fps performance)
    const sleeperCount = Math.min(960, Math.ceil((finishZ + 100) / 3.3));
    const sleeperGeo = new THREE.BoxGeometry(2.2, 0.08, 0.34);
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount * 3);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < sleeperCount; i++) {
      const zPos = 15 - i * 3.3;
      for (const lane of [-1, 0, 1]) {
        dummy.position.set(lane * LANE_SPACING, 0.07, zPos);
        dummy.updateMatrix();
        sleeperInst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    sleeperInst.instanceMatrix.needsUpdate = true;
    sleeperInst.frustumCulled = false;
    scene.add(sleeperInst);

    // Low-poly side city skyline + railway corridor walls (InstancedMesh)
    const sideBuildingCount = Math.min(310, Math.ceil((finishZ + 120) / 10.5));
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const bMat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.1 });
    const buildings = new THREE.InstancedMesh(bGeo, bMat, sideBuildingCount * 2);
    const paletteColors = [0x475569, 0x64748b, 0x3b4d63, 0x7c5848, 0x4b5c6b];
    const tmpColor = new THREE.Color();
    let bIdx = 0;
    for (let i = 0; i < sideBuildingCount; i++) {
      const zPos = 10 - i * 10.5;
      for (const side of [-1, 1]) {
        const h = 7 + ((i * 7 + (side > 0 ? 3 : 1)) % 14);
        const w = 5.5 + ((i * 3) % 4);
        dummy.position.set(side * (9.5 + w / 2), h / 2, zPos);
        dummy.scale.set(w, h, 8.2);
        dummy.updateMatrix();
        buildings.setMatrixAt(bIdx, dummy.matrix);
        tmpColor.setHex(paletteColors[(i + (side > 0 ? 2 : 0)) % paletteColors.length]);
        buildings.setColorAt(bIdx, tmpColor);
        bIdx++;
      }
    }
    buildings.instanceMatrix.needsUpdate = true;
    if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
    buildings.frustumCulled = false;
    scene.add(buildings);

    // Overhead signal gantries every 95m (lean draw calls)
    const gantryMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.5,
      metalness: 0.6,
    });
    const postGeo = new THREE.BoxGeometry(0.45, 7.2, 0.45);
    const beamGeo = new THREE.BoxGeometry(12.8, 0.5, 0.5);
    for (let z = 40; z < finishZ; z += 95) {
      const g = new THREE.Group();
      const postL = new THREE.Mesh(postGeo, gantryMat);
      postL.position.set(-6.2, 3.6, 0);
      const postR = new THREE.Mesh(postGeo, gantryMat);
      postR.position.set(6.2, 3.6, 0);
      const beam = new THREE.Mesh(beamGeo, gantryMat);
      beam.position.set(0, 7.0, 0);
      g.add(postL, postR, beam);
      g.position.z = -z;
      scene.add(g);
    }

    // Finish Archway
    const finishGroup = new THREE.Group();
    const archMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.5,
    });
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 8.5, 0.9), archMat);
    pillarL.position.set(-6.2, 4.25, 0);
    const pillarR = pillarL.clone();
    pillarR.position.x = 6.2;
    const banner = new THREE.Mesh(new THREE.BoxGeometry(13.4, 1.4, 0.9), archMat);
    banner.position.set(0, 8.2, 0);
    finishGroup.add(pillarL, pillarR, banner);
    finishGroup.position.z = -finishZ;
    scene.add(finishGroup);

    // Build all Track Obstacles (3D Trains, Boarding Ramps, Barriers, Gold Coins)
    const movingTrainMeshes: Array<{ obs: (typeof obstacles)[number]; mesh: THREE.Object3D }> = [];
    const coinMeshes = new Map<number, THREE.Mesh>();

    const lowBarrierMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
    const stripeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.45,
      metalness: 0.35,
    });
    const coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.14, 14);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.85,
    });

    for (const obs of obstacles) {
      const lx = obs.lane * LANE_SPACING;
      if (obs.kind === 'train_static' || obs.kind === 'train_moving' || obs.kind === 'train_ramp') {
        const [pCol, sCol] = TRAIN_PALETTES[obs.colorIndex % TRAIN_PALETTES.length];
        const train = createSubwayTrainCar(pCol, sCol, obs.length);
        train.position.set(lx, 0, -(obs.z + obs.length / 2));
        scene.add(train);

        if (obs.kind === 'train_moving') {
          movingTrainMeshes.push({ obs, mesh: train });
        }

        if (obs.kind === 'train_ramp') {
          // Angled boarding ramp directly in front of the train
          const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.25, 7.6), rampMat);
          ramp.rotation.x = Math.atan2(TRAIN_ROOF_Y, 7);
          ramp.position.set(lx, TRAIN_ROOF_Y / 2, -(obs.z - 3.5));
          scene.add(ramp);
        }
      } else if (obs.kind === 'low_barrier') {
        const g = new THREE.Group();
        const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.35), lowBarrierMat);
        bar.position.y = 0.7;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.22, 0.38), stripeWhiteMat);
        stripe.position.y = 0.82;
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.3), gantryMat);
        legL.position.set(-1.1, 0.35, 0);
        const legR = legL.clone();
        legR.position.x = 1.1;
        g.add(bar, stripe, legL, legR);
        g.position.set(lx, 0, -obs.z);
        scene.add(g);
      } else if (obs.kind === 'high_barrier') {
        const g = new THREE.Group();
        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.7, 0.22), gantryMat);
        postL.position.set(-1.25, 1.35, 0);
        const postR = postL.clone();
        postR.position.x = 1.25;
        const sign = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.05, 0.28), lowBarrierMat);
        sign.position.y = 2.05;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.2, 0.31), stripeWhiteMat);
        stripe.position.y = 1.68;
        g.add(postL, postR, sign, stripe);
        g.position.set(lx, 0, -obs.z);
        scene.add(g);
      } else if (obs.kind === 'coin') {
        const coin = new THREE.Mesh(coinGeo, coinMat);
        coin.position.set(lx, obs.y ?? 1.0, -obs.z);
        scene.add(coin);
        coinMeshes.set(obs.id, coin);
      }
    }

    // Build Runner Avatars for all 1-10 players (NEVER show own player name above own head)
    const runnerRigs = new Map<string, RunnerRig>();
    const stridePhases = new Map<string, number>();
    const ensureRig = (r: SubwayRunnerState) => {
      let rig = runnerRigs.get(r.id);
      if (!rig) {
        const rp = roomPlayersRef.current.find((pl) => pl.id === r.id);
        const showLabel = r.id !== localPlayerId && showNamesRef.current;
        rig = createRunnerAvatar(r.color, `P${r.slot} ${r.name}`, rp?.avatar, showLabel);
        scene.add(rig.root);
        runnerRigs.set(r.id, rig);
        stridePhases.set(r.id, r.slot * 0.8);
      }
      return rig;
    };

    for (const r of worldRef.current.runners) {
      ensureRig(r);
    }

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

      // 60fps Distributed Local Simulation for Guest + Smooth Interpolation for Other Runners
      if (!isHost) {
        const target = remoteTargetRef.current;
        const cur = worldRef.current;
        const snapAge = lastRemoteSnapAtRef.current > 0
          ? Math.min(0.14, Math.max(0, (now - lastRemoteSnapAtRef.current) / 1000))
          : 0;
        const lerp = 1 - Math.exp(-15 * dt);
        const softZ = 1 - Math.exp(-4.5 * dt);
        const pendingLocal = localGuestActionRef.current;
        localGuestActionRef.current = {};
        const simElapsedSec = (target.elapsedMs + snapAge * 1000) / 1000;

        const blended = target.runners.map((tr) => {
          const cr = cur.runners.find((x) => x.id === tr.id);
          if (!cr) return tr;

          if (tr.id === localPlayerId && !tr.finished && target.phase !== 'FINISHED') {
            // Run full 60fps local runner physics (0ms lane swap, jump, roll, train roof surfing!)
            const stepped = stepLocalSubwayRunner(
              {
                ...cr,
                coins: tr.coins,
                collectedCoins: tr.collectedCoins,
                hitObstacles: tr.hitObstacles,
                rank: tr.rank,
                finished: tr.finished,
                finishTimeMs: tr.finishTimeMs,
                energy: tr.energy,
                dashTimer: Math.max(cr.dashTimer, tr.dashTimer),
                stunTimer: tr.stunTimer > 0.1 ? tr.stunTimer : cr.stunTimer,
              },
              target.phase,
              simElapsedSec,
              obstacles,
              pendingLocal,
              dt,
              raceDistance
            );
            const predZ = target.phase === 'RACING' ? tr.z + tr.speed * snapAge : tr.z;
            const zErr = Math.abs(predZ - stepped.z);
            if (tr.stunTimer > 0.1 || zErr > 8) {
              stepped.z = stepped.z + (predZ - stepped.z) * lerp;
              stepped.speed = tr.speed;
            } else if (zErr > 0.25) {
              stepped.z = stepped.z + (predZ - stepped.z) * softZ;
            }
            return stepped;
          }

          const predZ = target.phase === 'RACING' && !tr.finished ? tr.z + tr.speed * snapAge : tr.z;
          const predY = Math.max(0, tr.y + tr.vy * snapAge);
          return {
            ...tr,
            laneX: cr.laneX + (tr.laneX - cr.laneX) * lerp,
            z: cr.z + (predZ - cr.z) * lerp,
            y: cr.y + (predY - cr.y) * lerp,
          };
        });
        worldRef.current = {
          ...target,
          elapsedMs: target.elapsedMs + snapAge * 1000,
          runners: blended,
        };
      }

      const world = worldRef.current;
      const elapsedSec = world.elapsedMs / 1000;

      // Update moving trains
      for (const item of movingTrainMeshes) {
        const ez = getEffectiveObstacleZ(item.obs, elapsedSec);
        item.mesh.position.z = -(ez + item.obs.length / 2);
      }

      // Spin coins & hide coins collected by local player
      const localRunner =
        world.runners.find((r) => r.id === localPlayerId) || world.runners[0];
      const collectedSet = new Set(localRunner?.collectedCoins ?? []);
      coinMeshes.forEach((mesh, id) => {
        mesh.visible = !collectedSet.has(id);
        if (mesh.visible) {
          mesh.rotation.y += dt * 3.2;
        }
      });

      // Smooth 60fps delta-driven running & low crouch-slide animations
      const damp = Math.min(1, dt * 16);
      for (const r of world.runners) {
        const rig = ensureRig(r);
        rig.root.position.set(r.laneX, r.y, -r.z);
        rig.labelSprite.visible = r.id !== localPlayerId && showNamesRef.current;

        const isRolling = r.rollTimer > 0;
        const isDashing = r.dashTimer > 0;
        const onSurface = r.y <= 0.28 || Math.abs(r.y - TRAIN_ROOF_Y) <= 0.4;
        const isRunning = world.phase === 'RACING' && !r.finished && onSurface && !isRolling;

        rig.hoverboard.visible = isDashing;

        if (isRolling) {
          // Low flat baseball/parkour crouch-slide underneath high barriers
          rig.bodyGroup.scale.y += (0.58 - rig.bodyGroup.scale.y) * damp;
          rig.bodyGroup.position.y += (-0.34 - rig.bodyGroup.position.y) * damp;
          rig.bodyGroup.rotation.x += (-0.82 - rig.bodyGroup.rotation.x) * damp;
          rig.leftLeg.rotation.x += (1.15 - rig.leftLeg.rotation.x) * damp;
          rig.rightLeg.rotation.x += (-0.42 - rig.rightLeg.rotation.x) * damp;
          rig.leftArm.rotation.x += (-0.95 - rig.leftArm.rotation.x) * damp;
          rig.rightArm.rotation.x += (0.75 - rig.rightArm.rotation.x) * damp;
        } else if (isDashing) {
          rig.bodyGroup.scale.y += (1.0 - rig.bodyGroup.scale.y) * damp;
          rig.bodyGroup.position.y += (0.22 - rig.bodyGroup.position.y) * damp;
          rig.bodyGroup.rotation.x += (0.12 - rig.bodyGroup.rotation.x) * damp;
          rig.leftLeg.rotation.x += (0.2 - rig.leftLeg.rotation.x) * damp;
          rig.rightLeg.rotation.x += (-0.2 - rig.rightLeg.rotation.x) * damp;
          rig.leftArm.rotation.x += (-0.45 - rig.leftArm.rotation.x) * damp;
          rig.rightArm.rotation.x += (-0.45 - rig.rightArm.rotation.x) * damp;
        } else if (isRunning) {
          const prevPhase = stridePhases.get(r.id) ?? 0;
          const nextPhase = prevPhase + dt * Math.max(9.5, r.speed * 0.46);
          stridePhases.set(r.id, nextPhase);
          const swing = Math.sin(nextPhase) * 0.92;
          const bob = Math.abs(Math.cos(nextPhase)) * 0.08;

          rig.bodyGroup.scale.y += (1.0 - rig.bodyGroup.scale.y) * damp;
          rig.bodyGroup.position.y += (bob - rig.bodyGroup.position.y) * damp;
          rig.bodyGroup.rotation.x += (0.14 - rig.bodyGroup.rotation.x) * damp;
          rig.leftLeg.rotation.x = swing;
          rig.rightLeg.rotation.x = -swing;
          rig.leftArm.rotation.x = -swing * 0.88;
          rig.rightArm.rotation.x = swing * 0.88;
        } else if (world.phase === 'RACING' && !r.finished) {
          // Airborne jump pose
          rig.bodyGroup.scale.y += (1.0 - rig.bodyGroup.scale.y) * damp;
          rig.bodyGroup.position.y += (0 - rig.bodyGroup.position.y) * damp;
          rig.bodyGroup.rotation.x += (0.06 - rig.bodyGroup.rotation.x) * damp;
          rig.leftLeg.rotation.x += (0.48 - rig.leftLeg.rotation.x) * damp;
          rig.rightLeg.rotation.x += (-0.38 - rig.rightLeg.rotation.x) * damp;
          rig.leftArm.rotation.x += (-0.85 - rig.leftArm.rotation.x) * damp;
          rig.rightArm.rotation.x += (-0.55 - rig.rightArm.rotation.x) * damp;
        } else {
          // Idle / Ready stance
          rig.bodyGroup.scale.y += (1.0 - rig.bodyGroup.scale.y) * damp;
          rig.bodyGroup.position.y += (0 - rig.bodyGroup.position.y) * damp;
          rig.bodyGroup.rotation.x += (0 - rig.bodyGroup.rotation.x) * damp;
          rig.leftLeg.rotation.x += (0 - rig.leftLeg.rotation.x) * damp;
          rig.rightLeg.rotation.x += (0 - rig.rightLeg.rotation.x) * damp;
          rig.leftArm.rotation.x += (0 - rig.leftArm.rotation.x) * damp;
          rig.rightArm.rotation.x += (0 - rig.rightArm.rotation.x) * damp;
        }

        rig.shadow.position.y = Math.max(0.03, -r.y + 0.03);
      }

      // Smooth 3rd-person Subway Surfers chase camera behind local runner
      if (localRunner) {
        const desiredFov = localRunner.dashTimer > 0 ? 74 : 62;
        if (Math.abs(camera.fov - desiredFov) > 0.15) {
          camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 7, dt);
          camera.updateProjectionMatrix();
        }
        _camPos.set(localRunner.laneX * 0.65, localRunner.y + 5.6, -localRunner.z + 9.2);
        camera.position.lerp(_camPos, Math.min(1, dt * 10));
        _camTarget.set(localRunner.laneX * 0.5, localRunner.y + 1.8, -localRunner.z - 14);
        camera.lookAt(_camTarget);
      }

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
  }, [isHost, localPlayerId, obstacles, raceDistance]);

  const localRunner =
    snapshot.runners.find((r) => r.id === localPlayerId) || snapshot.runners[0];

  const handlePlayAgain = () => {
    if (!isHost) return;
    controller.startGame(Math.floor(Math.random() * 1_000_000));
  };

  const handleExit = () => {
    if (isHost) controller.returnToLobby();
    else onExitToLobby();
  };

  return (
    <LandscapeGameShell gameTitle="Subway Dash 3D">
      <div className="relative h-full w-full overflow-hidden bg-[#0B1120]">
        {/* Dedicated WebGL Mount */}
      <div
        ref={mountRef}
        onPointerDown={(e) => {
          touchStartRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const start = touchStartRef.current;
          if (!start) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (Math.abs(dx) < 28 && Math.abs(dy) < 28) return;
          touchStartRef.current = null;
          if (Math.abs(dx) > Math.abs(dy)) {
            dispatchAction(dx < 0 ? { left: true } : { right: true });
          } else {
            dispatchAction(dy < 0 ? { jump: true } : { roll: true });
          }
        }}
        onPointerUp={() => {
          touchStartRef.current = null;
        }}
        onPointerCancel={() => {
          touchStartRef.current = null;
        }}
        className="h-full w-full touch-none select-none"
      />

      {/* Minimal Top HUD Bar (Icon-only Back Button) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#0B1120]/90 px-2.5 py-1.5">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Back to Lobby"
            onClick={handleExit}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:text-amber-400 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="font-display text-sm sm:text-base font-bold text-white whitespace-nowrap">
            Subway Dash 3D
          </span>
          <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">
            {snapshot.runners.length}P
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-3.5 rounded-xl border border-white/15 bg-[#0B1120]/90 px-3.5 py-2 text-xs">
          <span className="font-mono font-bold text-amber-400 tabular-nums">
            #{localRunner?.rank ?? 1}/{snapshot.runners.length}
          </span>
          <span className="font-mono text-white tabular-nums">
            {Math.max(0, Math.round(localRunner?.z ?? 0))}m / {raceDistance}m
          </span>
          <span className="font-mono text-amber-300 tabular-nums">
            {localRunner?.coins ?? 0} Coins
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

      {/* Countdown Overlay */}
      {snapshot.phase === 'COUNTDOWN' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-slate-950/35">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
              3-Track Train Sprint
            </p>
            <p className="font-display text-8xl font-bold text-white tabular-nums">
              {Math.max(1, Math.ceil(snapshot.countdownSec * 2))}
            </p>
          </div>
        </div>
      )}

      {/* Finished Podium Modal — Ranked by Average of Finish Speed & Collected Coins */}
      {snapshot.phase === 'FINISHED' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#131C31] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-amber-400" />
                  <h3 className="font-display text-2xl font-bold text-white">
                    Race Podium ({raceDistance}m)
                  </h3>
                </div>
                <p className="text-[11px] text-slate-400">
                  Ranked by Average of Finish Time &amp; Collected Coins
                </p>
              </div>
              <span className="text-xs text-slate-400 tabular-nums">
                {snapshot.runners.length} Racers
              </span>
            </div>

            <div className="my-4 max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {[...snapshot.runners]
                .sort((a, b) => a.rank - b.rank)
                .map((r) => {
                  const medal =
                    r.rank === 1 ? '1st' : r.rank === 2 ? '2nd' : r.rank === 3 ? '3rd' : `#${r.rank}`;
                  return (
                    <div
                      key={r.id}
                      className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${
                        r.id === localPlayerId
                          ? 'bg-amber-500/20 border border-amber-500/40 text-white'
                          : 'bg-[#0B1120] text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-7 font-mono font-bold text-amber-400">{medal}</span>
                        <span
                          className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950"
                          style={{ backgroundColor: r.color }}
                        >
                          P{r.slot}
                        </span>
                        <span className="font-medium truncate max-w-[115px]">{r.name}</span>
                      </div>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {r.coins}c · {r.finishTimeMs !== null ? `${(r.finishTimeMs / 1000).toFixed(1)}s` : '—'} ·{' '}
                        <strong className="text-emerald-300">{r.avgScore ?? 0}</strong>
                      </span>
                    </div>
                  );
                })}
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleExit}
                className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Exit
              </button>
              {isHost ? (
                <button
                  type="button"
                  onClick={handlePlayAgain}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Play Again
                </button>
              ) : room.roomMode === 'democratic' ? (
                <button
                  type="button"
                  disabled={reqSent}
                  onClick={() => {
                    controller.sendDemocraticRequest('play_again', 'Play Again (Subway Dash)');
                    setReqSent(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {reqSent ? 'Requested ✓' : 'Request Play Again'}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 w-[min(700px,96%)] -translate-x-1/2">
        <div className="flex justify-center">
          <button
            type="button"
            tabIndex={-1}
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
              <span>WASD / Arrows / Swipe on Track</span>
              <span className="font-mono text-amber-400 tabular-nums">
                Hoverboard {Math.round(localRunner?.energy ?? 0)}%
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              <GameActionButton
                label="Left"
                iconOnly
                icon={<ArrowLeft className="h-6 w-6" />}
                onPress={() => dispatchAction({ left: true })}
                className="min-h-[54px]"
              />
              <GameActionButton
                label="Jump"
                iconOnly
                icon={<ArrowUp className="h-6 w-6 text-sky-400" />}
                onPress={() => dispatchAction({ jump: true })}
                className="min-h-[54px]"
              />
              <GameActionButton
                label="Roll"
                iconOnly
                icon={<ArrowDown className="h-6 w-6 text-emerald-400" />}
                onPress={() => dispatchAction({ roll: true })}
                className="min-h-[54px]"
              />
              <GameActionButton
                label="Right"
                iconOnly
                icon={<ArrowRight className="h-6 w-6" />}
                onPress={() => dispatchAction({ right: true })}
                className="min-h-[54px]"
              />
              <GameActionButton
                label="Boost"
                iconOnly
                variant={(localRunner?.energy ?? 0) >= 45 ? 'primary' : 'default'}
                icon={<Zap className="h-6 w-6" />}
                onPress={() => dispatchAction({ dash: true })}
                className="min-h-[54px]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
    </LandscapeGameShell>
  );
}
