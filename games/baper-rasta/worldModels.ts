import * as THREE from 'three';
import { addBox, addWheel, BaperModelPool } from './modelPool';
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
    water.scale.set(2.8, 0.06, 2.5);
    water.position.y = 0.03;
    group.add(water);
    const mudRim = new THREE.Mesh(pool.unitCyl, pool.getPaintMat('#451a03'));
    mudRim.scale.set(3.2, 0.04, 2.8);
    mudRim.position.y = 0.01;
    group.add(mudRim);
    // Banana tree (কলাগাছ) planted in Dhaka pothole + fisherman with rod & bucket!
    const stem = new THREE.Mesh(pool.unitCyl, pool.getPaintMat('#4d7c0f'));
    stem.scale.set(0.18, 1.75, 0.18);
    stem.position.set(-0.6, 0.88, 0);
    group.add(stem);
    for (const ang of [-0.5, 0.5, 2.1, -2.1]) {
      addBox(group, pool, pool.getPaintMat('#65a30d'), 0.35, 0.05, 1.15, -0.6 + Math.sin(ang) * 0.45, 1.68, Math.cos(ang) * 0.45, 0.25, ang, 0);
    }
    const fisher = createPedestrianMesh(pool, '#0ea5e9').group;
    fisher.scale.set(0.85, 0.72, 0.85);
    fisher.position.set(1.35, 0, 0.4);
    group.add(fisher);
    addBox(group, pool, pool.getPaintMat('#78350f'), 0.05, 0.05, 1.9, 0.85, 1.1, -0.25, 0.35, 0.3, 0);
    addBox(group, pool, pool.getPaintMat('#ef4444'), 0.38, 0.4, 0.38, 1.75, 0.2, 0.5);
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
    // Branch with red warning rag (লাল কাপড় বাঁধা ডাল)
    addBox(group, pool, pool.trunkMat, 0.08, 1.5, 0.08, 0, 0.75, 0, 0.12, 0, -0.15);
    addBox(group, pool, pool.sgtStopMat, 0.42, 0.32, 0.05, 0.22, 1.38, 0.05, 0, 0, -0.18);
  } else if (kind === 'oborodh') {
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    disposables.push(() => fireMat.dispose());
    addBox(group, pool, pool.tireMat, 1.3, 0.48, 1.3, -1.5, 0.24, 0);
    addBox(group, pool, pool.tireMat, 1.3, 0.48, 1.3, 1.5, 0.24, 0);
    const flame = new THREE.Mesh(pool.unitCone, fireMat);
    flame.scale.set(1.1, 1.65, 1.1);
    flame.position.set(-1.5, 0.9, 0);
    group.add(flame);
    // Protesters' Handcart Ramp (ঠেলাগাড়ি র‍্যাম্প - drive up to fly!)
    addBox(group, pool, pool.tongWoodMat, 2.4, 0.22, 3.8, 0.2, 0.65, 0, 0.28, 0, 0);
    addWheel(group, pool, 0.42, 0.14, -1.0, 0.42, -0.4);
    addWheel(group, pool, 0.42, 0.14, 1.4, 0.42, -0.4);
    addBox(group, pool, pool.getPaintMat('#ca8a04'), 5.8, 0.16, 0.16, 0, 1.05, 0.3, 0, 0, 0.06);
    const tex = makeCanvasLabelTexture('#7f1d1d', '#facc15', 'অবরোধ র‍্যাম্প!', 'গতি তুলে উড়ুন!');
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
      for (const sx of [-31.5, -29.2, -27, -24.8, -22.5]) {
        const h = sx === -27 ? 13.5 : Math.abs(sx + 27) < 3 ? 10.5 : 8.2;
        addBox(g, pool, whiteMat, 0.65, h, 0.65, sx, h * 0.5 + 0.6, -1.5);
      }
      const redSun = new THREE.Mesh(pool.unitCyl, pool.sgtStopMat);
      redSun.rotation.x = Math.PI / 2;
      redSun.scale.set(8.2, 0.35, 8.2);
      redSun.position.set(-27, 6.5, -5.2);
      g.add(redSun);
      // Shahbagh Flower Stalls
      for (let f = 0; f < 4; f++) {
        addBox(g, pool, pool.getPaintMat('#f43f5e'), 2.2, 1.3, 2.2, 21, 0.65, -18 + f * 6);
        addBox(g, pool, pool.getPaintMat('#facc15'), 2.5, 0.15, 2.5, 21, 2.2, -18 + f * 6);
      }
    } else if (zone.id === 'gulistan') {
      addBox(g, pool, pool.getPaintMat('#9a3412'), 16, 11, 22, -28, 5.5, 0);
      // Shapla Chattar Monument + Iconic Blue Hawker Umbrellas (নীল ছাতা)
      const shaplaBase = new THREE.Mesh(pool.unitCyl, pool.getPaintMat('#e2e8f0'));
      shaplaBase.scale.set(6.5, 1.2, 6.5);
      shaplaBase.position.set(25, 0.6, 0);
      g.add(shaplaBase);
      const lotus = new THREE.Mesh(pool.unitCone, pool.getPaintMat('#f8fafc'));
      lotus.scale.set(3.2, 5.2, 3.2);
      lotus.position.set(25, 3.4, 0);
      g.add(lotus);
      for (let u = 0; u < 6; u++) {
        const uz = -24 + u * 8;
        const side = u % 2 === 0 ? 15.8 : -15.8;
        const pole = new THREE.Mesh(pool.unitCyl, pool.chromeMat);
        pole.scale.set(0.08, 2.3, 0.08);
        pole.position.set(side, 1.15, uz);
        const umb = new THREE.Mesh(pool.unitCone, pool.getPaintMat('#0284c7'));
        umb.scale.set(2.4, 0.85, 2.4);
        umb.position.set(side, 2.35, uz);
        g.add(pole, umb);
      }
    } else if (zone.id === 'mirpur10') {
      addBox(g, pool, pool.getPaintMat('#e2e8f0'), 24, 4.5, 24, 0, 13.8, 0);
      addBox(g, pool, pool.getPaintMat('#059669'), 24.4, 0.8, 24.4, 0, 15.8, 0);
    } else if (zone.id === 'uttara') {
      addBox(g, pool, pool.getPaintMat('#0284c7'), 34, 1.8, 4.5, 0, 12.5, 0);
      addBox(g, pool, pool.chromeMat, 2.2, 13, 2.2, -16.5, 6.5, 0);
      addBox(g, pool, pool.chromeMat, 2.2, 13, 2.2, 16.5, 6.5, 0);
    } else if (zone.id === 'padma_bridge') {
      addBox(g, pool, pool.getPaintMat('#1e3a8a'), 36, 2.4, 5.5, 0, 12.8, 0);
      addBox(g, pool, pool.getPaintMat('#94a3b8'), 2.8, 13.5, 2.8, -16.5, 6.7, 0);
      addBox(g, pool, pool.getPaintMat('#94a3b8'), 2.8, 13.5, 2.8, 16.5, 6.7, 0);
    } else if (zone.id === 'chattogram') {
      addBox(g, pool, pool.getPaintMat('#0284c7'), 34, 2.0, 4.0, 0, 11.4, 0);
      addBox(g, pool, pool.getPaintMat('#facc15'), 2.2, 11.5, 2.2, -16.2, 5.7, 0);
      addBox(g, pool, pool.getPaintMat('#facc15'), 2.2, 11.5, 2.2, 16.2, 5.7, 0);
    } else if (zone.id === 'sylhet') {
      addBox(g, pool, pool.getPaintMat('#991b1b'), 34, 2.2, 4.2, 0, 11.2, 0);
      addBox(g, pool, pool.getPaintMat('#7f1d1d'), 2.4, 11.5, 2.4, -16.2, 5.7, 0);
      addBox(g, pool, pool.getPaintMat('#7f1d1d'), 2.4, 11.5, 2.4, 16.2, 5.7, 0);
    } else if (zone.id === 'khulna') {
      addBox(g, pool, pool.getPaintMat('#14532d'), 32, 2.0, 3.8, 0, 11.0, 0);
      addBox(g, pool, pool.getPaintMat('#78350f'), 2.0, 11.2, 2.0, -15.8, 5.6, 0);
      addBox(g, pool, pool.getPaintMat('#78350f'), 2.0, 11.2, 2.0, 15.8, 5.6, 0);
    } else if (zone.id === 'mymensingh') {
      addBox(g, pool, pool.getPaintMat('#fef3c7'), 22, 9.5, 16, -30, 4.8, 0);
      addBox(g, pool, pool.getPaintMat('#b91c1c'), 23, 1.4, 17, -30, 9.8, 0);
      addBox(g, pool, pool.getPaintMat('#7f1d1d'), 28, 1.6, 3.2, 0, 9.8, 0);
    } else {
      addBox(g, pool, pool.getPaintMat('#065f46'), 30, 1.8, 3.5, 0, 10.6, 0);
      addBox(g, pool, pool.getPaintMat('#047857'), 1.8, 10.8, 1.8, -15.0, 5.4, 0);
      addBox(g, pool, pool.getPaintMat('#047857'), 1.8, 10.8, 1.8, 15.0, 5.4, 0);
    }
    disposables.push(addBoard(g, '#065f46', '#f8fafc', `${zone.bn} · ${zone.name}`, zone.landmarkBn, 0, 11.8, 16, 0, 13, 3.6));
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

