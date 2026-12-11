'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Car,
  ChevronDown,
  ChevronUp,
  Star,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { soundFx } from '@/lib/audio/soundFx';
import { GameActionButton, JoystickVector, VirtualJoystick } from '@/components/VirtualGamepad';
import {
  createLowPolyCar,
  createRunnerAvatar,
  createStudioRenderer,
  RunnerRig,
} from '@/lib/three/sceneKit';
import {
  createInitialOpenWorld,
  generateCityLayout,
  stepOpenWorld,
} from './engine';
import { OpenWorldInput, OpenWorldPlayer, OpenWorldSnapshot, WORLD_HALF_SIZE } from './types';

interface OpenWorld3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  seed: number;
  onExitToLobby: () => void;
}

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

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
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const layout = useMemo(() => generateCityLayout(seed), [seed]);
  const [snapshot, setSnapshot] = useState<OpenWorldSnapshot>(() =>
    createInitialOpenWorld(room.players, seed)
  );

  const worldRef = useRef<OpenWorldSnapshot>(createInitialOpenWorld(room.players, seed));
  const remoteTargetRef = useRef<OpenWorldSnapshot>(createInitialOpenWorld(room.players, seed));
  const inputsMapRef = useRef<Map<string, OpenWorldInput>>(new Map());

  // Local continuous input state (keyboard + multi-touch joystick)
  const joystickRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const localInputRef = useRef<{
    up: boolean;
    down: boolean;
    left: boolean;
    right: boolean;
    boost: boolean;
    jumpQueued: boolean;
    toggleVehicleQueued: boolean;
  }>({
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
    jumpQueued: false,
    toggleVehicleQueued: false,
  });

  const toggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  const triggerToggleVehicle = useCallback(() => {
    localInputRef.current.toggleVehicleQueued = true;
    soundFx.playDash();
  }, []);

  const triggerJump = useCallback(() => {
    localInputRef.current.jumpQueued = true;
    soundFx.playJump();
  }, []);

  // Release button focus on mount so Space/Arrows always control the game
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
      localInputRef.current.boost = false;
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
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || key === 'shift') {
        localInputRef.current.boost = true;
      } else if (e.code === 'Space' || key === ' ') {
        e.preventDefault();
        if (!e.repeat) {
          localInputRef.current.jumpQueued = true;
        }
        localInputRef.current.boost = true;
      } else if (e.code === 'KeyE' || e.code === 'KeyF' || key === 'e' || key === 'f') {
        e.preventDefault();
        if (!e.repeat) {
          triggerToggleVehicle();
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
      if (
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'Space' ||
        key === 'shift' ||
        key === ' '
      ) {
        localInputRef.current.boost = false;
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
  }, [triggerToggleVehicle]);

  // Network handlers
  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameInput: (playerId, payload) => {
        if (!isHost) return;
        const inc = payload as OpenWorldInput;
        const prev = inputsMapRef.current.get(playerId);
        inputsMapRef.current.set(playerId, {
          forward: inc.forward,
          turn: inc.turn,
          boost: inc.boost,
          jump: Boolean(prev?.jump || inc.jump),
          toggleVehicle: Boolean(prev?.toggleVehicle || inc.toggleVehicle),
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

  // Send local continuous input (keyboard + joystick blended) to host at 30Hz
  useEffect(() => {
    const timer = window.setInterval(() => {
      const li = localInputRef.current;
      const joy = joystickRef.current;
      const keyForward = (li.up ? 1 : 0) - (li.down ? 1 : 0);
      const keyTurn = (li.right ? 1 : 0) - (li.left ? 1 : 0);
      const forward = Math.max(-1, Math.min(1, keyForward + joy.y));
      const turn = Math.max(-1, Math.min(1, keyTurn + joy.x));
      const payload: OpenWorldInput = {
        forward,
        turn,
        boost: li.boost,
        jump: li.jumpQueued,
        toggleVehicle: li.toggleVehicleQueued,
      };
      li.jumpQueued = false;
      li.toggleVehicleQueued = false;
      controller.sendGameInput(payload);
    }, 33);
    return () => window.clearInterval(timer);
  }, [controller]);

  // Host 30Hz authoritative Open World physics simulation
  useEffect(() => {
    if (!isHost) return;
    let lastTime = performance.now();
    let tick = 0;

    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTime) / 1000));
      lastTime = now;

      const { next, starCollectedBy } = stepOpenWorld(
        worldRef.current,
        layout,
        inputsMapRef.current,
        dt
      );
      // Clear edge-triggered flags after applying
      inputsMapRef.current.forEach((v) => {
        v.jump = false;
        v.toggleVehicle = false;
      });
      worldRef.current = next;

      if (starCollectedBy.includes(localPlayerId)) {
        soundFx.playOrb();
      }

      tick++;
      controller.broadcastGameState(tick, next);
    }, 33);

    return () => window.clearInterval(timer);
  }, [controller, isHost, layout, localPlayerId]);

  // Dedicated Three.js Open World City Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xbae6fd);
    scene.fog = new THREE.Fog(0xbae6fd, 75, 210);

    const camera = new THREE.PerspectiveCamera(
      60,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.3,
      300
    );

    const studio = createStudioRenderer(container, scene);

    // Warm sun + cool sky hemisphere fill
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x3f6212, 1.0);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.45);
    sun.position.set(45, 70, 35);
    if (!studio.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -95;
      sun.shadow.camera.right = 95;
      sun.shadow.camera.top = 95;
      sun.shadow.camera.bottom = -95;
      sun.shadow.bias = -0.0005;
    }
    scene.add(sun);

    // Extended natural grassland ground plane (fades smoothly into horizon fog)
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 460),
      new THREE.MeshStandardMaterial({ color: 0x3f6f46, roughness: 0.95 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    scene.add(grass);

    // Asphalt Road Grid at Y = 0.04 (no Z-fighting)
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x262e3d, roughness: 0.88 });
    const dashMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 });
    const roadCoords = [-60, -20, 20, 60];
    for (const coord of roadCoords) {
      const roadNS = new THREE.Mesh(new THREE.BoxGeometry(11, 0.06, 215), roadMat);
      roadNS.position.set(coord, 0.03, 0);
      roadNS.receiveShadow = true;
      scene.add(roadNS);

      const roadEW = new THREE.Mesh(new THREE.BoxGeometry(215, 0.06, 11), roadMat);
      roadEW.position.set(0, 0.035, coord);
      roadEW.receiveShadow = true;
      scene.add(roadEW);
    }

    // Road center dashes via InstancedMesh
    const dashGeo = new THREE.BoxGeometry(0.32, 0.03, 2.8);
    const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, roadCoords.length * 2 * 26);
    const dummy = new THREE.Object3D();
    let dIdx = 0;
    for (const coord of roadCoords) {
      for (let i = -12; i <= 12; i++) {
        dummy.position.set(coord, 0.07, i * 8);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashInst.setMatrixAt(dIdx++, dummy.matrix);

        dummy.position.set(i * 8, 0.075, coord);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.updateMatrix();
        dashInst.setMatrixAt(dIdx++, dummy.matrix);
      }
    }
    dashInst.instanceMatrix.needsUpdate = true;
    scene.add(dashInst);

    // Central Spawn Plaza & Fountain Landmark
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(15.5, 16, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 })
    );
    plaza.position.y = 0.07;
    plaza.receiveShadow = true;
    scene.add(plaza);

    const fountainBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.6, 0.7, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 })
    );
    fountainBase.position.y = 0.4;
    scene.add(fountainBase);

    const fountainWater = new THREE.Mesh(
      new THREE.CylinderGeometry(2.7, 2.7, 0.25, 16),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.15,
        metalness: 0.35,
      })
    );
    fountainWater.position.y = 0.72;
    scene.add(fountainWater);

    // Procedural Building Window Facade Texture (SRGBColorSpace + max anisotropy)
    const facadeCanvas = document.createElement('canvas');
    facadeCanvas.width = 128;
    facadeCanvas.height = 256;
    const fctx = facadeCanvas.getContext('2d');
    if (fctx) {
      fctx.fillStyle = '#cbd5e1';
      fctx.fillRect(0, 0, 128, 256);
      fctx.fillStyle = '#0f172a';
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 4; col++) {
          fctx.fillRect(10 + col * 29, 12 + row * 30, 18, 18);
        }
      }
    }
    const facadeTex = new THREE.CanvasTexture(facadeCanvas);
    facadeTex.colorSpace = THREE.SRGBColorSpace;
    facadeTex.wrapS = THREE.RepeatWrapping;
    facadeTex.wrapT = THREE.RepeatWrapping;
    facadeTex.anisotropy = studio.renderer.capabilities.getMaxAnisotropy();

    // Low-poly Composite Buildings (tower + procedural window facade + roof parapet + rooftop AC)
    const acMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.35 });
    for (const b of layout.buildings) {
      const grp = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: facadeTex,
        roughness: 0.55,
        metalness: 0.18,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: b.roofAccent,
        roughness: 0.32,
        metalness: 0.4,
      });

      const tower = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), bodyMat);
      tower.position.y = b.h / 2;
      tower.castShadow = true;
      tower.receiveShadow = true;
      grp.add(tower);

      const roofCap = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.5, 0.55, b.d + 0.5),
        accentMat
      );
      roofCap.position.y = b.h + 0.25;
      grp.add(roofCap);

      const roofUnit = new THREE.Mesh(
        new THREE.BoxGeometry(b.w * 0.32, 1.1, b.d * 0.32),
        acMat
      );
      roofUnit.position.set(b.w * 0.15, b.h + 0.95, -b.d * 0.12);
      grp.add(roofUnit);

      grp.position.set(b.x, 0, b.z);
      scene.add(grp);
    }

    // Instanced Low-Poly Trees (Trunk + 2-tier foliage cones)
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.45, 2.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
    const leafGeo = new THREE.ConeGeometry(2.1, 4.6, 7);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, layout.treeSpots.length);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, layout.treeSpots.length);
    const leafColor = new THREE.Color();

    layout.treeSpots.forEach((spot, i) => {
      dummy.position.set(spot.x, 1.1 * spot.scale, spot.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(spot.scale, spot.scale, spot.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(spot.x, 4.0 * spot.scale, spot.z);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);

      leafColor.setHSL(0.36 + ((i % 5) - 2) * 0.015, 0.55, 0.28 + (i % 3) * 0.04);
      leaves.setColorAt(i, leafColor);
    });
    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    scene.add(trunks, leaves);

    // Stunt Jump Ramps
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.4,
      metalness: 0.35,
    });
    for (const r of layout.ramps) {
      const slopeAngle = Math.atan2(r.h, r.l);
      const slopeLen = Math.hypot(r.l, r.h);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.35, slopeLen), rampMat);
      mesh.position.set(r.x, r.h / 2, r.z);
      mesh.rotation.y = r.rotY;
      mesh.rotateX(slopeAngle);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    // Collectible City Stars
    const starMeshes = new Map<number, THREE.Mesh>();
    const starGeo = new THREE.OctahedronGeometry(0.95, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.8,
    });
    for (const s of worldRef.current.stars) {
      const m = new THREE.Mesh(starGeo, starMat);
      m.position.set(s.x, s.y, s.z);
      scene.add(m);
      starMeshes.set(s.id, m);
    }

    // Drivable Low-Poly Vehicles
    const carMeshes = new Map<string, { root: THREE.Group; wheels: THREE.Mesh[] }>();
    for (const v of worldRef.current.vehicles) {
      const car = createLowPolyCar(v.color);
      car.root.position.set(v.x, v.y, v.z);
      car.root.rotation.y = v.rotY;
      scene.add(car.root);
      carMeshes.set(v.id, car);
    }

    // Player Avatars
    const playerRigs = new Map<string, RunnerRig>();
    const ensureRig = (p: OpenWorldPlayer) => {
      let rig = playerRigs.get(p.id);
      if (!rig) {
        rig = createRunnerAvatar(p.color, `P${p.slot} ${p.name}`);
        scene.add(rig.root);
        playerRigs.set(p.id, rig);
      }
      return rig;
    };
    worldRef.current.players.forEach(ensureRig);

    // Position camera directly behind local player on frame 0
    const initialMe =
      worldRef.current.players.find((p) => p.id === localPlayerId) || worldRef.current.players[0];
    if (initialMe) {
      camera.position.set(
        initialMe.x + Math.sin(initialMe.rotY) * 7.2,
        initialMe.y + 3.8,
        initialMe.z + Math.cos(initialMe.rotY) * 7.2
      );
      camera.lookAt(
        initialMe.x - Math.sin(initialMe.rotY) * 6,
        initialMe.y + 1.6,
        initialMe.z - Math.cos(initialMe.rotY) * 6
      );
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

      if (!isHost) {
        const target = remoteTargetRef.current;
        const cur = worldRef.current;
        const lerp = Math.min(1, dt * 16);

        const blendedPlayers = target.players.map((tp) => {
          const cp = cur.players.find((x) => x.id === tp.id);
          if (!cp) return tp;
          return {
            ...tp,
            x: cp.x + (tp.x - cp.x) * lerp,
            y: cp.y + (tp.y - cp.y) * lerp,
            z: cp.z + (tp.z - cp.z) * lerp,
          };
        });
        const blendedVehicles = target.vehicles.map((tv) => {
          const cv = cur.vehicles.find((x) => x.id === tv.id);
          if (!cv) return tv;
          return {
            ...tv,
            x: cv.x + (tv.x - cv.x) * lerp,
            y: cv.y + (tv.y - cv.y) * lerp,
            z: cv.z + (tv.z - cv.z) * lerp,
          };
        });
        worldRef.current = {
          ...target,
          players: blendedPlayers,
          vehicles: blendedVehicles,
        };
      }

      const world = worldRef.current;

      // Animate Stars
      for (const s of world.stars) {
        const mesh = starMeshes.get(s.id);
        if (mesh) {
          mesh.visible = s.active;
          mesh.rotation.y += dt * 2.2;
          mesh.position.y = s.y + Math.sin(now * 0.003 + s.id) * 0.3;
        }
      }

      // Sync Vehicles & spin wheels
      for (const v of world.vehicles) {
        const cm = carMeshes.get(v.id);
        if (cm) {
          cm.root.position.set(v.x, v.y, v.z);
          cm.root.rotation.y = v.rotY;
          for (const w of cm.wheels) {
            w.rotation.x -= v.speed * dt * 1.4;
          }
        }
      }

      // Sync Players (hide on-foot avatar when inside a car)
      const stride = now * 0.012;
      for (const p of world.players) {
        const rig = ensureRig(p);
        rig.root.visible = !p.vehicleId;
        if (!p.vehicleId) {
          rig.root.position.set(p.x, p.y, p.z);
          rig.root.rotation.y = p.rotY;
          const moving = Math.abs(p.speed) > 0.6;
          const swing = moving ? Math.sin(stride + p.slot) * 0.75 : 0;
          rig.leftLeg.rotation.x = swing;
          rig.rightLeg.rotation.x = -swing;
          rig.leftArm.rotation.x = -swing * 0.75;
          rig.rightArm.rotation.x = swing * 0.75;
        }
      }

      // Smooth 3rd-person Chase Camera (pulls back smoothly when driving a car!)
      const me = world.players.find((p) => p.id === localPlayerId) || world.players[0];
      if (me) {
        const inCar = Boolean(me.vehicleId);
        const backDist = inCar ? 11.5 : 7.2;
        const height = inCar ? 5.2 : 3.8;
        _camPos.set(
          me.x + Math.sin(me.rotY) * backDist,
          me.y + height,
          me.z + Math.cos(me.rotY) * backDist
        );
        camera.position.lerp(_camPos, Math.min(1, dt * 8));
        _camTarget.set(
          me.x - Math.sin(me.rotY) * 6,
          me.y + 1.6,
          me.z - Math.cos(me.rotY) * 6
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
      window.removeEventListener('resize', onResize);
      studio.dispose();
    };
  }, [isHost, layout, localPlayerId]);

  const me = snapshot.players.find((p) => p.id === localPlayerId) || snapshot.players[0];
  const inCar = Boolean(me?.vehicleId);
  let nearestCarDist = Infinity;
  if (!inCar && me) {
    for (const v of snapshot.vehicles) {
      if (v.driverId) continue;
      const d = Math.hypot(v.x - me.x, v.z - me.z);
      if (d < nearestCarDist) nearestCarDist = d;
    }
  }
  const nearCar = !inCar && nearestCarDist < 8.0;

  const handleExit = () => {
    if (isHost) controller.returnToLobby();
    else onExitToLobby();
  };

  return (
    <div className="relative h-[calc(100vh-76px)] min-h-[540px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0B1120]">
      <div ref={mountRef} className="h-full w-full touch-none select-none" />

      {/* Minimal Top HUD */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-[#0B1120]/90 px-3.5 py-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-amber-400 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Lobby
          </button>
          <span className="text-slate-600">|</span>
          <span className="font-display text-base font-bold text-white whitespace-nowrap">
            Metro Open World
          </span>
          <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">
            {snapshot.players.length} Online
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-4 rounded-xl border border-white/15 bg-[#0B1120]/90 px-4 py-2 text-xs">
          <span className="font-mono text-sky-300 whitespace-nowrap">
            {inCar ? `Driving · ${Math.round(Math.abs(me?.speed ?? 0) * 3.6)} km/h` : 'On Foot'}
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-amber-400 tabular-nums">
            <Star className="h-3.5 w-3.5" />
            {me?.stars ?? 0}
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

      {/* Compact Top-Right City Radar Minimap */}
      <div className="pointer-events-none absolute top-16 right-3 z-10 hidden sm:block h-28 w-28 rounded-xl border border-white/15 bg-[#0B1120]/90 p-1.5">
        <div className="relative h-full w-full overflow-hidden rounded-lg bg-[#162033]">
          {snapshot.vehicles.map((v) => (
            <div
              key={v.id}
              style={{
                left: `${((v.x + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100}%`,
                top: `${((v.z + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100}%`,
              }}
              className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-slate-300/70"
            />
          ))}
          {snapshot.players.map((p) => (
            <div
              key={p.id}
              style={{
                left: `${((p.x + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100}%`,
                top: `${((p.z + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100}%`,
                backgroundColor: p.color,
              }}
              className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                p.id === localPlayerId ? 'ring-2 ring-white z-10' : ''
              }`}
            />
          ))}
        </div>
      </div>

      {/* Ergonomic Multi-Touch Virtual Gamepad & Collapsible Bottom Controls */}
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
            {/* Left Virtual Thumbstick */}
            <div className="pointer-events-auto rounded-2xl border border-white/15 bg-[#0B1120]/85 p-2.5">
              <VirtualJoystick
                label={inCar ? 'Drive' : 'Move'}
                onChange={(vec) => {
                  joystickRef.current = vec;
                }}
              />
            </div>

            {/* Center Hint Pill (Desktop) */}
            <div className="hidden md:flex flex-col items-center gap-1 rounded-xl border border-white/15 bg-[#0B1120]/90 px-4 py-2 text-[11px] text-slate-300">
              <span>WASD / Arrows Move &amp; Drive · Space Jump/Nitro · E/F Car</span>
              <span className={nearCar || inCar ? 'font-semibold text-emerald-400' : 'text-slate-400'}>
                {inCar
                  ? 'Driving vehicle — press E or Exit Car to step out'
                  : nearCar
                  ? `Car ${Math.round(nearestCarDist)}m away — press E or tap Enter Car`
                  : Number.isFinite(nearestCarDist)
                  ? `Nearest parked car: ${Math.round(nearestCarDist)}m`
                  : 'Explore the city'}
              </span>
            </div>

            {/* Right Tactile Action Buttons */}
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#0B1120]/85 p-2.5">
              <GameActionButton
                label={inCar ? 'Nitro' : 'Jump'}
                sublabel="Space"
                variant="primary"
                icon={<Zap className="h-4 w-4" />}
                onPress={() => {
                  if (!inCar) triggerJump();
                }}
                onHoldChange={(held) => {
                  localInputRef.current.boost = held;
                }}
                className="min-h-[60px] min-w-[84px]"
              />
              <GameActionButton
                label={inCar ? 'Exit Car' : nearCar ? 'Enter Car' : 'Car'}
                sublabel={inCar || nearCar ? 'E / F' : Number.isFinite(nearestCarDist) ? `${Math.round(nearestCarDist)}m` : 'E / F'}
                variant={inCar || nearCar ? 'success' : 'default'}
                icon={<Car className="h-4 w-4" />}
                onPress={triggerToggleVehicle}
                className="min-h-[60px] min-w-[92px]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
