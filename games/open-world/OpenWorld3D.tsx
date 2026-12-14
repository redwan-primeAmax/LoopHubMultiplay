'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bike,
  Bomb,
  Camera,
  Car,
  ChevronsDown,
  ChevronsUp,
  Crosshair,
  Flag,
  Flame,
  Footprints,
  Hand,
  Heart,
  Lightbulb,
  LogOut,
  Map as MapIcon,
  Megaphone,
  Music,
  Navigation,
  Phone,
  Plane,
  Rocket,
  RotateCw,
  Settings,
  Shield,
  ShieldAlert,
  Ship,
  ShoppingBag,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { soundFx } from '@/lib/audio/soundFx';
import { GameActionButton, JoystickVector, VirtualJoystick } from '@/components/VirtualGamepad';
import GameChatInbox from '@/components/GameChatInbox';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import {
  getSavedWorld,
  SavedOpenWorld,
  SavedWorldProp,
  saveWorldRecord,
  WorldPropKind,
} from '@/lib/storage/worldDb';
import {
  createContactShadow,
  createLabelSprite,
  createStudioRenderer,
} from '@/lib/three/sceneKit';
import {
  createProceduralHeroCharacter,
  ProceduralCharacterHandle,
} from './characterMesh';
import {
  createProceduralCreatureRig,
  ProceduralCreatureRig,
} from './creatureModels';
import {
  AVENUE_X,
  AVENUE_Z,
  RING_AVENUE_Z,
  buildOpenWorldFastDelta,
  createInitialOpenWorld,
  DINO_PARK_CENTER,
  generateCityLayout,
  getTerrainHeight,
  HILL_TUNNEL_POS,
  HOUSE2_POS,
  HOUSE3_POS,
  isInWaterZone,
  mergeOpenWorldFastDelta,
  MILITARY_BASE_CENTER,
  PETROL_PUMP_POS,
  RACE_START_POS,
  RAIL_STATION_POS,
  RAIL_TRACK_HALF,
  sampleTrainTransform,
  stepLocalOpenWorldMovement,
  stepOpenWorld,
  syncOpenWorldRoomPlayers,
  VILLAGE_CENTER,
  WATER_ZONE,
  WEAPON_STORE_POS,
} from './engine';
import { WEAPON_CATALOG } from './cheats';
import {
  BlockKind,
  CameraMode,
  ControlLayoutMode,
  GameModeId,
  GraphicsQuality,
  MegaRampCourseId,
  MissionType,
  OpenWorldCommand,
  OpenWorldFastDelta,
  OpenWorldInput,
  OpenWorldPlayer,
  OpenWorldSnapshot,
  OpenWorldVehicle,
  OutfitId,
  PlayerScaleMode,
  RgsPropKind,
  VehicleModState,
  WeaponId,
  WORLD_BORDER,
  WORLD_HALF_SIZE,
  WorldCreature,
} from './types';
import { VehicleAssetPool, VehicleMeshHandle } from './vehicleModels';
import {
  createAirportJetliner,
  createCityHospital,
  createConstructionCrane,
  createExplosivePropMesh,
  createGlooWallMesh,
  createHillsideRailwayTunnel,
  createIndianExpressTrain,
  createIndianSafehouse,
  createJetpackAttachment,
  createJurassicDinoParkGate,
  createLootChestMesh,
  createMilitaryBaseCompound,
  createPetrolPump,
  createRailwayStation,
  createRgsPropMesh,
  createStickyBombMesh,
  createVehicleShowroom,
  createVillaHouseMesh,
  createVillageCluster,
  createWaterfrontDock,
  createWeaponStoreMesh,
} from './worldLandmarks';
import {
  createAnimatedTvRig,
  createEnterableAirportComplex,
  createEnterablePoliceStation,
  createFreightTrainMesh,
  createGodzillaBossMesh,
  createVillaInteriorExtras,
  isInHouse1Pool,
} from './worldInteriors';
import {
  attachPoliceLightbarRig,
  createMissionCoinMesh,
  createSandboxBlockMesh,
  OpenWorldFxManager,
  updatePoliceLightbarRig,
} from './openWorldFx';
import PhoneCheatModal from './PhoneCheatModal';
import {
  ArsenalStoreModal,
  FullWorldMapModal,
  ModeHudOverlay,
  SettingsAndModeModal,
  TouchSteeringWheel,
  WeaponWheelModal,
} from './OpenWorldHudModals';

interface OpenWorld3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  seed: number;
  onExitToLobby: () => void;
}

const _seatWorld = new THREE.Vector3();
const _seatQuat = new THREE.Quaternion();
const _seatEuler = new THREE.Euler();
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _daySky = new THREE.Color(0xbae6fd);
const _nightSky = new THREE.Color(0x090f1f);
const _currentSky = new THREE.Color(0xbae6fd);
const _dayHemiSky = new THREE.Color(0xf0f9ff);
const _nightHemiSky = new THREE.Color(0x1e293b);
const _daySunColor = new THREE.Color(0xfffdf2);
const _nightSunColor = new THREE.Color(0x60a5fa);
const _horrorSky = new THREE.Color(0x3b0712);

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function isTwoWheelerCategory(cat: OpenWorldVehicle['category']): boolean {
  return cat === 'superbike' || cat === 'cruiser' || cat === 'scooter' || cat === 'cycle';
}

