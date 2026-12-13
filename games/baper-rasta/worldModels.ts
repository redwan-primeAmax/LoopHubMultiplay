import * as THREE from 'three';
import { addBox, BaperModelPool } from './modelPool';
import { makeCanvasLabelTexture } from './textures';
import { DHAKA_ZONES, SATIRICAL_BILLBOARDS } from './types';

export function createPedestrianMesh(
  pool: BaperModelPool,
  shirtHex = '#38bdf8'
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const shirt = pool.getPaintMat(shirtHex);
  for (const sx of [-0.12, 0.12]) {
    const leg = new THREE.Mesh(pool.unitCapsule, pool.darkPantsMat);
    leg.scale.set(0.45, 0.8, 0.45);
    leg.position.set(sx, 0.42, 0);
    group.add(leg);
  }
  const torso = new THREE.Mesh(pool.unitCapsule, shirt);
  torso.scale.set(1.05, 0.72, 0.8);
  torso.position.set(0, 1.08, 0);
  group.add(torso);
  const head = new THREE.Mesh(pool.unitSphere, pool.skinMat);
  head.scale.set(0.34, 0.38, 0.34);
  head.position.set(0, 1.56, 0);
  group.add(head);
  const hair = new THREE.Mesh(pool.unitSphere, pool.hairMat);
  hair.scale.set(0.36, 0.22, 0.36);
  hair.position.set(0, 1.66, 0.02);
  group.add(hair);
  return { group, dispose: () => {} };
}

export function createTongShopMesh(pool: BaperModelPool): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  addBox(group, pool, pool.tongWoodMat, 2.3, 1.05, 1.7, 0, 0.52, 0);
  addBox(group, pool, pool.tongWoodMat, 2.3, 1.45, 0.18, 0, 1.55, 0.76);
  for (const sx of [-1.05, 1.05]) {
    addBox(group, pool, pool.tongWoodMat, 0.1, 2.3, 0.1, sx, 1.15, -0.76);
  }
  addBox(group, pool, pool.tongAwningRed, 2.65, 0.16, 2.15, 0, 2.35, 0);
  addBox(group, pool, pool.tongAwningWhite, 2.68, 0.08, 0.55, 0, 2.42, -0.45);
  addBox(group, pool, pool.tongAwningWhite, 2.68, 0.08, 0.55, 0, 2.42, 0.45);
  const kettle = new THREE.Mesh(pool.unitCyl, pool.rimMat);
  kettle.scale.set(0.35, 0.34, 0.35);
  kettle.position.set(-0.35, 1.22, -0.35);
  group.add(kettle);
  const bulb = new THREE.Mesh(pool.unitSphere, pool.tongLanternMat);
  bulb.scale.set(0.24, 0.24, 0.24);
  bulb.position.set(0, 2.08, -0.52);
  group.add(bulb);
  return { group, dispose: () => {} };
}

export function createElectricPoleMesh(pool: BaperModelPool): {
  group: THREE.Group;
  ring: THREE.Mesh;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(pool.unitCyl, pool.poleConcreteMat);
  pole.scale.set(0.32, 7.6, 0.32);
  pole.position.set(0, 3.8, 0);
  group.add(pole);
  addBox(group, pool, pool.poleConcreteMat, 2.1, 0.14, 0.16, 0, 6.8, 0);
  addBox(group, pool, pool.poleTransMat, 0.85, 1.05, 0.72, 0, 4.9, 0.25);
  addBox(group, pool, pool.yellowBayMat, 4.2, 0.05, 6.2, -1.8, 0.04, 0);

  const signTex = makeCanvasLabelTexture('#854d0e', '#fde047', 'চার্জিং পয়েন্ট', 'থামিয়ে চার্জ দিন ⚡');
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
  const signGeo = new THREE.PlaneGeometry(3.2, 1.2);
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(-0.6, 3.6, 0);
  group.add(signMesh);

  const ring = new THREE.Mesh(pool.chargeRing, pool.poleRingMat);
  ring.position.set(-1.6, 0.08, 0);
  group.add(ring);

  return { group, ring, dispose: () => { signTex.dispose(); signMat.dispose(); signGeo.dispose(); } };
}

