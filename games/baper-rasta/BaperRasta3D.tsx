'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  ChevronLeft,
  ChevronsUp,
  CloudRain,
  Coins,
  Flame,
  HandCoins,
  Megaphone,
  Moon,
  Navigation,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sun,
  Sunrise,
  Volume2,
  Zap,
} from 'lucide-react';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { instantiateStaticGlb } from '@/lib/three/glbLibrary';
import { createStudioRenderer } from '@/lib/three/sceneKit';
import {
  BAPER_LOOP_LEN,
  buildBaperFastDelta,
  createBaperSeqTracker,
  createInitialBaperWorld,
  getDhakaZoneForZ,
  isDividerBreak,
  mergeBaperFastDelta,
  stepBaperWorld,
  stepLocalBaperPlayer,
  wrappedDeltaZ,
} from './engine';
import {
  createAngryMobGroup,
  createBaperModelPool,
  createDhakaLandmarks,
  createElectricPoleMesh,
  createMetroTrainMesh,
  createPlayerAutoMesh,
  createRoadBayMesh,
  createTongShopMesh,
  createTrafficMesh,
  createTrafficSergeantMesh,
  createTrafficSignalMesh,
  PlayerAutoHandle,
} from './models';
import {
  BAPER_VEHICLES,
  BAPER_VEHICLE_ORDER,
  BaperFastDelta,
  BaperInput,
  BaperSnapshot,
  BaperVehicleType,
  DhakaWeatherMode,
} from './types';

interface BaperRasta3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  seed: number;
  onExitToLobby: () => void;
}

const BLDG_GLBS = [
  '/models/bldg-large-1.glb',
  '/models/bldg-large-2.glb',
  '/models/bldg-big-3.glb',
  '/models/bldg-balcony.glb',
  '/models/bldg-wide.glb',
  '/models/bldg-sign.glb',
  '/models/bldg-4.glb',
  '/models/house-1.glb',
];

const TREE_GLBS = ['/models/tree-1.glb', '/models/tree-2.glb', '/models/bush-1.glb'];

const WEATHER_META: Record<DhakaWeatherMode, { label: string; bn: string }> = {
  morning: { label: 'Morning', bn: 'ভোর' },
  afternoon: { label: 'Afternoon', bn: 'দুপুর' },
  rain: { label: 'Monsoon Rain', bn: 'বৃষ্টি' },
  night: { label: 'Dhaka Night', bn: 'রাত' },
};

function playBaperSfx(kind: 'horn' | 'smash' | 'charge' | 'sergeant' | 'wreck' | 'fare') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (kind === 'horn') {
      [420, 530].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.setValueAtTime(freq * 1.12, now + 0.14);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.33);
      });
    } else if (kind === 'fare') {
      [523, 659, 784].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        gain.gain.setValueAtTime(0.07, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.15);
      });
    } else if (kind === 'smash') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (kind === 'charge') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.1);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === 'sergeant') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.setValueAtTime(520, now + 0.15);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.35);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    }
    window.setTimeout(() => {
      void ctx.close();
    }, 500);
  } catch {
    // Ignore Web Audio restriction errors
  }
}

