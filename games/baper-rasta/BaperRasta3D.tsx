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
  Coins,
  Coffee,
  Flame,
  Megaphone,
  Play,
  RotateCcw,
  ShieldAlert,
  Siren,
  Volume2,
  Wrench,
  Zap,
} from 'lucide-react';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { instantiateStaticGlb } from '@/lib/three/glbLibrary';
import { createStudioRenderer } from '@/lib/three/sceneKit';
import BaperGarageModal from './BaperGarageModal';
import {
  BaperGarageProfile,
  computeCoinsFromNationalLoss,
  getBaperPerformanceMods,
  loadBaperGarageProfile,
  saveBaperGarageProfile,
} from './garageProfile';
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
  createPedestrianMesh,
  createPlayerAutoMesh,
  createRoadBayMesh,
  createTongShopMesh,
  createTrafficMesh,
  createTrafficSergeantMesh,
  createTrafficSignalMesh,
  PlayerAutoHandle,
} from './models';
import {
  BaperFastDelta,
  BaperInput,
  BaperSnapshot,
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

function playBaperSfx(
  kind: 'horn' | 'airhorn' | 'musical' | 'smash' | 'charge' | 'sergeant' | 'wreck' | 'fare'
) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (kind === 'horn' || kind === 'airhorn' || kind === 'musical') {
      const freqs =
        kind === 'airhorn' ? [220, 277, 330] : kind === 'musical' ? [523, 659, 784, 880] : [420, 530];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === 'musical' ? 'triangle' : 'sawtooth';
        const startAt = kind === 'musical' ? now + idx * 0.08 : now;
        const dur = kind === 'airhorn' ? 0.42 : kind === 'musical' ? 0.14 : 0.32;
        osc.frequency.setValueAtTime(freq, startAt);
        if (kind === 'horn') osc.frequency.setValueAtTime(freq * 1.12, startAt + 0.14);
        gain.gain.setValueAtTime(0.09, startAt);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + dur + 0.02);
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
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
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
      // Red warning light crash siren
      [880, 620, 880].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + idx * 0.16);
        gain.gain.setValueAtTime(0.14, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.16);
      });
    }
    window.setTimeout(() => {
      void ctx.close();
    }, 650);
  } catch {
    // Ignore audio context block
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
  const [screenMode, setScreenMode] = useState<'START' | 'GARAGE' | 'PLAYING'>('START');
  const screenModeRef = useRef<'START' | 'GARAGE' | 'PLAYING'>('START');

  const [garageProfile, setGarageProfile] = useState<BaperGarageProfile>(() =>
    loadBaperGarageProfile()
  );
  const garageProfileRef = useRef<BaperGarageProfile>(garageProfile);
  const [lastEarnedCoins, setLastEarnedCoins] = useState<number>(0);
  const awardedSeedRef = useRef<number | null>(null);

  const [snapshot, setSnapshot] = useState<BaperSnapshot>(() =>
    createInitialBaperWorld(room.players, seed)
  );
  const worldRef = useRef<BaperSnapshot>(snapshot);
  const remoteTargetRef = useRef<BaperSnapshot>(snapshot);
  const lastRemoteSnapAtRef = useRef(0);
  const showNamesRef = useRef(controller.getShowPlayerNames());

  const localInputRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
    hookCharge: false,
    bribeNowSeq: 0,
    hornSeq: 0,
    soundBombSeq: 0,
    switchVehicleSeq: 0,
    weatherSeq: 0,
    haggleChoice: undefined as { action: 'accept' | 'haggle' | 'decline'; seq: number } | undefined,
    bribeChoice: undefined as { choice: 'pay' | 'flee'; seq: number } | undefined,
  });

  const remoteInputsRef = useRef<Map<string, BaperInput>>(new Map());
  const trackerRef = useRef(createBaperSeqTracker());
  const tickRef = useRef(0);
  const lastChargeSfxRef = useRef(0);
  const [chargingLockUi, setChargingLockUi] = useState(false);

  useEffect(() => {
    screenModeRef.current = screenMode;
  }, [screenMode]);

  useEffect(() => {
    garageProfileRef.current = garageProfile;
  }, [garageProfile]);

  useEffect(() => {
    return controller.subscribeShowPlayerNames((val) => {
      showNamesRef.current = val;
    });
  }, [controller]);

  // Multiplayer Horn Receiver so opponents hear each other's horns!
  useEffect(() => {
    return controller.subscribeHorn((ev) => {
      if (ev.playerId === localPlayerId) return;
      playBaperSfx(ev.style === 'truck' ? 'airhorn' : ev.style === 'bike' ? 'musical' : 'horn');
    });
  }, [controller, localPlayerId]);

  const handleUpdateGarage = useCallback((next: BaperGarageProfile) => {
    setGarageProfile(next);
    saveBaperGarageProfile(next);
  }, []);

  // Credit 50 Coins per ৳1,00,000 National Loss when local player finishes or crashes into Bus/Truck
  const localPlayer = snapshot.players.find((p) => p.id === localPlayerId) || snapshot.players[0];
  const isLocalGameOver = Boolean(localPlayer?.wrecked) || snapshot.phase === 'FINISHED';

  useEffect(() => {
    if (!isLocalGameOver || !localPlayer) return;
    if (awardedSeedRef.current === seed) return;
    awardedSeedRef.current = seed;
    const earned = computeCoinsFromNationalLoss(localPlayer.nationalLoss);
    queueMicrotask(() => {
      setLastEarnedCoins(earned);
      if (earned > 0) {
        const updated: BaperGarageProfile = {
          ...garageProfileRef.current,
          coins: garageProfileRef.current.coins + earned,
        };
        setGarageProfile(updated);
        saveBaperGarageProfile(updated);
      }
    });
  }, [isLocalGameOver, localPlayer, seed]);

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
          mobAnger: 5,
          mobDistance: 16,
          publicChaseMeters: 0,
          publicHitCount: 0,
          carsBikesSmashed: 0,
          wrecked: false,
          wreckReason: null,
          wrongSideActive: false,
          sergeantStop: false,
          sergeantCooldown: 6,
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
      queueMicrotask(() => setSnapshot({ ...worldRef.current }));
    }
  }, [isHost, room.players, controller]);

  const buildLocalInput = useCallback((): BaperInput => {
    const k = localInputRef.current;
    const mods = getBaperPerformanceMods(garageProfileRef.current.loadout);
    const rawForward = (k.up ? 1 : 0) - (k.down ? 1 : 0);
    let clientPose: BaperInput['clientPose'] = undefined;
    if (!isHost) {
      const myP = worldRef.current.players.find((pl) => pl.id === localPlayerId);
      if (myP && !myP.wrecked && myP.stunTimer <= 0 && !myP.sergeantStop && !myP.isCharging) {
        clientPose = {
          x: myP.x,
          z: myP.z,
          rotY: myP.rotY,
          speed: myP.speed,
        };
      }
    }
    return {
      forward: k.hookCharge ? 0 : rawForward,
      turn: k.hookCharge ? 0 : (k.right ? 1 : 0) - (k.left ? 1 : 0),
      boost: k.boost,
      hookCharge: k.hookCharge,
      bribeNowSeq: k.bribeNowSeq,
      hornSeq: k.hornSeq,
      soundBombSeq: k.soundBombSeq,
      switchVehicleSeq: k.switchVehicleSeq,
      weatherSeq: k.weatherSeq,
      haggleChoice: k.haggleChoice,
      bribeChoice: k.bribeChoice,
      speedMul: mods.speedMul,
      turnMul: mods.turnMul,
      drainMul: mods.drainMul,
      chargeMul: mods.chargeMul,
      clientPose,
    };
  }, [isHost, localPlayerId]);

  const triggerHorn = useCallback(() => {
    localInputRef.current.hornSeq += 1;
    const hornType = garageProfileRef.current.loadout.extraHorn;
    playBaperSfx(
      hornType === 'bus_airhorn' ? 'airhorn' : hornType === 'musical_dhaka' ? 'musical' : 'horn'
    );
    const meNow = worldRef.current.players.find((pl) => pl.id === localPlayerId);
    controller.broadcastHorn(
      meNow?.x ?? 0,
      meNow?.z ?? 0,
      hornType === 'bus_airhorn' ? 'truck' : hornType === 'musical_dhaka' ? 'bike' : 'car'
    );
  }, [controller, localPlayerId]);

  const triggerSoundBomb = useCallback(() => {
    localInputRef.current.soundBombSeq += 1;
    playBaperSfx('airhorn');
  }, []);

  const triggerPinkBribe = useCallback(() => {
    localInputRef.current.bribeNowSeq += 1;
    playBaperSfx('fare');
  }, []);

  const toggleChargingLock = useCallback(() => {
    const nextVal = !localInputRef.current.hookCharge;
    localInputRef.current.hookCharge = nextVal;
    setChargingLockUi(nextVal);
    if (nextVal) {
      localInputRef.current.up = false;
      localInputRef.current.down = false;
    }
  }, []);

  const triggerBribeChoice = useCallback((choice: 'pay' | 'flee') => {
    const nextSeq = (localInputRef.current.bribeChoice?.seq || 0) + 1;
    localInputRef.current.bribeChoice = { choice, seq: nextSeq };
    if (choice === 'flee') playBaperSfx('horn');
  }, []);

  const handleRestartRound = useCallback(() => {
    awardedSeedRef.current = null;
    setLastEarnedCoins(0);
    localInputRef.current.hookCharge = false;
    setChargingLockUi(false);
    if (isHost) {
      const nextSeed = Math.floor(1000 + Math.random() * 900_000);
      controller.startGame(nextSeed);
    } else if (room.roomMode === 'democratic') {
      controller.sendDemocraticRequest('play_again', 'নতুন রাউন্ড শুরু করার অনুরোধ');
    }
  }, [controller, isHost, room.roomMode]);

  // Release charging lock automatically once battery hits 100%
  useEffect(() => {
    if (chargingLockUi && localPlayer && (localPlayer.battery >= 99.5 || !localPlayer.nearPoleId)) {
      localInputRef.current.hookCharge = false;
      queueMicrotask(() => setChargingLockUi(false));
    }
  }, [chargingLockUi, localPlayer]);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screenModeRef.current !== 'PLAYING') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      const k = localInputRef.current;
      if (code === 'KeyW' || code === 'ArrowUp') {
        e.preventDefault();
        k.hookCharge = false;
        setChargingLockUi(false);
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
      } else if (code === 'KeyC' && !e.repeat) {
        toggleChargingLock();
      } else if (code === 'KeyH' && !e.repeat) {
        triggerHorn();
      } else if (code === 'KeyB' && !e.repeat) {
        triggerSoundBomb();
      } else if (code === 'KeyF' && !e.repeat) {
        triggerPinkBribe();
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
    };

    const resetKeys = () => {
      const k = localInputRef.current;
      k.up = k.down = k.left = k.right = k.boost = false;
    };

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
  }, [toggleChargingLock, triggerHorn, triggerPinkBribe, triggerSoundBomb]);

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
            const curElapsed = remoteTargetRef.current.elapsed;
            if (
              maybeDelta.phase === remoteTargetRef.current.phase &&
              maybeDelta.elapsed < curElapsed &&
              curElapsed - maybeDelta.elapsed < 3
            ) {
              return;
            }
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

  // Three.js 60fps Dhaka Corridor Scene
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

    const hemi = new THREE.HemisphereLight(0xf8fbff, 0x3f5e36, 1.08);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4d6, 1.55);
    sun.position.set(42, 68, 35);
    scene.add(sun);

    const pool = createBaperModelPool();
    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];

    const groundGeo = new THREE.PlaneGeometry(260, 440);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshLambertMaterial({ color: 0x3f6237 });
    ownedGeos.push(groundGeo);
    ownedMats.push(groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.06, -40);
    scene.add(ground);

    const roadGeo = new THREE.PlaneGeometry(31.8, 440);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x262c36 });
    ownedGeos.push(roadGeo);
    ownedMats.push(roadMat);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, 0, -40);
    scene.add(road);

    const walkMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    ownedMats.push(walkMat);
    for (const sx of [-17.8, 17.8]) {
      const sw = new THREE.Mesh(pool.unitBox, walkMat);
      sw.scale.set(4.8, 0.28, 440);
      sw.position.set(sx, 0.12, -40);
      scene.add(sw);
    }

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

    interface GlbWorldSlot {
      worldZ: number;
      group: THREE.Group;
    }
    const glbBldgSlots: GlbWorldSlot[] = [];
    const glbTreeSlots: GlbWorldSlot[] = [];

    for (let i = 0; i < 42; i++) {
      const z = (i * 40 + 18) % BAPER_LOOP_LEN;
      const side = i % 2 === 0 ? -1 : 1;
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

    const landmarks = createDhakaLandmarks(pool);
    landmarks.forEach((lm) => scene.add(lm.group));

    const metroTrain = createMetroTrainMesh(pool);
    scene.add(metroTrain.group);

    // Charging electric cable arc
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

    // Chasing Pedestrians (পাবলিক) who chase for 100m!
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
      } else if (pr.kind === 'pedestrian') {
        const h = createPedestrianMesh(pool, pr.color || '#38bdf8');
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
    let lastSyncedPhase: BaperSnapshot['phase'] | '' = '';
    let lastSyncedPlayers = 0;
    let lastUiSync = 0;

    const runPhysicsStep = (dt: number) => {
      // Pause solo simulation while on Start Screen / Garage so player isn't hit before pressing Start!
      if (screenModeRef.current !== 'PLAYING' && room.players.filter((pl) => pl.kind !== 'bot').length <= 1) {
        return;
      }

      const now = performance.now();
      const myInput = buildLocalInput();
      if (isHost) {
        const allInputs = new Map<string, BaperInput>(remoteInputsRef.current);
        allInputs.set(localPlayerId, myInput);
        const stepped = stepBaperWorld(worldRef.current, allInputs, dt, trackerRef.current);
        worldRef.current = stepped.next;

        for (const ev of stepped.localEvents) {
          if (ev === `smash:${localPlayerId}`) playBaperSfx('smash');
          else if (ev === `wreck_gameover:${localPlayerId}` || ev === `wreck:${localPlayerId}`) {
            playBaperSfx('wreck');
          } else if (ev === `sergeant:${localPlayerId}`) playBaperSfx('sergeant');
          else if (ev === `fare:${localPlayerId}` || ev === `bribe:${localPlayerId}`) {
            playBaperSfx('fare');
          } else if (ev === `charge:${localPlayerId}` && now - lastChargeSfxRef.current > 380) {
            lastChargeSfxRef.current = now;
            playBaperSfx('charge');
          }
        }

        const syncIntervalMs = controller.getRecommendedSyncIntervalMs();
        if (now - lastNetSend >= syncIntervalMs) {
          lastNetSend = now;
          tickRef.current += 1;
          const phaseChanged = worldRef.current.phase !== lastSyncedPhase;
          const playerCountChanged = worldRef.current.players.length !== lastSyncedPlayers;
          if (lastFullSync === 0 || phaseChanged || playerCountChanged) {
            lastFullSync = now;
            lastSyncedPhase = worldRef.current.phase;
            lastSyncedPlayers = worldRef.current.players.length;
            controller.broadcastGameState(
              tickRef.current,
              { ...worldRef.current, __full: true },
              { reliable: true }
            );
          } else {
            controller.broadcastGameState(tickRef.current, buildBaperFastDelta(worldRef.current));
          }
        }
      } else if (now - lastNetSend >= 33) {
        lastNetSend = now;
        controller.sendGameInput(myInput);
      }
    };

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      runPhysicsStep(dt);

      if (!isHost) {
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
            const serverForced = tp.wrecked || tp.stunTimer > 0 || tp.sergeantStop || tp.isCharging;
            const zDiff = Math.abs(wrappedDeltaZ(tp.z, cp.z));
            if (serverForced || zDiff > 20) return { ...tp };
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

        if (screenModeRef.current === 'PLAYING') {
          stepLocalBaperPlayer(worldRef.current, localPlayerId, buildLocalInput(), dt);
        }
      }

      const world = worldRef.current;
      if (world.weather !== appliedWeather) applyWeather(world.weather);

      const me = world.players.find((p) => p.id === localPlayerId) || world.players[0];
      const refZ = me ? me.z : 0;

      // 1. Scrolling road dashes, divider, metro pillars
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

      const metroDz = wrappedDeltaZ(world.metroTrainZ, refZ);
      metroTrain.group.visible = Math.abs(metroDz) < 235;
      metroTrain.group.position.set(0, 9.65, metroDz);

      // Players (never show own name tag; apply custom Garage loadout for local player!)
      const activeIds = new Set<string>();
      const localLoadout = garageProfileRef.current.loadout;
      const localLoadoutKey = JSON.stringify(localLoadout);

      for (const p of world.players) {
        activeIds.add(p.id);
        let handle = playerHandles.get(p.id);
        const wantLoadoutKey = p.id === localPlayerId ? localLoadoutKey : 'default';
        if (
          !handle ||
          handle.vehicleType !== p.vehicleType ||
          (p.id === localPlayerId && handle.loadoutKey !== wantLoadoutKey)
        ) {
          if (handle) {
            scene.remove(handle.group);
            handle.dispose();
          }
          handle = createPlayerAutoMesh(
            pool,
            p.vehicleType,
            p.color,
            p.id === localPlayerId ? localLoadout : undefined,
            p.id === localPlayerId ? undefined : p.name
          );
          scene.add(handle.group);
          playerHandles.set(p.id, handle);
        }

        if (handle.labelSprite) {
          handle.labelSprite.visible = p.id !== localPlayerId && showNamesRef.current;
        }

        const relZ = wrappedDeltaZ(p.z, refZ);
        handle.group.visible = Math.abs(relZ) < 220;
        if (handle.group.visible) {
          const wobble = p.wrecked ? 0.55 : p.stunTimer > 0 ? Math.sin(now * 0.04) * 0.22 : 0;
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

      // Dedicated Charging Point Cable Arc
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

      // Chasing Pedestrians (পাবলিক — visible while publicChaseMeters > 0, stops after 100m!)
      if (me && me.publicChaseMeters > 0) {
        angryMob.group.visible = true;
        angryMob.group.position.set(me.x, 0, me.mobDistance + 1.4);
        angryMob.runners.forEach((r, idx) => {
          r.position.y = Math.abs(Math.sin(now * 0.018 + idx * 1.3)) * 0.34;
        });
      } else {
        angryMob.group.visible = false;
      }

      // Traffic Vehicles (hide briefly if smashed car/bike)
      for (const tv of world.traffic) {
        const h = trafficHandles.get(tv.id);
        if (!h) continue;
        const relZ = wrappedDeltaZ(tv.z, refZ);
        h.group.visible = tv.smashedTimer <= 0 && relZ > -210 && relZ < 45;
        if (h.group.visible) {
          h.group.position.set(tv.x, 0, relZ);
          h.group.rotation.y = tv.dir === 1 ? Math.PI : 0;
        }
      }

      // Roadside Props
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

      // Chase camera
      if (me) {
        const targetCamX = me.x * 0.92;
        const shake = me.wrecked ? Math.sin(now * 0.09) * 0.4 : me.stunTimer > 0 ? Math.sin(now * 0.06) * 0.3 : 0;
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
  }, [buildLocalInput, controller, isHost, localPlayerId, room.players]);

  const me = localPlayer;
  const zone = me
    ? getDhakaZoneForZ(me.z)
    : { name: 'Shahbagh', bn: 'শাহবাগ', landmark: 'Shaheed Minar' };
  const sortedLeaderboard = [...snapshot.players].sort((a, b) => b.nationalLoss - a.nationalLoss);
  const activeBubbles = snapshot.players.filter((p) => p.speechTimer > 0 && p.speechText);
  const mins = Math.floor(snapshot.timeLeft / 60);
  const secs = Math.floor(snapshot.timeLeft % 60);
  const timeStr = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

  const holdKey = (key: 'up' | 'down' | 'left' | 'right') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      if (key === 'up' && localInputRef.current.hookCharge) {
        localInputRef.current.hookCharge = false;
        setChargingLockUi(false);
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

  return (
    <LandscapeGameShell gameTitle="বাপের রাস্তা 3D">
      <div className="relative h-full w-full overflow-hidden bg-[#0B1120]">
        <div ref={mountRef} className="h-full w-full touch-none select-none" />

        {/* === START SCREEN (খেলার নিয়মাবলি + খেলা শুরু + গ্যারেজ) === */}
        {screenMode === 'START' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-3 sm:p-5">
            <div className="w-full max-w-2xl rounded-2xl border-2 border-amber-400/60 bg-[#0B1222]/96 p-4 sm:p-5 text-white shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExit}
                    aria-label="Back"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white hover:border-amber-400"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <div>
                    <h1 className="font-display text-xl sm:text-2xl font-black text-amber-400">
                      বাপের রাস্তা 3D
                    </h1>
                    <p className="text-[11px] text-slate-300">
                      ঢাকার রাস্তায় দেশি অটো/রিকশা বিশৃঙ্খলা
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-black text-amber-300">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <span className="font-mono tabular-nums">{garageProfile.coins}</span>
                  <span>কয়েন</span>
                </div>
              </div>

              {/* খেলার নিয়মাবলি */}
              <div className="mt-3 rounded-xl border border-white/10 bg-[#070D19] p-3">
                <h2 className="text-xs font-black text-amber-300 mb-2">খেলার নিয়মাবলি</h2>
                <ul className="space-y-1.5 text-[11px] sm:text-xs text-slate-200 leading-relaxed">
                  <li>
                    • <strong className="text-amber-300">জাতীয় ক্ষতি:</strong> গাড়ি, বাইক ও টং দোকান ভেঙে জাতীয় ক্ষতি বাড়ান — প্রতি <strong>৳১,০০,০০০</strong> ক্ষতিতে পাবেন <strong>৫০ কয়েন</strong>।
                  </li>
                  <li>
                    • <strong className="text-rose-400">বাস ও ট্রাক সাবধান:</strong> বাস বা ট্রাকের সাথে ধাক্কা লাগলেই <strong>লাল বাতি সংকেত</strong> সহ ইনস্ট্যান্ট গেম ওভার!
                  </li>
                  <li>
                    • <strong className="text-orange-300">পাবলিক ধাওয়া:</strong> পথচারীকে ধাক্কা দিলে তারা প্রায় <strong>১০০ মিটার</strong> পেছনে ধাওয়া করে থেমে যাবে।
                  </li>
                  <li>
                    • <strong className="text-cyan-300">চার্জিং পয়েন্ট:</strong> হলুদ চার্জিং পয়েন্টে রিকশা <strong>থামিয়ে</strong> ব্যাটারি চার্জ দিন।
                  </li>
                  <li>
                    • <strong className="text-pink-300">সান্ডে মানডে ক্লোজ:</strong> গোলাপি স্ট্রিপে পুলিশকে <strong>চা-পানি</strong> দিয়ে উপরের <strong>প্রশাসনের ক্ষিপ্ততা</strong> কমান।
                  </li>
                </ul>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setScreenMode('GARAGE')}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-amber-400/70 bg-amber-500/15 px-4 py-2.5 text-xs sm:text-sm font-black text-amber-300 hover:bg-amber-500/25 active:scale-95"
                >
                  <Wrench className="h-4 w-4" />
                  গ্যারেজ (৫ ক্যাটাগরি)
                </button>
                <button
                  type="button"
                  onClick={() => setScreenMode('PLAYING')}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-2.5 text-xs sm:text-sm font-black text-slate-950 shadow-lg hover:bg-emerald-400 active:scale-95"
                >
                  <Play className="h-4 w-4 fill-current" />
                  খেলা শুরু করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {/* === LIVE 3D 5-CATEGORY GARAGE === */}
        {screenMode === 'GARAGE' && (
          <BaperGarageModal
            profile={garageProfile}
            accentColor={me?.color || '#38bdf8'}
            onUpdateProfile={handleUpdateGarage}
            onBack={() => setScreenMode('START')}
            onStartGame={() => setScreenMode('PLAYING')}
          />
        )}

        {/* === EXACT IN-GAME HUD === */}
        {screenMode === 'PLAYING' && (
          <>
            {/* TOP HUD: Top-Left (Icon-Only Back + Battery Charge) | Top-Center (জাতীয় ক্ষতি + প্রশাসনের ক্ষিপ্ততা) */}
            <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 z-10 flex items-start justify-between gap-2">
              {/* Top-Left: Icon-only Back button + Battery Charge */}
              <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/15 bg-[#070D19]/90 px-2.5 py-1.5 shadow-lg">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Back"
                  onClick={handleExit}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white hover:border-amber-400"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <div className="w-24 sm:w-28">
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className="inline-flex items-center gap-0.5 text-cyan-300">
                      <BatteryCharging className="h-3 w-3" />
                      ব্যাটারি
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        (me?.battery ?? 100) < 22 ? 'text-rose-400 animate-pulse' : 'text-white'
                      }`}
                    >
                      {Math.round(me?.battery ?? 100)}%
                    </span>
                  </div>
                  <div className="mt-0.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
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
              </div>

              {/* Top-Center: জাতীয় ক্ষতি + প্রশাসনের ক্ষিপ্ততা */}
              <div className="pointer-events-auto flex flex-col items-center gap-1 rounded-xl border border-white/15 bg-[#070D19]/92 px-3.5 py-1.5 shadow-xl">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-1 text-xs sm:text-sm">
                    <span className="font-bold text-rose-300">জাতীয় ক্ষতি:</span>
                    <span className="font-mono font-black text-amber-300 tabular-nums">
                      ৳{(me?.nationalLoss ?? 0).toLocaleString()}
                    </span>
                  </div>
                  {me && me.comboMult > 1 && (
                    <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                      {me.comboMult}×
                    </span>
                  )}
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200 tabular-nums">
                    {timeStr} · {zone.bn}
                  </span>
                </div>

                {/* প্রশাসনের ক্ষিপ্ততা (Admin Anger Meter) */}
                <div className="flex w-52 sm:w-64 items-center gap-2">
                  <span className="shrink-0 text-[10px] font-bold text-orange-300">
                    প্রশাসনের ক্ষিপ্ততা
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full transition-all ${
                        (me?.mobAnger ?? 0) >= 75
                          ? 'bg-rose-500 animate-pulse'
                          : (me?.mobAnger ?? 0) >= 40
                            ? 'bg-orange-500'
                            : 'bg-amber-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, me?.mobAnger ?? 0))}%` }}
                    />
                  </div>
                  <span className="w-7 text-right font-mono text-[10px] font-bold text-white tabular-nums">
                    {Math.round(me?.mobAnger ?? 0)}%
                  </span>
                </div>
              </div>

              {/* Right spacer so universal top Chat/3-dot never overlaps */}
              <div className="w-20 sm:w-28 shrink-0" />
            </div>

            {/* Contextual Status Strips (100m Pedestrian Chase / Charging Stopped / Pink Sunday Monday Close Strip) */}
            <div className="pointer-events-none absolute top-16 left-1/2 z-10 -translate-x-1/2 flex flex-col items-center gap-1">
              {me && me.publicChaseMeters > 0 && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-orange-400 bg-orange-600/95 px-3 py-1 text-xs font-black text-white shadow-lg animate-pulse">
                  <Flame className="h-3.5 w-3.5" />
                  পাবলিক ধাওয়া করছে! আরও {Math.ceil(me.publicChaseMeters)} মিটার পালাও!
                </div>
              )}
              {me?.isCharging && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-500/95 px-3 py-1 text-xs font-black text-slate-950 shadow-lg">
                  <Zap className="h-3.5 w-3.5" />
                  চার্জিং পয়েন্টে থামানো আছে — চার্জ হচ্ছে ({Math.round(me.battery)}%)
                </div>
              )}
              {me?.nearBribeBayId && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-pink-300 bg-pink-600/95 px-3 py-1 text-xs font-black text-white shadow-lg animate-pulse">
                  <Coffee className="h-3.5 w-3.5" />
                  সান্ডে মানডে ক্লোজ! পুলিশকে চা-পানি দিয়ে ক্ষিপ্ততা কমান
                </div>
              )}
              {activeBubbles.slice(0, 1).map((bp) => (
                <div
                  key={bp.id}
                  className="flex items-center gap-2 rounded-xl border border-amber-400 bg-[#070D19]/92 px-3.5 py-1 shadow-xl"
                >
                  <span className="text-xs font-black text-amber-300">{bp.speechText}</span>
                </div>
              ))}
            </div>

            {/* Live Feed Strip */}
            {snapshot.feed[0] && (
              <div className="pointer-events-none hidden md:flex absolute bottom-2.5 left-1/2 z-10 -translate-x-1/2 items-center gap-2 rounded-lg border border-white/10 bg-[#070D19]/85 px-3 py-1 text-[11px] text-slate-200">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span className="truncate max-w-md">{snapshot.feed[0].text}</span>
              </div>
            )}

            {/* TRAFFIC SERGEANT BRIBE MODAL */}
            {me?.sergeantStop && !isLocalGameOver && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-4">
                <div className="w-full max-w-md rounded-2xl border-2 border-amber-400 bg-[#0F172A] p-5 shadow-2xl">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 shrink-0">
                      <ShieldAlert className="h-7 w-7" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-black text-white">
                        ট্রাফিক সার্জেন্ট আটকেছে!
                      </h2>
                      <p className="text-xs text-amber-300">
                        চা-পানি দিয়ে প্রশাসনের ক্ষিপ্ততা কমান অথবা পালিয়ে যান
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => triggerBribeChoice('pay')}
                      className="rounded-xl bg-emerald-500 px-4 py-3 text-sm font-black text-slate-950 hover:bg-emerald-400"
                    >
                      চা-পানি দিন
                      <span className="block text-[10px] font-semibold opacity-80">
                        প্রশাসনের ক্ষিপ্ততা কমবে
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerBribeChoice('flee')}
                      className="rounded-xl bg-rose-600 px-4 py-3 text-sm font-black text-white hover:bg-rose-500"
                    >
                      পালাও!
                      <span className="block text-[10px] font-semibold opacity-90">
                        +৳১২,০০০ জাতীয় ক্ষতি
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* EXACT BOTTOM CONTROLS: Bottom-Left (Left / Right) | Bottom-Right (হর্ন, শব্দবোমা, চালান, ব্রেক + Contextual চার্জ/চা-পানি) */}
            {!isLocalGameOver && !me?.sergeantStop && (
              <>
                {/* Bottom-Left: Left / Right */}
                <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="বাম"
                    {...holdKey('left')}
                    className="flex h-15 w-15 sm:h-16 sm:w-16 items-center justify-center rounded-2xl border-2 border-white/25 bg-[#070D19]/85 text-white shadow-lg active:scale-95 active:border-amber-400 active:bg-amber-500/30 select-none touch-none"
                  >
                    <ArrowLeft className="h-7 w-7" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="ডান"
                    {...holdKey('right')}
                    className="flex h-15 w-15 sm:h-16 sm:w-16 items-center justify-center rounded-2xl border-2 border-white/25 bg-[#070D19]/85 text-white shadow-lg active:scale-95 active:border-amber-400 active:bg-amber-500/30 select-none touch-none"
                  >
                    <ArrowRight className="h-7 w-7" />
                  </button>
                </div>

                {/* Bottom-Right: হর্ন, শব্দবোমা, চালান, ব্রেক (+ Contextual চার্জ দিন / চা-পানি) */}
                <div className="absolute bottom-3 right-3 z-10 flex items-end gap-2">
                  <div className="flex flex-col items-end gap-1.5">
                    {/* Contextual Charging Point / Pink Strip Buttons */}
                    <div className="flex items-center gap-1.5">
                      {me?.nearPoleId && (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={toggleChargingLock}
                          className={`inline-flex items-center gap-1 rounded-xl border-2 px-3 py-2 text-xs font-black shadow-lg active:scale-95 ${
                            chargingLockUi || me.isCharging
                              ? 'border-cyan-200 bg-cyan-400 text-slate-950'
                              : 'border-amber-300 bg-amber-400 text-slate-950 animate-pulse'
                          }`}
                        >
                          <Zap className="h-4 w-4" />
                          {chargingLockUi || me.isCharging ? 'চার্জ বন্ধ' : 'থামিয়ে চার্জ'}
                        </button>
                      )}
                      {me?.nearBribeBayId && (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={triggerPinkBribe}
                          className="inline-flex items-center gap-1 rounded-xl border-2 border-pink-200 bg-pink-500 px-3 py-2 text-xs font-black text-white shadow-lg animate-pulse active:scale-95"
                        >
                          <Coffee className="h-4 w-4" />
                          চা-পানি দিন
                        </button>
                      )}
                    </div>

                    {/* হর্ন & শব্দবোমা */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={triggerHorn}
                        className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-amber-400/70 bg-amber-500/25 px-3 text-xs font-black text-amber-200 shadow-lg active:scale-95"
                      >
                        <Volume2 className="h-4 w-4" />
                        হর্ন
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={triggerSoundBomb}
                        className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-rose-400/70 bg-rose-500/25 px-3 text-xs font-black text-rose-200 shadow-lg active:scale-95"
                      >
                        <Megaphone className="h-4 w-4" />
                        শব্দবোমা
                      </button>
                    </div>

                    {/* ব্রেক */}
                    <button
                      type="button"
                      tabIndex={-1}
                      {...holdKey('down')}
                      className="inline-flex h-13 w-28 items-center justify-center gap-1.5 rounded-2xl border-2 border-rose-400/80 bg-rose-600/45 text-xs font-black text-rose-50 shadow-lg active:scale-95 active:bg-rose-500 select-none touch-none"
                    >
                      <ArrowDown className="h-5 w-5" />
                      ব্রেক
                    </button>
                  </div>

                  {/* চালান (Accelerate) */}
                  <button
                    type="button"
                    tabIndex={-1}
                    {...holdKey('up')}
                    className="flex h-26 w-18 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-emerald-400/85 bg-emerald-500/45 text-emerald-50 shadow-xl active:scale-95 active:bg-emerald-500 active:text-slate-950 select-none touch-none"
                  >
                    <ChevronsUp className="h-7 w-7" />
                    <span className="text-xs font-black">চালান</span>
                  </button>
                </div>
              </>
            )}

            {/* === RED WARNING LIGHT SIGNAL INSTANT GAME OVER / END SUMMARY === */}
            {isLocalGameOver && me && (
              <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/82">
                {/* Flashing Red Warning Light Border & Beacon when Bus/Truck Hit! */}
                {me.wreckReason === 'bus_truck' && (
                  <div className="pointer-events-none absolute inset-0 border-[10px] border-rose-600/90 animate-pulse shadow-[inset_0_0_95px_rgba(220,38,38,0.85)]" />
                )}

                <div className="relative w-full max-w-lg rounded-2xl border-2 border-rose-500 bg-[#0B1222]/96 p-5 text-white shadow-2xl">
                  <div className="flex items-center justify-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-600/60 animate-ping">
                      <Siren className="h-6 w-6" />
                    </div>
                    <div className="text-center">
                      <span className="inline-block rounded bg-rose-600 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                        {me.wreckReason === 'bus_truck'
                          ? '🚨 লাল বাতি সংকেত — গেম ওভার!'
                          : 'রাউন্ড সম্পন্ন'}
                      </span>
                      <h2 className="mt-1 font-display text-2xl font-black text-white">
                        {me.wreckReason === 'bus_truck'
                          ? 'বাস/ট্রাকের সাথে ভয়াবহ ধাক্কা!'
                          : 'দৈনিক যানজট রিপোর্ট'}
                      </h2>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-center">
                      <p className="text-[11px] font-bold text-amber-200">মোট জাতীয় ক্ষতি</p>
                      <p className="mt-0.5 font-mono text-xl font-black text-amber-300 tabular-nums">
                        ৳{me.nationalLoss.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-center">
                      <p className="text-[11px] font-bold text-emerald-200">অর্জিত কয়েন</p>
                      <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-xl font-black text-emerald-300 tabular-nums">
                        <Coins className="h-5 w-5 text-amber-400" />+{lastEarnedCoins}
                      </p>
                      <p className="text-[9px] text-slate-400">প্রতি ৳১,০০,০০০ = ৫০ কয়েন</p>
                    </div>
                  </div>

                  {sortedLeaderboard.length > 1 && (
                    <div className="mt-3 max-h-28 overflow-y-auto rounded-xl border border-white/10 bg-[#070D19] p-2.5 space-y-1">
                      {sortedLeaderboard.map((p, idx) => (
                        <div key={p.id} className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-200">
                            #{idx + 1} {p.name}
                          </span>
                          <span className="font-mono font-black text-amber-300">
                            ৳{p.nationalLoss.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleExit}
                      aria-label="Back"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/5 text-white hover:border-amber-400"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreenMode('GARAGE')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/15 px-3.5 py-2 text-xs font-black text-amber-300 hover:bg-amber-500/25"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      গ্যারেজ ({garageProfile.coins})
                    </button>
                    {(isHost || room.roomMode === 'democratic') && (
                      <button
                        type="button"
                        onClick={handleRestartRound}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        আবার খেলুন
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </LandscapeGameShell>
  );
}