const DHAKA_SHOP_SIGNS: Array<[string, string, string]> = [
  ['#991b1b', '#fde047', 'ভাই ভাই ট্রেডার্স'],
  ['#be185d', '#fbcfe8', 'রূপসী বিউটি পার্লার'],
  ['#065f46', '#6ee7b7', 'বিসমিল্লাহ হোটেল'],
  ['#1e3a8a', '#93c5fd', 'নিউ ফ্যাশন হাউজ'],
  ['#7c2d12', '#fdba74', 'আল মদিনা ফার্নিচার'],
  ['#0f766e', '#5eead4', 'লাকী ফটোকপি'],
  ['#78350f', '#facc15', 'সততা জুয়েলার্স'],
  ['#3730a3', '#c4b5fd', 'এশিয়া কম্পিউটার'],
  ['#14532d', '#86efac', 'সবুজ ফার্মেসি'],
  ['#9f1239', '#fecdd3', 'মামা ফাস্টফুড'],
];

export function createDhakaSideBuilding(
  pool: BaperModelPool,
  seed: number,
  side: -1 | 1 = 1,
  disposables?: Array<() => void>
): THREE.Group {
  const g = new THREE.Group();
  const palettes = ['#c2410c', '#fef3c7', '#fed7aa', '#b91c1c', '#e7e5e4', '#fde68a'];
  const awningColors = ['#dc2626', '#0284c7', '#059669', '#d97706', '#7c3aed'];
  const w = 10 + (seed % 3) * 1.2;
  const h = 8.5 + (seed % 4) * 1.8;
  const d = 15.0;
  const faceX = side === -1 ? w * 0.5 + 0.16 : -(w * 0.5 + 0.16);
  const faceRy = side === -1 ? Math.PI / 2 : -Math.PI / 2;

  // Low-rise Dhaka 3-5 story building with warm terracotta/cream facade
  addBox(g, pool, pool.getPaintMat(palettes[seed % palettes.length]), w, h, d, 0, h * 0.5, 0);
  addBox(g, pool, pool.buildingFacadeMat, w + 0.14, h - 3.6, d + 0.14, 0, 3.6 + (h - 3.6) * 0.5, 0);

  // Bright ground-floor shopfront showcase + slanted awning over footpath
  addBox(g, pool, pool.shopShowcaseMat, w + 0.22, 3.1, d - 1.2, 0, 1.55, 0);
  const awningX = side === -1 ? w * 0.5 + 1.1 : -(w * 0.5 + 1.1);
  addBox(
    g,
    pool,
    pool.getPaintMat(awningColors[seed % awningColors.length]),
    2.5,
    0.22,
    d - 0.8,
    awningX,
    3.15,
    0,
    0,
    0,
    side === -1 ? -0.22 : 0.22
  );

  // Bengali shop signboard mounted flush on the shopfront fascia
  const sIdx = Math.abs(Math.floor(seed));
  const [bg, border, label] = DHAKA_SHOP_SIGNS[sIdx % DHAKA_SHOP_SIGNS.length];
  const tex = makeCanvasLabelTexture(bg, border, label);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const geo = new THREE.PlaneGeometry(11.0, 1.45);
  const sign = new THREE.Mesh(geo, mat);
  sign.position.set(faceX + (side === -1 ? 0.12 : -0.12), 3.85, 0);
  sign.rotation.y = faceRy;
  g.add(sign);
  if (disposables) {
    disposables.push(() => { tex.dispose(); mat.dispose(); geo.dispose(); });
  }

  // Rooftop parapet & iconic black/blue Dhaka water tank (গাজী ট্যাংক)
  addBox(g, pool, pool.getPaintMat('#475569'), w + 0.3, 0.75, d + 0.3, 0, h + 0.35, 0);
  const tank = new THREE.Mesh(pool.unitCyl, seed % 2 === 0 ? pool.waterTankMat : pool.getPaintMat('#0284c7'));
  tank.scale.set(1.75, 2.1, 1.75);
  tank.position.set(0, h + 1.4, -3.5);
  g.add(tank);
  return g;
}