export function createRoadBayMesh(
  pool: BaperModelPool,
  kind: 'passenger_bay' | 'bribe_bay'
): { group: THREE.Group; ring: THREE.Mesh; dispose: () => void } {
  const group = new THREE.Group();
  const isPax = kind === 'passenger_bay';
  addBox(group, pool, isPax ? pool.greenBayMat : pool.pinkBayMat, isPax ? 3.8 : 6.4, 0.06, isPax ? 5.6 : 6.8, isPax ? 0 : -1.0, 0.05, 0);

  const ringMat = new THREE.MeshBasicMaterial({
    color: isPax ? 0x4ade80 : 0xec4899,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
  });
  const ring = new THREE.Mesh(pool.chargeRing, ringMat);
  ring.position.set(isPax ? 0 : -1.0, 0.1, 0);
  group.add(ring);

  const post = new THREE.Mesh(pool.unitCyl, pool.chromeMat);
  post.scale.set(0.14, 3.8, 0.14);
  post.position.set(1.8, 1.9, 0);
  group.add(post);

  const signTex = isPax
    ? makeCanvasLabelTexture('#065f46', '#4ade80', 'যাত্রী স্ট্যান্ড', 'ভাড়া নিন')
    : makeCanvasLabelTexture('#9d174d', '#f9a8d4', 'সান্ডে মানডে ক্লোজ', 'পুলিশ চা-পানি জোন');
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
  const signGeo = new THREE.PlaneGeometry(4.2, 1.5);
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(0.6, 3.8, 0);
  group.add(signMesh);

  const person = createPedestrianMesh(pool, isPax ? '#38bdf8' : '#a3e635').group;
  person.position.set(1.5, 0, 0.8);
  group.add(person);

  return { group, ring, dispose: () => { ringMat.dispose(); signTex.dispose(); signMat.dispose(); signGeo.dispose(); } };
}

export function createTrafficSignalMesh(pool: BaperModelPool): {
  group: THREE.Group;
  lampMat: THREE.MeshBasicMaterial;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  addBox(group, pool, pool.signalMetalMat, 0.24, 6.4, 0.24, 0, 3.2, 0);
  addBox(group, pool, pool.signalMetalMat, 4.6, 0.22, 0.22, -2.2, 6.1, 0);
  addBox(group, pool, pool.signalMetalMat, 0.72, 1.45, 0.44, -3.5, 5.55, 0);
  const lamp = new THREE.Mesh(pool.unitSphere, lampMat);
  lamp.scale.set(0.55, 0.55, 0.55);
  lamp.position.set(-3.5, 5.55, 0.22);
  group.add(lamp);
  return { group, lampMat, dispose: () => lampMat.dispose() };
}

export function createTrafficSergeantMesh(pool: BaperModelPool): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  for (const sx of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(pool.unitCapsule, pool.darkPantsMat);
    leg.scale.set(0.52, 0.85, 0.52);
    leg.position.set(sx, 0.45, 0);
    group.add(leg);
  }
  const torso = new THREE.Mesh(pool.unitCapsule, pool.sgtShirtMat);
  torso.scale.set(1.15, 0.78, 0.85);
  torso.position.set(0, 1.15, 0);
  group.add(torso);
  addBox(group, pool, pool.sgtVestMat, 0.5, 0.48, 0.34, 0, 1.16, 0);
  const head = new THREE.Mesh(pool.unitSphere, pool.skinMat);
  head.scale.set(0.38, 0.42, 0.38);
  head.position.set(0, 1.66, 0);
  group.add(head);
  const helmet = new THREE.Mesh(pool.unitSphere, pool.sgtHelmetMat);
  helmet.scale.set(0.44, 0.28, 0.44);
  helmet.position.set(0, 1.8, 0);
  group.add(helmet);
  addBox(group, pool, pool.sgtStopMat, 0.42, 0.42, 0.08, -0.52, 1.72, 0.12);
  return { group, dispose: () => {} };
}

