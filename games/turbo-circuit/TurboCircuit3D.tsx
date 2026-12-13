'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  Flame,
  Gauge,
  Paintbrush,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { soundFx } from '@/lib/audio/soundFx';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import { createStudioRenderer } from '@/lib/three/sceneKit';
import { createCustomRaceCar, CustomRaceCarRig } from './carMesh';
import {
  createInitialTurboWorld,
  startTurboCountdown,
  stepLocalTurboRacer,
  stepTurboWorld,
} from './engine';
import { BOOST_PADS, TRACK_CURVE, TRACK_POINTS, TRACK_WIDTH } from './track';
import {
  BodyKitType,
  CarCustomization,
  DEFAULT_CAR_CUSTOMIZATION,
  ExhaustType,
  HoodScoopType,
  LiveryType,
  RimType,
  TurboInput,
  TurboWorldSnapshot,
  UnderglowType,
  WingType,
} from './types';

interface TurboCircuit3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  onExitToLobby: () => void;
}

const PAINT_SWATCHES = [
  '#EF4444',
  '#F59E0B',
  '#10B981',
  '#38BDF8',
  '#6366F1',
  '#EC4899',
  '#F8FAFC',
  '#1E293B',
];

const ACCENT_SWATCHES = ['#F59E0B', '#38BDF8', '#10B981', '#F43F5E', '#FFFFFF', '#0F172A'];

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function buildCircuitMesh(): THREE.Group {
  const grp = new THREE.Group();

  // Grass infield & surround
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ color: 0x16422b, roughness: 0.95 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.05;
  grp.add(grass);

  // Build asphalt ribbon + apex kerbs + guardrails along TRACK_POINTS
  const n = TRACK_POINTS.length;
  const roadPos: number[] = [];
  const roadIdx: number[] = [];
  const kerbLeftPos: number[] = [];
  const kerbRightPos: number[] = [];
  const kerbIdx: number[] = [];

  const halfW = TRACK_WIDTH * 0.5;
  const kerbW = halfW + 1.1;

  for (let i = 0; i <= n; i++) {
    const s = TRACK_POINTS[i % n];
    // Left & right road edges
    roadPos.push(s.x - s.nx * halfW, 0.02, s.z - s.nz * halfW);
    roadPos.push(s.x + s.nx * halfW, 0.02, s.z + s.nz * halfW);

    kerbLeftPos.push(s.x - s.nx * kerbW, 0.03, s.z - s.nz * kerbW);
    kerbLeftPos.push(s.x - s.nx * halfW, 0.03, s.z - s.nz * halfW);

    kerbRightPos.push(s.x + s.nx * halfW, 0.03, s.z + s.nz * halfW);
    kerbRightPos.push(s.x + s.nx * kerbW, 0.03, s.z + s.nz * kerbW);

    if (i < n) {
      const a = i * 2;
      roadIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      kerbIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();
  const roadMesh = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({ color: 0x222733, roughness: 0.82 })
  );
  grp.add(roadMesh);

  const kerbGeoL = new THREE.BufferGeometry();
  kerbGeoL.setAttribute('position', new THREE.Float32BufferAttribute(kerbLeftPos, 3));
  kerbGeoL.setIndex(kerbIdx);
  kerbGeoL.computeVertexNormals();
  grp.add(
    new THREE.Mesh(
      kerbGeoL,
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 })
    )
  );

  const kerbGeoR = new THREE.BufferGeometry();
  kerbGeoR.setAttribute('position', new THREE.Float32BufferAttribute(kerbRightPos, 3));
  kerbGeoR.setIndex(kerbIdx);
  kerbGeoR.computeVertexNormals();
  grp.add(
    new THREE.Mesh(
      kerbGeoR,
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
    )
  );

  // Start / Finish Gantry
  const startPt = TRACK_CURVE.getPointAt(0);
  const startTan = TRACK_CURVE.getTangentAt(0).normalize();
  const gantry = new THREE.Group();
  gantry.position.set(startPt.x, 0, startPt.z);
  gantry.rotation.y = Math.atan2(-startTan.x, -startTan.z);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });
  [-halfW - 0.8, halfW + 0.8].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 0.9), pillarMat);
    pillar.position.set(px, 3.1, 0);
    gantry.add(pillar);
  });
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(TRACK_WIDTH + 2.4, 1.5, 1.1),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
  );
  banner.position.set(0, 5.7, 0);
  gantry.add(banner);
  const checker = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_WIDTH, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  checker.rotation.x = -Math.PI / 2;
  checker.position.y = 0.045;
  gantry.add(checker);
  grp.add(gantry);

  // Boost Pads
  for (const pad of BOOST_PADS) {
    const padMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.09, 4.6),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
    );
    padMesh.position.set(pad.x, 0.05, pad.z);
    padMesh.rotation.y = pad.rotY;
    grp.add(padMesh);
  }

  // Trackside Trees & Grandstands (Instanced for lag-free 60fps!)
  const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
  for (let i = 0; i < n; i += 24) {
    const s = TRACK_POINTS[i];
    const dist = halfW + 11;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(16, 4.8, 6), standMat);
    stand.position.set(s.x + s.nx * dist, 2.4, s.z + s.nz * dist);
    stand.rotation.y = Math.atan2(-s.tx, -s.tz);
    grp.add(stand);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.4, 7), roofMat);
    canopy.position.set(s.x + s.nx * dist, 5.1, s.z + s.nz * dist);
    canopy.rotation.y = stand.rotation.y;
    grp.add(canopy);
  }

  const treeCount = 72;
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 2.4, 6);
  const crownGeo = new THREE.ConeGeometry(2.1, 4.8, 7);
  const trunkInst = new THREE.InstancedMesh(
    trunkGeo,
    new THREE.MeshStandardMaterial({ color: 0x5c3d2e, roughness: 0.9 }),
    treeCount
  );
  const crownInst = new THREE.InstancedMesh(
    crownGeo,
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 }),
    treeCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const s = TRACK_POINTS[Math.floor((i / treeCount) * n)];
    const side = i % 2 === 0 ? -1 : 1;
    const offset = halfW + 7.5 + (i % 4) * 3.5;
    dummy.position.set(s.x + s.nx * side * offset, 1.2, s.z + s.nz * side * offset);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 4.2;
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);
  }
  grp.add(trunkInst, crownInst);

  return grp;
}