export default function BaperRasta3D({
  controller,
  room,
  localPlayerId,
  isHost,
  seed,
  onExitToLobby,
}: BaperRasta3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [snapshot, setSnapshot] = useState<BaperSnapshot>(() =>
    createInitialBaperWorld(room.players, seed)
  );
  const [vehMenuOpen, setVehMenuOpen] = useState(false);
  const worldRef = useRef<BaperSnapshot>(snapshot);
  const remoteTargetRef = useRef<BaperSnapshot>(snapshot);
  const lastRemoteSnapAtRef = useRef(0);

  const localInputRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
    hookCharge: false,
    hornSeq: 0,
    soundBombSeq: 0,
    switchVehicleSeq: 0,
    selectVehicle: undefined as BaperVehicleType | undefined,
    weatherSeq: 0,
    haggleChoice: undefined as { action: 'accept' | 'haggle' | 'decline'; seq: number } | undefined,
    bribeChoice: undefined as { choice: 'pay' | 'flee'; seq: number } | undefined,
  });

  const remoteInputsRef = useRef<Map<string, BaperInput>>(new Map());
  const trackerRef = useRef(createBaperSeqTracker());
  const tickRef = useRef(0);
  const lastChargeSfxRef = useRef(0);
  const turboBurstUntilRef = useRef(0);

  // Live Join-in-Progress & Kick/Leave Roster Sync on Host
  useEffect(() => {
    if (!isHost) return;
    const activeIds = new Set(room.players.map((p) => p.id));
    let changed = false;
    const kept = worldRef.current.players.filter((pl) => {
      if (!activeIds.has(pl.id)) {
        changed = true;
        return false;
      }
      return true;
    });
    const keptIds = new Set(kept.map((pl) => pl.id));
    const leadZ = kept.length > 0 ? kept[0].z : 0;
    for (const p of room.players) {
      if (!keptIds.has(p.id)) {
        changed = true;
        kept.push({
          id: p.id,
          slot: p.slot,
          name: p.name,
          color: p.avatar?.shirtColor || p.color,
          kind: p.kind,
          x: 4.5 + ((p.slot % 3) - 1) * 2.2,
          z: leadZ + 6,
          distanceDriven: 0,
          speed: 0,
          rotY: 0,
          brakeHoldSec: 0,
          vehicleType: 'auto',
          battery: 100,
          isCharging: false,
          chargingPoleX: 0,
          chargingPoleZ: 0,
          nearPoleId: null,
          nearBribeBayId: null,
          pocketCash: 500,
          nationalLoss: 0,
          comboMult: 1,
          comboTimer: 0,
          mobAnger: 8,
          mobDistance: 16,
          wrongSideActive: false,
          sergeantStop: false,
          sergeantCooldown: 5,
          stunTimer: 0,
          speechText: '',
          speechTimer: 0,
          activeOffer: null,
          carryingPassenger: null,
          passengersDelivered: 0,
          tongSmashed: 0,
          conesSmashed: 0,
          bribesPaid: 0,
          wrongSideSec: 0,
          wrecks: 0,
          hornPulse: 0,
        });
      }
    }
    if (changed) {
      worldRef.current = { ...worldRef.current, players: kept };
      tickRef.current += 1;
      controller.broadcastGameState(
        tickRef.current,
        { ...worldRef.current, __full: true },
        { reliable: true }
      );
      setSnapshot({ ...worldRef.current });
    }
  }, [isHost, room.players, controller]);

  const buildLocalInput = useCallback((): BaperInput => {
    const k = localInputRef.current;
    const turboBurst = performance.now() < turboBurstUntilRef.current;
    const rawForward = (k.up ? 1 : 0) - (k.down ? 1 : 0);
    let clientPose: BaperInput['clientPose'] = undefined;
    if (!isHost) {
      const myP = worldRef.current.players.find((pl) => pl.id === localPlayerId);
      if (myP && myP.stunTimer <= 0 && !myP.sergeantStop) {
        clientPose = {
          x: myP.x,
          z: myP.z,
          rotY: myP.rotY,
          speed: myP.speed,
        };
      }
    }
    return {
      forward: turboBurst && !k.down ? 1 : rawForward,
      turn: (k.right ? 1 : 0) - (k.left ? 1 : 0),
      boost: k.boost || turboBurst,
      hookCharge: k.hookCharge,
      hornSeq: k.hornSeq,
      soundBombSeq: k.soundBombSeq,
      switchVehicleSeq: k.switchVehicleSeq,
      selectVehicle: k.selectVehicle,
      weatherSeq: k.weatherSeq,
      haggleChoice: k.haggleChoice,
      bribeChoice: k.bribeChoice,
      clientPose,
    };
  }, [isHost, localPlayerId]);

  const triggerHorn = useCallback(() => {
    localInputRef.current.hornSeq += 1;
    playBaperSfx('horn');
  }, []);

  const triggerSoundBomb = useCallback(() => {
    localInputRef.current.soundBombSeq += 1;
    playBaperSfx('horn');
  }, []);

  const triggerSwitchVehicle = useCallback(() => {
    localInputRef.current.selectVehicle = undefined;
    localInputRef.current.switchVehicleSeq += 1;
  }, []);

  const triggerSelectVehicle = useCallback((veh: BaperVehicleType) => {
    localInputRef.current.selectVehicle = veh;
    setVehMenuOpen(false);
  }, []);

  const triggerWeatherCycle = useCallback(() => {
    localInputRef.current.weatherSeq += 1;
  }, []);

  const triggerHaggleChoice = useCallback((action: 'accept' | 'haggle' | 'decline') => {
    const nextSeq = (localInputRef.current.haggleChoice?.seq || 0) + 1;
    localInputRef.current.haggleChoice = { action, seq: nextSeq };
    if (action === 'accept') playBaperSfx('fare');
  }, []);

  const triggerBribeChoice = useCallback((choice: 'pay' | 'flee') => {
    const nextSeq = (localInputRef.current.bribeChoice?.seq || 0) + 1;
    localInputRef.current.bribeChoice = { choice, seq: nextSeq };
    if (choice === 'flee') playBaperSfx('horn');
  }, []);

  const handleRestartRound = useCallback(() => {
    if (!isHost) return;
    const nextSeed = Math.floor(1000 + Math.random() * 900_000);
    controller.startGame(nextSeed);
  }, [controller, isHost]);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      const k = localInputRef.current;
      if (code === 'KeyW' || code === 'ArrowUp') {
        e.preventDefault();
        k.up = true;
      } else if (code === 'KeyS' || code === 'ArrowDown') {
        e.preventDefault();
        k.down = true;
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        e.preventDefault();
        k.left = true;
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        e.preventDefault();
        k.right = true;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') {
        e.preventDefault();
        k.boost = true;
      } else if (code === 'KeyC') {
        k.hookCharge = true;
      } else if (code === 'KeyH' && !e.repeat) {
        triggerHorn();
      } else if (code === 'KeyB' && !e.repeat) {
        triggerSoundBomb();
      } else if (code === 'KeyE' && !e.repeat) {
        triggerSwitchVehicle();
      } else if (code === 'KeyM' && !e.repeat) {
        triggerWeatherCycle();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      const k = localInputRef.current;
      if (code === 'KeyW' || code === 'ArrowUp') k.up = false;
      else if (code === 'KeyS' || code === 'ArrowDown') k.down = false;
      else if (code === 'KeyA' || code === 'ArrowLeft') k.left = false;
      else if (code === 'KeyD' || code === 'ArrowRight') k.right = false;
      else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') k.boost = false;
      else if (code === 'KeyC') k.hookCharge = false;
    };

    const resetKeys = () => {
      const k = localInputRef.current;
      k.up = k.down = k.left = k.right = k.boost = k.hookCharge = false;
    };

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', resetKeys);
    document.addEventListener('visibilitychange', resetKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', resetKeys);
      document.removeEventListener('visibilitychange', resetKeys);
    };
  }, [triggerHorn, triggerSoundBomb, triggerSwitchVehicle, triggerWeatherCycle]);

  // Network sync hooks
  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameInput: (playerId, payload) => {
        if (isHost && payload && typeof payload === 'object') {
          remoteInputsRef.current.set(playerId, payload as BaperInput);
        }
      },
      onGameState: (_tick, payload) => {
        if (!isHost && payload && typeof payload === 'object') {
          const maybeDelta = payload as BaperFastDelta | BaperSnapshot;
          if (maybeDelta.__full === false) {
            remoteTargetRef.current = mergeBaperFastDelta(remoteTargetRef.current, maybeDelta);
          } else {
            remoteTargetRef.current = maybeDelta as BaperSnapshot;
          }
          lastRemoteSnapAtRef.current = performance.now();
        }
      },
    });
    return () => {
      controller.setGamePlayCallbacks({ onGameInput: undefined, onGameState: undefined });
    };
  }, [controller, isHost]);

  // Three.js 60fps Dhaka Corridor Scene with Real CC0 .glb City Buildings, 7 Landmarks, Weather & Rain
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x62a8db);
    scene.fog = new THREE.Fog(0xcfe2f2, 58, 230);

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.2,
      290
    );

    const studio = createStudioRenderer(mount, scene);
    let disposed = false;

    const hemi = new THREE.HemisphereLight(0xf8fbff, 0x3f5e36, 1.05);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4d6, 1.55);
    sun.position.set(42, 68, 35);
    scene.add(sun);

    const pool = createBaperModelPool();
    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];

    // Ground grass/urban deck
    const groundGeo = new THREE.PlaneGeometry(260, 440);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshLambertMaterial({ color: 0x3f6237 });
    ownedGeos.push(groundGeo);
    ownedMats.push(groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.06, -40);
    scene.add(ground);

    // Wide Dhaka 6-lane asphalt highway
    const roadGeo = new THREE.PlaneGeometry(31.8, 440);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x262c36 });
    ownedGeos.push(roadGeo);
    ownedMats.push(roadMat);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, 0, -40);
    scene.add(road);

    // Raised footpaths flanking both sides
    const walkMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    ownedMats.push(walkMat);
    for (const sx of [-17.8, 17.8]) {
      const sw = new THREE.Mesh(pool.unitBox, walkMat);
      sw.scale.set(4.8, 0.28, 440);
      sw.position.set(sx, 0.12, -40);
      scene.add(sw);
    }

    // Elevated Dhaka MRT-6 Metro Rail Concrete Viaduct overhead
    const concreteMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const viaductSideMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    ownedMats.push(concreteMat, viaductSideMat);
    const deck = new THREE.Mesh(pool.unitBox, concreteMat);
    deck.scale.set(6.4, 0.9, 440);
    deck.position.set(0, 9.2, -40);
    scene.add(deck);
    for (const sx of [-3.1, 3.1]) {
      const parapet = new THREE.Mesh(pool.unitBox, viaductSideMat);
      parapet.scale.set(0.28, 1.05, 440);
      parapet.position.set(sx, 10.1, -40);
      scene.add(parapet);
    }

    const laneDashMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const dividerMat = new THREE.MeshLambertMaterial({ color: 0xeab308 });
    const darkDividerMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    ownedMats.push(laneDashMat, dividerMat, darkDividerMat);

    const dashCount = 4 * 28;
    const dashInst = new THREE.InstancedMesh(pool.unitBox, laneDashMat, dashCount);
    dashInst.frustumCulled = false;
    scene.add(dashInst);

    const dividerCount = 48;
    const dividerInst = new THREE.InstancedMesh(pool.unitBox, dividerMat, dividerCount);
    const dividerCapInst = new THREE.InstancedMesh(pool.unitBox, darkDividerMat, dividerCount);
    dividerInst.frustumCulled = false;
    dividerCapInst.frustumCulled = false;
    scene.add(dividerInst, dividerCapInst);

    const pillarCount = 16;
    const pillarInst = new THREE.InstancedMesh(pool.unitBox, concreteMat, pillarCount);
    const pillarCapInst = new THREE.InstancedMesh(pool.unitBox, viaductSideMat, pillarCount);
    pillarInst.frustumCulled = false;
    pillarCapInst.frustumCulled = false;
    scene.add(pillarInst, pillarCapInst);

    // Real CC0 .glb Dhaka City Buildings along left & right side of the 1,680m corridor!
    interface GlbWorldSlot {
      worldZ: number;
      group: THREE.Group;
    }
    const glbBldgSlots: GlbWorldSlot[] = [];
    const glbTreeSlots: GlbWorldSlot[] = [];

    for (let i = 0; i < 42; i++) {
      const z = (i * 40 + 18) % BAPER_LOOP_LEN;
      const side = i % 2 === 0 ? -1 : 1;
      // Leave generous space right at exact landmark bays (120, 360, 600, 840, 1080, 1320, 1560)
      const nearLandmark = [120, 360, 600, 840, 1080, 1320, 1560].some(
        (lz) => Math.abs(wrappedDeltaZ(z, lz)) < 26
      );
      if (nearLandmark) continue;

      const slotGroup = new THREE.Group();
      slotGroup.position.set(side * (26.5 + (i % 3) * 3.5), 0, 0);
      slotGroup.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(slotGroup);
      glbBldgSlots.push({ worldZ: z, group: slotGroup });

      const url = BLDG_GLBS[i % BLDG_GLBS.length];
      const h = 11 + ((i * 5) % 14);
      void instantiateStaticGlb(url, { targetHeight: h }).then((glb) => {
        if (!disposed) slotGroup.add(glb);
      });
    }

    for (let i = 0; i < 36; i++) {
      const z = (i * 46 + 10) % BAPER_LOOP_LEN;
      const side = i % 2 === 0 ? -1 : 1;
      const slotGroup = new THREE.Group();
      slotGroup.position.set(side * 19.2, 0, 0);
      scene.add(slotGroup);
      glbTreeSlots.push({ worldZ: z, group: slotGroup });

      const url = TREE_GLBS[i % TREE_GLBS.length];
      const h = url.includes('bush') ? 2.2 : 6.4 + (i % 3);
      void instantiateStaticGlb(url, { targetHeight: h }).then((glb) => {
        if (!disposed) slotGroup.add(glb);
      });
    }

    // All 7 Authentic Dhaka Landmarks + Bangla Billboards!
    const landmarks = createDhakaLandmarks(pool);
    for (const lm of landmarks) {
      scene.add(lm.group);
    }

    // Elevated Dhaka MRT-6 Metro Rail Train gliding overhead
    const metroTrain = createMetroTrainMesh(pool);
    scene.add(metroTrain.group);

    // 3D Monsoon Rain Streaks (visible when weather === 'rain')
    const rainDropCount = 340;
    const rainPositions = new Float32Array(rainDropCount * 2 * 3);
    const rainOffsets = new Float32Array(rainDropCount * 3);
    for (let i = 0; i < rainDropCount; i++) {
      rainOffsets[i * 3] = (Math.random() - 0.5) * 44;
      rainOffsets[i * 3 + 1] = Math.random() * 18;
      rainOffsets[i * 3 + 2] = -Math.random() * 48 + 8;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.55,
    });
    ownedGeos.push(rainGeo);
    ownedMats.push(rainMat);
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.visible = false;
    rainLines.frustumCulled = false;
    scene.add(rainLines);

    // Illegal Hook Charging glowing electric arc line
    const chargeLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 2, 0),
      new THREE.Vector3(12, 5, 0),
    ]);
    const chargeLineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    ownedGeos.push(chargeLineGeo);
    ownedMats.push(chargeLineMat);
    const chargeArc = new THREE.Line(chargeLineGeo, chargeLineMat);
    chargeArc.visible = false;
    scene.add(chargeArc);

    const angryMob = createAngryMobGroup(pool);
    angryMob.group.visible = false;
    scene.add(angryMob.group);

    const playerHandles = new Map<string, PlayerAutoHandle>();
    const trafficHandles = new Map<string, { group: THREE.Group; dispose: () => void }>();
    const propHandles = new Map<
      string,
      {
        group: THREE.Group;
        lampMat?: THREE.MeshBasicMaterial;
        ring?: THREE.Mesh;
        dispose: () => void;
      }
    >();

    const coneMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
    const coneStripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    ownedMats.push(coneMat, coneStripeMat);

    for (const tv of worldRef.current.traffic) {
      const handle = createTrafficMesh(pool, tv.kind, tv.color);
      scene.add(handle.group);
      trafficHandles.set(tv.id, handle);
    }

    for (const pr of worldRef.current.props) {
      if (pr.kind === 'tong') {
        const h = createTongShopMesh(pool);
        scene.add(h.group);
        propHandles.set(pr.id, h);
      } else if (pr.kind === 'pole') {
        const h = createElectricPoleMesh(pool);
        scene.add(h.group);
        propHandles.set(pr.id, h);
      } else if (pr.kind === 'passenger_bay' || pr.kind === 'bribe_bay') {
        const h = createRoadBayMesh(pool, pr.kind);
        scene.add(h.group);
        propHandles.set(pr.id, h);
      } else if (pr.kind === 'signal') {
        const h = createTrafficSignalMesh(pool);
        scene.add(h.group);
        propHandles.set(pr.id, h);
      } else if (pr.kind === 'sergeant') {
        const h = createTrafficSergeantMesh(pool);
        scene.add(h.group);
        propHandles.set(pr.id, h);
      } else {
        const g = new THREE.Group();
        const c = new THREE.Mesh(pool.unitCone, coneMat);
        c.scale.set(0.65, 0.95, 0.65);
        c.position.set(0, 0.48, 0);
        g.add(c);
        const s = new THREE.Mesh(pool.unitCyl, coneStripeMat);
        s.scale.set(0.45, 0.16, 0.45);
        s.position.set(0, 0.56, 0);
        g.add(s);
        scene.add(g);
        propHandles.set(pr.id, { group: g, dispose: () => {} });
      }
    }

    let appliedWeather: DhakaWeatherMode | null = null;
    const applyWeather = (w: DhakaWeatherMode) => {
      appliedWeather = w;
      if (w === 'morning') {
        scene.background = new THREE.Color(0x93c5fd);
        scene.fog = new THREE.Fog(0xffe8c8, 60, 230);
        hemi.intensity = 1.05;
        sun.color.setHex(0xfde68a);
        sun.intensity = 1.45;
      } else if (w === 'afternoon') {
        scene.background = new THREE.Color(0x62a8db);
        scene.fog = new THREE.Fog(0xcfe2f2, 58, 230);
        hemi.intensity = 1.1;
        sun.color.setHex(0xfff4d6);
        sun.intensity = 1.55;
      } else if (w === 'rain') {
        scene.background = new THREE.Color(0x475569);
        scene.fog = new THREE.Fog(0x64748b, 40, 175);
        hemi.intensity = 0.78;
        sun.color.setHex(0xcbd5e1);
        sun.intensity = 0.85;
      } else {
        scene.background = new THREE.Color(0x090f1f);
        scene.fog = new THREE.Fog(0x0f172a, 45, 185);
        hemi.intensity = 0.5;
        sun.color.setHex(0x93c5fd);
        sun.intensity = 0.65;
      }
      rainLines.visible = w === 'rain';
    };

    const dummy = new THREE.Object3D();
    const onResize = () => {
      if (!mount) return;
      const w = Math.max(320, mount.clientWidth);
      const h = Math.max(240, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      studio.renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    let lastTime = performance.now();
    let lastNetSend = 0;
    let lastFullSync = 0;
    let lastUiSync = 0;

    const runPhysicsStep = (dt: number) => {
      const now = performance.now();
      const myInput = buildLocalInput();
      if (isHost) {
        const allInputs = new Map<string, BaperInput>(remoteInputsRef.current);
        allInputs.set(localPlayerId, myInput);
        const stepped = stepBaperWorld(worldRef.current, allInputs, dt, trackerRef.current);
        worldRef.current = stepped.next;

        for (const ev of stepped.localEvents) {
          if (ev === `smash:${localPlayerId}`) playBaperSfx('smash');
          else if (ev === `wreck:${localPlayerId}`) playBaperSfx('wreck');
          else if (ev === `sergeant:${localPlayerId}`) playBaperSfx('sergeant');
          else if (ev === `fare:${localPlayerId}`) playBaperSfx('fare');
          else if (ev === `charge:${localPlayerId}` && now - lastChargeSfxRef.current > 360) {
            lastChargeSfxRef.current = now;
            playBaperSfx('charge');
          }
        }

        if (now - lastNetSend > 55) {
          lastNetSend = now;
          tickRef.current += 1;
          if (lastFullSync === 0 || now - lastFullSync > 1400 || worldRef.current.phase === 'FINISHED') {
            lastFullSync = now;
            controller.broadcastGameState(
              tickRef.current,
              { ...worldRef.current, __full: true },
              { reliable: true }
            );
          } else {
            // Ultra-compact ~1 KB fast delta over unordered UDP channel (14x smaller!)
            controller.broadcastGameState(tickRef.current, buildBaperFastDelta(worldRef.current));
          }
        }
      } else if (now - lastNetSend > 40) {
        lastNetSend = now;
        controller.sendGameInput(myInput);
      }
    };

    const softPhysicsTimer = studio.isSoftwareGl
      ? window.setInterval(() => {
          runPhysicsStep(1 / 30);
          const now = performance.now();
          if (now - lastUiSync > 95) {
            lastUiSync = now;
            setSnapshot(worldRef.current);
          }
        }, 33)
      : null;

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!studio.isSoftwareGl) {
        runPhysicsStep(dt);
      }

      if (!isHost) {
        // ZERO-LAG DISTRIBUTED GUEST DHAKA DRIVING:
        // Guest's own vehicle simulates at 60fps locally; traffic, metro & other players interpolate smoothly!
        const tgt = remoteTargetRef.current;
        const cur = worldRef.current;
        const snapAge =
          lastRemoteSnapAtRef.current > 0
            ? Math.min(0.16, Math.max(0, (now - lastRemoteSnapAtRef.current) / 1000))
            : 0;
        const alpha = 1 - Math.exp(-15 * dt);

        const blendedPlayers = tgt.players.map((tp) => {
          const cp = cur.players.find((x) => x.id === tp.id);
          if (!cp) return { ...tp };
          if (tp.id === localPlayerId) {
            // Keep Guest's 60fps local movement unless stunned/sergeant-stopped or diverged > 20m!
            const serverForced = tp.stunTimer > 0 || tp.sergeantStop;
            const zDiff = Math.abs(wrappedDeltaZ(tp.z, cp.z));
            if (serverForced || zDiff > 20) {
              return { ...tp };
            }
            return {
              ...tp,
              x: cp.x,
              z: cp.z,
              rotY: cp.rotY,
              speed: cp.speed,
              brakeHoldSec: cp.brakeHoldSec,
            };
          }
          const predZ =
            (((tp.z - tp.speed * snapAge) % BAPER_LOOP_LEN) + BAPER_LOOP_LEN) % BAPER_LOOP_LEN;
          const dz = wrappedDeltaZ(predZ, cp.z);
          const nextZ = (((cp.z + dz * alpha) % BAPER_LOOP_LEN) + BAPER_LOOP_LEN) % BAPER_LOOP_LEN;
          return {
            ...tp,
            x: cp.x + (tp.x - cp.x) * alpha,
            z: nextZ,
            rotY: cp.rotY + (tp.rotY - cp.rotY) * alpha,
          };
        });
        const blendedTraffic = tgt.traffic.map((tv) => {
          const cv = cur.traffic.find((x) => x.id === tv.id);
          if (!cv) return tv;
          const predZ =
            (((tv.z + tv.dir * tv.speed * snapAge) % BAPER_LOOP_LEN) + BAPER_LOOP_LEN) %
            BAPER_LOOP_LEN;
          const dz = wrappedDeltaZ(predZ, cv.z);
          const nextZ = (((cv.z + dz * alpha) % BAPER_LOOP_LEN) + BAPER_LOOP_LEN) % BAPER_LOOP_LEN;
          return { ...tv, z: nextZ };
        });
        const predMetroZ =
          (((tgt.metroTrainZ - 42 * snapAge) % BAPER_LOOP_LEN) + BAPER_LOOP_LEN) % BAPER_LOOP_LEN;
        const dm = wrappedDeltaZ(predMetroZ, cur.metroTrainZ);
        const nextMetroZ =
          (((cur.metroTrainZ + dm * alpha) % BAPER_LOOP_LEN) + BAPER_LOOP_LEN) % BAPER_LOOP_LEN;

        worldRef.current = {
          ...tgt,
          players: blendedPlayers,
          traffic: blendedTraffic,
          metroTrainZ: nextMetroZ,
        };

        // Run Guest's own 60fps local driving physics (0ms latency!)
        stepLocalBaperPlayer(worldRef.current, localPlayerId, buildLocalInput(), dt);
      }

      const world = worldRef.current;
      if (world.weather !== appliedWeather) {
        applyWeather(world.weather);
      }

      const me = world.players.find((p) => p.id === localPlayerId) || world.players[0];
      const refZ = me ? me.z : 0;

      // 1. Update scrolling road dashes, central divider, Metro pillars
      const scrollOffset12 = (((BAPER_LOOP_LEN - refZ) % 12) + 12) % 12;
      const laneXs = [-8.6, -4.6, 4.6, 8.6];
      let dIdx = 0;
      for (let i = 0; i < 28; i++) {
        const rz = -190 + i * 12 + scrollOffset12;
        for (const lx of laneXs) {
          dummy.position.set(lx, 0.03, rz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(0.22, 0.02, 4.8);
          dummy.updateMatrix();
          dashInst.setMatrixAt(dIdx++, dummy.matrix);
        }
      }
      dashInst.instanceMatrix.needsUpdate = true;

      const divStartWorld = Math.floor(refZ / 8) * 8;
      for (let i = 0; i < dividerCount; i++) {
        const sampleWorldZ = divStartWorld - 240 + i * 8;
        const rz = sampleWorldZ - refZ;
        if (isDividerBreak(sampleWorldZ)) {
          dummy.scale.set(0.001, 0.001, 0.001);
          dummy.position.set(0, -10, rz);
        } else {
          dummy.scale.set(1.4, 0.56, 7.6);
          dummy.position.set(0, 0.28, rz);
        }
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        dividerInst.setMatrixAt(i, dummy.matrix);

        if (isDividerBreak(sampleWorldZ)) {
          dummy.scale.set(0.001, 0.001, 0.001);
        } else {
          dummy.scale.set(1.48, 0.14, 3.6);
          dummy.position.set(0, 0.58, rz);
        }
        dummy.updateMatrix();
        dividerCapInst.setMatrixAt(i, dummy.matrix);
      }
      dividerInst.instanceMatrix.needsUpdate = true;
      dividerCapInst.instanceMatrix.needsUpdate = true;

      const scrollOffset24 = (((BAPER_LOOP_LEN - refZ) % 24) + 24) % 24;
      for (let i = 0; i < pillarCount; i++) {
        const rz = -220 + i * 24 + scrollOffset24;
        dummy.position.set(0, 4.4, rz);
        dummy.scale.set(1.55, 8.8, 1.55);
        dummy.updateMatrix();
        pillarInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(0, 8.5, rz);
        dummy.scale.set(5.6, 0.9, 1.75);
        dummy.updateMatrix();
        pillarCapInst.setMatrixAt(i, dummy.matrix);
      }
      pillarInst.instanceMatrix.needsUpdate = true;
      pillarCapInst.instanceMatrix.needsUpdate = true;

      // Real CC0 .glb Dhaka City Buildings, Trees & 7 Iconic Dhaka Landmarks
      for (const s of glbBldgSlots) {
        const rz = wrappedDeltaZ(s.worldZ, refZ);
        const vis = rz > -215 && rz < 45;
        s.group.visible = vis;
        if (vis) s.group.position.z = rz;
      }
      for (const s of glbTreeSlots) {
        const rz = wrappedDeltaZ(s.worldZ, refZ);
        const vis = rz > -210 && rz < 40;
        s.group.visible = vis;
        if (vis) s.group.position.z = rz;
      }
      for (const lm of landmarks) {
        const rz = wrappedDeltaZ(lm.worldZ, refZ);
        const vis = rz > -230 && rz < 65;
        lm.group.visible = vis;
        if (vis) lm.group.position.z = rz;
      }

      // 2. Overhead MRT-6 Metro Rail Train
      const metroDz = wrappedDeltaZ(world.metroTrainZ, refZ);
      metroTrain.group.visible = Math.abs(metroDz) < 235;
      metroTrain.group.position.set(0, 9.65, metroDz);

      // 3. Monsoon Rain Streaks animation
      if (rainLines.visible && me) {
        const pos = rainGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rainDropCount; i++) {
          rainOffsets[i * 3 + 1] -= 26 * dt;
          if (rainOffsets[i * 3 + 1] < 0) rainOffsets[i * 3 + 1] += 18;
          const rx = me.x + rainOffsets[i * 3];
          const ry = rainOffsets[i * 3 + 1];
          const rz = rainOffsets[i * 3 + 2];
          pos.setXYZ(i * 2, rx, ry, rz);
          pos.setXYZ(i * 2 + 1, rx - 0.14, ry + 0.95, rz + 0.25);
        }
        pos.needsUpdate = true;
      }

      // 4. Players (7 Dhaka Vehicle Types across 1-10 Local P2P players)
      const activeIds = new Set<string>();
      for (const p of world.players) {
        activeIds.add(p.id);
        let handle = playerHandles.get(p.id);
        if (!handle || handle.vehicleType !== p.vehicleType) {
          if (handle) {
            scene.remove(handle.group);
            handle.dispose();
          }
          handle = createPlayerAutoMesh(pool, p.vehicleType, p.color);
          scene.add(handle.group);
          playerHandles.set(p.id, handle);
        }

        const relZ = wrappedDeltaZ(p.z, refZ);
        handle.group.visible = Math.abs(relZ) < 220;
        if (handle.group.visible) {
          const wobble = p.stunTimer > 0 ? Math.sin(now * 0.04) * 0.22 : 0;
          handle.group.position.set(p.x, 0, relZ);
          handle.group.rotation.set(0, p.rotY, wobble);
          for (const w of handle.wheels) {
            w.rotation.x -= p.speed * dt * 2.2;
          }
          const battMat = handle.batteryGlow.material as THREE.MeshBasicMaterial;
          if (p.isCharging) {
            battMat.color.setHex(now % 200 < 100 ? 0x38bdf8 : 0xfef08a);
          } else if (p.battery < 22) {
            battMat.color.setHex(0xef4444);
          } else {
            battMat.color.setHex(0x22c55e);
          }
        }
      }
      for (const [id, handle] of playerHandles.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(handle.group);
          handle.dispose();
          playerHandles.delete(id);
        }
      }

      // 5. Illegal Hook Charging Cable Arc
      if (me && me.isCharging) {
        const poleRelZ = wrappedDeltaZ(me.chargingPoleZ, refZ);
        const posArr = chargeLineGeo.attributes.position as THREE.BufferAttribute;
        posArr.setXYZ(0, me.x, 2.1, 0);
        posArr.setXYZ(1, me.chargingPoleX, 5.1, poleRelZ);
        posArr.needsUpdate = true;
        chargeLineMat.color.setHex(now % 160 < 80 ? 0x38bdf8 : 0xfde047);
        chargeArc.visible = true;
      } else {
        chargeArc.visible = false;
      }

      // 6. Angry Mob Chasers
      if (me && me.mobAnger >= 55 && me.mobDistance < 17) {
        angryMob.group.visible = true;
        angryMob.group.position.set(me.x, 0, me.mobDistance + 1.4);
        angryMob.runners.forEach((r, idx) => {
          r.position.y = Math.abs(Math.sin(now * 0.015 + idx * 1.3)) * 0.32;
        });
      } else {
        angryMob.group.visible = false;
      }

      // 7. Traffic Vehicles
      for (const tv of world.traffic) {
        const h = trafficHandles.get(tv.id);
        if (!h) continue;
        const relZ = wrappedDeltaZ(tv.z, refZ);
        h.group.visible = relZ > -210 && relZ < 45;
        if (h.group.visible) {
          h.group.position.set(tv.x, 0, relZ);
          h.group.rotation.y = tv.dir === 1 ? Math.PI : 0;
        }
      }

      // 8. Roadside Props (Tong, Yellow Pole Bay, Green Passenger Bay, Pink Bribe Bay, Cones, Signals, Sergeants)
      for (const pr of world.props) {
        const h = propHandles.get(pr.id);
        if (!h) continue;
        const relZ = wrappedDeltaZ(pr.z, refZ);
        const inView = !pr.smashed && relZ > -205 && relZ < 35;
        h.group.visible = inView;
        if (inView) {
          h.group.position.set(pr.x, 0, relZ);
          if (pr.kind === 'tong') {
            h.group.rotation.y = pr.x > 0 ? -Math.PI / 2 : Math.PI / 2;
          }
          if (h.lampMat) {
            h.lampMat.color.setHex(world.signalRed ? 0xef4444 : 0x22c55e);
          }
          if (h.ring) {
            const pulse = 1 + Math.sin(now * 0.008) * 0.14;
            h.ring.scale.set(pulse, 1, pulse);
          }
        }
      }

      // 9. Smooth Dynamic Speed FOV Chase Camera
      if (me) {
        const targetCamX = me.x * 0.92;
        const shake = me.stunTimer > 0 ? Math.sin(now * 0.06) * 0.35 : 0;
        const targetFov = 62 + Math.min(13, Math.max(0, me.speed) * 0.32);
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
          camera.updateProjectionMatrix();
        }
        camera.position.set(targetCamX + shake, 4.9, 9.8);
        camera.lookAt(me.x, 1.5, -18);
      }

      if (now - lastUiSync > 95) {
        lastUiSync = now;
        setSnapshot(world);
      }

      studio.renderer.render(scene, camera);
      studio.scheduleNextFrame(animate);
    };

    animate();

    return () => {
      disposed = true;
      if (softPhysicsTimer) window.clearInterval(softPhysicsTimer);
      window.removeEventListener('resize', onResize);
      playerHandles.forEach((h) => h.dispose());
      trafficHandles.forEach((h) => h.dispose());
      propHandles.forEach((h) => h.dispose());
      landmarks.forEach((lm) => lm.dispose());
      metroTrain.dispose();
      angryMob.dispose();
      pool.dispose();
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      studio.dispose();
    };
  }, [buildLocalInput, controller, isHost, localPlayerId]);

  const me = snapshot.players.find((p) => p.id === localPlayerId) || snapshot.players[0];
  const zone = me
    ? getDhakaZoneForZ(me.z)
    : { name: 'Shahbagh', bn: 'শাহবাগ', landmark: 'Shaheed Minar' };
  const sortedLeaderboard = [...snapshot.players].sort((a, b) => b.nationalLoss - a.nationalLoss);
  const winner = sortedLeaderboard[0];
  const myVehicleSpec = me ? BAPER_VEHICLES[me.vehicleType] : BAPER_VEHICLES.auto;
  const speedKmh = Math.max(0, Math.round(Math.abs(me?.speed ?? 0) * 2.8));
  const mins = Math.floor(snapshot.timeLeft / 60);
  const secs = Math.floor(snapshot.timeLeft % 60);
  const timeStr = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

  const activeBubbles = snapshot.players.filter((p) => p.speechTimer > 0 && p.speechText);
  const dropOffDist =
    me && me.carryingPassenger
      ? Math.round(Math.abs(wrappedDeltaZ(me.carryingPassenger.destZ, me.z)))
      : 0;

  const holdKey = (key: 'up' | 'down' | 'left' | 'right' | 'boost' | 'hookCharge') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic event
      }
      localInputRef.current[key] = true;
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      localInputRef.current[key] = false;
    },
    onPointerCancel: () => {
      localInputRef.current[key] = false;
    },
    onLostPointerCapture: () => {
      localInputRef.current[key] = false;
    },
  });

  const handleExit = () => {
    if (isHost) controller.returnToLobby();
    else onExitToLobby();
  };

  const WeatherIcon =
    snapshot.weather === 'morning'
      ? Sunrise
      : snapshot.weather === 'rain'
        ? CloudRain
        : snapshot.weather === 'night'
          ? Moon
          : Sun;

  return (
    <LandscapeGameShell gameTitle="Baper Rasta 3D — বাপের রাস্তা">
      <div className="relative h-full w-full overflow-hidden bg-[#0B1120]">
        <div ref={mountRef} className="h-full w-full touch-none select-none" />

        {/* TOP COMPACT HUD */}
        <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 z-10 flex items-start justify-between gap-2">
          {/* Left: Exit + Zone + Pocket Cash + National Loss + Combo */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-[#070D19]/90 px-3 py-1.5 shadow-lg">
            <button
              type="button"
              tabIndex={-1}
              onClick={handleExit}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-amber-400 transition-colors whitespace-nowrap"
            >
              <ChevronLeft className="h-4 w-4" />
              Exit
            </button>
            <div className="h-3.5 w-px bg-white/15" />
            <div className="flex items-center gap-1.5">
              <span className="font-display text-xs font-bold text-amber-400">বাপের রাস্তা 3D</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                {zone.name} · {zone.bn}
              </span>
            </div>
            <div className="h-3.5 w-px bg-white/15" />
            <div className="font-mono text-xs font-bold text-white tabular-nums">{timeStr}</div>
            <div className="h-3.5 w-px bg-white/15" />
            <div className="flex items-center gap-1 text-xs" title="Pocket Cash">
              <Coins className="h-3.5 w-3.5 text-emerald-400" />
              <span className="font-mono font-bold text-emerald-300 tabular-nums">
                ৳{(me?.pocketCash ?? 500).toLocaleString()}
              </span>
            </div>
            <div className="h-3.5 w-px bg-white/15" />
            <div className="flex items-center gap-1 text-xs">
              <span className="text-[10px] font-semibold text-rose-300">ক্ষতি:</span>
              <span className="font-mono font-bold text-amber-300 tabular-nums">
                ৳{(me?.nationalLoss ?? 0).toLocaleString()}
              </span>
            </div>
            {me && me.comboMult > 1 && (
              <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                {me.comboMult}×
              </span>
            )}
          </div>

          {/* Center Alerts & Passenger Trip Indicator */}
          <div className="hidden md:flex flex-col items-center gap-1">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span
                className={`rounded-lg border px-2 py-1 text-[11px] font-bold uppercase tracking-wider ${
                  snapshot.signalRed
                    ? 'border-rose-400/70 bg-rose-600/90 text-white'
                    : 'border-emerald-400/50 bg-emerald-600/80 text-white'
                }`}
              >
                {snapshot.signalRed ? '● RED · স্যার দেখছে!' : '● GREEN'}
              </span>
              {me?.wrongSideActive && (
                <span className="rounded-lg border border-amber-300/80 bg-rose-600/95 px-2 py-1 text-[11px] font-black text-white animate-pulse">
                  2× উল্টো পথ!
                </span>
              )}
              {me?.isCharging && (
                <span className="rounded-lg border border-cyan-300 bg-cyan-500/90 px-2 py-1 text-[11px] font-black text-slate-950">
                  ⚡ YELLOW BAY CHARGE!
                </span>
              )}
              {me?.nearBribeBayId && (
                <span className="rounded-lg border border-pink-300 bg-pink-500/90 px-2 py-1 text-[11px] font-black text-white">
                  💗 PINK MAMA BAY
                </span>
              )}
              {me && me.mobAnger >= 55 && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-orange-300 bg-orange-600/95 px-2 py-1 text-[11px] font-black text-white animate-pulse">
                  <Flame className="h-3.5 w-3.5" />
                  MOB ({Math.round(me.mobDistance)}m)
                </span>
              )}
            </div>

            {me?.carryingPassenger && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-950/90 px-3 py-1 text-[11px] font-bold text-emerald-200 shadow-md">
                <Navigation className="h-3.5 w-3.5 text-emerald-400" />
                Drop-off: {me.carryingPassenger.zoneName} ({me.carryingPassenger.zoneBn}) ·{' '}
                {dropOffDist}m · +৳{me.carryingPassenger.baseFare + 40}
              </div>
            )}
          </div>

          {/* Right: Weather Cycle + Battery + Mob + Speed */}
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#070D19]/90 px-3 py-1.5 shadow-lg">
            <button
              type="button"
              tabIndex={-1}
              onClick={triggerWeatherCycle}
              title="Switch Dhaka Weather [M]"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-sky-200 hover:border-amber-400"
            >
              <WeatherIcon className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden sm:inline">{WEATHER_META[snapshot.weather].bn}</span>
            </button>

            <div className="w-20">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="inline-flex items-center gap-0.5 text-cyan-300">
                  <BatteryCharging className="h-3 w-3" />
                  BATT
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    (me?.battery ?? 100) < 22 ? 'text-rose-400 animate-pulse' : 'text-white'
                  }`}
                >
                  {Math.round(me?.battery ?? 100)}%
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full transition-all ${
                    me?.isCharging
                      ? 'bg-cyan-400'
                      : (me?.battery ?? 100) < 22
                        ? 'bg-rose-500'
                        : (me?.battery ?? 100) < 50
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, me?.battery ?? 0))}%` }}
                />
              </div>
            </div>

            <div className="hidden sm:block w-16">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="text-orange-300">MOB</span>
                <span className="font-mono text-white tabular-nums">
                  {Math.round(me?.mobAnger ?? 0)}%
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-orange-500 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, me?.mobAnger ?? 0))}%` }}
                />
              </div>
            </div>

            <div className="border-l border-white/15 pl-2.5 text-right">
              <div className="font-mono text-sm font-black leading-none text-white tabular-nums">
                {speedKmh}
              </div>
              <div className="text-[9px] font-semibold text-slate-400">KM/H</div>
            </div>
          </div>
        </div>

        {/* Floating Sound-Bomb Speech Bubbles */}
        {activeBubbles.length > 0 && (
          <div className="pointer-events-none absolute top-14 left-1/2 z-10 -translate-x-1/2 flex flex-col items-center gap-1.5">
            {activeBubbles.slice(0, 2).map((bp) => (
              <div
                key={bp.id}
                className="flex items-center gap-2 rounded-2xl border-2 border-amber-400 bg-[#070D19]/92 px-4 py-1 shadow-xl"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: bp.color }}
                />
                <span className="text-xs font-bold text-amber-300">{bp.name}:</span>
                <span className="text-sm font-black text-white">{bp.speechText}</span>
              </div>
            ))}
          </div>
        )}

        {/* Live 1–10P Board */}
        {snapshot.players.length > 1 && (
          <div className="pointer-events-none hidden lg:block absolute top-16 right-2.5 z-10 w-52 rounded-xl border border-white/10 bg-[#070D19]/82 p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-1.5">
              Live Chaos Board (৳)
            </p>
            <div className="space-y-1">
              {sortedLeaderboard.slice(0, 5).map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between text-[11px] ${
                    p.id === localPlayerId ? 'font-bold text-amber-300' : 'text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="font-mono text-slate-400">#{idx + 1}</span>
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="font-mono tabular-nums">৳{p.nationalLoss.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Green Bay Passenger Fare Haggle Prompt! */}
        {me?.activeOffer && snapshot.phase === 'RACING' && !me.sergeantStop && (
          <div className="absolute top-20 left-1/2 z-20 -translate-x-1/2 w-full max-w-sm px-3">
            <div className="rounded-2xl border-2 border-emerald-400 bg-[#070D19]/95 p-3.5 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HandCoins className="h-5 w-5 text-emerald-400 shrink-0" />
                  <div>
                    <p className="text-xs font-black text-white">
                      যাত্রী যাবে: {me.activeOffer.zoneName} ({me.activeOffer.zoneBn})
                    </p>
                    <p className="text-[11px] font-bold text-emerald-300">
                      Offered Fare: ৳{me.activeOffer.baseFare} · +৳40 Drop Bonus
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-amber-300">
                  {Math.ceil(me.activeOffer.patienceSec)}s
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => triggerHaggleChoice('accept')}
                  className="rounded-lg bg-emerald-500 px-2 py-2 text-[11px] font-black text-slate-950 hover:bg-emerald-400"
                >
                  Accept Ride
                </button>
                <button
                  type="button"
                  disabled={me.activeOffer.haggled}
                  onClick={() => triggerHaggleChoice('haggle')}
                  className="rounded-lg bg-amber-500 px-2 py-2 text-[11px] font-black text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                >
                  {me.activeOffer.haggled ? 'Agreed!' : 'Haggle +৳60'}
                </button>
                <button
                  type="button"
                  onClick={() => triggerHaggleChoice('decline')}
                  className="rounded-lg border border-white/20 bg-white/10 px-2 py-2 text-[11px] font-bold text-slate-200 hover:bg-white/20"
                >
                  Pass
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Live Feed Strip */}
        {snapshot.feed[0] && (
          <div className="pointer-events-none hidden md:flex absolute bottom-2.5 left-1/2 z-10 -translate-x-1/2 items-center gap-2 rounded-lg border border-white/10 bg-[#070D19]/85 px-3 py-1 text-[11px] text-slate-200">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span className="truncate max-w-md">{snapshot.feed[0].text}</span>
          </div>
        )}

        {/* TRAFFIC SERGEANT BRIBE MODAL */}
        {me?.sergeantStop && snapshot.phase === 'RACING' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-4">
            <div className="w-full max-w-md rounded-2xl border-2 border-amber-400 bg-[#0F172A] p-5 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 shrink-0">
                  <ShieldAlert className="h-7 w-7" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    ট্রাফিক সার্জেন্ট ধরেছে!
                  </h2>
                  <p className="text-xs text-amber-300">
                    Traffic Sergeant Stopped You at Red Signal
                  </p>
                </div>
              </div>
              <p className="mt-3 rounded-xl border border-white/10 bg-[#0B1120] p-3 text-sm text-slate-200">
                &ldquo;মামা, লাল সিগন্যাল ভেঙে চালাচ্ছিস? চা-পানি দে, না হলে মামলা!&rdquo;
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => triggerBribeChoice('pay')}
                  className="rounded-xl bg-emerald-500 px-4 py-3 text-sm font-black text-slate-950 hover:bg-emerald-400 transition-colors"
                >
                  ৳200 চা-পানি দিন
                  <span className="block text-[10px] font-semibold opacity-80">
                    Pay Bribe · Instant Clear
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerBribeChoice('flee')}
                  className="rounded-xl bg-rose-600 px-4 py-3 text-sm font-black text-white hover:bg-rose-500 transition-colors"
                >
                  পালাও! (FLEE)
                  <span className="block text-[10px] font-semibold opacity-90">
                    +৳1,200 Chaos · Angry Mob!
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PLAY-STORE ANDROID DRIVING CONTROLS */}
        {snapshot.phase === 'RACING' && !me?.sergeantStop && (
          <>
            {/* Bottom-Left: 7-Vehicle Quick Picker + Left/Right Steer Arrows */}
            <div className="absolute bottom-3 left-3 z-10 flex flex-col items-start gap-1.5">
              {vehMenuOpen && (
                <div className="flex flex-wrap gap-1 max-w-[260px] rounded-xl border border-white/20 bg-[#070D19]/95 p-1.5 shadow-2xl">
                  {BAPER_VEHICLE_ORDER.map((vt) => {
                    const spec = BAPER_VEHICLES[vt];
                    const active = me?.vehicleType === vt;
                    return (
                      <button
                        key={vt}
                        type="button"
                        tabIndex={-1}
                        onClick={() => triggerSelectVehicle(vt)}
                        className={`rounded-lg px-2 py-1 text-[10px] font-bold transition-colors ${
                          active
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        {spec.bnName}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={triggerSwitchVehicle}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#070D19]/88 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 hover:border-amber-400 active:scale-95"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {myVehicleSpec.bnName} [E]
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setVehMenuOpen((v) => !v)}
                  className="rounded-xl border border-white/20 bg-[#070D19]/88 px-2 py-1.5 text-[10px] font-bold text-slate-200 hover:border-amber-400"
                >
                  7 Rides
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Steer Left"
                  {...holdKey('left')}
                  className="flex h-15 w-15 items-center justify-center rounded-2xl border-2 border-white/25 bg-[#070D19]/85 text-white shadow-lg active:scale-95 active:border-amber-400 active:bg-amber-500/30 select-none touch-none"
                >
                  <ArrowLeft className="h-7 w-7" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Steer Right"
                  {...holdKey('right')}
                  className="flex h-15 w-15 items-center justify-center rounded-2xl border-2 border-white/25 bg-[#070D19]/85 text-white shadow-lg active:scale-95 active:border-amber-400 active:bg-amber-500/30 select-none touch-none"
                >
                  <ArrowRight className="h-7 w-7" />
                </button>
              </div>
            </div>

            {/* Bottom-Right: Icon-Only Charge, Horn, Sound Bomb + Brake & 1-Tap Turbo/Gas Pedals */}
            <div className="absolute bottom-3 right-3 z-10 flex items-end gap-2">
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Hook Charge"
                    title="Hook Charge (C)"
                    {...holdKey('hookCharge')}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 shadow-lg active:scale-95 select-none touch-none ${
                      me?.nearPoleId
                        ? 'border-cyan-300 bg-cyan-400 text-slate-950 animate-pulse'
                        : 'border-cyan-400/50 bg-[#070D19]/88 text-cyan-300'
                    }`}
                  >
                    <Zap className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Horn"
                    title="Horn (H)"
                    onClick={triggerHorn}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/60 bg-amber-500/20 text-amber-300 active:scale-95"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Sound Bomb"
                    title="Sound Bomb (B)"
                    onClick={triggerSoundBomb}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-rose-400/70 bg-rose-500/25 text-rose-200 active:scale-95"
                  >
                    <Megaphone className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Brake or Reverse"
                    title="Brake / Reverse"
                    {...holdKey('down')}
                    className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-rose-400/75 bg-rose-600/40 text-rose-100 shadow-lg active:scale-95 active:bg-rose-500/70 select-none touch-none"
                  >
                    <ArrowDown className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Turbo Boost"
                    title="1-Tap Turbo Boost"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore
                      }
                      localInputRef.current.boost = true;
                      turboBurstUntilRef.current = performance.now() + 1600;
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
                    className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-orange-400/85 bg-orange-500/45 text-orange-100 shadow-lg active:scale-95 active:bg-orange-400 active:text-slate-950 select-none touch-none"
                  >
                    <Flame className="h-6 w-6" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Accelerate"
                title="Accelerate"
                {...holdKey('up')}
                className="flex h-24 w-15 items-center justify-center rounded-2xl border-2 border-emerald-400/80 bg-emerald-500/45 text-emerald-50 shadow-xl active:scale-95 active:bg-emerald-500 active:text-slate-950 select-none touch-none"
              >
                <ChevronsUp className="h-8 w-8" />
              </button>
            </div>
          </>
        )}

        {/* END-OF-ROUND SATIRICAL NEWSPAPER FRONT PAGE: "দৈনিক যানজট" */}
        {snapshot.phase === 'FINISHED' && winner && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4 overflow-y-auto">
            <div className="w-full max-w-2xl rounded-xl border-4 border-[#2C241E] bg-[#F4ECD8] p-5 text-[#1A1614] shadow-2xl">
              <div className="border-b-4 border-double border-[#1A1614] pb-2 text-center">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-[#52473D]">
                  <span>DHAKA CHAOS EDITION</span>
                  <span>মূল্য: ৳৫ মাত্র</span>
                  <span>1–10P LOCAL P2P</span>
                </div>
                <h2 className="mt-1 font-display text-3xl sm:text-4xl font-black tracking-tight text-[#1A1614]">
                  দৈনিক যানজট · DOINIK JANJOT
                </h2>
              </div>

              <div className="mt-3 border-b-2 border-[#1A1614] pb-3 text-center">
                <span className="inline-block rounded bg-[#B91C1C] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-white">
                  BREAKING CHAOS HEADLINE
                </span>
                <h3 className="mt-2 font-display text-xl sm:text-2xl font-black leading-snug text-[#1A1614]">
                  {winner.name} উল্টো পথে গাড়ি চালিয়ে ৳{winner.nationalLoss.toLocaleString()} জাতীয় ক্ষতি করেছে!
                </h3>
                <p className="mt-1 text-xs font-semibold text-[#473E35]">
                  Passengers: {winner.passengersDelivered} · Pocket Cash: ৳{winner.pocketCash.toLocaleString()} · Tong
                  Shops: {winner.tongSmashed} · Cha-Pani Bribes: {winner.bribesPaid}
                </p>
              </div>

              <div className="mt-3 max-h-44 overflow-y-auto rounded-lg border border-[#1A1614]/25 bg-[#EDE2C8] p-2.5">
                <div className="space-y-1.5">
                  {sortedLeaderboard.map((p, idx) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between border-b border-[#1A1614]/15 pb-1 last:border-b-0 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-black w-6">#{idx + 1}</span>
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="truncate font-bold">{p.name}</span>
                        <span className="text-[10px] text-[#52473D]">
                          ({BAPER_VEHICLES[p.vehicleType].name})
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono font-black tabular-nums">
                        <span className="text-emerald-800">৳{p.pocketCash.toLocaleString()}</span>
                        <span className="text-[#991B1B]">৳{p.nationalLoss.toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleExit}
                  className="rounded-lg border-2 border-[#1A1614] px-4 py-2 text-xs font-bold text-[#1A1614] hover:bg-[#1A1614]/10"
                >
                  Back to Lobby
                </button>
                {isHost && (
                  <button
                    type="button"
                    onClick={handleRestartRound}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#B91C1C] px-5 py-2 text-xs font-black text-white hover:bg-[#991B1B]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Play Another Round
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </LandscapeGameShell>
  );
}
