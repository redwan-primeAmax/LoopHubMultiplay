'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bike,
  Camera,
  Car,
  Crosshair,
  Flame,
  Heart,
  Megaphone,
  Phone,
  Plane,
  ShieldAlert,
  Star,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { soundFx } from '@/lib/audio/soundFx';
import { GameActionButton, JoystickVector, VirtualJoystick } from '@/components/VirtualGamepad';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import {
  createContactShadow,
  createLabelSprite,
  createStudioRenderer,
} from '@/lib/three/sceneKit';
import {
  AnimatedGlbHandle,
  instantiateAnimatedGlb,
  instantiateStaticGlb,
  loadGlbTemplate,
} from '@/lib/three/glbLibrary';
import {
  createInitialOpenWorld,
  DINO_PARK_CENTER,
  generateCityLayout,
  RAIL_TRACK_HALF,
  stepOpenWorld,
} from './engine';
import { OUTFIT_CATALOG, WEAPON_CATALOG } from './cheats';
import {
  OpenWorldCommand,
  OpenWorldInput,
  OpenWorldPlayer,
  OpenWorldSnapshot,
  OpenWorldVehicle,
  OutfitId,
  RgsPropKind,
  WeaponId,
  WORLD_HALF_SIZE,
} from './types';
import {
  createAirportJetliner,
  createCityHospital,
  createConstructionCrane,
  createIndianExpressTrain,
  createIndianSafehouse,
  createJetpackAttachment,
  createJurassicDinoParkGate,
  createPoliceStation,
  createVehicleShowroom,
  VehicleAssetPool,
  VehicleMeshHandle,
} from './vehicleModels';
import PhoneCheatModal from './PhoneCheatModal';

interface OpenWorld3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  seed: number;
  onExitToLobby: () => void;
}

const CITY_BLDG_GLBS = [
  '/models/bldg-large-1.glb',
  '/models/bldg-large-2.glb',
  '/models/bldg-big-3.glb',
  '/models/bldg-4.glb',
  '/models/bldg-balcony.glb',
  '/models/bldg-wide.glb',
  '/models/bldg-sign.glb',
  '/models/house-1.glb',
  '/models/house-2.glb',
];

const NPC_GLBS = [
  '/models/hero-worker.glb',
  '/models/hero-casual.glb',
  '/models/hero-suit.glb',
  '/models/hero-punk.glb',
];

