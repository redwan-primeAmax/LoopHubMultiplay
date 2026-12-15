import * as THREE from 'three';
import { WatchCarId } from './types';

export function attachCarLiveryAndAero(
  carId: WatchCarId,
  bodyGroup: THREE.Group,
  paintMat: THREE.Material,
  secondaryMat: THREE.Material,
  darkTrimMat: THREE.Material,
  glowMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): void {
  if (carId === 'bluewill') {
    const splitterGeo = new THREE.BoxGeometry(1.56, 0.14, 0.26);
    const splitter = new THREE.Mesh(splitterGeo, secondaryMat);
    splitter.position.set(0, 0.24, 1.84);
    const pylonGeo = new THREE.BoxGeometry(0.1, 0.42, 0.26);
    const pL = new THREE.Mesh(pylonGeo, paintMat);
    pL.position.set(-0.56, 0.94, -1.48);
    const pR = new THREE.Mesh(pylonGeo, paintMat);
    pR.position.set(0.56, 0.94, -1.48);
    const wingGeo = new THREE.BoxGeometry(1.86, 0.08, 0.34);
    const wing = new THREE.Mesh(wingGeo, paintMat);
    wing.position.set(0, 1.15, -1.56);
    bodyGroup.add(splitter, pL, pR, wing);
    disposables.push(splitterGeo, pylonGeo, wingGeo);
    return;
  }

  if (carId === 'avan') {
    const maskGeo = new THREE.BoxGeometry(1.48, 0.18, 0.22);
    const mask = new THREE.Mesh(maskGeo, secondaryMat);
    mask.position.set(0, 0.26, 1.85);
    const hornGeo = new THREE.BoxGeometry(0.1, 0.44, 0.28);
    const hL = new THREE.Mesh(hornGeo, paintMat);
    hL.position.set(-0.58, 1.06, -1.32);
    hL.rotation.set(0.25, 0, -0.18);
    const hR = new THREE.Mesh(hornGeo, paintMat);
    hR.position.set(0.58, 1.06, -1.32);
    hR.rotation.set(0.25, 0, 0.18);
    bodyGroup.add(mask, hL, hR);
    disposables.push(maskGeo, hornGeo);
    return;
  }

  // Blood: glowing crimson neon trim lines across hood & sides + silver bumper + black GT wing
  const neonGeo = new THREE.BoxGeometry(0.06, 0.05, 1.65);
  const nL = new THREE.Mesh(neonGeo, glowMat);
  nL.position.set(-0.52, 0.72, 0.65);
  nL.rotation.x = 0.22;
  const nR = new THREE.Mesh(neonGeo, glowMat);
  nR.position.set(0.52, 0.72, 0.65);
  nR.rotation.x = 0.22;
  const chinGeo = new THREE.BoxGeometry(1.46, 0.16, 0.22);
  const chin = new THREE.Mesh(chinGeo, secondaryMat);
  chin.position.set(0, 0.24, 1.86);
  const pylonGeo = new THREE.BoxGeometry(0.09, 0.42, 0.3);
  const pL = new THREE.Mesh(pylonGeo, darkTrimMat);
  pL.position.set(-0.56, 0.92, -1.48);
  const pR = new THREE.Mesh(pylonGeo, darkTrimMat);
  pR.position.set(0.56, 0.92, -1.48);
  const wingGeo = new THREE.BoxGeometry(1.86, 0.08, 0.34);
  const wing = new THREE.Mesh(wingGeo, darkTrimMat);
  wing.position.set(0, 1.15, -1.56);
  bodyGroup.add(nL, nR, chin, pL, pR, wing);
  disposables.push(neonGeo, chinGeo, pylonGeo, wingGeo);
}
