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
    const cyanSeamMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    disposables.push(cyanSeamMat);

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

    // Cartoon-accurate razor-thin electric cyan neon seam lines along hood, fenders & rear wing
    const hoodSeamGeo = new THREE.BoxGeometry(0.035, 0.03, 1.56);
    const hsL = new THREE.Mesh(hoodSeamGeo, cyanSeamMat);
    hsL.position.set(-0.56, 0.72, 0.72);
    hsL.rotation.x = 0.2;
    const hsR = new THREE.Mesh(hoodSeamGeo, cyanSeamMat);
    hsR.position.set(0.56, 0.72, 0.72);
    hsR.rotation.x = 0.2;
    const frontSeamGeo = new THREE.BoxGeometry(1.68, 0.03, 0.035);
    const frontSeam = new THREE.Mesh(frontSeamGeo, cyanSeamMat);
    frontSeam.position.set(0, 0.18, 1.94);
    const wingSeamGeo = new THREE.BoxGeometry(1.88, 0.025, 0.03);
    const wingSeam = new THREE.Mesh(wingSeamGeo, cyanSeamMat);
    wingSeam.position.set(0, 1.19, -1.41);

    bodyGroup.add(splitter, pL, pR, wing, hsL, hsR, frontSeam, wingSeam);
    disposables.push(splitterGeo, pylonGeo, wingGeo, hoodSeamGeo, frontSeamGeo, wingSeamGeo);
    return;
  }

  if (carId === 'avan') {
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.18 });
    const redNeonMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    disposables.push(silverMat, redNeonMat);

    // White hexagonal lower chin bumper
    const maskGeo = new THREE.BoxGeometry(1.32, 0.22, 0.24);
    const mask = new THREE.Mesh(maskGeo, secondaryMat);
    mask.position.set(0, 0.26, 1.86);

    // Silver V-shaped hood crest emblem
    const vArmGeo = new THREE.BoxGeometry(0.24, 0.05, 0.08);
    const vL = new THREE.Mesh(vArmGeo, silverMat);
    vL.position.set(-0.11, 0.68, 1.48);
    vL.rotation.set(0.24, 0.32, -0.25);
    const vR = new THREE.Mesh(vArmGeo, silverMat);
    vR.position.set(0.11, 0.68, 1.48);
    vR.rotation.set(0.24, -0.32, 0.25);

    // Razor-thin glowing red neon hood/fender/skirt trim lines
    const hoodNeonGeo = new THREE.BoxGeometry(0.035, 0.03, 1.48);
    const hnL = new THREE.Mesh(hoodNeonGeo, redNeonMat);
    hnL.position.set(-0.58, 0.7, 0.85);
    hnL.rotation.x = 0.2;
    const hnR = new THREE.Mesh(hoodNeonGeo, redNeonMat);
    hnR.position.set(0.58, 0.7, 0.85);
    hnR.rotation.x = 0.2;

    const sideSeamGeo = new THREE.BoxGeometry(0.03, 0.03, 2.2);
    const ssL = new THREE.Mesh(sideSeamGeo, redNeonMat);
    ssL.position.set(-0.96, 0.44, 0.05);
    const ssR = new THREE.Mesh(sideSeamGeo, redNeonMat);
    ssR.position.set(0.96, 0.44, 0.05);

    const frontNeonGeo = new THREE.BoxGeometry(1.74, 0.032, 0.04);
    const fn = new THREE.Mesh(frontNeonGeo, redNeonMat);
    fn.position.set(0, 0.17, 1.94);

    // Twin angular rear tail fins
    const hornGeo = new THREE.BoxGeometry(0.1, 0.46, 0.3);
    const hL = new THREE.Mesh(hornGeo, paintMat);
    hL.position.set(-0.62, 1.06, -1.36);
    hL.rotation.set(0.28, 0, -0.22);
    const hR = new THREE.Mesh(hornGeo, paintMat);
    hR.position.set(0.62, 1.06, -1.36);
    hR.rotation.set(0.28, 0, 0.22);

    const finTipGeo = new THREE.BoxGeometry(0.04, 0.36, 0.05);
    const ftL = new THREE.Mesh(finTipGeo, redNeonMat);
    ftL.position.set(-0.65, 1.1, -1.48);
    ftL.rotation.set(0.28, 0, -0.22);
    const ftR = new THREE.Mesh(finTipGeo, redNeonMat);
    ftR.position.set(0.65, 1.1, -1.48);
    ftR.rotation.set(0.28, 0, 0.22);

    bodyGroup.add(mask, vL, vR, hnL, hnR, ssL, ssR, fn, hL, hR, ftL, ftR);
    disposables.push(maskGeo, vArmGeo, hoodNeonGeo, sideSeamGeo, frontNeonGeo, hornGeo, finTipGeo);
    return;
  }

  // Blood: obsidian-black supercar with razor-thin crimson neon trim, silver winged bat-crest emblem & GT wing
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.82, roughness: 0.18 });
  const crimsonBarMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  disposables.push(silverMat, crimsonBarMat);

  const neonGeo = new THREE.BoxGeometry(0.036, 0.03, 1.65);
  const nL = new THREE.Mesh(neonGeo, crimsonBarMat);
  nL.position.set(-0.54, 0.72, 0.68);
  nL.rotation.x = 0.22;
  const nR = new THREE.Mesh(neonGeo, crimsonBarMat);
  nR.position.set(0.54, 0.72, 0.68);
  nR.rotation.x = 0.22;

  const sideSeamGeo = new THREE.BoxGeometry(0.03, 0.03, 2.24);
  const ssL = new THREE.Mesh(sideSeamGeo, crimsonBarMat);
  ssL.position.set(-0.96, 0.44, 0.04);
  const ssR = new THREE.Mesh(sideSeamGeo, crimsonBarMat);
  ssR.position.set(0.96, 0.44, 0.04);

  // Silver winged bat-crest emblem on front hood
  const crestCenterGeo = new THREE.BoxGeometry(0.14, 0.06, 0.14);
  const crestCenter = new THREE.Mesh(crestCenterGeo, silverMat);
  crestCenter.position.set(0, 0.67, 1.54);
  const wingBladeGeo = new THREE.BoxGeometry(0.26, 0.05, 0.1);
  const wbL = new THREE.Mesh(wingBladeGeo, silverMat);
  wbL.position.set(-0.18, 0.71, 1.48);
  wbL.rotation.set(0.18, 0.28, 0.28);
  const wbR = new THREE.Mesh(wingBladeGeo, silverMat);
  wbR.position.set(0.18, 0.71, 1.48);
  wbR.rotation.set(0.18, -0.28, -0.28);

  // Horizontal glowing crimson light bar above silver trapezoidal chin
  const lightBarGeo = new THREE.BoxGeometry(0.56, 0.04, 0.06);
  const lightBar = new THREE.Mesh(lightBarGeo, crimsonBarMat);
  lightBar.position.set(0, 0.44, 1.88);

  const chinGeo = new THREE.BoxGeometry(1.36, 0.18, 0.24);
  const chin = new THREE.Mesh(chinGeo, secondaryMat);
  chin.position.set(0, 0.24, 1.86);

  // Tall black GT rear wing with red wingtips
  const pylonGeo = new THREE.BoxGeometry(0.09, 0.44, 0.3);
  const pL = new THREE.Mesh(pylonGeo, darkTrimMat);
  pL.position.set(-0.56, 0.92, -1.48);
  const pR = new THREE.Mesh(pylonGeo, darkTrimMat);
  pR.position.set(0.56, 0.92, -1.48);
  const wingGeo = new THREE.BoxGeometry(1.88, 0.08, 0.34);
  const wing = new THREE.Mesh(wingGeo, darkTrimMat);
  wing.position.set(0, 1.15, -1.56);
  const tipGeo = new THREE.BoxGeometry(0.05, 0.18, 0.36);
  const tL = new THREE.Mesh(tipGeo, crimsonBarMat);
  tL.position.set(-0.95, 1.15, -1.56);
  const tR = new THREE.Mesh(tipGeo, crimsonBarMat);
  tR.position.set(0.95, 1.15, -1.56);

  bodyGroup.add(nL, nR, ssL, ssR, crestCenter, wbL, wbR, lightBar, chin, pL, pR, wing, tL, tR);
  disposables.push(neonGeo, sideSeamGeo, crestCenterGeo, wingBladeGeo, lightBarGeo, chinGeo, pylonGeo, wingGeo, tipGeo);
}