export function createStreetBunting(pool: BaperModelPool): THREE.Group {
  const g = new THREE.Group();
  addBox(g, pool, pool.hairMat, 39, 0.04, 0.04, 0, 8.6, 0);
  const colors = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#ec4899'];
  for (let i = 0; i < 16; i++) {
    const x = -17.5 + i * 2.33;
    const sag = Math.sin((i / 15) * Math.PI) * 0.85;
    const flag = new THREE.Mesh(pool.unitCone, pool.getPaintMat(colors[i % colors.length]));
    flag.scale.set(0.65, 0.85, 0.08);
    flag.rotation.z = Math.PI;
    flag.position.set(x, 8.15 - sag, 0);
    g.add(flag);
  }
  return g;
}

export function createDhakaTreeAndLamp(pool: BaperModelPool, isKrishnochura: boolean): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(pool.unitCyl, pool.trunkMat);
  trunk.scale.set(0.32, 3.2, 0.32);
  trunk.position.set(0, 1.6, 0);
  g.add(trunk);
  const canopy = new THREE.Mesh(pool.unitSphere, isKrishnochura ? pool.krishnochuraMat : pool.treeLeafMat);
  canopy.scale.set(2.9, 2.2, 2.9);
  canopy.position.set(0, 3.7, 0);
  g.add(canopy);
  return g;
}

