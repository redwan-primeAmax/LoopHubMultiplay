import * as THREE from 'three';
import { instantiateAnimatedGlb, instantiateStaticGlb } from '@/lib/three/glbLibrary';
import { BaperGarageLoadout, DEFAULT_BAPER_LOADOUT } from './garageProfile';
import { BaperVehicleType, TrafficKind } from './types';

export interface BaperModelPool {
  unitBox: THREE.BoxGeometry;
  unitCyl: THREE.CylinderGeometry;
  unitSphere: THREE.SphereGeometry;
  unitCone: THREE.ConeGeometry;
  unitCapsule: THREE.CapsuleGeometry;
  chargeRing: THREE.RingGeometry;
  tireMat: THREE.MeshLambertMaterial;
  rimMat: THREE.MeshLambertMaterial;
  chromeMat: THREE.MeshLambertMaterial;
  glassMat: THREE.MeshLambertMaterial;
  headlightMat: THREE.MeshBasicMaterial;
  taillightMat: THREE.MeshBasicMaterial;
  skinMat: THREE.MeshLambertMaterial;
  hairMat: THREE.MeshLambertMaterial;
  darkPantsMat: THREE.MeshLambertMaterial;
  busStripeMat: THREE.MeshLambertMaterial;
  busRoofMat: THREE.MeshLambertMaterial;
  truckArtMat: THREE.MeshLambertMaterial;
  truckTarpMat: THREE.MeshLambertMaterial;
  truckWoodMat: THREE.MeshLambertMaterial;
  rickshawHoodMat: THREE.MeshLambertMaterial;
  rickshawTrimMat: THREE.MeshLambertMaterial;
  tongWoodMat: THREE.MeshLambertMaterial;
  tongAwningRed: THREE.MeshLambertMaterial;
  tongAwningWhite: THREE.MeshLambertMaterial;
  tongLanternMat: THREE.MeshBasicMaterial;
  poleConcreteMat: THREE.MeshLambertMaterial;
  poleTransMat: THREE.MeshLambertMaterial;
  poleRingMat: THREE.MeshBasicMaterial;
  yellowBayMat: THREE.MeshBasicMaterial;
  greenBayMat: THREE.MeshBasicMaterial;
  pinkBayMat: THREE.MeshBasicMaterial;
  signalMetalMat: THREE.MeshLambertMaterial;
  sgtShirtMat: THREE.MeshLambertMaterial;
  sgtVestMat: THREE.MeshBasicMaterial;
  sgtHelmetMat: THREE.MeshLambertMaterial;
  sgtStopMat: THREE.MeshBasicMaterial;
  getPaintMat: (hex: string) => THREE.MeshLambertMaterial;
  dispose: () => void;
}

export function createBaperModelPool(): BaperModelPool {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  const unitSphere = new THREE.SphereGeometry(0.5, 10, 8);
  const unitCone = new THREE.ConeGeometry(0.5, 1, 8);
  const unitCapsule = new THREE.CapsuleGeometry(0.24, 0.55, 4, 8);
  const chargeRing = new THREE.RingGeometry(1.5, 2.35, 20);
  chargeRing.rotateX(-Math.PI / 2);

  const tireMat = new THREE.MeshLambertMaterial({ color: 0x161922 });
  const rimMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const chromeMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x1e3a5f });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xcf9468 });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x1a1410 });
  const darkPantsMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const busStripeMat = new THREE.MeshLambertMaterial({ color: 0xfef08a });
  const busRoofMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const truckArtMat = new THREE.MeshLambertMaterial({ color: 0xf43f5e });
  const truckTarpMat = new THREE.MeshLambertMaterial({ color: 0x166534 });
  const truckWoodMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const rickshawHoodMat = new THREE.MeshLambertMaterial({ color: 0xe11d48 });
  const rickshawTrimMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const tongWoodMat = new THREE.MeshLambertMaterial({ color: 0x7c4a21 });
  const tongAwningRed = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const tongAwningWhite = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
  const tongLanternMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const poleConcreteMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const poleTransMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const poleRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
  });
  const yellowBayMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.42,
  });
  const greenBayMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.36,
  });
  const pinkBayMat = new THREE.MeshBasicMaterial({
    color: 0xf472b6,
    transparent: true,
    opacity: 0.65,
  });

  const signalMetalMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const sgtShirtMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
  const sgtVestMat = new THREE.MeshBasicMaterial({ color: 0xa3e635 });
  const sgtHelmetMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const sgtStopMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const paintCache = new Map<string, THREE.MeshLambertMaterial>();
  const getPaintMat = (hex: string) => {
    let m = paintCache.get(hex);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: hex });
      paintCache.set(hex, m);
    }
    return m;
  };

  const allMats: THREE.Material[] = [
    tireMat,
    rimMat,
    chromeMat,
    glassMat,
    headlightMat,
    taillightMat,
    skinMat,
    hairMat,
    darkPantsMat,
    busStripeMat,
    busRoofMat,
    truckArtMat,
    truckTarpMat,
    truckWoodMat,
    rickshawHoodMat,
    rickshawTrimMat,
    tongWoodMat,
    tongAwningRed,
    tongAwningWhite,
    tongLanternMat,
    poleConcreteMat,
    poleTransMat,
    poleRingMat,
    yellowBayMat,
    greenBayMat,
    pinkBayMat,
    signalMetalMat,
    sgtShirtMat,
    sgtVestMat,
    sgtHelmetMat,
    sgtStopMat,
  ];

  return {
    unitBox,
    unitCyl,
    unitSphere,
    unitCone,
    unitCapsule,
    chargeRing,
    tireMat,
    rimMat,
    chromeMat,
    glassMat,
    headlightMat,
    taillightMat,
    skinMat,
    hairMat,
    darkPantsMat,
    busStripeMat,
    busRoofMat,
    truckArtMat,
    truckTarpMat,
    truckWoodMat,
    rickshawHoodMat,
    rickshawTrimMat,
    tongWoodMat,
    tongAwningRed,
    tongAwningWhite,
    tongLanternMat,
    poleConcreteMat,
    poleTransMat,
    poleRingMat,
    yellowBayMat,
    greenBayMat,
    pinkBayMat,
    signalMetalMat,
    sgtShirtMat,
    sgtVestMat,
    sgtHelmetMat,
    sgtStopMat,
    getPaintMat,
    dispose: () => {
      unitBox.dispose();
      unitCyl.dispose();
      unitSphere.dispose();
      unitCone.dispose();
      unitCapsule.dispose();
      chargeRing.dispose();
      allMats.forEach((m) => m.dispose());
      paintCache.forEach((m) => m.dispose());
      paintCache.clear();
    },
  };
}

