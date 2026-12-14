import * as THREE from 'three';
import { createEyeTextureSet } from './carEyeTextures';
import { attachCarWeapons } from './carWeapons';
import { EyeExpression } from './types';

export interface WatchCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  leftBay: THREE.Group;
  rightBay: THREE.Group;
  roofRailgunPod: THREE.Group;
  leftChargeOrb: THREE.Mesh;
  rightChargeOrb: THREE.Mesh;
  boosterFlames: THREE.Mesh[];
  dragonAura: THREE.Group;
  shieldDome: THREE.Mesh;
  windshieldMat: THREE.MeshBasicMaterial;
  currentExpression: EyeExpression;
  eyeTextures: Record<EyeExpression, THREE.CanvasTexture>;
  dispose: () => void;
}

function createFiveSpokeWheel(
  tireGeo: THREE.CylinderGeometry,
  tireMat: THREE.Material,
  caliperGeo: THREE.BoxGeometry,
  caliperMat: THREE.Material,
  spokeGeo: THREE.BoxGeometry,
  rimMat: THREE.Material,
  neonRingGeo: THREE.TorusGeometry,
  glowMat: THREE.Material,
  side: -1 | 1
): THREE.Group {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(tireGeo, tireMat);
  const caliper = new THREE.Mesh(caliperGeo, caliperMat);
  caliper.position.set(side * 0.04, 0.08, -0.06);
  wheel.add(tire, caliper);

  // 5-spoke white/crimson star rim (matches Watch Car cartoon close-up!)
  for (let s = 0; s < 5; s++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (s / 5) * Math.PI * 2;
    wheel.add(spoke);
  }
  const neonRim = new THREE.Mesh(neonRingGeo, glowMat);
  neonRim.rotation.y = Math.PI / 2;
  neonRim.position.x = side * 0.14;
  wheel.add(neonRim);
  return wheel;
}