export function createStreetHazardMesh(
  pool: BaperModelPool,
  kind: 'pothole' | 'manhole' | 'oborodh' | 'fota' | 'thief'
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const disposables: Array<() => void> = [];

  if (kind === 'pothole') {
    const water = new THREE.Mesh(pool.unitCyl, pool.getPaintMat('#1e3a5f'));
    water.scale.set(2.5, 0.06, 2.2);
    water.position.y = 0.03;
    group.add(water);
    const mudRim = new THREE.Mesh(pool.unitCyl, pool.getPaintMat('#451a03'));
    mudRim.scale.set(2.9, 0.04, 2.5);
    mudRim.position.y = 0.01;
    group.add(mudRim);
  } else if (kind === 'manhole') {
    const pit = new THREE.Mesh(pool.unitCyl, pool.getPaintMat('#020617'));
    pit.scale.set(1.6, 0.08, 1.6);
    pit.position.y = 0.04;
    group.add(pit);
    const cover = new THREE.Mesh(pool.unitCyl, pool.getPaintMat('#64748b'));
    cover.scale.set(1.5, 0.1, 1.5);
    cover.position.set(0.85, 0.14, 0.35);
    cover.rotation.z = 0.28;
    group.add(cover);
  } else if (kind === 'oborodh') {
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    disposables.push(() => fireMat.dispose());
    addBox(group, pool, pool.tireMat, 1.3, 0.48, 1.3, -1.2, 0.24, 0);
    addBox(group, pool, pool.tireMat, 1.3, 0.48, 1.3, 1.2, 0.24, 0);
    const flame = new THREE.Mesh(pool.unitCone, fireMat);
    flame.scale.set(1.1, 1.65, 1.1);
    flame.position.set(0, 0.9, 0);
    group.add(flame);
    addBox(group, pool, pool.getPaintMat('#ca8a04'), 5.8, 0.16, 0.16, 0, 1.05, 0.3, 0, 0, 0.06);
    const tex = makeCanvasLabelTexture('#7f1d1d', '#facc15', 'অবরোধ!', 'ঘুরে যান');
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(3.2, 1.1);
    const sign = new THREE.Mesh(geo, mat);
    sign.position.set(0, 2.2, 0.3);
    group.add(sign);
    disposables.push(() => { tex.dispose(); mat.dispose(); geo.dispose(); });
  } else if (kind === 'fota') {
    const m = createPedestrianMesh(pool, '#b91c1c').group;
    m.scale.set(1.22, 1.22, 1.22);
    group.add(m);
    addBox(group, pool, pool.getPaintMat('#78350f'), 0.1, 1.6, 0.1, 0.46, 0.88, -0.2);
    const tex = makeCanvasLabelTexture('#450a0a', '#fb7185', 'ফোতা জাহাঙ্গীর', 'সাবধান!');
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(2.6, 0.9);
    const sign = new THREE.Mesh(geo, mat);
    sign.position.set(0, 2.65, 0);
    group.add(sign);
    disposables.push(() => { tex.dispose(); mat.dispose(); geo.dispose(); });
  } else {
    const m = createPedestrianMesh(pool, '#0f172a').group;
    group.add(m);
    addBox(group, pool, pool.getPaintMat('#facc15'), 0.48, 0.55, 0.35, -0.35, 1.0, 0.15);
    const tex = makeCanvasLabelTexture('#1e1b4b', '#38bdf8', 'ছিনতাইকারী!', 'ধরুন!');
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(2.4, 0.85);
    const sign = new THREE.Mesh(geo, mat);
    sign.position.set(0, 2.45, 0);
    group.add(sign);
    disposables.push(() => { tex.dispose(); mat.dispose(); geo.dispose(); });
  }

  return { group, dispose: () => disposables.forEach((d) => d()) };
}