function addBox(
  parent: THREE.Object3D,
  pool: BaperModelPool,
  mat: THREE.Material,
  sx: number,
  sy: number,
  sz: number,
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(pool.unitBox, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(px, py, pz);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addWheel(
  parent: THREE.Object3D,
  pool: BaperModelPool,
  radius: number,
  width: number,
  px: number,
  py: number,
  pz: number,
  rimColorHex?: string
): THREE.Group {
  const w = new THREE.Group();
  w.position.set(px, py, pz);
  const tire = new THREE.Mesh(pool.unitCyl, pool.tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.scale.set(radius * 2, width, radius * 2);
  w.add(tire);
  const rim = new THREE.Mesh(pool.unitCyl, rimColorHex ? pool.getPaintMat(rimColorHex) : pool.rimMat);
  rim.rotation.z = Math.PI / 2;
  rim.scale.set(radius * 1.08, width + 0.03, radius * 1.08);
  w.add(rim);
  parent.add(w);
  return w;
}

function makeCanvasLabelTexture(
  bgHex: string,
  borderHex: string,
  title: string,
  subtitle?: string,
  brokenCrack?: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 176);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = subtitle ? 'bold 46px sans-serif' : 'bold 58px sans-serif';
    ctx.fillText(title, 256, subtitle ? 86 : 114);
    if (subtitle) {
      ctx.fillStyle = borderHex;
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(subtitle, 256, 146);
    }
    if (brokenCrack) {
      // Jagged glass crack lines for the default broken handle display!
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(90, 20);
      ctx.lineTo(230, 96);
      ctx.lineTo(180, 175);
      ctx.moveTo(230, 96);
      ctx.lineTo(410, 44);
      ctx.moveTo(230, 96);
      ctx.lineTo(465, 160);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addCustomizedMamaDriver(
  parent: THREE.Object3D,
  pool: BaperModelPool,
  loadout: BaperGarageLoadout,
  px: number,
  py: number,
  pz: number
) {
  const d = new THREE.Group();
  d.position.set(px, py, pz);

  // Lungi lower wrap
  const lungiHex =
    loadout.lungi === 'red_check'
      ? '#dc2626'
      : loadout.lungi === 'green_check'
        ? '#16a34a'
        : loadout.lungi === 'gold_silk'
          ? '#eab308'
          : '#1d4ed8';
  addBox(d, pool, pool.getPaintMat(lungiHex), 0.48, 0.32, 0.44, 0, 0.08, 0.04);

  // Shirt
  const shirtHex =
    loadout.shirt === 'striped'
      ? '#0284c7'
      : loadout.shirt === 'panjabi'
        ? '#f59e0b'
        : loadout.shirt === 'neon_jersey'
          ? '#10b981'
          : '#f8fafc';
  const torso = new THREE.Mesh(pool.unitCapsule, pool.getPaintMat(shirtHex));
  torso.scale.set(1.15, 0.72, 0.85);
  torso.position.set(0, 0.42, 0);
  d.add(torso);
  if (loadout.shirt === 'striped') {
    addBox(d, pool, pool.getPaintMat('#f8fafc'), 0.56, 0.08, 0.44, 0, 0.45, 0);
  }

  // Gamcha draped around shoulders
  if (loadout.gamcha !== 'none') {
    const gamchaHex =
      loadout.gamcha === 'green_check'
        ? '#15803d'
        : loadout.gamcha === 'gold'
          ? '#f59e0b'
          : '#e11d48';
    const gm = pool.getPaintMat(gamchaHex);
    addBox(d, pool, gm, 0.58, 0.14, 0.42, 0, 0.65, 0.02);
    addBox(d, pool, gm, 0.14, 0.42, 0.12, 0.24, 0.42, -0.14);
  }

  // Head
  const head = new THREE.Mesh(pool.unitSphere, pool.skinMat);
  head.scale.set(0.36, 0.4, 0.36);
  head.position.set(0, 0.88, 0);
  d.add(head);

  // Headwear / hair
  if (loadout.head === 'classic') {
    const hair = new THREE.Mesh(pool.unitSphere, pool.hairMat);
    hair.scale.set(0.38, 0.24, 0.38);
    hair.position.set(0, 0.99, 0.02);
    d.add(hair);
  } else if (loadout.head === 'cap') {
    const capMat = pool.getPaintMat('#dc2626');
    const cap = new THREE.Mesh(pool.unitSphere, capMat);
    cap.scale.set(0.4, 0.24, 0.4);
    cap.position.set(0, 1.0, 0);
    d.add(cap);
    addBox(d, pool, capMat, 0.34, 0.06, 0.24, 0, 0.96, -0.2);
  } else if (loadout.head === 'bandana') {
    addBox(d, pool, pool.getPaintMat('#facc15'), 0.4, 0.11, 0.4, 0, 0.98, 0);
    addBox(d, pool, pool.getPaintMat('#ef4444'), 0.08, 0.24, 0.08, 0.16, 0.9, 0.22);
  }

  // Eyes / Glasses
  if (loadout.eyes === 'sunglass') {
    addBox(d, pool, pool.getPaintMat('#0f172a'), 0.32, 0.1, 0.08, 0, 0.89, -0.18);
  } else if (loadout.eyes === 'round') {
    addBox(d, pool, pool.getPaintMat('#facc15'), 0.14, 0.12, 0.07, -0.09, 0.89, -0.18);
    addBox(d, pool, pool.getPaintMat('#facc15'), 0.14, 0.12, 0.07, 0.09, 0.89, -0.18);
  } else if (loadout.eyes === 'fire') {
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    addBox(d, pool, fireMat, 0.1, 0.08, 0.08, -0.08, 0.89, -0.18);
    addBox(d, pool, fireMat, 0.1, 0.08, 0.08, 0.08, 0.89, -0.18);
  } else {
    addBox(d, pool, pool.hairMat, 0.06, 0.06, 0.05, -0.07, 0.9, -0.17);
    addBox(d, pool, pool.hairMat, 0.06, 0.06, 0.05, 0.07, 0.9, -0.17);
  }

  parent.add(d);
}

function addEducatedRoofGoat(parent: THREE.Object3D, pool: BaperModelPool, yBase: number) {
  const goat = new THREE.Group();
  goat.position.set(0, yBase, 0.35);
  const whiteMat = pool.getPaintMat('#f8fafc');
  const darkMat = pool.getPaintMat('#1e293b');
  const goldMat = pool.getPaintMat('#facc15');
  // Body
  addBox(goat, pool, whiteMat, 0.42, 0.38, 0.78, 0, 0.46, 0);
  // 4 legs
  for (const sx of [-0.14, 0.14]) {
    for (const sz of [-0.26, 0.26]) {
      addBox(goat, pool, whiteMat, 0.09, 0.34, 0.09, sx, 0.17, sz);
    }
  }
  // Neck & Head
  addBox(goat, pool, whiteMat, 0.18, 0.32, 0.2, 0, 0.72, -0.35, 0.25, 0, 0);
  addBox(goat, pool, whiteMat, 0.24, 0.22, 0.34, 0, 0.88, -0.48);
  // Horns
  addBox(goat, pool, darkMat, 0.05, 0.18, 0.05, -0.08, 1.04, -0.44, -0.25, 0, 0.2);
  addBox(goat, pool, darkMat, 0.05, 0.18, 0.05, 0.08, 1.04, -0.44, -0.25, 0, -0.2);
  // Graduation Mortarboard Cap & Scholar Glasses! ("শিক্ষিত ছাগল")
  addBox(goat, pool, darkMat, 0.38, 0.05, 0.38, 0, 1.05, -0.46);
  addBox(goat, pool, goldMat, 0.05, 0.18, 0.05, 0.18, 0.96, -0.46);
  addBox(goat, pool, darkMat, 0.26, 0.07, 0.06, 0, 0.9, -0.64);
  parent.add(goat);
}

export interface PlayerAutoHandle {
  group: THREE.Group;
  wheels: THREE.Group[];
  batteryGlow: THREE.Mesh;
  vehicleType: BaperVehicleType;
  loadoutKey: string;
  labelSprite?: THREE.Sprite;
  dispose: () => void;
}

export function createPlayerAutoMesh(
  pool: BaperModelPool,
  vehicleType: BaperVehicleType,
  accentHex: string,
  loadout: BaperGarageLoadout = DEFAULT_BAPER_LOADOUT,
  playerName?: string
): PlayerAutoHandle {
  const group = new THREE.Group();
  const wheels: THREE.Group[] = [];
  const ownedDisposables: Array<() => void> = [];
  const accentMat = pool.getPaintMat(accentHex);

  const batteryColorHex =
    loadout.battery === 'tesla_deshi'
      ? 0xfacc15
      : loadout.battery === 'lithium_pro'
        ? 0x38bdf8
        : 0x22c55e;
  const batteryMat = new THREE.MeshBasicMaterial({ color: batteryColorHex });
  ownedDisposables.push(() => batteryMat.dispose());

  const hoodHex =
    loadout.hood === 'red_classic'
      ? '#dc2626'
      : loadout.hood === 'yellow_taxi'
        ? '#eab308'
        : loadout.hood === 'royal_purple'
          ? '#7c3aed'
          : '#0d9488';
  const hoodMat = pool.getPaintMat(hoodHex);

  const lightColorHex =
    loadout.lights === 'halogen_gold'
      ? 0xfde047
      : loadout.lights === 'cyber_blue'
        ? 0x38bdf8
        : loadout.lights === 'disco_led'
          ? 0xf472b6
          : 0xfef08a;
  const customHeadlightMat = new THREE.MeshBasicMaterial({ color: lightColorHex });
  ownedDisposables.push(() => customHeadlightMat.dispose());

  const rimHex =
    loadout.tires === 'racing_slick'
      ? '#ef4444'
      : loadout.tires === 'grip_master'
        ? '#facc15'
        : undefined;
  const tireWidthMul =
    loadout.tires === 'racing_slick' ? 1.32 : loadout.tires === 'grip_master' ? 1.15 : 1.0;

  let batteryGlow: THREE.Mesh;
  let roofY = 2.08;
  let rearZ = 1.32;
  let frontHandleZ = -0.92;
  let frontHandleY = 1.16;

  if (vehicleType === 'rickshaw') {
    const greenFrame = pool.getPaintMat('#16a34a');
    addBox(group, pool, greenFrame, 0.14, 0.14, 1.85, 0, 0.46, -0.1);
    addBox(group, pool, pool.chromeMat, 0.68, 0.08, 0.08, 0, 1.08, -0.78);
    addBox(group, pool, pool.chromeMat, 0.1, 0.7, 0.1, 0, 0.72, -0.82);
    addBox(group, pool, pool.rickshawTrimMat, 1.16, 0.2, 1.25, 0, 0.56, 0.45);
    addBox(group, pool, hoodMat, 1.22, 0.92, 0.96, 0, 1.24, 0.62);
    addBox(group, pool, pool.rickshawTrimMat, 1.26, 0.12, 1.0, 0, 1.72, 0.62);
    batteryGlow = addBox(group, pool, batteryMat, 0.58, 0.22, 0.22, 0, 0.68, 1.08);
    roofY = 1.78;
    rearZ = 1.15;
    frontHandleZ = -0.78;
    frontHandleY = 1.12;

    wheels.push(addWheel(group, pool, 0.36, 0.1 * tireWidthMul, 0, 0.36, -0.95, rimHex));
    wheels.push(addWheel(group, pool, 0.43, 0.11 * tireWidthMul, -0.62, 0.43, 0.62, rimHex));
    wheels.push(addWheel(group, pool, 0.43, 0.11 * tireWidthMul, 0.62, 0.43, 0.62, rimHex));
    addCustomizedMamaDriver(group, pool, loadout, 0, 0.68, -0.45);
  } else if (vehicleType === 'auto') {
    const roofMat = pool.getPaintMat('#facc15');
    const seatMat = pool.getPaintMat('#dc2626');

    addBox(group, pool, hoodMat, 1.5, 0.26, 2.58, 0, 0.42, 0);
    addBox(group, pool, hoodMat, 1.18, 0.72, 0.64, 0, 0.82, -1.08);
    addBox(group, pool, accentMat, 1.22, 0.14, 0.68, 0, 0.92, -1.08);
    addBox(group, pool, accentMat, 1.56, 0.12, 1.44, 0, 0.56, 0.35);
    addBox(group, pool, pool.glassMat, 1.08, 0.55, 0.08, 0, 1.42, -1.05);
    addBox(group, pool, seatMat, 1.3, 0.24, 0.75, 0, 0.68, 0.55);
    addBox(group, pool, seatMat, 1.3, 0.62, 0.2, 0, 1.05, 0.94);
    for (const sx of [-0.66, 0.66]) {
      for (const sz of [-0.85, 1.05]) {
        addBox(group, pool, pool.chromeMat, 0.06, 1.22, 0.06, sx, 1.38, sz);
      }
    }
    addBox(group, pool, roofMat, 1.58, 0.14, 2.42, 0, 2.02, 0.1);
    batteryGlow = addBox(group, pool, batteryMat, 0.98, 0.46, 0.44, 0, 0.72, 1.22);

    addBox(group, pool, customHeadlightMat, 0.28, 0.2, 0.09, -0.34, 0.82, -1.41);
    addBox(group, pool, customHeadlightMat, 0.28, 0.2, 0.09, 0.34, 0.82, -1.41);
    addBox(group, pool, pool.taillightMat, 0.22, 0.14, 0.08, -0.52, 0.64, 1.31);
    addBox(group, pool, pool.taillightMat, 0.22, 0.14, 0.08, 0.52, 0.64, 1.31);

    // Handlebar bar inside cabin
    addBox(group, pool, pool.chromeMat, 0.74, 0.06, 0.06, 0, 1.12, -0.92);

    wheels.push(addWheel(group, pool, 0.32, 0.18 * tireWidthMul, 0, 0.32, -1.16, rimHex));
    wheels.push(addWheel(group, pool, 0.34, 0.2 * tireWidthMul, -0.74, 0.34, 0.85, rimHex));
    wheels.push(addWheel(group, pool, 0.34, 0.2 * tireWidthMul, 0.74, 0.34, 0.85, rimHex));
    addCustomizedMamaDriver(group, pool, loadout, 0, 0.64, -0.45);
    roofY = 2.1;
    rearZ = 1.32;
    frontHandleZ = -0.92;
    frontHandleY = 1.16;
  } else if (vehicleType === 'cng') {
    const cngYellow = pool.getPaintMat('#facc15');
    const cageMat = pool.getPaintMat('#334155');
    addBox(group, pool, hoodMat, 1.44, 0.72, 2.45, 0, 0.68, 0.02);
    addBox(group, pool, hoodMat, 1.12, 0.64, 0.56, 0, 0.72, -1.18);
    addBox(group, pool, cngYellow, 1.48, 0.16, 2.48, 0, 0.98, 0.02);
    addBox(group, pool, cageMat, 1.48, 0.56, 0.1, 0, 1.38, -0.15);
    addBox(group, pool, cageMat, 1.48, 0.56, 0.1, 0, 1.38, 0.95);
    addBox(group, pool, pool.glassMat, 1.08, 0.56, 0.08, 0, 1.42, -1.04);
    addBox(group, pool, cngYellow, 1.44, 0.24, 2.15, 0, 1.88, 0.08);
    batteryGlow = addBox(group, pool, batteryMat, 0.84, 0.32, 0.36, 0, 0.58, 1.24);
    addBox(group, pool, customHeadlightMat, 0.24, 0.2, 0.08, -0.34, 0.76, -1.47);
    addBox(group, pool, customHeadlightMat, 0.24, 0.2, 0.08, 0.34, 0.76, -1.47);
    wheels.push(addWheel(group, pool, 0.3, 0.18 * tireWidthMul, 0, 0.3, -1.16, rimHex));
    wheels.push(addWheel(group, pool, 0.32, 0.2 * tireWidthMul, -0.72, 0.32, 0.84, rimHex));
    wheels.push(addWheel(group, pool, 0.32, 0.2 * tireWidthMul, 0.72, 0.32, 0.84, rimHex));
    addCustomizedMamaDriver(group, pool, loadout, 0, 0.64, -0.52);
    roofY = 2.02;
    rearZ = 1.28;
    frontHandleZ = -0.95;
    frontHandleY = 1.15;
  } else {
    // Fallback compact Dhaka transport (leguna / pickup / bus / supercar)
    addBox(group, pool, hoodMat, 1.9, 0.88, 3.6, 0, 0.82, 0);
    addBox(group, pool, accentMat, 1.94, 0.2, 3.64, 0, 0.62, 0);
    addBox(group, pool, pool.glassMat, 1.62, 0.56, 0.08, 0, 1.56, -1.65);
    addBox(group, pool, hoodMat, 1.82, 0.18, 2.9, 0, 1.98, 0.15);
    batteryGlow = addBox(group, pool, batteryMat, 1.05, 0.32, 0.28, 0, 0.64, 1.82);
    addBox(group, pool, customHeadlightMat, 0.32, 0.2, 0.08, -0.6, 0.82, -1.82);
    addBox(group, pool, customHeadlightMat, 0.32, 0.2, 0.08, 0.6, 0.82, -1.82);
    for (const sx of [-0.9, 0.9]) {
      wheels.push(addWheel(group, pool, 0.38, 0.24 * tireWidthMul, sx, 0.38, -1.15, rimHex));
      wheels.push(addWheel(group, pool, 0.38, 0.24 * tireWidthMul, sx, 0.38, 1.15, rimHex));
    }
    addCustomizedMamaDriver(group, pool, loadout, 0.32, 0.85, -0.82);
    roofY = 2.08;
    rearZ = 1.84;
    frontHandleZ = -1.35;
    frontHandleY = 1.28;
  }

  // === GARAGE CATEGORY 2: অটো/রিকশা (বোর্ড, ঝালর, স্টিকার, বাতি) ===
  // Board nameplate on roof front
  const boardText =
    loadout.board === 'baper_rasta'
      ? 'বাপের রাস্তা'
      : loadout.board === 'mama_express'
        ? 'মামা এক্সপ্রেস'
        : loadout.board === 'gold_vip'
          ? 'VIP ঢাকা কিং'
          : 'ঢাকা অটো';
  const boardBg = loadout.board === 'gold_vip' ? '#854d0e' : '#0f172a';
  const boardBorder = loadout.board === 'gold_vip' ? '#fde047' : '#f43f5e';
  const boardTex = makeCanvasLabelTexture(boardBg, boardBorder, boardText);
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, side: THREE.DoubleSide });
  const boardGeo = new THREE.PlaneGeometry(1.36, 0.34);
  const boardMesh = new THREE.Mesh(boardGeo, boardMat);
  boardMesh.position.set(0, roofY + 0.16, -1.06);
  group.add(boardMesh);
  ownedDisposables.push(() => {
    boardTex.dispose();
    boardMat.dispose();
    boardGeo.dispose();
  });

  // Jhalor (ঝালর) decorative fringe tassels along canopy perimeter
  if (loadout.jhalor !== 'none') {
    const jColors =
      loadout.jhalor === 'rainbow'
        ? ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#a855f7']
        : loadout.jhalor === 'emerald'
          ? ['#10b981', '#fde047']
          : ['#ef4444', '#facc15'];
    for (let i = 0; i < 9; i++) {
      const mat = pool.getPaintMat(jColors[i % jColors.length]);
      const xPos = -0.68 + i * 0.17;
      addBox(group, pool, mat, 0.07, 0.18, 0.04, xPos, roofY - 0.16, -1.05);
      addBox(group, pool, mat, 0.07, 0.18, 0.04, xPos, roofY - 0.16, 1.24);
    }
  }

  // Rear Sticker (স্টিকার)
  if (loadout.sticker !== 'none') {
    const stickerTitle =
      loadout.sticker === 'ma_er_doa'
        ? 'মায়ের দোয়া'
        : loadout.sticker === 'brake_nai'
          ? 'ব্রেক নাই!'
          : 'ঢাকা কিং';
    const stTex = makeCanvasLabelTexture('#991b1b', '#fde047', stickerTitle);
    const stMat = new THREE.MeshBasicMaterial({ map: stTex, side: THREE.DoubleSide });
    const stGeo = new THREE.PlaneGeometry(1.02, 0.38);
    const stMesh = new THREE.Mesh(stGeo, stMat);
    stMesh.position.set(0, 1.25, rearZ + 0.04);
    group.add(stMesh);
    ownedDisposables.push(() => {
      stTex.dispose();
      stMat.dispose();
      stGeo.dispose();
    });
  }

  // Disco LED roof lightbar
  if (loadout.lights === 'disco_led') {
    const discoColors = [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xec4899];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.MeshBasicMaterial({ color: discoColors[i] });
      ownedDisposables.push(() => m.dispose());
      addBox(group, pool, m, 0.22, 0.09, 0.12, (i - 2) * 0.28, roofY + 0.04, -0.92);
    }
  }

  // === GARAGE CATEGORY 3: বাড়তি (ছাদে শিক্ষিত ছাগল, পেছনে লেজ, হর্ন) ===
  if (loadout.roofGoat === 'educated_goat') {
    addEducatedRoofGoat(group, pool, roofY);
  }
  if (loadout.rearTail !== 'none') {
    const tailColor = loadout.rearTail === 'peacock_plume' ? '#06b6d4' : '#f97316';
    const stripeColor = loadout.rearTail === 'peacock_plume' ? '#a855f7' : '#0f172a';
    for (let s = 0; s < 5; s++) {
      addBox(
        group,
        pool,
        pool.getPaintMat(s % 2 === 0 ? tailColor : stripeColor),
        0.14 - s * 0.015,
        0.14 - s * 0.015,
        0.26,
        0,
        0.65 + s * 0.08,
        rearZ + 0.18 + s * 0.22,
        0.25,
        0,
        0
      );
    }
  }
  if (loadout.extraHorn !== 'classic') {
    const hornMat = pool.getPaintMat(loadout.extraHorn === 'bus_airhorn' ? '#cbd5e1' : '#facc15');
    addBox(group, pool, hornMat, 0.14, 0.14, 0.45, 0.56, roofY + 0.06, -0.78);
    addBox(group, pool, hornMat, 0.22, 0.22, 0.12, 0.56, roofY + 0.06, -1.02);
  }

  // === GARAGE CATEGORY 4: হ্যান্ডেল (আয়না, মিটার, পতাকা, ডিসপ্লে — ডিফল্ট ভাঙা ডিসপ্লে) ===
  if (loadout.mirror !== 'none') {
    const mirrorMat = pool.getPaintMat(loadout.mirror === 'sport_twin' ? '#ef4444' : '#e2e8f0');
    for (const sx of [-0.56, 0.56]) {
      addBox(group, pool, pool.chromeMat, 0.04, 0.22, 0.04, sx, frontHandleY + 0.1, frontHandleZ);
      addBox(group, pool, mirrorMat, 0.18, 0.12, 0.05, sx, frontHandleY + 0.22, frontHandleZ);
    }
  }
  if (loadout.meter !== 'none') {
    const meterMat =
      loadout.meter === 'digital_meter'
        ? new THREE.MeshBasicMaterial({ color: 0x22c55e })
        : pool.getPaintMat('#f8fafc');
    if (loadout.meter === 'digital_meter') ownedDisposables.push(() => meterMat.dispose());
    addBox(group, pool, pool.getPaintMat('#0f172a'), 0.2, 0.16, 0.14, 0.3, frontHandleY + 0.08, frontHandleZ);
    addBox(group, pool, meterMat, 0.15, 0.1, 0.03, 0.3, frontHandleY + 0.08, frontHandleZ + 0.07);
  }
  if (loadout.flag !== 'none') {
    addBox(group, pool, pool.chromeMat, 0.03, 0.65, 0.03, -0.52, frontHandleY + 0.35, frontHandleZ - 0.15);
    const flagMat = pool.getPaintMat(loadout.flag === 'victory_flag' ? '#facc15' : '#006a4e');
    addBox(group, pool, flagMat, 0.03, 0.24, 0.38, -0.52, frontHandleY + 0.56, frontHandleZ + 0.03);
    const circleMat = pool.getPaintMat('#f42a41');
    const dot = new THREE.Mesh(pool.unitSphere, circleMat);
    dot.scale.set(0.05, 0.12, 0.12);
    dot.position.set(-0.52, frontHandleY + 0.56, frontHandleZ + 0.03);
    group.add(dot);
  }
  // Handlebar Display (Default = Broken Cracked Display!)
  const dispBg =
    loadout.display === 'hd_lcd'
      ? '#0369a1'
      : loadout.display === 'patched'
        ? '#334155'
        : '#090d16';
  const dispBorder =
    loadout.display === 'hd_lcd'
      ? '#38bdf8'
      : loadout.display === 'patched'
        ? '#facc15'
        : '#64748b';
  const dispText =
    loadout.display === 'hd_lcd'
      ? 'HD 100%'
      : loadout.display === 'patched'
        ? 'টেপ মারা'
        : 'ভাঙা!';
  const dispTex = makeCanvasLabelTexture(
    dispBg,
    dispBorder,
    dispText,
    undefined,
    loadout.display === 'broken'
  );
  const dispMat = new THREE.MeshBasicMaterial({ map: dispTex, side: THREE.DoubleSide });
  const dispGeo = new THREE.PlaneGeometry(0.34, 0.2);
  const dispMesh = new THREE.Mesh(dispGeo, dispMat);
  dispMesh.position.set(0, frontHandleY + 0.14, frontHandleZ + 0.05);
  dispMesh.rotation.x = -0.35;
  group.add(dispMesh);
  ownedDisposables.push(() => {
    dispTex.dispose();
    dispMat.dispose();
    dispGeo.dispose();
  });

  // Optional multiplayer name tag above other players (never shown for local player!)
  let labelSprite: THREE.Sprite | undefined;
  if (playerName) {
    const labelTex = makeCanvasLabelTexture('#0f172a', accentHex, playerName);
    const labelMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false });
    labelSprite = new THREE.Sprite(labelMat);
    labelSprite.scale.set(2.4, 0.85, 1);
    labelSprite.position.set(0, roofY + 1.25, 0);
    group.add(labelSprite);
    ownedDisposables.push(() => {
      labelTex.dispose();
      labelMat.dispose();
    });
  }

  return {
    group,
    wheels,
    batteryGlow,
    vehicleType,
    loadoutKey: JSON.stringify(loadout),
    labelSprite,
    dispose: () => {
      ownedDisposables.forEach((fn) => fn());
    },
  };
}

