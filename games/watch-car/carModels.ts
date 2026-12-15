import * as THREE from 'three';
import { createEyeTextureSet } from './carEyeTextures';
import { attachGlbCarModel } from './carGlbLoader';
import { attachCarLiveryAndAero } from './carLivery';
import { attachCarWeapons } from './carWeapons';
import { WATCH_CARS } from './constants';
import { EyeExpression, WatchCarId } from './types';

export interface WatchCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  leftBay: THREE.Group;
  rightBay: THREE.Group;
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  roofRailgunPod: THREE.Group;
  railgunCoils: THREE.Mesh[];
  railgunMuzzleOrbs: THREE.Mesh[];
  trunkHatchPivot: THREE.Group;
  trunkPod: THREE.Group;
  leftChargeOrb: THREE.Mesh;
  rightChargeOrb: THREE.Mesh;
  boosterFlames: THREE.Mesh[];
  dragonAura: THREE.Group;
  shieldDome: THREE.Mesh;
  drills: THREE.Mesh[];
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

export function createWatchCarRig(carId: WatchCarId): WatchCarRig {
  const profile = WATCH_CARS[carId];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const proceduralShell = new THREE.Group();
  bodyGroup.add(proceduralShell);
  root.add(bodyGroup);
  const disposables: Array<{ dispose: () => void }> = [];
  let isDisposed = false;

  const shadowGeo = new THREE.CircleGeometry(1.98, 24);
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

  const underGeo = new THREE.RingGeometry(1.26, 1.52, 28);
  underGeo.rotateX(-Math.PI / 2);
  const underMat = new THREE.MeshBasicMaterial({
    color: profile.glowColor,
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

  const paintMat = new THREE.MeshPhongMaterial({ color: profile.bodyColor, specular: 0xe0f2fe, shininess: 100 });
  const glassMat = new THREE.MeshPhongMaterial({ color: carId === 'bluewill' ? 0x0a2548 : 0x111827, specular: 0xffffff, shininess: 125 });
  const secondaryMat = new THREE.MeshPhongMaterial({ color: profile.secondaryColor, specular: 0xffffff, shininess: 75 });
  const darkTrimMat = new THREE.MeshPhongMaterial({ color: profile.trimColor, specular: 0x64748b, shininess: 45 });
  const glowMat = new THREE.MeshBasicMaterial({ color: profile.glowColor });
  disposables.push(paintMat, glassMat, secondaryMat, darkTrimMat, glowMat);

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.84, 0.2);
  hullShape.lineTo(1.82, 0.18);
  hullShape.quadraticCurveTo(2.02, 0.36, 1.72, 0.52);
  hullShape.quadraticCurveTo(1.05, 0.66, 0.56, 0.84);
  hullShape.quadraticCurveTo(0.06, 1.12, -0.62, 1.04);
  hullShape.quadraticCurveTo(-1.35, 0.9, -1.84, 0.62);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.3,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.12,
    bevelSegments: 3,
    curveSegments: 12,
  });
  hullGeo.translate(0, 0, -0.65);
  hullGeo.rotateY(-Math.PI / 2);
  proceduralShell.add(new THREE.Mesh(hullGeo, paintMat));
  disposables.push(hullGeo);

  attachCarLiveryAndAero(carId, proceduralShell, paintMat, secondaryMat, darkTrimMat, glowMat, disposables);

  const archGeo = new THREE.CylinderGeometry(0.48, 0.51, 0.34, 16);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.scale(1, 0.88, 1.14);
  const fenderCoords: Array<[number, number, number]> = [
    [-0.84, 0.44, 1.12],
    [0.84, 0.44, 1.12],
    [-0.86, 0.48, -1.08],
    [0.86, 0.48, -1.08],
  ];
  for (const [fx, fy, fz] of fenderCoords) {
    const arch = new THREE.Mesh(archGeo, paintMat);
    arch.position.set(fx, fy, fz);
    proceduralShell.add(arch);
  }
  const neonSkirtGeo = new THREE.BoxGeometry(0.06, 0.06, 1.55);
  const skirtL = new THREE.Mesh(neonSkirtGeo, glowMat);
  skirtL.position.set(-0.92, 0.22, 0.02);
  const skirtR = new THREE.Mesh(neonSkirtGeo, glowMat);
  skirtR.position.set(0.92, 0.22, 0.02);
  proceduralShell.add(skirtL, skirtR);
  disposables.push(archGeo, neonSkirtGeo);

  const glassGeo = new THREE.SphereGeometry(0.75, 16, 12);
  glassGeo.scale(1.04, 0.46, 1.3);
  const glassCanopy = new THREE.Mesh(glassGeo, glassMat);
  glassCanopy.position.set(0, 0.83, -0.02);
  proceduralShell.add(glassCanopy);
  disposables.push(glassGeo);

  const eyeTextures = createEyeTextureSet(carId);
  Object.values(eyeTextures).forEach((t) => disposables.push(t));
  const facePlaneGeo = new THREE.PlaneGeometry(1.42, 0.44);
  const windshieldMat = new THREE.MeshBasicMaterial({ map: eyeTextures.determined });
  const faceMesh = new THREE.Mesh(facePlaneGeo, windshieldMat);
  faceMesh.position.set(0, 0.41, 1.89);
  faceMesh.rotation.x = -0.18;
  bodyGroup.add(faceMesh);
  disposables.push(facePlaneGeo, windshieldMat);

  const tailGeo = new THREE.BoxGeometry(0.52, 0.1, 0.08);
  const tailL = new THREE.Mesh(tailGeo, glowMat);
  tailL.position.set(-0.56, 0.58, -1.9);
  const tailR = new THREE.Mesh(tailGeo, glowMat);
  tailR.position.set(0.56, 0.58, -1.9);
  const exGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.24, 10);
  exGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(exGeo, darkTrimMat);
  exL.position.set(-0.38, 0.3, -1.88);
  const exR = new THREE.Mesh(exGeo, darkTrimMat);
  exR.position.set(0.38, 0.3, -1.88);
  proceduralShell.add(tailL, tailR, exL, exR);
  disposables.push(tailGeo, exGeo);

  const tireGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.27, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const caliperGeo = new THREE.BoxGeometry(0.18, 0.18, 0.16);
  const caliperMat = new THREE.MeshBasicMaterial({ color: carId === 'avan' ? 0xfb923c : 0xef4444 });
  const spokeGeo = new THREE.BoxGeometry(0.28, 0.46, 0.08);
  const rimMat = new THREE.MeshPhongMaterial({
    color: carId === 'bluewill' ? 0xf8fafc : carId === 'avan' ? 0xf8fafc : 0x3f3f46,
    specular: 0xffffff,
    shininess: 85,
  });
  const neonRingGeo = new THREE.TorusGeometry(0.26, 0.025, 8, 20);
  disposables.push(tireGeo, tireMat, caliperGeo, caliperMat, spokeGeo, rimMat, neonRingGeo);

  const wheels: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, number, -1 | 1]> = [
    [-0.94, 0.4, 1.12, -1],
    [0.94, 0.4, 1.12, 1],
    [-0.96, 0.4, -1.08, -1],
    [0.96, 0.4, -1.08, 1],
  ];
  for (const [wx, wy, wz, side] of wheelCoords) {
    const w = createFiveSpokeWheel(tireGeo, tireMat, caliperGeo, caliperMat, spokeGeo, rimMat, neonRingGeo, glowMat, side);
    w.position.set(wx, wy, wz);
    proceduralShell.add(w);
    wheels.push(w);
  }

  attachGlbCarModel(
    carId,
    bodyGroup,
    profile.bodyColor,
    disposables,
    () => isDisposed,
    () => {
      proceduralShell.visible = false;
      faceMesh.visible = false;
    }
  );

  const weapons = attachCarWeapons(bodyGroup, profile.glowColor, glowMat, disposables, carId);
  return {
    root,
    bodyGroup,
    wheels,
    leftBay: weapons.leftBay,
    rightBay: weapons.rightBay,
    leftDoorPivot: weapons.leftDoorPivot,
    rightDoorPivot: weapons.rightDoorPivot,
    roofRailgunPod: weapons.roofRailgunPod,
    railgunCoils: weapons.railgunCoils,
    railgunMuzzleOrbs: weapons.railgunMuzzleOrbs,
    trunkHatchPivot: weapons.trunkHatchPivot,
    trunkPod: weapons.trunkPod,
    leftChargeOrb: weapons.leftChargeOrb,
    rightChargeOrb: weapons.rightChargeOrb,
    boosterFlames: weapons.boosterFlames,
    dragonAura: weapons.dragonAura,
    shieldDome: weapons.shieldDome,
    drills: weapons.drills,
    windshieldMat,
    currentExpression: 'determined',
    eyeTextures,
    dispose: () => {
      isDisposed = true;
      disposables.forEach((d) => d.dispose());
    },
  };
}
