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
  ChevronsUp,
  Crosshair,
  Flame,
  Heart,
  LogOut,
  Megaphone,
  Phone,
  Plane,
  Rocket,
  ShieldAlert,
  Star,
  Target,
  TrendingUp,
  Users,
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
} from '@/lib/three/glbLibrary';
import {
  createProceduralHeroCharacter,
  ProceduralCharacterHandle,
} from './characterMesh';
import {
  buildOpenWorldFastDelta,
  createInitialOpenWorld,
  DINO_PARK_CENTER,
  generateCityLayout,
  mergeOpenWorldFastDelta,
  RAIL_TRACK_HALF,
  sampleTrainTransform,
  stepLocalOpenWorldMovement,
  stepOpenWorld,
  syncOpenWorldRoomPlayers,
} from './engine';
import { WEAPON_CATALOG } from './cheats';
import {
  OpenWorldCommand,
  OpenWorldFastDelta,
  OpenWorldInput,
  OpenWorldPlayer,
  OpenWorldSnapshot,
  OpenWorldVehicle,
  OutfitId,
  RgsPropKind,
  WeaponId,
  WORLD_BORDER,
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

// Pre-allocated math helpers outside render loop
const _seatWorld = new THREE.Vector3();
const _seatQuat = new THREE.Quaternion();
const _seatEuler = new THREE.Euler();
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
  const [aimActive, setAimActive] = useState(false);
  const [hitMarkerActive, setHitMarkerActive] = useState(false);
  const [recoilBloom, setRecoilBloom] = useState(false);

  const cameraModeRef = useRef<0 | 1 | 2>(0);
  const phoneOpenRef = useRef(false);
  const aimActiveRef = useRef(false);
  const lastSeenHitIdRef = useRef(0);
  const lastRemoteSnapAtRef = useRef(0);
  const recoilKickRef = useRef(0);
  const muzzleFlashUntilRef = useRef(0);
  const seenProjIdsRef = useRef<Set<number>>(new Set());
  const seenExpIdsRef = useRef<Set<number>>(new Set());
  const hitMarkerTimerRef = useRef<number | null>(null);
  const recoilBloomTimerRef = useRef<number | null>(null);
  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);
  useEffect(() => {
    phoneOpenRef.current = phoneOpen;
  }, [phoneOpen]);
  // aimActiveRef is synced below once inVehicle is derived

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

  // Track driving state & smooth progressive steering ramp
  const inVehicleRef = useRef(false);
  const isFlyingAirRef = useRef(false);
  const nitroBurstUntilRef = useRef(0);
  const smoothSteerRef = useRef(0);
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
    aimHold: false,
    jumpQueued: false,
    localJumpQueued: false,
    toggleVehicleQueued: false,
  });

  const me = snapshot.players.find((p) => p.id === localPlayerId) || snapshot.players[0];
  const currentVehicle = me?.vehicleId
    ? snapshot.vehicles.find((v) => v.id === me.vehicleId) || null
    : null;
  const inVehicle = Boolean(currentVehicle);
  const isDriver = Boolean(currentVehicle && currentVehicle.driverId === localPlayerId);
  const occCount = currentVehicle
    ? (currentVehicle.driverId ? 1 : 0) + (currentVehicle.passengerIds?.length ?? 0)
    : 0;
  // Solo occupant can drive/fly AND shoot/drop missiles; with 2+ occupants, Seat 0 drives ONLY while Seats 1+ shoot!
  const canFireFromVehicle = Boolean(currentVehicle && (occCount <= 1 ? isDriver : !isDriver));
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
  const isDrivingTank = Boolean(currentVehicle?.category === 'tank' && canFireFromVehicle);
  const canDropAirMissiles = Boolean(
    currentVehicle?.canDropMissiles && isFlyingAir && canFireFromVehicle
  );
  const isJetpackMode = !inVehicle && Boolean(me?.hasJetpack);

  useEffect(() => {
    aimActiveRef.current = aimActive && !inVehicle;
    isFlyingAirRef.current = isFlyingAir;
  }, [aimActive, inVehicle, isFlyingAir]);

  // Reset directional keys ONLY on mount/dismount (NOT when altitude/jetpack/passengers change, so holding GAS never drops!)
  useEffect(() => {
    inVehicleRef.current = inVehicle;
    joystickRef.current = { x: 0, y: 0 };
    smoothSteerRef.current = 0;
    localInputRef.current.up = false;
    localInputRef.current.down = false;
    localInputRef.current.left = false;
    localInputRef.current.right = false;
    localInputRef.current.boost = false;
    localInputRef.current.descend = false;
    localInputRef.current.wheelie = false;
    localInputRef.current.fire = false;
    const p = worldRef.current.players.find((pl) => pl.id === localPlayerId);
    if (p) camYawRef.current = p.rotY;
  }, [inVehicle, localPlayerId]);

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
    setAimActive(false);
    soundFx.playDash();
  }, []);

  const triggerJump = useCallback(() => {
    localInputRef.current.jumpQueued = true;
    localInputRef.current.localJumpQueued = true;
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

  // Route Hospital Discharge, Cheat & World Toasts straight to left-side borderless plain-text activity log!
  useEffect(() => {
    const t = snapshot.lastToast;
    if (t && t.id !== lastSeenToastIdRef.current) {
      lastSeenToastIdRef.current = t.id;
      const line = t.byName ? `${t.byName}: ${t.text}` : t.text;
      controller.pushActivityLog(line, '#A7F3D0');
    }
  }, [snapshot.lastToast, controller]);

  // Live Join-in-Progress & Kick/Leave Roster Sync (Host spawns/removes players without resetting match)
  useEffect(() => {
    if (!isHost) return;
    if (syncOpenWorldRoomPlayers(worldRef.current, room.players)) {
      controller.broadcastGameState(
        Date.now() & 0xfffff,
        { ...worldRef.current, __full: true },
        { reliable: true }
      );
      setSnapshot({ ...worldRef.current });
    }
  }, [isHost, room.players, controller]);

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
        if (!e.repeat && !isFlyingAirRef.current) {
          nitroBurstUntilRef.current = performance.now() + 1800;
        }
      } else if (e.code === 'Space' || key === ' ') {
        e.preventDefault();
        if (!e.repeat) {
          localInputRef.current.jumpQueued = true;
          localInputRef.current.localJumpQueued = true;
        }
        localInputRef.current.boost = true;
      } else if (e.code === 'KeyQ' || key === 'q') {
        e.preventDefault();
        localInputRef.current.wheelie = true;
        localInputRef.current.descend = true;
      } else if (e.code === 'KeyG' || key === 'g') {
        e.preventDefault();
        localInputRef.current.fire = true;
      } else if (e.code === 'KeyV' || key === 'v') {
        e.preventDefault();
        if (!e.repeat && !inVehicleRef.current) setAimActive((a) => !a);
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
          cameraPitch: inc.cameraPitch,
          aiming: inc.aiming,
          boost: inc.boost,
          descend: inc.descend,
          wheelie: inc.wheelie,
          fire: inc.fire,
          jump: Boolean(prev?.jump || inc.jump),
          toggleVehicle: Boolean(prev?.toggleVehicle || inc.toggleVehicle),
          command: inc.command ?? prev?.command,
          clientPose: inc.clientPose ?? prev?.clientPose,
        });
      },
      onGameState: (_tick, payload) => {
        if (isHost) return;
        if (!payload || typeof payload !== 'object') return;
        const maybeDelta = payload as OpenWorldFastDelta | OpenWorldSnapshot;
        if (maybeDelta.__full === false) {
          remoteTargetRef.current = mergeOpenWorldFastDelta(
            remoteTargetRef.current,
            maybeDelta
          );
          lastRemoteSnapAtRef.current = performance.now();
        } else {
          const remote = maybeDelta as OpenWorldSnapshot;
          if (Array.isArray(remote.players)) {
            remoteTargetRef.current = remote;
            lastRemoteSnapAtRef.current = performance.now();
          }
        }
      },
    });
  }, [controller, isHost]);

  // Sample current analog/button steering & throttle without consuming network one-shot flags
  const sampleAnalogControls = useCallback((consumeLocalJump: boolean): OpenWorldInput => {
    const li = localInputRef.current;
    const driving = inVehicleRef.current;
    const joy = driving ? { x: 0, y: 0 } : joystickRef.current;
    const keyForward = (li.up ? 1 : 0) - (li.down ? 1 : 0);
    const keyTurn = (li.right ? 1 : 0) - (li.left ? 1 : 0);

    if (driving) {
      const targetSteer = Math.max(-1, Math.min(1, keyTurn));
      const rate = Math.abs(targetSteer) > 0.05 ? 0.24 : 0.34;
      smoothSteerRef.current += (targetSteer - smoothSteerRef.current) * rate;
      if (Math.abs(smoothSteerRef.current) < 0.015 && targetSteer === 0) {
        smoothSteerRef.current = 0;
      }
    } else {
      smoothSteerRef.current = 0;
    }

    const burstActive = !isFlyingAirRef.current && performance.now() < nitroBurstUntilRef.current;
    const boostActive = li.boost || burstActive;
    // 1-Tap Nitro in a land vehicle auto-propels forward super fast unless player hits brake!
    const rawForward = Math.max(-1, Math.min(1, keyForward + joy.y));
    const forward = driving && burstActive && !li.down ? Math.max(1, rawForward) : rawForward;
    const turn = driving
      ? Math.max(-1, Math.min(1, smoothSteerRef.current))
      : Math.max(-1, Math.min(1, keyTurn + joy.x));

    const localJump = consumeLocalJump ? li.localJumpQueued : false;
    if (consumeLocalJump) li.localJumpQueued = false;

    return {
      forward,
      turn,
      cameraYaw: camYawRef.current,
      cameraPitch: camPitchRef.current,
      aiming: aimActiveRef.current || li.aimHold,
      boost: boostActive,
      descend: li.descend,
      wheelie: li.wheelie,
      fire: li.fire,
      jump: localJump,
    };
  }, []);

  // Build local input payload — attaches Guest's 60fps local pose for zero-lag distributed WiFi sync!
  const buildLocalInputPayload = useCallback((): OpenWorldInput => {
    const li = localInputRef.current;
    const base = sampleAnalogControls(false);

    let clientPose: OpenWorldInput['clientPose'] = undefined;
    if (!isHost) {
      const localP = worldRef.current.players.find((pl) => pl.id === localPlayerId);
      if (localP && !(localP.wastedTimer && localP.wastedTimer > 0)) {
        const drivenVeh = localP.vehicleId
          ? worldRef.current.vehicles.find(
              (v) => v.id === localP.vehicleId && v.driverId === localPlayerId
            ) || null
          : null;
        if (drivenVeh) {
          clientPose = {
            x: drivenVeh.x,
            y: drivenVeh.y,
            z: drivenVeh.z,
            vy: drivenVeh.vy,
            rotY: drivenVeh.rotY,
            speed: drivenVeh.speed,
            pitch: drivenVeh.pitch,
            roll: drivenVeh.roll,
            steerAngle: drivenVeh.steerAngle,
            vehicleId: drivenVeh.id,
          };
        } else if (!localP.vehicleId) {
          clientPose = {
            x: localP.x,
            y: localP.y,
            z: localP.z,
            vy: localP.vy,
            rotY: localP.rotY,
            speed: localP.speed,
            vehicleId: null,
          };
        }
      }
    }

    const payload: OpenWorldInput = {
      ...base,
      jump: li.jumpQueued,
      toggleVehicle: li.toggleVehicleQueued,
      command: pendingCommandRef.current ?? undefined,
      clientPose,
    };
    li.jumpQueued = false;
    li.toggleVehicleQueued = false;
    pendingCommandRef.current = null;
    return payload;
  }, [isHost, localPlayerId, sampleAnalogControls]);

  // Guests transmit local input + compact pose at 25Hz over fast unordered UDP channel
  useEffect(() => {
    if (isHost) return;
    const timer = window.setInterval(() => {
      controller.sendGameInput(buildLocalInputPayload());
    }, 40);
    return () => window.clearInterval(timer);
  }, [buildLocalInputPayload, controller, isHost]);

  // Fast 60fps Three.js City Scene with Pure Three.js Character Rig, Clear-Glass Multi-Seat Vehicles & Landmarks!
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    const scene = new THREE.Scene();
    scene.background = _daySky.clone();
    const fog = new THREE.Fog(0x93c5fd, 110, 320);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.25,
      360
    );

    const studio = createStudioRenderer(container, scene);
    if (!studio.isSoftwareGl) {
      studio.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    }

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x3f6212, 1.15);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.48);
    sun.position.set(55, 85, 45);
    sun.castShadow = false; // Baked ground contact shadows run lag-free 60fps on every device!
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

    // 3. Smooth Rounded-Corner Railway Loop (Ballast + Twin Steel Rails + Sleepers) + Express Train
    const ballastMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x57534e }));
    const steelRailMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
    const tieMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x451a03 }));
    const RAIL_SAMPLES = 280;
    const segLen = ((RAIL_TRACK_HALF * 8) / RAIL_SAMPLES) * 1.15;
    const ballastGeo = trackGeo(new THREE.BoxGeometry(4.6, 0.14, segLen));
    const steelRailGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.14, segLen * 1.04));
    const tieGeo = trackGeo(new THREE.BoxGeometry(3.8, 0.09, 0.42));

    const ballastInst = new THREE.InstancedMesh(ballastGeo, ballastMat, RAIL_SAMPLES);
    const leftRailInst = new THREE.InstancedMesh(steelRailGeo, steelRailMat, RAIL_SAMPLES);
    const rightRailInst = new THREE.InstancedMesh(steelRailGeo, steelRailMat, RAIL_SAMPLES);
    const tieInst = new THREE.InstancedMesh(tieGeo, tieMat, RAIL_SAMPLES);

    for (let i = 0; i < RAIL_SAMPLES; i++) {
      const sample = sampleTrainTransform(i / RAIL_SAMPLES);
      const rightX = Math.cos(sample.rotY);
      const rightZ = -Math.sin(sample.rotY);

      dummy.scale.set(1, 1, 1);
      dummy.position.set(sample.x, 0.07, sample.z);
      dummy.rotation.set(0, sample.rotY, 0);
      dummy.updateMatrix();
      ballastInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sample.x, 0.16, sample.z);
      dummy.updateMatrix();
      tieInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sample.x - rightX * 1.05, 0.24, sample.z - rightZ * 1.05);
      dummy.updateMatrix();
      leftRailInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sample.x + rightX * 1.05, 0.24, sample.z + rightZ * 1.05);
      dummy.updateMatrix();
      rightRailInst.setMatrixAt(i, dummy.matrix);
    }
    ballastInst.instanceMatrix.needsUpdate = true;
    tieInst.instanceMatrix.needsUpdate = true;
    leftRailInst.instanceMatrix.needsUpdate = true;
    rightRailInst.instanceMatrix.needsUpdate = true;
    scene.add(ballastInst, tieInst, leftRailInst, rightRailInst);

    // 3b. Visible Solid World Perimeter Border Wall at ±WORLD_BORDER
    const borderWallMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x334155 }));
    const borderStripeMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xf59e0b }));
    const B = WORLD_BORDER;
    const borderSpan = B * 2 + 4;
    const borderSides: Array<[number, number, number, number]> = [
      [0, -B - 1.2, borderSpan, 2.4],
      [0, B + 1.2, borderSpan, 2.4],
      [-B - 1.2, 0, 2.4, borderSpan],
      [B + 1.2, 0, 2.4, borderSpan],
    ];
    for (const [wx, wz, ww, wd] of borderSides) {
      const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ww, 4.5, wd)), borderWallMat);
      wall.position.set(wx, 2.25, wz);
      scene.add(wall);
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ww, 0.55, wd + 0.08)), borderStripeMat);
      stripe.position.set(wx, 4.3, wz);
      scene.add(stripe);
    }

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

    // 5. FAST GPU-INSTANCED CITY TOWERS, TREES & STREETLIGHTS (Zero HTTP/GLB lag spikes!)
    const cityBuildings = layout.buildings.filter(
      (b) =>
        !b.isMansion &&
        !b.isShowroom &&
        !b.isHospital &&
        !b.isPoliceStation &&
        !b.isConstruction
    );
    const bldgGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const bldgMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
    const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, Math.max(1, cityBuildings.length));
    const bldgRoofInst = new THREE.InstancedMesh(bldgGeo, bldgMat, Math.max(1, cityBuildings.length));
    const bldgIndexById = new Map<number, number>();
    const cityBuildingById = new Map<number, (typeof cityBuildings)[number]>();
    const destroyedRubbleMeshes = new Map<number, THREE.Group>();
    const rubbleBlockGeo = trackGeo(new THREE.DodecahedronGeometry(1.15, 0));
    const rubbleDarkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x475569 }));
    const rubbleCharMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    const tmpColor = new THREE.Color();
    cityBuildings.forEach((b, idx) => {
      bldgIndexById.set(b.id, idx);
      cityBuildingById.set(b.id, b);
      dummy.position.set(b.x, b.h / 2, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w * 0.94, b.h, b.d * 0.94);
      dummy.updateMatrix();
      bldgInst.setMatrixAt(idx, dummy.matrix);
      bldgInst.setColorAt(idx, tmpColor.setHex(b.color));

      dummy.position.set(b.x, b.h + 0.35, b.z);
      dummy.scale.set(b.w * 0.98, 0.7, b.d * 0.98);
      dummy.updateMatrix();
      bldgRoofInst.setMatrixAt(idx, dummy.matrix);
      bldgRoofInst.setColorAt(idx, tmpColor.setHex(b.roofAccent));
    });
    bldgInst.count = cityBuildings.length;
    bldgRoofInst.count = cityBuildings.length;
    bldgInst.instanceMatrix.needsUpdate = true;
    bldgRoofInst.instanceMatrix.needsUpdate = true;
    if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
    if (bldgRoofInst.instanceColor) bldgRoofInst.instanceColor.needsUpdate = true;
    scene.add(bldgInst, bldgRoofInst);

    // Instanced Trees (Trunk + Rich Foliage Canopy)
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.38, 2.8, 7));
    const trunkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x78350f }));
    const crownGeo = trackGeo(new THREE.DodecahedronGeometry(2.1, 0));
    const crownMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x15803d }));
    const treeCount = Math.max(1, layout.treeSpots.length);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    layout.treeSpots.forEach((spot, idx) => {
      const s = spot.scale;
      dummy.position.set(spot.x, 1.4 * s, spot.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(spot.x, 3.9 * s, spot.z);
      dummy.rotation.set(0, idx * 0.6, 0);
      dummy.scale.set(s, s * 1.15, s);
      dummy.updateMatrix();
      crownInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.count = layout.treeSpots.length;
    crownInst.count = layout.treeSpots.length;
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    scene.add(trunkInst, crownInst);

    // Instanced Streetlight Poles + Glowing Lamps
    const poleGeo = trackGeo(new THREE.BoxGeometry(0.24, 6.4, 0.24));
    const poleMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x334155 }));
    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.32, 8, 6));
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.25,
        roughness: 0.2,
      })
    );
    const lampCount = Math.max(1, layout.lampSpots.length);
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount);
    layout.lampSpots.forEach((l, i) => {
      dummy.position.set(l.x, 3.2, l.z);
      dummy.rotation.set(0, l.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(l.x, 6.45, l.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
    });
    poleInst.count = layout.lampSpots.length;
    bulbInst.count = layout.lampSpots.length;
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    scene.add(poleInst, bulbInst);

    // 6. Solid Wedge Stunt Ramps (Climb ONLY from low front lip +l/2; solid vertical back & sides!)
    const rampTrimMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    const rampEntryMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x22c55e }));
    const makeRampMesh = (r: {
      x: number;
      z: number;
      w: number;
      l: number;
      h: number;
      rotY: number;
      color: number;
    }) => {
      const grp = new THREE.Group();
      const shape = new THREE.Shape();
      // 2D shape in XY, extruded along Z by r.w, centered, then rotated -90deg Y so:
      // localZ = +r.l/2 is low front entry (y=0), localZ = -r.l/2 is solid high back wall (y=r.h)
      shape.moveTo(-r.l / 2, 0);
      shape.lineTo(r.l / 2, 0);
      shape.lineTo(-r.l / 2, r.h);
      shape.closePath();

      const wedgeGeo = new THREE.ExtrudeGeometry(shape, { depth: r.w, bevelEnabled: false });
      wedgeGeo.translate(0, 0, -r.w / 2);
      wedgeGeo.rotateY(-Math.PI / 2);

      const wedgeMesh = new THREE.Mesh(wedgeGeo, new THREE.MeshLambertMaterial({ color: r.color }));
      grp.add(wedgeMesh);

      // Yellow launch lip bar at top edge (-l/2)
      const lip = new THREE.Mesh(new THREE.BoxGeometry(r.w + 0.08, 0.22, 0.35), rampTrimMat);
      lip.position.set(0, r.h + 0.05, -r.l / 2 + 0.18);
      grp.add(lip);

      // Green entry guide bar at low front edge (+l/2)
      const entry = new THREE.Mesh(new THREE.BoxGeometry(r.w * 0.92, 0.08, 0.45), rampEntryMat);
      entry.position.set(0, 0.05, r.l / 2 - 0.15);
      grp.add(entry);

      grp.position.set(r.x, 0, r.z);
      grp.rotation.y = r.rotY;
      return grp;
    };
    for (const r of layout.ramps) {
      scene.add(
        makeRampMesh({
          x: r.x,
          z: r.z,
          w: r.w,
          l: r.l,
          h: r.h,
          rotY: r.rotY,
          color: r.color,
        })
      );
    }
    const dynamicRampMeshes = new Map<number, THREE.Group>();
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

    // 8. Pooled Vehicles (With Turning Front Wheels & Cockpit Steering Wheel!) + Police Chase Units
    const vehiclePool = new VehicleAssetPool();
    const vehicleHandles = new Map<string, { handle: VehicleMeshHandle; lastColor: string }>();
    const policeHandles = new Map<string, VehicleMeshHandle>();

    const syncVehicleMeshes = (vehicles: OpenWorldVehicle[], dt: number) => {
      const activeIds = new Set<string>();
      for (const v of vehicles) {
        activeIds.add(v.id);
        let entry = vehicleHandles.get(v.id);
        if (!entry) {
          const handle = vehiclePool.createVehicleMesh(
            v.category,
            v.color,
            v.accentColor,
            v.fx,
            Boolean(v.canDropMissiles)
          );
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

        const steer = v.steerAngle ?? 0;
        for (const fp of entry.handle.frontWheelPivots) {
          fp.rotation.y = steer;
        }
        if (entry.handle.steeringWheel) {
          entry.handle.steeringWheel.rotation.z = steer * 2.2;
        }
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

    // 9. PURE THREE.JS PROCEDURAL PLAYER CHARACTERS (Zero lag, supports Driver + Passenger seating!)
    interface PlayerCharRig {
      container: THREE.Group;
      jetpack: THREE.Group;
      jetFlame: THREE.Mesh;
      shadow: THREE.Mesh;
      label: THREE.Sprite;
      outfitId: OutfitId;
      weapon: WeaponId;
      avatarSig: string;
      char: ProceduralCharacterHandle;
    }
    const playerRigs = new Map<string, PlayerCharRig>();

    const ensurePlayerRig = (p: OpenWorldPlayer): PlayerCharRig => {
      const avatarSig = p.avatar ? JSON.stringify(p.avatar) : '';
      let rig = playerRigs.get(p.id);
      if (!rig) {
        const containerGrp = new THREE.Group();
        const char = createProceduralHeroCharacter(p.outfitId, false, p.avatar);
        char.setWeapon(p.weapon);
        containerGrp.add(char.root);
        const jp = createJetpackAttachment();
        containerGrp.add(jp.group);
        const shadow = createContactShadow(0.62);
        containerGrp.add(shadow);
        const label = createLabelSprite(`P${p.slot} ${p.name}`, p.color);
        label.position.set(0, 2.32, 0);
        containerGrp.add(label);
        scene.add(containerGrp);
        rig = {
          container: containerGrp,
          jetpack: jp.group,
          jetFlame: jp.flameMesh,
          shadow,
          label,
          outfitId: p.outfitId,
          weapon: p.weapon,
          avatarSig,
          char,
        };
        playerRigs.set(p.id, rig);
      } else {
        if (rig.avatarSig !== avatarSig) {
          rig.avatarSig = avatarSig;
          if (p.avatar) rig.char.applyProfile(p.avatar);
        }
        if (rig.outfitId !== p.outfitId) {
          rig.outfitId = p.outfitId;
          rig.char.setOutfit(p.outfitId);
        }
        if (rig.weapon !== p.weapon) {
          rig.weapon = p.weapon;
          rig.char.setWeapon(p.weapon);
        }
      }
      return rig;
    };
    worldRef.current.players.forEach(ensurePlayerRig);

    // 10. LIVING WORLD CREATURES (Fast Procedural City NPCs + Animated Dino Park T-Rex & Raptors!)
    const creatureRigs = new Map<
      string,
      {
        container: THREE.Group;
        glb: AnimatedGlbHandle | null;
        npcChar?: ProceduralCharacterHandle;
      }
    >();

    // 11. Realistic 3D Tracer Bullets, RPG Rockets, Military Missiles, Muzzle Flash & Explosions
    const bulletGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.1, 1.35));
    const bulletMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const rpgGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 1.05, 8));
    rpgGeo.rotateX(Math.PI / 2);
    const rpgMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    const missileGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 1.45, 8));
    missileGeo.rotateX(Math.PI / 2);
    const missileMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    const expGeo = trackGeo(new THREE.SphereGeometry(1, 12, 10));
    const muzzleFlashMesh = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.32, 8, 6)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047 }))
    );
    muzzleFlashMesh.visible = false;
    scene.add(muzzleFlashMesh);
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
    let lastFullSyncAt = 0;
    let lastStructSig = '';
    let netTick = 0;
    let nightBlend = 0;

    const getStructSig = (w: OpenWorldSnapshot) =>
      `${w.vehicles.length}|${w.dynamicRamps.length}|${w.rgsProps.length}|${
        w.destroyedBuildingIds?.length ?? 0
      }|${w.creatures.length}|${w.stars.filter((s) => s.active).length}|${
        w.modifiers.nightMode ? 1 : 0
      }${w.modifiers.slowMotion ? 1 : 0}${w.modifiers.superJumpLevel}`;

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

      const syncIntervalMs = controller.getRecommendedSyncIntervalMs();
      if (now - lastNetBroadcast >= syncIntervalMs) {
        lastNetBroadcast = now;
        netTick++;
        const sig = `${worldRef.current.players.length}|${getStructSig(worldRef.current)}`;
        const needFull =
          lastFullSyncAt === 0 || now - lastFullSyncAt >= 900 || sig !== lastStructSig;
        if (needFull) {
          lastFullSyncAt = now;
          lastStructSig = sig;
          controller.broadcastGameState(
            netTick,
            { ...worldRef.current, __full: true },
            { reliable: true }
          );
        } else {
          // Ultra-compact positional tuple delta (<600B even for 10 players) over fast unordered UDP channel!
          controller.broadcastGameState(netTick, buildOpenWorldFastDelta(worldRef.current));
        }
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
        // ZERO-LAG DISTRIBUTED GUEST SIMULATION:
        // 1) Local player (and vehicle driven by local player) runs full 60fps local physics (0ms latency!)
        // 2) Other players, other vehicles, police & creatures interpolate smoothly at 60fps from Host deltas!
        const target = remoteTargetRef.current;
        const cur = worldRef.current;
        const alpha = 1 - Math.exp(-15 * dt);
        const snapAge =
          lastRemoteSnapAtRef.current > 0
            ? Math.min(0.14, Math.max(0, (now - lastRemoteSnapAtRef.current) / 1000))
            : 0;

        const targetMe = target.players.find((x) => x.id === localPlayerId);
        const curMe = cur.players.find((x) => x.id === localPlayerId);
        const localOwnedVehicleId =
          targetMe?.vehicleId &&
          target.vehicles.some((v) => v.id === targetMe.vehicleId && v.driverId === localPlayerId)
            ? targetMe.vehicleId
            : null;
        const vehicleSwitched = Boolean(curMe && targetMe && curMe.vehicleId !== targetMe.vehicleId);
        const isWastedOrRespawning = Boolean(
          (targetMe?.wastedTimer && targetMe.wastedTimer > 0) ||
            (curMe?.wastedTimer && curMe.wastedTimer > 0)
        );

        const blendedVehicles = target.vehicles.map((tv) => {
          const cv = cur.vehicles.find((x) => x.id === tv.id);
          if (!cv) return { ...tv };
          // Keep Guest's own driven vehicle under 100% 60fps local physics unless just mounted or teleported!
          if (tv.id === localOwnedVehicleId && !vehicleSwitched && !isWastedOrRespawning) {
            const distFromHost = Math.hypot(tv.x - cv.x, tv.z - cv.z);
            if (distFromHost < 18) {
              return {
                ...tv,
                x: cv.x,
                y: cv.y,
                z: cv.z,
                vy: cv.vy,
                rotY: cv.rotY,
                pitch: cv.pitch,
                roll: cv.roll,
                speed: cv.speed,
                steerAngle: cv.steerAngle,
                brakeHoldSec: cv.brakeHoldSec,
              };
            }
          }
          const predX = tv.x - Math.sin(tv.rotY) * tv.speed * snapAge;
          const predZ = tv.z - Math.cos(tv.rotY) * tv.speed * snapAge;
          const predY = Math.max(0, tv.y + tv.vy * snapAge);
          return {
            ...tv,
            x: cv.x + (predX - cv.x) * alpha,
            y: cv.y + (predY - cv.y) * alpha,
            z: cv.z + (predZ - cv.z) * alpha,
            rotY: lerpAngle(cv.rotY, tv.rotY, alpha),
            pitch: cv.pitch + (tv.pitch - cv.pitch) * alpha,
            roll: cv.roll + (tv.roll - cv.roll) * alpha,
          };
        });

        const blendedPlayers = target.players.map((tp) => {
          const cp = cur.players.find((x) => x.id === tp.id);
          if (!cp) return { ...tp };
          if (tp.id === localPlayerId) {
            const isPassengerOnly = Boolean(tp.vehicleId && tp.vehicleId !== localOwnedVehicleId);
            const distFromHost = Math.hypot(tp.x - cp.x, tp.z - cp.z);
            // Only snap Guest's local position when mounting/exiting, respawning, riding as passenger, or teleported!
            if (vehicleSwitched || isWastedOrRespawning || isPassengerOnly || distFromHost > 18) {
              return { ...tp };
            }
            return {
              ...tp,
              x: cp.x,
              y: cp.y,
              z: cp.z,
              vy: cp.vy,
              rotY: cp.rotY,
              speed: cp.speed,
              jetpackActive: cp.jetpackActive,
            };
          }
          const predX = tp.x - Math.sin(tp.rotY) * tp.speed * snapAge;
          const predZ = tp.z - Math.cos(tp.rotY) * tp.speed * snapAge;
          return {
            ...tp,
            x: cp.x + (predX - cp.x) * alpha,
            y: cp.y + (tp.y - cp.y) * alpha,
            z: cp.z + (predZ - cp.z) * alpha,
            rotY: lerpAngle(cp.rotY, tp.rotY, alpha),
          };
        });

        const blendedPolice = target.policeUnits.map((tc) => {
          const cc = cur.policeUnits.find((x) => x.id === tc.id);
          if (!cc) return tc;
          const predX = tc.x - Math.sin(tc.rotY) * tc.speed * snapAge;
          const predZ = tc.z - Math.cos(tc.rotY) * tc.speed * snapAge;
          return {
            ...tc,
            x: cc.x + (predX - cc.x) * alpha,
            z: cc.z + (predZ - cc.z) * alpha,
            rotY: lerpAngle(cc.rotY, tc.rotY, alpha),
          };
        });

        const blendedCreatures = target.creatures.map((tc) => {
          const cc = cur.creatures.find((x) => x.id === tc.id);
          if (!cc) return tc;
          return {
            ...tc,
            x: cc.x + (tc.x - cc.x) * Math.min(1, dt * 8),
            z: cc.z + (tc.z - cc.z) * Math.min(1, dt * 8),
            rotY: lerpAngle(cc.rotY, tc.rotY, Math.min(1, dt * 8)),
          };
        });

        worldRef.current = {
          ...target,
          players: blendedPlayers,
          vehicles: blendedVehicles,
          policeUnits: blendedPolice,
          creatures: blendedCreatures,
        };

        // Run Guest's own 60fps vehicle / on-foot movement locally — instant 0ms response!
        stepLocalOpenWorldMovement(
          worldRef.current,
          layout,
          localPlayerId,
          sampleAnalogControls(true),
          dt
        );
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

      // Sync Destroyed City Buildings (Hide demolished tower & show rocky rubble pile!)
      if (world.destroyedBuildingIds && world.destroyedBuildingIds.length > 0) {
        let hidAny = false;
        for (const bid of world.destroyedBuildingIds) {
          if (destroyedRubbleMeshes.has(bid)) continue;
          const idx = bldgIndexById.get(bid);
          const bldg = cityBuildingById.get(bid);
          if (idx !== undefined) {
            dummy.position.set(0, -100, 0);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(0, 0, 0);
            dummy.updateMatrix();
            bldgInst.setMatrixAt(idx, dummy.matrix);
            bldgRoofInst.setMatrixAt(idx, dummy.matrix);
            hidAny = true;
          }
          if (bldg) {
            const rubbleGrp = new THREE.Group();
            rubbleGrp.position.set(bldg.x, 0, bldg.z);
            for (let k = 0; k < 7; k++) {
              const ang = (k / 7) * Math.PI * 2;
              const rad = (k === 0 ? 0 : 1.6 + (k % 3) * 1.15);
              const rock = new THREE.Mesh(
                rubbleBlockGeo,
                k % 2 === 0 ? rubbleDarkMat : rubbleCharMat
              );
              const sc = k === 0 ? 2.1 : 0.95 + (k % 3) * 0.45;
              rock.scale.set(sc * 1.2, sc * 0.72, sc);
              rock.position.set(Math.cos(ang) * rad, sc * 0.45, Math.sin(ang) * rad);
              rock.rotation.set(k * 0.7, k * 1.1, k * 0.5);
              rubbleGrp.add(rock);
            }
            scene.add(rubbleGrp);
            destroyedRubbleMeshes.set(bid, rubbleGrp);
          }
        }
        if (hidAny) {
          bldgInst.instanceMatrix.needsUpdate = true;
          bldgRoofInst.instanceMatrix.needsUpdate = true;
        }
      }

      // Sync Dynamic RGS Stunt Ramps
      const activeRampIds = new Set<number>();
      for (const r of world.dynamicRamps) {
        activeRampIds.add(r.id);
        if (!dynamicRampMeshes.has(r.id)) {
          const grp = makeRampMesh(r);
          scene.add(grp);
          dynamicRampMeshes.set(r.id, grp);
        }
      }
      for (const [rid, grp] of dynamicRampMeshes.entries()) {
        if (!activeRampIds.has(rid)) {
          scene.remove(grp);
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

      // Sync Police Chase SUVs (with turning front wheels!)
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

      // Sync Procedural City NPCs + Animated Dinosaurs & Animals
      const activeCreatureIds = new Set<string>();
      const phaseBase = now * 0.01;
      for (const c of world.creatures) {
        activeCreatureIds.add(c.id);
        let entry = creatureRigs.get(c.id);
        if (!entry) {
          const grp = new THREE.Group();
          grp.add(createContactShadow(c.kind === 'trex' ? 2.4 : 0.72));
          scene.add(grp);
          if (c.kind === 'npc') {
            const npcOutfits: OutfitId[] = ['casual', 'suit', 'swat', 'punk'];
            const npcChar = createProceduralHeroCharacter(
              npcOutfits[c.variant % npcOutfits.length],
              true
            );
            grp.add(npcChar.root);
            entry = { container: grp, glb: null, npcChar };
          } else {
            entry = { container: grp, glb: null };
            const url =
              c.kind === 'trex'
                ? '/models/trex.glb'
                : c.kind === 'raptor'
                ? '/models/raptor.glb'
                : c.kind === 'horse'
                ? '/models/horse.glb'
                : '/models/dog.glb';
            const height =
              c.kind === 'trex'
                ? 6.4
                : c.kind === 'raptor'
                ? 2.35
                : c.kind === 'horse'
                ? 2.15
                : 1.05;
            instantiateAnimatedGlb(url, { targetHeight: height, yawOffset: Math.PI })
              .then((handle) => {
                if (disposed) {
                  handle.dispose();
                  return;
                }
                entry!.glb = handle;
                grp.add(handle.root);
              })
              .catch(() => {});
          }
          creatureRigs.set(c.id, entry);
        }
        entry.container.position.set(c.x, c.y, c.z);
        entry.container.rotation.y = c.rotY;
        if (entry.npcChar) {
          const spdNorm = c.state === 'idle' ? 0 : c.state === 'run' ? 0.9 : 0.45;
          entry.npcChar.update(dt, spdNorm, phaseBase + c.variant);
        } else if (entry.glb) {
          const spdNorm = c.state === 'idle' ? 0 : c.state === 'run' ? 0.9 : 0.45;
          if (c.state === 'attack') entry.glb.setClip('attack');
          entry.glb.update(dt, spdNorm, phaseBase + c.variant);
        }
      }
      for (const [cid, entry] of creatureRigs.entries()) {
        if (!activeCreatureIds.has(cid)) {
          scene.remove(entry.container);
          entry.glb?.dispose();
          entry.npcChar?.dispose();
          creatureRigs.delete(cid);
        }
      }

      // Sync Tracer Bullets, RPG Rockets, Military Missiles, Gunfeel Audio/Recoil & Explosions
      const activeProjIds = new Set<number>();
      for (const pr of world.projectiles) {
        activeProjIds.add(pr.id);
        let mesh = projMeshes.get(pr.id);
        if (!mesh) {
          const geo =
            pr.kind === 'missile' ? missileGeo : pr.kind === 'rpg' ? rpgGeo : bulletGeo;
          const mat =
            pr.kind === 'missile' ? missileMat : pr.kind === 'rpg' ? rpgMat : bulletMat;
          mesh = new THREE.Mesh(geo, mat);
          scene.add(mesh);
          projMeshes.set(pr.id, mesh);

          if (!seenProjIdsRef.current.has(pr.id)) {
            seenProjIdsRef.current.add(pr.id);
            if (seenProjIdsRef.current.size > 180) {
              seenProjIdsRef.current.clear();
              seenProjIdsRef.current.add(pr.id);
            }
            const shooter = world.players.find((pl) => pl.id === pr.ownerId);
            const isMine = pr.ownerId === localPlayerId;
            if (isMine) {
              const sfxKind =
                pr.kind === 'missile'
                  ? 'missile'
                  : pr.kind === 'rpg'
                  ? 'rpg'
                  : shooter?.weapon === 'ak47'
                  ? 'ak47'
                  : 'pistol';
              soundFx.playGunshot(sfxKind);
              recoilKickRef.current = Math.min(
                0.085,
                recoilKickRef.current + (pr.kind === 'rpg' ? 0.055 : pr.kind === 'missile' ? 0.03 : 0.022)
              );
              muzzleFlashMesh.position.set(pr.x, pr.y, pr.z);
              muzzleFlashMesh.scale.setScalar(pr.kind === 'bullet' ? 1.0 : 1.75);
              muzzleFlashMesh.visible = true;
              muzzleFlashUntilRef.current = now + 55;
              setRecoilBloom(true);
              if (recoilBloomTimerRef.current) window.clearTimeout(recoilBloomTimerRef.current);
              recoilBloomTimerRef.current = window.setTimeout(() => setRecoilBloom(false), 110);
            }
          }
        }
        mesh.position.set(pr.x, pr.y, pr.z);
        const horizSpd = Math.hypot(pr.vx, pr.vz) || 0.001;
        mesh.rotation.set(-Math.atan2(pr.vy, horizSpd), Math.atan2(pr.vx, pr.vz), 0, 'YXZ');
      }
      if (muzzleFlashMesh.visible && now > muzzleFlashUntilRef.current) {
        muzzleFlashMesh.visible = false;
      }
      for (const [pid, mesh] of projMeshes.entries()) {
        if (!activeProjIds.has(pid)) {
          scene.remove(mesh);
          projMeshes.delete(pid);
        }
      }

      // Red X Hit-Marker & Crisp Hit-Tick Feedback for Confirmed Shots
      if (world.hitEvents && world.hitEvents.length > 0) {
        for (const ev of world.hitEvents) {
          if (ev.id > lastSeenHitIdRef.current) {
            lastSeenHitIdRef.current = ev.id;
            if (ev.shooterId === localPlayerId) {
              soundFx.playHitMarker();
              setHitMarkerActive(true);
              if (hitMarkerTimerRef.current) window.clearTimeout(hitMarkerTimerRef.current);
              hitMarkerTimerRef.current = window.setTimeout(() => setHitMarkerActive(false), 210);
            }
          }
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
          if (!seenExpIdsRef.current.has(ex.id)) {
            seenExpIdsRef.current.add(ex.id);
            if (seenExpIdsRef.current.size > 120) {
              seenExpIdsRef.current.clear();
              seenExpIdsRef.current.add(ex.id);
            }
            soundFx.playExplosion();
          }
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

      // Sync Players (Pure Three.js Procedural Rigs — Visibly seated inside cars, SUVs & on bikes!)
      const stride = now * 0.012;
      const elapsedSec = now * 0.001;
      const activePlayerIds = new Set(world.players.map((pl) => pl.id));
      for (const [pid, rig] of playerRigs.entries()) {
        if (!activePlayerIds.has(pid)) {
          scene.remove(rig.container);
          rig.char.dispose();
          playerRigs.delete(pid);
        }
      }
      for (const p of world.players) {
        const rig = ensurePlayerRig(p);
        if (p.wastedTimer && p.wastedTimer > 0) {
          rig.container.visible = false;
          continue;
        }
        const veh = p.vehicleId ? world.vehicles.find((v) => v.id === p.vehicleId) : null;
        const vehEntry = veh ? vehicleHandles.get(veh.id) : null;

        if (veh && vehEntry) {
          const isBike =
            veh.category === 'superbike' ||
            veh.category === 'cruiser' ||
            veh.category === 'scooter';
          const isOpaqueHeavy = veh.category === 'tank' || veh.category === 'truck';
          rig.container.visible = !isOpaqueHeavy;
          rig.shadow.visible = false;
          rig.jetpack.visible = false;
          rig.label.position.set(0, isBike ? 1.85 : 1.75, 0);

          const seatIdx = p.seatIndex ?? (veh.driverId === p.id ? 0 : 1);
          const anchors = vehEntry.handle.seatAnchors;
          const localSeat = anchors[Math.min(seatIdx, anchors.length - 1)] || vehEntry.handle.seatAnchor;

          _seatEuler.set(veh.pitch, veh.rotY, veh.roll, 'YXZ');
          _seatQuat.setFromEuler(_seatEuler);
          _seatWorld.copy(localSeat).applyQuaternion(_seatQuat);
          rig.container.position.set(veh.x + _seatWorld.x, veh.y + _seatWorld.y, veh.z + _seatWorld.z);
          rig.container.rotation.set(veh.pitch * 0.8, veh.rotY, veh.roll * 0.8, 'YXZ');

          rig.char.update(dt, 0, stride, {
            ridingBike: isBike,
            seatedCar: !isBike,
            seatIsDriver: seatIdx === 0,
            rgbMode: p.outfitId === 'rgb',
            elapsedSec,
          });
        } else {
          rig.container.visible = true;
          rig.shadow.visible = p.y < 10;
          rig.jetpack.visible = p.hasJetpack;
          rig.jetFlame.visible = p.hasJetpack && p.jetpackActive;
          rig.label.position.set(0, 2.32, 0);
          if (rig.jetFlame.visible) rig.jetFlame.scale.y = 0.85 + Math.sin(now * 0.04) * 0.25;
          rig.container.position.set(p.x, p.y, p.z);
          rig.container.rotation.set(0, p.rotY, 0);
          const spdNorm = Math.min(1, Math.abs(p.speed) / 9.5);
          const isAimingNow =
            p.id === localPlayerId
              ? aimActiveRef.current || localInputRef.current.fire || p.fireCooldown > 0
              : p.weapon !== 'fists' && p.fireCooldown > 0;
          rig.char.update(dt, spdNorm, stride + p.slot, {
            airborne: p.y > 0.35,
            aiming: p.weapon !== 'fists' && isAimingNow,
            rgbMode: p.outfitId === 'rgb',
            elapsedSec,
          });
        }
      }

      // UNITY / UNREAL SPRING-ARM ORBIT + OVER-THE-SHOULDER AIM CAMERA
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
        const isAimingOnFoot = !myVeh && aimActiveRef.current;

        const recentlyDragged =
          camDraggingRef.current.active || now - camDraggingRef.current.lastDragTime < 1200;
        if (myVeh && !recentlyDragged && Math.abs(myVeh.speed) > 1.2) {
          camYawRef.current = lerpAngle(camYawRef.current, myVeh.rotY, 1 - Math.exp(-5.5 * dt));
        }

        let armDist = 6.2;
        let lookY = 1.65;
        let targetFov = 62;
        let shoulderSide = 0;

        if (isAimingOnFoot) {
          armDist = 3.35;
          lookY = 1.52;
          targetFov = 48;
          shoulderSide = 0.68;
        } else if (isAir) {
          armDist = mode === 1 ? 12.5 : mode === 2 ? 22 : 16.5;
          lookY = 2.2;
        } else if (isBike) {
          armDist = mode === 1 ? 4.4 : mode === 2 ? 9.5 : 6.0;
          lookY = 1.45;
        } else if (myVeh) {
          armDist = mode === 1 ? 7.2 : mode === 2 ? 13.5 : 9.4;
          lookY = 1.8;
        } else {
          armDist = mode === 1 ? 4.2 : mode === 2 ? 8.8 : 5.8;
          lookY = 1.6;
        }

        const speedFactor = Math.min(1, Math.abs(localP.speed) / 48);
        if (!isAimingOnFoot) {
          targetFov = 62 + speedFactor * 10;
        }
        if (Math.abs(camera.fov - targetFov) > 0.08) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 8, dt);
          camera.updateProjectionMatrix();
        }

        // Decay recoil kick smoothly and kick camera pitch gently on shots
        if (recoilKickRef.current > 0.0005) {
          recoilKickRef.current *= Math.exp(-16 * dt);
        } else {
          recoilKickRef.current = 0;
        }
        const pitch = camPitchRef.current - recoilKickRef.current;
        const yaw = camYawRef.current;
        const horiz = Math.cos(pitch) * armDist;
        const vert = Math.sin(pitch) * armDist + (isAimingOnFoot ? 1.2 : 1.35);
        const rightX = Math.cos(yaw) * shoulderSide;
        const rightZ = -Math.sin(yaw) * shoulderSide;

        _camPos.set(
          localP.x + Math.sin(yaw) * horiz + rightX,
          Math.max(0.8, localP.y + vert),
          localP.z + Math.cos(yaw) * horiz + rightZ
        );

        if (studio.isSoftwareGl || camera.position.distanceToSquared(_camPos) > 576) {
          camera.position.copy(_camPos);
        } else {
          const camAlpha = 1 - Math.exp(-15 * dt);
          camera.position.lerp(_camPos, camAlpha);
        }

        const lookDist = isAimingOnFoot ? 14 : 4.5;
        const lookVertOffset = isAimingOnFoot ? (0.22 - pitch) * 10 : 0;
        _camTarget.set(
          localP.x - Math.sin(yaw) * lookDist + rightX,
          localP.y + lookY + lookVertOffset,
          localP.z - Math.cos(yaw) * lookDist + rightZ
        );
        camera.lookAt(_camTarget);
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
      if (hitMarkerTimerRef.current) window.clearTimeout(hitMarkerTimerRef.current);
      if (recoilBloomTimerRef.current) window.clearTimeout(recoilBloomTimerRef.current);
      window.removeEventListener('resize', onResize);
      vehicleHandles.forEach((e) => e.handle.dispose());
      vehicleHandles.clear();
      policeHandles.forEach((h) => h.dispose());
      policeHandles.clear();
      vehiclePool.dispose();
      playerRigs.forEach((r) => r.char.dispose());
      playerRigs.clear();
      creatureRigs.forEach((c) => {
        c.glb?.dispose();
        c.npcChar?.dispose();
      });
      creatureRigs.clear();
      dynamicRampMeshes.clear();
      destroyedRubbleMeshes.clear();
      expMeshes.forEach((e) => e.mat.dispose());
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTex.forEach((t) => t.dispose());
      studio.dispose();
    };
  }, [buildLocalInputPayload, controller, isHost, layout, localPlayerId, sampleAnalogControls]);

  let nearestVeh: OpenWorldVehicle | null = null;
  let nearestVehDist = Infinity;
  if (!inVehicle && me) {
    for (const v of snapshot.vehicles) {
      const maxS = v.maxSeats ?? 2;
      const freeSeat = !v.driverId || (v.passengerIds?.length ?? 0) < maxS - 1;
      if (!freeSeat) continue;
      const d = Math.hypot(v.x - me.x, v.z - me.z);
      if (d < nearestVehDist) {
        nearestVehDist = d;
        nearestVeh = v;
      }
    }
  }
  const nearVehicle = !inVehicle && nearestVehDist < 11.5;
  const speedKmh = Math.round(Math.abs(me?.speed ?? 0) * 3.8);
  const altitudeM = Math.max(0, Math.round(me?.y ?? 0));
  const hpVal = me?.infinityHealth ? 100 : Math.max(0, Math.round(me?.health ?? 100));
  const isWasted = Boolean(me?.wastedTimer && me.wastedTimer > 0);
  const otherPlayersWithDist = useMemo(() => {
    if (!me) return [];
    return snapshot.players
      .filter((p) => p.id !== me.id)
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        dist: Math.round(Math.hypot(p.x - me.x, p.z - me.z)),
      }))
      .sort((a, b) => a.dist - b.dist);
  }, [me, snapshot.players]);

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
    const sens = aimActiveRef.current ? 0.0042 : 0.0065;
    camYawRef.current -= dx * sens;
    camPitchRef.current = Math.max(-0.18, Math.min(0.85, camPitchRef.current + dy * 0.0042));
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

        {/* TACTICAL TPS AIM CROSSHAIR + RECOIL BLOOM + RED X HIT-MARKER */}
        {(!inVehicle && (aimActive || me?.weapon !== 'fists')) || canFireFromVehicle ? (
          <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
            <div className="relative flex items-center justify-center">
              <span
                className={`block rounded-full transition-transform duration-75 ${
                  recoilBloom ? 'scale-125' : 'scale-100'
                } ${
                  aimActive || canDropAirMissiles || isDrivingTank
                    ? 'h-8 w-8 border-2 border-amber-400/90 shadow-[0_0_10px_rgba(251,191,36,0.55)]'
                    : 'h-5 w-5 border border-white/75'
                }`}
              />
              <span
                className={`absolute h-1.5 w-1.5 rounded-full ${
                  aimActive ? 'bg-rose-500' : 'bg-amber-300/90'
                }`}
              />
              {hitMarkerActive && (
                <div
                  data-testid="hit-marker"
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <span className="absolute h-5 w-0.5 rotate-45 bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.9)]" />
                  <span className="absolute h-5 w-0.5 -rotate-45 bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.9)]" />
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* WASTED -> HOSPITAL AMBULANCE OVERLAY */}
        {isWasted && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-rose-950/70">
            <div className="rounded-2xl border border-rose-400/60 bg-[#070D19]/95 px-6 py-4 text-center shadow-2xl">
              <p className="text-2xl font-black tracking-widest text-rose-400">WASTED</p>
              <p className="mt-1 text-xs font-semibold text-slate-200">
                City Hospital Ambulance Respawn ({Math.ceil(me?.wastedTimer ?? 1)}s)
              </p>
            </div>
          </div>
        )}

        {/* COMPACT PLAY-STORE TOP HUD */}
        <div className="pointer-events-none absolute top-2 left-2 right-2 z-10 flex items-start justify-between gap-2">
          {/* Top-Left: Lobby + Numeric Health System + Wanted Stars + Weapon Selector */}
          <div className="pointer-events-auto flex flex-col gap-1.5">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#070D19]/92 px-2.5 py-1.5">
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
              {/* Complete Health Bar + Numeric HP */}
              <div className="flex items-center gap-1.5">
                <Heart
                  className={`h-3.5 w-3.5 shrink-0 ${
                    hpVal <= 30 ? 'text-rose-500 animate-pulse' : 'text-rose-400'
                  }`}
                />
                <div className="h-2.5 w-16 sm:w-20 overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full transition-all ${
                      me?.infinityHealth
                        ? 'bg-amber-400'
                        : hpVal <= 30
                        ? 'bg-rose-500'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${hpVal}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] font-bold text-slate-200 tabular-nums">
                  {me?.infinityHealth ? '∞' : hpVal}
                </span>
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

            {/* Compact Weapon Selector Bar (On Foot OR Vehicle Gunner) */}
            {(!inVehicle || canFireFromVehicle) && (
              <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#070D19]/92 p-1">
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

          {/* Top-Right: Speedometer + Seat Occupancy + Cam/Audio + Always-Visible Color-Coded Map Minimap */}
          <div className="pointer-events-auto flex items-start gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#070D19]/92 px-2.5 py-1.5 text-xs">
              <span className="font-mono text-[11px] font-bold text-emerald-300 whitespace-nowrap tabular-nums">
                {currentVehicle
                  ? `${currentVehicle.name} · ${speedKmh} km/h`
                  : isJetpackMode
                  ? `Jetpack · ${altitudeM}m`
                  : 'On Foot'}
              </span>
              {currentVehicle && (
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 whitespace-nowrap">
                  <Users className="h-3 w-3" />
                  {isDriver ? (occCount > 1 ? 'Pilot/Driver' : 'Solo') : 'Gunner'} {occCount}/
                  {currentVehicle.maxSeats ?? 2}
                </span>
              )}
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

            {/* Always-Visible Color-Coded Map-Style GPS Radar + Live Player Distance Tracker */}
            <div className="flex flex-col items-end gap-1">
              <div
                data-testid="openworld-minimap"
                className="relative h-24 w-24 sm:h-28 sm:w-28 overflow-hidden rounded-xl border-2 border-amber-400/45 bg-[#1b3326] shadow-xl"
              >
                {/* Border fence indicator */}
                <div className="pointer-events-none absolute inset-1 rounded-lg border border-dashed border-amber-400/50" />
                {/* Road Grid Lines */}
                <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-slate-700/90" />
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-slate-700/90" />
                <div className="pointer-events-none absolute inset-x-0 top-[30%] h-0.5 bg-slate-700/75" />
                <div className="pointer-events-none absolute inset-x-0 top-[70%] h-0.5 bg-slate-700/75" />
                <div className="pointer-events-none absolute inset-y-0 left-[34%] w-0.5 bg-slate-700/75" />
                <div className="pointer-events-none absolute inset-y-0 left-[66%] w-0.5 bg-slate-700/75" />
                {/* Airport Runway Strip */}
                <span
                  title="Airport & Military Jets"
                  style={{ left: `${toMiniPct(140)}%`, top: `${toMiniPct(-10)}%` }}
                  className="absolute h-8 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-slate-400/80 border border-sky-300/80"
                />
                {/* Dino Park Green Enclosure */}
                <span
                  title="Jurassic Dino Park"
                  style={{
                    left: `${toMiniPct(DINO_PARK_CENTER.x)}%`,
                    top: `${toMiniPct(DINO_PARK_CENTER.z)}%`,
                  }}
                  className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-emerald-300 bg-emerald-600/75"
                />
                {/* Hospital Marker */}
                <span
                  title="Hospital (+HP)"
                  style={{ left: `${toMiniPct(-42)}%`, top: `${toMiniPct(-42)}%` }}
                  className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-rose-400"
                />
                {/* Police Units */}
                {snapshot.policeUnits.map((cop) => (
                  <span
                    key={cop.id}
                    style={{ left: `${toMiniPct(cop.x)}%`, top: `${toMiniPct(cop.z)}%` }}
                    className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-400 ring-1 ring-rose-500"
                  />
                ))}
                {/* Every Player Rendered in Their EXACT Character Color! */}
                {snapshot.players.map((pl) => {
                  const isSelf = pl.id === localPlayerId;
                  return (
                    <span
                      key={pl.id}
                      data-testid={`minimap-player-${pl.id}`}
                      title={`${pl.name}${isSelf ? ' (You)' : ''}`}
                      style={{
                        left: `${toMiniPct(pl.x)}%`,
                        top: `${toMiniPct(pl.z)}%`,
                        backgroundColor: pl.color,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                        isSelf
                          ? 'z-20 h-3 w-3 border-2 border-white shadow-[0_0_6px_rgba(255,255,255,0.95)]'
                          : 'z-10 h-2.5 w-2.5 border border-slate-950 shadow'
                      }`}
                    />
                  );
                })}
              </div>

              {/* Live Friend Color & Distance Tracker */}
              {otherPlayersWithDist.length > 0 && (
                <div className="flex flex-col gap-0.5 rounded-lg border border-white/15 bg-[#070D19]/92 px-2 py-1 text-[10px]">
                  {otherPlayersWithDist.slice(0, 3).map((op) => (
                    <div key={op.id} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 truncate max-w-[72px] text-slate-200 font-semibold">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full border border-white/60"
                          style={{ backgroundColor: op.color }}
                        />
                        {op.name}
                      </span>
                      <span className="font-mono font-bold text-amber-300 tabular-nums">
                        {op.dist}m
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Hospital Discharge & Cheat notifications now stream cleanly to left borderless GameActivityLog */}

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

        {/* BOTTOM-LEFT: PHONE BUTTON + JOYSTICK (ON FOOT) OR SMOOTH FLUID LEFT/RIGHT STEER BAR */}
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
            ) : isDriver ? (
              <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#070D19]/85 p-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Steer Left"
                  {...holdKey('left')}
                  className="flex h-14 w-16 sm:h-16 sm:w-20 items-center justify-center rounded-xl border-2 border-white/20 bg-white/10 text-white shadow-lg transition-all duration-150 active:scale-95 active:border-amber-400 active:bg-amber-500/35 select-none touch-none"
                >
                  <ArrowLeft className="h-7 w-7" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Steer Right"
                  {...holdKey('right')}
                  className="flex h-14 w-16 sm:h-16 sm:w-20 items-center justify-center rounded-xl border-2 border-white/20 bg-white/10 text-white shadow-lg transition-all duration-150 active:scale-95 active:border-amber-400 active:bg-amber-500/35 select-none touch-none"
                >
                  <ArrowRight className="h-7 w-7" />
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-400/40 bg-[#070D19]/92 px-3 py-2 text-[11px] font-bold text-amber-300">
                Gunner Seat ({occCount}/{currentVehicle?.maxSeats ?? 2}) — Drag to Aim &amp; Hold FIRE
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM-RIGHT: ICON-ONLY ACTION CONTROLS + 1-TAP NITRO/SPRINT BURST */}
        <div className="pointer-events-auto absolute bottom-3 right-3 z-20 flex items-end gap-2">
          {!inVehicle ? (
            <>
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setAimActive((a) => !a)}
                  aria-label="Toggle Aim"
                  title="Toggle Aim"
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 transition-colors active:scale-95 select-none ${
                    aimActive
                      ? 'border-amber-300 bg-amber-500 text-slate-950'
                      : 'border-white/20 bg-[#070D19]/92 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Target className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="foot-fire-btn"
                  aria-label={me?.weapon === 'fists' ? 'Punch' : 'Fire Weapon'}
                  title={me?.weapon === 'fists' ? 'Punch' : 'Fire Weapon'}
                  {...holdKey('fire')}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-rose-400/80 bg-rose-600/90 text-white shadow-lg active:scale-95 select-none touch-none"
                >
                  <Crosshair className="h-6 w-6" />
                </button>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                {nearVehicle && nearestVeh && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="vehicle-enter-btn"
                    onClick={triggerToggleVehicle}
                    aria-label={nearestVeh.driverId ? 'Sit in Vehicle' : 'Ride Vehicle'}
                    title={`${nearestVeh.name} (E)`}
                    className="flex h-12 min-w-[48px] items-center justify-center gap-1 rounded-xl border-2 border-emerald-300 bg-emerald-500 px-3 text-xs font-black text-slate-950 shadow-xl active:scale-95 select-none"
                  >
                    {nearestVeh.category === 'helicopter' || nearestVeh.category === 'plane' ? (
                      <Plane className="h-5 w-5" />
                    ) : nearestVeh.category === 'superbike' ||
                      nearestVeh.category === 'cruiser' ||
                      nearestVeh.category === 'scooter' ? (
                      <Bike className="h-5 w-5" />
                    ) : (
                      <Car className="h-5 w-5" />
                    )}
                    {nearestVeh.driverId && (
                      <span className="font-mono text-[10px]">
                        {1 + (nearestVeh.passengerIds?.length ?? 0)}/{nearestVeh.maxSeats ?? 2}
                      </span>
                    )}
                  </button>
                )}
                <div className="flex items-center gap-2">
                  <GameActionButton
                    label={isJetpackMode ? 'Fly Up' : 'Sprint Boost'}
                    iconOnly
                    variant="primary"
                    icon={isJetpackMode ? <Flame className="h-6 w-6" /> : <Zap className="h-6 w-6" />}
                    onPress={() => {
                      if (!isJetpackMode) {
                        nitroBurstUntilRef.current = performance.now() + 1800;
                        soundFx.playDash();
                      }
                    }}
                    onHoldChange={(held) => {
                      localInputRef.current.boost = held;
                    }}
                    className="h-14 w-14 rounded-2xl"
                  />
                  <GameActionButton
                    label="Jump"
                    iconOnly
                    icon={<ArrowUp className="h-6 w-6" />}
                    onPress={triggerJump}
                    className="h-14 w-14 rounded-2xl"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Vehicle Utility Column — Icon-Only EXIT, Weapon, Wheelie, Descend */}
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="vehicle-exit-btn"
                    aria-label="Exit Vehicle"
                    title="Exit Vehicle (E)"
                    onClick={triggerToggleVehicle}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-amber-300/80 bg-[#0F172A] text-amber-300 shadow-lg active:scale-95 select-none"
                  >
                    <LogOut className="h-5 w-5" />
                  </button>
                  {canFireFromVehicle && (
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="vehicle-fire-btn"
                      aria-label={canDropAirMissiles ? 'Drop Missile' : isDrivingTank ? 'Fire Cannon' : 'Fire'}
                      title={canDropAirMissiles ? 'Drop Missile' : isDrivingTank ? 'Fire Cannon' : 'Fire'}
                      {...holdKey('fire')}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-rose-300 bg-rose-600 text-white shadow-lg active:scale-95 select-none touch-none"
                    >
                      {canDropAirMissiles || isDrivingTank ? (
                        <Rocket className="h-5 w-5" />
                      ) : (
                        <Crosshair className="h-5 w-5" />
                      )}
                    </button>
                  )}
                  {isDriver && isRidingBike && (
                    <GameActionButton
                      label="Wheelie"
                      iconOnly
                      variant="primary"
                      icon={<TrendingUp className="h-5 w-5" />}
                      onHoldChange={(held) => {
                        localInputRef.current.wheelie = held;
                      }}
                      className="h-11 w-11"
                    />
                  )}
                  {isDriver && isFlyingAir && (
                    <GameActionButton
                      label="Descend"
                      iconOnly
                      icon={<ArrowDown className="h-5 w-5" />}
                      onHoldChange={(held) => {
                        localInputRef.current.descend = held;
                      }}
                      className="h-11 w-11"
                    />
                  )}
                </div>

                {isDriver && (
                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Brake or Reverse"
                      title="Brake / Reverse"
                      {...holdKey('down')}
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-rose-400/75 bg-rose-600/85 text-white shadow-lg active:scale-95 select-none touch-none"
                    >
                      <ArrowDown className="h-6 w-6" />
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="openworld-nitro-btn"
                      aria-label={isFlyingAir ? 'Climb Up' : 'Nitro Turbo'}
                      title={isFlyingAir ? 'Climb Up' : '1-Tap Nitro Turbo'}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // Ignore
                        }
                        localInputRef.current.boost = true;
                        if (!isFlyingAir) {
                          nitroBurstUntilRef.current = performance.now() + 1800;
                          soundFx.playDash();
                        }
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
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-amber-300 bg-amber-500 text-slate-950 shadow-lg active:scale-95 select-none touch-none"
                    >
                      {isFlyingAir ? <ArrowUp className="h-6 w-6" /> : <Flame className="h-6 w-6" />}
                    </button>
                  </div>
                )}
              </div>

              {isDriver && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="gas-btn"
                  aria-label="Accelerate"
                  title="Accelerate"
                  {...holdKey('up')}
                  className="flex h-24 w-14 sm:w-16 items-center justify-center rounded-2xl border-2 border-emerald-300 bg-emerald-500 text-slate-950 shadow-xl active:scale-95 select-none touch-none"
                >
                  <ChevronsUp className="h-8 w-8" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </LandscapeGameShell>
  );
}
