import * as THREE from 'three';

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
  const yellowBayMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.42 });
  const greenBayMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.36 });
  const pinkBayMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.65 });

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
    tireMat, rimMat, chromeMat, glassMat, headlightMat, taillightMat,
    skinMat, hairMat, darkPantsMat, busStripeMat, busRoofMat, truckArtMat,
    truckTarpMat, truckWoodMat, rickshawHoodMat, rickshawTrimMat,
    tongWoodMat, tongAwningRed, tongAwningWhite, tongLanternMat,
    poleConcreteMat, poleTransMat, poleRingMat, yellowBayMat, greenBayMat,
    pinkBayMat, signalMetalMat, sgtShirtMat, sgtVestMat, sgtHelmetMat, sgtStopMat,
  ];

  return {
    unitBox, unitCyl, unitSphere, unitCone, unitCapsule, chargeRing,
    tireMat, rimMat, chromeMat, glassMat, headlightMat, taillightMat,
    skinMat, hairMat, darkPantsMat, busStripeMat, busRoofMat, truckArtMat,
    truckTarpMat, truckWoodMat, rickshawHoodMat, rickshawTrimMat,
    tongWoodMat, tongAwningRed, tongAwningWhite, tongLanternMat,
    poleConcreteMat, poleTransMat, poleRingMat, yellowBayMat, greenBayMat,
    pinkBayMat, signalMetalMat, sgtShirtMat, sgtVestMat, sgtHelmetMat, sgtStopMat,
    getPaintMat,
    dispose: () => {
      unitBox.dispose(); unitCyl.dispose(); unitSphere.dispose();
      unitCone.dispose(); unitCapsule.dispose(); chargeRing.dispose();
      allMats.forEach((m) => m.dispose());
      paintCache.forEach((m) => m.dispose());
      paintCache.clear();
    },
  };
}

export function addBox(
  parent: THREE.Object3D,
  pool: BaperModelPool,
  mat: THREE.Material,
  sx: number, sy: number, sz: number,
  px: number, py: number, pz: number,
  rx = 0, ry = 0, rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(pool.unitBox, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(px, py, pz);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

export function addWheel(
  parent: THREE.Object3D,
  pool: BaperModelPool,
  radius: number, width: number,
  px: number, py: number, pz: number,
  rimColorHex?: string
): THREE.Group {
  const w = new THREE.Group();
  w.position.set(px, py, pz);
  const tire = new THREE.Mesh(pool.unitCyl, pool.tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.scale.set(radius * 2, width, radius * 2);
  w.add(tire);
  const rim = new THREE.Mesh(
    pool.unitCyl,
    rimColorHex ? pool.getPaintMat(rimColorHex) : pool.rimMat
  );
  rim.rotation.z = Math.PI / 2;
  rim.scale.set(radius * 1.08, width + 0.03, radius * 1.08);
  w.add(rim);
  parent.add(w);
  return w;
}