export function createAngryMobGroup(pool: BaperModelPool): {
  group: THREE.Group;
  runners: THREE.Group[];
  dispose: () => void;
} {
  const group = new THREE.Group();
  const runners: THREE.Group[] = [];
  const colors = ['#e11d48', '#f97316', '#0ea5e9', '#10b981'];
  for (let i = 0; i < 4; i++) {
    const r = createPedestrianMesh(pool, colors[i]).group;
    r.position.set((i - 1.5) * 0.95, 0, (i % 2) * 0.75);
    group.add(r);
    runners.push(r);
  }
  return { group, runners, dispose: () => {} };
}

export function createSandalMesh(pool: BaperModelPool): THREE.Group {
  const g = new THREE.Group();
  addBox(g, pool, pool.getPaintMat('#2563eb'), 0.22, 0.08, 0.45, 0, 0, 0);
  addBox(g, pool, pool.getPaintMat('#facc15'), 0.2, 0.08, 0.14, 0, 0.06, -0.08);
  return g;
}

export function createMetroTrainMesh(pool: BaperModelPool): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const bodyMat = pool.getPaintMat('#f8fafc');
  const greenStripe = pool.getPaintMat('#059669');
  const redAccent = pool.getPaintMat('#dc2626');
  for (let c = 0; c < 4; c++) {
    const cz = (c - 1.5) * 14.4;
    addBox(group, pool, bodyMat, 3.1, 2.85, 13.6, 0, 1.75, cz);
    addBox(group, pool, greenStripe, 3.16, 0.56, 13.64, 0, 1.05, cz);
    addBox(group, pool, redAccent, 3.16, 0.16, 13.64, 0, 1.38, cz);
    addBox(group, pool, pool.glassMat, 3.18, 0.92, 12.2, 0, 2.05, cz);
  }
  addBox(group, pool, pool.headlightMat, 2.1, 0.32, 0.12, 0, 1.32, -28.45);
  return { group, dispose: () => {} };
}

export function createPlaneMesh(pool: BaperModelPool): THREE.Group {
  const g = new THREE.Group();
  const white = pool.getPaintMat('#f8fafc');
  const red = pool.getPaintMat('#dc2626');
  const green = pool.getPaintMat('#059669');
  addBox(g, pool, white, 3.0, 3.2, 19.5, 0, 2.4, 0);
  addBox(g, pool, green, 3.06, 0.65, 19.6, 0, 2.2, 0);
  addBox(g, pool, red, 3.06, 0.25, 19.6, 0, 2.6, 0);
  addBox(g, pool, white, 18.5, 0.35, 3.8, 0, 2.1, 0.8);
  addBox(g, pool, red, 0.35, 4.2, 3.2, 0, 5.2, 8.2, 0.22, 0, 0);
  return g;
}

export interface DhakaLandmarkEntry {
  worldZ: number;
  group: THREE.Group;
  dispose: () => void;
}