export default function TurboCircuit3D({
  controller,
  room,
  localPlayerId,
  isHost,
  onExitToLobby,
}: TurboCircuit3DProps) {
  const garageMountRef = useRef<HTMLDivElement | null>(null);
  const raceMountRef = useRef<HTMLDivElement | null>(null);

  const [muted, setMuted] = useState(false);
  const [custom, setCustom] = useState<CarCustomization>(() => {
    const meIdx = room.players.findIndex((p) => p.id === localPlayerId);
    const initialWorld = createInitialTurboWorld(room.players);
    return initialWorld.racers[Math.max(0, meIdx)]?.customization ?? DEFAULT_CAR_CUSTOMIZATION;
  });
  const [garageReady, setGarageReady] = useState(false);
  const [snapshot, setSnapshot] = useState<TurboWorldSnapshot>(() =>
    createInitialTurboWorld(room.players)
  );

  const worldRef = useRef<TurboWorldSnapshot>(createInitialTurboWorld(room.players));
  const remoteTargetRef = useRef<TurboWorldSnapshot>(createInitialTurboWorld(room.players));
  const lastRemoteSnapAtRef = useRef(0);
  const inputsMapRef = useRef<Map<string, TurboInput>>(new Map());
  const localInputRef = useRef<TurboInput>({
    gas: false,
    brake: false,
    left: false,
    right: false,
    boost: false,
    steerAxis: 0,
    customization: custom,
    garageReady: false,
  });
  const smoothSteerRef = useRef(0);
  const boostBurstUntilRef = useRef(0);
  const tickRef = useRef(0);
  const isGarage = snapshot.phase === 'GARAGE';

  const toggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  // Live Join-in-Progress & Kick/Leave Roster Sync on Host
  useEffect(() => {
    if (!isHost) return;
    const activeIds = new Set(room.players.map((p) => p.id));
    let changed = false;
    const kept = worldRef.current.racers.filter((r) => {
      if (!activeIds.has(r.id)) {
        changed = true;
        return false;
      }
      return true;
    });
    const keptIds = new Set(kept.map((r) => r.id));
    const refRacer = kept[0];
    for (const p of room.players) {
      if (!keptIds.has(p.id)) {
        changed = true;
        kept.push({
          id: p.id,
          slot: p.slot,
          name: p.name,
          isBot: p.kind === 'bot',
          ready: worldRef.current.phase !== 'GARAGE' || p.kind === 'bot',
          x: (refRacer?.x ?? 0) + (p.slot % 2 === 0 ? 3.5 : -3.5),
          z: (refRacer?.z ?? 0) + 4,
          rotY: refRacer?.rotY ?? 0,
          speed: 0,
          steerAngle: 0,
          boostFuel: 100,
          boosting: false,
          drifting: false,
          lap: refRacer?.lap ?? 1,
          trackT: refRacer?.trackT ?? 0,
          checkpoint: refRacer?.checkpoint ?? 0,
          progressScore: refRacer?.progressScore ?? 0,
          finished: false,
          finishTime: null,
          customization: {
            ...DEFAULT_CAR_CUSTOMIZATION,
            paintColor: p.avatar?.shirtColor || p.color,
            accentColor: p.avatar?.accentColor || DEFAULT_CAR_CUSTOMIZATION.accentColor,
          },
        });
      }
    }
    if (changed) {
      worldRef.current = { ...worldRef.current, racers: kept };
      tickRef.current += 1;
      controller.broadcastGameState(
        tickRef.current,
        { ...worldRef.current, __full: true },
        { reliable: true }
      );
      setSnapshot({ ...worldRef.current });
    }
  }, [isHost, room.players, controller]);

  // Sync customization changes to localInputRef & P2P host
  useEffect(() => {
    localInputRef.current.customization = custom;
    localInputRef.current.garageReady = garageReady;
    if (isHost) {
      inputsMapRef.current.set(localPlayerId, { ...localInputRef.current });
      const meRacer = worldRef.current.racers.find((r) => r.id === localPlayerId);
      if (meRacer) {
        meRacer.customization = custom;
        meRacer.ready = garageReady;
      }
      setSnapshot({ ...worldRef.current, racers: worldRef.current.racers.map((r) => ({ ...r })) });
      tickRef.current += 1;
      controller.broadcastGameState(tickRef.current, worldRef.current);
    } else {
      controller.sendGameInput(localInputRef.current);
    }
  }, [controller, custom, garageReady, isHost, localPlayerId]);

  // Interactive 3D Pit Garage Preview Renderer
  const garageRigRef = useRef<CustomRaceCarRig | null>(null);
  useEffect(() => {
    if (snapshot.phase !== 'GARAGE') return;
    const container = garageMountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1120);
    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      100
    );
    camera.position.set(4.6, 2.35, 5.2);
    camera.lookAt(0, 0.75, 0);

    const studio = createStudioRenderer(container, scene);
    studio.renderer.shadowMap.enabled = false;

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.3);
    const key = new THREE.DirectionalLight(0xfff7ed, 1.8);
    key.position.set(6, 10, 8);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rim.position.set(-7, 4, -6);
    scene.add(hemi, key, rim);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.0, 0.25, 36),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.45, roughness: 0.35 })
    );
    floor.position.y = -0.13;
    scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.55, 3.7, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    const rig = createCustomRaceCar(custom);
    garageRigRef.current = rig;
    scene.add(rig.group);

    let disposed = false;
    const onResize = () => {
      if (!container) return;
      camera.aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      studio.renderer.setSize(container.clientWidth, container.clientHeight, false);
    };
    window.addEventListener('resize', onResize);

    const animate = () => {
      if (disposed) return;
      rig.group.rotation.y += 0.008;
      studio.renderer.render(scene, camera);
      studio.scheduleNextFrame(animate);
    };
    studio.scheduleNextFrame(animate);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      garageRigRef.current = null;
      studio.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.phase === 'GARAGE']);

  useEffect(() => {
    if (garageRigRef.current) {
      garageRigRef.current.rebuildParts(custom);
    }
  }, [custom]);

  // Keyboard controls for Racing
  useEffect(() => {
    const clear = () => {
      localInputRef.current.gas = false;
      localInputRef.current.brake = false;
      localInputRef.current.left = false;
      localInputRef.current.right = false;
      localInputRef.current.boost = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.code === 'KeyW' || e.code === 'ArrowUp' || k === 'w') {
        e.preventDefault();
        localInputRef.current.gas = true;
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown' || k === 's') {
        e.preventDefault();
        localInputRef.current.brake = true;
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft' || k === 'a') {
        e.preventDefault();
        localInputRef.current.left = true;
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || k === 'd') {
        e.preventDefault();
        localInputRef.current.right = true;
      } else if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        localInputRef.current.boost = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.code === 'KeyW' || e.code === 'ArrowUp' || k === 'w') localInputRef.current.gas = false;
      else if (e.code === 'KeyS' || e.code === 'ArrowDown' || k === 's') localInputRef.current.brake = false;
      else if (e.code === 'KeyA' || e.code === 'ArrowLeft' || k === 'a') localInputRef.current.left = false;
      else if (e.code === 'KeyD' || e.code === 'ArrowRight' || k === 'd') localInputRef.current.right = false;
      else if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') localInputRef.current.boost = false;
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', clear);
    };
  }, []);

  // Main 3D Racing Scene + Host Physics + P2P Broadcast (depends ONLY on isGarage so COUNTDOWN->RACING->FINISHED never rebuilds WebGL!)
  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameState: (_tick, payload) => {
        if (!isHost && payload && typeof payload === 'object') {
          const next = payload as TurboWorldSnapshot;
          if (
            next.phase === 'RACING' &&
            remoteTargetRef.current.phase === 'RACING' &&
            next.elapsed < remoteTargetRef.current.elapsed
          ) {
            return;
          }
          remoteTargetRef.current = next;
          lastRemoteSnapAtRef.current = performance.now();
          if (next.phase === 'GARAGE' || worldRef.current.phase === 'GARAGE') {
            worldRef.current = {
              ...next,
              racers: next.racers.map((r) => ({ ...r })),
            };
            setSnapshot(worldRef.current);
          } else if (worldRef.current.phase !== next.phase) {
            worldRef.current.phase = next.phase;
            worldRef.current.countdown = next.countdown;
            worldRef.current.winnerId = next.winnerId;
            setSnapshot({
              ...worldRef.current,
              racers: worldRef.current.racers.map((r) => ({ ...r })),
            });
          }
        }
      },
      onGameInput: (playerId, payload) => {
        if (!isHost) return;
        if (payload && typeof payload === 'object') {
          const cmd = payload as TurboInput & { hostAction?: 'START_RACE' | 'BACK_GARAGE' };
          inputsMapRef.current.set(playerId, cmd);
        }
      },
    });

    if (isGarage) {
      return () => {
        controller.setGamePlayCallbacks({ onGameInput: undefined, onGameState: undefined });
      };
    }

    const container = raceMountRef.current;
    if (!container) {
      return () => {
        controller.setGamePlayCallbacks({ onGameInput: undefined, onGameState: undefined });
      };
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1526);
    scene.fog = new THREE.FogExp2(0x0b1526, 0.0024);

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      650
    );
    const studio = createStudioRenderer(container, scene);
    studio.renderer.shadowMap.enabled = false;

    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 1.35);
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.7);
    sun.position.set(80, 120, 60);
    scene.add(hemi, sun);

    const circuit = buildCircuitMesh();
    scene.add(circuit);

    // Racer car rigs
    const carRigs = new Map<string, CustomRaceCarRig>();
    for (const r of worldRef.current.racers) {
      const rig = createCustomRaceCar(r.customization);
      rig.group.position.set(r.x, 0, r.z);
      rig.group.rotation.y = r.rotY;
      scene.add(rig.group);
      carRigs.set(r.id, rig);
    }

    // Running Tire & Nitro Trails Pool (InstancedMesh ribbons on track!)
    const TRAIL_POOL_SIZE = 280;
    const trailGeo = new THREE.PlaneGeometry(0.32, 1.45);
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const trailInst = new THREE.InstancedMesh(trailGeo, trailMat, TRAIL_POOL_SIZE);
    const trailAges = new Float32Array(TRAIL_POOL_SIZE).fill(99);
    const trailMatrices: THREE.Matrix4[] = Array.from(
      { length: TRAIL_POOL_SIZE },
      () => new THREE.Matrix4()
    );
    const trailColors: THREE.Color[] = Array.from(
      { length: TRAIL_POOL_SIZE },
      () => new THREE.Color(0x111827)
    );
    let trailCursor = 0;
    const trailDummy = new THREE.Object3D();
    for (let i = 0; i < TRAIL_POOL_SIZE; i++) {
      trailDummy.scale.set(0, 0, 0);
      trailDummy.updateMatrix();
      trailInst.setMatrixAt(i, trailDummy.matrix);
      trailInst.setColorAt(i, trailColors[i]);
    }
    scene.add(trailInst);

    const spawnTrailPair = (x: number, z: number, rotY: number, isBoost: boolean, isDrift: boolean) => {
      const rx = Math.cos(rotY);
      const rz = -Math.sin(rotY);
      const bx = Math.sin(rotY) * 1.45;
      const bz = Math.cos(rotY) * 1.45;
      const colorHex = isBoost ? 0x38bdf8 : isDrift ? 0x0f172a : 0x334155;

      [-0.85, 0.85].forEach((side) => {
        const idx = trailCursor % TRAIL_POOL_SIZE;
        trailCursor += 1;
        trailAges[idx] = 0;
        trailDummy.position.set(x + rx * side + bx, 0.045, z + rz * side + bz);
        trailDummy.rotation.set(-Math.PI / 2, 0, -rotY);
        trailDummy.scale.set(isBoost ? 1.35 : 1.0, isBoost ? 1.4 : 1.0, 1);
        trailDummy.updateMatrix();
        trailMatrices[idx].copy(trailDummy.matrix);
        trailColors[idx].setHex(colorHex);
        trailInst.setMatrixAt(idx, trailMatrices[idx]);
        trailInst.setColorAt(idx, trailColors[idx]);
      });
      trailInst.instanceMatrix.needsUpdate = true;
      if (trailInst.instanceColor) trailInst.instanceColor.needsUpdate = true;
    };

    const onResize = () => {
      if (!container) return;
      camera.aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      studio.renderer.setSize(container.clientWidth, container.clientHeight, false);
    };
    window.addEventListener('resize', onResize);

    let disposed = false;
    let last = performance.now();
    let uiAcc = 0;
    let netAcc = 0;
    let trailAcc = 0;

    const frame = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      // Smooth steer ramp for responsive Left/Right buttons
      const targetBtnSteer =
        (localInputRef.current.right ? 1 : 0) - (localInputRef.current.left ? 1 : 0);
      smoothSteerRef.current += (targetBtnSteer - smoothSteerRef.current) * Math.min(1, dt * 8.5);
      localInputRef.current.steerAxis =
        Math.abs(smoothSteerRef.current) > 0.02 ? smoothSteerRef.current : 0;

      if (isHost) {
        const activeBoost =
          localInputRef.current.boost || performance.now() < boostBurstUntilRef.current;
        inputsMapRef.current.set(localPlayerId, { ...localInputRef.current, boost: activeBoost });
        stepTurboWorld(worldRef.current, dt, inputsMapRef.current);
      } else {
        // ZERO-LAG DISTRIBUTED GUEST RACING:
        // Local car runs full 60fps physics on Guest's own device; rival cars interpolate smoothly!
        const tgt = remoteTargetRef.current;
        const snapAge =
          lastRemoteSnapAtRef.current > 0
            ? Math.min(0.14, Math.max(0, (now - lastRemoteSnapAtRef.current) / 1000))
            : 0;
        const alpha = 1 - Math.exp(-15 * dt);

        const prevPhase = worldRef.current.phase;
        worldRef.current.phase = tgt.phase;
        worldRef.current.countdown = tgt.countdown;
        worldRef.current.elapsed = tgt.elapsed;
        worldRef.current.winnerId = tgt.winnerId;

        for (const tr of tgt.racers) {
          const lr = worldRef.current.racers.find((r) => r.id === tr.id);
          if (!lr) continue;
          const isLocalCar = tr.id === localPlayerId;
          if (isLocalCar && tgt.phase === 'RACING' && prevPhase === 'RACING' && !tr.finished) {
            // Keep Guest's 60fps local physics unless reset/diverged > 18m
            const distFromHost = Math.hypot(tr.x - lr.x, tr.z - lr.z);
            if (distFromHost > 18) {
              lr.x = tr.x;
              lr.z = tr.z;
              lr.rotY = tr.rotY;
              lr.speed = tr.speed;
            }
            lr.lap = tr.lap;
            lr.checkpoint = tr.checkpoint;
            lr.progressScore = tr.progressScore;
            lr.finished = tr.finished;
            lr.finishTime = tr.finishTime;
          } else {
            const predX = tr.x - Math.sin(tr.rotY) * tr.speed * snapAge;
            const predZ = tr.z - Math.cos(tr.rotY) * tr.speed * snapAge;
            lr.x += (predX - lr.x) * alpha;
            lr.z += (predZ - lr.z) * alpha;
            lr.rotY = lerpAngle(lr.rotY, tr.rotY, alpha);
            lr.speed += (tr.speed - lr.speed) * alpha;
            lr.steerAngle = tr.steerAngle;
            lr.boostFuel = tr.boostFuel;
            lr.boosting = tr.boosting;
            lr.drifting = tr.drifting;
            lr.lap = tr.lap;
            lr.progressScore = tr.progressScore;
            lr.finished = tr.finished;
            lr.finishTime = tr.finishTime;
          }
        }

        // Simulate Guest's own race car locally at 60fps (0ms lag!)
        const activeBoost = localInputRef.current.boost || performance.now() < boostBurstUntilRef.current;
        stepLocalTurboRacer(
          worldRef.current,
          localPlayerId,
          { ...localInputRef.current, boost: activeBoost },
          dt
        );
      }

      // Update 3D car rigs & running trails
      trailAcc += dt;
      const emitTrail = trailAcc >= 0.045;
      if (emitTrail) trailAcc = 0;

      for (const r of worldRef.current.racers) {
        const rig = carRigs.get(r.id);
        if (!rig) continue;
        rig.group.position.set(r.x, 0, r.z);
        rig.group.rotation.y = r.rotY;
        for (const fp of rig.frontWheelPivots) {
          fp.rotation.y = r.steerAngle;
        }
        for (const w of rig.allWheels) {
          w.rotation.x -= r.speed * dt * 0.9;
        }
        rig.flames.left.visible = r.boosting;
        rig.flames.right.visible = r.boosting;
        if (r.boosting) {
          const pulse = 0.85 + Math.sin(now * 0.04) * 0.25;
          rig.flames.left.scale.set(1, pulse, 1);
          rig.flames.right.scale.set(1, pulse, 1);
        }
        if (emitTrail && r.speed > 14 && (r.boosting || r.drifting || r.speed > 32)) {
          spawnTrailPair(r.x, r.z, r.rotY, r.boosting, r.drifting);
        }
      }

      // Fade trails out over 1.25s
      for (let i = 0; i < TRAIL_POOL_SIZE; i++) {
        if (trailAges[i] < 1.25) {
          trailAges[i] += dt;
          if (trailAges[i] >= 1.25) {
            trailDummy.scale.set(0, 0, 0);
            trailDummy.updateMatrix();
            trailInst.setMatrixAt(i, trailDummy.matrix);
            trailInst.instanceMatrix.needsUpdate = true;
          }
        }
      }

      // Chase camera locked onto local racer
      const me =
        worldRef.current.racers.find((r) => r.id === localPlayerId) ??
        worldRef.current.racers[0];
      if (me) {
        const fwdX = -Math.sin(me.rotY);
        const fwdZ = -Math.cos(me.rotY);
        const camDist = me.boosting ? 9.8 : 8.6;
        _camPos.set(me.x - fwdX * camDist, 4.1, me.z - fwdZ * camDist);
        _camTarget.set(me.x + fwdX * 4.5, 1.15, me.z + fwdZ * 4.5);
        camera.position.lerp(_camPos, Math.min(1, dt * 8));
        camera.lookAt(_camTarget);

        const targetFov = me.boosting ? 75 : 62 + Math.min(8, Math.abs(me.speed) * 0.14);
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }

      studio.renderer.render(scene, camera);

      uiAcc += dt;
      if (uiAcc >= 0.09) {
        uiAcc = 0;
        setSnapshot({
          ...worldRef.current,
          racers: worldRef.current.racers.map((r) => ({ ...r })),
        });
      }

      netAcc += dt;
      const hostSyncSec = controller.getRecommendedSyncIntervalMs() / 1000;
      if (isHost && netAcc >= hostSyncSec) {
        netAcc = 0;
        tickRef.current += 1;
        controller.broadcastGameState(tickRef.current, worldRef.current);
      } else if (!isHost && netAcc >= 0.033) {
        netAcc = 0;
        const myCar = worldRef.current.racers.find((r) => r.id === localPlayerId);
        const activeBoost = localInputRef.current.boost || performance.now() < boostBurstUntilRef.current;
        controller.sendGameInput({
          gas: localInputRef.current.gas,
          brake: localInputRef.current.brake,
          left: localInputRef.current.left,
          right: localInputRef.current.right,
          boost: activeBoost,
          steerAxis: localInputRef.current.steerAxis,
          clientPose:
            myCar && worldRef.current.phase === 'RACING'
              ? {
                  x: myCar.x,
                  z: myCar.z,
                  rotY: myCar.rotY,
                  speed: myCar.speed,
                  steerAngle: myCar.steerAngle,
                  boostFuel: myCar.boostFuel,
                  boosting: myCar.boosting,
                  drifting: myCar.drifting,
                }
              : undefined,
        });
      }

      studio.scheduleNextFrame(frame);
    };

    studio.scheduleNextFrame(frame);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      controller.setGamePlayCallbacks({ onGameInput: undefined, onGameState: undefined });
      studio.dispose();
    };
  }, [controller, isHost, localPlayerId, isGarage]);

  const sortedStandings = useMemo(
    () => [...snapshot.racers].sort((a, b) => b.progressScore - a.progressScore),
    [snapshot.racers]
  );
  const myRank = Math.max(
    1,
    sortedStandings.findIndex((r) => r.id === localPlayerId) + 1
  );
  const meRacer =
    snapshot.racers.find((r) => r.id === localPlayerId) ?? snapshot.racers[0];

  const handleStartRace = () => {
    if (!isHost) return;
    soundFx.playDash();
    startTurboCountdown(worldRef.current);
    setSnapshot({ ...worldRef.current });
    tickRef.current += 1;
    controller.broadcastGameState(tickRef.current, worldRef.current);
  };

  const handleBackToGarage = () => {
    if (!isHost) return;
    worldRef.current.phase = 'GARAGE';
    setSnapshot({ ...worldRef.current });
    tickRef.current += 1;
    controller.broadcastGameState(tickRef.current, worldRef.current);
  };

  const GARAGE_CATEGORIES = [
    { id: 'paint', label: 'Body Paint Color' },
    { id: 'accent', label: 'Accent Trim' },
    { id: 'wing', label: 'Rear Wing' },
    { id: 'bodyKit', label: 'Body Kit' },
    { id: 'rims', label: 'Wheels & Rims' },
    { id: 'hoodScoop', label: 'Hood Scoop' },
    { id: 'exhaust', label: 'Exhaust' },
    { id: 'livery', label: 'Livery Stripes' },
    { id: 'underglow', label: 'Underglow' },
  ] as const;

  const [garageCatIdx, setGarageCatIdx] = useState(0);
  const swipeStartXRef = useRef<number | null>(null);

  const stepGarageCategory = (dir: -1 | 1) => {
    setGarageCatIdx(
      (idx) => (idx + dir + GARAGE_CATEGORIES.length) % GARAGE_CATEGORIES.length
    );
  };

  if (snapshot.phase === 'GARAGE') {
    const activeCat = GARAGE_CATEGORIES[garageCatIdx];
    return (
      <div className="min-h-screen bg-[#0B1120] text-slate-100 p-3 sm:p-5 flex flex-col">
        <div className="mx-auto w-full max-w-6xl flex-1 flex flex-col gap-4">
          {/* Compact Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Back to Lobby"
                onClick={() => {
                  if (isHost) controller.returnToLobby();
                  onExitToLobby();
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h1 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight">
                  Turbo Circuit 3D · Pit Garage
                </h1>
                <p className="text-[11px] text-slate-400">
                  Slide categories on the right to customize your car live in 3D
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label="Toggle Sound"
                className="rounded-xl border border-white/15 bg-white/5 p-2.5 text-slate-300 hover:bg-white/10"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              {isHost ? (
                <button
                  type="button"
                  onClick={handleStartRace}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Play className="h-4 w-4" />
                  Start Race
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setGarageReady((v) => !v)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-bold ${
                    garageReady
                      ? 'border border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  }`}
                >
                  {garageReady ? 'Ready ✓' : 'Ready'}
                </button>
              )}
            </div>
          </div>

          {/* Left: Live 3D Car Preview | Right: Slidable Category Customization Board */}
          <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-12 items-stretch">
            <div className="md:col-span-7 flex flex-col rounded-2xl border border-white/10 bg-[#131C31] overflow-hidden min-h-[280px] sm:min-h-[380px]">
              <div ref={garageMountRef} className="w-full flex-1 min-h-[250px]" />
              <div className="flex items-center justify-between border-t border-white/10 bg-[#0B1120] px-4 py-2 text-[11px] text-slate-400">
                <span>Live 3D Car Preview</span>
                <span className="tabular-nums">
                  {snapshot.racers.filter((r) => !r.isBot).length} Human ·{' '}
                  {snapshot.racers.filter((r) => r.isBot).length} AI
                </span>
              </div>
            </div>

            {/* Right Slidable Category Board */}
            <div
              className="md:col-span-5 flex flex-col justify-between rounded-2xl border border-white/15 bg-[#131C31] p-4 sm:p-5 select-none"
              onTouchStart={(e) => {
                swipeStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (swipeStartXRef.current === null) return;
                const endX = e.changedTouches[0]?.clientX ?? swipeStartXRef.current;
                const delta = endX - swipeStartXRef.current;
                swipeStartXRef.current = null;
                if (Math.abs(delta) > 42) {
                  stepGarageCategory(delta < 0 ? 1 : -1);
                }
              }}
            >
              {/* Category Slider Header */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B1120] px-2 py-2">
                  <button
                    type="button"
                    aria-label="Previous Category"
                    onClick={() => stepGarageCategory(-1)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-200 hover:bg-amber-500 hover:text-slate-950 transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <div className="text-center">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                      {garageCatIdx + 1} / {GARAGE_CATEGORIES.length}
                    </p>
                    <h2 className="font-display text-base font-bold text-white">
                      {activeCat.label}
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Next Category"
                    onClick={() => stepGarageCategory(1)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-200 hover:bg-amber-500 hover:text-slate-950 transition-colors"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                {/* Quick Scrollable Category Strip */}
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {GARAGE_CATEGORIES.map((cat, idx) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setGarageCatIdx(idx)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        idx === garageCatIdx
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#0B1120] text-slate-400 hover:text-white'
                      }`}
                    >
                      {cat.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Category Controls */}
              <div className="my-4 flex-1 flex flex-col justify-center">
                {activeCat.id === 'paint' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                      <Paintbrush className="h-4 w-4 text-amber-400" />
                      Select Body Finish
                    </div>
                    <div className="grid grid-cols-4 gap-2.5">
                      {PAINT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setCustom((c) => ({ ...c, paintColor: hex }))}
                          aria-label={`Paint ${hex}`}
                          className={`h-12 w-full rounded-xl border-2 transition-transform ${
                            custom.paintColor === hex
                              ? 'scale-105 border-white shadow-lg'
                              : 'border-white/20 hover:scale-105'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {activeCat.id === 'accent' && (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-slate-300">
                      Select Accent Trim &amp; Stripe Finish
                    </p>
                    <div className="grid grid-cols-4 gap-2.5">
                      {ACCENT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setCustom((c) => ({ ...c, accentColor: hex }))}
                          aria-label={`Accent ${hex}`}
                          className={`h-12 w-full rounded-xl border-2 transition-transform ${
                            custom.accentColor === hex
                              ? 'scale-105 border-amber-400 shadow-lg'
                              : 'border-white/20 hover:scale-105'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {activeCat.id === 'wing' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['none', 'street-lip', 'gt-carbon', 'twin-aero'] as WingType[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setCustom((c) => ({ ...c, wing: w }))}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-4 text-xs font-bold capitalize transition-colors ${
                          custom.wing === w
                            ? 'border-amber-300 bg-amber-500 text-slate-950'
                            : 'border-white/10 bg-[#0B1120] text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        {w.replace('-', ' ')}
                      </button>
                    ))}
                  </div>
                )}

                {activeCat.id === 'bodyKit' && (
                  <div className="grid grid-cols-1 gap-2.5">
                    {(['stock', 'aero-gt', 'widebody'] as BodyKitType[]).map((bk) => (
                      <button
                        key={bk}
                        type="button"
                        onClick={() => setCustom((c) => ({ ...c, bodyKit: bk }))}
                        className={`rounded-xl border px-4 py-3.5 text-left text-xs font-bold capitalize transition-colors ${
                          custom.bodyKit === bk
                            ? 'border-amber-300 bg-amber-500 text-slate-950'
                            : 'border-white/10 bg-[#0B1120] text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {bk.replace('-', ' ')}
                      </button>
                    ))}
                  </div>
                )}

                {activeCat.id === 'rims' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['sport-5', 'mesh-gold', 'aero-disc', 'deep-dish'] as RimType[]).map((rm) => (
                      <button
                        key={rm}
                        type="button"
                        onClick={() => setCustom((c) => ({ ...c, rims: rm }))}
                        className={`rounded-xl border px-3 py-4 text-xs font-bold capitalize transition-colors ${
                          custom.rims === rm
                            ? 'border-amber-300 bg-amber-500 text-slate-950'
                            : 'border-white/10 bg-[#0B1120] text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {rm.replace('-', ' ')}
                      </button>
                    ))}
                  </div>
                )}

                {activeCat.id === 'hoodScoop' && (
                  <div className="grid grid-cols-1 gap-2.5">
                    {(['none', 'vented', 'supercharger'] as HoodScoopType[]).map((hs) => (
                      <button
                        key={hs}
                        type="button"
                        onClick={() => setCustom((c) => ({ ...c, hoodScoop: hs }))}
                        className={`rounded-xl border px-4 py-3.5 text-left text-xs font-bold capitalize transition-colors ${
                          custom.hoodScoop === hs
                            ? 'border-sky-300 bg-sky-400 text-slate-950'
                            : 'border-white/10 bg-[#0B1120] text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {hs}
                      </button>
                    ))}
                  </div>
                )}

                {activeCat.id === 'exhaust' && (
                  <div className="grid grid-cols-1 gap-2.5">
                    {(['single', 'dual-chrome', 'quad-titanium'] as ExhaustType[]).map((ex) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => setCustom((c) => ({ ...c, exhaust: ex }))}
                        className={`rounded-xl border px-4 py-3.5 text-left text-xs font-bold capitalize transition-colors ${
                          custom.exhaust === ex
                            ? 'border-sky-300 bg-sky-400 text-slate-950'
                            : 'border-white/10 bg-[#0B1120] text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {ex.replace('-', ' ')}
                      </button>
                    ))}
                  </div>
                )}

                {activeCat.id === 'livery' && (
                  <div className="grid grid-cols-1 gap-2.5">
                    {(['clean', 'racing-twin', 'side-flash'] as LiveryType[]).map((lv) => (
                      <button
                        key={lv}
                        type="button"
                        onClick={() => setCustom((c) => ({ ...c, livery: lv }))}
                        className={`rounded-xl border px-4 py-3.5 text-left text-xs font-bold capitalize transition-colors ${
                          custom.livery === lv
                            ? 'border-emerald-300 bg-emerald-400 text-slate-950'
                            : 'border-white/10 bg-[#0B1120] text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {lv.replace('-', ' ')}
                      </button>
                    ))}
                  </div>
                )}

                {activeCat.id === 'underglow' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['none', 'amber', 'cyan', 'emerald', 'crimson'] as UnderglowType[]).map(
                      (ug) => (
                        <button
                          key={ug}
                          type="button"
                          onClick={() => setCustom((c) => ({ ...c, underglow: ug }))}
                          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-3.5 text-xs font-bold capitalize transition-colors ${
                            custom.underglow === ug
                              ? 'border-cyan-300 bg-cyan-400 text-slate-950'
                              : 'border-white/10 bg-[#0B1120] text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {ug}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>

              <p className="text-center text-[10px] text-slate-500">
                Swipe left/right or tap arrows to switch categories
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const speedKmh = Math.round(Math.abs(meRacer?.speed ?? 0) * 4.2);
  const boostPct = Math.round(meRacer?.boostFuel ?? 100);

  return (
    <LandscapeGameShell gameTitle="Turbo Circuit 3D">
      <div className="relative h-full w-full overflow-hidden bg-[#0B1526] select-none">
        <div ref={raceMountRef} className="h-full w-full" />

        {/* Top Racing HUD */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-3">
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/15 bg-[#070D19]/90 px-2.5 py-1.5">
            <button
              type="button"
              aria-label="Back to Lobby"
              onClick={() => {
                if (isHost) controller.returnToLobby();
                onExitToLobby();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="px-2 text-xs font-bold text-white tabular-nums">
              POS {myRank}/{snapshot.racers.length} · LAP {meRacer?.lap ?? 1}/{snapshot.totalLaps}
            </div>
          </div>

          {/* Speed & Auto-Refilling Nitro Gauge */}
          <div className="pointer-events-auto flex items-center gap-4 rounded-xl border border-white/15 bg-[#070D19]/90 px-4 py-2">
            <div className="flex items-center gap-1.5">
              <Gauge className="h-4 w-4 text-amber-400" />
              <span className="font-mono text-lg font-bold text-white tabular-nums">
                {speedKmh}
              </span>
              <span className="text-[10px] font-semibold text-slate-400">KM/H</span>
            </div>
            <div className="w-32 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-semibold text-cyan-300 tabular-nums">
                <span>NITRO RECHARGE</span>
                <span>{boostPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-100 ${
                    meRacer?.boosting ? 'bg-amber-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${boostPct}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={toggleMute}
              aria-label="Toggle Sound"
              className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Countdown Overlay */}
        {snapshot.phase === 'COUNTDOWN' && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
            <div className="rounded-3xl border border-amber-400/50 bg-[#070D19]/92 px-10 py-6 text-center">
              <p className="text-xs font-semibold text-amber-300">LIGHTS OUT SOON</p>
              <p className="font-mono text-6xl font-black text-white tabular-nums">
                {Math.ceil(snapshot.countdown)}
              </p>
            </div>
          </div>
        )}

        {/* Race Finished Podium */}
        {snapshot.phase === 'FINISHED' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
            <div className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-[#131C31] p-6 space-y-4">
              <div className="flex items-center gap-3">
                <Trophy className="h-8 w-8 text-amber-400" />
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    Race Complete
                  </h2>
                  <p className="text-xs text-slate-400">3-Lap Grand Prix Classification</p>
                </div>
              </div>
              <div className="space-y-1.5 text-xs">
                {sortedStandings.map((r, i) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-lg bg-[#0B1120] px-3 py-2"
                  >
                    <span className="font-semibold text-white">
                      #{i + 1} {r.name}
                    </span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {r.finishTime ? `${r.finishTime.toFixed(2)}s` : `Lap ${r.lap}`}
                    </span>
                  </div>
                ))}
              </div>
              {isHost && (
                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleStartRace}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={handleBackToGarage}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                  >
                    <Wrench className="h-4 w-4" />
                    Pit Garage
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Touch & On-Screen Controls (Pointer-Captured Hold Pedals so GAS/STEER never drop!) */}
        <div className="pointer-events-none absolute bottom-4 left-4 right-4 z-20 flex items-end justify-between">
          <div className="pointer-events-auto flex items-center gap-2.5">
            {(['left', 'right'] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Ignore
                  }
                  localInputRef.current[dir] = true;
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  localInputRef.current[dir] = false;
                }}
                onPointerCancel={() => {
                  localInputRef.current[dir] = false;
                }}
                onLostPointerCapture={() => {
                  localInputRef.current[dir] = false;
                }}
                aria-label={dir === 'left' ? 'Steer Left' : 'Steer Right'}
                className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-[#070D19]/85 text-white active:scale-95 active:bg-amber-500 active:text-slate-950 select-none touch-none"
              >
                {dir === 'left' ? <ArrowLeft className="h-7 w-7" /> : <ArrowRight className="h-7 w-7" />}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto flex items-end gap-2.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Nitro Turbo"
              title="1-Tap Nitro Turbo"
              onPointerDown={(e) => {
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore
                }
                localInputRef.current.boost = true;
                boostBurstUntilRef.current = performance.now() + 1700;
                soundFx.playDash();
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                localInputRef.current.boost = false;
              }}
              onPointerCancel={() => {
                localInputRef.current.boost = false;
              }}
              onLostPointerCapture={() => {
                localInputRef.current.boost = false;
              }}
              className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-cyan-400/70 bg-cyan-500/30 text-cyan-200 shadow-lg active:scale-95 active:bg-cyan-400 active:text-slate-950 select-none touch-none"
            >
              <Flame className="h-7 w-7" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Brake"
              title="Brake / Reverse"
              onPointerDown={(e) => {
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore
                }
                localInputRef.current.brake = true;
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                localInputRef.current.brake = false;
              }}
              onPointerCancel={() => {
                localInputRef.current.brake = false;
              }}
              onLostPointerCapture={() => {
                localInputRef.current.brake = false;
              }}
              className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-rose-400/60 bg-rose-500/30 text-rose-100 shadow-lg active:scale-95 active:bg-rose-500 select-none touch-none"
            >
              <ArrowDown className="h-7 w-7" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Accelerate"
              title="Accelerate"
              onPointerDown={(e) => {
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore
                }
                localInputRef.current.gas = true;
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                localInputRef.current.gas = false;
              }}
              onPointerCancel={() => {
                localInputRef.current.gas = false;
              }}
              onLostPointerCapture={() => {
                localInputRef.current.gas = false;
              }}
              className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-emerald-400/70 bg-emerald-500/35 text-emerald-100 shadow-xl active:scale-95 active:bg-emerald-500 active:text-slate-950 select-none touch-none"
            >
              <ChevronsUp className="h-9 w-9" />
            </button>
          </div>
        </div>
      </div>
    </LandscapeGameShell>
  );
}
