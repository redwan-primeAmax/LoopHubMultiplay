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
  createDhakaTreeAndLamp,
  createCrossroadBlock,
  createFootpathCluster,
  createStreetBunting,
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
  scene.background = new THREE.Color('#fb923c');
  scene.fog = new THREE.Fog('#fdba74', 50, 225);
  const studio = createStudioRenderer(host, scene, { maxPixelRatio: 1.5 });

  const camera = new THREE.PerspectiveCamera(58, w / h, 0.25, 340);
  const hemi = new THREE.HemisphereLight(0xfef9c3, 0x334155, 1.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3d6, 1.55);
  sun.position.set(16, 28, -40);
  scene.add(sun);
  const sunDiscGeo = new THREE.CircleGeometry(18, 24);
  const sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false });
  const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
  sunDisc.position.set(0, 26, -210);
  scene.add(sunDisc);

  const pool = createBaperModelPool();
  const extraDisposables: Array<() => void> = [];

  // Asphalt road, grass shoulders, dashed lanes, footpaths
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92 });
  const groundGeo = new THREE.PlaneGeometry(320, 440);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  scene.add(ground);

  const roadMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
  const roadGeo = new THREE.PlaneGeometry(31.2, 420);
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.rotation.x = -Math.PI / 2;
  scene.add(road);

  const footpathGeo = new THREE.BoxGeometry(4.4, 0.18, 30);
  const curbStripeGeo = new THREE.BoxGeometry(0.45, 0.22, 30);
  extraDisposables.push(() => {
    groundGeo.dispose(); groundMat.dispose();
    roadGeo.dispose(); roadMat.dispose();
    footpathGeo.dispose(); curbStripeGeo.dispose();
    sunDiscGeo.dispose(); sunDiscMat.dispose();
  });

  // Moving loop road strips (divider, dashed lines, Ekushey metro viaduct, footpath trees & Dhaka buildings)
  const loopSegs: Array<{ worldZ: number; group: THREE.Group }> = [];
  const divMat = pool.getPaintMat('#facc15');
  const dashMat = pool.getPaintMat('#f8fafc');
  const pierMat = pool.getPaintMat('#d6d3d1');
  const ekusheyRed = pool.getPaintMat('#dc2626');
  const ekusheyGreen = pool.getPaintMat('#059669');
  for (let z = 0; z < BAPER_LOOP_LEN; z += 30) {
    const seg = new THREE.Group();
    const isFourWay = z % 180 === 0;
    const isTwoRoad = z % 180 === 90;
    const isIntersection = isFourWay || isTwoRoad;

    if (!isDividerBreak(z) && !isIntersection) {
      const div = new THREE.Mesh(pool.unitBox, pool.curbStripeMat);
      div.scale.set(1.2, 0.48, 22);
      div.position.set(0, 0.24, 0);
      seg.add(div);
      for (const bz of [-7, 7]) {
        const bush = new THREE.Mesh(pool.unitSphere, pool.treeLeafMat);
        bush.scale.set(0.95, 0.72, 1.4);
        bush.position.set(0, 0.68, bz);
        seg.add(bush);
      }
    }
    for (const lx of [-8.2, -4.1, 4.1, 8.2]) {
      const dash = new THREE.Mesh(pool.unitBox, dashMat);
      dash.scale.set(0.18, 0.03, 9);
      dash.position.set(lx, 0.02, 0);
      seg.add(dash);
    }
    const pier = new THREE.Mesh(pool.unitBox, pierMat);
    pier.scale.set(1.45, 9.6, 1.45);
    pier.position.set(0, 4.8, 0);
    seg.add(pier);
    const mural = new THREE.Mesh(pool.unitBox, pool.metroMuralMat);
    mural.scale.set(1.52, 3.6, 1.52);
    mural.position.set(0, 3.2, 0);
    seg.add(mural);
    const band = new THREE.Mesh(pool.unitBox, (z / 30) % 2 === 0 ? ekusheyGreen : ekusheyRed);
    band.scale.set(1.54, 0.6, 1.54);
    band.position.set(0, 1.15, 0);
    seg.add(band);
    const deck = new THREE.Mesh(pool.unitBox, pierMat);
    deck.scale.set(4.8, 0.85, 30);
    deck.position.set(0, 9.9, 0);
    seg.add(deck);

    if (isIntersection) {
      seg.add(createCrossroadBlock(pool, isFourWay, extraDisposables));
      if (isTwoRoad) {
        const fpL = new THREE.Mesh(footpathGeo, pool.footpathMat);
        fpL.position.set(-17.8, 0.09, 0);
        const csL = new THREE.Mesh(curbStripeGeo, pool.curbStripeMat);
        csL.position.set(-15.65, 0.11, 0);
        seg.add(fpL, csL);
        for (const subZ of [-7.5, 7.5]) {
          const bL = createDhakaSideBuilding(pool, Math.floor(z / 30) + (subZ > 0 ? 1 : 2), -1, extraDisposables);
          bL.position.set(-25.2, 0, subZ);
          seg.add(bL);
        }
      }
    } else {
      for (const sx of [-17.8, 17.8]) {
        const fp = new THREE.Mesh(footpathGeo, pool.footpathMat);
        fp.position.set(sx, 0.09, 0);
        seg.add(fp);
      }
      for (const cx of [-15.65, 15.65]) {
        const cs = new THREE.Mesh(curbStripeGeo, pool.curbStripeMat);
        cs.position.set(cx, 0.11, 0);
        seg.add(cs);
      }
      // Zero-gap continuous buildings (2 x 15m per 30m segment) + footpath shops, umbrellas & poles
      const treeL = createDhakaTreeAndLamp(pool, (z / 30) % 3 === 0);
      treeL.position.set(-19.0, 0.16, 11);
      const treeR = createDhakaTreeAndLamp(pool, (z / 30) % 4 === 1);
      treeR.position.set(19.0, 0.16, -11);
      seg.add(treeL, treeR);

      const fpL = createFootpathCluster(pool, Math.floor(z / 30) + 1, -1);
      fpL.position.set(-17.4, 0.18, -3);
      const fpR = createFootpathCluster(pool, Math.floor(z / 30) + 2, 1);
      fpR.position.set(17.4, 0.18, 3);
      seg.add(fpL, fpR);

      for (const subZ of [-7.5, 7.5]) {
        const bL = createDhakaSideBuilding(pool, Math.floor(z / 15) + (subZ > 0 ? 3 : 5), -1, extraDisposables);
        bL.position.set(-25.2, 0, subZ);
        seg.add(bL);
        const bR = createDhakaSideBuilding(pool, Math.floor(z / 15) + (subZ > 0 ? 7 : 9), 1, extraDisposables);
        bR.position.set(25.2, 0, subZ);
        seg.add(bR);
      }
      if (z % 60 === 30) {
        const bunting = createStreetBunting(pool);
        bunting.position.set(0, 0, 0);
        seg.add(bunting);
      }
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
    let skyHex = '#f4b183';
    let fogHex = '#f9cba7';
    let fogFar = 225;
    let sunInt = 1.55;
    if (tod === 'morning') { skyHex = '#7dd3fc'; fogHex = '#bae6fd'; sunInt = 1.4; }
    else if (tod === 'evening') { skyHex = '#ea580c'; fogHex = '#fb923c'; sunInt = 1.15; }
    else if (tod === 'night') { skyHex = '#090d16'; fogHex = '#0f172a'; sunInt = 0.55; }
    sunDisc.visible = tod !== 'night' && wk !== 'rain';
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

      loopSegs.forEach((seg) => {
        const rz = wrappedDeltaZ(seg.worldZ, refZ);
        seg.group.visible = Math.abs(rz) < 175;
        seg.group.position.z = rz;
      });
      landmarks.forEach((lm) => {
        const rz = wrappedDeltaZ(lm.worldZ, refZ);
        lm.group.visible = Math.abs(rz) < 210;
        lm.group.position.z = rz;
      });
      metro.group.position.z = wrappedDeltaZ(snap.metroTrainZ, refZ);
      overheadPlane.visible = wrappedDeltaZ(snap.planeZ, refZ) > -180 && wrappedDeltaZ(snap.planeZ, refZ) < 120;
      overheadPlane.position.z = wrappedDeltaZ(snap.planeZ, refZ);
      runwayPlane.visible = snap.mode === 'tesla_vs_plane';
      runwayPlane.position.z = wrappedDeltaZ(snap.showcasePlaneZ, refZ);

      snap.players.forEach((pl) => {
        const loadout = pl.id === localPlayerId ? localLoadout : { ...localLoadout, board: 'classic_dhaka' as const, customBoardText: pl.boardText || 'ঢাকা অটো' };
        const showThisName = showNames && snap.players.length > 1;
        const loadoutKey = `${pl.vehicleType}:${JSON.stringify(loadout)}:${showThisName}`;
        let entry = playerMeshes.get(pl.id);
        if (!entry || entry.vehicleType !== pl.vehicleType || entry.loadoutKey !== loadoutKey) {
          if (entry) { scene.remove(entry.group); entry.dispose(); }
          entry = createPlayerAutoMesh(pool, pl.vehicleType, pl.color, loadout, showThisName ? pl.name : undefined);
          entry.loadoutKey = loadoutKey;
          scene.add(entry.group);
          playerMeshes.set(pl.id, entry);
        }
        const relZ = wrappedDeltaZ(pl.z, refZ);
        entry.group.position.set(pl.x, pl.wrecked ? -0.15 : (pl.jumpY || 0), relZ);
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

      snap.props.forEach((pr, idx) => {
        const entry = propMeshes.get(pr.id);
        if (!entry) return;
        const relZ = wrappedDeltaZ(pr.z, refZ);
        entry.group.visible = Math.abs(relZ) < 185 && !pr.smashed;
        const walkY = pr.kind === 'pedestrian' ? Math.abs(Math.sin(elapsedMs * 0.009 + idx)) * 0.14 : 0;
        entry.group.position.set(pr.x, walkY, relZ);
        if (pr.kind === 'pedestrian') {
          if (pr.id.startsWith('ped_jay_')) {
            entry.group.rotation.y = (pr.speed ?? 1) > 0 ? Math.PI / 2 : -Math.PI / 2;
          } else {
            entry.group.rotation.y = (pr.speed ?? 1) > 0 ? Math.PI : 0;
          }
        }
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
        camera.position.set(localP.x + Math.sin(rYaw) * 14, 15, Math.cos(rYaw) * 16);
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
