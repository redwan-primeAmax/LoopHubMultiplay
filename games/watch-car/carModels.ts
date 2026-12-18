import * as THREE from 'three';
import { createEyeTextureSet } from './carEyeTextures';
import { attachGlbCarModel } from './carGlbLoader';
import { attachCarLiveryAndAero } from './carLivery';
import { attachCarWeapons, CarWeaponsRig } from './carWeapons';
import { WATCH_CARS } from './constants';
import { EyeExpression, WatchCarId } from './types';

export interface WatchCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  exhaustFlames: THREE.Mesh[];
  underglowMat: THREE.MeshBasicMaterial;
  weapons: CarWeaponsRig;
  windshieldMat: THREE.MeshBasicMaterial;
  faceMesh: THREE.Mesh;
  glowMat: THREE.MeshStandardMaterial;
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

  const shadowGeo = new THREE.PlaneGeometry(3.8, 5.4);
  shadowGeo.rotateX(-Math.PI / 2);
  let shadowTex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const sc = document.createElement('canvas');
    sc.width = sc.height = 128;
    const sctx = sc.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(64, 64, 14, 64, 64, 62);
      grad.addColorStop(0, 'rgba(2,6,23,0.72)');
      grad.addColorStop(0.55, 'rgba(2,6,23,0.34)');
      grad.addColorStop(1, 'rgba(2,6,23,0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 128, 128);
      shadowTex = new THREE.CanvasTexture(sc);
      disposables.push(shadowTex);
    }
  }
  const shadowMat = new THREE.MeshBasicMaterial({
    color: shadowTex ? 0xffffff : 0x020617,
    map: shadowTex ?? undefined,
    transparent: true,
    opacity: shadowTex ? 0.92 : 0.56,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.scale.set(1, 1, 1);
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);
  disposables.push(shadowGeo, shadowMat);

  const underGeo = new THREE.RingGeometry(1.24, 1.54, 32);
  underGeo.rotateX(-Math.PI / 2);
  const underMat = new THREE.MeshBasicMaterial({
    color: profile.glowColor,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const underMesh = new THREE.Mesh(underGeo, underMat);
  underMesh.scale.set(0.88, 1, 1.36);
  underMesh.position.y = 0.04;
  root.add(underMesh);
  disposables.push(underGeo, underMat);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: profile.bodyColor,
    metalness: 0.36,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: carId === 'bluewill' ? 0x0a2548 : 0x111827,
    metalness: 0.15,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.6,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: profile.secondaryColor,
    metalness: 0.25,
    roughness: 0.28,
    envMapIntensity: 1.15,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: profile.trimColor,
    metalness: 0.5,
    roughness: 0.42,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: profile.glowColor,
    emissive: profile.glowColor,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.1,
  });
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

  const glassGeo = new THREE.SphereGeometry(0.75, 18, 14);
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
  const exGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.24, 12);
  exGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(exGeo, darkTrimMat);
  exL.position.set(-0.38, 0.3, -1.88);
  const exR = new THREE.Mesh(exGeo, darkTrimMat);
  exR.position.set(0.38, 0.3, -1.88);
  proceduralShell.add(tailL, tailR, exL, exR);
  disposables.push(tailGeo, exGeo);

  // Twin dynamic exhaust flame cones (visible on boost / high speed / Dragon Rush)
  const flameGeo = new THREE.ConeGeometry(0.11, 0.9, 10, 1, true);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.45);
  const flameMat = new THREE.MeshBasicMaterial({
    color: carId === 'avan' ? 0xfb923c : carId === 'blood' ? 0xf43f5e : 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.38, 0.3, -1.96);
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.38, 0.3, -1.96);
  flameL.visible = false;
  flameR.visible = false;
  bodyGroup.add(flameL, flameR);
  const exhaustFlames = [flameL, flameR];
  disposables.push(flameGeo, flameMat);

  const tireGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.27, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.86, metalness: 0.08 });
  const caliperGeo = new THREE.BoxGeometry(0.18, 0.18, 0.16);
  const caliperMat = new THREE.MeshStandardMaterial({
    color: carId === 'avan' ? 0xfb923c : 0xef4444,
    metalness: 0.4,
    roughness: 0.3,
  });
  const spokeGeo = new THREE.BoxGeometry(0.28, 0.46, 0.08);
  const rimMat = new THREE.MeshStandardMaterial({
    color: carId === 'bluewill' ? 0xf8fafc : carId === 'avan' ? 0xf8fafc : 0x52525b,
    metalness: 0.82,
    roughness: 0.2,
    envMapIntensity: 1.4,
  });
  const neonRingGeo = new THREE.TorusGeometry(0.26, 0.025, 8, 22);
  disposables.push(tireGeo, tireMat, caliperGeo, caliperMat, spokeGeo, rimMat, neonRingGeo);

  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, number, -1 | 1, boolean]> = [
    [-0.94, 0.4, 1.12, -1, true],
    [0.94, 0.4, 1.12, 1, true],
    [-0.96, 0.4, -1.08, -1, false],
    [0.96, 0.4, -1.08, 1, false],
  ];
  for (const [wx, wy, wz, side, isFront] of wheelCoords) {
    const w = createFiveSpokeWheel(tireGeo, tireMat, caliperGeo, caliperMat, spokeGeo, rimMat, neonRingGeo, glowMat, side);
    if (isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      pivot.add(w);
      proceduralShell.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      w.position.set(wx, wy, wz);
      proceduralShell.add(w);
    }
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
    frontWheelPivots,
    exhaustFlames,
    underglowMat: underMat,
    weapons,
    windshieldMat,
    faceMesh,
    glowMat,
    currentExpression: 'determined',
    eyeTextures,
    dispose: () => {
      isDisposed = true;
      disposables.forEach((d) => d.dispose());
    },
  };
}
