import * as THREE from 'three';
import { WatchCarId } from './types';

export function attachCarLiveryAndAero(
  carId: WatchCarId,
  bodyGroup: THREE.Group,
  paintMat: THREE.Material,
  secondaryMat: THREE.Material,
  darkTrimMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): void {
  if (carId === 'bluewill') {
    const stripeGeo = new THREE.BoxGeometry(0.16, 0.04, 2.25);
    const sL = new THREE.Mesh(stripeGeo, secondaryMat);
    sL.position.set(-0.24, 0.74, 0.46);
    sL.rotation.x = 0.22;
    const sR = new THREE.Mesh(stripeGeo, secondaryMat);
    sR.position.set(0.24, 0.74, 0.46);
    sR.rotation.x = 0.22;
    const splitterGeo = new THREE.BoxGeometry(1.56, 0.14, 0.26);
    const splitter = new THREE.Mesh(splitterGeo, secondaryMat);
    splitter.position.set(0, 0.24, 1.84);
    const diffuserGeo = new THREE.BoxGeometry(1.32, 0.2, 0.14);
    const diffuser = new THREE.Mesh(diffuserGeo, secondaryMat);
    diffuser.position.set(0, 0.34, -1.88);

    const finGeo = new THREE.BoxGeometry(0.11, 0.38, 0.92);
    const finL = new THREE.Mesh(finGeo, paintMat);
    finL.position.set(-0.66, 0.92, -1.28);
    finL.rotation.set(0.32, 0, -0.18);
    const finR = new THREE.Mesh(finGeo, paintMat);
    finR.position.set(0.66, 0.92, -1.28);
    finR.rotation.set(0.32, 0, 0.18);
    const earGeo = new THREE.BoxGeometry(0.34, 0.08, 0.28);
    const earL = new THREE.Mesh(earGeo, secondaryMat);
    earL.position.set(-0.56, 1.08, -1.56);
    earL.rotation.z = -0.14;
    const earR = new THREE.Mesh(earGeo, secondaryMat);
    earR.position.set(0.56, 1.08, -1.56);
    earR.rotation.z = 0.14;

    bodyGroup.add(sL, sR, splitter, diffuser, finL, finR, earL, earR);
    disposables.push(stripeGeo, splitterGeo, diffuserGeo, finGeo, earGeo);
    return;
  }

  if (carId === 'avan') {
    const scoopGeo = new THREE.BoxGeometry(0.68, 0.1, 1.05);
    const scoop = new THREE.Mesh(scoopGeo, darkTrimMat);
    scoop.position.set(0, 0.72, 0.96);
    scoop.rotation.x = 0.2;
    const flameGeo = new THREE.BoxGeometry(0.08, 0.12, 1.55);
    const fL = new THREE.Mesh(flameGeo, secondaryMat);
    fL.position.set(-0.88, 0.46, 0);
    const fR = new THREE.Mesh(flameGeo, secondaryMat);
    fR.position.set(0.88, 0.46, 0);
    const pylonGeo = new THREE.BoxGeometry(0.09, 0.42, 0.3);
    const pL = new THREE.Mesh(pylonGeo, darkTrimMat);
    pL.position.set(-0.56, 0.92, -1.48);
    const pR = new THREE.Mesh(pylonGeo, darkTrimMat);
    pR.position.set(0.56, 0.92, -1.48);
    const wingGeo = new THREE.BoxGeometry(1.86, 0.08, 0.34);
    const wing = new THREE.Mesh(wingGeo, darkTrimMat);
    wing.position.set(0, 1.15, -1.56);
    wing.rotation.x = 0.12;
    bodyGroup.add(scoop, fL, fR, pL, pR, wing);
    disposables.push(scoopGeo, flameGeo, pylonGeo, wingGeo);
    return;
  }

  const bullGeo = new THREE.BoxGeometry(1.58, 0.24, 0.24);
  const bull = new THREE.Mesh(bullGeo, secondaryMat);
  bull.position.set(0, 0.34, 1.86);
  const rackGeo = new THREE.BoxGeometry(1.18, 0.14, 0.85);
  const rack = new THREE.Mesh(rackGeo, secondaryMat);
  rack.position.set(0, 1.32, -0.55);
  bodyGroup.add(bull, rack);
  disposables.push(bullGeo, rackGeo);
}
