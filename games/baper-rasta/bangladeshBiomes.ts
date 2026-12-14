import * as THREE from 'three';
import { getDhakaZoneForZ, isDividerBreak } from './engineInit';
import { addBox, BaperModelPool } from './modelPool';
import { makeCanvasLabelTexture } from './textures';
import { BaperZoneId } from './types';
import {
  createCrossroadBlock,
  createDhakaSideBuilding,
  createDhakaTreeAndLamp,
  createFootpathCluster,
  createPedestrianMesh,
  createStreetBunting,
} from './worldModels';

export interface AmbientWalker {
  mesh: THREE.Group;
  baseX: number;
  baseZ: number;
  speed: number;
  dir: 1 | -1;
  phase: number;
}

export interface StreamedChunk {
  chunkIdx: number;
  worldZ: number;
  zoneId: BaperZoneId;
  group: THREE.Group;
  walkers: AmbientWalker[];
  dispose: () => void;
}

function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addPalmTree(
  parent: THREE.Group,
  pool: BaperModelPool,
  x: number,
  z: number,
  height: number,
  lean: number,
  disposables: Array<() => void>
) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(pool.unitCyl, pool.trunkMat);
  trunk.scale.set(0.24, height, 0.24);
  trunk.position.set(0, height * 0.5, 0);
  trunk.rotation.z = lean;
  g.add(trunk);
  const topX = -Math.sin(lean) * height * 0.5;
  const leafMat = pool.getPaintMat('#16a34a');
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    addBox(g, pool, leafMat, 0.45, 0.08, 2.3, topX + Math.sin(ang) * 0.9, height, Math.cos(ang) * 0.9, 0.35, ang, 0);
  }
  const cocoMat = pool.getPaintMat('#78350f');
  const coco = new THREE.Mesh(pool.unitSphere, cocoMat);
  coco.scale.set(0.32, 0.32, 0.32);
  coco.position.set(topX, height - 0.3, 0);
  g.add(coco);
  g.position.set(x, 0, z);
  parent.add(g);
  void disposables;
}

function addRiverBoat(parent: THREE.Group, pool: BaperModelPool, x: number, z: number, scale = 1) {
  const g = new THREE.Group();
  addBox(g, pool, pool.tongWoodMat, 2.2 * scale, 0.6 * scale, 7.5 * scale, 0, 0.3 * scale, 0);
  addBox(g, pool, pool.getPaintMat('#0f172a'), 1.8 * scale, 1.1 * scale, 3.2 * scale, 0, 0.95 * scale, 0);
  addBox(g, pool, pool.getPaintMat('#facc15'), 1.9 * scale, 0.14 * scale, 3.3 * scale, 0, 1.52 * scale, 0);
  g.position.set(x, -0.1, z);
  parent.add(g);
}

