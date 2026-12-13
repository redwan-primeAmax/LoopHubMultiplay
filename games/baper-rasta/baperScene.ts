import * as THREE from 'three';
import { createStudioRenderer } from '@/lib/three/sceneKit';
import { BaperGarageLoadout } from './garageProfile';
import { BAPER_LOOP_LEN, isDividerBreak, wrappedDeltaZ } from './engineInit';
import { createBaperModelPool } from './modelPool';
import { createTrafficMesh } from './trafficModels';
import {
  BaperSnapshot,
  CameraViewMode,
  DhakaTimeOfDay,
  DhakaWeatherKind,
} from './types';
import { createPlayerAutoMesh, PlayerAutoHandle } from './vehicleModels';
import {
  createAngryMobGroup,
  createDhakaLandmarks,
  createDhakaSideBuilding,
  createElectricPoleMesh,
  createMetroTrainMesh,
  createPedestrianMesh,
  createPlaneMesh,
  createRoadBayMesh,
  createSandalMesh,
  createStreetHazardMesh,
  createTongShopMesh,
  createTrafficSergeantMesh,
  createTrafficSignalMesh,
} from './worldModels';

interface PropRenderEntry {
  kind: string;
  worldZ: number;
  group: THREE.Group;
  ring?: THREE.Mesh;
  lampMat?: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export interface BaperSceneRuntime {
  update: (
    snap: BaperSnapshot,
    localPlayerId: string,
    localLoadout: BaperGarageLoadout,
    cameraMode: CameraViewMode,
    rearGlance: boolean,
    showNames: boolean,
    orbitYaw: number,
    orbitPitch: number,
    elapsedMs: number
  ) => void;
  captureScreenshot: () => string | null;
  dispose: () => void;
}

export function createBaperSceneRuntime(
  host: HTMLElement,
  initialSnap: BaperSnapshot
): BaperSceneRuntime {
  const w = host.clientWidth || 960;
  const h = host.clientHeight || 540;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#7dd3fc');
  scene.fog = new THREE.Fog('#bae6fd', 45, 220);
  const studio = createStudioRenderer(host, scene, { maxPixelRatio: 1.5 });

  const camera = new THREE.PerspectiveCamera(58, w / h, 0.25, 340);
  const hemi = new THREE.HemisphereLight(0xfef9c3, 0x334155, 1.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfffbeb, 1.45);
  sun.position.set(22, 42, 18);
  scene.add(sun);

  const pool = createBaperModelPool();
  const extraDisposables: Array<() => void> = [];

  // Asphalt road, grass shoulders, dashed lanes, footpaths
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92 });
  const groundGeo = new THREE.PlaneGeometry(320, 440);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  scene.add(ground);

  const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const roadGeo = new THREE.PlaneGeometry(31.2, 420);
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.rotation.x = -Math.PI / 2;
  scene.add(road);

  const curbMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
  const curbGeo = new THREE.BoxGeometry(3.2, 0.16, 420);
  for (const sx of [-17.2, 17.2]) {
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(sx, 0.08, 0);
    scene.add(curb);
  }
  extraDisposables.push(() => {
    groundGeo.dispose(); groundMat.dispose();
    roadGeo.dispose(); roadMat.dispose();
    curbGeo.dispose(); curbMat.dispose();
  });

  // Moving loop road strips (divider, dashed lines, viaduct pillars, side buildings)
  const loopSegs: Array<{ worldZ: number; group: THREE.Group }> = [];
  const divMat = pool.getPaintMat('#facc15');
  const dashMat = pool.getPaintMat('#f8fafc');
  const pierMat = pool.getPaintMat('#94a3b8');
  for (let z = 0; z < BAPER_LOOP_LEN; z += 30) {
    const seg = new THREE.Group();
    if (!isDividerBreak(z)) {
      const div = new THREE.Mesh(pool.unitBox, divMat);
      div.scale.set(1.2, 0.48, 22);
      div.position.set(0, 0.24, 0);
      seg.add(div);
    }
    for (const lx of [-8.2, -4.1, 4.1, 8.2]) {
      const dash = new THREE.Mesh(pool.unitBox, dashMat);
      dash.scale.set(0.18, 0.03, 9);
      dash.position.set(lx, 0.02, 0);
      seg.add(dash);
    }
    const pier = new THREE.Mesh(pool.unitBox, pierMat);
    pier.scale.set(1.4, 9.6, 1.4);
    pier.position.set(0, 4.8, 0);
    seg.add(pier);
    const deck = new THREE.Mesh(pool.unitBox, pierMat);
    deck.scale.set(4.8, 0.85, 30);
    deck.position.set(0, 9.9, 0);
    seg.add(deck);
    if (z % 60 === 0) {
      const bL = createDhakaSideBuilding(pool, z + 3);
      bL.position.set(-28, 0, 0);
      seg.add(bL);
      const bR = createDhakaSideBuilding(pool, z + 11);
      bR.position.set(28, 0, 0);
      seg.add(bR);
    }
    scene.add(seg);
    loopSegs.push({ worldZ: z, group: seg });
  }

  // Landmarks + Metro Train + Planes
  const landmarks = createDhakaLandmarks(pool);
  landmarks.forEach((l) => scene.add(l.group));

  const metro = createMetroTrainMesh(pool);
  metro.group.position.set(0, 10.45, 0);
  scene.add(metro.group);

  const overheadPlane = createPlaneMesh(pool);
  overheadPlane.position.set(-6, 30, -80);
  scene.add(overheadPlane);

  const runwayPlane = createPlaneMesh(pool);
  runwayPlane.position.set(-9, 1.4, -20);
  scene.add(runwayPlane);

  // Angry Mob & Spinning Sandals + Charge cable
  const mob = createAngryMobGroup(pool);
  scene.add(mob.group);
  const sandals: THREE.Group[] = Array.from({ length: 4 }, () => {
    const s = createSandalMesh(pool);
    s.visible = false;
    scene.add(s);
    return s;
  });

  const cableMat = new THREE.LineBasicMaterial({ color: 0xfacc15 });
  const cableGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const cableLine = new THREE.Line(cableGeo, cableMat);
  cableLine.visible = false;
  scene.add(cableLine);
  extraDisposables.push(() => { cableGeo.dispose(); cableMat.dispose(); });

  // Rain streaks
  const rainCount = 260;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 44;
    rainPos[i * 3 + 1] = Math.random() * 24;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 70;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.22, transparent: true, opacity: 0.72 });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  scene.add(rainPoints);
  extraDisposables.push(() => { rainGeo.dispose(); rainMat.dispose(); });

  // Dynamic maps for players, traffic, props
  const playerMeshes = new Map<string, PlayerAutoHandle>();
  const trafficMeshes = new Map<string, { group: THREE.Group; dispose: () => void }>();
  const propMeshes = new Map<string, PropRenderEntry>();

  initialSnap.traffic.forEach((tf) => {
    const tm = createTrafficMesh(pool, tf.kind, tf.color);
    scene.add(tm.group);
    trafficMeshes.set(tf.id, tm);
  });

  initialSnap.props.forEach((pr) => {
    let built: { group: THREE.Group; ring?: THREE.Mesh; lampMat?: THREE.MeshBasicMaterial; dispose: () => void };
    if (pr.kind === 'tong') built = createTongShopMesh(pool);
    else if (pr.kind === 'pole') built = createElectricPoleMesh(pool);
    else if (pr.kind === 'signal') built = createTrafficSignalMesh(pool);
    else if (pr.kind === 'sergeant') built = createTrafficSergeantMesh(pool);
    else if (pr.kind === 'passenger_bay' || pr.kind === 'bribe_bay') built = createRoadBayMesh(pool, pr.kind);
    else if (pr.kind === 'pedestrian') built = createPedestrianMesh(pool, pr.color || '#38bdf8');
    else if (pr.kind === 'cone') {
      const g = new THREE.Group();
      const c = new THREE.Mesh(pool.unitCone, pool.getPaintMat('#f97316'));
      c.scale.set(0.42, 0.75, 0.42);
      c.position.y = 0.37;
      g.add(c);
      built = { group: g, dispose: () => {} };
    } else {
      built = createStreetHazardMesh(pool, pr.kind as 'pothole' | 'manhole' | 'oborodh' | 'fota' | 'thief');
    }
    built.group.position.set(pr.x, 0, 0);
    scene.add(built.group);
    propMeshes.set(pr.id, { kind: pr.kind, worldZ: pr.z, ...built });
  });

  const applyEnv = (tod: DhakaTimeOfDay, wk: DhakaWeatherKind) => {
    let skyHex = '#7dd3fc';
    let fogHex = '#bae6fd';
    let fogFar = 220;
    let sunInt = 1.45;
    if (tod === 'morning') { skyHex = '#bae6fd'; fogHex = '#e0f2fe'; sunInt = 1.3; }
    else if (tod === 'evening') { skyHex = '#fb923c'; fogHex = '#fdba74'; sunInt = 1.1; }
    else if (tod === 'night') { skyHex = '#090d16'; fogHex = '#0f172a'; sunInt = 0.55; }
    if (wk === 'rain') { skyHex = tod === 'night' ? '#070b14' : '#475569'; fogHex = '#64748b'; fogFar = 140; }
    else if (wk === 'fog') { fogHex = '#cbd5e1'; fogFar = 88; }
    (scene.background as THREE.Color).set(skyHex);
    const fog = scene.fog as THREE.Fog;
    fog.color.set(fogHex);
    fog.far = fogFar;
    sun.intensity = sunInt;
    rainPoints.visible = wk === 'rain';
  };

  const ro = new ResizeObserver(() => {
    const nw = host.clientWidth || 960;
    const nh = host.clientHeight || 540;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    studio.resize(nw, nh);
  });
  ro.observe(host);

  return {
    update(snap, localPlayerId, localLoadout, cameraMode, rearGlance, showNames, orbitYaw, orbitPitch, elapsedMs) {
      applyEnv(snap.timeOfDay, snap.weatherKind);
      const localP = snap.players.find((pl) => pl.id === localPlayerId) || snap.players[0];
      const refZ = localP.z;

      loopSegs.forEach((seg) => { seg.group.position.z = wrappedDeltaZ(seg.worldZ, refZ); });
      landmarks.forEach((lm) => { lm.group.position.z = wrappedDeltaZ(lm.worldZ, refZ); });
      metro.group.position.z = wrappedDeltaZ(snap.metroTrainZ, refZ);
      overheadPlane.visible = wrappedDeltaZ(snap.planeZ, refZ) > -180 && wrappedDeltaZ(snap.planeZ, refZ) < 120;
      overheadPlane.position.z = wrappedDeltaZ(snap.planeZ, refZ);
      runwayPlane.visible = snap.mode === 'tesla_vs_plane';
      runwayPlane.position.z = wrappedDeltaZ(snap.showcasePlaneZ, refZ);

      snap.players.forEach((pl) => {
        const loadout = pl.id === localPlayerId ? localLoadout : { ...localLoadout, board: 'classic_dhaka' as const, customBoardText: pl.boardText || 'ঢাকা অটো' };
        const loadoutKey = `${pl.vehicleType}:${JSON.stringify(loadout)}:${showNames}`;
        let entry = playerMeshes.get(pl.id);
        if (!entry || entry.vehicleType !== pl.vehicleType || entry.loadoutKey !== loadoutKey) {
          if (entry) { scene.remove(entry.group); entry.dispose(); }
          entry = createPlayerAutoMesh(pool, pl.vehicleType, pl.color, loadout, showNames ? pl.name : undefined);
          entry.loadoutKey = loadoutKey;
          scene.add(entry.group);
          playerMeshes.set(pl.id, entry);
        }
        const relZ = wrappedDeltaZ(pl.z, refZ);
        entry.group.position.set(pl.x, pl.wrecked ? -0.15 : 0, relZ);
        entry.group.rotation.y = pl.rotY;
        entry.group.rotation.z = pl.wrecked ? 0.35 : 0;
        entry.wheels.forEach((wh) => { wh.rotation.x -= pl.speed * 0.045; });
        entry.updateLights(elapsedMs);
        entry.batteryGlow.scale.x = Math.max(0.08, pl.battery / 100);
      });

      snap.traffic.forEach((tf) => {
        const m = trafficMeshes.get(tf.id);
        if (!m) return;
        const relZ = wrappedDeltaZ(tf.z, refZ);
        m.group.visible = Math.abs(relZ) < 190 && tf.smashedTimer <= 0;
        m.group.position.set(tf.x, 0, relZ);
        m.group.rotation.y = tf.dir > 0 ? Math.PI : 0;
      });

      snap.props.forEach((pr) => {
        const entry = propMeshes.get(pr.id);
        if (!entry) return;
        const relZ = wrappedDeltaZ(pr.z, refZ);
        entry.group.visible = Math.abs(relZ) < 185 && !pr.smashed;
        entry.group.position.set(pr.x, 0, relZ);
        if (entry.lampMat) entry.lampMat.color.setHex(snap.signalRed ? 0xef4444 : 0x22c55e);
        if (entry.ring) entry.ring.rotation.z = elapsedMs * 0.002;
      });

      mob.group.visible = localP.mobAnger > 22;
      mob.group.position.set(localP.x * 0.85, 0, localP.mobDistance);
      mob.runners.forEach((r, idx) => { r.position.y = Math.abs(Math.sin(elapsedMs * 0.012 + idx)) * 0.25; });

      sandals.forEach((s, idx) => {
        if (localP.sandalAlertTimer > 0) {
          s.visible = true;
          const phase = (elapsedMs * 0.004 + idx * 0.25) % 1;
          s.position.set(localP.x + (idx - 1.5) * 0.9, 1.2 + Math.sin(phase * Math.PI) * 2.4, localP.mobDistance * (1 - phase));
          s.rotation.set(elapsedMs * 0.02, elapsedMs * 0.03, 0);
        } else {
          s.visible = false;
        }
      });

      if (localP.isCharging) {
        cableLine.visible = true;
        const poleRelZ = wrappedDeltaZ(localP.chargingPoleZ, refZ);
        const posAttr = cableGeo.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, localP.x, 1.4, 0);
        posAttr.setXYZ(1, localP.chargingPoleX, 5.2, poleRelZ);
        posAttr.needsUpdate = true;
      } else {
        cableLine.visible = false;
      }

      if (rainPoints.visible) {
        const arr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let py = arr.getY(i) - 0.65;
          if (py < 0) py = 22;
          arr.setY(i, py);
        }
        arr.needsUpdate = true;
      }

      // 6 Camera Views + Rear Glance
      const rYaw = rearGlance ? Math.PI : orbitYaw;
      if (cameraMode === 2) {
        camera.position.set(localP.x, 1.75, -1.2);
        camera.lookAt(localP.x - Math.sin(localP.rotY) * 18, 1.35, -24);
      } else if (cameraMode === 3) {
        camera.position.set(localP.x, 1.55, -0.35);
        camera.lookAt(localP.x - Math.sin(localP.rotY) * 16, 1.3, -22);
      } else if (cameraMode === 4) {
        camera.position.set(localP.x, 28, 8);
        camera.lookAt(localP.x, 0, -10);
      } else if (cameraMode === 5) {
        camera.position.set(localP.x + Math.sin(elapsedMs * 0.0005) * 14, 15, 16);
        camera.lookAt(localP.x, 1, -6);
      } else {
        const dist = cameraMode === 1 ? 6.6 : 10.5;
        const height = cameraMode === 1 ? 3.2 : 4.8 + orbitPitch * 3;
        camera.position.set(localP.x + Math.sin(rYaw) * dist, height, Math.cos(rYaw) * dist);
        camera.lookAt(localP.x, 1.35, rearGlance ? 14 : -8);
      }

      if (!studio.isContextLost()) {
        studio.renderer.render(scene, camera);
      }
    },
    captureScreenshot() {
      try {
        studio.renderer.render(scene, camera);
        return studio.renderer.domElement.toDataURL('image/jpeg', 0.8);
      } catch {
        return null;
      }
    },
    dispose() {
      ro.disconnect();
      playerMeshes.forEach((e) => e.dispose());
      trafficMeshes.forEach((e) => e.dispose());
      propMeshes.forEach((e) => e.dispose());
      landmarks.forEach((e) => e.dispose());
      metro.dispose();
      mob.dispose();
      extraDisposables.forEach((fn) => fn());
      pool.dispose();
      studio.dispose();
    },
  };
}