export function createTrafficMesh(
  pool: BaperModelPool,
  kind: TrafficKind,
  colorHex: string
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const mainMat = pool.getPaintMat(colorHex);
  let alive = true;

  if (kind === 'bus') {
    addBox(group, pool, mainMat, 2.48, 2.38, 8.2, 0, 1.72, 0);
    addBox(group, pool, pool.busStripeMat, 2.54, 0.28, 8.24, 0, 1.28, 0);
    addBox(group, pool, pool.busRoofMat, 2.38, 0.18, 7.9, 0, 2.98, 0);
    addBox(group, pool, pool.glassMat, 2.54, 0.76, 7.1, 0, 2.15, 0.15);
    addBox(group, pool, pool.glassMat, 2.22, 0.95, 0.08, 0, 2.12, -4.11);
    addBox(group, pool, pool.chromeMat, 2.52, 0.28, 0.26, 0, 0.65, -4.14);
    addBox(group, pool, pool.headlightMat, 0.36, 0.22, 0.08, -0.82, 1.0, -4.12);
    addBox(group, pool, pool.headlightMat, 0.36, 0.22, 0.08, 0.82, 1.0, -4.12);
    addBox(group, pool, pool.taillightMat, 0.36, 0.22, 0.08, -0.84, 1.0, 4.12);
    addBox(group, pool, pool.taillightMat, 0.36, 0.22, 0.08, 0.84, 1.0, 4.12);
    for (const sx of [-1.22, 1.22]) {
      addWheel(group, pool, 0.54, 0.32, sx, 0.54, -2.5);
      addWheel(group, pool, 0.54, 0.32, sx, 0.54, 2.4);
    }
  } else if (kind === 'truck') {
    const fallback = new THREE.Group();
    addBox(fallback, pool, mainMat, 2.25, 1.92, 2.2, 0, 1.62, -2.4);
    addBox(fallback, pool, pool.truckArtMat, 2.3, 0.28, 2.24, 0, 1.18, -2.4);
    addBox(fallback, pool, pool.glassMat, 2.02, 0.72, 0.08, 0, 2.05, -3.51);
    addBox(fallback, pool, pool.truckWoodMat, 2.42, 1.05, 4.9, 0, 1.25, 1.15);
    addBox(fallback, pool, pool.truckTarpMat, 2.38, 1.38, 4.82, 0, 2.38, 1.15);
    group.add(fallback);

    const truckUrl = colorHex === '#0D9488' ? '/models/truck-green.glb' : '/models/truck-yellow.glb';
    void instantiateStaticGlb(truckUrl, { targetHeight: 3.1, yawOffset: Math.PI }).then((glb) => {
      if (!alive) return;
      fallback.visible = false;
      group.add(glb);
    });
  } else if (kind === 'bike') {
    // Dhaka Motorbike + Rider
    addBox(group, pool, mainMat, 0.42, 0.48, 1.65, 0, 0.64, 0);
    addBox(group, pool, pool.chromeMat, 0.68, 0.08, 0.08, 0, 1.02, -0.58);
    addBox(group, pool, pool.headlightMat, 0.22, 0.18, 0.1, 0, 0.88, -0.84);
    addBox(group, pool, pool.taillightMat, 0.2, 0.14, 0.08, 0, 0.78, 0.84);
    addWheel(group, pool, 0.34, 0.14, 0, 0.34, -0.68);
    addWheel(group, pool, 0.34, 0.14, 0, 0.34, 0.68);
    // Rider with helmet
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
    addBox(group, pool, pool.taillightMat, 0.32, 0.16, 0.08, -0.62, 0.68, 2.04);
    addBox(group, pool, pool.taillightMat, 0.32, 0.16, 0.08, 0.62, 0.68, 2.04);
    for (const sx of [-0.9, 0.9]) {
      addWheel(group, pool, 0.34, 0.22, sx, 0.34, -1.25);
      addWheel(group, pool, 0.34, 0.22, sx, 0.34, 1.25);
    }
  }

  return {
    group,
    dispose: () => {
      alive = false;
    },
  };
}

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

  // Dedicated Yellow Charging Point pad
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

  return {
    group,
    ring,
    dispose: () => {
      signTex.dispose();
      signMat.dispose();
      signGeo.dispose();
    },
  };
}