export function buildProceduralChunk(
  pool: BaperModelPool,
  chunkIdx: number,
  worldSeed: number,
  footpathGeo: THREE.BufferGeometry,
  curbStripeGeo: THREE.BufferGeometry
): StreamedChunk {
  const worldZ = chunkIdx * 30;
  const zone = getDhakaZoneForZ(worldZ);
  const zoneId = zone.id;
  const rand = seededRng(worldSeed + chunkIdx * 977 + 31);
  const disposables: Array<() => void> = [];
  const walkers: AmbientWalker[] = [];
  const seg = new THREE.Group();

  const dashMat = pool.getPaintMat('#f8fafc');
  const pierMat = pool.getPaintMat('#d6d3d1');
  const ekusheyRed = pool.getPaintMat('#dc2626');
  const ekusheyGreen = pool.getPaintMat('#059669');

  const isPadma = zoneId === 'padma_bridge';
  const isDhakaMetro = zoneId === 'shahbagh' || zoneId === 'gulistan' || zoneId === 'mirpur10' || zoneId === 'uttara';
  const isFourWay = !isPadma && worldZ % 180 === 0;
  const isTwoRoad = !isPadma && worldZ % 180 === 90;
  const isIntersection = isFourWay || isTwoRoad;

  // Road divider & lane dashes
  if (!isDividerBreak(worldZ) && !isIntersection) {
    const div = new THREE.Mesh(pool.unitBox, pool.curbStripeMat);
    div.scale.set(1.2, 0.48, 22);
    div.position.set(0, 0.24, 0);
    seg.add(div);
    if (!isPadma) {
      for (const bz of [-7, 7]) {
        const bush = new THREE.Mesh(pool.unitSphere, pool.treeLeafMat);
        bush.scale.set(0.95, 0.72, 1.4);
        bush.position.set(0, 0.68, bz);
        seg.add(bush);
      }
    }
  }
  for (const lx of [-8.2, -4.1, 4.1, 8.2]) {
    const dash = new THREE.Mesh(pool.unitBox, dashMat);
    dash.scale.set(0.18, 0.03, 9);
    dash.position.set(lx, 0.02, 0);
    seg.add(dash);
  }

  // Ekushey Metro Viaduct ONLY in Dhaka Metro zones
  if (isDhakaMetro) {
    const pier = new THREE.Mesh(pool.unitBox, pierMat);
    pier.scale.set(1.45, 9.6, 1.45);
    pier.position.set(0, 4.8, 0);
    seg.add(pier);
    const mural = new THREE.Mesh(pool.unitBox, pool.metroMuralMat);
    mural.scale.set(1.52, 3.6, 1.52);
    mural.position.set(0, 3.2, 0);
    seg.add(mural);
    const band = new THREE.Mesh(pool.unitBox, chunkIdx % 2 === 0 ? ekusheyGreen : ekusheyRed);
    band.scale.set(1.54, 0.6, 1.54);
    band.position.set(0, 1.15, 0);
    seg.add(band);
    const deck = new THREE.Mesh(pool.unitBox, pierMat);
    deck.scale.set(4.8, 0.85, 30);
    deck.position.set(0, 9.9, 0);
    seg.add(deck);
  }

  // Region-specific biome & architecture
  if (isPadma) {
    // Padma Bridge: Wide Padma river water on both sides + iconic grey steel Warren trusses!
    const riverMat = pool.getPaintMat('#0369a1');
    const steelMat = pool.getPaintMat('#94a3b8');
    const darkSteelMat = pool.getPaintMat('#475569');
    for (const sx of [-78, 78]) {
      addBox(seg, pool, riverMat, 124, 0.2, 30, sx, -0.22, 0);
      // Bridge side parapet & steel guardrail
      const sideX = sx < 0 ? -15.9 : 15.9;
      addBox(seg, pool, darkSteelMat, 0.6, 1.4, 30, sideX, 0.7, 0);
      // Vertical + diagonal steel truss chords
      addBox(seg, pool, steelMat, 0.7, 10.5, 0.7, sideX, 5.2, -10);
      addBox(seg, pool, steelMat, 0.7, 10.5, 0.7, sideX, 5.2, 5);
      addBox(seg, pool, steelMat, 0.55, 0.55, 16.5, sideX, 5.6, -2.5, 0.65, 0, 0);
      addBox(seg, pool, steelMat, 0.55, 0.55, 16.5, sideX, 5.6, 12.5, -0.65, 0, 0);
      // River pier below deck
      addBox(seg, pool, pierMat, 2.6, 4.5, 3.2, sideX * 0.9, -1.0, 0);
    }
    // Overhead steel cross-girders
    addBox(seg, pool, steelMat, 32.4, 0.7, 0.8, 0, 10.6, -10);
    addBox(seg, pool, steelMat, 32.4, 0.7, 0.8, 0, 10.6, 5);
    if (rand() > 0.45) {
      addRiverBoat(seg, pool, rand() > 0.5 ? 36 : -38, (rand() - 0.5) * 18, 1.3);
    }
  } else if (isIntersection) {
    seg.add(createCrossroadBlock(pool, isFourWay, disposables));
    if (isTwoRoad) {
      const fpL = new THREE.Mesh(footpathGeo, pool.footpathMat);
      fpL.position.set(-17.8, 0.09, 0);
      const csL = new THREE.Mesh(curbStripeGeo, pool.curbStripeMat);
      csL.position.set(-15.65, 0.11, 0);
      seg.add(fpL, csL);
      for (const subZ of [-7.5, 7.5]) {
        const bL = createDhakaSideBuilding(pool, chunkIdx + (subZ > 0 ? 1 : 2), -1, disposables);
        bL.position.set(-25.2, 0, subZ);
        seg.add(bL);
      }
    }
  } else {
    // Footpaths & curbs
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

    if (isDhakaMetro) {
      // Dense Dhaka city blocks
      const treeL = createDhakaTreeAndLamp(pool, chunkIdx % 3 === 0);
      treeL.position.set(-19.0, 0.16, 11);
      const treeR = createDhakaTreeAndLamp(pool, chunkIdx % 4 === 1);
      treeR.position.set(19.0, 0.16, -11);
      seg.add(treeL, treeR);

      const fpL = createFootpathCluster(pool, chunkIdx + 1, -1);
      fpL.position.set(-17.4, 0.18, -3);
      const fpR = createFootpathCluster(pool, chunkIdx + 2, 1);
      fpR.position.set(17.4, 0.18, 3);
      seg.add(fpL, fpR);

      for (const subZ of [-7.5, 7.5]) {
        const bL = createDhakaSideBuilding(pool, chunkIdx * 2 + (subZ > 0 ? 3 : 5), -1, disposables);
        bL.position.set(-25.2, 0, subZ);
        seg.add(bL);
        const bR = createDhakaSideBuilding(pool, chunkIdx * 2 + (subZ > 0 ? 7 : 9), 1, disposables);
        bR.position.set(25.2, 0, subZ);
        seg.add(bR);
      }
      if (worldZ % 60 === 30) {
        seg.add(createStreetBunting(pool));
      }
    } else if (zoneId === 'chattogram') {
      // Marine Drive: Hills + Coconut Palms on Left, Sandy Beach + Bay of Bengal on Right
      const hillMat = pool.getPaintMat('#15803d');
      const hill = new THREE.Mesh(pool.unitCone, hillMat);
      hill.scale.set(26, 14 + rand() * 8, 28);
      hill.position.set(-38, 6, 0);
      seg.add(hill);
      addPalmTree(seg, pool, -21, -8, 6.2, -0.14, disposables);
      addPalmTree(seg, pool, -21, 7, 5.8, -0.1, disposables);
      // Golden sand beach + Bay of Bengal
      addBox(seg, pool, pool.getPaintMat('#fde68a'), 22, 0.15, 30, 31, 0.02, 0);
      addBox(seg, pool, pool.getPaintMat('#0284c7'), 95, 0.12, 30, 89, -0.12, 0);
      addBox(seg, pool, pool.getPaintMat('#e0f2fe'), 1.8, 0.14, 30, 42.5, -0.04, 0);
      // Beach umbrella
      const umb = new THREE.Mesh(pool.unitCone, pool.getPaintMat(chunkIdx % 2 === 0 ? '#ef4444' : '#0ea5e9'));
      umb.scale.set(2.6, 0.85, 2.6);
      umb.position.set(26, 2.3, (rand() - 0.5) * 14);
      seg.add(umb);
    } else if (zoneId === 'sylhet') {
      // Sylhet: Stepped Emerald Tea Gardens on both sides + shade trees
      const teaMat1 = pool.getPaintMat('#16a34a');
      const teaMat2 = pool.getPaintMat('#15803d');
      for (const side of [-1, 1] as const) {
        addBox(seg, pool, teaMat2, 24, 2.6, 30, side * 32, 1.3, 0);
        addBox(seg, pool, teaMat1, 24, 4.8, 30, side * 52, 2.4, 0);
        for (let tz = -11; tz <= 11; tz += 5.5) {
          addBox(seg, pool, teaMat1, 18, 1.15, 3.2, side * 29, 2.8, tz);
        }
        const shade = createDhakaTreeAndLamp(pool, false);
        shade.scale.set(1.25, 1.4, 1.25);
        shade.position.set(side * 27, 2.2, (rand() - 0.5) * 12);
        seg.add(shade);
      }
      if (chunkIdx % 3 === 0) {
        const fpL = createFootpathCluster(pool, chunkIdx, -1);
        fpL.position.set(-17.4, 0.18, 0);
        seg.add(fpL);
      }
    } else if (zoneId === 'rajshahi') {
      // Rajshahi: Lush Mango Orchards + Clean Silk City + Padma Riverbank
      const mangoMat = pool.getPaintMat('#f59e0b');
      for (let mz = -9; mz <= 9; mz += 9) {
        const tree = createDhakaTreeAndLamp(pool, false);
        tree.scale.set(1.2, 1.15, 1.2);
        tree.position.set(-24, 0.15, mz);
        seg.add(tree);
        for (const mx of [-25, -23]) {
          const mango = new THREE.Mesh(pool.unitSphere, mangoMat);
          mango.scale.set(0.32, 0.36, 0.32);
          mango.position.set(mx, 3.3, mz + 1.1);
          seg.add(mango);
        }
      }
      if (chunkIdx % 2 === 0) {
        const bL = createDhakaSideBuilding(pool, chunkIdx + 4, -1, disposables);
        bL.position.set(-34, 0, 0);
        seg.add(bL);
      }
      // Padma riverside on right
      addBox(seg, pool, pool.getPaintMat('#16a34a'), 10, 0.2, 30, 25, 0.04, 0);
      addBox(seg, pool, pool.getPaintMat('#0369a1'), 95, 0.15, 30, 77, -0.25, 0);
    } else if (zoneId === 'khulna') {
      // Sundarbans: Dense Mangrove Forest + Tidal Creeks + Tiger Warning Signs
      const swampMat = pool.getPaintMat('#14532d');
      const creekMat = pool.getPaintMat('#0e7490');
      for (const side of [-1, 1] as const) {
        addBox(seg, pool, swampMat, 36, 0.16, 30, side * 38, 0.04, 0);
        addBox(seg, pool, creekMat, 8, 0.18, 30, side * 32, 0.01, 0);
        for (let kz = -10; kz <= 10; kz += 6.5) {
          const mg = createDhakaTreeAndLamp(pool, false);
          mg.scale.set(1.3, 1.25, 1.3);
          mg.position.set(side * (22 + (kz % 2) * 3), 0.1, kz);
          seg.add(mg);
          // Aerial stilt roots
          for (const rx of [-0.7, 0.7]) {
            addBox(seg, pool, pool.trunkMat, 0.12, 1.1, 0.12, side * 22 + rx, 0.55, kz, 0.25, 0, side * 0.25);
          }
        }
      }
      if (chunkIdx % 3 === 1) {
        const tex = makeCanvasLabelTexture('#78350f', '#facc15', 'সাবধান! সুন্দরবন', 'বাঘের এলাকা · হর্ন দেবেন না');
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
        const geo = new THREE.PlaneGeometry(4.5, 1.8);
        const sign = new THREE.Mesh(geo, mat);
        sign.position.set(-18.5, 2.5, 0);
        sign.rotation.y = Math.PI / 4;
        seg.add(sign);
        disposables.push(() => { tex.dispose(); mat.dispose(); geo.dispose(); });
      }
    } else if (zoneId === 'barishal') {
      // Barishal: Canals, Boats, Coconut & Betel-nut Palms + Ghat Shops
      const canalMat = pool.getPaintMat('#0284c7');
      for (const side of [-1, 1] as const) {
        addBox(seg, pool, canalMat, 60, 0.15, 30, side * 52, -0.25, 0);
        addPalmTree(seg, pool, side * 20.5, -7, 6.8, side * 0.08, disposables);
        addPalmTree(seg, pool, side * 21.5, 8, 7.2, side * -0.06, disposables);
        if (rand() > 0.4) {
          addRiverBoat(seg, pool, side * 29, (rand() - 0.5) * 14, 0.9);
        }
      }
      if (chunkIdx % 2 === 0) {
        const fpR = createFootpathCluster(pool, chunkIdx + 3, 1);
        fpR.position.set(17.4, 0.18, 0);
        seg.add(fpR);
      }
    } else if (zoneId === 'rangpur') {
      // Rangpur: Golden Paddy Fields & Bamboo Groves
      const paddyMat = pool.getPaintMat('#eab308');
      const bundMat = pool.getPaintMat('#65a30d');
      const bambooMat = pool.getPaintMat('#84cc16');
      for (const side of [-1, 1] as const) {
        addBox(seg, pool, paddyMat, 55, 0.55, 28, side * 48, 0.25, 0);
        addBox(seg, pool, bundMat, 55, 0.65, 0.8, side * 48, 0.3, 0);
        for (let bi = 0; bi < 4; bi++) {
          addBox(seg, pool, bambooMat, 0.18, 7.2, 0.18, side * (22 + bi * 0.6), 3.6, -8 + bi * 1.4, 0.08, 0, side * 0.08);
        }
      }
      if (chunkIdx % 2 === 1) {
        const bL = createDhakaSideBuilding(pool, chunkIdx + 2, -1, disposables);
        bL.position.set(-25.2, 0, -7.5);
        seg.add(bL);
      }
    } else {
      // Mymensingh: Brahmaputra Riverbank & Shashi Lodge Heritage Campus
      const bL = createDhakaSideBuilding(pool, chunkIdx + 5, -1, disposables);
      bL.position.set(-25.2, 0, 0);
      seg.add(bL);
      const treeL = createDhakaTreeAndLamp(pool, true);
      treeL.position.set(-19.2, 0.16, 10);
      seg.add(treeL);
      addBox(seg, pool, pool.getPaintMat('#16a34a'), 12, 0.16, 30, 26, 0.04, 0);
      addBox(seg, pool, pool.getPaintMat('#0369a1'), 90, 0.15, 30, 77, -0.25, 0);
    }

    // Spawn 3-4 ambient animated footpath walkers per non-bridge chunk
    const walkerColors = ['#38bdf8', '#f43f5e', '#facc15', '#34d399', '#a78bfa', '#fb923c'];
    const walkerCount = isDhakaMetro ? 4 : 3;
    for (let wi = 0; wi < walkerCount; wi++) {
      const side = wi % 2 === 0 ? -1 : 1;
      const baseX = side * (17.2 + (wi % 2) * 1.1);
      const baseZ = -11 + wi * 6.5;
      const wMesh = createPedestrianMesh(pool, walkerColors[(chunkIdx + wi) % walkerColors.length]).group;
      wMesh.position.set(baseX, 0.18, baseZ);
      seg.add(wMesh);
      walkers.push({
        mesh: wMesh,
        baseX,
        baseZ,
        speed: 1.6 + rand() * 1.4,
        dir: wi % 2 === 0 ? 1 : -1,
        phase: rand() * 10,
      });
    }
  }

  return {
    chunkIdx,
    worldZ,
    zoneId,
    group: seg,
    walkers,
    dispose: () => disposables.forEach((d) => d()),
  };
}