// Pre-allocated math helpers outside render loop
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _daySky = new THREE.Color(0x93c5fd);
const _nightSky = new THREE.Color(0x090f1f);
const _currentSky = new THREE.Color(0x93c5fd);
const _dayHemiSky = new THREE.Color(0xe0f2fe);
const _nightHemiSky = new THREE.Color(0x1e293b);
const _daySunColor = new THREE.Color(0xfffbeb);
const _nightSunColor = new THREE.Color(0x60a5fa);

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export default function OpenWorld3D({
  controller,
  room,
  localPlayerId,
  isHost,
  seed,
  onExitToLobby,
}: OpenWorld3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<0 | 1 | 2>(0); // 0 Chase, 1 Close, 2 Wide
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const cameraModeRef = useRef<0 | 1 | 2>(0);
  const phoneOpenRef = useRef(false);
  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);
  useEffect(() => {
    phoneOpenRef.current = phoneOpen;
  }, [phoneOpen]);

  const layout = useMemo(() => generateCityLayout(seed), [seed]);
  const [snapshot, setSnapshot] = useState<OpenWorldSnapshot>(() =>
    createInitialOpenWorld(room.players, seed)
  );

  const worldRef = useRef<OpenWorldSnapshot>(createInitialOpenWorld(room.players, seed));
  const remoteTargetRef = useRef<OpenWorldSnapshot>(createInitialOpenWorld(room.players, seed));
  const inputsMapRef = useRef<Map<string, OpenWorldInput>>(new Map());
  const lastCmdSeqRef = useRef<Map<string, number>>(new Map());
  const localCmdSeqRef = useRef(0);
  const pendingCommandRef = useRef<OpenWorldCommand | null>(null);
  const lastSeenToastIdRef = useRef(0);

  // Unity/Unreal Spring-Arm Orbit Camera state (right-half touch drag or mouse drag!)
  const camYawRef = useRef<number>(Math.PI);
  const camPitchRef = useRef<number>(0.24);
  const camDraggingRef = useRef<{ active: boolean; pointerId: number | null; lastX: number; lastY: number; lastDragTime: number }>({
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    lastDragTime: 0,
  });

  // Track driving state in a ref so buildLocalInputPayload NEVER reads stale joystick values while driving!
  const inVehicleRef = useRef(false);
  const joystickRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const localInputRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
    descend: false,
    wheelie: false,
    fire: false,
    jumpQueued: false,
    toggleVehicleQueued: false,
  });

  const me = snapshot.players.find((p) => p.id === localPlayerId) || snapshot.players[0];
  const currentVehicle = me?.vehicleId
    ? snapshot.vehicles.find((v) => v.id === me.vehicleId) || null
    : null;
  const inVehicle = Boolean(currentVehicle);
  const isRidingBike = Boolean(
    currentVehicle &&
      (currentVehicle.category === 'superbike' ||
        currentVehicle.category === 'cruiser' ||
        currentVehicle.category === 'scooter')
  );
  const isFlyingAir = Boolean(
    currentVehicle &&
      (currentVehicle.category === 'helicopter' || currentVehicle.category === 'plane')
  );
  const isDrivingTank = currentVehicle?.category === 'tank';
  const isJetpackMode = !inVehicle && Boolean(me?.hasJetpack);

  // CRITICAL BUG FIX: Zero-out joystick & directional keys on EVERY vehicle mount/dismount transition!
  useEffect(() => {
    inVehicleRef.current = inVehicle;
    joystickRef.current = { x: 0, y: 0 };
    localInputRef.current.up = false;
    localInputRef.current.down = false;
    localInputRef.current.left = false;
    localInputRef.current.right = false;
    localInputRef.current.boost = false;
    localInputRef.current.descend = false;
    localInputRef.current.wheelie = false;
    localInputRef.current.fire = false;
    // Align camera smoothly behind vehicle upon mounting
    const p = worldRef.current.players.find((pl) => pl.id === localPlayerId);
    if (p) camYawRef.current = p.rotY;
  }, [inVehicle, isFlyingAir, isJetpackMode, localPlayerId]);

  const toggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  const triggerToggleVehicle = useCallback(() => {
    // Also immediately clear joystick before vehicle mount happens on the next physics frame!
    joystickRef.current = { x: 0, y: 0 };
    localInputRef.current.down = false;
    localInputRef.current.left = false;
    localInputRef.current.right = false;
    localInputRef.current.toggleVehicleQueued = true;
    soundFx.playDash();
  }, []);

  const triggerJump = useCallback(() => {
    localInputRef.current.jumpQueued = true;
    soundFx.playJump();
  }, []);

  const triggerHorn = useCallback(() => {
    soundFx.playHorn();
  }, []);

  const queueCommand = useCallback((kind: OpenWorldCommand['kind'], value: string) => {
    localCmdSeqRef.current += 1;
    pendingCommandRef.current = {
      kind,
      value,
      seq: localCmdSeqRef.current,
    };
    if (kind !== 'weapon') soundFx.playCheatSuccess();
  }, []);

  // Show temporary cheat/action toast
  useEffect(() => {
    const t = snapshot.lastToast;
    if (t && t.id !== lastSeenToastIdRef.current) {
      lastSeenToastIdRef.current = t.id;
      setToastMsg(t.text);
      const timer = window.setTimeout(() => setToastMsg(null), 3000);
      return () => window.clearTimeout(timer);
    }
  }, [snapshot.lastToast]);

  // Release button focus on mount so Space/Arrows always control the game
  useEffect(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  // Capture-phase keyboard listeners + blur safety reset
  useEffect(() => {
    const clearKeys = () => {
      joystickRef.current = { x: 0, y: 0 };
      localInputRef.current.up = false;
      localInputRef.current.down = false;
      localInputRef.current.left = false;
      localInputRef.current.right = false;
      localInputRef.current.boost = false;
      localInputRef.current.descend = false;
      localInputRef.current.wheelie = false;
      localInputRef.current.fire = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const key = e.key.toLowerCase();

      if (e.code === 'KeyP' || key === 'p') {
        e.preventDefault();
        if (!e.repeat) setPhoneOpen((v) => !v);
        return;
      }

      if (phoneOpenRef.current && e.key >= '0' && e.key <= '9') return;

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
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || key === 'shift') {
        localInputRef.current.boost = true;
      } else if (e.code === 'Space' || key === ' ') {
        e.preventDefault();
        if (!e.repeat) localInputRef.current.jumpQueued = true;
        localInputRef.current.boost = true;
      } else if (e.code === 'KeyQ' || key === 'q') {
        e.preventDefault();
        localInputRef.current.wheelie = true;
        localInputRef.current.descend = true;
      } else if (e.code === 'KeyG' || key === 'g') {
        e.preventDefault();
        localInputRef.current.fire = true;
      } else if (e.code === 'KeyE' || e.code === 'KeyF' || key === 'e' || key === 'f') {
        e.preventDefault();
        if (!e.repeat) triggerToggleVehicle();
      } else if (e.code === 'KeyH' || key === 'h') {
        e.preventDefault();
        if (!e.repeat) triggerHorn();
      } else if (e.code === 'KeyC' || key === 'c') {
        e.preventDefault();
        if (!e.repeat) setCameraMode((m) => ((m + 1) % 3) as 0 | 1 | 2);
      } else if (e.key === '1') {
        queueCommand('weapon', 'fists');
      } else if (e.key === '2') {
        queueCommand('weapon', 'pistol');
      } else if (e.key === '3') {
        queueCommand('weapon', 'ak47');
      } else if (e.key === '4') {
        queueCommand('weapon', 'rpg');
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
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || key === 'shift') {
        localInputRef.current.boost = false;
      }
      if (e.code === 'Space' || key === ' ') {
        localInputRef.current.boost = false;
      }
      if (e.code === 'KeyQ' || key === 'q') {
        localInputRef.current.wheelie = false;
        localInputRef.current.descend = false;
      }
      if (e.code === 'KeyG' || key === 'g') {
        localInputRef.current.fire = false;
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
  }, [queueCommand, triggerHorn, triggerToggleVehicle]);

  // Network callbacks
  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameInput: (playerId, payload) => {
        if (!isHost) return;
        const inc = payload as OpenWorldInput;
        const prev = inputsMapRef.current.get(playerId);
        inputsMapRef.current.set(playerId, {
          forward: inc.forward,
          turn: inc.turn,
          cameraYaw: inc.cameraYaw,
          boost: inc.boost,
          descend: inc.descend,
          wheelie: inc.wheelie,
          fire: inc.fire,
          jump: Boolean(prev?.jump || inc.jump),
          toggleVehicle: Boolean(prev?.toggleVehicle || inc.toggleVehicle),
          command: inc.command ?? prev?.command,
        });
      },
      onGameState: (_tick, payload) => {
        if (isHost) return;
        const remote = payload as OpenWorldSnapshot;
        if (remote && Array.isArray(remote.players)) {
          remoteTargetRef.current = remote;
        }
      },
    });
  }, [controller, isHost]);

  // Build local input payload — STRICTLY ignores joystickRef when inside any vehicle!
  const buildLocalInputPayload = useCallback((): OpenWorldInput => {
    const li = localInputRef.current;
    const driving = inVehicleRef.current;
    const joy = driving ? { x: 0, y: 0 } : joystickRef.current;
    const keyForward = (li.up ? 1 : 0) - (li.down ? 1 : 0);
    const keyTurn = (li.right ? 1 : 0) - (li.left ? 1 : 0);
    const forward = Math.max(-1, Math.min(1, keyForward + joy.y));
    const turn = Math.max(-1, Math.min(1, keyTurn + joy.x));

    const payload: OpenWorldInput = {
      forward,
      turn,
      cameraYaw: camYawRef.current,
      boost: li.boost,
      descend: li.descend,
      wheelie: li.wheelie,
      fire: li.fire,
      jump: li.jumpQueued,
      toggleVehicle: li.toggleVehicleQueued,
      command: pendingCommandRef.current ?? undefined,
    };
    li.jumpQueued = false;
    li.toggleVehicleQueued = false;
    pendingCommandRef.current = null;
    return payload;
  }, []);

  // Guests transmit local input at 25Hz
  useEffect(() => {
    if (isHost) return;
    const timer = window.setInterval(() => {
      controller.sendGameInput(buildLocalInputPayload());
    }, 40);
    return () => window.clearInterval(timer);
  }, [buildLocalInputPayload, controller, isHost]);

  // Three.js Scene with REAL downloaded CC0 .glb buildings, trees, animated heroes, T-Rex, Raptors, Horse, Dog, Tank & Truck!
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    const scene = new THREE.Scene();
    scene.background = _daySky.clone();
    const fog = new THREE.Fog(0x93c5fd, 105, 310);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.3,
      380
    );

    const studio = createStudioRenderer(container, scene);
    const isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    if (!studio.isSoftwareGl) {
      studio.renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.5 : 2)
      );
    }

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x3f6212, 1.1);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.55);
    sun.position.set(55, 85, 45);
    if (!studio.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -65;
      sun.shadow.camera.right = 65;
      sun.shadow.camera.top = 65;
      sun.shadow.camera.bottom = -65;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 220;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.025;
    }
    scene.add(sun);
    scene.add(sun.target);

    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];
    const ownedTex: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      ownedGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      ownedMats.push(m);
      return m;
    };

    // 1. Textured Grassland Terrain
    const grassCanvas = document.createElement('canvas');
    grassCanvas.width = 128;
    grassCanvas.height = 128;
    const gctx = grassCanvas.getContext('2d');
    if (gctx) {
      gctx.fillStyle = '#4a7c4c';
      gctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 240; i++) {
        gctx.fillStyle = i % 2 === 0 ? '#558b57' : '#3e6b41';
        gctx.fillRect((i * 37) % 128, (i * 53) % 128, 6, 6);
      }
    }
    const grassTex = new THREE.CanvasTexture(grassCanvas);
    grassTex.colorSpace = THREE.SRGBColorSpace;
    grassTex.wrapS = THREE.RepeatWrapping;
    grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(44, 44);
    ownedTex.push(grassTex);

    const grass = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(780, 780)),
      trackMat(new THREE.MeshLambertMaterial({ map: grassTex }))
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    scene.add(grass);

    // 2. Textured Asphalt Road Network + Airport Runway + Stunt Pad
    const asphaltCanvas = document.createElement('canvas');
    asphaltCanvas.width = 128;
    asphaltCanvas.height = 128;
    const actx = asphaltCanvas.getContext('2d');
    if (actx) {
      actx.fillStyle = '#252e3d';
      actx.fillRect(0, 0, 128, 128);
      actx.fillStyle = '#e2e8f0';
      actx.fillRect(4, 0, 4, 128);
      actx.fillRect(120, 0, 4, 128);
      for (let i = 0; i < 160; i++) {
        actx.fillStyle = i % 2 === 0 ? '#2e384a' : '#1e2633';
        actx.fillRect(10 + ((i * 29) % 108), (i * 47) % 128, 3, 4);
      }
    }
    const asphaltTex = new THREE.CanvasTexture(asphaltCanvas);
    asphaltTex.colorSpace = THREE.SRGBColorSpace;
    asphaltTex.wrapS = THREE.RepeatWrapping;
    asphaltTex.wrapT = THREE.RepeatWrapping;
    asphaltTex.repeat.set(1, 24);
    ownedTex.push(asphaltTex);

    const roadMat = trackMat(new THREE.MeshLambertMaterial({ map: asphaltTex }));
    const tarmacMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    const stuntPadMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x334155 }));

    const avenueX = [-63, -21, 0, 21, 63];
    const avenueZ = [-105, -63, -21, 21, 63, 105];
    for (const rx of avenueX) {
      const road = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.5, 0.06, 310)), roadMat);
      road.position.set(rx, 0.03, 0);
      road.receiveShadow = true;
      scene.add(road);
    }
    for (const rz of avenueZ) {
      const road = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(280, 0.06, 12.5)), roadMat);
      road.position.set(0, 0.035, rz);
      road.receiveShadow = true;
      scene.add(road);
    }

    const runway = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(34, 0.08, 225)), tarmacMat);
    runway.position.set(140, 0.04, -10);
    runway.receiveShadow = true;
    scene.add(runway);

    const helipad = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(7.2, 7.5, 0.12, 20)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 }))
    );
    helipad.position.set(142, 0.06, 32);
    helipad.receiveShadow = true;
    scene.add(helipad);

    const stuntPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(72, 0.07, 130)), stuntPadMat);
    stuntPad.position.set(-130, 0.035, 10);
    stuntPad.receiveShadow = true;
    scene.add(stuntPad);

    // Instanced Road Center Dashes
    const dashMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xfef08a }));
    const dashGeo = trackGeo(new THREE.BoxGeometry(0.35, 0.03, 3.2));
    const totalDashes = avenueX.length * 30 + avenueZ.length * 28 + 26;
    const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, totalDashes);
    const dummy = new THREE.Object3D();
    let dIdx = 0;
    for (const rx of avenueX) {
      for (let z = -140; z <= 140; z += 10) {
        dummy.position.set(rx, 0.072, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashInst.setMatrixAt(dIdx++, dummy.matrix);
      }
    }
    for (const rz of avenueZ) {
      for (let x = -130; x <= 130; x += 10) {
        dummy.position.set(x, 0.076, rz);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashInst.setMatrixAt(dIdx++, dummy.matrix);
      }
    }
    for (let z = -115; z <= 95; z += 8.5) {
      dummy.position.set(140, 0.095, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(2.4, 1, 1.4);
      dummy.updateMatrix();
      dashInst.setMatrixAt(dIdx++, dummy.matrix);
    }
    dashInst.count = dIdx;
    dashInst.instanceMatrix.needsUpdate = true;
    scene.add(dashInst);

    // 3. Outer Railway Loop + Express Train
    const railMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x57534e }));
    const tieMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x451a03 }));
    const H = RAIL_TRACK_HALF;
    const railBeds: Array<[number, number, number, number]> = [
      [0, -H, H * 2 + 6, 4.6],
      [0, H, H * 2 + 6, 4.6],
      [-H, 0, 4.6, H * 2 + 6],
      [H, 0, 4.6, H * 2 + 6],
    ];
    for (const [bx, bz, bw, bd] of railBeds) {
      const bed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, 0.14, bd)), railMat);
      bed.position.set(bx, 0.07, bz);
      bed.receiveShadow = true;
      scene.add(bed);
    }
    const tieGeo = trackGeo(new THREE.BoxGeometry(3.8, 0.08, 0.42));
    const tieInst = new THREE.InstancedMesh(tieGeo, tieMat, 320);
    let tIdx = 0;
    for (let p = -H; p <= H; p += 5) {
      if (tIdx + 4 > 320) break;
      dummy.scale.set(1, 1, 1);
      dummy.position.set(p, 0.16, -H);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.updateMatrix();
      tieInst.setMatrixAt(tIdx++, dummy.matrix);
      dummy.position.set(p, 0.16, H);
      dummy.updateMatrix();
      tieInst.setMatrixAt(tIdx++, dummy.matrix);
      dummy.position.set(-H, 0.16, p);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      tieInst.setMatrixAt(tIdx++, dummy.matrix);
      dummy.position.set(H, 0.16, p);
      dummy.updateMatrix();
      tieInst.setMatrixAt(tIdx++, dummy.matrix);
    }
    tieInst.count = tIdx;
    tieInst.instanceMatrix.needsUpdate = true;
    scene.add(tieInst);

    const trainGroup = createIndianExpressTrain();
    scene.add(trainGroup);

    // 4. Bespoke Iconic Landmarks (Safehouse Mansion, Airport Jet, Showroom, Hospital, Police, Crane, JURASSIC DINO PARK!)
    const safehouse = createIndianSafehouse();
    safehouse.position.set(0, 0, -2);
    scene.add(safehouse);

    const jetliner = createAirportJetliner();
    jetliner.position.set(162, 0, -82);
    jetliner.rotation.y = Math.PI * 0.22;
    scene.add(jetliner);

    const dinoParkGate = createJurassicDinoParkGate();
    dinoParkGate.position.set(DINO_PARK_CENTER.x, 0, DINO_PARK_CENTER.z);
    scene.add(dinoParkGate);

    for (const b of layout.buildings) {
      if (b.isShowroom) {
        const sr = createVehicleShowroom();
        sr.position.set(b.x, 0, b.z);
        scene.add(sr);
      } else if (b.isHospital) {
        const hosp = createCityHospital();
        hosp.position.set(b.x, 0, b.z);
        scene.add(hosp);
      } else if (b.isPoliceStation) {
        const ps = createPoliceStation();
        ps.position.set(b.x, 0, b.z);
        scene.add(ps);
      } else if (b.isConstruction) {
        const crane = createConstructionCrane();
        crane.position.set(b.x, 0, b.z);
        scene.add(crane);
      }
    }

    // Prioritize player hero .glb download BEFORE 100+ background building requests!
    void loadGlbTemplate('/models/hero-casual.glb');

    // 5. REAL OPEN-SOURCE .GLB CITY BUILDINGS, TREES & STREETLIGHTS (Loaded asynchronously & cached!)
    const glbWorldGroup = new THREE.Group();
    scene.add(glbWorldGroup);

    const cityBuildings = layout.buildings.filter(
      (b) =>
        !b.isMansion &&
        !b.isShowroom &&
        !b.isHospital &&
        !b.isPoliceStation &&
        !b.isConstruction
    );
    // Load real Quaternius .glb buildings for every city block!
    Promise.all(
      cityBuildings.map(async (b) => {
        const url = CITY_BLDG_GLBS[(b.glbVariant ?? b.id) % CITY_BLDG_GLBS.length];
        try {
          const g = await instantiateStaticGlb(url, {
            targetHeight: b.h,
            targetWidth: b.w * 0.94,
            targetDepth: b.d * 0.94,
            yawOffset: b.rotY ?? 0,
            castShadow: !studio.isSoftwareGl,
          });
          if (disposed) return;
          g.position.set(b.x, 0, b.z);
          glbWorldGroup.add(g);
        } catch {
          // Graceful fallback handled below if needed
        }
      })
    );

    // Load real Quaternius .glb Trees!
    Promise.all(
      layout.treeSpots.map(async (spot) => {
        const url = spot.variant % 2 === 0 ? '/models/tree-1.glb' : '/models/tree-2.glb';
        try {
          const g = await instantiateStaticGlb(url, {
            targetHeight: 6.5 * spot.scale,
            castShadow: false,
          });
          if (disposed) return;
          g.position.set(spot.x, 0, spot.z);
          glbWorldGroup.add(g);
        } catch {
          // Ignore individual load error
        }
      })
    );

    // Load real Quaternius .glb Double Streetlights + night glow bulbs!
    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.3, 8, 6));
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.25,
        roughness: 0.2,
      })
    );
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, layout.lampSpots.length);
    layout.lampSpots.forEach((l, i) => {
      dummy.position.set(l.x, 6.4, l.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
    });
    bulbInst.instanceMatrix.needsUpdate = true;
    scene.add(bulbInst);

    Promise.all(
      layout.lampSpots.map(async (l) => {
        try {
          const g = await instantiateStaticGlb('/models/streetlight.glb', {
            targetHeight: 6.6,
            yawOffset: l.rotY,
          });
          if (disposed) return;
          g.position.set(l.x, 0, l.z);
          glbWorldGroup.add(g);
        } catch {
          // Ignore
        }
      })
    );

    // 6. Static & Dynamic RGS Stunt Ramps + RGS Sandbox Props
    const makeRampMesh = (r: {
      x: number;
      z: number;
      w: number;
      l: number;
      h: number;
      rotY: number;
      color: number;
    }) => {
      const slopeAngle = Math.atan2(r.h, r.l);
      const slopeLen = Math.hypot(r.l, r.h);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(r.w, 0.4, slopeLen),
        new THREE.MeshLambertMaterial({ color: r.color })
      );
      mesh.position.set(r.x, r.h / 2, r.z);
      mesh.rotation.y = r.rotY;
      mesh.rotateX(slopeAngle);
      mesh.receiveShadow = true;
      return mesh;
    };
    for (const r of layout.ramps) scene.add(makeRampMesh(r));
    const dynamicRampMeshes = new Map<number, THREE.Mesh>();
    const rgsPropMeshes = new Map<number, THREE.Group>();

    // 7. Collectible Stunt Stars
    const starMeshes = new Map<number, THREE.Mesh>();
    const starGeo = trackGeo(new THREE.OctahedronGeometry(1.05, 0));
    const starMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.8,
      })
    );
    for (const s of worldRef.current.stars) {
      const m = new THREE.Mesh(starGeo, starMat);
      m.position.set(s.x, s.y, s.z);
      scene.add(m);
      starMeshes.set(s.id, m);
    }

    // 8. Pooled Vehicles + Police Chase Units
    const vehiclePool = new VehicleAssetPool();
    const vehicleHandles = new Map<string, { handle: VehicleMeshHandle; lastColor: string }>();
    const policeHandles = new Map<string, VehicleMeshHandle>();

    const syncVehicleMeshes = (vehicles: OpenWorldVehicle[], dt: number) => {
      const activeIds = new Set<string>();
      for (const v of vehicles) {
        activeIds.add(v.id);
        let entry = vehicleHandles.get(v.id);
        if (!entry) {
          const handle = vehiclePool.createVehicleMesh(v.category, v.color, v.accentColor, v.fx);
          scene.add(handle.root);
          entry = { handle, lastColor: v.color };
          vehicleHandles.set(v.id, entry);
        }
        if (entry.lastColor !== v.color) {
          entry.handle.paintMat.color.set(v.color);
          entry.lastColor = v.color;
        }
        entry.handle.root.position.set(v.x, v.y, v.z);
        entry.handle.root.rotation.y = v.rotY;
        entry.handle.bodyPivot.rotation.x = v.pitch;
        entry.handle.bodyPivot.rotation.z = v.roll;

        for (const w of entry.handle.wheels) w.rotation.x -= v.speed * dt * 1.65;
        if (entry.handle.rotors.length > 0) {
          const rotorSpin = v.driverId || v.y > 0.2 ? 24 : 1.5;
          if (v.category === 'plane') {
            entry.handle.rotors[0].rotation.z += rotorSpin * dt;
          } else {
            entry.handle.rotors[0].rotation.y += rotorSpin * dt;
            if (entry.handle.rotors[1]) entry.handle.rotors[1].rotation.x += rotorSpin * 1.4 * dt;
          }
        }
      }
      for (const [id, entry] of vehicleHandles.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(entry.handle.root);
          entry.handle.dispose();
          vehicleHandles.delete(id);
        }
      }
    };

    // 9. REAL SKELETAL ANIMATED .GLB PLAYER AVATARS (With Outfit Wardrobe Switching + RGB Mode!)
    interface PlayerGlbRig {
      container: THREE.Group;
      jetpack: THREE.Group;
      jetFlame: THREE.Mesh;
      shadow: THREE.Mesh;
      outfitId: OutfitId;
      glb: AnimatedGlbHandle | null;
      loadingOutfit: OutfitId | null;
    }
    const playerRigs = new Map<string, PlayerGlbRig>();

    const loadPlayerOutfitGlb = (rig: PlayerGlbRig, outfitId: OutfitId) => {
      if (rig.loadingOutfit === outfitId) return;
      rig.loadingOutfit = outfitId;
      const spec = OUTFIT_CATALOG.find((o) => o.id === outfitId) || OUTFIT_CATALOG[0];
      const yawOffset = outfitId === 'soldier' ? 0 : Math.PI;
      instantiateAnimatedGlb(spec.glbUrl, {
        targetHeight: 1.92,
        yawOffset,
        castShadow: !studio.isSoftwareGl,
      })
        .then((handle) => {
          if (disposed) {
            handle.dispose();
            return;
          }
          if (rig.glb) {
            rig.container.remove(rig.glb.root);
            rig.glb.dispose();
          }
          rig.glb = handle;
          rig.outfitId = outfitId;
          rig.container.add(handle.root);
        })
        .catch(() => {});
    };

    const ensurePlayerRig = (p: OpenWorldPlayer): PlayerGlbRig => {
      let rig = playerRigs.get(p.id);
      if (!rig) {
        const containerGrp = new THREE.Group();
        const jp = createJetpackAttachment();
        containerGrp.add(jp.group);
        const shadow = createContactShadow(0.62);
        containerGrp.add(shadow);
        const label = createLabelSprite(`P${p.slot} ${p.name}`, p.color);
        label.position.set(0, 2.35, 0);
        containerGrp.add(label);
        scene.add(containerGrp);
        rig = {
          container: containerGrp,
          jetpack: jp.group,
          jetFlame: jp.flameMesh,
          shadow,
          outfitId: p.outfitId,
          glb: null,
          loadingOutfit: null,
        };
        playerRigs.set(p.id, rig);
        loadPlayerOutfitGlb(rig, p.outfitId);
      } else if (rig.outfitId !== p.outfitId && rig.loadingOutfit !== p.outfitId) {
        loadPlayerOutfitGlb(rig, p.outfitId);
      }
      return rig;
    };
    worldRef.current.players.forEach(ensurePlayerRig);

    // 10. REAL ANIMATED .GLB DINOSAURS (T-Rex, Velociraptor), HORSE, DOG & CITY NPCs!
    const creatureRigs = new Map<
      string,
      { container: THREE.Group; glb: AnimatedGlbHandle | null; loading: boolean }
    >();

    // 11. 3D Bullets, RPG Rockets & Expanding Fireball Explosions
    const bulletGeo = trackGeo(new THREE.SphereGeometry(0.14, 6, 6));
    const bulletMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const rpgGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 8));
    rpgGeo.rotateX(Math.PI / 2);
    const rpgMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    const expGeo = trackGeo(new THREE.SphereGeometry(1, 12, 10));
    const projMeshes = new Map<number, THREE.Mesh>();
    const expMeshes = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();

    // Initial Camera Positioning
    const initialMe =
      worldRef.current.players.find((p) => p.id === localPlayerId) || worldRef.current.players[0];
    if (initialMe) {
      camYawRef.current = initialMe.rotY;
      camera.position.set(
        initialMe.x + Math.sin(initialMe.rotY) * 7.5,
        initialMe.y + 3.6,
        initialMe.z + Math.cos(initialMe.rotY) * 7.5
      );
      camera.lookAt(initialMe.x, initialMe.y + 1.5, initialMe.z);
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
    let lastSimTime = performance.now();
    let lastUiSync = 0;
    let lastNetBroadcast = 0;
    let netTick = 0;
    let nightBlend = 0;

    const stepHostPhysics = (now: number) => {
      if (!isHost) return;
      const elapsed = Math.min(0.12, Math.max(0.001, (now - lastSimTime) / 1000));
      lastSimTime = now;

      const localPayload = buildLocalInputPayload();
      inputsMapRef.current.set(localPlayerId, localPayload);

      const steps = Math.max(1, Math.min(3, Math.ceil(elapsed / 0.033)));
      const subDt = elapsed / steps;
      for (let s = 0; s < steps; s++) {
        const { next, starCollectedBy, cheatTriggeredBy, explosionTriggered } = stepOpenWorld(
          worldRef.current,
          layout,
          inputsMapRef.current,
          subDt,
          lastCmdSeqRef.current
        );
        inputsMapRef.current.forEach((v) => {
          v.jump = false;
          v.toggleVehicle = false;
        });
        worldRef.current = next;

        if (starCollectedBy.includes(localPlayerId)) soundFx.playOrb();
        if (cheatTriggeredBy.includes(localPlayerId)) soundFx.playCheatSuccess();
        if (explosionTriggered) soundFx.playDash();
      }

      if (now - lastNetBroadcast >= 50) {
        lastNetBroadcast = now;
        netTick++;
        controller.broadcastGameState(netTick, worldRef.current);
      }
    };

    const softPhysicsTimer =
      isHost && studio.isSoftwareGl
        ? window.setInterval(() => {
            const now = performance.now();
            stepHostPhysics(now);
            if (now - lastUiSync > 100) {
              lastUiSync = now;
              setSnapshot(worldRef.current);
            }
          }, 33)
        : 0;

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - lastFrame) / 1000);
      const dt = Math.min(0.05, rawDt);
      lastFrame = now;

      if (isHost) {
        if (!studio.isSoftwareGl) stepHostPhysics(now);
      } else {
        const target = remoteTargetRef.current;
        const cur = worldRef.current;
        const alpha = 1 - Math.exp(-16 * dt);
        const blendedPlayers = target.players.map((tp) => {
          const cp = cur.players.find((x) => x.id === tp.id);
          if (!cp) return tp;
          return {
            ...tp,
            x: cp.x + (tp.x - cp.x) * alpha,
            y: cp.y + (tp.y - cp.y) * alpha,
            z: cp.z + (tp.z - cp.z) * alpha,
            rotY: lerpAngle(cp.rotY, tp.rotY, alpha),
          };
        });
        const blendedVehicles = target.vehicles.map((tv) => {
          const cv = cur.vehicles.find((x) => x.id === tv.id);
          if (!cv) return tv;
          return {
            ...tv,
            x: cv.x + (tv.x - cv.x) * alpha,
            y: cv.y + (tv.y - cv.y) * alpha,
            z: cv.z + (tv.z - cv.z) * alpha,
            rotY: lerpAngle(cv.rotY, tv.rotY, alpha),
            pitch: cv.pitch + (tv.pitch - cv.pitch) * alpha,
            roll: cv.roll + (tv.roll - cv.roll) * alpha,
          };
        });
        worldRef.current = {
          ...target,
          players: blendedPlayers,
          vehicles: blendedVehicles,
        };
      }

      const world = worldRef.current;

      // Smooth Day / Night Transition (Code 9)
      const targetNight = world.modifiers.nightMode ? 1 : 0;
      if (Math.abs(nightBlend - targetNight) > 0.002) {
        nightBlend = studio.isSoftwareGl
          ? targetNight
          : THREE.MathUtils.damp(nightBlend, targetNight, 7.5, Math.min(0.35, rawDt));
        _currentSky.copy(_daySky).lerp(_nightSky, nightBlend);
        (scene.background as THREE.Color).copy(_currentSky);
        fog.color.copy(_currentSky);
        hemi.color.copy(_dayHemiSky).lerp(_nightHemiSky, nightBlend);
        hemi.intensity = THREE.MathUtils.lerp(1.1, 0.42, nightBlend);
        sun.color.copy(_daySunColor).lerp(_nightSunColor, nightBlend);
        sun.intensity = THREE.MathUtils.lerp(1.55, 0.45, nightBlend);
        bulbMat.emissiveIntensity = THREE.MathUtils.lerp(0.25, 2.8, nightBlend);
      }

      // Sync Dynamic RGS Stunt Ramps
      const activeRampIds = new Set<number>();
      for (const r of world.dynamicRamps) {
        activeRampIds.add(r.id);
        if (!dynamicRampMeshes.has(r.id)) {
          const mesh = makeRampMesh(r);
          scene.add(mesh);
          dynamicRampMeshes.set(r.id, mesh);
        }
      }
      for (const [rid, mesh] of dynamicRampMeshes.entries()) {
        if (!activeRampIds.has(rid)) {
          scene.remove(mesh);
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
          dynamicRampMeshes.delete(rid);
        }
      }

      // Sync RGS Sandbox Props (Houses, Trees, Crates, Barriers, Boost Pads!)
      const activePropIds = new Set<number>();
      for (const pr of world.rgsProps) {
        activePropIds.add(pr.id);
        if (!rgsPropMeshes.has(pr.id)) {
          const grp = new THREE.Group();
          grp.position.set(pr.x, 0, pr.z);
          grp.rotation.y = pr.rotY;
          if (pr.kind === 'house') {
            instantiateStaticGlb('/models/house-1.glb', { targetHeight: 9.2 })
              .then((g) => {
                if (!disposed) grp.add(g);
              })
              .catch(() => {});
          } else if (pr.kind === 'tree') {
            instantiateStaticGlb('/models/tree-1.glb', { targetHeight: 7.5 })
              .then((g) => {
                if (!disposed) grp.add(g);
              })
              .catch(() => {});
          } else if (pr.kind === 'boostpad') {
            const pad = new THREE.Mesh(
              new THREE.BoxGeometry(5.5, 0.14, 7.5),
              new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
            );
            pad.position.y = 0.08;
            grp.add(pad);
          } else if (pr.kind === 'barrier') {
            const bar = new THREE.Mesh(
              new THREE.BoxGeometry(4.5, 1.25, 0.9),
              new THREE.MeshLambertMaterial({ color: 0xef4444 })
            );
            bar.position.y = 0.62;
            grp.add(bar);
          } else {
            const crate = new THREE.Mesh(
              new THREE.BoxGeometry(2.4, 2.4, 2.4),
              new THREE.MeshLambertMaterial({ color: 0xd97706 })
            );
            crate.position.y = 1.2;
            grp.add(crate);
          }
          scene.add(grp);
          rgsPropMeshes.set(pr.id, grp);
        }
      }
      for (const [pid, grp] of rgsPropMeshes.entries()) {
        if (!activePropIds.has(pid)) {
          scene.remove(grp);
          rgsPropMeshes.delete(pid);
        }
      }

      // Sync Express Train & Collectible Stars
      trainGroup.position.set(world.train.x, 0, world.train.z);
      trainGroup.rotation.y = world.train.rotY;

      for (const s of world.stars) {
        const mesh = starMeshes.get(s.id);
        if (mesh) {
          mesh.visible = s.active;
          mesh.rotation.y += dt * 2.2;
          mesh.position.y = s.y + Math.sin(now * 0.003 + s.id) * 0.32;
        }
      }

      // Sync Vehicles & Police Chase SUVs
      syncVehicleMeshes(world.vehicles, dt);

      const activeCopIds = new Set<string>();
      for (const cop of world.policeUnits) {
        activeCopIds.add(cop.id);
        let h = policeHandles.get(cop.id);
        if (!h) {
          h = vehiclePool.createVehicleMesh('police', '#F8FAFC', '#1D4ED8', 'none');
          scene.add(h.root);
          policeHandles.set(cop.id, h);
        }
        h.root.position.set(cop.x, 0, cop.z);
        h.root.rotation.y = cop.rotY;
        for (const w of h.wheels) w.rotation.x -= cop.speed * dt * 1.6;
      }
      for (const [cid, h] of policeHandles.entries()) {
        if (!activeCopIds.has(cid)) {
          scene.remove(h.root);
          h.dispose();
          policeHandles.delete(cid);
        }
      }

      // Sync Animated .GLB Dinosaurs, Animals & City NPCs
      const activeCreatureIds = new Set<string>();
      const phaseBase = now * 0.01;
      for (const c of world.creatures) {
        activeCreatureIds.add(c.id);
        let entry = creatureRigs.get(c.id);
        if (!entry) {
          const grp = new THREE.Group();
          grp.add(createContactShadow(c.kind === 'trex' ? 2.4 : 0.9));
          scene.add(grp);
          entry = { container: grp, glb: null, loading: true };
          creatureRigs.set(c.id, entry);

          const url =
            c.kind === 'trex'
              ? '/models/trex.glb'
              : c.kind === 'raptor'
              ? '/models/raptor.glb'
              : c.kind === 'horse'
              ? '/models/horse.glb'
              : c.kind === 'dog'
              ? '/models/dog.glb'
              : NPC_GLBS[c.variant % NPC_GLBS.length];
          const height =
            c.kind === 'trex'
              ? 6.4
              : c.kind === 'raptor'
              ? 2.35
              : c.kind === 'horse'
              ? 2.15
              : c.kind === 'dog'
              ? 1.05
              : 1.85;
          instantiateAnimatedGlb(url, { targetHeight: height, yawOffset: Math.PI })
            .then((handle) => {
              if (disposed) {
                handle.dispose();
                return;
              }
              entry!.glb = handle;
              entry!.loading = false;
              grp.add(handle.root);
            })
            .catch(() => {});
        }
        entry.container.position.set(c.x, c.y, c.z);
        entry.container.rotation.y = c.rotY;
        if (entry.glb) {
          const spdNorm = c.state === 'idle' ? 0 : c.state === 'run' ? 0.9 : 0.45;
          if (c.state === 'attack') entry.glb.setClip('attack');
          entry.glb.update(dt, spdNorm, phaseBase + c.variant);
        }
      }
      for (const [cid, entry] of creatureRigs.entries()) {
        if (!activeCreatureIds.has(cid)) {
          scene.remove(entry.container);
          entry.glb?.dispose();
          creatureRigs.delete(cid);
        }
      }

      // Sync Bullets, RPG Rockets & Expanding Fireballs
      const activeProjIds = new Set<number>();
      for (const pr of world.projectiles) {
        activeProjIds.add(pr.id);
        let mesh = projMeshes.get(pr.id);
        if (!mesh) {
          mesh = new THREE.Mesh(pr.kind === 'rpg' ? rpgGeo : bulletGeo, pr.kind === 'rpg' ? rpgMat : bulletMat);
          scene.add(mesh);
          projMeshes.set(pr.id, mesh);
        }
        mesh.position.set(pr.x, pr.y, pr.z);
        mesh.rotation.y = Math.atan2(pr.vx, pr.vz);
      }
      for (const [pid, mesh] of projMeshes.entries()) {
        if (!activeProjIds.has(pid)) {
          scene.remove(mesh);
          projMeshes.delete(pid);
        }
      }

      const activeExpIds = new Set<number>();
      for (const ex of world.explosions) {
        activeExpIds.add(ex.id);
        let entry = expMeshes.get(ex.id);
        if (!entry) {
          const mat = new THREE.MeshBasicMaterial({
            color: 0xf97316,
            transparent: true,
            opacity: 0.9,
          });
          const mesh = new THREE.Mesh(expGeo, mat);
          scene.add(mesh);
          entry = { mesh, mat };
          expMeshes.set(ex.id, entry);
        }
        const t = Math.min(1, ex.age / 0.7);
        const radius = 1.2 + t * 8.5;
        entry.mesh.position.set(ex.x, ex.y, ex.z);
        entry.mesh.scale.setScalar(radius);
        entry.mat.opacity = (1 - t) * 0.85;
        entry.mat.color.setHex(t < 0.35 ? 0xfef08a : 0xf97316);
      }
      for (const [eid, entry] of expMeshes.entries()) {
        if (!activeExpIds.has(eid)) {
          scene.remove(entry.mesh);
          entry.mat.dispose();
          expMeshes.delete(eid);
        }
      }

      // Sync Players (.glb skeletal animated characters!)
      const stride = now * 0.013;
      const elapsedSec = now * 0.001;
      for (const p of world.players) {
        const rig = ensurePlayerRig(p);
        const veh = p.vehicleId ? world.vehicles.find((v) => v.id === p.vehicleId) : null;
        const onOpenBike =
          veh &&
          (veh.category === 'superbike' ||
            veh.category === 'cruiser' ||
            veh.category === 'scooter');

        if (veh && !onOpenBike) {
          rig.container.visible = false;
        } else if (veh && onOpenBike) {
          rig.container.visible = true;
          rig.shadow.visible = false;
          rig.jetpack.visible = false;
          rig.container.position.set(
            veh.x + Math.sin(veh.rotY) * 0.25,
            veh.y + 0.44,
            veh.z + Math.cos(veh.rotY) * 0.25
          );
          rig.container.rotation.set(veh.pitch * 0.82, veh.rotY, veh.roll);
          rig.glb?.update(dt, 0, stride, {
            ridingBike: true,
            rgbMode: p.outfitId === 'rgb',
            elapsedSec,
          });
        } else {
          rig.container.visible = true;
          rig.shadow.visible = p.y < 10;
          rig.jetpack.visible = p.hasJetpack;
          rig.jetFlame.visible = p.hasJetpack && p.jetpackActive;
          if (rig.jetFlame.visible) rig.jetFlame.scale.y = 0.85 + Math.sin(now * 0.04) * 0.25;
          rig.container.position.set(p.x, p.y, p.z);
          rig.container.rotation.set(0, p.rotY, 0);
          const spdNorm = Math.min(1, Math.abs(p.speed) / 14);
          rig.glb?.update(dt, spdNorm, stride + p.slot, {
            airborne: p.y > 0.35,
            aiming: p.weapon !== 'fists' && p.fireCooldown > 0,
            rgbMode: p.outfitId === 'rgb',
            elapsedSec,
          });
        }
      }

      // UNITY / UNREAL SPRING-ARM ORBIT CHASE CAMERA
      const localP = world.players.find((p) => p.id === localPlayerId) || world.players[0];
      if (localP) {
        const myVeh = localP.vehicleId
          ? world.vehicles.find((v) => v.id === localP.vehicleId)
          : null;
        const mode = cameraModeRef.current;
        const isBike =
          myVeh &&
          (myVeh.category === 'superbike' ||
            myVeh.category === 'cruiser' ||
            myVeh.category === 'scooter');
        const isAir = myVeh && (myVeh.category === 'helicopter' || myVeh.category === 'plane');

        // Auto-follow gently behind vehicles when driving & user hasn't dragged camera in last 1.2s
        const recentlyDragged =
          camDraggingRef.current.active || now - camDraggingRef.current.lastDragTime < 1200;
        if (myVeh && !recentlyDragged && Math.abs(myVeh.speed) > 1.5) {
          camYawRef.current = lerpAngle(camYawRef.current, myVeh.rotY, 1 - Math.exp(-5.5 * dt));
        }

        let armDist = 6.6;
        let lookY = 1.65;
        if (isAir) {
          armDist = mode === 1 ? 13 : mode === 2 ? 24 : 17.5;
          lookY = 2.2;
        } else if (isBike) {
          armDist = mode === 1 ? 4.8 : mode === 2 ? 10.5 : 6.8;
          lookY = 1.45;
        } else if (myVeh) {
          armDist = mode === 1 ? 7.8 : mode === 2 ? 14.5 : 10.5;
          lookY = 1.85;
        } else {
          armDist = mode === 1 ? 4.6 : mode === 2 ? 9.8 : 6.4;
          lookY = 1.65;
        }

        const speedFactor = Math.min(1, Math.abs(localP.speed) / 68);
        const targetFov = 62 + speedFactor * 12;
        if (Math.abs(camera.fov - targetFov) > 0.08) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
          camera.updateProjectionMatrix();
        }

        const pitch = camPitchRef.current;
        const yaw = camYawRef.current;
        const horiz = Math.cos(pitch) * armDist;
        const vert = Math.sin(pitch) * armDist + 1.35;

        _camPos.set(
          localP.x + Math.sin(yaw) * horiz,
          Math.max(0.8, localP.y + vert),
          localP.z + Math.cos(yaw) * horiz
        );

        if (studio.isSoftwareGl || camera.position.distanceToSquared(_camPos) > 576) {
          camera.position.copy(_camPos);
        } else {
          const camAlpha = 1 - Math.exp(-14 * dt);
          camera.position.lerp(_camPos, camAlpha);
        }

        _camTarget.set(
          localP.x - Math.sin(yaw) * 4.5,
          localP.y + lookY,
          localP.z - Math.cos(yaw) * 4.5
        );
        camera.lookAt(_camTarget);

        if (!studio.isSoftwareGl) {
          const snapX = Math.round(localP.x / 4) * 4;
          const snapZ = Math.round(localP.z / 4) * 4;
          sun.position.set(snapX + 55, 85, snapZ + 45);
          sun.target.position.set(snapX, 0, snapZ);
        }
      }

      if (now - lastUiSync > 100) {
        lastUiSync = now;
        setSnapshot(world);
      }

      studio.renderer.render(scene, camera);
      studio.scheduleNextFrame(animate);
    };

    studio.scheduleNextFrame(animate);

    return () => {
      disposed = true;
      if (softPhysicsTimer) window.clearInterval(softPhysicsTimer);
      window.removeEventListener('resize', onResize);
      vehicleHandles.forEach((e) => e.handle.dispose());
      vehicleHandles.clear();
      policeHandles.forEach((h) => h.dispose());
      policeHandles.clear();
      vehiclePool.dispose();
      playerRigs.forEach((r) => r.glb?.dispose());
      playerRigs.clear();
      creatureRigs.forEach((c) => c.glb?.dispose());
      creatureRigs.clear();
      dynamicRampMeshes.forEach((m) => {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      expMeshes.forEach((e) => e.mat.dispose());
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTex.forEach((t) => t.dispose());
      studio.dispose();
    };
  }, [buildLocalInputPayload, controller, isHost, layout, localPlayerId]);

  let nearestVeh: OpenWorldVehicle | null = null;
  let nearestVehDist = Infinity;
  if (!inVehicle && me) {
    for (const v of snapshot.vehicles) {
      if (v.driverId) continue;
      const d = Math.hypot(v.x - me.x, v.z - me.z);
      if (d < nearestVehDist) {
        nearestVehDist = d;
        nearestVeh = v;
      }
    }
  }
  const nearVehicle = !inVehicle && nearestVehDist < 9.0;
  const speedKmh = Math.round(Math.abs(me?.speed ?? 0) * 3.8);
  const altitudeM = Math.max(0, Math.round(me?.y ?? 0));

  const holdKey = (
    key: 'up' | 'down' | 'left' | 'right' | 'boost' | 'descend' | 'wheelie' | 'fire'
  ) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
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

  // Touch & Mouse Drag Orbit Camera Handlers on the 3D Canvas!
  const onCanvasPointerDown = (e: React.PointerEvent) => {
    if (camDraggingRef.current.active) return;
    camDraggingRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      lastDragTime: performance.now(),
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };
  const onCanvasPointerMove = (e: React.PointerEvent) => {
    const d = camDraggingRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.lastX;
    const dy = e.clientY - d.lastY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.lastDragTime = performance.now();
    camYawRef.current -= dx * 0.0065;
    camPitchRef.current = Math.max(0.06, Math.min(0.85, camPitchRef.current + dy * 0.0045));
  };
  const onCanvasPointerEnd = (e: React.PointerEvent) => {
    if (camDraggingRef.current.pointerId !== e.pointerId) return;
    camDraggingRef.current.active = false;
    camDraggingRef.current.pointerId = null;
  };

  const handleExit = () => {
    if (isHost) controller.returnToLobby();
    else onExitToLobby();
  };

  // Minimap coordinate helper (-WORLD_HALF_SIZE..+WORLD_HALF_SIZE -> 0..100%)
  const toMiniPct = (val: number) =>
    Math.max(4, Math.min(96, ((val + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100));

  return (
    <LandscapeGameShell gameTitle="Bangladesh Bikes Driving 3D">
      <div className="relative h-full w-full overflow-hidden bg-[#0B1120]">
        {/* 3D Viewport with Unity-grade Touch/Mouse Orbit Drag */}
        <div
          ref={mountRef}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerEnd}
          onPointerCancel={onCanvasPointerEnd}
          className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
        />

        {/* COMPACT PLAY-STORE TOP HUD */}
        <div className="pointer-events-none absolute top-2 left-2 right-2 z-10 flex items-start justify-between gap-2">
          {/* Top-Left: Lobby + HP Bar + Wanted Stars + Weapon Selector */}
          <div className="pointer-events-auto flex flex-col gap-1.5">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#070D19]/88 px-2.5 py-1.5 backdrop-blur-sm">
              <button
                type="button"
                tabIndex={-1}
                onClick={handleExit}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-200 hover:text-amber-400 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Lobby
              </button>
              <span className="text-slate-600">|</span>
              {/* Health Bar */}
              <div className="flex items-center gap-1.5">
                <Heart className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <div className="h-2 w-16 sm:w-20 overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full transition-all ${
                      me?.infinityHealth ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${me?.infinityHealth ? 100 : Math.round(me?.health ?? 100)}%` }}
                  />
                </div>
              </div>
              {/* Wanted Stars (1–5) */}
              {(me?.wantedStars ?? 0) > 0 && (
                <div className="flex items-center gap-0.5 text-amber-400 animate-pulse">
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-400 mr-0.5" />
                  {Array.from({ length: me?.wantedStars ?? 0 }).map((_, idx) => (
                    <Star key={idx} className="h-3 w-3 fill-amber-400" />
                  ))}
                </div>
              )}
              <span className="hidden md:inline font-mono text-[11px] font-bold text-amber-300 tabular-nums whitespace-nowrap">
                ★ {me?.stars ?? 0} · {me?.stuntScore ?? 0} pts
              </span>
            </div>

            {/* Compact Weapon Selector Bar (On Foot) */}
            {!inVehicle && (
              <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#070D19]/85 p-1 backdrop-blur-sm">
                {WEAPON_CATALOG.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    tabIndex={-1}
                    onClick={() => queueCommand('weapon', w.id)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold transition-colors whitespace-nowrap ${
                      me?.weapon === w.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Top-Right: Speedometer + Cam/Audio + Compact GPS Minimap */}
          <div className="pointer-events-auto flex items-start gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#070D19]/88 px-2.5 py-1.5 text-xs backdrop-blur-sm">
              <span className="font-mono text-[11px] font-bold text-emerald-300 whitespace-nowrap tabular-nums">
                {currentVehicle
                  ? `${currentVehicle.name} · ${speedKmh} km/h`
                  : isJetpackMode
                  ? `Jetpack · ${altitudeM}m`
                  : 'On Foot'}
              </span>
              {isFlyingAir && (
                <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                  ALT {altitudeM}m
                </span>
              )}
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setCameraMode((m) => ((m + 1) % 3) as 0 | 1 | 2)}
                title="Switch Camera (C)"
                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:text-white"
              >
                <Camera className="h-3 w-3" />
                {cameraMode === 0 ? 'Chase' : cameraMode === 1 ? 'Close' : 'Wide'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="text-slate-300 hover:text-white"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            </div>

            {/* Compact Live GPS Radar Minimap */}
            <div className="relative hidden sm:block h-16 w-16 md:h-20 md:w-20 overflow-hidden rounded-xl border border-white/20 bg-[#070D19]/90 shadow-lg">
              {/* Roads crosshair */}
              <div className="absolute inset-x-0 top-1/2 h-px bg-slate-600/70" />
              <div className="absolute inset-y-0 left-1/2 w-px bg-slate-600/70" />
              {/* Dino Park Marker */}
              <span
                title="Dino Park"
                style={{
                  left: `${toMiniPct(DINO_PARK_CENTER.x)}%`,
                  top: `${toMiniPct(DINO_PARK_CENTER.z)}%`,
                }}
                className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400"
              />
              {/* Airport Marker */}
              <span
                title="Airport"
                style={{ left: `${toMiniPct(140)}%`, top: `${toMiniPct(-10)}%` }}
                className="absolute h-2.5 w-1 -translate-x-1/2 -translate-y-1/2 bg-sky-400"
              />
              {/* Police Chasers */}
              {snapshot.policeUnits.map((cop) => (
                <span
                  key={cop.id}
                  style={{ left: `${toMiniPct(cop.x)}%`, top: `${toMiniPct(cop.z)}%` }}
                  className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500"
                />
              ))}
              {/* Local Player Dot */}
              {me && (
                <span
                  style={{ left: `${toMiniPct(me.x)}%`, top: `${toMiniPct(me.z)}%` }}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-amber-400 shadow"
                />
              )}
            </div>
          </div>
        </div>

        {/* Cheat / Action Toast Banner */}
        {toastMsg && (
          <div className="pointer-events-none absolute top-14 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-emerald-400/50 bg-[#070D19]/92 px-3.5 py-1.5 text-xs font-bold text-emerald-300 shadow-xl whitespace-nowrap">
            {toastMsg}
          </div>
        )}

        {/* LANDSCAPE-OPTIMIZED BD3D SMARTPHONE MODAL */}
        <PhoneCheatModal
          open={phoneOpen}
          modifiers={snapshot.modifiers}
          hasJetpack={Boolean(me?.hasJetpack)}
          infinityHealth={Boolean(me?.infinityHealth)}
          currentOutfit={me?.outfitId ?? 'casual'}
          onClose={() => setPhoneOpen(false)}
          onDialCheat={(code) => queueCommand('cheat', code)}
          onPaintVehicle={(hex) => queueCommand('paint', hex)}
          onSelectOutfit={(outfit) => queueCommand('outfit', outfit)}
          onSpawnRgsProp={(kind: RgsPropKind) => queueCommand('rgs_prop', kind)}
          onClearRgsProps={() => queueCommand('rgs_clear', 'all')}
          onTeleport={(spotId) => queueCommand('teleport', spotId)}
        />

        {/* BOTTOM-LEFT: PHONE BUTTON + CAMERA-RELATIVE JOYSTICK (ON FOOT) OR STEER PEDALS (DRIVING) */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col items-start gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="open-phone-btn"
              onClick={() => setPhoneOpen((v) => !v)}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 shadow-xl transition-transform active:scale-95 ${
                phoneOpen
                  ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                  : 'border-emerald-400/70 bg-[#070D19]/92 text-emerald-400 hover:bg-[#131C31]'
              }`}
              title="Open BD3D Cheat Phone (P)"
            >
              <Phone className="h-5 w-5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={triggerHorn}
              aria-label="Horn"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-[#070D19]/88 text-slate-200 hover:text-amber-300 active:scale-95"
            >
              <Megaphone className="h-4 w-4" />
            </button>
          </div>

          <div className="pointer-events-auto">
            {!inVehicle ? (
              <VirtualJoystick
                label="Walk / Sprint"
                onChange={(vec) => {
                  joystickRef.current = vec;
                }}
              />
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Steer Left"
                  {...holdKey('left')}
                  className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl border-2 border-white/25 bg-[#070D19]/85 text-white shadow-lg active:scale-95 active:border-amber-400 active:bg-amber-500/30 select-none touch-none"
                >
                  <ArrowLeft className="h-7 w-7" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Steer Right"
                  {...holdKey('right')}
                  className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl border-2 border-white/25 bg-[#070D19]/85 text-white shadow-lg active:scale-95 active:border-amber-400 active:bg-amber-500/30 select-none touch-none"
                >
                  <ArrowRight className="h-7 w-7" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM-RIGHT: CONTEXT-SENSITIVE ANDROID ACTION CONTROLS */}
        <div className="pointer-events-auto absolute bottom-3 right-3 z-20 flex items-end gap-2">
          {!inVehicle ? (
            <>
              {/* Fire / Punch Button */}
              <button
                type="button"
                tabIndex={-1}
                aria-label="Fire Weapon"
                {...holdKey('fire')}
                className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 border-rose-400/75 bg-rose-600/85 text-white shadow-lg active:scale-95 select-none touch-none"
              >
                <Crosshair className="h-5 w-5" />
                <span className="text-[9px] font-black uppercase">
                  {me?.weapon === 'fists' ? 'PUNCH' : 'FIRE'}
                </span>
              </button>

              <div className="flex flex-col items-end gap-1.5">
                {nearVehicle && nearestVeh && (
                  <GameActionButton
                    label={`Ride ${nearestVeh.name.split(' ')[0]}`}
                    sublabel="E"
                    variant="success"
                    icon={
                      nearestVeh.category === 'helicopter' || nearestVeh.category === 'plane' ? (
                        <Plane className="h-3.5 w-3.5" />
                      ) : nearestVeh.category === 'superbike' ||
                        nearestVeh.category === 'cruiser' ||
                        nearestVeh.category === 'scooter' ? (
                        <Bike className="h-3.5 w-3.5" />
                      ) : (
                        <Car className="h-3.5 w-3.5" />
                      )
                    }
                    onPress={triggerToggleVehicle}
                    className="h-11 px-3.5 shadow-lg"
                  />
                )}
                <div className="flex items-center gap-1.5">
                  <GameActionButton
                    label={isJetpackMode ? 'Fly Up' : 'Sprint'}
                    variant="primary"
                    icon={<Zap className="h-3.5 w-3.5" />}
                    onHoldChange={(held) => {
                      localInputRef.current.boost = held;
                    }}
                    className="h-12 w-16"
                  />
                  <GameActionButton
                    label="Jump"
                    onPress={triggerJump}
                    className="h-12 w-14"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Vehicle Utility Column */}
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
                  <GameActionButton
                    label="Exit"
                    sublabel="E"
                    onPress={triggerToggleVehicle}
                    className="h-10 px-3"
                  />
                  {isDrivingTank && (
                    <button
                      type="button"
                      tabIndex={-1}
                      {...holdKey('fire')}
                      className="flex h-10 items-center gap-1 rounded-xl border border-rose-400 bg-rose-600 px-3 text-[11px] font-black text-white active:scale-95 touch-none"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      CANNON
                    </button>
                  )}
                  {isRidingBike && (
                    <GameActionButton
                      label="Wheelie"
                      variant="primary"
                      onHoldChange={(held) => {
                        localInputRef.current.wheelie = held;
                      }}
                      className="h-10 px-2.5"
                    />
                  )}
                  {isFlyingAir && (
                    <GameActionButton
                      label="Down"
                      icon={<ArrowDown className="h-3.5 w-3.5" />}
                      onHoldChange={(held) => {
                        localInputRef.current.descend = held;
                      }}
                      className="h-10 px-2.5"
                    />
                  )}
                </div>

                {/* Brake/Reverse + Nitro/Climb */}
                <div className="flex items-end gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Brake or Reverse"
                    {...holdKey('down')}
                    className="flex h-14 w-16 flex-col items-center justify-center rounded-xl border-2 border-rose-400/70 bg-rose-600/80 text-white shadow-lg active:scale-95 select-none touch-none"
                  >
                    <ArrowDown className="h-5 w-5" />
                    <span className="text-[9px] font-black">BRAKE</span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={isFlyingAir ? 'Climb Up' : 'Nitro Boost'}
                    {...holdKey('boost')}
                    className="flex h-14 w-16 flex-col items-center justify-center rounded-xl border-2 border-amber-300 bg-amber-500 text-slate-950 shadow-lg active:scale-95 select-none touch-none"
                  >
                    {isFlyingAir ? <ArrowUp className="h-5 w-5" /> : <Flame className="h-5 w-5" />}
                    <span className="text-[9px] font-black">{isFlyingAir ? 'CLIMB' : 'NITRO'}</span>
                  </button>
                </div>
              </div>

              {/* Tall Gas / Accelerate Pedal */}
              <button
                type="button"
                tabIndex={-1}
                aria-label="Accelerate"
                {...holdKey('up')}
                className="flex h-24 w-14 sm:w-16 flex-col items-center justify-center rounded-2xl border-2 border-emerald-300 bg-emerald-500 text-slate-950 shadow-xl active:scale-95 select-none touch-none"
              >
                <ArrowUp className="h-6 w-6" />
                <span className="mt-0.5 text-[10px] font-black">GAS</span>
              </button>
            </>
          )}
        </div>
      </div>
    </LandscapeGameShell>
  );
}