export function createRoadBayMesh(
  pool: BaperModelPool,
  kind: 'passenger_bay' | 'bribe_bay'
): { group: THREE.Group; ring: THREE.Mesh; dispose: () => void } {
  const group = new THREE.Group();
  let alive = true;
  let glbDispose: (() => void) | undefined;

  const isPax = kind === 'passenger_bay';
  const padMat = isPax ? pool.greenBayMat : pool.pinkBayMat;
  // Pink Strip "সান্ডে মানডে ক্লোজ" is extra wide and bright so players spot it easily!
  addBox(group, pool, padMat, isPax ? 3.8 : 6.4, 0.06, isPax ? 5.6 : 6.8, isPax ? 0 : -1.0, 0.05, 0);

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
    ? makeCanvasLabelTexture('#065f46', '#4ade80', 'যাত্রী স্ট্যান্ড', 'ভাড়া নিন')
    : makeCanvasLabelTexture('#9d174d', '#f9a8d4', 'সান্ডে মানডে ক্লোজ', 'পুলিশ চা-পানি জোন ☕');
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
  const signGeo = new THREE.PlaneGeometry(4.2, 1.5);
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(0.6, 3.8, 0);
  group.add(signMesh);

  const fallback = new THREE.Group();
  fallback.position.set(1.5, 0, 0.8);
  const torso = new THREE.Mesh(
    pool.unitCapsule,
    pool.getPaintMat(isPax ? '#38bdf8' : '#38bdf8')
  );
  torso.scale.set(1.0, 0.72, 0.78);
  torso.position.set(0, 1.05, 0);
  fallback.add(torso);
  const head = new THREE.Mesh(pool.unitSphere, pool.skinMat);
  head.scale.set(0.36, 0.4, 0.36);
  head.position.set(0, 1.6, 0);
  fallback.add(head);
  group.add(fallback);

  const glbUrl = isPax ? '/models/hero-casual.glb' : '/models/hero-swat.glb';
  void instantiateAnimatedGlb(glbUrl, {
    targetHeight: 1.85,
    yawOffset: -Math.PI / 2,
  }).then((h) => {
    if (!alive) {
      h.dispose();
      return;
    }
    glbDispose = h.dispose;
    fallback.visible = false;
    h.root.position.set(1.5, 0, 0.8);
    group.add(h.root);
  });

  return {
    group,
    ring,
    dispose: () => {
      alive = false;
      ringMat.dispose();
      signTex.dispose();
      signMat.dispose();
      signGeo.dispose();
      glbDispose?.();
    },
  };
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

export function createTrafficSergeantMesh(pool: BaperModelPool): {
  group: THREE.Group;
  dispose: () => void;
} {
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

export function createAngryMobGroup(pool: BaperModelPool): {
  group: THREE.Group;
  runners: THREE.Group[];
  dispose: () => void;
} {
  const group = new THREE.Group();
  const runners: THREE.Group[] = [];
  const colors = ['#e11d48', '#f97316', '#0ea5e9', '#10b981'];

  for (let i = 0; i < 4; i++) {
    const r = new THREE.Group();
    const shirt = pool.getPaintMat(colors[i]);
    for (const sx of [-0.12, 0.12]) {
      const leg = new THREE.Mesh(pool.unitCapsule, pool.darkPantsMat);
      leg.scale.set(0.45, 0.78, 0.45);
      leg.position.set(sx, 0.4, 0);
      r.add(leg);
    }
    const torso = new THREE.Mesh(pool.unitCapsule, shirt);
    torso.scale.set(1.05, 0.7, 0.8);
    torso.position.set(0, 1.05, 0);
    r.add(torso);
    const head = new THREE.Mesh(pool.unitSphere, pool.skinMat);
    head.scale.set(0.34, 0.38, 0.34);
    head.position.set(0, 1.52, 0);
    r.add(head);
    for (const sx of [-0.32, 0.32]) {
      const arm = new THREE.Mesh(pool.unitCapsule, shirt);
      arm.scale.set(0.32, 0.65, 0.32);
      arm.position.set(sx, 1.48, -0.06);
      arm.rotation.x = -0.35;
      r.add(arm);
    }
    r.position.set((i - 1.5) * 0.95, 0, (i % 2) * 0.75);
    group.add(r);
    runners.push(r);
  }

  return { group, runners, dispose: () => {} };
}

export function createMetroTrainMesh(pool: BaperModelPool): {
  group: THREE.Group;
  dispose: () => void;
} {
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

export interface DhakaLandmarkEntry {
  worldZ: number;
  group: THREE.Group;
  dispose: () => void;
}

export function createDhakaLandmarks(pool: BaperModelPool): DhakaLandmarkEntry[] {
  const entries: DhakaLandmarkEntry[] = [];

  const addBillboard = (
    parent: THREE.Object3D,
    bg: string,
    border: string,
    title: string,
    sub: string,
    px: number,
    py: number,
    pz: number,
    ry = 0,
    w = 10,
    h = 3.8
  ): (() => void) => {
    const tex = makeCanvasLabelTexture(bg, border, title, sub);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(w, h);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.rotation.y = ry;
    parent.add(mesh);
    return () => {
      tex.dispose();
      mat.dispose();
      geo.dispose();
    };
  };

  // 1. SHAHBAGH
  {
    const g = new THREE.Group();
    const whiteMat = pool.getPaintMat('#f8fafc');
    const redSunMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const stepMat = pool.getPaintMat('#991b1b');
    addBox(g, pool, stepMat, 18, 0.8, 14, -27, 0.4, 0);
    addBox(g, pool, whiteMat, 0.8, 12.5, 0.8, -28.5, 6.6, -1.5);
    addBox(g, pool, whiteMat, 0.8, 12.5, 0.8, -25.5, 6.6, -1.5);
    addBox(g, pool, whiteMat, 3.8, 0.8, 0.8, -27, 13.0, -2.5, 0.45, 0, 0);
    addBox(g, pool, whiteMat, 0.7, 9.2, 0.7, -31.5, 5.0, -0.8);
    addBox(g, pool, whiteMat, 0.7, 9.2, 0.7, -22.5, 5.0, -0.8);
    const sun = new THREE.Mesh(pool.unitCyl, redSunMat);
    sun.rotation.x = Math.PI / 2;
    sun.scale.set(8.2, 0.35, 8.2);
    sun.position.set(-27, 6.5, -5.2);
    g.add(sun);
    const disposeB = addBillboard(
      g,
      '#1e293b',
      '#facc15',
      'শাহবাগ মোড় · SHAHBAGH',
      'শহীদ মিনার জোন · ব্রেক নাই মামা!',
      0,
      7.2,
      6,
      0,
      11,
      3.8
    );
    entries.push({
      worldZ: 1560,
      group: g,
      dispose: () => {
        redSunMat.dispose();
        disposeB();
      },
    });
  }

  // 2. FARMGATE
  {
    const g = new THREE.Group();
    const concrete = pool.getPaintMat('#cbd5e1');
    const darkVoid = pool.getPaintMat('#0f172a');
    addBox(g, pool, concrete, 24, 15, 22, -31, 7.5, 0);
    addBox(g, pool, concrete, 14, 19, 14, -31, 9.5, 0);
    addBox(g, pool, darkVoid, 0.3, 6.5, 6.5, -18.9, 9.0, 0);
    addBox(g, pool, pool.getPaintMat('#7c2d12'), 14, 12, 18, 28, 6, 0);
    const disposeB1 = addBillboard(
      g,
      '#991b1b',
      '#fde047',
      'আনন্দ সিনেমা হল',
      'FARMGATE · আজকের শো: বাপের রাস্তা',
      20.6,
      8.4,
      0,
      -Math.PI / 2,
      11,
      4.2
    );
    const disposeB2 = addBillboard(
      g,
      '#064e3b',
      '#34d399',
      'জাতীয় সংসদ · FARMGATE',
      'সান্ডে মানডে ক্লোজ · সাবধানে চালাও',
      0,
      7.2,
      4,
      0,
      11,
      3.8
    );
    entries.push({
      worldZ: 1320,
      group: g,
      dispose: () => {
        disposeB1();
        disposeB2();
      },
    });
  }

  // 3. MIRPUR 10
  {
    const g = new THREE.Group();
    const stationBody = pool.getPaintMat('#e2e8f0');
    const metroGreen = pool.getPaintMat('#059669');
    addBox(g, pool, stationBody, 24, 4.5, 26, 0, 13.8, 0);
    addBox(g, pool, metroGreen, 24.4, 0.8, 26.4, 0, 15.8, 0);
    const disposeB = addBillboard(
      g,
      '#065f46',
      '#a7f3d0',
      'মিরপুর ১০ মেট্রো স্টেশন',
      'MRT-6 · MIRPUR 10 ROUNDABOUT',
      0,
      13.6,
      13.4,
      0,
      14,
      4.2
    );
    entries.push({ worldZ: 1080, group: g, dispose: disposeB });
  }

  // 4. HATIRJHEEL
  {
    const g = new THREE.Group();
    const lakeMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.72 });
    addBox(g, pool, lakeMat, 45, 0.12, 85, -42, 0.02, 0);
    addBox(g, pool, lakeMat, 45, 0.12, 85, 42, 0.02, 0);
    const archColors = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8'];
    for (let i = 0; i < 5; i++) {
      const m = pool.getPaintMat(archColors[i]);
      const angle = (i - 2) * 0.28;
      const arch = new THREE.Mesh(pool.unitBox, m);
      arch.scale.set(1.1, 16, 1.1);
      arch.position.set(i * 0.4 - 0.8, 12.2 + Math.cos(angle) * 3.5, 0);
      arch.rotation.z = angle;
      g.add(arch);
    }
    const disposeB = addBillboard(
      g,
      '#0c4a6e',
      '#38bdf8',
      'হাতিরঝিল রেইনবো ব্রিজ',
      'HATIRJHEEL LAKE · NIGHT DRIFT',
      -19,
      6.2,
      0,
      Math.PI / 2,
      11,
      3.8
    );
    entries.push({
      worldZ: 840,
      group: g,
      dispose: () => {
        lakeMat.dispose();
        disposeB();
      },
    });
  }

  // 5. GULISTAN
  {
    const g = new THREE.Group();
    const terra = pool.getPaintMat('#9a3412');
    const whiteTrim = pool.getPaintMat('#fef3c7');
    addBox(g, pool, terra, 16, 11, 28, -28, 5.5, 0);
    addBox(g, pool, whiteTrim, 16.4, 0.7, 28.4, -28, 11.2, 0);
    const disposeB = addBillboard(
      g,
      '#7c2d12',
      '#fde047',
      'গুলিস্তান · কার্জন হল',
      'GULISTAN · CURZON HALL HERITAGE',
      0,
      7.2,
      0,
      0,
      11,
      3.8
    );
    entries.push({ worldZ: 600, group: g, dispose: disposeB });
  }

  // 6. MOTIJHEEL
  {
    const g = new THREE.Group();
    const mosqueWhite = pool.getPaintMat('#f8fafc');
    const goldMat = pool.getPaintMat('#eab308');
    addBox(g, pool, mosqueWhite, 18, 17, 18, 29, 8.5, 0);
    addBox(g, pool, goldMat, 18.4, 1.2, 18.4, 29, 16.2, 0);
    const disposeB = addBillboard(
      g,
      '#1e1b4b',
      '#facc15',
      'মতিঝিল · শাপলা চত্বর',
      'BAITUL MUKARRAM · MOTIJHEEL CBD',
      0,
      7.2,
      0,
      0,
      11,
      3.8
    );
    entries.push({ worldZ: 360, group: g, dispose: disposeB });
  }

  // 7. JATRABARI
  {
    const g = new THREE.Group();
    const conc = pool.getPaintMat('#94a3b8');
    addBox(g, pool, conc, 36, 2.2, 6, 0, 12.2, 0);
    addBox(g, pool, conc, 3.2, 13, 3.2, -16.5, 6.5, 0);
    addBox(g, pool, conc, 3.2, 13, 3.2, 16.5, 6.5, 0);
    const disposeB = addBillboard(
      g,
      '#14532d',
      '#ffffff',
      'যাত্রাবাড়ী ফ্লাইওভার',
      'JATRABARI TERMINAL · CHATTOGRAM HIGHWAY',
      0,
      12.4,
      3.2,
      0,
      16,
      4.5
    );
    entries.push({ worldZ: 120, group: g, dispose: disposeB });
  }

  return entries;
}