export function createFootpathCluster(pool: BaperModelPool, seed: number, side: -1 | 1): THREE.Group {
  const g = new THREE.Group();
  const umbColors = ['#0284c7', '#dc2626', '#16a34a', '#d97706'];
  // Hawker stall table + product crates + umbrella right on the footpath
  if (seed % 2 === 0) {
    addBox(g, pool, pool.tongWoodMat, 1.7, 0.82, 1.25, 0, 0.41, 0);
    addBox(g, pool, pool.getPaintMat('#ef4444'), 0.45, 0.32, 0.45, -0.35, 0.98, 0.15);
    addBox(g, pool, pool.getPaintMat('#facc15'), 0.45, 0.28, 0.45, 0.35, 0.96, -0.15);
    const pole = new THREE.Mesh(pool.unitCyl, pool.chromeMat);
    pole.scale.set(0.07, 2.35, 0.07);
    pole.position.set(0, 1.18, 0);
    g.add(pole);
    const umb = new THREE.Mesh(pool.unitCone, pool.getPaintMat(umbColors[seed % umbColors.length]));
    umb.scale.set(2.35, 0.72, 2.35);
    umb.position.set(0, 2.38, 0);
    g.add(umb);
    const vendor = createPedestrianMesh(pool, umbColors[(seed + 1) % umbColors.length]).group;
    vendor.position.set(side * 0.9, 0, 0.75);
    g.add(vendor);
  } else {
    // Footpath electric utility pole + overhead wire + small dustbin/bench
    const ep = new THREE.Mesh(pool.unitCyl, pool.poleConcreteMat);
    ep.scale.set(0.24, 6.8, 0.24);
    ep.position.set(-side * 0.8, 3.4, 0);
    g.add(ep);
    addBox(g, pool, pool.poleConcreteMat, 1.4, 0.12, 0.12, -side * 0.8, 6.4, 0);
    addBox(g, pool, pool.hairMat, 0.04, 0.04, 30, -side * 0.8, 6.5, 0);
    addBox(g, pool, pool.getPaintMat('#16a34a'), 0.55, 0.75, 0.55, 0.4, 0.38, 2.4);
  }
  return g;
}

