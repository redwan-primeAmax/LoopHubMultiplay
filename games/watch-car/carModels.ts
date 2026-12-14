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
  windshieldMat: THREE.MeshBasicMaterial;
  currentExpression: EyeExpression;
  eyeTextures: Record<EyeExpression, THREE.CanvasTexture>;
  dispose: () => void;
}

function createSculptedWheel(
  tireGeo: THREE.CylinderGeometry,
  tireMat: THREE.Material,
  hubGeo: THREE.CylinderGeometry,
  hubMat: THREE.Material,
  spokeGeo: THREE.BoxGeometry,
  rimMat: THREE.Material
): THREE.Group {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(tireGeo, tireMat);
  const hub = new THREE.Mesh(hubGeo, hubMat);
  const spoke1 = new THREE.Mesh(spokeGeo, rimMat);
  spoke1.rotation.x = Math.PI / 4;
  const spoke2 = new THREE.Mesh(spokeGeo, rimMat);
  spoke2.rotation.x = -Math.PI / 4;
  wheel.add(tire, hub, spoke1, spoke2);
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

  const shadowGeo = new THREE.CircleGeometry(1.9, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x020617,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.scale.set(0.92, 1, 1.38);
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);
  disposables.push(shadowGeo, shadowMat);

  const underGeo = new THREE.RingGeometry(1.22, 1.48, 28);
  underGeo.rotateX(-Math.PI / 2);
  const underMat = new THREE.MeshBasicMaterial({
    color: options.glowColor,
    transparent: true,
    opacity: 0.5,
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
    specular: 0x93c5fd,
    shininess: 75,
  });
  const secondaryMat = new THREE.MeshPhongMaterial({
    color: options.secondaryColor,
    specular: 0xffffff,
    shininess: 65,
  });
  const darkTrimMat = new THREE.MeshPhongMaterial({
    color: options.trimColor,
    specular: 0x64748b,
    shininess: 40,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: options.glowColor });
  disposables.push(paintMat, secondaryMat, darkTrimMat, glowMat);

  const chassisGeo = new THREE.BoxGeometry(1.76, 0.16, 3.62);
  const chassis = new THREE.Mesh(chassisGeo, darkTrimMat);
  chassis.position.set(0, 0.24, 0);
  bodyGroup.add(chassis);

  const splitterGeo = new THREE.CylinderGeometry(0.68, 0.88, 0.12, 6);
  splitterGeo.scale(1.18, 1, 0.72);
  const splitter = new THREE.Mesh(splitterGeo, secondaryMat);
  splitter.position.set(0, 0.23, 1.66);
  bodyGroup.add(splitter);

  const centerBodyGeo = new THREE.BoxGeometry(1.26, 0.42, 3.22);
  const centerBody = new THREE.Mesh(centerBodyGeo, paintMat);
  centerBody.position.set(0, 0.48, -0.02);
  bodyGroup.add(centerBody);

  const hoodGeo = new THREE.BoxGeometry(1.18, 0.22, 1.28);
  const hood = new THREE.Mesh(hoodGeo, paintMat);
  hood.position.set(0, 0.56, 1.06);
  hood.rotation.x = 0.22;
  bodyGroup.add(hood);

  const ventGeo = new THREE.BoxGeometry(0.32, 0.08, 0.56);
  const ventL = new THREE.Mesh(ventGeo, darkTrimMat);
  ventL.position.set(-0.34, 0.68, 1.02);
  ventL.rotation.x = 0.22;
  const ventR = new THREE.Mesh(ventGeo, darkTrimMat);
  ventR.position.set(0.34, 0.68, 1.02);
  ventR.rotation.x = 0.22;
  const hoodStripeGeo = new THREE.BoxGeometry(0.28, 0.06, 1.22);
  const hoodStripe = new THREE.Mesh(hoodStripeGeo, secondaryMat);
  hoodStripe.position.set(0, 0.68, 1.08);
  hoodStripe.rotation.x = 0.22;
  bodyGroup.add(ventL, ventR, hoodStripe);

  const faceGeo = new THREE.BoxGeometry(1.36, 0.28, 0.34);
  const faceMesh = new THREE.Mesh(faceGeo, options.isPlayer ? secondaryMat : darkTrimMat);
  faceMesh.position.set(0, 0.4, 1.72);
  bodyGroup.add(faceMesh);
  disposables.push(chassisGeo, splitterGeo, centerBodyGeo, hoodGeo, ventGeo, hoodStripeGeo, faceGeo);

  const archGeo = new THREE.CylinderGeometry(0.5, 0.52, 0.42, 14);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.scale(1, 0.85, 1.12);
  const archPositions: Array<[number, number, number]> = [
    [-0.84, 0.46, 1.1],
    [0.84, 0.46, 1.1],
    [-0.88, 0.5, -1.04],
    [0.88, 0.5, -1.04],
  ];
  for (const [ax, ay, az] of archPositions) {
    const arch = new THREE.Mesh(archGeo, paintMat);
    arch.position.set(ax, ay, az);
    bodyGroup.add(arch);
  }

  const skirtGeo = new THREE.BoxGeometry(0.26, 0.32, 1.45);
  const skirtL = new THREE.Mesh(skirtGeo, secondaryMat);
  skirtL.position.set(-0.84, 0.38, 0.04);
  const skirtR = new THREE.Mesh(skirtGeo, secondaryMat);
  skirtR.position.set(0.84, 0.38, 0.04);
  bodyGroup.add(skirtL, skirtR);

  const cabinGeo = new THREE.CylinderGeometry(0.58, 0.78, 1.42, 6);
  cabinGeo.rotateX(Math.PI / 2);
  cabinGeo.scale(1.12, 0.62, 1);
  const cabin = new THREE.Mesh(cabinGeo, paintMat);
  cabin.position.set(0, 0.84, -0.14);
  bodyGroup.add(cabin);

  const deckGeo = new THREE.BoxGeometry(1.12, 0.24, 0.96);
  const deck = new THREE.Mesh(deckGeo, darkTrimMat);
  deck.position.set(0, 0.72, -1.12);
  deck.rotation.x = -0.18;
  bodyGroup.add(deck);
  disposables.push(archGeo, skirtGeo, cabinGeo, deckGeo);

  const eyeTextures = createEyeTextureSet(options.isPlayer, options.eyeHex);
  Object.values(eyeTextures).forEach((t) => disposables.push(t));

  const windshieldGeo = new THREE.PlaneGeometry(1.18, 0.56);
  const windshieldMat = new THREE.MeshBasicMaterial({ map: eyeTextures.determined });
  const windshield = new THREE.Mesh(windshieldGeo, windshieldMat);
  windshield.position.set(0, 0.86, 0.56);
  windshield.rotation.x = -0.82;
  bodyGroup.add(windshield);
  disposables.push(windshieldGeo, windshieldMat);

  const wingBladeGeo = new THREE.BoxGeometry(1.88, 0.08, 0.36);
  const wingBlade = new THREE.Mesh(wingBladeGeo, options.isPlayer ? paintMat : darkTrimMat);
  wingBlade.position.set(0, 1.16, -1.56);
  wingBlade.rotation.x = 0.08;
  const endPlateGeo = new THREE.BoxGeometry(0.06, 0.24, 0.42);
  const endL = new THREE.Mesh(endPlateGeo, secondaryMat);
  endL.position.set(-0.94, 1.14, -1.56);
  const endR = new THREE.Mesh(endPlateGeo, secondaryMat);
  endR.position.set(0.94, 1.14, -1.56);
  const strutGeo = new THREE.BoxGeometry(0.08, 0.42, 0.18);
  const strutL = new THREE.Mesh(strutGeo, darkTrimMat);
  strutL.position.set(-0.46, 0.94, -1.52);
  strutL.rotation.x = -0.2;
  const strutR = new THREE.Mesh(strutGeo, darkTrimMat);
  strutR.position.set(0.46, 0.94, -1.52);
  strutR.rotation.x = -0.2;
  bodyGroup.add(wingBlade, endL, endR, strutL, strutR);

  const headGeo = new THREE.BoxGeometry(0.38, 0.11, 0.14);
  const headL = new THREE.Mesh(headGeo, glowMat);
  headL.position.set(-0.56, 0.44, 1.78);
  headL.rotation.y = -0.24;
  const headR = new THREE.Mesh(headGeo, glowMat);
  headR.position.set(0.56, 0.44, 1.78);
  headR.rotation.y = 0.24;
  const tailMat = new THREE.MeshBasicMaterial({ color: options.isPlayer ? 0x38bdf8 : 0xf97316 });
  const tailGeo = new THREE.BoxGeometry(0.46, 0.12, 0.1);
  const tailL = new THREE.Mesh(tailGeo, tailMat);
  tailL.position.set(-0.56, 0.56, -1.78);
  const tailR = new THREE.Mesh(tailGeo, tailMat);
  tailR.position.set(0.56, 0.56, -1.78);
  const exhaustGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.28, 10);
  exhaustGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(exhaustGeo, darkTrimMat);
  exL.position.set(-0.36, 0.34, -1.78);
  const exR = new THREE.Mesh(exhaustGeo, darkTrimMat);
  exR.position.set(0.36, 0.34, -1.78);
  bodyGroup.add(headL, headR, tailL, tailR, exL, exR);
  disposables.push(wingBladeGeo, endPlateGeo, strutGeo, headGeo, tailMat, tailGeo, exhaustGeo);

  const tireGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.28, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.3, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hubMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const spokeGeo = new THREE.BoxGeometry(0.32, 0.07, 0.44);
  disposables.push(tireGeo, tireMat, hubGeo, hubMat, spokeGeo);

  const wheels: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, number]> = [
    [-0.95, 0.39, 1.1],
    [0.95, 0.39, 1.1],
    [-0.98, 0.39, -1.04],
    [0.98, 0.39, -1.04],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = createSculptedWheel(tireGeo, tireMat, hubGeo, hubMat, spokeGeo, glowMat);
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