export function createWatchCarRig(options: {
  isPlayer: boolean;
  bodyColor: number;
  secondaryColor: number;
  trimColor: number;
  glowColor: number;
  eyeHex: string;
}): WatchCarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const disposables: Array<{ dispose: () => void }> = [];

  const shadowGeo = new THREE.CircleGeometry(1.95, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x020617,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.scale.set(0.95, 1, 1.38);
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);
  disposables.push(shadowGeo, shadowMat);

  const underGeo = new THREE.RingGeometry(1.24, 1.5, 28);
  underGeo.rotateX(-Math.PI / 2);
  const underMat = new THREE.MeshBasicMaterial({
    color: options.glowColor,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const underMesh = new THREE.Mesh(underGeo, underMat);
  underMesh.scale.set(0.88, 1, 1.36);
  underMesh.position.y = 0.04;
  root.add(underMesh);
  disposables.push(underGeo, underMat);

  const paintMat = new THREE.MeshPhongMaterial({
    color: options.bodyColor,
    specular: 0xbae6fd,
    shininess: 95,
  });
  const glassMat = new THREE.MeshPhongMaterial({
    color: options.isPlayer ? 0x0b1f3a : 0x18181b,
    specular: 0xffffff,
    shininess: 120,
  });
  const secondaryMat = new THREE.MeshPhongMaterial({
    color: options.secondaryColor,
    specular: 0xffffff,
    shininess: 70,
  });
  const darkTrimMat = new THREE.MeshPhongMaterial({
    color: options.trimColor,
    specular: 0x64748b,
    shininess: 45,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: options.glowColor });
  disposables.push(paintMat, glassMat, secondaryMat, darkTrimMat, glowMat);

  // 1. Smooth aerodynamic curved side profile (ExtrudeGeometry with bezier curves)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.78, 0.22);
  hullShape.lineTo(1.76, 0.2);
  hullShape.quadraticCurveTo(1.94, 0.42, 1.65, 0.58);
  hullShape.quadraticCurveTo(0.96, 0.72, 0.52, 0.86);
  hullShape.quadraticCurveTo(0.05, 1.14, -0.58, 1.06);
  hullShape.quadraticCurveTo(-1.26, 0.94, -1.78, 0.66);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.34,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.12,
    bevelSegments: 3,
    curveSegments: 10,
  });
  hullGeo.translate(0, 0, -0.67);
  hullGeo.rotateY(-Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  bodyGroup.add(hullMesh);
  disposables.push(hullGeo);

  // 2. Sculpted rounded wheel-arch fenders & glowing neon side skirts
  const archGeo = new THREE.CylinderGeometry(0.49, 0.52, 0.36, 16);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.scale(1, 0.88, 1.14);
  const fenderCoords: Array<[number, number, number]> = [
    [-0.84, 0.46, 1.08],
    [0.84, 0.46, 1.08],
    [-0.88, 0.5, -1.04],
    [0.88, 0.5, -1.04],
  ];
  for (const [fx, fy, fz] of fenderCoords) {
    const arch = new THREE.Mesh(archGeo, paintMat);
    arch.position.set(fx, fy, fz);
    bodyGroup.add(arch);
  }
  const neonSkirtGeo = new THREE.BoxGeometry(0.06, 0.06, 1.55);
  const skirtL = new THREE.Mesh(neonSkirtGeo, glowMat);
  skirtL.position.set(-0.92, 0.24, 0.02);
  const skirtR = new THREE.Mesh(neonSkirtGeo, glowMat);
  skirtR.position.set(0.92, 0.24, 0.02);
  bodyGroup.add(skirtL, skirtR);
  disposables.push(archGeo, neonSkirtGeo);

  // 3. Solid dark glossy tinted windshield canopy (NO eyes on windshield!)
  const glassGeo = new THREE.SphereGeometry(0.76, 16, 12);
  glassGeo.scale(1.06, 0.46, 1.28);
  const glassCanopy = new THREE.Mesh(glassGeo, glassMat);
  glassCanopy.position.set(0, 0.83, -0.02);
  bodyGroup.add(glassCanopy);
  disposables.push(glassGeo);

  // 4. Twin Rear-Swept Aero Fins (signature Bluewill silhouette!) + Blood GT Spoiler
  const finGeo = new THREE.BoxGeometry(0.12, 0.44, 0.88);
  const finL = new THREE.Mesh(finGeo, paintMat);
  finL.position.set(-0.62, 0.94, -1.32);
  finL.rotation.x = 0.28;
  finL.rotation.z = -0.14;
  const finR = new THREE.Mesh(finGeo, paintMat);
  finR.position.set(0.62, 0.94, -1.32);
  finR.rotation.x = 0.28;
  finR.rotation.z = 0.14;
  bodyGroup.add(finL, finR);

  const wingGeo = new THREE.BoxGeometry(1.78, 0.07, 0.3);
  const wing = new THREE.Mesh(wingGeo, options.isPlayer ? paintMat : darkTrimMat);
  wing.position.set(0, 1.14, -1.58);
  bodyGroup.add(wing);
  disposables.push(finGeo, wingGeo);

  // 5. Iconic Front Bumper Face Mask (Eyes & Mouth on FRONT BUMPER!)
  const eyeTextures = createEyeTextureSet(options.isPlayer);
  Object.values(eyeTextures).forEach((t) => disposables.push(t));

  const facePlaneGeo = new THREE.PlaneGeometry(1.42, 0.44);
  const windshieldMat = new THREE.MeshBasicMaterial({ map: eyeTextures.determined });
  const faceMesh = new THREE.Mesh(facePlaneGeo, windshieldMat);
  faceMesh.position.set(0, 0.41, 1.89);
  faceMesh.rotation.x = -0.18;
  bodyGroup.add(faceMesh);
  disposables.push(facePlaneGeo, windshieldMat);

  // Rear taillights & dual exhausts
  const tailGeo = new THREE.BoxGeometry(0.46, 0.11, 0.08);
  const tailL = new THREE.Mesh(tailGeo, glowMat);
  tailL.position.set(-0.56, 0.56, -1.86);
  const tailR = new THREE.Mesh(tailGeo, glowMat);
  tailR.position.set(0.56, 0.56, -1.86);
  const exGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.26, 10);
  exGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(exGeo, darkTrimMat);
  exL.position.set(-0.38, 0.32, -1.84);
  const exR = new THREE.Mesh(exGeo, darkTrimMat);
  exR.position.set(0.38, 0.32, -1.84);
  bodyGroup.add(tailL, tailR, exL, exR);
  disposables.push(tailGeo, exGeo);

  // 6. 4 Sculpted 5-Spoke White/Crimson Wheels with Red Brake Calipers
  const tireGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.27, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const caliperGeo = new THREE.BoxGeometry(0.18, 0.18, 0.16);
  const caliperMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const spokeGeo = new THREE.BoxGeometry(0.28, 0.46, 0.08);
  const rimMat = new THREE.MeshPhongMaterial({
    color: options.isPlayer ? 0xf8fafc : 0x3f3f46,
    specular: 0xffffff,
    shininess: 80,
  });
  const neonRingGeo = new THREE.TorusGeometry(0.26, 0.025, 8, 20);
  disposables.push(tireGeo, tireMat, caliperGeo, caliperMat, spokeGeo, rimMat, neonRingGeo);

  const wheels: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, number, -1 | 1]> = [
    [-0.95, 0.4, 1.08, -1],
    [0.95, 0.4, 1.08, 1],
    [-0.98, 0.4, -1.04, -1],
    [0.98, 0.4, -1.04, 1],
  ];
  for (const [wx, wy, wz, side] of wheelCoords) {
    const w = createFiveSpokeWheel(tireGeo, tireMat, caliperGeo, caliperMat, spokeGeo, rimMat, neonRingGeo, glowMat, side);
    w.position.set(wx, wy, wz);
    bodyGroup.add(w);
    wheels.push(w);
  }

  const weapons = attachCarWeapons(bodyGroup, options.glowColor, glowMat, disposables);

  return {
    root,
    bodyGroup,
    wheels,
    ...weapons,
    windshieldMat,
    currentExpression: 'determined',
    eyeTextures,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