export function createCrossroadBlock(
  pool: BaperModelPool,
  isFourWay: boolean,
  disposables: Array<() => void>
): THREE.Group {
  const g = new THREE.Group();
  const crossRoadMat = pool.getPaintMat('#475569');
  const zebraMat = pool.getPaintMat('#f8fafc');
  const branches = isFourWay ? [-1, 1] : [1];
  for (const dir of branches) {
    // Flush side-street asphalt starting right at main road edge (x = ±15.6..75)
    addBox(g, pool, crossRoadMat, 60, 0.04, 20, dir * 45.6, -0.015, 0);
    // Side-street footpaths & yellow-black curbs along the crossroad edges
    for (const sz of [-12.2, 12.2]) {
      addBox(g, pool, pool.footpathMat, 60, 0.18, 4.4, dir * 45.6, 0.09, sz);
      addBox(g, pool, pool.curbStripeMat, 60, 0.22, 0.45, dir * 45.6, 0.11, sz > 0 ? 10.0 : -10.0);
    }
    // Dashed center line down the side street
    for (let dx = 22; dx <= 64; dx += 10) {
      addBox(g, pool, zebraMat, 5.5, 0.03, 0.22, dir * dx, 0.02, 0);
    }
    // Zebra crosswalk on side street entrance
    for (let kz = -4; kz <= 4; kz++) {
      if (kz === 0) continue;
      addBox(g, pool, zebraMat, 3.0, 0.03, 0.85, dir * 17.6, 0.02, kz * 2.0);
    }
  }
  // White zebra crosswalk stripes on main road approaches (flush with asphalt)
  for (let zi = -6; zi <= 6; zi++) {
    if (zi === 0) continue;
    addBox(g, pool, zebraMat, 0.85, 0.03, 3.2, zi * 2.1, 0.02, -12.4);
    addBox(g, pool, zebraMat, 0.85, 0.03, 3.2, zi * 2.1, 0.02, 12.4);
  }
  // Side-street receding buildings
  for (const dir of branches) {
    for (const sz of [-20.2, 20.2]) {
      const sb = createDhakaSideBuilding(pool, Math.floor(Math.abs(dir * 35 + sz)), sz < 0 ? 1 : -1, disposables);
      sb.rotation.y = Math.PI / 2;
      sb.position.set(dir * 34, 0, sz);
      g.add(sb);
    }
  }
  return g;
}
