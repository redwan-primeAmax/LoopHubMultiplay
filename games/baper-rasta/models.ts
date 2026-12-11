import * as THREE from 'three';
import { instantiateAnimatedGlb, instantiateStaticGlb } from '@/lib/three/glbLibrary';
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
    opacity: 0.36,
  });
  const greenBayMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.36,
  });
  const pinkBayMat = new THREE.MeshBasicMaterial({
    color: 0xec4899,
    transparent: true,
    opacity: 0.4,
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
  pz: number
): THREE.Group {
  const w = new THREE.Group();
  w.position.set(px, py, pz);
  const tire = new THREE.Mesh(pool.unitCyl, pool.tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.scale.set(radius * 2, width, radius * 2);
  w.add(tire);
  const rim = new THREE.Mesh(pool.unitCyl, pool.rimMat);
  rim.rotation.z = Math.PI / 2;
  rim.scale.set(radius * 1.08, width + 0.03, radius * 1.08);
  w.add(rim);
  parent.add(w);
  return w;
}

function addSmoothSeatedDriver(
  parent: THREE.Object3D,
  pool: BaperModelPool,
  shirtMat: THREE.Material,
  px: number,
  py: number,
  pz: number
) {
  const d = new THREE.Group();
  d.position.set(px, py, pz);
  const torso = new THREE.Mesh(pool.unitCapsule, shirtMat);
  torso.scale.set(1.15, 0.72, 0.85);
  torso.position.set(0, 0.36, 0);
  d.add(torso);
  const head = new THREE.Mesh(pool.unitSphere, pool.skinMat);
  head.scale.set(0.36, 0.4, 0.36);
  head.position.set(0, 0.82, 0);
  d.add(head);
  const hair = new THREE.Mesh(pool.unitSphere, pool.hairMat);
  hair.scale.set(0.38, 0.24, 0.38);
  hair.position.set(0, 0.92, 0.02);
  d.add(hair);
  parent.add(d);
}

export interface PlayerAutoHandle {
  group: THREE.Group;
  wheels: THREE.Group[];
  batteryGlow: THREE.Mesh;
  vehicleType: BaperVehicleType;
  dispose: () => void;
}

export function createPlayerAutoMesh(
  pool: BaperModelPool,
  vehicleType: BaperVehicleType,
  accentHex: string
): PlayerAutoHandle {
  const group = new THREE.Group();
  const wheels: THREE.Group[] = [];
  const accentMat = pool.getPaintMat(accentHex);
  const batteryMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  let batteryGlow: THREE.Mesh;

  if (vehicleType === 'rickshaw') {
    const greenFrame = pool.getPaintMat('#16a34a');
    addBox(group, pool, greenFrame, 0.14, 0.14, 1.85, 0, 0.46, -0.1);
    addBox(group, pool, pool.chromeMat, 0.62, 0.08, 0.08, 0, 1.05, -0.78);
    addBox(group, pool, pool.chromeMat, 0.1, 0.7, 0.1, 0, 0.72, -0.82);
    addBox(group, pool, pool.rickshawTrimMat, 1.12, 0.2, 1.25, 0, 0.56, 0.45);
    addBox(group, pool, pool.rickshawHoodMat, 1.18, 0.92, 0.92, 0, 1.24, 0.62);
    addBox(group, pool, pool.rickshawTrimMat, 1.22, 0.12, 0.96, 0, 1.72, 0.62);
    batteryGlow = addBox(group, pool, batteryMat, 0.58, 0.2, 0.2, 0, 0.68, 1.08);

    wheels.push(addWheel(group, pool, 0.36, 0.09, 0, 0.36, -0.95));
    wheels.push(addWheel(group, pool, 0.43, 0.1, -0.62, 0.43, 0.62));
    wheels.push(addWheel(group, pool, 0.43, 0.1, 0.62, 0.43, 0.62));
    addSmoothSeatedDriver(group, pool, accentMat, 0, 0.72, -0.45);
  } else if (vehicleType === 'auto') {
    const bodyMat = pool.getPaintMat('#0d9488');
    const roofMat = pool.getPaintMat('#facc15');
    const seatMat = pool.getPaintMat('#dc2626');

    addBox(group, pool, bodyMat, 1.48, 0.24, 2.55, 0, 0.42, 0);
    addBox(group, pool, bodyMat, 1.15, 0.72, 0.62, 0, 0.82, -1.08);
    addBox(group, pool, accentMat, 1.2, 0.14, 0.66, 0, 0.92, -1.08);
    addBox(group, pool, accentMat, 1.54, 0.12, 1.4, 0, 0.56, 0.35);
    addBox(group, pool, pool.glassMat, 1.05, 0.55, 0.08, 0, 1.4, -1.05);
    addBox(group, pool, seatMat, 1.28, 0.24, 0.75, 0, 0.68, 0.55);
    addBox(group, pool, seatMat, 1.28, 0.62, 0.2, 0, 1.05, 0.94);
    for (const sx of [-0.66, 0.66]) {
      for (const sz of [-0.85, 1.05]) {
        addBox(group, pool, pool.chromeMat, 0.06, 1.22, 0.06, sx, 1.38, sz);
      }
    }
    addBox(group, pool, roofMat, 1.56, 0.14, 2.38, 0, 2.02, 0.1);
    batteryGlow = addBox(group, pool, batteryMat, 0.95, 0.44, 0.42, 0, 0.72, 1.22);

    addBox(group, pool, pool.headlightMat, 0.26, 0.18, 0.08, -0.34, 0.82, -1.4);
    addBox(group, pool, pool.headlightMat, 0.26, 0.18, 0.08, 0.34, 0.82, -1.4);
    addBox(group, pool, pool.taillightMat, 0.22, 0.14, 0.08, -0.52, 0.64, 1.3);
    addBox(group, pool, pool.taillightMat, 0.22, 0.14, 0.08, 0.52, 0.64, 1.3);

    wheels.push(addWheel(group, pool, 0.32, 0.18, 0, 0.32, -1.16));
    wheels.push(addWheel(group, pool, 0.34, 0.2, -0.74, 0.34, 0.85));
    wheels.push(addWheel(group, pool, 0.34, 0.2, 0.74, 0.34, 0.85));
    addSmoothSeatedDriver(group, pool, accentMat, 0, 0.68, -0.45);
  } else if (vehicleType === 'cng') {
    const cngGreen = pool.getPaintMat('#15803d');
    const cngYellow = pool.getPaintMat('#facc15');
    const cageMat = pool.getPaintMat('#334155');

    addBox(group, pool, cngGreen, 1.44, 0.72, 2.45, 0, 0.68, 0.02);
    addBox(group, pool, cngGreen, 1.12, 0.64, 0.56, 0, 0.72, -1.18);
    addBox(group, pool, cngYellow, 1.48, 0.16, 2.48, 0, 0.98, 0.02);
    addBox(group, pool, cageMat, 1.48, 0.56, 0.1, 0, 1.38, -0.15);
    addBox(group, pool, cageMat, 1.48, 0.56, 0.1, 0, 1.38, 0.95);
    addBox(group, pool, pool.glassMat, 1.08, 0.56, 0.08, 0, 1.42, -1.04);
    addBox(group, pool, cngYellow, 1.44, 0.24, 2.15, 0, 1.88, 0.08);
    addBox(group, pool, accentMat, 0.55, 0.14, 0.36, 0, 2.06, -0.45);
    batteryGlow = addBox(group, pool, batteryMat, 0.84, 0.32, 0.36, 0, 0.58, 1.24);

    addBox(group, pool, pool.headlightMat, 0.24, 0.2, 0.08, -0.34, 0.76, -1.47);
    addBox(group, pool, pool.headlightMat, 0.24, 0.2, 0.08, 0.34, 0.76, -1.47);
    addBox(group, pool, pool.taillightMat, 0.22, 0.14, 0.08, -0.48, 0.66, 1.27);
    addBox(group, pool, pool.taillightMat, 0.22, 0.14, 0.08, 0.48, 0.66, 1.27);

    wheels.push(addWheel(group, pool, 0.3, 0.18, 0, 0.3, -1.16));
    wheels.push(addWheel(group, pool, 0.32, 0.2, -0.72, 0.32, 0.84));
    wheels.push(addWheel(group, pool, 0.32, 0.2, 0.72, 0.32, 0.84));
    addSmoothSeatedDriver(group, pool, accentMat, 0, 0.68, -0.52);
  } else if (vehicleType === 'leguna') {
    const whiteMat = pool.getPaintMat('#f1f5f9');
    const blueMat = pool.getPaintMat('#0284c7');

    addBox(group, pool, whiteMat, 1.82, 0.92, 3.65, 0, 0.86, 0.05);
    addBox(group, pool, blueMat, 1.86, 0.34, 3.68, 0, 0.68, 0.05);
    addBox(group, pool, whiteMat, 1.78, 0.86, 1.35, 0, 1.72, -1.05);
    addBox(group, pool, blueMat, 1.78, 0.18, 2.38, 0, 2.1, 0.75);
    for (const sx of [-0.84, 0.84]) {
      addBox(group, pool, pool.chromeMat, 0.07, 0.88, 0.07, sx, 1.68, 0.7);
      addBox(group, pool, pool.chromeMat, 0.07, 0.88, 0.07, sx, 1.68, 1.8);
    }
    addBox(group, pool, pool.glassMat, 1.56, 0.62, 0.08, 0, 1.68, -1.73);
    addBox(group, pool, accentMat, 1.15, 0.22, 0.24, 0, 2.24, -1.3);
    batteryGlow = addBox(group, pool, batteryMat, 1.05, 0.32, 0.32, 0, 0.56, 1.9);

    addBox(group, pool, pool.headlightMat, 0.32, 0.2, 0.08, -0.58, 0.78, -1.79);
    addBox(group, pool, pool.headlightMat, 0.32, 0.2, 0.08, 0.58, 0.78, -1.79);
    addBox(group, pool, pool.taillightMat, 0.28, 0.16, 0.08, -0.66, 0.74, 1.89);
    addBox(group, pool, pool.taillightMat, 0.28, 0.16, 0.08, 0.66, 0.74, 1.89);

    wheels.push(addWheel(group, pool, 0.38, 0.24, -0.88, 0.38, -1.18));
    wheels.push(addWheel(group, pool, 0.38, 0.24, 0.88, 0.38, -1.18));
    wheels.push(addWheel(group, pool, 0.38, 0.24, -0.88, 0.38, 1.18));
    wheels.push(addWheel(group, pool, 0.38, 0.24, 0.88, 0.38, 1.18));
    addSmoothSeatedDriver(group, pool, accentMat, 0.38, 0.92, -0.95);
  } else if (vehicleType === 'pickup') {
    const cabMat = pool.getPaintMat('#0f766e');
    const bedMat = pool.getPaintMat('#78350f');
    addBox(group, pool, cabMat, 1.98, 0.88, 1.75, 0, 0.92, -1.15);
    addBox(group, pool, cabMat, 1.78, 0.68, 1.25, 0, 1.66, -0.85);
    addBox(group, pool, pool.glassMat, 1.62, 0.54, 0.08, 0, 1.66, -1.48);
    addBox(group, pool, bedMat, 2.02, 0.72, 2.55, 0, 0.9, 0.98);
    addBox(group, pool, accentMat, 2.06, 0.16, 4.25, 0, 0.68, 0.06);
    batteryGlow = addBox(group, pool, batteryMat, 1.1, 0.28, 0.24, 0, 0.65, 2.28);

    addBox(group, pool, pool.headlightMat, 0.34, 0.22, 0.08, -0.66, 0.92, -2.04);
    addBox(group, pool, pool.headlightMat, 0.34, 0.22, 0.08, 0.66, 0.92, -2.04);
    addBox(group, pool, pool.taillightMat, 0.3, 0.18, 0.08, -0.72, 0.82, 2.27);
    addBox(group, pool, pool.taillightMat, 0.3, 0.18, 0.08, 0.72, 0.82, 2.27);

    wheels.push(addWheel(group, pool, 0.42, 0.26, -0.96, 0.42, -1.35));
    wheels.push(addWheel(group, pool, 0.42, 0.26, 0.96, 0.42, -1.35));
    wheels.push(addWheel(group, pool, 0.42, 0.26, -0.96, 0.42, 1.38));
    wheels.push(addWheel(group, pool, 0.42, 0.26, 0.96, 0.42, 1.38));
    addSmoothSeatedDriver(group, pool, accentMat, 0.42, 1.02, -0.82);
  } else if (vehicleType === 'bus') {
    const brtcRed = pool.getPaintMat('#dc2626');
    const brtcCream = pool.getPaintMat('#f8fafc');
    addBox(group, pool, brtcRed, 2.48, 2.45, 7.9, 0, 1.72, 0);
    addBox(group, pool, brtcCream, 2.54, 0.44, 7.95, 0, 2.35, 0);
    addBox(group, pool, pool.busStripeMat, 2.55, 0.22, 7.95, 0, 1.18, 0);
    addBox(group, pool, pool.glassMat, 2.56, 0.78, 6.85, 0, 2.24, 0.1);
    addBox(group, pool, pool.glassMat, 2.24, 0.98, 0.08, 0, 2.15, -3.96);
    addBox(group, pool, pool.chromeMat, 2.56, 0.36, 0.3, 0, 0.64, -4.02);
    batteryGlow = addBox(group, pool, batteryMat, 1.6, 0.28, 0.2, 0, 0.92, 3.98);

    addBox(group, pool, pool.headlightMat, 0.38, 0.24, 0.08, -0.82, 0.95, -3.97);
    addBox(group, pool, pool.headlightMat, 0.38, 0.24, 0.08, 0.82, 0.95, -3.97);
    addBox(group, pool, pool.taillightMat, 0.38, 0.22, 0.08, -0.82, 0.95, 3.97);
    addBox(group, pool, pool.taillightMat, 0.38, 0.22, 0.08, 0.82, 0.95, 3.97);

    for (const sx of [-1.22, 1.22]) {
      wheels.push(addWheel(group, pool, 0.54, 0.34, sx, 0.54, -2.35));
      wheels.push(addWheel(group, pool, 0.54, 0.34, sx, 0.54, 2.35));
    }
  } else {
    // Gulshan Supercar
    const superMat = pool.getPaintMat('#ef4444');
    const carbonMat = pool.getPaintMat('#0f172a');
    addBox(group, pool, superMat, 1.98, 0.5, 4.2, 0, 0.48, 0);
    addBox(group, pool, accentMat, 2.04, 0.12, 4.24, 0, 0.36, 0);
    addBox(group, pool, carbonMat, 1.56, 0.44, 1.95, 0, 0.92, 0.1);
    addBox(group, pool, pool.glassMat, 1.48, 0.38, 1.75, 0, 0.92, 0.02);
    addBox(group, pool, carbonMat, 1.96, 0.09, 0.42, 0, 1.15, 1.85);
    for (const sx of [-0.62, 0.62]) {
      addBox(group, pool, carbonMat, 0.08, 0.36, 0.16, sx, 0.94, 1.85);
    }
    batteryGlow = addBox(group, pool, batteryMat, 1.12, 0.22, 0.18, 0, 0.5, 2.12);

    addBox(group, pool, pool.headlightMat, 0.36, 0.14, 0.08, -0.68, 0.54, -2.11);
    addBox(group, pool, pool.headlightMat, 0.36, 0.14, 0.08, 0.68, 0.54, -2.11);
    addBox(group, pool, pool.taillightMat, 0.42, 0.14, 0.08, -0.66, 0.56, 2.11);
    addBox(group, pool, pool.taillightMat, 0.42, 0.14, 0.08, 0.66, 0.56, 2.11);

    for (const sx of [-0.94, 0.94]) {
      wheels.push(addWheel(group, pool, 0.35, 0.26, sx, 0.35, -1.32));
      wheels.push(addWheel(group, pool, 0.36, 0.28, sx, 0.36, 1.32));
    }
  }

  return {
    group,
    wheels,
    batteryGlow,
    vehicleType,
    dispose: () => {
      batteryMat.dispose();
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
  } else if (kind === 'rickshaw') {
    addBox(group, pool, pool.rickshawTrimMat, 1.08, 0.22, 1.55, 0, 0.56, 0.2);
    addBox(group, pool, pool.rickshawHoodMat, 1.18, 0.98, 0.92, 0, 1.28, 0.42);
    addBox(group, pool, pool.rickshawTrimMat, 1.22, 0.12, 0.96, 0, 1.78, 0.42);
    addWheel(group, pool, 0.36, 0.09, 0, 0.36, -0.92);
    addWheel(group, pool, 0.42, 0.1, -0.58, 0.42, 0.55);
    addWheel(group, pool, 0.42, 0.1, 0.58, 0.42, 0.55);
    addSmoothSeatedDriver(group, pool, mainMat, 0, 0.72, -0.45);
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

  // Yellow Line Illegal Charging Bay painted onto road shoulder next to pole!
  addBox(group, pool, pool.yellowBayMat, 3.2, 0.04, 4.8, -1.6, 0.04, 0);

  const ring = new THREE.Mesh(pool.chargeRing, pool.poleRingMat);
  ring.position.set(-1.2, 0.08, 0);
  group.add(ring);

  return { group, ring, dispose: () => {} };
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
  addBox(group, pool, padMat, 3.6, 0.05, 5.6, 0, 0.04, 0);

  const ringMat = new THREE.MeshBasicMaterial({
    color: isPax ? 0x4ade80 : 0xf472b6,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.82,
  });
  const ring = new THREE.Mesh(pool.chargeRing, ringMat);
  ring.position.set(0, 0.09, 0);
  group.add(ring);

  // Roadside sign pole
  const post = new THREE.Mesh(pool.unitCyl, pool.chromeMat);
  post.scale.set(0.14, 3.4, 0.14);
  post.position.set(1.6, 1.7, 0);
  group.add(post);

  const signMat = new THREE.MeshBasicMaterial({ color: isPax ? 0x16a34a : 0xdb2777 });
  addBox(group, pool, signMat, 0.18, 0.9, 1.3, 1.6, 3.1, 0);

  // Waiting citizen or Mama officer using real CC0 rigged .glb (with instant procedural fallback)
  const fallback = new THREE.Group();
  fallback.position.set(1.3, 0, 0.8);
  const torso = new THREE.Mesh(
    pool.unitCapsule,
    pool.getPaintMat(isPax ? '#38bdf8' : '#f472b6')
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
    h.root.position.set(1.3, 0, 0.8);
    group.add(h.root);
  });

  return {
    group,
    ring,
    dispose: () => {
      alive = false;
      ringMat.dispose();
      signMat.dispose();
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

function makeBanglaBillboardTexture(
  bgHex: string,
  borderHex: string,
  title: string,
  subtitle: string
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
    ctx.font = 'bold 50px sans-serif';
    ctx.fillText(title, 256, 90);
    ctx.fillStyle = borderHex;
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(subtitle, 256, 145);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface DhakaLandmarkEntry {
  worldZ: number;
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Creates all 7 Authentic Dhaka City Landmarks + Bangla Gantry Billboards across the 1,680m loop!
 */
export function createDhakaLandmarks(pool: BaperModelPool): DhakaLandmarkEntry[] {
  const entries: DhakaLandmarkEntry[] = [];

  // Helper to attach overhead/roadside Bangla billboard gantry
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
    const tex = makeBanglaBillboardTexture(bg, border, title, sub);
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

  // 1. SHAHBAGH — Shaheed Minar + Crimson Sun (progress ~120 -> worldZ = 1560)
  {
    const g = new THREE.Group();
    const whiteMat = pool.getPaintMat('#f8fafc');
    const redSunMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const stepMat = pool.getPaintMat('#991b1b');
    addBox(g, pool, stepMat, 18, 0.8, 14, -27, 0.4, 0);
    // 5 Shaheed Minar columns
    addBox(g, pool, whiteMat, 0.8, 12.5, 0.8, -28.5, 6.6, -1.5);
    addBox(g, pool, whiteMat, 0.8, 12.5, 0.8, -25.5, 6.6, -1.5);
    addBox(g, pool, whiteMat, 3.8, 0.8, 0.8, -27, 13.0, -2.5, 0.45, 0, 0);
    addBox(g, pool, whiteMat, 0.7, 9.2, 0.7, -31.5, 5.0, -0.8);
    addBox(g, pool, whiteMat, 0.7, 9.2, 0.7, -22.5, 5.0, -0.8);
    addBox(g, pool, whiteMat, 0.65, 6.8, 0.65, -34.2, 3.8, 0);
    addBox(g, pool, whiteMat, 0.65, 6.8, 0.65, -19.8, 3.8, 0);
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

  // 2. FARMGATE — Jatiya Sangsad Bhaban + Ananda Cinema (worldZ = 1320)
  {
    const g = new THREE.Group();
    const concrete = pool.getPaintMat('#cbd5e1');
    const darkVoid = pool.getPaintMat('#0f172a');
    addBox(g, pool, concrete, 24, 15, 22, -31, 7.5, 0);
    addBox(g, pool, concrete, 14, 19, 14, -31, 9.5, 0);
    addBox(g, pool, darkVoid, 0.3, 6.5, 6.5, -18.9, 9.0, 0);
    addBox(g, pool, darkVoid, 0.3, 4.2, 4.2, -18.9, 5.5, 6.5);
    addBox(g, pool, darkVoid, 0.3, 4.2, 4.2, -18.9, 5.5, -6.5);
    // Ananda Cinema on the right side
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
      'চা-পানি ৫০৳ · সাবধানে চালাও',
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

  // 3. MIRPUR 10 — MRT-6 Metro Rail Station Concourse straddling the viaduct! (worldZ = 1080)
  {
    const g = new THREE.Group();
    const stationBody = pool.getPaintMat('#e2e8f0');
    const metroGreen = pool.getPaintMat('#059669');
    addBox(g, pool, stationBody, 24, 4.5, 26, 0, 13.8, 0);
    addBox(g, pool, metroGreen, 24.4, 0.8, 26.4, 0, 15.8, 0);
    addBox(g, pool, stationBody, 25.5, 0.5, 27.5, 0, 16.4, 0);
    for (const sx of [-10.5, 10.5]) {
      addBox(g, pool, metroGreen, 2.2, 13.5, 2.2, sx, 6.8, -6);
      addBox(g, pool, metroGreen, 2.2, 13.5, 2.2, sx, 6.8, 6);
    }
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
    entries.push({
      worldZ: 1080,
      group: g,
      dispose: disposeB,
    });
  }

  // 4. HATIRJHEEL — Rainbow Arch Bridge spanning the entire Dhaka highway + Lake Water! (worldZ = 840)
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

  // 5. GULISTAN — Curzon Hall Mughal Terracotta Red Palace + Domes (worldZ = 600)
  {
    const g = new THREE.Group();
    const terra = pool.getPaintMat('#9a3412');
    const whiteTrim = pool.getPaintMat('#fef3c7');
    addBox(g, pool, terra, 16, 11, 28, -28, 5.5, 0);
    addBox(g, pool, whiteTrim, 16.4, 0.7, 28.4, -28, 11.2, 0);
    for (const dz of [-8, 0, 8]) {
      const dome = new THREE.Mesh(pool.unitSphere, whiteTrim);
      dome.scale.set(4.5, 4.2, 4.5);
      dome.position.set(-28, 12.5, dz);
      g.add(dome);
    }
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
    entries.push({
      worldZ: 600,
      group: g,
      dispose: disposeB,
    });
  }

  // 6. MOTIJHEEL — Baitul Mukarram Cube Mosque + Shapla Chattar Tower (worldZ = 360)
  {
    const g = new THREE.Group();
    const mosqueWhite = pool.getPaintMat('#f8fafc');
    const goldMat = pool.getPaintMat('#eab308');
    addBox(g, pool, mosqueWhite, 18, 17, 18, 29, 8.5, 0);
    addBox(g, pool, goldMat, 18.4, 1.2, 18.4, 29, 16.2, 0);
    // Shapla lotus sculpture on opposite median
    const lotus = new THREE.Mesh(pool.unitCone, pool.getPaintMat('#f43f5e'));
    lotus.scale.set(5.5, 6.2, 5.5);
    lotus.position.set(-24, 3.1, 0);
    g.add(lotus);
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
    entries.push({
      worldZ: 360,
      group: g,
      dispose: disposeB,
    });
  }

  // 7. JATRABARI — Mayor Hanif Flyover Arch Terminal + Highway Gantry (worldZ = 120)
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
    entries.push({
      worldZ: 120,
      group: g,
      dispose: disposeB,
    });
  }

  return entries;
}