function isAirCategory(cat: OpenWorldVehicle['category']): boolean {
  return cat === 'helicopter' || cat === 'plane' || cat === 'ufo' || cat === 'balloon';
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
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneBadgeCount, setPhoneBadgeCount] = useState(0);
  const [storeOpen, setStoreOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [weaponWheelOpen, setWeaponWheelOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>(0);
  const [aimActive, setAimActive] = useState(false);
  const [hitMarkerActive, setHitMarkerActive] = useState(false);
  const [recoilBloom, setRecoilBloom] = useState(false);
  const [nitroPct, setNitroPct] = useState(100);
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>('medium');
  const [cameraSensitivity, setCameraSensitivity] = useState(1.0);
  const [controlLayout, setControlLayout] = useState<ControlLayoutMode>('buttons');
  const [sfxVolume, setSfxVolume] = useState(1.0);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  const cameraModeRef = useRef<CameraMode>(0);
  const phoneOpenRef = useRef(false);
  const aimActiveRef = useRef(false);
  const camSensitivityRef = useRef(1.0);
  const graphicsQualityRef = useRef<GraphicsQuality>('medium');
  const controlLayoutRef = useRef<ControlLayoutMode>('buttons');
  const showNamesRef = useRef(controller.getShowPlayerNames());
  const nitroPctRef = useRef(100);
  const lastSeenHitIdRef = useRef(0);
  const lastRemoteSnapAtRef = useRef(0);
  const recoilKickRef = useRef(0);
  const muzzleFlashUntilRef = useRef(0);
  const seenProjIdsRef = useRef<Set<number>>(new Set());
  const seenExpIdsRef = useRef<Set<number>>(new Set());
  const lastTrainHornSeenRef = useRef(0);
  const lastSirenAtRef = useRef(0);
  const hitMarkerTimerRef = useRef<number | null>(null);
  const recoilBloomTimerRef = useRef<number | null>(null);
  const tiltTurnRef = useRef(0);
  const wheelTurnRef = useRef(0);
  const dronePosRef = useRef<{ x: number; y: number; z: number; initialized: boolean }>({
    x: 0,
    y: 12,
    z: 18,
    initialized: false,
  });

  useEffect(() => {
    cameraModeRef.current = cameraMode;
    if (cameraMode === 3) {
      const p = worldRef.current.players.find((pl) => pl.id === localPlayerId);
      dronePosRef.current = {
        x: p?.x ?? 0,
        y: Math.max(8, (p?.y ?? 0) + 7),
        z: p?.z ?? 18,
        initialized: true,
      };
    } else {
      dronePosRef.current.initialized = false;
    }
  }, [cameraMode, localPlayerId]);

  useEffect(() => {
    phoneOpenRef.current = phoneOpen;
  }, [phoneOpen]);

  useEffect(() => {
    camSensitivityRef.current = cameraSensitivity;
  }, [cameraSensitivity]);

  useEffect(() => {
    graphicsQualityRef.current = graphicsQuality;
  }, [graphicsQuality]);

  useEffect(() => {
    controlLayoutRef.current = controlLayout;
  }, [controlLayout]);

  useEffect(() => {
    soundFx.volume = sfxVolume;
  }, [sfxVolume]);

  // Device Orientation Gyro listener when controlLayout === 'tilt'
  useEffect(() => {
    if (controlLayout !== 'tilt' || typeof window === 'undefined') {
      tiltTurnRef.current = 0;
      return;
    }
    const onOrientation = (ev: DeviceOrientationEvent) => {
      const tiltVal = typeof ev.beta === 'number' && window.innerWidth > window.innerHeight ? ev.beta : ev.gamma ?? 0;
      const norm = Math.max(-1, Math.min(1, tiltVal / 28));
      tiltTurnRef.current = Math.abs(norm) < 0.08 ? 0 : norm;
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      tiltTurnRef.current = 0;
    };
  }, [controlLayout]);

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
  const savedWorldRef = useRef<SavedOpenWorld | null>(null);
  const worldHydratedRef = useRef(false);
  const lastSavedWorldSigRef = useRef('');

  const camYawRef = useRef<number>(Math.PI);
  const camPitchRef = useRef<number>(0.24);
  const camDraggingRef = useRef<{
    active: boolean;
    pointerId: number | null;
    lastX: number;
    lastY: number;
    lastDragTime: number;
  }>({
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    lastDragTime: 0,
  });

  const inVehicleRef = useRef(false);
  const isMountedCreatureRef = useRef(false);
  const isFlyingAirRef = useRef(false);
  const nitroBurstUntilRef = useRef(0);
  const smoothSteerRef = useRef(0);
  const joystickRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const turretJoystickRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const localInputRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
    descend: false,
    wheelie: false,
    handbrake: false,
    fire: false,
    aimHold: false,
    jumpQueued: false,
    localJumpQueued: false,
    punchQueued: false,
    throwGrenadeQueued: false,
    deployGlooQueued: false,
    toggleVehicleQueued: false,
    toggleHeadlightsQueued: false,
    emoteDanceQueued: false,
  });

  const me = snapshot.players.find((p) => p.id === localPlayerId) || snapshot.players[0];
  const currentVehicle = me?.vehicleId
    ? snapshot.vehicles.find((v) => v.id === me.vehicleId) || null
    : null;
  const mountedCreature = me?.mountCreatureId
    ? snapshot.creatures.find((c) => c.id === me.mountCreatureId) || null
    : null;
  const inVehicle = Boolean(currentVehicle);
  const inControlMount = Boolean(currentVehicle || mountedCreature);
  const isDriver = Boolean(currentVehicle && currentVehicle.driverId === localPlayerId);
  const occCount = currentVehicle
    ? (currentVehicle.driverId ? 1 : 0) + (currentVehicle.passengerIds?.length ?? 0)
    : 0;
  const canFireFromVehicle = Boolean(
    (currentVehicle && (occCount <= 1 ? isDriver : !isDriver)) ||
      mountedCreature?.kind === 'dragon'
  );
  const isRidingBike = Boolean(currentVehicle && isTwoWheelerCategory(currentVehicle.category));
  const isFlyingAir = Boolean(
    (currentVehicle && isAirCategory(currentVehicle.category)) || mountedCreature?.canFly
  );
  const isDrivingHeli = Boolean(
    (isDriver && (currentVehicle?.category === 'helicopter' || currentVehicle?.category === 'ufo' || currentVehicle?.category === 'balloon')) ||
      mountedCreature?.canFly
  );
  const isDrivingTank = Boolean(currentVehicle?.category === 'tank' && canFireFromVehicle);
  const canDropAirMissiles = Boolean(
    (currentVehicle?.canDropMissiles && isFlyingAir && canFireFromVehicle) ||
      mountedCreature?.kind === 'dragon'
  );
  const isJetpackMode = !inVehicle && !mountedCreature && Boolean(me?.hasJetpack);

  useEffect(() => {
    aimActiveRef.current = aimActive && !inVehicle && !mountedCreature;
    isFlyingAirRef.current = isFlyingAir;
    isMountedCreatureRef.current = Boolean(mountedCreature);
  }, [aimActive, inVehicle, isFlyingAir, mountedCreature]);

  useEffect(() => {
    inVehicleRef.current = inControlMount;
    joystickRef.current = { x: 0, y: 0 };
    turretJoystickRef.current = { x: 0, y: 0 };
    smoothSteerRef.current = 0;
    wheelTurnRef.current = 0;
    localInputRef.current.up = false;
    localInputRef.current.down = false;
    localInputRef.current.left = false;
    localInputRef.current.right = false;
    localInputRef.current.boost = false;
    localInputRef.current.descend = false;
    localInputRef.current.wheelie = false;
    localInputRef.current.handbrake = false;
    localInputRef.current.fire = false;
    const p = worldRef.current.players.find((pl) => pl.id === localPlayerId);
    if (p) camYawRef.current = p.rotY;
  }, [inControlMount, localPlayerId]);

  const lastToggleVehAtRef = useRef(0);
  const flushReliableInputRef = useRef<(() => void) | null>(null);

  const triggerToggleVehicle = useCallback(() => {
    const now = performance.now();
    if (now - lastToggleVehAtRef.current < 220) return;
    lastToggleVehAtRef.current = now;
    joystickRef.current = { x: 0, y: 0 };
    turretJoystickRef.current = { x: 0, y: 0 };
    localInputRef.current.down = false;
    localInputRef.current.left = false;
    localInputRef.current.right = false;
    localInputRef.current.toggleVehicleQueued = true;
    setAimActive(false);
    soundFx.playDash();
    flushReliableInputRef.current?.();
  }, []);

  const triggerJump = useCallback(() => {
    localInputRef.current.jumpQueued = true;
    localInputRef.current.localJumpQueued = true;
    soundFx.playJump();
  }, []);

  const triggerPunch = useCallback(() => {
    localInputRef.current.punchQueued = true;
    soundFx.playDash();
    flushReliableInputRef.current?.();
  }, []);

  const triggerThrowGrenade = useCallback(() => {
    localInputRef.current.throwGrenadeQueued = true;
    soundFx.playDash();
    flushReliableInputRef.current?.();
  }, []);

  const triggerDeployGloo = useCallback(() => {
    localInputRef.current.deployGlooQueued = true;
    soundFx.playOrb();
    flushReliableInputRef.current?.();
  }, []);

  const triggerEmoteDance = useCallback(() => {
    localInputRef.current.emoteDanceQueued = true;
    soundFx.playOrb();
    flushReliableInputRef.current?.();
  }, []);

  const triggerToggleHeadlights = useCallback(() => {
    localInputRef.current.toggleHeadlightsQueued = true;
    soundFx.playKeypadBeep(5);
    flushReliableInputRef.current?.();
  }, []);

  const triggerHorn = useCallback(() => {
    const p = worldRef.current.players.find((pl) => pl.id === localPlayerId);
    const veh = p?.vehicleId ? worldRef.current.vehicles.find((v) => v.id === p.vehicleId) : null;
    if (veh?.category === 'police') {
      soundFx.playPoliceSiren();
    } else {
      soundFx.playHorn();
    }
    const style =
      veh?.category === 'tank' || veh?.category === 'truck'
        ? 'truck'
        : veh && isTwoWheelerCategory(veh.category)
        ? 'bike'
        : 'car';
    controller.broadcastHorn(p?.x ?? 0, p?.z ?? 0, style);
  }, [controller, localPlayerId]);

  const queueCommand = useCallback((kind: OpenWorldCommand['kind'], value: string) => {
    localCmdSeqRef.current += 1;
    pendingCommandRef.current = {
      kind,
      value,
      seq: localCmdSeqRef.current,
    };
    if (kind !== 'weapon' && kind !== 'hydrate_world') soundFx.playCheatSuccess();
    flushReliableInputRef.current?.();
  }, []);

  useEffect(() => {
    const unsubNames = controller.subscribeShowPlayerNames((vis) => {
      showNamesRef.current = vis;
    });
    const unsubHorn = controller.subscribeHorn((horn) => {
      if (horn.playerId !== localPlayerId) {
        soundFx.playHorn();
      }
    });
    return () => {
      unsubNames();
      unsubHorn();
    };
  }, [controller, localPlayerId]);

  const persistCurrentWorld = useCallback(
    async (explicitSnapshot?: OpenWorldSnapshot) => {
      const worldId = room.settings?.openWorldId;
      if (!worldId) return;
      const snap = explicitSnapshot ?? worldRef.current;
      const base = savedWorldRef.current;
      const savedProps: SavedWorldProp[] = snap.rgsProps.map((pr) => ({
        id: `prop_${pr.id}`,
        kind: (pr.kind === 'boostpad' ? 'boost_pad' : pr.kind) as WorldPropKind,
        code: pr.kind,
        x: pr.x,
        z: pr.z,
        yaw: pr.rotY,
        color: pr.color,
      }));
      const record: SavedOpenWorld = {
        id: worldId,
        name: base?.name || room.settings?.openWorldName || 'Dhaka World',
        seed: base?.seed ?? seed,
        timeMode: snap.modifiers.nightMode ? 'night' : 'day',
        houseColor: snap.modifiers.houseColor,
        phoneColor: snap.modifiers.phoneColor,
        createdAt: base?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        dynamicRamps: snap.dynamicRamps.map((r) => ({
          id: `ramp_${r.id}`,
          x: r.x,
          z: r.z,
          yaw: r.rotY,
        })),
        props: savedProps,
        blocks: (snap.blocks ?? []).map((bk) => ({
          kind: bk.kind,
          x: bk.x,
          y: bk.y,
          z: bk.z,
        })),
      };
      savedWorldRef.current = record;
      await saveWorldRecord(record);
    },
    [room.settings?.openWorldId, room.settings?.openWorldName, seed]
  );

  const reloadWorldFromDb = useCallback(async () => {
    const worldId = room.settings?.openWorldId;
    if (!worldId) return;
    const rec = await getSavedWorld(worldId);
    if (!rec) return;
    savedWorldRef.current = rec;
    queueCommand(
      'hydrate_world',
      JSON.stringify({
        timeMode: rec.timeMode,
        houseColor: rec.houseColor,
        phoneColor: rec.phoneColor,
        ramps: rec.dynamicRamps,
        props: rec.props,
        blocks: rec.blocks ?? [],
      })
    );
  }, [queueCommand, room.settings?.openWorldId]);

  // IndexedDB World Hydration & Auto-Persistence
  useEffect(() => {
    const worldId = room.settings?.openWorldId;
    if (!isHost || !worldId) return;
    let active = true;
    getSavedWorld(worldId).then((rec) => {
      if (!active) return;
      if (rec) {
        savedWorldRef.current = rec;
        const rampSig = rec.dynamicRamps.map((r) => `${r.x.toFixed(1)},${r.z.toFixed(1)},${r.yaw.toFixed(2)}`).join(';');
        const propSig = rec.props.map((pr) => `${pr.kind}:${pr.x.toFixed(1)},${pr.z.toFixed(1)},${pr.yaw.toFixed(2)}`).join(';');
        const blkSig = (rec.blocks ?? []).map((b) => `${b.kind}:${b.x},${b.y},${b.z}`).join(';');
        lastSavedWorldSigRef.current = `${rec.timeMode === 'night' ? 1 : 0}|${rec.houseColor || ''}|${rec.phoneColor || ''}|${rampSig}|${propSig}|${blkSig}`;
        queueCommand(
          'hydrate_world',
          JSON.stringify({
            timeMode: rec.timeMode,
            houseColor: rec.houseColor,
            phoneColor: rec.phoneColor,
            ramps: rec.dynamicRamps,
            props: rec.props,
            blocks: rec.blocks ?? [],
          })
        );
      }
      worldHydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, [isHost, room.settings?.openWorldId, queueCommand]);

  useEffect(() => {
    const worldId = room.settings?.openWorldId;
    if (!isHost || !worldId || !worldHydratedRef.current) return;
    const rampSig = snapshot.dynamicRamps
      .map((r) => `${r.x.toFixed(1)},${r.z.toFixed(1)},${r.rotY.toFixed(2)}`)
      .join(';');
    const propSig = snapshot.rgsProps
      .map((pr) => `${pr.kind === 'boostpad' ? 'boost_pad' : pr.kind}:${pr.x.toFixed(1)},${pr.z.toFixed(1)},${pr.rotY.toFixed(2)}`)
      .join(';');
    const blkSig = (snapshot.blocks ?? []).map((b) => `${b.kind}:${b.x},${b.y},${b.z}`).join(';');
    const sig = `${snapshot.modifiers.nightMode ? 1 : 0}|${snapshot.modifiers.houseColor}|${snapshot.modifiers.phoneColor}|${rampSig}|${propSig}|${blkSig}`;
    if (sig === lastSavedWorldSigRef.current) return;
    lastSavedWorldSigRef.current = sig;

    const timer = window.setTimeout(() => {
      void persistCurrentWorld(snapshot);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [
    isHost,
    room.settings?.openWorldId,
    snapshot,
    persistCurrentWorld,
  ]);

  useEffect(() => {
    const t = snapshot.lastToast;
    if (t && t.id !== lastSeenToastIdRef.current) {
      lastSeenToastIdRef.current = t.id;
      const line = t.byName ? `${t.byName}: ${t.text}` : t.text;
      controller.pushActivityLog(line, '#A7F3D0');
      if (!phoneOpenRef.current) {
        setPhoneBadgeCount((c) => Math.min(9, c + 1));
      }
    }
  }, [snapshot.lastToast, controller]);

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

  useEffect(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  // Keyboard Listeners (WASD, Arrows, Space, Shift, Q, C, E, G, H, P, 1-8)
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
      localInputRef.current.handbrake = false;
      localInputRef.current.fire = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const key = e.key.toLowerCase();

      if (e.code === 'KeyP' || key === 'p') {
        e.preventDefault();
        if (!e.repeat) {
          setPhoneOpen((v) => !v);
          setPhoneBadgeCount(0);
        }
        return;
      }
      if (e.code === 'KeyM' || key === 'm') {
        e.preventDefault();
        if (!e.repeat) setMapOpen((v) => !v);
        return;
      }

      if (phoneOpenRef.current && (e.key >= '0' && e.key <= '9')) return;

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
        if (!e.repeat && inVehicleRef.current && !isFlyingAirRef.current) {
          nitroBurstUntilRef.current = performance.now() + 1800;
        }
      } else if (e.code === 'Space' || key === ' ') {
        e.preventDefault();
        if (inVehicleRef.current && !isFlyingAirRef.current && !isMountedCreatureRef.current) {
          localInputRef.current.handbrake = true;
        } else {
          if (!e.repeat) {
            localInputRef.current.jumpQueued = true;
            localInputRef.current.localJumpQueued = true;
          }
          localInputRef.current.boost = true;
        }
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
      } else if (e.code === 'KeyL' || key === 'l') {
        e.preventDefault();
        if (!e.repeat && inVehicleRef.current) triggerToggleHeadlights();
      } else if (e.code === 'KeyE' || e.code === 'KeyF' || key === 'e' || key === 'f') {
        e.preventDefault();
        if (!e.repeat) triggerToggleVehicle();
      } else if (e.code === 'KeyH' || key === 'h') {
        e.preventDefault();
        if (!e.repeat) triggerHorn();
      } else if (e.code === 'KeyC' || key === 'c') {
        e.preventDefault();
        if (!e.repeat) setCameraMode((m) => ((m + 1) % 4) as CameraMode);
      } else if (e.key === '1') {
        queueCommand('weapon', 'fists');
      } else if (e.key === '2') {
        queueCommand('weapon', 'pistol');
      } else if (e.key === '3') {
        queueCommand('weapon', 'shotgun');
      } else if (e.key === '4') {
        queueCommand('weapon', 'ak47');
      } else if (e.key === '5') {
        queueCommand('weapon', 'sniper');
      } else if (e.key === '6') {
        queueCommand('weapon', 'minigun');
      } else if (e.key === '7') {
        queueCommand('weapon', 'rpg');
      } else if (e.key === '8') {
        queueCommand('weapon', 'stickybomb');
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
        localInputRef.current.handbrake = false;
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
  }, [queueCommand, triggerHorn, triggerToggleHeadlights, triggerToggleVehicle]);

  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameInput: (playerId, payload) => {
        if (!isHost) return;
        const inc = payload as OpenWorldInput;
        const prev = inputsMapRef.current.get(playerId);
        inputsMapRef.current.set(playerId, {
          forward: inc.forward,
          turn: inc.turn,
          turretTurn: inc.turretTurn,
          cameraYaw: inc.cameraYaw,
          cameraPitch: inc.cameraPitch,
          aiming: inc.aiming,
          boost: inc.boost,
          descend: inc.descend,
          wheelie: inc.wheelie,
          handbrake: inc.handbrake,
          fire: inc.fire,
          jump: Boolean(prev?.jump || inc.jump),
          punch: Boolean(prev?.punch || inc.punch),
          throwGrenade: Boolean(prev?.throwGrenade || inc.throwGrenade),
          deployGloo: Boolean(prev?.deployGloo || inc.deployGloo),
          toggleVehicle: Boolean(prev?.toggleVehicle || inc.toggleVehicle),
          toggleHeadlights: Boolean(prev?.toggleHeadlights || inc.toggleHeadlights),
          emoteDance: Boolean(prev?.emoteDance || inc.emoteDance),
          startRace: Boolean(prev?.startRace || inc.startRace),
          command: inc.command ?? prev?.command,
          clientPose: inc.clientPose ?? prev?.clientPose,
        });
      },
      onGameState: (_tick, payload) => {
        if (isHost) return;
        if (!payload || typeof payload !== 'object') return;
        const maybeDelta = payload as OpenWorldFastDelta | OpenWorldSnapshot;
        if (maybeDelta.__full === false) {
          const curElapsed = remoteTargetRef.current.elapsedMs;
          if (maybeDelta.t < curElapsed && curElapsed - maybeDelta.t < 4000) {
            return;
          }
          remoteTargetRef.current = mergeOpenWorldFastDelta(remoteTargetRef.current, maybeDelta);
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

  const sampleAnalogControls = useCallback((consumeLocalJump: boolean): OpenWorldInput => {
    const li = localInputRef.current;
    // Freeze player/vehicle movement while piloting Free-Fly Drone Camera (mode 3)
    if (cameraModeRef.current === 3) {
      if (consumeLocalJump) li.localJumpQueued = false;
      return {
        forward: 0,
        turn: 0,
        cameraYaw: camYawRef.current,
        cameraPitch: camPitchRef.current,
      };
    }

    const driving = inVehicleRef.current;
    const joy = driving ? { x: 0, y: 0 } : joystickRef.current;
    const keyForward = (li.up ? 1 : 0) - (li.down ? 1 : 0);
    const extraSteer =
      controlLayoutRef.current === 'wheel'
        ? wheelTurnRef.current
        : controlLayoutRef.current === 'tilt'
        ? tiltTurnRef.current
        : 0;
    const keyTurn = Math.max(-1, Math.min(1, (li.right ? 1 : 0) - (li.left ? 1 : 0) + extraSteer));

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

    const onFoot = !driving;
    const joyMag = Math.hypot(joy.x, joy.y);
    const outerRingSprint = onFoot && joyMag > 0.85;
    const burstActive = driving && !isFlyingAirRef.current && performance.now() < nitroBurstUntilRef.current;
    const nitroAvailable = onFoot || nitroPctRef.current > 0.5;
    const boostActive =
      (li.boost || burstActive || outerRingSprint) &&
      (onFoot || isFlyingAirRef.current || nitroAvailable);
    const rawForward = Math.max(-1, Math.min(1, keyForward + joy.y));
    const forward =
      driving && burstActive && nitroAvailable && !li.down ? Math.max(1, rawForward) : rawForward;
    const turn = driving
      ? Math.max(-1, Math.min(1, smoothSteerRef.current))
      : Math.max(-1, Math.min(1, keyTurn + joy.x));

    const localJump = consumeLocalJump ? li.localJumpQueued : false;
    if (consumeLocalJump) li.localJumpQueued = false;

    return {
      forward,
      turn,
      turretTurn: turretJoystickRef.current.x,
      cameraYaw: camYawRef.current,
      cameraPitch: camPitchRef.current,
      aiming: aimActiveRef.current || li.aimHold,
      boost: boostActive,
      descend: li.descend,
      wheelie: li.wheelie,
      handbrake: li.handbrake,
      fire: li.fire,
      jump: localJump,
    };
  }, []);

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
            turretYaw: drivenVeh.turretYaw,
            vehicleId: drivenVeh.id,
          };
        } else if (!localP.vehicleId && !localP.mountCreatureId) {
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
      punch: li.punchQueued,
      throwGrenade: li.throwGrenadeQueued,
      deployGloo: li.deployGlooQueued,
      toggleVehicle: li.toggleVehicleQueued,
      toggleHeadlights: li.toggleHeadlightsQueued,
      emoteDance: li.emoteDanceQueued,
      command: pendingCommandRef.current ?? undefined,
      clientPose,
    };
    li.jumpQueued = false;
    li.punchQueued = false;
    li.throwGrenadeQueued = false;
    li.deployGlooQueued = false;
    li.toggleVehicleQueued = false;
    li.toggleHeadlightsQueued = false;
    li.emoteDanceQueued = false;
    pendingCommandRef.current = null;
    return payload;
  }, [isHost, localPlayerId, sampleAnalogControls]);

  useEffect(() => {
    flushReliableInputRef.current = () => {
      if (!isHost) {
        controller.sendGameInput(buildLocalInputPayload(), { forceReliable: true });
      }
    };
    if (isHost) return;
    let active = true;
    let timer = 0;
    const tickSend = () => {
      if (!active) return;
      controller.sendGameInput(buildLocalInputPayload());
      timer = window.setTimeout(tickSend, Math.max(25, controller.getRecommendedSyncIntervalMs()));
    };
    timer = window.setTimeout(tickSend, Math.max(25, controller.getRecommendedSyncIntervalMs()));
    return () => {
      active = false;
      window.clearTimeout(timer);
      flushReliableInputRef.current = null;
    };
  }, [buildLocalInputPayload, controller, isHost]);

  // === PURE THREE.JS 3-ZONE OPEN WORLD RENDERER & SIMULATION LOOP ===
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const layout = generateCityLayout(seed);
    let disposed = false;
    const scene = new THREE.Scene();
    scene.background = _daySky.clone();
    const fog = new THREE.Fog(0xdbeafe, 130, 420);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.22,
      460
    );

    let studio: ReturnType<typeof createStudioRenderer>;
    try {
      studio = createStudioRenderer(container, scene, {
        onContextLost: () => {
          if (!disposed) setWebglError('WebGL context lost — tap Retry to restore 3D graphics.');
        },
        onContextRestored: () => {
          if (!disposed) setWebglError(null);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start 3D WebGL renderer.';
      queueMicrotask(() => {
        if (!disposed) setWebglError(msg);
      });
      return;
    }
    studio.renderer.toneMappingExposure = 1.18;
    studio.renderer.shadowMap.enabled = !studio.isSoftwareGl && graphicsQualityRef.current !== 'low';
    studio.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x65a30d, 1.35);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffdf2, 1.85);
    sun.position.set(75, 115, 60);
    sun.castShadow = !studio.isSoftwareGl && graphicsQualityRef.current !== 'low';
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 260;
    sun.shadow.camera.left = -58;
    sun.shadow.camera.right = 58;
    sun.shadow.camera.top = 58;
    sun.shadow.camera.bottom = -58;
    sun.shadow.bias = -0.0006;
    scene.add(sun, sun.target);

    const applyGraphicsQuality = (q: GraphicsQuality) => {
      const baseDpr = window.devicePixelRatio || 1;
      if (!studio.isSoftwareGl) {
        const cap = q === 'low' ? 0.85 : q === 'high' ? 1.85 : 1.35;
        studio.renderer.setPixelRatio(Math.min(baseDpr, cap));
      }
      const useShadows = !studio.isSoftwareGl && q !== 'low';
      studio.renderer.shadowMap.enabled = useShadows;
      sun.castShadow = useShadows;
      fog.near = q === 'low' ? 85 : q === 'high' ? 160 : 130;
      fog.far = q === 'low' ? 250 : q === 'high' ? 460 : 420;
    };
    applyGraphicsQuality(graphicsQualityRef.current);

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

    // 0. Atmospheric Gradient SkyDome, Sun/Moon & Drifting Clouds
    const skyUniforms = {
      uTopColor: { value: new THREE.Color(0x0ea5e9) },
      uHorizonColor: { value: new THREE.Color(0xe0f2fe) },
    };
    const skyDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(430, 24, 16)),
      trackMat(
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          uniforms: skyUniforms,
          vertexShader: `
            varying vec3 vWorldPos;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = position;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform vec3 uTopColor;
            uniform vec3 uHorizonColor;
            varying vec3 vWorldPos;
            void main() {
              float h = normalize(vWorldPos).y;
              float t = pow(max(0.0, h), 0.55);
              gl_FragColor = vec4(mix(uHorizonColor, uTopColor, t), 1.0);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }
          `,
        })
      )
    );
    scene.add(skyDome);

    const celestialMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
    );
    const celestialDisc = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(14, 24)),
      celestialMat
    );
    celestialDisc.position.set(160, 210, -240);
    celestialDisc.lookAt(0, 0, 0);
    scene.add(celestialDisc);

    const cloudMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.78,
        fog: false,
      })
    );
    const cloudGroup = new THREE.Group();
    const cloudGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    for (let i = 0; i < 12; i++) {
      const c = new THREE.Group();
      const ang = (i / 12) * Math.PI * 2;
      const rad = 120 + (i % 3) * 55;
      c.position.set(Math.cos(ang) * rad, 85 + (i % 4) * 14, Math.sin(ang) * rad);
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(cloudGeo, cloudMat);
        puff.position.set((p - 1) * 7, p === 1 ? 1.8 : 0, (p % 2) * 2.5);
        puff.scale.set(12 + (p === 1 ? 5 : 0), 3.4 + (p === 1 ? 1.8 : 0), 8);
        c.add(puff);
      }
      cloudGroup.add(c);
    }
    scene.add(cloudGroup);

    // 1. Extended 3-Zone Grassland Terrain (1040x1040) with Smooth 512px Texture
    const maxAniso = Math.min(4, studio.renderer.capabilities.getMaxAnisotropy());
    const grassCanvas = document.createElement('canvas');
    grassCanvas.width = 512;
    grassCanvas.height = 512;
    const gctx = grassCanvas.getContext('2d');
    if (gctx) {
      gctx.fillStyle = '#4f9448';
      gctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 140; i++) {
        const x = (i * 197) % 512;
        const y = (i * 313) % 512;
        const r = 18 + (i % 24);
        const grad = gctx.createRadialGradient(x, y, 2, x, y, r);
        grad.addColorStop(0, i % 2 === 0 ? 'rgba(116,184,96,0.28)' : 'rgba(61,122,58,0.24)');
        grad.addColorStop(1, 'rgba(79,148,72,0)');
        gctx.fillStyle = grad;
        gctx.beginPath();
        gctx.arc(x, y, r, 0, Math.PI * 2);
        gctx.fill();
      }
      for (let i = 0; i < 3200; i++) {
        const x = (i * 137) % 512;
        const y = (i * 263) % 512;
        gctx.fillStyle = i % 2 === 0 ? 'rgba(138,205,112,0.16)' : 'rgba(50,98,46,0.14)';
        gctx.fillRect(x, y, 1, 2);
      }
    }
    const grassTex = new THREE.CanvasTexture(grassCanvas);
    grassTex.colorSpace = THREE.SRGBColorSpace;
    grassTex.wrapS = THREE.RepeatWrapping;
    grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(64, 64);
    grassTex.anisotropy = maxAniso;
    ownedTex.push(grassTex);

    const grassGeo = trackGeo(new THREE.PlaneGeometry(1040, 1040, 128, 128));
    const grassPos = grassGeo.attributes.position;
    for (let i = 0; i < grassPos.count; i++) {
      const wx = grassPos.getX(i);
      const wz = -grassPos.getY(i);
      grassPos.setZ(i, getTerrainHeight(wx, wz));
    }
    grassPos.needsUpdate = true;
    grassGeo.computeVertexNormals();
    const grass = new THREE.Mesh(
      grassGeo,
      trackMat(new THREE.MeshLambertMaterial({ map: grassTex }))
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    scene.add(grass);

    // 2. South Waterfront River & Sandy Beach (WATER_ZONE)
    const sandW = WATER_ZONE.maxX - WATER_ZONE.minX + 18;
    const sandD = WATER_ZONE.maxZ - WATER_ZONE.minZ + 18;
    const beach = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(sandW, sandD)),
      trackMat(new THREE.MeshLambertMaterial({ color: 0xfde68a }))
    );
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(
      (WATER_ZONE.minX + WATER_ZONE.maxX) / 2,
      0.02,
      (WATER_ZONE.minZ + WATER_ZONE.maxZ) / 2
    );
    const waterW = WATER_ZONE.maxX - WATER_ZONE.minX;
    const waterD = WATER_ZONE.maxZ - WATER_ZONE.minZ;
    const riverWaterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.2,
        roughness: 0.16,
        metalness: 0.25,
      })
    );
    const riverWater = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(waterW, waterD)),
      riverWaterMat
    );
    riverWater.rotation.x = -Math.PI / 2;
    riverWater.position.set(
      (WATER_ZONE.minX + WATER_ZONE.maxX) / 2,
      0.06,
      (WATER_ZONE.minZ + WATER_ZONE.maxZ) / 2
    );
    scene.add(beach, riverWater);

    // 3. Textured Asphalt Road Network across City 1, City 2 & City 3
    const asphaltCanvas = document.createElement('canvas');
    asphaltCanvas.width = 512;
    asphaltCanvas.height = 512;
    const actx = asphaltCanvas.getContext('2d');
    if (actx) {
      actx.fillStyle = '#333d4b';
      actx.fillRect(0, 0, 512, 512);
      // Concrete curbs & crisp white shoulder stripes
      actx.fillStyle = '#94a3b8';
      actx.fillRect(0, 0, 16, 512);
      actx.fillRect(496, 0, 16, 512);
      actx.fillStyle = '#e2e8f0';
      actx.fillRect(20, 0, 8, 512);
      actx.fillRect(484, 0, 8, 512);
      for (let i = 0; i < 1800; i++) {
        actx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
        actx.fillRect(32 + ((i * 173) % 448), (i * 251) % 512, 3, 3);
      }
    }
    const asphaltTex = new THREE.CanvasTexture(asphaltCanvas);
    asphaltTex.colorSpace = THREE.SRGBColorSpace;
    asphaltTex.wrapS = THREE.RepeatWrapping;
    asphaltTex.wrapT = THREE.RepeatWrapping;
    asphaltTex.repeat.set(1, 26);
    asphaltTex.anisotropy = maxAniso;
    ownedTex.push(asphaltTex);

    const roadMat = trackMat(new THREE.MeshLambertMaterial({ map: asphaltTex }));
    const tarmacMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    const stuntPadMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x334155 }));

    for (const rx of AVENUE_X) {
      if (rx === 0) {
        // IBD3D House Front: driveway opens onto left-right main highway (z = 21); north road connects behind to ring & station; ahead is open playground!
        const roadN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.5, 0.05, 129)), roadMat);
        roadN.position.set(0, 0.025, -85.5);
        roadN.receiveShadow = true;
        const driveway = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(14, 0.04, 19)),
          trackMat(new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }))
        );
        driveway.position.set(0, 0.02, 10.5);
        driveway.receiveShadow = true;
        scene.add(roadN, driveway);
      } else {
        const road = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.5, 0.05, 307)), roadMat);
        road.position.set(rx, 0.025, 0);
        road.receiveShadow = true;
        scene.add(road);
      }
    }
    for (const rz of AVENUE_Z) {
      if (RING_AVENUE_Z.includes(rz)) {
        // Full-width perimeter & central connecting highways linking West City & East City
        const road = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(307, 0.064, 12.5)), roadMat);
        road.position.set(0, 0.032, rz);
        road.receiveShadow = true;
        scene.add(road);
      } else {
        // West City (City 1) & East City (City 2) cross streets, keeping center playground open
        const roadWest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(97, 0.064, 12.5)), roadMat);
        roadWest.position.set(-105, 0.032, rz);
        roadWest.receiveShadow = true;
        const roadEast = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(97, 0.064, 12.5)), roadMat);
        roadEast.position.set(105, 0.032, rz);
        roadEast.receiveShadow = true;
        scene.add(roadWest, roadEast);
      }
    }
    // Connector avenues to Airport West Entrance & Railway Station Forecourt
    const connectorNorth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.5, 0.05, 86)), roadMat);
    connectorNorth.position.set(0, 0.025, -184);
    connectorNorth.receiveShadow = true;
    const connectorEast = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(20, 0.064, 12.5)), roadMat);
    connectorEast.position.set(158, 0.032, -21);
    connectorEast.receiveShadow = true;
    scene.add(connectorNorth, connectorEast);

    // Safehouse Front Open Playground / Football Pitch (x = -43..43, z = 32..84)
    const pitchGroup = new THREE.Group();
    const pitchTurf = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(86, 52)),
      trackMat(new THREE.MeshLambertMaterial({ color: 0x3b8c3b }))
    );
    pitchTurf.rotation.x = -Math.PI / 2;
    pitchTurf.position.set(0, 0.022, 58);
    pitchTurf.receiveShadow = true;
    pitchGroup.add(pitchTurf);
    const pitchStripeMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x4ca64c }));
    for (let s = -36; s <= 36; s += 14.4) {
      const stripe = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.2, 52)), pitchStripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(s, 0.028, 58);
      pitchGroup.add(stripe);
    }
    const lineMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    const addLine = (lx: number, lz: number, lw: number, ld: number) => {
      const ln = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(lw, 0.015, ld)), lineMat);
      ln.position.set(lx, 0.034, lz);
      pitchGroup.add(ln);
    };
    addLine(0, 34, 80, 0.35);
    addLine(0, 82, 80, 0.35);
    addLine(-40, 58, 0.35, 48);
    addLine(40, 58, 0.35, 48);
    addLine(0, 58, 80, 0.3);
    const centerRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(6.8, 7.15, 36)), lineMat);
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.set(0, 0.035, 58);
    pitchGroup.add(centerRing);
    // Two White 3D Football Goalposts at z = 34 and z = 82
    const postMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
    for (const gz of [34, 82]) {
      const postL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 2.7, 8)), postMat);
      postL.position.set(-4.0, 1.35, gz);
      const postR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 2.7, 8)), postMat);
      postR.position.set(4.0, 1.35, gz);
      const crossbar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 8.2, 8)), postMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(0, 2.7, gz);
      pitchGroup.add(postL, postR, crossbar);
    }
    scene.add(pitchGroup);

    const runway = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(34, 0.09, 225)), tarmacMat);
    runway.position.set(178, 0.045, -10);
    runway.receiveShadow = true;
    scene.add(runway);

    // Raised concrete city block sidewalks (gives every downtown block clean urban curbs)
    const sidewalkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
    const blockLawnMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x5da453 }));
    const sidewalkPadGeo = trackGeo(new THREE.BoxGeometry(29.2, 0.04, 29.2));
    const blockLawnGeo = trackGeo(new THREE.BoxGeometry(25.2, 0.05, 25.2));
    const blockXs = [-126, -84, 84, 126];
    const blockZs = [-126, -84, -42, 42, 84, 126];
    const swInst = new THREE.InstancedMesh(sidewalkPadGeo, sidewalkMat, blockXs.length * blockZs.length);
    const blInst = new THREE.InstancedMesh(blockLawnGeo, blockLawnMat, blockXs.length * blockZs.length);
    swInst.receiveShadow = true;
    blInst.receiveShadow = true;
    const swDummy = new THREE.Object3D();
    let swIdx = 0;
    for (const bx of blockXs) {
      for (const bz of blockZs) {
        swDummy.position.set(bx, 0.02, bz);
        swDummy.rotation.set(0, 0, 0);
        swDummy.scale.set(1, 1, 1);
        swDummy.updateMatrix();
        swInst.setMatrixAt(swIdx, swDummy.matrix);
        swDummy.position.set(bx, 0.026, bz);
        swDummy.updateMatrix();
        blInst.setMatrixAt(swIdx, swDummy.matrix);
        swIdx++;
      }
    }
    swInst.instanceMatrix.needsUpdate = true;
    blInst.instanceMatrix.needsUpdate = true;
    scene.add(swInst, blInst);

    // Crisp Airport Runway Centerline, Threshold Piano Keys & Edge Markings
    const runwayMarkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    const rwCenterGeo = trackGeo(new THREE.BoxGeometry(0.85, 0.015, 6.5));
    const rwBarGeo = trackGeo(new THREE.BoxGeometry(1.7, 0.015, 8.5));
    const rwEdgeGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.015, 218));
    for (let z = -96; z <= 76; z += 14) {
      const dash = new THREE.Mesh(rwCenterGeo, runwayMarkMat);
      dash.position.set(178, 0.098, z);
      scene.add(dash);
    }
    for (const tz of [-114, 94]) {
      for (let bx = -12.5; bx <= 12.5; bx += 5) {
        const bar = new THREE.Mesh(rwBarGeo, runwayMarkMat);
        bar.position.set(178 + bx, 0.098, tz);
        scene.add(bar);
      }
    }
    for (const ex of [162.4, 193.6]) {
      const edge = new THREE.Mesh(rwEdgeGeo, runwayMarkMat);
      edge.position.set(ex, 0.098, -10);
      scene.add(edge);
    }

    const helipad = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(7.2, 7.5, 0.12, 20)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 }))
    );
    helipad.position.set(196, 0.06, 52);
    helipad.receiveShadow = true;
    scene.add(helipad);

    const stuntPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(64, 0.04, 140)), stuntPadMat);
    stuntPad.position.set(-188, 0.02, 0);
    stuntPad.receiveShadow = true;
    scene.add(stuntPad);

    // Road Center Dashes (strictly on city roads & ring highways, never on playground or runway)
    const dashMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xfef08a }));
    const dashGeo = trackGeo(new THREE.BoxGeometry(0.35, 0.03, 3.2));
    const totalDashes = AVENUE_X.length * 32 + AVENUE_Z.length * 32;
    const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, totalDashes);
    const dummy = new THREE.Object3D();
    let dIdx = 0;
    for (const rx of AVENUE_X) {
      for (let z = -142; z <= 142; z += 10) {
        if (rx === 0 && z > -22) continue;
        dummy.position.set(rx, 0.072, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashInst.setMatrixAt(dIdx++, dummy.matrix);
      }
    }
    for (const rz of AVENUE_Z) {
      const isRing = RING_AVENUE_Z.includes(rz);
      for (let x = -142; x <= 142; x += 10) {
        if (!isRing && Math.abs(x) < 60) continue;
        dummy.position.set(x, 0.076, rz);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashInst.setMatrixAt(dIdx++, dummy.matrix);
      }
    }
    dashInst.count = dIdx;
    dashInst.instanceMatrix.needsUpdate = true;
    scene.add(dashInst);

    // Zebra Crosswalks at Major City Intersections
    const zebraGeo = trackGeo(new THREE.BoxGeometry(0.85, 0.015, 2.8));
    const maxZebra = AVENUE_X.length * AVENUE_Z.length * 16;
    const zebraInst = new THREE.InstancedMesh(zebraGeo, runwayMarkMat, maxZebra);
    let zIdx = 0;
    for (const ix of AVENUE_X) {
      for (const iz of AVENUE_Z) {
        if (ix === 0 && !RING_AVENUE_Z.includes(iz)) continue;
        if (ix === 0 && iz === 21) continue;
        for (const sOff of [-3.6, -1.2, 1.2, 3.6]) {
          // North & South crosswalks
          for (const dz of [-7.8, 7.8]) {
            dummy.position.set(ix + sOff, 0.078, iz + dz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            zebraInst.setMatrixAt(zIdx++, dummy.matrix);
          }
          // East & West crosswalks
          for (const dx of [-7.8, 7.8]) {
            dummy.position.set(ix + dx, 0.078, iz + sOff);
            dummy.rotation.set(0, Math.PI / 2, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            zebraInst.setMatrixAt(zIdx++, dummy.matrix);
          }
        }
      }
    }
    zebraInst.count = zIdx;
    zebraInst.instanceMatrix.needsUpdate = true;
    scene.add(zebraInst);

    // 4. Rounded-Corner Railway Loop (Ballast + Twin Steel Rails + Sleepers) + Express Freight Train
    const ballastMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x57534e }));
    const steelRailMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
    const tieMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x451a03 }));
    const RAIL_SAMPLES = 360;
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

    // Perimeter Boundary Wall at +-WORLD_BORDER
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
    const freightTrainGroup = createFreightTrainMesh();
    freightTrainGroup.visible = false;
    scene.add(freightTrainGroup);

    // 5. All Iconic 3-Zone Landmarks
    let lastHouseColor = worldRef.current.modifiers.houseColor || '#F8FAFC';
    const tvRig = createAnimatedTvRig();
    const safehouseCtrl = createIndianSafehouse(lastHouseColor);
    safehouseCtrl.group.position.set(0, 0, -2);
    safehouseCtrl.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    const house1Tv = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.35, 1.28)), tvRig.material);
    house1Tv.position.set(1.2, 1.9, -8.78);
    safehouseCtrl.group.add(house1Tv);
    scene.add(safehouseCtrl.group);

    const enableShadows = (grp: THREE.Object3D) => {
      grp.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
    };

    const house2 = createVillaHouseMesh(0xfef3c7, 0x0f172a);
    house2.position.set(HOUSE2_POS.x, 0, HOUSE2_POS.z);
    house2.add(createVillaInteriorExtras(tvRig.material));
    enableShadows(house2);
    const house3 = createVillaHouseMesh(0xe0f2fe, 0x1e293b);
    house3.position.set(HOUSE3_POS.x, 0, HOUSE3_POS.z);
    house3.add(createVillaInteriorExtras(tvRig.material));
    enableShadows(house3);
    scene.add(house2, house3);

    const petrolPump = createPetrolPump();
    petrolPump.position.set(PETROL_PUMP_POS.x, 0, PETROL_PUMP_POS.z);
    enableShadows(petrolPump);
    scene.add(petrolPump);

    const jetliner = createAirportJetliner();
    jetliner.position.set(178, 0, -82);
    jetliner.rotation.y = Math.PI * 0.22;
    const airportComplex = createEnterableAirportComplex();
    airportComplex.terminal.position.set(204, 0, -20);
    airportComplex.hangar.position.set(204, 0, 28);
    enableShadows(airportComplex.terminal);
    enableShadows(airportComplex.hangar);
    scene.add(jetliner, airportComplex.terminal, airportComplex.hangar);

    const milBase = createMilitaryBaseCompound();
    milBase.position.set(MILITARY_BASE_CENTER.x, 0, MILITARY_BASE_CENTER.z);
    enableShadows(milBase);
    const village = createVillageCluster();
    village.position.set(VILLAGE_CENTER.x, 0, VILLAGE_CENTER.z);
    const dock = createWaterfrontDock();
    dock.position.set(0, 0, WATER_ZONE.minZ);
    const railStation = createRailwayStation();
    railStation.position.set(RAIL_STATION_POS.x, 0, RAIL_STATION_POS.z);
    const hillTunnel = createHillsideRailwayTunnel();
    hillTunnel.position.set(HILL_TUNNEL_POS.x, 0, HILL_TUNNEL_POS.z);
    scene.add(milBase, village, dock, railStation, hillTunnel);

    const dinoParkGate = createJurassicDinoParkGate();
    dinoParkGate.position.set(DINO_PARK_CENTER.x, 0, DINO_PARK_CENTER.z);
    scene.add(dinoParkGate);

    const showroom = createVehicleShowroom();
    showroom.position.set(84, 0, 42);
    enableShadows(showroom);
    scene.add(showroom);

    let policeBuilt = false;
    for (const b of layout.buildings) {
      if (b.isStore) {
        const st = createWeaponStoreMesh();
        st.position.set(b.x, 0, b.z);
        scene.add(st);
      } else if (b.isHospital) {
        const hosp = createCityHospital();
        hosp.position.set(b.x, 0, b.z);
        enableShadows(hosp);
        scene.add(hosp);
      } else if (b.isPoliceStation && !policeBuilt) {
        policeBuilt = true;
        const ps = createEnterablePoliceStation();
        ps.position.set(84, 0, -84);
        enableShadows(ps);
        scene.add(ps);
      } else if (b.isConstruction) {
        const crane = createConstructionCrane();
        crane.position.set(b.x, 0, b.z);
        scene.add(crane);
      }
    }

    // 6. GPU-Instanced City Buildings, Trees & Streetlights
    const cityBuildings = layout.buildings.filter(
      (b) =>
        !b.skipRender &&
        !b.isMansion &&
        !b.isHouse2 &&
        !b.isHouse3 &&
        !b.isStore &&
        !b.isPetrolPump &&
        !b.isShowroom &&
        !b.isHospital &&
        !b.isPoliceStation &&
        !b.isConstruction &&
        !b.isAirportTerminal &&
        !b.isMilitaryBase &&
        !b.isRailwayStation
    );
    const facadeCanvas = document.createElement('canvas');
    facadeCanvas.width = 256;
    facadeCanvas.height = 256;
    const fctx = facadeCanvas.getContext('2d');
    if (fctx) {
      fctx.fillStyle = '#eef2f6';
      fctx.fillRect(0, 0, 256, 256);
      // Horizontal floor bands
      for (let row = 0; row < 8; row++) {
        const y = row * 32;
        fctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
        fctx.fillRect(0, y, 256, 4);
        for (let col = 0; col < 6; col++) {
          const x = 10 + col * 40;
          fctx.fillStyle = '#1e293b';
          fctx.fillRect(x, y + 7, 26, 20);
          fctx.fillStyle = (row + col) % 3 === 0 ? '#bae6fd' : '#38bdf8';
          fctx.globalAlpha = (row + col) % 4 === 0 ? 0.45 : 0.28;
          fctx.fillRect(x + 2, y + 9, 22, 16);
          fctx.globalAlpha = 1;
        }
      }
    }
    const facadeTex = new THREE.CanvasTexture(facadeCanvas);
    facadeTex.colorSpace = THREE.SRGBColorSpace;
    facadeTex.wrapS = THREE.RepeatWrapping;
    facadeTex.wrapT = THREE.RepeatWrapping;
    facadeTex.repeat.set(1, 2);
    ownedTex.push(facadeTex);

    const bldgGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const bldgMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff, map: facadeTex }));
    const bldgRoofMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
    const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, Math.max(1, cityBuildings.length));
    bldgInst.castShadow = true;
    bldgInst.receiveShadow = true;
    const bldgRoofInst = new THREE.InstancedMesh(bldgGeo, bldgRoofMat, Math.max(1, cityBuildings.length));
    bldgRoofInst.castShadow = true;
    bldgRoofInst.receiveShadow = true;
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
      dummy.rotation.set(0, b.rotY ?? 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      bldgInst.setMatrixAt(idx, dummy.matrix);
      bldgInst.setColorAt(idx, tmpColor.setHex(b.color));

      dummy.position.set(b.x, b.h + 0.35, b.z);
      dummy.rotation.set(0, b.rotY ?? 0, 0);
      dummy.scale.set(b.w + 0.3, 0.7, b.d + 0.3);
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

    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.38, 2.8, 7));
    const trunkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x78350f }));
    const crownGeo = trackGeo(new THREE.DodecahedronGeometry(2.1, 0));
    const crownMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x15803d }));
    const treeCount = Math.max(1, layout.treeSpots.length);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    crownInst.castShadow = true;
    crownInst.receiveShadow = true;
    layout.treeSpots.forEach((spot, idx) => {
      const s = spot.scale;
      const groundY = getTerrainHeight(spot.x, spot.z);
      dummy.position.set(spot.x, groundY + 1.4 * s, spot.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(spot.x, groundY + 3.9 * s, spot.z);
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

    // 7. Solid Wedge Stunt Ramps
    const rampTrimMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    const rampEntryMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x22c55e }));
    const makeRampMesh = (
      x: number,
      y: number,
      z: number,
      w: number,
      l: number,
      h: number,
      rotY: number,
      color: number
    ) => {
      const grp = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(-l / 2, 0);
      shape.lineTo(l / 2, 0);
      shape.lineTo(-l / 2, h);
      shape.closePath();

      const wedgeGeo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
      wedgeGeo.translate(0, 0, -w / 2);
      wedgeGeo.rotateY(-Math.PI / 2);

      const wedgeMesh = new THREE.Mesh(wedgeGeo, new THREE.MeshLambertMaterial({ color }));
      grp.add(wedgeMesh);

      const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.22, 0.35), rampTrimMat);
      lip.position.set(0, h + 0.05, -l / 2 + 0.18);
      grp.add(lip);

      const entry = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.08, 0.45), rampEntryMat);
      entry.position.set(0, 0.05, l / 2 - 0.15);
      grp.add(entry);

      grp.position.set(x, y, z);
      grp.rotation.y = rotY;
      return grp;
    };
    for (const r of layout.ramps) {
      if (r.id >= 201 && r.id <= 220) continue;
      scene.add(makeRampMesh(r.x, r.y ?? 0, r.z, r.w, r.l, r.h, r.rotY, r.color));
    }

    const dynamicRampMeshes = new Map<number, THREE.Group>();
    const rgsPropMeshes = new Map<number, { group: THREE.Group; baseX: number; baseZ: number; baseRotY: number; kind: RgsPropKind }>();
    const explosivePropMeshes = new Map<number, THREE.Group>();
    const stickyBombMeshes = new Map<number, THREE.Group>();
    const glooWallMeshes = new Map<number, THREE.Group>();
    const lootChestMeshes = new Map<
      number,
      { group: THREE.Group; chute: THREE.Group | null; beam: THREE.Mesh | null }
    >();
    const stuntRingMeshes = new Map<
      number,
      { group: THREE.Group; mat: THREE.MeshStandardMaterial }
    >();
    const missionCoinMeshes = new Map<number, THREE.Mesh>();
    const blockMeshes = new Map<number, THREE.Group>();
    const fx = new OpenWorldFxManager(scene);

    // Drift Skid Marks & Tire Smoke Particle Buffers (Circular InstancedMeshes)
    const MAX_SKIDS = 200;
    const skidGeo = trackGeo(new THREE.PlaneGeometry(0.42, 1.35));
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x090d16, transparent: true, opacity: 0.65, depthWrite: false }));
    const skidInst = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKIDS);
    skidInst.count = 0;
    scene.add(skidInst);
    let skidWriteIdx = 0;
    let skidCount = 0;
    let lastSkidAt = 0;

    const MAX_SMOKE = 80;
    const smokeGeo = trackGeo(new THREE.DodecahedronGeometry(0.45, 0));
    const smokeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.36 }));
    const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
    scene.add(smokeInst);
    const smokeParticles: Array<{ active: boolean; x: number; y: number; z: number; vy: number; age: number }> = Array.from(
      { length: MAX_SMOKE },
      () => ({ active: false, x: 0, y: -50, z: 0, vy: 0, age: 1 })
    );
    let smokeWriteIdx = 0;

    // Street Race Start Pad & Checkpoint
    const raceStartGroup = new THREE.Group();
    const raceStartRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(3.2, 4.2, 28)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }))
    );
    raceStartRing.rotation.x = -Math.PI / 2;
    const raceStartBeam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.1, 1.5, 16, 14, 1, true)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }))
    );
    raceStartBeam.position.y = 8;
    raceStartGroup.add(raceStartRing, raceStartBeam);
    raceStartGroup.position.set(RACE_START_POS.x, 0.12, RACE_START_POS.z);
    scene.add(raceStartGroup);

    const raceCpGroup = new THREE.Group();
    const raceCpRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(3.8, 5.1, 28)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }))
    );
    raceCpRing.rotation.x = -Math.PI / 2;
    const raceCpBeam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.8, 2.2, 34, 16, 1, true)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }))
    );
    raceCpBeam.position.y = 17;
    raceCpGroup.add(raceCpRing, raceCpBeam);
    raceCpGroup.visible = false;
    scene.add(raceCpGroup);

    // Health Bar Rig
    const hbBackGeo = trackGeo(new THREE.PlaneGeometry(1.2, 0.16));
    const hbFillGeo = trackGeo(new THREE.PlaneGeometry(1.12, 0.1));
    const hbBackMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x090d16, side: THREE.DoubleSide }));
    interface HealthBarRig {
      group: THREE.Group;
      fill: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
    }
    const createHealthBarRig = (yOffset: number, scale = 1): HealthBarRig => {
      const group = new THREE.Group();
      group.position.set(0, yOffset, 0);
      group.scale.setScalar(scale);
      const back = new THREE.Mesh(hbBackGeo, hbBackMat);
      const mat = new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide });
      const fill = new THREE.Mesh(hbFillGeo, mat);
      fill.position.z = 0.01;
      group.add(back, fill);
      return { group, fill, mat };
    };
    const updateHealthBarRig = (rig: HealthBarRig, hp: number, maxHp: number) => {
      const ratio = Math.max(0, Math.min(1, maxHp > 0 ? hp / maxHp : 1));
      rig.fill.scale.x = Math.max(0.001, ratio);
      rig.fill.position.x = -(1 - ratio) * 0.56;
      rig.mat.color.setHex(ratio > 0.55 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444);
      rig.group.quaternion.copy(camera.quaternion);
    };

    // Collectible Stars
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

    // Vehicle Pool, AI Race Cars, and Police Units
    const vehiclePool = new VehicleAssetPool();
    const vehicleHandles = new Map<
      string,
      { handle: VehicleMeshHandle; lastColor: string; lastModSig: string; hbRoot: THREE.Group; hb: HealthBarRig }
    >();
    const aiRacerHandles = new Map<string, VehicleMeshHandle>();
    const policeHandles = new Map<
      string,
      {
        kind: 'suv' | 'heli' | 'officer';
        vehHandle?: VehicleMeshHandle;
        charHandle?: ProceduralCharacterHandle;
        lightbar?: { redMat: THREE.MeshBasicMaterial; blueMat: THREE.MeshBasicMaterial };
        root: THREE.Group;
        hbRoot: THREE.Group;
        hb: HealthBarRig;
      }
    >();

    const syncVehicleMeshes = (vehicles: OpenWorldVehicle[], dt: number, elapsedSec: number) => {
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
            Boolean(v.canDropMissiles),
            v.modelId
          );
          const hbRoot = new THREE.Group();
          const hbY =
            v.category === 'tank' || v.category === 'truck' || v.category === 'monster' || v.category === 'heavy_machinery'
              ? 3.4
              : isAirCategory(v.category)
              ? 4.0
              : 2.55;
          const hb = createHealthBarRig(hbY, 1.35);
          hbRoot.add(hb.group);
          scene.add(handle.root, hbRoot);
          entry = { handle, lastColor: v.color, lastModSig: '', hbRoot, hb };
          vehicleHandles.set(v.id, entry);
          handle.root.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) obj.castShadow = true;
          });
        }
        const modSig = v.mods
          ? `${v.color}|${v.mods.finish}|${v.mods.frontWheelScale}|${v.mods.rearWheelScale}|${v.mods.rimStyle}|${v.mods.suspensionLift}|${v.mods.underglow}|${v.mods.underglowColor}|${v.mods.headlightsOn}`
          : v.color;
        if (entry.lastModSig !== modSig || v.mods?.finish === 'rgb') {
          entry.lastModSig = modSig;
          entry.lastColor = v.color;
          entry.handle.applyMods(v.mods, v.color, elapsedSec);
        }

        entry.handle.root.position.set(v.x, v.y, v.z);
        entry.handle.root.rotation.y = v.rotY;
        entry.handle.bodyPivot.rotation.x = v.pitch;
        entry.handle.bodyPivot.rotation.z = v.roll;

        if (entry.handle.turretPivot) {
          entry.handle.turretPivot.rotation.y = (v.turretYaw ?? v.rotY) - v.rotY;
        }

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

        if (v.category === 'boat' && Math.abs(v.speed) > 2.2 && isInWaterZone(v.x, v.z) && Math.random() < dt * 14) {
          fx.spawnBoatWake(v.x, v.z, v.rotY);
        }
        if (
          isTwoWheelerCategory(v.category) &&
          v.y < 0.35 &&
          Math.abs(v.speed) > 8 &&
          Math.abs(v.pitch) > 0.28 &&
          Math.random() < dt * 16
        ) {
          fx.spawnWheelieSparks(v.x, v.y, v.z, v.rotY);
        }

        // Emit drift skid marks & tire smoke
        if (v.isDrifting && v.y < 0.25 && Math.abs(v.speed) > 6 && elapsedSec - lastSkidAt > 0.045) {
          lastSkidAt = elapsedSec;
          const cos = Math.cos(v.rotY);
          const sin = Math.sin(v.rotY);
          for (const side of [-0.72, 0.72]) {
            dummy.position.set(v.x + cos * side + sin * 0.85, 0.08, v.z - sin * side + cos * 0.85);
            dummy.rotation.set(0, v.rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            skidInst.setMatrixAt(skidWriteIdx, dummy.matrix);
            skidWriteIdx = (skidWriteIdx + 1) % MAX_SKIDS;
            skidCount = Math.min(MAX_SKIDS, skidCount + 1);
          }
          skidInst.count = skidCount;
          skidInst.instanceMatrix.needsUpdate = true;

          const sp = smokeParticles[smokeWriteIdx];
          sp.active = true;
          sp.x = v.x + sin * 1.4;
          sp.y = 0.45;
          sp.z = v.z + cos * 1.4;
          sp.vy = 1.6;
          sp.age = 0;
          smokeWriteIdx = (smokeWriteIdx + 1) % MAX_SMOKE;
        }

        const camDist = camera.position.distanceTo(entry.handle.root.position);
        const showVehHb = v.hp < v.maxHp;
        entry.hbRoot.visible = showVehHb;
        if (showVehHb) {
          entry.hbRoot.position.set(v.x, v.y, v.z);
          updateHealthBarRig(entry.hb, v.hp, v.maxHp);
        }
      }
      for (const [id, entry] of vehicleHandles.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(entry.handle.root, entry.hbRoot);
          entry.hb.mat.dispose();
          entry.handle.dispose();
          vehicleHandles.delete(id);
        }
      }
    };

    // Procedural Player Rigs
    interface PlayerCharRig {
      container: THREE.Group;
      jetpack: THREE.Group;
      jetFlame: THREE.Mesh;
      shadow: THREE.Mesh;
      label: THREE.Sprite;
      outfitId: OutfitId;
      scaleMode: PlayerScaleMode;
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
        char.setScaleMode(p.scaleMode ?? 'normal');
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
          scaleMode: p.scaleMode ?? 'normal',
          weapon: p.weapon,
          avatarSig,
          char,
        };
        char.root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) obj.castShadow = true;
        });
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
        const nextScale = p.scaleMode ?? 'normal';
        if (rig.scaleMode !== nextScale) {
          rig.scaleMode = nextScale;
          rig.char.setScaleMode(nextScale);
        }
      }
      return rig;
    };
    worldRef.current.players.forEach(ensurePlayerRig);

    // Pure Procedural Creature / NPC / Zombie / Soldier / Dino Rigs (Zero GLB async fetches!)
    const creatureRigs = new Map<
      string,
      {
        container: THREE.Group;
        kind: WorldCreature['kind'];
        creatureRig?: ProceduralCreatureRig;
        npcChar?: ProceduralCharacterHandle;
        bossMesh?: THREE.Group;
        hb: HealthBarRig;
      }
    >();

    // Projectiles, Muzzle Flash & Explosions
    const bulletGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.1, 1.35));
    const bulletMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const rpgGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 1.05, 8));
    rpgGeo.rotateX(Math.PI / 2);
    const rpgMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    const missileGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 1.45, 8));
    missileGeo.rotateX(Math.PI / 2);
    const missileMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    const grenadeGeo = trackGeo(new THREE.SphereGeometry(0.2, 8, 6));
    const grenadeMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x3f6212 }));
    const fireBreathGeo = trackGeo(new THREE.SphereGeometry(0.55, 8, 6));
    const fireBreathMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    const expGeo = trackGeo(new THREE.SphereGeometry(1, 12, 10));
    const muzzleFlashMesh = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.32, 8, 6)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047 }))
    );
    muzzleFlashMesh.visible = false;
    scene.add(muzzleFlashMesh);
    const projMeshes = new Map<number, THREE.Mesh>();
    const expMeshes = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();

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
    let lastAppliedQuality = graphicsQualityRef.current;
    let netTick = 0;
    let nightBlend = 0;

    const getStructSig = (w: OpenWorldSnapshot) => {
      const modSig = w.vehicles
        .filter((v) => v.mods && (v.mods.finish !== 'gloss' || v.mods.frontWheelScale !== 1 || v.mods.rearWheelScale !== 1 || v.mods.rimStyle !== 'stock' || v.mods.suspensionLift !== 0))
        .map((v) => `${v.id}:${v.mods!.finish}:${v.mods!.frontWheelScale}:${v.mods!.rearWheelScale}:${v.mods!.rimStyle}:${v.mods!.suspensionLift}`)
        .join(',');
      return `${w.vehicles.length}|${w.players.map((p) => `${p.id}:${p.vehicleId ?? ''}:${p.seatIndex ?? 0}`).join(',')}|${w.dynamicRamps.length}|${w.rgsProps.length}|${
        w.blocks?.length ?? 0
      }|${w.glooWalls?.length ?? 0}|${w.lootChests?.length ?? 0}|${w.destroyedBuildingIds?.length ?? 0}|${
        w.creatures.length
      }|${w.policeUnits.length}|${w.stars.filter((s) => s.active).length}|${
        w.train.trainKind ?? 'express'
      }|${w.modifiers.rampCourse ?? 1}|${w.modifiers.horrorMode ? 1 : 0}|${w.mission?.status ?? 'idle'}|${
        w.modifiers.nightMode ? 1 : 0
      }${w.modifiers.slowMotion ? 1 : 0}${w.modifiers.superJumpLevel}${w.modifiers.moonGravity ? 1 : 0}${w.modifiers.zombieMode ? 1 : 0}|${
        w.modifiers.houseColor
      }|${w.modifiers.phoneColor}|${modSig}`;
    };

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
          v.punch = false;
          v.throwGrenade = false;
          v.deployGloo = false;
          v.toggleVehicle = false;
          v.toggleHeadlights = false;
          v.emoteDance = false;
          v.startRace = false;
        });
        worldRef.current = next;

        if (starCollectedBy.includes(localPlayerId)) soundFx.playOrb();
        if (cheatTriggeredBy.includes(localPlayerId)) soundFx.playCheatSuccess();
        if (explosionTriggered) soundFx.playExplosion();
      }

      const syncIntervalMs = controller.getRecommendedSyncIntervalMs();
      if (now - lastNetBroadcast >= syncIntervalMs) {
        lastNetBroadcast = now;
        netTick++;
        const sig = getStructSig(worldRef.current);
        const needFull = lastFullSyncAt === 0 || sig !== lastStructSig;
        if (needFull) {
          lastFullSyncAt = now;
          lastStructSig = sig;
          controller.broadcastGameState(
            netTick,
            { ...worldRef.current, __full: true },
            { reliable: true }
          );
        } else {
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

      if (lastAppliedQuality !== graphicsQualityRef.current) {
        lastAppliedQuality = graphicsQualityRef.current;
        applyGraphicsQuality(lastAppliedQuality);
      }

      if (isHost) {
        if (!studio.isSoftwareGl) stepHostPhysics(now);
      } else {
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
                turretYaw: cv.turretYaw,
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
            turretYaw:
              tv.turretYaw !== undefined
                ? lerpAngle(cv.turretYaw ?? cv.rotY, tv.turretYaw, alpha)
                : cv.turretYaw,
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
            if (vehicleSwitched || isWastedOrRespawning || isPassengerOnly || tp.mountCreatureId || distFromHost > 18) {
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
            y: cc.y + (tc.y - cc.y) * alpha,
            z: cc.z + (predZ - cc.z) * alpha,
            rotY: lerpAngle(cc.rotY, tc.rotY, alpha),
          };
        });

        const blendedCreatures = target.creatures.map((tc) => {
          const cc = cur.creatures.find((x) => x.id === tc.id);
          if (!cc) return tc;
          return {
            ...tc,
            x: cc.x + (tc.x - cc.x) * Math.min(1, dt * 10),
            y: cc.y + (tc.y - cc.y) * Math.min(1, dt * 10),
            z: cc.z + (tc.z - cc.z) * Math.min(1, dt * 10),
            rotY: lerpAngle(cc.rotY, tc.rotY, Math.min(1, dt * 10)),
          };
        });

        worldRef.current = {
          ...target,
          players: blendedPlayers,
          vehicles: blendedVehicles,
          policeUnits: blendedPolice,
          creatures: blendedCreatures,
        };

        stepLocalOpenWorldMovement(
          worldRef.current,
          layout,
          localPlayerId,
          sampleAnalogControls(true),
          dt
        );
      }

      const world = worldRef.current;
      const elapsedSec = now * 0.001;

      // Dynamic House Wall Paint
      if (world.modifiers.houseColor && world.modifiers.houseColor !== lastHouseColor) {
        lastHouseColor = world.modifiers.houseColor;
        safehouseCtrl.setWallColor(lastHouseColor);
      }

      tvRig.update(elapsedSec);

      // Smooth Day / Night / Horror Transition (Code 9 & Mega Ramp 5)
      const targetNight = world.modifiers.nightMode || world.modifiers.horrorMode ? 1 : 0;
      if (Math.abs(nightBlend - targetNight) > 0.002 || world.modifiers.horrorMode) {
        nightBlend = studio.isSoftwareGl
          ? targetNight
          : THREE.MathUtils.damp(nightBlend, targetNight, 7.5, Math.min(0.35, rawDt));
        _currentSky.copy(_daySky).lerp(_nightSky, nightBlend);
        if (world.modifiers.horrorMode) {
          _currentSky.lerp(_horrorSky, 0.72);
        }
        (scene.background as THREE.Color).copy(_currentSky);
        fog.color.copy(_currentSky);
        skyUniforms.uTopColor.value.setHex(0x0ea5e9).lerp(new THREE.Color(0x020617), nightBlend);
        skyUniforms.uHorizonColor.value.setHex(0xe0f2fe).lerp(_nightSky, nightBlend);
        celestialMat.color.setHex(0xfef08a).lerp(new THREE.Color(0xe2e8f0), nightBlend);
        cloudMat.opacity = THREE.MathUtils.lerp(0.84, 0.16, nightBlend);
        hemi.color.copy(_dayHemiSky).lerp(_nightHemiSky, nightBlend);
        hemi.intensity = THREE.MathUtils.lerp(1.35, 0.42, nightBlend);
        sun.color.copy(_daySunColor).lerp(_nightSunColor, nightBlend);
        sun.intensity = THREE.MathUtils.lerp(1.85, 0.45, nightBlend);
        bulbMat.emissiveIntensity = THREE.MathUtils.lerp(0.25, 2.8, nightBlend);
      }
      cloudGroup.rotation.y = elapsedSec * 0.008;
      skyDome.position.set(camera.position.x, 0, camera.position.z);
      const focusPl = world.players.find((p) => p.id === localPlayerId) ?? world.players[0];
      if (focusPl) {
        sun.target.position.set(focusPl.x, 0, focusPl.z);
        sun.position.set(focusPl.x + 65, 110, focusPl.z + 50);
      }

      // Water wave shimmer
      riverWaterMat.emissiveIntensity = 0.16 + Math.sin(elapsedSec * 2.2) * 0.06;

      // Train Horn Trigger from Remote or Self
      if (world.train.hornAtMs > lastTrainHornSeenRef.current) {
        lastTrainHornSeenRef.current = world.train.hornAtMs;
        soundFx.playTrainHorn();
      }

      // Police Siren audio cooldown when pursued at >= 2 stars
      const localCheck = world.players.find((p) => p.id === localPlayerId);
      if (localCheck && localCheck.wantedStars >= 2 && world.policeUnits.length > 0 && now - lastSirenAtRef.current > 7500) {
        lastSirenAtRef.current = now;
        soundFx.playPoliceSiren();
      }

      // Sync Tire Smoke Particles
      for (let i = 0; i < MAX_SMOKE; i++) {
        const sp = smokeParticles[i];
        if (!sp.active) {
          dummy.scale.set(0, 0, 0);
          dummy.position.set(0, -50, 0);
        } else {
          sp.age += dt;
          if (sp.age >= 0.75) {
            sp.active = false;
            dummy.scale.set(0, 0, 0);
          } else {
            sp.y += sp.vy * dt;
            const sc = 0.7 + sp.age * 2.6;
            dummy.position.set(sp.x, sp.y, sp.z);
            dummy.rotation.set(sp.age * 2, sp.age * 3, 0);
            dummy.scale.setScalar(sc * (1 - sp.age));
          }
        }
        dummy.updateMatrix();
        smokeInst.setMatrixAt(i, dummy.matrix);
      }
      smokeInst.instanceMatrix.needsUpdate = true;

      // Sync Destroyed Buildings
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
              const rad = k === 0 ? 0 : 1.6 + (k % 3) * 1.15;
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

      // Sync Dynamic Ramps
      const activeRampIds = new Set<number>();
      for (const r of world.dynamicRamps) {
        activeRampIds.add(r.id);
        if (!dynamicRampMeshes.has(r.id)) {
          const grp = makeRampMesh(r.x, r.y ?? 0, r.z, r.w, r.l, r.h, r.rotY, r.color);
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

      // Sync Pure Procedural RGS Props (including Moving c6 & Spinning c7!)
      const activePropIds = new Set<number>();
      for (const pr of world.rgsProps) {
        activePropIds.add(pr.id);
        let entry = rgsPropMeshes.get(pr.id);
        if (!entry) {
          const grp = createRgsPropMesh(pr.kind, pr.color);
          grp.position.set(pr.x, pr.y ?? 0, pr.z);
          grp.rotation.y = pr.rotY;
          scene.add(grp);
          entry = { group: grp, baseX: pr.x, baseZ: pr.z, baseRotY: pr.rotY, kind: pr.kind };
          rgsPropMeshes.set(pr.id, entry);
        }
        if (pr.kind === 'c6') {
          const swingX = Math.sin(world.elapsedMs * 0.0016 + pr.id) * 6.5;
          entry.group.position.x = entry.baseX + Math.cos(entry.baseRotY) * swingX;
          entry.group.position.z = entry.baseZ - Math.sin(entry.baseRotY) * swingX;
        } else if (pr.kind === 'c7') {
          entry.group.rotation.y = entry.baseRotY + world.elapsedMs * 0.0015;
        }
      }
      for (const [pid, entry] of rgsPropMeshes.entries()) {
        if (!activePropIds.has(pid)) {
          fx.spawnDebrisBurst(entry.group.position.x, entry.group.position.y, entry.group.position.z, 7);
          scene.remove(entry.group);
          rgsPropMeshes.delete(pid);
        }
      }

      // Sync Explosive Props (Gas Cylinder 0, Fuel Tank 00, Petrol Pumps)
      const activeExplosiveIds = new Set<number>();
      for (const ep of world.explosiveProps ?? []) {
        activeExplosiveIds.add(ep.id);
        let mesh = explosivePropMeshes.get(ep.id);
        if (!mesh) {
          mesh = createExplosivePropMesh(ep.kind);
          scene.add(mesh);
          explosivePropMeshes.set(ep.id, mesh);
        }
        mesh.position.set(ep.x, ep.y, ep.z);
        mesh.visible = ep.hp > 0;
      }
      for (const [eid, mesh] of explosivePropMeshes.entries()) {
        if (!activeExplosiveIds.has(eid)) {
          scene.remove(mesh);
          explosivePropMeshes.delete(eid);
        }
      }

      // Sync Planted Sticky Bombs (C4)
      const activeStickyIds = new Set<number>();
      for (const sb of world.stickyBombs ?? []) {
        activeStickyIds.add(sb.id);
        let mesh = stickyBombMeshes.get(sb.id);
        if (!mesh) {
          mesh = createStickyBombMesh();
          scene.add(mesh);
          stickyBombMeshes.set(sb.id, mesh);
        }
        mesh.position.set(sb.x, sb.y, sb.z);
        mesh.rotation.y = sb.rotY;
      }
      for (const [sid, mesh] of stickyBombMeshes.entries()) {
        if (!activeStickyIds.has(sid)) {
          scene.remove(mesh);
          stickyBombMeshes.delete(sid);
        }
      }

      // Sync Gloo Walls
      const activeGlooIds = new Set<number>();
      for (const gw of world.glooWalls ?? []) {
        activeGlooIds.add(gw.id);
        let mesh = glooWallMeshes.get(gw.id);
        if (!mesh) {
          mesh = createGlooWallMesh();
          scene.add(mesh);
          glooWallMeshes.set(gw.id, mesh);
        }
        mesh.position.set(gw.x, gw.y, gw.z);
        mesh.rotation.y = gw.rotY;
      }
      for (const [gid, mesh] of glooWallMeshes.entries()) {
        if (!activeGlooIds.has(gid)) {
          scene.remove(mesh);
          glooWallMeshes.delete(gid);
        }
      }

      // Sync Loot Chests & Airdrops
      const activeChestIds = new Set<number>();
      for (const lc of world.lootChests ?? []) {
        activeChestIds.add(lc.id);
        let entry = lootChestMeshes.get(lc.id);
        if (!entry) {
          const group = new THREE.Group();
          group.add(createLootChestMesh());
          let chute: THREE.Group | null = null;
          let beam: THREE.Mesh | null = null;
          if (lc.isAirdrop) {
            beam = new THREE.Mesh(
              new THREE.CylinderGeometry(0.45, 0.45, 42, 10, 1, true),
              new THREE.MeshBasicMaterial({
                color: 0x34d399,
                transparent: true,
                opacity: 0.25,
                side: THREE.DoubleSide,
                depthWrite: false,
              })
            );
            beam.position.y = 21;
            group.add(beam);

            chute = new THREE.Group();
            const canopy = new THREE.Mesh(
              new THREE.SphereGeometry(1.9, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
              new THREE.MeshLambertMaterial({ color: 0xf97316, side: THREE.DoubleSide })
            );
            canopy.position.y = 2.6;
            chute.add(canopy);
            group.add(chute);
          }
          scene.add(group);
          entry = { group, chute, beam };
          lootChestMeshes.set(lc.id, entry);
        }
        const bob = lc.y <= 0.7 ? Math.sin(now * 0.004 + lc.id) * 0.14 : 0;
        entry.group.position.set(lc.x, lc.y + bob, lc.z);
        entry.group.rotation.y += dt * 1.4;
        if (entry.chute) entry.chute.visible = lc.y > 0.75;
      }
      for (const [cid, entry] of lootChestMeshes.entries()) {
        if (!activeChestIds.has(cid)) {
          scene.remove(entry.group);
          lootChestMeshes.delete(cid);
        }
      }

      // Sync Stunt Rings
      const activeRingIds = new Set<number>();
      for (const sr of world.stuntRings ?? []) {
        activeRingIds.add(sr.id);
        let entry = stuntRingMeshes.get(sr.id);
        if (!entry) {
          const group = new THREE.Group();
          const mat = new THREE.MeshStandardMaterial({
            color: 0xfbbf24,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.9,
            transparent: true,
            opacity: 0.92,
            roughness: 0.25,
          });
          group.add(new THREE.Mesh(new THREE.TorusGeometry(sr.radius, 0.34, 10, 28), mat));
          group.position.set(sr.x, sr.y, sr.z);
          group.rotation.y = sr.rotY;
          scene.add(group);
          entry = { group, mat };
          stuntRingMeshes.set(sr.id, entry);
        }
        const ready = sr.cooldownSec <= 0;
        entry.mat.opacity = ready ? 0.92 : 0.25;
        entry.mat.emissiveIntensity = ready ? 0.95 : 0.12;
        entry.mat.color.setHex(ready ? 0xfbbf24 : 0x64748b);
      }
      for (const [rid, entry] of stuntRingMeshes.entries()) {
        if (!activeRingIds.has(rid)) {
          scene.remove(entry.group);
          entry.mat.dispose();
          stuntRingMeshes.delete(rid);
        }
      }

      // Sync Street Race Ring, Checkpoint & AI Race Cars
      const race = world.streetRace;
      if (race && (race.status === 'active' || race.status === 'countdown')) {
        raceStartGroup.visible = false;
        const cpIdx = race.checkpointByPlayer[localPlayerId] ?? 0;
        const cp = race.checkpoints[Math.min(cpIdx, race.checkpoints.length - 1)];
        if (cp) {
          raceCpGroup.visible = true;
          raceCpGroup.position.set(cp.x, 0.14, cp.z);
          const scaleWave = 1 + Math.sin(now * 0.008) * 0.08;
          raceCpRing.scale.set(scaleWave, scaleWave, 1);
        } else {
          raceCpGroup.visible = false;
        }
      } else {
        raceStartGroup.visible = !race || race.cooldownSec <= 0;
        raceCpGroup.visible = false;
      }

      const activeAiIds = new Set<string>();
      for (const ai of race?.aiRacers ?? []) {
        activeAiIds.add(ai.id);
        let h = aiRacerHandles.get(ai.id);
        if (!h) {
          h = vehiclePool.createVehicleMesh('supercar', ai.color, '#0F172A', 'none', false, ai.modelId);
          scene.add(h.root);
          aiRacerHandles.set(ai.id, h);
        }
        h.root.position.set(ai.x, ai.y, ai.z);
        h.root.rotation.y = ai.rotY;
        for (const w of h.wheels) w.rotation.x -= ai.speed * dt * 1.65;
      }
      for (const [aid, h] of aiRacerHandles.entries()) {
        if (!activeAiIds.has(aid)) {
          scene.remove(h.root);
          h.dispose();
          aiRacerHandles.delete(aid);
        }
      }

      // Sync Express & Freight Train + Mission Coins + Sandbox Blocks + Collectible Stars
      const isFreight = world.train.trainKind === 'freight';
      trainGroup.visible = !isFreight;
      freightTrainGroup.visible = isFreight;
      trainGroup.position.set(world.train.x, 0, world.train.z);
      trainGroup.rotation.y = world.train.rotY;
      freightTrainGroup.position.set(world.train.x, 0, world.train.z);
      freightTrainGroup.rotation.y = world.train.rotY;

      const activeCoinIds = new Set<number>();
      if (world.mission?.status === 'active') {
        for (const coin of world.mission.coins) {
          if (coin.collected) continue;
          activeCoinIds.add(coin.id);
          let cm = missionCoinMeshes.get(coin.id);
          if (!cm) {
            cm = createMissionCoinMesh(coin);
            scene.add(cm);
            missionCoinMeshes.set(coin.id, cm);
          }
          cm.rotation.y += dt * 3.0;
          cm.position.y = coin.y + Math.sin(now * 0.004 + coin.id) * 0.2;
        }
      }
      for (const [cid, cm] of missionCoinMeshes.entries()) {
        if (!activeCoinIds.has(cid)) {
          scene.remove(cm);
          missionCoinMeshes.delete(cid);
        }
      }

      const activeBlockIds = new Set<number>();
      for (const bk of world.blocks ?? []) {
        activeBlockIds.add(bk.id);
        let bm = blockMeshes.get(bk.id);
        if (!bm) {
          bm = createSandboxBlockMesh(bk.kind);
          bm.position.set(bk.x, bk.y, bk.z);
          scene.add(bm);
          blockMeshes.set(bk.id, bm);
        }
      }
      for (const [bid, bm] of blockMeshes.entries()) {
        if (!activeBlockIds.has(bid)) {
          scene.remove(bm);
          blockMeshes.delete(bid);
        }
      }

      for (const s of world.stars) {
        const mesh = starMeshes.get(s.id);
        if (mesh) {
          mesh.visible = s.active;
          mesh.rotation.y += dt * 2.2;
          mesh.position.y = s.y + Math.sin(now * 0.003 + s.id) * 0.32;
        }
      }

      // Sync Vehicles
      syncVehicleMeshes(world.vehicles, dt, elapsedSec);

      // Sync Police Units (SUV, Helicopter, Officer + Strobe Lightbars)
      const activeCopIds = new Set<string>();
      for (const cop of world.policeUnits) {
        activeCopIds.add(cop.id);
        let entry = policeHandles.get(cop.id);
        if (!entry || entry.kind !== cop.kind) {
          if (entry) {
            scene.remove(entry.root, entry.hbRoot);
            entry.hb.mat.dispose();
            entry.vehHandle?.dispose();
            entry.charHandle?.dispose();
          }
          const hbRoot = new THREE.Group();
          const hb = createHealthBarRig(cop.kind === 'heli' ? 3.8 : cop.kind === 'officer' ? 2.3 : 2.65, 1.35);
          hbRoot.add(hb.group);
          if (cop.kind === 'officer') {
            const charHandle = createProceduralHeroCharacter('police', true);
            if (cop.gender === 'female') {
              charHandle.root.scale.set(0.92, 0.96, 0.92);
            }
            scene.add(charHandle.root, hbRoot);
            entry = { kind: cop.kind, charHandle, root: charHandle.root, hbRoot, hb };
          } else {
            const vehHandle = vehiclePool.createVehicleMesh(
              cop.kind === 'heli' ? 'helicopter' : 'police',
              cop.kind === 'heli' ? '#1E293B' : '#F8FAFC',
              '#1D4ED8',
              'none'
            );
            const lightbar = attachPoliceLightbarRig(vehHandle.root, cop.kind === 'heli');
            scene.add(vehHandle.root, hbRoot);
            entry = { kind: cop.kind, vehHandle, lightbar, root: vehHandle.root, hbRoot, hb };
          }
          policeHandles.set(cop.id, entry);
        }
        entry.root.position.set(cop.x, cop.y, cop.z);
        entry.root.rotation.y = cop.rotY;
        if (entry.vehHandle) {
          for (const w of entry.vehHandle.wheels) w.rotation.x -= cop.speed * dt * 1.6;
          for (const rt of entry.vehHandle.rotors) rt.rotation.y += 22 * dt;
          if (entry.lightbar) updatePoliceLightbarRig(entry.lightbar, elapsedSec);
        } else if (entry.charHandle) {
          entry.charHandle.update(dt, cop.speed > 1 ? 0.8 : 0, elapsedSec * 10);
        }
        entry.hbRoot.position.set(cop.x, cop.y, cop.z);
        updateHealthBarRig(entry.hb, cop.hp, cop.maxHp);
      }
      for (const [cid, entry] of policeHandles.entries()) {
        if (!activeCopIds.has(cid)) {
          scene.remove(entry.root, entry.hbRoot);
          entry.hb.mat.dispose();
          entry.vehHandle?.dispose();
          entry.charHandle?.dispose();
          policeHandles.delete(cid);
        }
      }

      // Sync Pure Procedural Creatures (Dinosaurs, Dragon 0701, Godzilla Boss, Animals, NPCs, Zombies, Soldiers)
      const activeCreatureIds = new Set<string>();
      const phaseBase = now * 0.01;
      for (const c of world.creatures) {
        activeCreatureIds.add(c.id);
        const isGodzilla = c.id.startsWith('godzilla_');
        let entry = creatureRigs.get(c.id);
        if (!entry || entry.kind !== c.kind || (isGodzilla && !entry.bossMesh)) {
          if (entry) {
            scene.remove(entry.container);
            entry.hb.mat.dispose();
            entry.creatureRig?.dispose();
            entry.npcChar?.dispose();
          }
          const grp = new THREE.Group();
          const shadowSize = isGodzilla
            ? 4.2
            : c.kind === 'trex' || c.kind === 'spinosaurus' || c.kind === 'brachiosaurus' || c.kind === 'dragon'
            ? 2.2
            : 0.72;
          grp.add(createContactShadow(shadowSize));
          const hbY = isGodzilla
            ? 17.5
            : c.kind === 'brachiosaurus'
            ? 8.2
            : c.kind === 'trex' || c.kind === 'spinosaurus' || c.kind === 'dragon'
            ? 5.6
            : 2.35;
          const hb = createHealthBarRig(hbY, shadowSize > 1.5 ? 1.7 : 0.9);
          grp.add(hb.group);
          scene.add(grp);

          if (isGodzilla) {
            const bossMesh = createGodzillaBossMesh();
            grp.add(bossMesh);
            entry = { container: grp, kind: c.kind, bossMesh, hb };
          } else if (c.kind === 'npc') {
            const npcOutfits: OutfitId[] = ['casual', 'suit', 'swat', 'punk'];
            const npcOutfit = npcOutfits[c.variant % npcOutfits.length];
            const npcChar = createProceduralHeroCharacter(npcOutfit, true);
            npcChar.root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) obj.castShadow = true;
            });
            grp.add(npcChar.root);
            entry = { container: grp, kind: c.kind, npcChar, hb };
          } else {
            const creatureRig = createProceduralCreatureRig(c.kind, c.variant);
            creatureRig.root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) obj.castShadow = true;
            });
            grp.add(creatureRig.root);
            entry = { container: grp, kind: c.kind, creatureRig, hb };
          }
          creatureRigs.set(c.id, entry);
        }

        entry.container.position.set(c.x, c.y, c.z);
        entry.container.rotation.y = c.rotY;
        const cDist = camera.position.distanceTo(entry.container.position);
        const showCreatureHb = c.hp < c.maxHp || isGodzilla;
        entry.hb.group.visible = showCreatureHb;
        if (showCreatureHb) {
          updateHealthBarRig(entry.hb, c.hp, c.maxHp);
        }
        if (entry.bossMesh) {
          entry.bossMesh.position.y = Math.sin(elapsedSec * 2.2) * 0.25;
        } else if (entry.npcChar) {
          const spdNorm = c.state === 'idle' || c.state === 'dance' ? 0 : c.state === 'run' || c.state === 'flee' ? 0.95 : 0.45;
          entry.npcChar.update(dt, spdNorm, phaseBase + c.variant, {
            dancing: c.state === 'dance',
            elapsedSec,
          });
        } else if (entry.creatureRig) {
          entry.creatureRig.update(dt, c.state, phaseBase + c.variant);
          if (c.kind === 'dragon' && Math.random() < dt * 10) {
            fx.spawnDragonEmbers(c.x, c.y + 3.0, c.z);
          }
        }
      }
      for (const [cid, entry] of creatureRigs.entries()) {
        if (!activeCreatureIds.has(cid)) {
          scene.remove(entry.container);
          entry.hb.mat.dispose();
          entry.creatureRig?.dispose();
          entry.npcChar?.dispose();
          creatureRigs.delete(cid);
        }
      }

      // Sync Projectiles, Gunfeel Audio/Recoil & Explosions
      const activeProjIds = new Set<number>();
      for (const pr of world.projectiles) {
        activeProjIds.add(pr.id);
        let mesh = projMeshes.get(pr.id);
        if (!mesh) {
          const geo =
            pr.kind === 'missile'
              ? missileGeo
              : pr.kind === 'rpg'
              ? rpgGeo
              : pr.kind === 'grenade'
              ? grenadeGeo
              : pr.kind === 'firebreath'
              ? fireBreathGeo
              : bulletGeo;
          const mat =
            pr.kind === 'missile'
              ? missileMat
              : pr.kind === 'rpg'
              ? rpgMat
              : pr.kind === 'grenade'
              ? grenadeMat
              : pr.kind === 'firebreath'
              ? fireBreathMat
              : bulletMat;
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
            if (isMine && pr.kind !== 'grenade') {
              if (pr.kind === 'firebreath') {
                soundFx.playDragonFire();
              } else {
                const sfxKind =
                  pr.kind === 'missile'
                    ? 'missile'
                    : pr.kind === 'rpg'
                    ? 'rpg'
                    : shooter?.weapon === 'sniper'
                    ? 'sniper'
                    : shooter?.weapon === 'shotgun'
                    ? 'shotgun'
                    : shooter?.weapon === 'minigun'
                    ? 'minigun'
                    : shooter?.weapon === 'ak47'
                    ? 'ak47'
                    : 'pistol';
                soundFx.playGunshot(sfxKind);
              }
              recoilKickRef.current = Math.min(
                0.085,
                recoilKickRef.current + (pr.kind === 'rpg' ? 0.055 : pr.kind === 'missile' ? 0.03 : 0.02)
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
        if (pr.kind === 'firebreath' && Math.random() < dt * 24) {
          fx.spawnDragonEmbers(pr.x, pr.y, pr.z);
        }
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
          const mat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 });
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

      // Sync Players (Seated in Vehicles, Mounted on Animals/Dinos/Dragon, Ragdoll, Dance, FPP visibility)
      const stride = now * 0.012;
      const activePlayerIds = new Set(world.players.map((pl) => pl.id));
      for (const [pid, rig] of playerRigs.entries()) {
        if (!activePlayerIds.has(pid)) {
          scene.remove(rig.container);
          rig.char.dispose();
          playerRigs.delete(pid);
        }
      }
      const mode = cameraModeRef.current;
      for (const p of world.players) {
        const rig = ensurePlayerRig(p);
        rig.label.visible = p.id !== localPlayerId && showNamesRef.current;
        if (p.wastedTimer && p.wastedTimer > 0) {
          rig.container.visible = false;
          continue;
        }
        const veh = p.vehicleId ? world.vehicles.find((v) => v.id === p.vehicleId) : null;
        const vehEntry = veh ? vehicleHandles.get(veh.id) : null;
        const mountCr = p.mountCreatureId ? world.creatures.find((c) => c.id === p.mountCreatureId) : null;
        const mountRig = mountCr ? creatureRigs.get(mountCr.id)?.creatureRig : null;
        const hideForOwnFpp = p.id === localPlayerId && mode === 2 && !veh;

        if (mountCr && mountRig) {
          rig.container.visible = !hideForOwnFpp;
          rig.shadow.visible = false;
          rig.jetpack.visible = false;
          rig.label.position.set(0, 2.1, 0);
          _seatWorld.copy(mountRig.seatAnchor).applyAxisAngle(new THREE.Vector3(0, 1, 0), mountCr.rotY);
          rig.container.position.set(mountCr.x + _seatWorld.x, mountCr.y + _seatWorld.y, mountCr.z + _seatWorld.z);
          rig.container.rotation.set(0, mountCr.rotY, 0);
          rig.char.update(dt, 0, stride, {
            ridingCreature: true,
            rgbMode: p.outfitId === 'rgb',
            elapsedSec,
          });
        } else if (veh && vehEntry) {
          const isBike = isTwoWheelerCategory(veh.category);
          const isOpaqueHeavy = veh.category === 'tank' || veh.category === 'truck' || veh.category === 'heavy_machinery';
          const hideSeatFpp = p.id === localPlayerId && mode === 2 && !isBike;
          rig.container.visible = !isOpaqueHeavy && !hideSeatFpp;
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
          rig.container.visible = !hideForOwnFpp;
          rig.shadow.visible = p.y < 10 && !hideForOwnFpp;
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
            punching: (p.punchTimer ?? 0) > 0,
            dancing: (p.danceTimer ?? 0) > 0,
            ragdoll: (p.ragdollTimer ?? 0) > 0,
            rgbMode: p.outfitId === 'rgb',
            elapsedSec,
          });
          if (p.isSwimming && Math.abs(p.speed) > 1.2 && Math.random() < dt * 12) {
            fx.spawnSplashBurst(p.x, isInHouse1Pool(p.x, p.y, p.z) ? 0.35 : 0.2, p.z, 3);
          }
        }
      }

      // === 4 IBD3D CAMERA MODES (0: TPP Follow, 1: Far/Cinematic, 2: FPP Cockpit, 3: Free-Fly Drone) ===
      const localP = world.players.find((p) => p.id === localPlayerId) || world.players[0];
      if (localP) {
        const myVeh = localP.vehicleId
          ? world.vehicles.find((v) => v.id === localP.vehicleId)
          : null;
        const myVehEntry = myVeh ? vehicleHandles.get(myVeh.id) : null;
        const isBike = myVeh && isTwoWheelerCategory(myVeh.category);
        const isAir = (myVeh && isAirCategory(myVeh.category)) || Boolean(localP.mountCreatureId);
        const isAimingOnFoot = !myVeh && !localP.mountCreatureId && aimActiveRef.current;

        const isLandBoosting =
          Boolean(myVeh) &&
          !isAir &&
          (localInputRef.current.boost || now < nitroBurstUntilRef.current) &&
          nitroPctRef.current > 0.5;
        if (isLandBoosting) {
          nitroPctRef.current = Math.max(0, nitroPctRef.current - dt * 26);
          if (nitroPctRef.current <= 0) {
            nitroBurstUntilRef.current = 0;
          }
        } else {
          nitroPctRef.current = Math.min(100, nitroPctRef.current + (100 / 15) * dt);
        }

        if (mode === 3 && dronePosRef.current.initialized) {
          // Mode 3: Free-Fly Drone Camera
          const li = localInputRef.current;
          const joy = joystickRef.current;
          const fwd = (li.up ? 1 : 0) - (li.down ? 1 : 0) + joy.y;
          const strafe = (li.right ? 1 : 0) - (li.left ? 1 : 0) + joy.x;
          const vertSpd = (li.boost ? 1 : 0) - (li.descend ? 1 : 0);
          const droneSpeed = li.boost && (Math.abs(fwd) > 0.1 || Math.abs(strafe) > 0.1) ? 46 : 26;
          const yaw = camYawRef.current;
          const fx = -Math.sin(yaw);
          const fz = -Math.cos(yaw);
          const rx = Math.cos(yaw);
          const rz = -Math.sin(yaw);
          dronePosRef.current.x = Math.max(-WORLD_BORDER, Math.min(WORLD_BORDER, dronePosRef.current.x + (fx * fwd + rx * strafe) * droneSpeed * dt));
          dronePosRef.current.z = Math.max(-WORLD_BORDER, Math.min(WORLD_BORDER, dronePosRef.current.z + (fz * fwd + rz * strafe) * droneSpeed * dt));
          dronePosRef.current.y = Math.max(1.5, Math.min(125, dronePosRef.current.y + vertSpd * 20 * dt));

          camera.position.set(dronePosRef.current.x, dronePosRef.current.y, dronePosRef.current.z);
          _camTarget.set(
            dronePosRef.current.x + fx * 16,
            dronePosRef.current.y - Math.sin(camPitchRef.current) * 16,
            dronePosRef.current.z + fz * 16
          );
          camera.lookAt(_camTarget);
        } else if (mode === 2 && !isAimingOnFoot) {
          // Mode 2: First-Person Perspective (FPP Cockpit / Handlebar / On-Foot Eye Level)
          let targetFov = 70;
          if (Math.abs(camera.fov - targetFov) > 0.1) {
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 10, dt);
            camera.updateProjectionMatrix();
          }
          if (myVeh && myVehEntry) {
            _seatEuler.set(myVeh.pitch, myVeh.rotY, myVeh.roll, 'YXZ');
            _seatQuat.setFromEuler(_seatEuler);
            _seatWorld.copy(myVehEntry.handle.fppCamAnchor).applyQuaternion(_seatQuat);
            _camPos.set(myVeh.x + _seatWorld.x, myVeh.y + _seatWorld.y, myVeh.z + _seatWorld.z);
            camera.position.lerp(_camPos, 1 - Math.exp(-22 * dt));
            const lookFwd = new THREE.Vector3(0, 0, -18).applyQuaternion(_seatQuat);
            _camTarget.copy(camera.position).add(lookFwd);
            camera.lookAt(_camTarget);
          } else {
            const yaw = camYawRef.current;
            const pitch = camPitchRef.current;
            _camPos.set(localP.x, localP.y + 1.62, localP.z);
            camera.position.copy(_camPos);
            _camTarget.set(
              localP.x - Math.sin(yaw) * 14,
              localP.y + 1.62 + (0.18 - pitch) * 12,
              localP.z - Math.cos(yaw) * 14
            );
            camera.lookAt(_camTarget);
          }
        } else {
          // Mode 0 (Default Follow) & Mode 1 (Far Cinematic) & Aiming
          const recentlyDragged =
            camDraggingRef.current.active || now - camDraggingRef.current.lastDragTime < 1200;
          if (myVeh && !recentlyDragged && Math.abs(myVeh.speed) > 1.2) {
            camYawRef.current = lerpAngle(camYawRef.current, myVeh.rotY, 1 - Math.exp(-5.5 * dt));
          }

          let armDist = 6.2;
          let lookY = 1.65;
          let targetFov = 62;

          if (isAimingOnFoot) {
            const isSniper = localP.weapon === 'sniper';
            armDist = isSniper ? 0.5 : 4.1;
            lookY = isSniper ? 1.62 : 1.55;
            targetFov = isSniper ? 22 : 48;
          } else if (isAir) {
            armDist = mode === 1 ? 22 : 15.5;
            lookY = 2.2;
          } else if (isBike) {
            armDist = mode === 1 ? 9.5 : 5.8;
            lookY = 1.45;
          } else if (myVeh) {
            armDist = mode === 1 ? 13.5 : 9.2;
            lookY = 1.8;
          } else {
            armDist = mode === 1 ? 9.2 : 5.8;
            lookY = 1.6;
          }

          const speedFactor = Math.min(1, Math.abs(localP.speed) / 48);
          if (!isAimingOnFoot) {
            targetFov = 62 + speedFactor * 10;
          }
          if (Math.abs(camera.fov - targetFov) > 0.08) {
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 9, dt);
            camera.updateProjectionMatrix();
          }

          if (recoilKickRef.current > 0.0005) {
            recoilKickRef.current *= Math.exp(-16 * dt);
          } else {
            recoilKickRef.current = 0;
          }
          const pitch = camPitchRef.current - recoilKickRef.current;
          const yaw = camYawRef.current;
          const horiz = Math.cos(pitch) * armDist;
          const vert = Math.sin(pitch) * armDist + (isAimingOnFoot ? 1.25 : 1.35);

          _camPos.set(
            localP.x + Math.sin(yaw) * horiz,
            Math.max(0.8, localP.y + vert),
            localP.z + Math.cos(yaw) * horiz
          );

          if (studio.isSoftwareGl || camera.position.distanceToSquared(_camPos) > 576) {
            camera.position.copy(_camPos);
          } else {
            const camAlpha = 1 - Math.exp(-15 * dt);
            camera.position.lerp(_camPos, camAlpha);
          }

          const lookDist = isAimingOnFoot ? 18 : 4.5;
          const lookVertOffset = isAimingOnFoot ? (0.22 - pitch) * 12 : 0;
          _camTarget.set(
            localP.x - Math.sin(yaw) * lookDist,
            localP.y + lookY + lookVertOffset,
            localP.z - Math.cos(yaw) * lookDist
          );
          camera.lookAt(_camTarget);
        }
      }

      fx.update(dt);

      if (now - lastUiSync > 120) {
        lastUiSync = now;
        const roundedNitro = Math.round(nitroPctRef.current);
        setNitroPct((prev) => (prev === roundedNitro ? prev : roundedNitro));
        setSnapshot(world);
      }

      if (!studio.isContextLost()) {
        try {
          studio.renderer.render(scene, camera);
        } catch (err) {
          setWebglError(err instanceof Error ? err.message : 'WebGL render failed');
          return;
        }
      }
      studio.scheduleNextFrame(animate);
    };

    studio.scheduleNextFrame(animate);

    return () => {
      disposed = true;
      if (softPhysicsTimer) window.clearInterval(softPhysicsTimer);
      if (hitMarkerTimerRef.current) window.clearTimeout(hitMarkerTimerRef.current);
      if (recoilBloomTimerRef.current) window.clearTimeout(recoilBloomTimerRef.current);
      window.removeEventListener('resize', onResize);
      vehicleHandles.forEach((e) => {
        scene.remove(e.hbRoot);
        e.hb.mat.dispose();
        e.handle.dispose();
      });
      vehicleHandles.clear();
      aiRacerHandles.forEach((h) => {
        scene.remove(h.root);
        h.dispose();
      });
      aiRacerHandles.clear();
      policeHandles.forEach((e) => {
        scene.remove(e.hbRoot);
        e.hb.mat.dispose();
        e.vehHandle?.dispose();
        e.charHandle?.dispose();
      });
      policeHandles.clear();
      vehiclePool.dispose();
      playerRigs.forEach((r) => r.char.dispose());
      playerRigs.clear();
      creatureRigs.forEach((c) => {
        c.hb.mat.dispose();
        c.creatureRig?.dispose();
        c.npcChar?.dispose();
      });
      creatureRigs.clear();
      glooWallMeshes.clear();
      lootChestMeshes.clear();
      stuntRingMeshes.forEach((e) => e.mat.dispose());
      stuntRingMeshes.clear();
      rgsPropMeshes.clear();
      explosivePropMeshes.clear();
      stickyBombMeshes.clear();
      dynamicRampMeshes.clear();
      destroyedRubbleMeshes.clear();
      expMeshes.forEach((e) => e.mat.dispose());
      missionCoinMeshes.clear();
      blockMeshes.clear();
      fx.dispose();
      tvRig.dispose();
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTex.forEach((t) => t.dispose());
      studio.dispose();
    };
  }, [buildLocalInputPayload, controller, isHost, localPlayerId, retrySeq, sampleAnalogControls, seed]);

  // Nearest Vehicle / Mount Detection
  let nearestVeh: OpenWorldVehicle | null = null;
  let nearestVehDist = Infinity;
  let nearestCreature: WorldCreature | null = null;
  let nearestCreatureDist = Infinity;
  if (!inVehicle && !mountedCreature && me) {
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
    for (const cr of snapshot.creatures) {
      if (!cr.rideable || cr.riderId) continue;
      const d = Math.hypot(cr.x - me.x, cr.z - me.z);
      if (d < nearestCreatureDist) {
        nearestCreatureDist = d;
        nearestCreature = cr;
      }
    }
  }
  const enterVehMaxDist =
    nearestVeh &&
    (isAirCategory(nearestVeh.category) ||
      nearestVeh.category === 'tank' ||
      nearestVeh.category === 'truck' ||
      nearestVeh.category === 'heavy_machinery')
      ? 5.2
      : 3.6;
  const canEnterNearby =
    !inControlMount && (nearestVehDist < enterVehMaxDist || nearestCreatureDist < 3.5);
  const preferMountIcon = Boolean(
    nearestCreature && (!nearestVeh || nearestCreatureDist <= nearestVehDist)
  );
  const nearestModTarget: OpenWorldVehicle | null =
    currentVehicle || (nearestVehDist < 14 ? nearestVeh : null);

  const nearStore = Boolean(
    me && Math.hypot(me.x - WEAPON_STORE_POS.x, me.z - (WEAPON_STORE_POS.z + 8)) < 17.5
  );
  const nearRaceStart = Boolean(
    me &&
      snapshot.streetRace?.status !== 'active' &&
      snapshot.streetRace?.status !== 'countdown' &&
      (snapshot.streetRace?.cooldownSec ?? 0) <= 0 &&
      Math.hypot(me.x - RACE_START_POS.x, me.z - RACE_START_POS.z) < 13
  );
  const activeRace =
    snapshot.streetRace?.status === 'active' || snapshot.streetRace?.status === 'countdown'
      ? snapshot.streetRace
      : null;
  const myRaceCpIdx = activeRace ? activeRace.checkpointByPlayer[localPlayerId] ?? 0 : 0;
  const activeRaceCp =
    activeRace && activeRace.checkpoints[Math.min(myRaceCpIdx, activeRace.checkpoints.length - 1)]
      ? activeRace.checkpoints[Math.min(myRaceCpIdx, activeRace.checkpoints.length - 1)]
      : null;

  const speedKmh = Math.round(Math.abs(me?.speed ?? 0) * 3.8);
  const altitudeM = Math.max(0, Math.round(me?.y ?? 0));
  const gearLabel =
    speedKmh < 2 ? 'N' : speedKmh < 35 ? 'D1' : speedKmh < 75 ? 'D2' : speedKmh < 120 ? 'D3' : 'D4';
  const hpVal = me?.infinityHealth ? 100 : Math.max(0, Math.round(me?.health ?? 100));
  const armorVal = Math.max(0, Math.round(me?.armor ?? 0));
  const staminaVal = Math.max(0, Math.round(me?.stamina ?? 100));
  const unlockedWeapons = me?.unlockedWeapons ?? ['fists', 'pistol', 'shotgun', 'ak47', 'sniper', 'minigun', 'rpg', 'stickybomb', 'grenade'];
  const activeWeaponSpec = WEAPON_CATALOG.find((w) => w.id === (me?.weapon ?? 'pistol')) || WEAPON_CATALOG[1];
  const glooCd = Math.max(0, Math.ceil(me?.glooCooldown ?? 0));
  const isWasted = Boolean(me?.wastedTimer && me.wastedTimer > 0);
  const activeStickyCount = (snapshot.stickyBombs ?? []).filter((sb) => sb.ownerId === localPlayerId).length;
  const isSniperScoped = !inVehicle && !mountedCreature && aimActive && me?.weapon === 'sniper';

  // In-Game 24h Clock synced to Day/Night & elapsed time
  const inGameClock = useMemo(() => {
    const baseMin = snapshot.modifiers.nightMode ? 22 * 60 : 11 * 60;
    const totalMin = (baseMin + Math.floor(snapshot.elapsedMs / 3500)) % (24 * 60);
    const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }, [snapshot.elapsedMs, snapshot.modifiers.nightMode]);

  const rgsExportJson = useMemo(
    () =>
      JSON.stringify(
        {
          houseColor: snapshot.modifiers.houseColor,
          phoneColor: snapshot.modifiers.phoneColor,
          ramps: snapshot.dynamicRamps.map((r) => ({ x: r.x, z: r.z, yaw: r.rotY })),
          props: snapshot.rgsProps.map((p) => ({ kind: p.kind, x: p.x, z: p.z, yaw: p.rotY })),
          blocks: (snapshot.blocks ?? []).map((b) => ({ kind: b.kind, x: b.x, y: b.y, z: b.z })),
        },
        null,
        2
      ),
    [snapshot.blocks, snapshot.dynamicRamps, snapshot.modifiers.houseColor, snapshot.modifiers.phoneColor, snapshot.rgsProps]
  );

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
    key: 'up' | 'down' | 'left' | 'right' | 'boost' | 'descend' | 'wheelie' | 'handbrake' | 'fire'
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
    const baseSens = aimActiveRef.current ? 0.0042 : 0.0065;
    const sens = baseSens * camSensitivityRef.current;
    camYawRef.current -= dx * sens;
    camPitchRef.current = Math.max(-0.22, Math.min(0.88, camPitchRef.current + dy * sens * 0.65));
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

  const camLabels = ['TPP', 'FAR', 'FPP', 'DRONE'] as const;

  return (
    <LandscapeGameShell gameTitle="Bangladesh Bikes Driving 3D">
      <div className="relative h-full w-full overflow-hidden bg-[#0B1120]">
        {/* 3D Viewport */}
        <div
          ref={mountRef}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerEnd}
          onPointerCancel={onCanvasPointerEnd}
          className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
        />
        {webglError && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#0B1120]/96 p-6 text-center text-white">
            <h3 className="font-display text-lg font-bold text-amber-300">
              3D Graphics Context Unavailable
            </h3>
            <p className="mt-1.5 max-w-md text-xs text-slate-300">{webglError}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setWebglError(null);
                  setRetrySeq((n) => n + 1);
                }}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Retry 3D View
              </button>
              <button
                type="button"
                onClick={onExitToLobby}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Back to Lobby
              </button>
            </div>
          </div>
        )}

        {/* SNIPER SCOPE OVERLAY OR TPS CROSSHAIR + RECOIL + RED X HIT MARKER */}
        {isSniperScoped ? (
          <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center bg-black/55">
            <div className="relative flex h-64 w-64 sm:h-72 sm:w-72 items-center justify-center rounded-full border-4 border-emerald-400/75 bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.68)]">
              <div className="absolute inset-x-0 h-px bg-emerald-400/70" />
              <div className="absolute inset-y-0 w-px bg-emerald-400/70" />
              <span className="h-2 w-2 rounded-full bg-rose-500" />
            </div>
          </div>
        ) : (!inVehicle && !mountedCreature && (aimActive || me?.weapon !== 'fists')) || canFireFromVehicle ? (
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

        {/* STREET RACE COUNTDOWN / MODE HUD OVERLAY */}
        {activeRace && activeRace.status === 'countdown' && (
          <div className="pointer-events-none fixed top-16 left-1/2 z-20 -translate-x-1/2 rounded-2xl border border-amber-400/60 bg-[#070D19]/92 px-5 py-2 text-center shadow-2xl">
            <p className="font-mono text-2xl font-black text-amber-400">
              RACE IN {Math.max(1, Math.ceil(activeRace.countdownSec))}
            </p>
          </div>
        )}

        <ModeHudOverlay
          gameMode={snapshot.modifiers.gameMode}
          rampCourse={snapshot.modifiers.rampCourse}
          mission={snapshot.mission}
          dragRace={snapshot.dragRace}
          isSwimming={me?.isSwimming}
          lastJumpDistM={me?.lastJumpDistM}
          bestJumpDistM={me?.bestJumpDistM}
          blockCount={snapshot.blocks?.length ?? 0}
          onRetryDrag={() => queueCommand('start_drag', '1')}
          onSelectRampCourse={(c: MegaRampCourseId) => queueCommand('select_ramp_course', String(c))}
          onPlaceBlock={(k: BlockKind) => queueCommand('place_block', k)}
          onRemoveBlock={() => queueCommand('remove_block', 'last')}
        />

        {/* WASTED -> HOSPITAL OVERLAY */}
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

        {/* === TOP HUD BAR (IBD3D SCREEN-ACCURATE LAYOUT) === */}
        <div className="pointer-events-none absolute top-2 left-2 right-2 z-10 flex items-start justify-between gap-2">
          {/* TOP-LEFT CLUSTER: Interactive Minimap (Click -> Full Map) + Status Bars + Settings Menu + Chat */}
          <div className="pointer-events-auto flex items-start gap-2">
            {/* Interactive Minimap Radar (112x112 mobile / 128x128 desktop) */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="openworld-minimap"
              onClick={() => setMapOpen(true)}
              aria-label="Open Full Interactive Map"
              title="Tap to expand 3-Zone Map & Fast Travel (M)"
              className="relative h-24 w-24 sm:h-28 sm:w-28 shrink-0 overflow-hidden rounded-2xl border-2 border-white/25 bg-[#0e221b]/85 shadow-[0_8px_28px_rgba(0,0,0,0.5)]  hover:border-amber-300 text-left"
            >
              {/* Water Zone */}
              <div
                style={{
                  left: `${toMiniPct(WATER_ZONE.minX)}%`,
                  top: `${toMiniPct(WATER_ZONE.minZ)}%`,
                  width: `${toMiniPct(WATER_ZONE.maxX) - toMiniPct(WATER_ZONE.minX)}%`,
                  height: `${toMiniPct(WATER_ZONE.maxZ) - toMiniPct(WATER_ZONE.minZ)}%`,
                }}
                className="pointer-events-none absolute bg-cyan-600/65"
              />
              <div className="pointer-events-none absolute inset-1.5 rounded-xl border border-dashed border-amber-400/45" />
              {/* Ring Highways & Center Playground on Minimap */}
              <div
                style={{
                  left: `${toMiniPct(-147)}%`,
                  top: `${toMiniPct(-147)}%`,
                  width: `${toMiniPct(147) - toMiniPct(-147)}%`,
                  height: `${toMiniPct(147) - toMiniPct(-147)}%`,
                }}
                className="pointer-events-none absolute border border-slate-500/80"
              />
              <div
                style={{
                  left: `${toMiniPct(-147)}%`,
                  top: `${toMiniPct(21)}%`,
                  width: `${toMiniPct(147) - toMiniPct(-147)}%`,
                }}
                className="pointer-events-none absolute h-0.5 bg-slate-400/80"
              />
              <div
                style={{
                  left: `${toMiniPct(-43)}%`,
                  top: `${toMiniPct(32)}%`,
                  width: `${toMiniPct(43) - toMiniPct(-43)}%`,
                  height: `${toMiniPct(84) - toMiniPct(32)}%`,
                }}
                className="pointer-events-none absolute rounded-xs bg-emerald-500/45 border border-emerald-300/60"
              />

              {/* Airport Runway */}
              <span
                style={{ left: `${toMiniPct(178)}%`, top: `${toMiniPct(-10)}%` }}
                className="absolute h-7 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-slate-300/80 border border-sky-300"
              />
              {/* Dino Park */}
              <span
                style={{ left: `${toMiniPct(DINO_PARK_CENTER.x)}%`, top: `${toMiniPct(DINO_PARK_CENTER.z)}%` }}
                className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-emerald-300 bg-emerald-600/75"
              />
              {/* Military Base */}
              <span
                style={{ left: `${toMiniPct(MILITARY_BASE_CENTER.x)}%`, top: `${toMiniPct(MILITARY_BASE_CENTER.z)}%` }}
                className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-xs border border-lime-400 bg-lime-800/80"
              />
              {/* Petrol Pump / Hospital / Store */}
              <span
                style={{ left: `${toMiniPct(PETROL_PUMP_POS.x)}%`, top: `${toMiniPct(PETROL_PUMP_POS.z)}%` }}
                className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-orange-400"
              />
              <span
                style={{ left: `${toMiniPct(-84)}%`, top: `${toMiniPct(-42)}%` }}
                className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-rose-400"
              />
              <span
                style={{ left: `${toMiniPct(WEAPON_STORE_POS.x)}%`, top: `${toMiniPct(WEAPON_STORE_POS.z)}%` }}
                className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-emerald-400"
              />

              {/* Express Train Marker */}
              <span
                style={{ left: `${toMiniPct(snapshot.train.x)}%`, top: `${toMiniPct(snapshot.train.z)}%` }}
                className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-cyan-300"
              />

              {/* Loot Chests */}
              {(snapshot.lootChests ?? []).map((lc) => (
                <span
                  key={lc.id}
                  style={{ left: `${toMiniPct(lc.x)}%`, top: `${toMiniPct(lc.z)}%` }}
                  className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-amber-300"
                />
              ))}

              {/* Active Race Checkpoint */}
              {activeRaceCp && (
                <span
                  style={{ left: `${toMiniPct(activeRaceCp.x)}%`, top: `${toMiniPct(activeRaceCp.z)}%` }}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400 ring-2 ring-white"
                />
              )}

              {/* Police Units */}
              {snapshot.policeUnits.map((cop) => (
                <span
                  key={cop.id}
                  style={{ left: `${toMiniPct(cop.x)}%`, top: `${toMiniPct(cop.z)}%` }}
                  className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-400 ring-1 ring-rose-500"
                />
              ))}

              {/* Players + Directional Arrow for Local Player */}
              {snapshot.players.map((pl) => {
                const isSelf = pl.id === localPlayerId;
                return isSelf ? (
                  <span
                    key={pl.id}
                    data-testid={`minimap-player-${pl.id}`}
                    style={{
                      left: `${toMiniPct(pl.x)}%`,
                      top: `${toMiniPct(pl.z)}%`,
                      transform: `translate(-50%, -50%) rotate(${-Math.round((pl.rotY * 180) / Math.PI)}deg)`,
                    }}
                    className="absolute z-20 flex items-center justify-center text-white drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]"
                  >
                    <Navigation className="h-3.5 w-3.5 fill-amber-400 text-white" />
                  </span>
                ) : (
                  <span
                    key={pl.id}
                    data-testid={`minimap-player-${pl.id}`}
                    style={{
                      left: `${toMiniPct(pl.x)}%`,
                      top: `${toMiniPct(pl.z)}%`,
                      backgroundColor: pl.color,
                    }}
                    className="absolute z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-950"
                  />
                );
              })}

              <span className="pointer-events-none absolute right-1 bottom-1 flex items-center gap-0.5 rounded bg-black/65 px-1 py-0.5 text-[8px] font-bold text-amber-300">
                <MapIcon className="h-2.5 w-2.5" />
                MAP
              </span>
            </button>

            {/* Compact Status Bars + Menu/Settings + Wanted Stars + Chat */}
            <div className="flex flex-col items-start gap-1.5">
              <div className="flex items-center">
                <div className="flex items-center gap-1.5 rounded-l-2xl border border-r-0 border-white/15 bg-black/50 px-2 py-1.5  shadow-lg">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="openworld-menu-btn"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Settings and Modes"
                    title="Modes & Settings"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:text-amber-400 touch-none select-none"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                  <div className="flex flex-col gap-1 min-w-[78px] sm:min-w-[96px]">
                    {/* Health Bar */}
                    <div className="flex items-center gap-1">
                      <Heart className="h-3 w-3 shrink-0 text-rose-400" />
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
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
                      <span className="font-mono text-[9px] font-bold text-slate-200 tabular-nums">
                        {me?.infinityHealth ? '∞' : hpVal}
                      </span>
                    </div>
                    {/* Armor & Stamina Split Bar */}
                    <div className="flex items-center gap-1">
                      <Shield className="h-2.5 w-2.5 shrink-0 text-sky-400" />
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full bg-sky-400 transition-all"
                          style={{ width: `${Math.min(100, armorVal)}%` }}
                        />
                      </div>
                      <div className="h-1.5 w-8 overflow-hidden rounded-full bg-white/15" title="Stamina">
                        <div
                          className="h-full bg-amber-300 transition-all"
                          style={{ width: `${staminaVal}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                    ৳{me?.cash ?? 0}
                  </span>
                </div>
                <div className="flex items-center rounded-r-2xl border border-l-0 border-white/15 bg-black/50 pr-1 py-1  shadow-lg">
                  <GameChatInbox
                    controller={controller}
                    room={room}
                    localPlayerId={localPlayerId}
                    variant="inline-hud"
                  />
                </div>
              </div>

              {/* Wanted Stars + Contextual Store/Race Actions */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(me?.wantedStars ?? 0) > 0 && (
                  <div className="flex items-center gap-0.5 rounded-lg border border-rose-400/50 bg-[#070D19]/92 px-2 py-1 text-amber-400">
                    <ShieldAlert className="mr-0.5 h-3.5 w-3.5 text-rose-400" />
                    {Array.from({ length: me?.wantedStars ?? 0 }).map((_, idx) => (
                      <Star key={idx} className="h-3 w-3 fill-amber-400" />
                    ))}
                  </div>
                )}
                {nearStore && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setStoreOpen((s) => !s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-500 px-2.5 py-1 text-[10px] font-black text-slate-950 shadow hover:bg-emerald-400"
                  >
                    <ShoppingBag className="h-3 w-3" />
                    Arsenal Store
                  </button>
                )}
                {nearRaceStart && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      queueCommand('start_race', '1');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300/70 bg-sky-500 px-2.5 py-1 text-[10px] font-black text-slate-950 shadow hover:bg-sky-400 touch-none select-none"
                  >
                    <Flag className="h-3 w-3" />
                    Start Race
                  </button>
                )}
                {activeRace && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-[#070D19]/92 px-2 py-1 font-mono text-[10px] font-bold text-amber-300">
                    <Flag className="h-3 w-3" />
                    CP {Math.min(myRaceCpIdx + 1, activeRace.checkpoints.length)}/{activeRace.checkpoints.length} · ৳400
                  </span>
                )}
                {cameraMode === 3 && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/60 bg-[#070D19]/92 px-2 py-1 text-[10px] font-bold text-cyan-300">
                    <Camera className="h-3 w-3" />
                    Free-Fly Drone Active
                  </span>
                )}
              </div>

              <ArsenalStoreModal
                open={storeOpen}
                cash={me?.cash ?? 0}
                unlockedWeapons={unlockedWeapons}
                onClose={() => setStoreOpen(false)}
                onBuy={(itemId) => queueCommand('buy_item', itemId)}
              />
            </div>
          </div>

          {/* TOP-RIGHT CLUSTER: Camera Cycle (C) + Weapon Slot (Weapon Wheel) + Digital Speedometer */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1.5">
              {/* Camera Switch (4 Modes: TPP / FAR / FPP / DRONE) */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="camera-cycle-btn"
                onClick={() => setCameraMode((m) => ((m + 1) % 4) as CameraMode)}
                aria-label="Switch Camera Mode"
                title="Switch Camera (C): TPP / FAR / FPP / DRONE"
                className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-[#070D19]/92 px-2.5 text-xs font-bold text-slate-100 hover:border-amber-400/60 hover:text-amber-300"
              >
                <Camera className="h-4 w-4 text-amber-400" />
                <span className="font-mono text-[10px]">{camLabels[cameraMode]}</span>
              </button>

              {/* Weapon Selector Slot */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="weapon-slot-btn"
                onClick={() => setWeaponWheelOpen(true)}
                aria-label="Open Weapon Wheel"
                title="Switch Weapon"
                className="flex h-10 items-center gap-1.5 rounded-xl border border-amber-400/45 bg-[#070D19]/92 px-2.5 text-xs font-black text-white hover:border-amber-300"
              >
                <Crosshair className="h-4 w-4 text-amber-400" />
                <span className="text-[11px]">{activeWeaponSpec.shortLabel}</span>
                {me?.weapon === 'stickybomb' && activeStickyCount > 0 && (
                  <span className="rounded bg-rose-500 px-1 font-mono text-[9px] font-black text-white">
                    {activeStickyCount}
                  </span>
                )}
              </button>
            </div>

            {/* IBD3D Digital Speedometer + RPM Bar + Gear / Altitude */}
            {(inControlMount || isJetpackMode) && (
              <div
                data-testid="ibd3d-speedometer"
                className="flex flex-col gap-1 rounded-2xl border border-white/20 bg-black/55 px-3 py-1.5  shadow-xl min-w-[132px]"
              >
                <div className="flex items-baseline justify-between gap-2.5 font-mono tabular-nums">
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300 border border-amber-400/35">
                    {isFlyingAir || isJetpackMode ? `${altitudeM}m` : gearLabel}
                  </span>
                  <div className="flex items-baseline gap-1">
                    <span className="text-xl font-black leading-none text-white">{speedKmh}</span>
                    <span className="text-[9px] font-bold text-emerald-400 uppercase">km/h</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-[width] duration-75"
                      style={{ width: `${Math.min(100, Math.round((speedKmh / 180) * 100))}%` }}
                    />
                  </div>
                  {currentVehicle && (
                    <span className="inline-flex items-center gap-0.5 font-mono text-[9px] font-bold text-slate-300">
                      <Users className="h-2.5 w-2.5 text-amber-300" />
                      {occCount}/{currentVehicle.maxSeats ?? 2}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Friend Distance List */}
            {otherPlayersWithDist.length > 0 && (
              <div className="flex flex-col gap-0.5 rounded-xl border border-white/15 bg-[#070D19]/92 px-2 py-1 text-[10px]">
                {otherPlayersWithDist.slice(0, 3).map((op) => (
                  <div key={op.id} className="flex items-center justify-between gap-2">
                    <span className="flex max-w-[74px] items-center gap-1 truncate font-semibold text-slate-200">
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

        {/* === 8-APP BD3D SMARTPHONE === */}
        <PhoneCheatModal
          open={phoneOpen}
          modifiers={snapshot.modifiers}
          hasJetpack={Boolean(me?.hasJetpack)}
          infinityHealth={Boolean(me?.infinityHealth)}
          currentOutfit={me?.outfitId ?? 'casual'}
          currentScale={me?.scaleMode ?? 'normal'}
          activeVehicle={nearestModTarget}
          train={snapshot.train}
          activeStickyCount={activeStickyCount}
          streetRaceStatus={snapshot.streetRace?.status ?? 'idle'}
          inGameClock={inGameClock}
          rgsExportJson={rgsExportJson}
          onClose={() => setPhoneOpen(false)}
          onDialCheat={(code) => queueCommand('cheat', code)}
          onRgsTextCommand={(cmd) => queueCommand('rgs_text', cmd)}
          onSpawnRgsProp={(kind: RgsPropKind) => queueCommand('rgs_prop', kind)}
          onClearRgsProps={() => queueCommand('rgs_clear', 'all')}
          onLoadRgsPreset={(presetId) => queueCommand('rgs_preset', presetId)}
          onSaveWorld={() => {
            void persistCurrentWorld();
          }}
          onLoadWorld={() => {
            void reloadWorldFromDb();
          }}
          onImportRgsJson={(jsonText) => {
            try {
              const parsed = JSON.parse(jsonText);
              queueCommand('hydrate_world', JSON.stringify(parsed));
              return true;
            } catch {
              return false;
            }
          }}
          onModVehicle={(patch: Partial<VehicleModState> & { color?: string }) =>
            queueCommand('mod_vehicle', JSON.stringify(patch))
          }
          onTrainControl={(action) => queueCommand('train_ctrl', action)}
          onDetonateSticky={() => queueCommand('detonate_sticky', 'all')}
          onEquipStickyWeapon={() => queueCommand('weapon', 'stickybomb')}
          onStartRace={() => queueCommand('start_race', '1')}
          rampCourse={snapshot.modifiers.rampCourse}
          missionState={snapshot.mission}
          dragRace={snapshot.dragRace}
          onStartMission={(m: MissionType) => queueCommand('start_mission', m)}
          onSelectRampCourse={(c: MegaRampCourseId) => queueCommand('select_ramp_course', String(c))}
          onStartDrag={() => queueCommand('start_drag', '1')}
          onChangeGameMode={(mode: GameModeId) => queueCommand('game_mode', mode)}
          onSelectOutfit={(outfit) => queueCommand('outfit', outfit)}
          onSelectScale={(scale: PlayerScaleMode) => queueCommand('scale', scale)}
          onToggleDrone={() => setCameraMode((m) => (m === 3 ? 0 : 3))}
        />

        {/* === SETTINGS / MAP / WEAPON MODALS === */}
        <SettingsAndModeModal
          open={settingsOpen}
          graphicsQuality={graphicsQuality}
          cameraSensitivity={cameraSensitivity}
          controlLayout={controlLayout}
          sfxVolume={sfxVolume}
          gameMode={snapshot.modifiers.gameMode}
          rampCourse={snapshot.modifiers.rampCourse}
          nightMode={snapshot.modifiers.nightMode}
          onClose={() => setSettingsOpen(false)}
          onChangeGraphics={setGraphicsQuality}
          onChangeSensitivity={setCameraSensitivity}
          onChangeControlLayout={setControlLayout}
          onChangeVolume={setSfxVolume}
          onChangeGameMode={(mode: GameModeId) => queueCommand('game_mode', mode)}
          onSelectRampCourse={(c: MegaRampCourseId) => queueCommand('select_ramp_course', String(c))}
          onToggleNight={() => queueCommand('cheat', '9')}
          onOpenFullMap={() => setMapOpen(true)}
          onExitToLobby={handleExit}
        />

        <FullWorldMapModal
          open={mapOpen}
          snapshot={snapshot}
          localPlayerId={localPlayerId}
          onClose={() => setMapOpen(false)}
          onTeleport={(spotId) => queueCommand('teleport', spotId)}
        />

        <WeaponWheelModal
          open={weaponWheelOpen}
          activeWeapon={me?.weapon ?? 'pistol'}
          unlockedWeapons={unlockedWeapons}
          grenadeCount={me?.grenades ?? 0}
          onClose={() => setWeaponWheelOpen(false)}
          onSelectWeapon={(wid: WeaponId) => queueCommand('weapon', wid)}
        />

        {/* === BOTTOM-LEFT: BD3D PHONE (P) + HORN/SIREN + JOYSTICK OR STEERING PAD/WHEEL === */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col items-start gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="open-phone-btn"
              onClick={() => {
                setPhoneOpen((v) => !v);
                setPhoneBadgeCount(0);
              }}
              className={`relative flex h-12 w-10 flex-col items-center justify-between rounded-xl border-2 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition-transform active:scale-95 touch-none select-none ${
                phoneOpen
                  ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                  : 'border-slate-300/60 bg-gradient-to-b from-[#111c33] to-[#060b16] text-emerald-400 hover:border-emerald-400'
              }`}
              title="Open BD3D Smartphone (P)"
            >
              <span className="h-0.5 w-3 rounded-full bg-current opacity-60" />
              <Phone className="h-4 w-4" />
              <span className="h-1 w-1 rounded-full bg-current opacity-60" />
              {phoneBadgeCount > 0 && !phoneOpen && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[9px] font-black text-slate-950 shadow">
                  {phoneBadgeCount}
                </span>
              )}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={triggerHorn}
              aria-label="Horn or Siren"
              title="Horn / Police Siren (H)"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-[#070D19]/88 text-slate-200 hover:text-amber-300 active:scale-95 touch-none select-none"
            >
              <Megaphone className="h-4 w-4" />
            </button>
          </div>

          <div className="pointer-events-auto">
            {!inControlMount || cameraMode === 3 ? (
              <VirtualJoystick
                label={cameraMode === 3 ? 'Drone Move' : 'Walk / Sprint'}
                onChange={(vec) => {
                  joystickRef.current = vec;
                }}
              />
            ) : isDriver || mountedCreature ? (
              controlLayout === 'wheel' && !isFlyingAir ? (
                <TouchSteeringWheel
                  onSteer={(val) => {
                    wheelTurnRef.current = val;
                  }}
                />
              ) : controlLayout === 'tilt' && !isFlyingAir ? (
                <div className="rounded-xl border border-sky-400/40 bg-[#070D19]/90 px-3 py-2 text-[11px] font-bold text-sky-300">
                  Tilt Gyro Steering Active
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Steer Left"
                    {...holdKey('left')}
                    className="flex h-14 w-16 sm:h-16 sm:w-20 items-center justify-center rounded-2xl border-2 border-white/25 bg-black/45 text-white shadow-xl  transition-all duration-100 active:scale-95 active:border-amber-400 active:bg-amber-500/45 select-none touch-none"
                  >
                    <ArrowLeft className="h-8 w-8 drop-shadow" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Steer Right"
                    {...holdKey('right')}
                    className="flex h-14 w-16 sm:h-16 sm:w-20 items-center justify-center rounded-2xl border-2 border-white/25 bg-black/45 text-white shadow-xl  transition-all duration-100 active:scale-95 active:border-amber-400 active:bg-amber-500/45 select-none touch-none"
                  >
                    <ArrowRight className="h-8 w-8 drop-shadow" />
                  </button>
                </div>
              )
            ) : (
              <div className="rounded-xl border border-amber-400/40 bg-[#070D19]/92 px-3 py-2 text-[11px] font-bold text-amber-300">
                Gunner Seat ({occCount}/{currentVehicle?.maxSeats ?? 2}) — Drag to Aim &amp; Hold FIRE
              </div>
            )}
          </div>
        </div>

        {/* === BOTTOM-RIGHT: CONTEXT-ADAPTIVE ACTION CONTROLS === */}
        <div className="pointer-events-auto absolute bottom-3 right-3 z-20 flex items-end gap-2">
          {cameraMode === 3 ? (
            <div className="flex items-end gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                aria-label="Drone Down"
                {...holdKey('descend')}
                className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-sky-300 bg-sky-500 text-slate-950 shadow-lg active:scale-95 select-none touch-none"
              >
                <ChevronsDown className="h-6 w-6" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Drone Up"
                {...holdKey('boost')}
                className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-amber-300 bg-amber-500 text-slate-950 shadow-lg active:scale-95 select-none touch-none"
              >
                <ChevronsUp className="h-6 w-6" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setCameraMode(0)}
                className="flex h-14 items-center gap-1.5 rounded-2xl border-2 border-rose-300 bg-rose-600 px-3 text-xs font-black text-white shadow-lg active:scale-95 select-none touch-none"
              >
                Exit Drone
              </button>
            </div>
          ) : !inControlMount ? (
            <div className="flex flex-col items-end gap-2">
              {/* Compact translucent utility strip */}
              <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/65 px-2 py-1 shadow-lg">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setAimActive((a) => !a)}
                  aria-label="Toggle Aim or Scope"
                  title="Aim / Scope"
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors active:scale-95 select-none touch-none ${
                    aimActive ? 'bg-amber-400 text-slate-950' : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Target className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={triggerPunch}
                  aria-label="Fist Punch"
                  title="Punch / Melee"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-amber-300 hover:bg-white/10 active:scale-95 select-none touch-none"
                >
                  <Hand className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={triggerThrowGrenade}
                  disabled={(me?.grenades ?? 0) <= 0}
                  aria-label="Throw Grenade"
                  title="Grenade"
                  className="relative flex h-8 w-8 items-center justify-center rounded-full text-slate-200 hover:bg-white/10 active:scale-95 disabled:opacity-40 select-none touch-none"
                >
                  <Bomb className="h-4 w-4" />
                  <span className="absolute -top-0.5 -right-0.5 rounded-full bg-amber-500 px-1 font-mono text-[8px] font-black text-slate-950">
                    {me?.grenades ?? 0}
                  </span>
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={triggerDeployGloo}
                  disabled={glooCd > 0}
                  aria-label="Deploy Gloo Wall"
                  title="Shield Wall"
                  className="relative flex h-8 w-8 items-center justify-center rounded-full text-cyan-300 hover:bg-white/10 active:scale-95 disabled:opacity-45 select-none touch-none"
                >
                  <Shield className="h-4 w-4" />
                  {glooCd > 0 && (
                    <span className="absolute -bottom-1 rounded bg-slate-950 px-1 font-mono text-[8px] font-bold text-cyan-300">
                      {glooCd}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={triggerEmoteDance}
                  aria-label="Emote Dance"
                  title="Dance"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-pink-300 hover:bg-white/10 active:scale-95 select-none touch-none"
                >
                  <Music className="h-4 w-4" />
                </button>
              </div>

              {/* Clean ergonomic primary action cluster */}
              <div className="flex items-end gap-2">
                {canEnterNearby && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="vehicle-enter-btn"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      triggerToggleVehicle();
                    }}
                    aria-label={preferMountIcon ? 'Mount Creature' : 'Enter Vehicle'}
                    title="Enter / Mount (E)"
                    className="flex h-12 min-w-[52px] items-center justify-center gap-1 rounded-full border-2 border-emerald-300 bg-emerald-500/95 px-3 text-xs font-black text-slate-950 shadow-xl active:scale-95 select-none touch-none"
                  >
                    {preferMountIcon ? (
                      <Sparkles className="h-5 w-5" />
                    ) : nearestVeh && isAirCategory(nearestVeh.category) ? (
                      <Plane className="h-5 w-5" />
                    ) : nearestVeh?.category === 'boat' ? (
                      <Ship className="h-5 w-5" />
                    ) : nearestVeh && isTwoWheelerCategory(nearestVeh.category) ? (
                      <Bike className="h-5 w-5" />
                    ) : (
                      <Car className="h-5 w-5" />
                    )}
                    {nearestVeh?.driverId && !preferMountIcon && (
                      <span className="font-mono text-[10px]">
                        {1 + (nearestVeh.passengerIds?.length ?? 0)}/{nearestVeh.maxSeats ?? 2}
                      </span>
                    )}
                  </button>
                )}

                <GameActionButton
                  label={isJetpackMode ? 'Fly Up' : 'Hold Sprint'}
                  iconOnly
                  icon={isJetpackMode ? <Flame className="h-5 w-5 text-amber-300" /> : <Footprints className="h-5 w-5 text-amber-300" />}
                  onHoldChange={(held) => {
                    localInputRef.current.boost = held;
                  }}
                  className="h-12 w-12 rounded-full border border-white/25 bg-slate-950/75"
                />
                <GameActionButton
                  label="Jump"
                  iconOnly
                  icon={<ArrowUp className="h-5 w-5 text-sky-300" />}
                  onPress={triggerJump}
                  className="h-12 w-12 rounded-full border border-white/25 bg-slate-950/75"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="foot-fire-btn"
                  aria-label={me?.weapon === 'fists' ? 'Punch' : 'Fire Weapon'}
                  title={me?.weapon === 'fists' ? 'Punch / Kick' : 'Fire / Throw'}
                  {...holdKey('fire')}
                  className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-rose-300/80 bg-rose-600/85 text-white shadow-xl active:scale-95 select-none touch-none"
                >
                  <Crosshair className="h-6 w-6" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-end gap-2">
              {isDrivingTank && (
                <div className="relative flex flex-col items-center">
                  <span className="mb-0.5 inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-300">
                    <RotateCw className="h-2.5 w-2.5" />
                    Turret
                  </span>
                  <div className="origin-bottom scale-[0.72]">
                    <VirtualJoystick
                      label="Turret 360"
                      onChange={(vec) => {
                        turretJoystickRef.current = vec;
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="vehicle-exit-btn"
                    aria-label="Exit Vehicle"
                    title="Exit / Dismount (E)"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      triggerToggleVehicle();
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-amber-300/80 bg-[#0F172A] text-amber-300 shadow-lg active:scale-95 select-none touch-none"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>

                  {isDriver && !mountedCreature && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={triggerToggleHeadlights}
                      aria-label="Toggle Headlights"
                      title="Headlights (L)"
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 shadow-lg active:scale-95 select-none touch-none ${
                        currentVehicle?.mods?.headlightsOn
                          ? 'border-amber-300 bg-amber-400 text-slate-950'
                          : 'border-white/20 bg-[#0F172A] text-slate-300'
                      }`}
                    >
                      <Lightbulb className="h-4 w-4" />
                    </button>
                  )}

                  {canFireFromVehicle && (
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="vehicle-fire-btn"
                      aria-label={
                        mountedCreature?.kind === 'dragon'
                          ? 'Dragon Fire Breath'
                          : canDropAirMissiles
                          ? 'Drop Missile'
                          : isDrivingTank
                          ? 'Fire Cannon'
                          : 'Fire'
                      }
                      title={
                        mountedCreature?.kind === 'dragon'
                          ? 'Fire Breath'
                          : canDropAirMissiles
                          ? 'Fire Missile'
                          : isDrivingTank
                          ? 'Fire Tank Cannon'
                          : 'Fire'
                      }
                      {...holdKey('fire')}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-rose-300 bg-rose-600 text-white shadow-lg active:scale-95 select-none touch-none"
                    >
                      {mountedCreature?.kind === 'dragon' ? (
                        <Flame className="h-4 w-4" />
                      ) : canDropAirMissiles || isDrivingTank ? (
                        <Rocket className="h-4 w-4" />
                      ) : (
                        <Crosshair className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  {isDriver && isRidingBike && (
                    <GameActionButton
                      label="Wheelie"
                      iconOnly
                      variant="primary"
                      icon={<TrendingUp className="h-4 w-4" />}
                      onHoldChange={(held) => {
                        localInputRef.current.wheelie = held;
                      }}
                      className="h-10 w-10"
                    />
                  )}

                  {isDriver && !isFlyingAir && !mountedCreature && currentVehicle?.category !== 'boat' && (
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Handbrake Drift"
                      title="Handbrake / Drift (Space)"
                      {...holdKey('handbrake')}
                      className="flex h-10 px-2.5 items-center justify-center rounded-xl border-2 border-amber-400/70 bg-[#0F172A] text-[10px] font-black text-amber-300 shadow-lg active:scale-95 active:bg-amber-500 active:text-slate-950 select-none touch-none"
                    >
                      DRIFT
                    </button>
                  )}

                  {isDriver && isFlyingAir && !isDrivingHeli && (
                    <GameActionButton
                      label="Descend"
                      iconOnly
                      icon={<ArrowDown className="h-4 w-4" />}
                      onHoldChange={(held) => {
                        localInputRef.current.descend = held;
                      }}
                      className="h-10 w-10"
                    />
                  )}
                </div>

                {(isDriver || mountedCreature) && isDrivingHeli ? (
                  <div className="grid grid-cols-2 gap-1.5" data-testid="heli-flight-pad">
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Fly Forward"
                      {...holdKey('up')}
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-emerald-300 bg-emerald-500 text-slate-950 shadow-lg active:scale-95 select-none touch-none"
                    >
                      <ArrowUp className="h-6 w-6" />
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Fly Backward"
                      {...holdKey('down')}
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-rose-400/75 bg-rose-600/85 text-white shadow-lg active:scale-95 select-none touch-none"
                    >
                      <ArrowDown className="h-6 w-6" />
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Ascend Up"
                      {...holdKey('boost')}
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-amber-300 bg-amber-500 text-slate-950 shadow-lg active:scale-95 select-none touch-none"
                    >
                      <ChevronsUp className="h-6 w-6" />
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Descend Down"
                      {...holdKey('descend')}
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-sky-300 bg-sky-500 text-slate-950 shadow-lg active:scale-95 select-none touch-none"
                    >
                      <ChevronsDown className="h-6 w-6" />
                    </button>
                  </div>
                ) : (
                  (isDriver || mountedCreature) && (
                    <div className="flex items-end gap-1.5">
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label="Brake or Reverse"
                        title="Brake / Reverse / Stoppie"
                        {...holdKey('down')}
                        className="flex h-14 w-14 flex-col items-center justify-between rounded-xl border-2 border-rose-400/75 bg-gradient-to-b from-slate-800/90 to-rose-950/90 p-1.5 text-rose-200 shadow-xl  active:scale-95 active:border-rose-300 select-none touch-none"
                      >
                        <span className="h-1 w-9 rounded-full bg-rose-400/50" />
                        <span className="h-1 w-9 rounded-full bg-rose-400/35" />
                        <span className="text-[9px] font-black tracking-wider text-rose-300">BRAKE</span>
                      </button>
                      {!isFlyingAir && !mountedCreature && (
                        <div
                          aria-label="Nitro Gauge"
                          className="flex h-14 w-2 items-start overflow-hidden rounded-full border border-white/20 bg-black/65"
                        >
                          <div
                            className="w-full bg-gradient-to-b from-amber-300 to-orange-500 transition-[height] duration-75"
                            style={{ height: `${nitroPct}%` }}
                          />
                        </div>
                      )}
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
                          if (!isFlyingAir && !mountedCreature && nitroPctRef.current > 2) {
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
                        className="flex h-14 w-12 items-center justify-center rounded-xl border-2 border-amber-300/90 bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 shadow-xl active:scale-95 select-none touch-none"
                      >
                        {isFlyingAir ? <ArrowUp className="h-6 w-6" /> : <Flame className="h-6 w-6" />}
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="gas-btn"
                        aria-label="Accelerate"
                        title="Accelerate"
                        {...holdKey('up')}
                        className="flex h-20 w-13 sm:w-14 flex-col items-center justify-between rounded-xl border-2 border-emerald-300/85 bg-gradient-to-b from-slate-800/90 via-emerald-950/90 to-emerald-900/95 p-1.5 text-emerald-300 shadow-2xl  active:scale-95 active:border-emerald-200 select-none touch-none"
                      >
                        <span className="h-1 w-8 rounded-full bg-emerald-400/60" />
                        <span className="h-1 w-8 rounded-full bg-emerald-400/45" />
                        <span className="h-1 w-8 rounded-full bg-emerald-400/35" />
                        <span className="text-[9px] font-black tracking-wider text-emerald-300">GAS</span>
                      </button>
                    </div>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </LandscapeGameShell>
  );
}
