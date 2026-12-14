import * as THREE from 'three';
import { DEFAULT_BAPER_LOADOUT } from './garageProfile';
import { addBox, addWheel, BaperModelPool } from './modelPool';
import { makeCanvasLabelTexture } from './textures';
import { TrafficKind } from './types';
import { addCustomizedMamaDriver } from './vehicleModels';

export function createTrafficMesh(
  pool: BaperModelPool,
  kind: TrafficKind,
  colorHex: string
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const mainMat = pool.getPaintMat(colorHex);
  const disposables: Array<() => void> = [];

  if (kind === 'bus') {
    const isMohila = colorHex.toLowerCase() === '#ec4899';
    addBox(group, pool, mainMat, 2.48, 2.38, 8.2, 0, 1.72, 0);
    addBox(group, pool, pool.busStripeMat, 2.54, 0.28, 8.24, 0, 1.28, 0);
    addBox(group, pool, pool.busRoofMat, 2.38, 0.18, 7.9, 0, 2.98, 0);
    addBox(group, pool, pool.glassMat, 2.54, 0.76, 7.1, 0, 2.15, 0.15);
    addBox(group, pool, pool.glassMat, 2.22, 0.95, 0.08, 0, 2.12, -4.11);
    addBox(group, pool, pool.chromeMat, 2.52, 0.28, 0.26, 0, 0.65, -4.14);
    addBox(group, pool, pool.headlightMat, 0.36, 0.22, 0.08, -0.82, 1.0, -4.12);
    addBox(group, pool, pool.headlightMat, 0.36, 0.22, 0.08, 0.82, 1.0, -4.12);
    addBox(group, pool, pool.taillightMat, 0.36, 0.22, 0.08, -0.82, 1.05, 4.12);
    addBox(group, pool, pool.taillightMat, 0.36, 0.22, 0.08, 0.82, 1.05, 4.12);
    // Side mirrors
    addBox(group, pool, pool.chromeMat, 0.14, 0.38, 0.1, -1.36, 2.05, -3.95);
    addBox(group, pool, pool.chromeMat, 0.14, 0.38, 0.1, 1.36, 2.05, -3.95);
    // Destination board
    const busTex = makeCanvasLabelTexture(
      isMohila ? '#9d174d' : '#0f172a',
      isMohila ? '#fbcfe8' : '#fde047',
      isMohila ? 'মহিলা বাস' : 'মিরপুর-১০ ↔ মতিঝিল',
      isMohila ? 'সাবধান!' : 'সুপ্রভাত / বলাকা'
    );
    const busMat = new THREE.MeshBasicMaterial({ map: busTex });
    const busGeo = new THREE.PlaneGeometry(1.75, 0.42);
    const busSign = new THREE.Mesh(busGeo, busMat);
    busSign.position.set(0, 2.74, -4.13);
    busSign.rotation.y = Math.PI;
    group.add(busSign);
    disposables.push(() => { busTex.dispose(); busMat.dispose(); busGeo.dispose(); });
    // Iconic Baper Rasta red danger ring under bus
    const ring = new THREE.Mesh(pool.dangerRing, pool.dangerRingMat);
    ring.scale.set(1.15, 1, 2.15);
    ring.position.y = 0.05;
    group.add(ring);
    for (const sx of [-1.22, 1.22]) {
      addWheel(group, pool, 0.54, 0.32, sx, 0.54, -2.5);
      addWheel(group, pool, 0.54, 0.32, sx, 0.54, 2.4);
    }
  } else if (kind === 'truck') {
    addBox(group, pool, mainMat, 2.25, 1.92, 2.2, 0, 1.62, -2.4);
    addBox(group, pool, pool.truckArtMat, 2.3, 0.28, 2.24, 0, 1.18, -2.4);
    addBox(group, pool, pool.glassMat, 2.02, 0.72, 0.08, 0, 2.05, -3.51);
    addBox(group, pool, pool.truckWoodMat, 2.42, 1.05, 4.9, 0, 1.25, 1.15);
    addBox(group, pool, pool.truckTarpMat, 2.38, 1.38, 4.82, 0, 2.38, 1.15);
    addBox(group, pool, pool.headlightMat, 0.32, 0.2, 0.08, -0.78, 0.92, -3.52);
    addBox(group, pool, pool.headlightMat, 0.32, 0.2, 0.08, 0.78, 0.92, -3.52);
    addBox(group, pool, pool.taillightMat, 0.32, 0.2, 0.08, -0.82, 0.92, 3.62);
    addBox(group, pool, pool.taillightMat, 0.32, 0.2, 0.08, 0.82, 0.92, 3.62);
    // Iconic Baper Rasta red danger ring under truck
    const ring = new THREE.Mesh(pool.dangerRing, pool.dangerRingMat);
    ring.scale.set(1.12, 1, 2.05);
    ring.position.y = 0.05;
    group.add(ring);
    for (const sx of [-1.14, 1.14]) {
      addWheel(group, pool, 0.5, 0.3, sx, 0.5, -2.35);
      addWheel(group, pool, 0.5, 0.3, sx, 0.5, 1.85);
    }
  } else if (kind === 'vip') {
    const blackMat = pool.getPaintMat('#0f172a');
    addBox(group, pool, blackMat, 2.1, 0.85, 4.5, 0, 0.78, 0);
    addBox(group, pool, blackMat, 1.88, 0.65, 2.5, 0, 1.48, 0.18);
    addBox(group, pool, pool.glassMat, 1.82, 0.52, 2.56, 0, 1.48, 0.18);
    const vipTex = makeCanvasLabelTexture('#831843', '#facc15', 'ভিআইপি · VIP', 'প্রোটোকল');
    const vipMat = new THREE.MeshBasicMaterial({ map: vipTex, side: THREE.DoubleSide });
    const vipGeo = new THREE.PlaneGeometry(1.4, 0.44);
    const vipSign = new THREE.Mesh(vipGeo, vipMat);
    vipSign.position.set(0, 1.98, 0);
    group.add(vipSign);
    addBox(group, pool, pool.sgtStopMat, 0.38, 0.18, 0.22, -0.32, 1.9, -0.45);
    addBox(group, pool, pool.getPaintMat('#38bdf8'), 0.38, 0.18, 0.22, 0.32, 1.9, -0.45);
    for (const sx of [-0.98, 0.98]) {
      addWheel(group, pool, 0.4, 0.24, sx, 0.4, -1.38);
      addWheel(group, pool, 0.4, 0.24, sx, 0.4, 1.38);
    }
    disposables.push(() => { vipTex.dispose(); vipMat.dispose(); vipGeo.dispose(); });
  } else if (kind === 'bike') {
    addBox(group, pool, mainMat, 0.42, 0.48, 1.65, 0, 0.64, 0);
    addBox(group, pool, pool.chromeMat, 0.68, 0.08, 0.08, 0, 1.02, -0.58);
    addBox(group, pool, pool.headlightMat, 0.22, 0.18, 0.1, 0, 0.88, -0.84);
    addWheel(group, pool, 0.34, 0.14, 0, 0.34, -0.68);
    addWheel(group, pool, 0.34, 0.14, 0, 0.34, 0.68);
    const torso = new THREE.Mesh(pool.unitCapsule, pool.darkPantsMat);
    torso.scale.set(0.92, 0.68, 0.75);
    torso.position.set(0, 1.22, 0.08);
    torso.rotation.x = 0.25;
    group.add(torso);
    const helmet = new THREE.Mesh(pool.unitSphere, mainMat);
    helmet.scale.set(0.38, 0.38, 0.4);
    helmet.position.set(0, 1.66, -0.02);
    group.add(helmet);
  } else if (kind === 'rickshaw') {
    addBox(group, pool, pool.rickshawTrimMat, 1.08, 0.22, 1.55, 0, 0.56, 0.2);
    addBox(group, pool, pool.rickshawHoodMat, 1.18, 0.98, 0.92, 0, 1.28, 0.42);
    addBox(group, pool, pool.rickshawTrimMat, 1.22, 0.12, 0.96, 0, 1.78, 0.42);
    addWheel(group, pool, 0.36, 0.09, 0, 0.36, -0.92);
    addWheel(group, pool, 0.42, 0.1, -0.58, 0.42, 0.55);
    addWheel(group, pool, 0.42, 0.1, 0.58, 0.42, 0.55);
    addCustomizedMamaDriver(group, pool, DEFAULT_BAPER_LOADOUT, 0, 0.68, -0.45);
  } else {
    addBox(group, pool, mainMat, 1.82, 0.64, 4.05, 0, 0.62, 0);
    addBox(group, pool, mainMat, 1.56, 0.56, 2.05, 0, 1.18, 0.08);
    addBox(group, pool, pool.glassMat, 1.48, 0.46, 2.12, 0, 1.18, 0.08);
    addBox(group, pool, pool.headlightMat, 0.32, 0.16, 0.08, -0.62, 0.68, -2.04);
    addBox(group, pool, pool.headlightMat, 0.32, 0.16, 0.08, 0.62, 0.68, -2.04);
    addBox(group, pool, pool.taillightMat, 0.32, 0.14, 0.08, -0.62, 0.68, 2.04);
    addBox(group, pool, pool.taillightMat, 0.32, 0.14, 0.08, 0.62, 0.68, 2.04);
    for (const sx of [-0.9, 0.9]) {
      addWheel(group, pool, 0.34, 0.22, sx, 0.34, -1.25);
      addWheel(group, pool, 0.34, 0.22, sx, 0.34, 1.25);
    }
  }

  return { group, dispose: () => disposables.forEach((d) => d()) };
}