export function createDhakaLandmarks(pool: BaperModelPool): DhakaLandmarkEntry[] {
  const entries: DhakaLandmarkEntry[] = [];
  const addBoard = (
    parent: THREE.Object3D,
    bg: string, border: string, title: string, sub: string,
    px: number, py: number, pz: number, ry = 0, w = 11, h = 4
  ): (() => void) => {
    const tex = makeCanvasLabelTexture(bg, border, title, sub);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(w, h);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.rotation.y = ry;
    parent.add(mesh);
    return () => { tex.dispose(); mat.dispose(); geo.dispose(); };
  };

  DHAKA_ZONES.forEach((zone, idx) => {
    const g = new THREE.Group();
    const disposables: Array<() => void> = [];
    if (zone.id === 'shahbagh') {
      const whiteMat = pool.getPaintMat('#f8fafc');
      addBox(g, pool, pool.getPaintMat('#991b1b'), 18, 0.8, 14, -27, 0.4, 0);
      addBox(g, pool, whiteMat, 0.8, 12.5, 0.8, -28.5, 6.6, -1.5);
      addBox(g, pool, whiteMat, 0.8, 12.5, 0.8, -25.5, 6.6, -1.5);
      const redSun = new THREE.Mesh(pool.unitCyl, pool.sgtStopMat);
      redSun.rotation.x = Math.PI / 2;
      redSun.scale.set(8.2, 0.35, 8.2);
      redSun.position.set(-27, 6.5, -5.2);
      g.add(redSun);
    } else if (zone.id === 'gulistan') {
      addBox(g, pool, pool.getPaintMat('#9a3412'), 16, 11, 22, -28, 5.5, 0);
      addBox(g, pool, pool.getPaintMat('#f8fafc'), 3.2, 8.5, 3.2, 26, 4.2, 0);
    } else if (zone.id === 'mirpur10') {
      addBox(g, pool, pool.getPaintMat('#e2e8f0'), 24, 4.5, 24, 0, 13.8, 0);
      addBox(g, pool, pool.getPaintMat('#059669'), 24.4, 0.8, 24.4, 0, 15.8, 0);
    } else if (zone.id === 'uttara') {
      addBox(g, pool, pool.getPaintMat('#0284c7'), 34, 1.8, 4.5, 0, 12.5, 0);
      addBox(g, pool, pool.chromeMat, 2.2, 13, 2.2, -16.5, 6.5, 0);
      addBox(g, pool, pool.chromeMat, 2.2, 13, 2.2, 16.5, 6.5, 0);
    } else if (zone.id === 'jatrabari') {
      addBox(g, pool, pool.getPaintMat('#64748b'), 36, 2.2, 6, 0, 12.2, 0);
      addBox(g, pool, pool.getPaintMat('#475569'), 3.2, 13, 3.2, -16.5, 6.5, 0);
      addBox(g, pool, pool.getPaintMat('#475569'), 3.2, 13, 3.2, 16.5, 6.5, 0);
    } else {
      addBox(g, pool, pool.getPaintMat('#7f1d1d'), 28, 1.6, 3.2, 0, 9.8, 0);
      addBox(g, pool, pool.getPaintMat('#991b1b'), 1.6, 10, 1.6, -14.2, 5, 0);
      addBox(g, pool, pool.getPaintMat('#991b1b'), 1.6, 10, 1.6, 14.2, 5, 0);
    }
    disposables.push(addBoard(g, '#0f172a', '#facc15', `${zone.bn} · ${zone.name}`, zone.landmarkBn, 0, 7.6, 4));
    const bb = SATIRICAL_BILLBOARDS[idx % SATIRICAL_BILLBOARDS.length];
    disposables.push(addBoard(g, bb.bg, bb.border, bb.headline, `${bb.brand} · ${bb.subline}`, 20.5, 6.8, -32, -Math.PI / 2, 11, 4.2));
    if (idx + 6 < SATIRICAL_BILLBOARDS.length) {
      const bb2 = SATIRICAL_BILLBOARDS[idx + 6];
      disposables.push(addBoard(g, bb2.bg, bb2.border, bb2.headline, `${bb2.brand} · ${bb2.subline}`, -20.5, 6.8, -80, Math.PI / 2, 11, 4.2));
    }
    entries.push({ worldZ: zone.spawnZ - 60, group: g, dispose: () => disposables.forEach((d) => d()) });
  });

  return entries;
}

export function createDhakaSideBuilding(pool: BaperModelPool, seed: number): THREE.Group {
  const g = new THREE.Group();
  const palettes = ['#e2e8f0', '#cbd5e1', '#fde68a', '#fed7aa', '#bae6fd', '#fecdd3'];
  const w = 9 + (seed % 5) * 1.4;
  const h = 11 + (seed % 7) * 2.8;
  const d = 10 + (seed % 4) * 1.8;
  addBox(g, pool, pool.getPaintMat(palettes[seed % palettes.length]), w, h, d, 0, h * 0.5, 0);
  addBox(g, pool, pool.glassMat, w + 0.16, h * 0.55, d * 0.72, 0, h * 0.56, 0);
  addBox(g, pool, pool.getPaintMat('#1e293b'), 1.8, 1.8, 1.8, 0, h + 0.9, 0);
  return g;
}
