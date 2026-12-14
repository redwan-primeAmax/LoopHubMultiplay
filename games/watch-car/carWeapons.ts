import * as THREE from 'three';

export interface CarWeaponsRig {
  leftBay: THREE.Group;
  rightBay: THREE.Group;
  roofRailgunPod: THREE.Group;
  leftChargeOrb: THREE.Mesh;
  rightChargeOrb: THREE.Mesh;
  boosterFlames: THREE.Mesh[];
  dragonAura: THREE.Group;
}

export function attachCarWeapons(
  bodyGroup: THREE.Group,
  glowColor: number,
  glowMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): CarWeaponsRig {
  const bayGeo = new THREE.BoxGeometry(0.34, 0.26, 0.92);
  const bayMat = new THREE.MeshPhongMaterial({ color: 0x1e293b, shininess: 60 });
  const barrelGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.76, 10);
  barrelGeo.rotateX(Math.PI / 2);
  const orbGeo = new THREE.SphereGeometry(0.2, 12, 10);
  const baseOrbMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(bayGeo, bayMat, barrelGeo, orbGeo, baseOrbMat);

  const buildWeaponBay = (side: -1 | 1) => {
    const bay = new THREE.Group();
    const housing = new THREE.Mesh(bayGeo, bayMat);
    const barrel = new THREE.Mesh(barrelGeo, glowMat);
    barrel.position.set(side * 0.08, 0.02, 0.38);
    const orb = new THREE.Mesh(orbGeo, baseOrbMat.clone());
    disposables.push(orb.material);
    orb.position.set(side * 0.08, 0.02, 0.8);
    bay.add(housing, barrel, orb);
    bay.position.set(side * 0.72, 0.52, -0.15);
    bodyGroup.add(bay);
    return { bay, orb };
  };

  const left = buildWeaponBay(-1);
  const right = buildWeaponBay(1);

  const roofRailgunPod = new THREE.Group();
  const podBaseGeo = new THREE.BoxGeometry(0.54, 0.2, 0.68);
  const podBase = new THREE.Mesh(podBaseGeo, bayMat);
  const podBarrelL = new THREE.Mesh(barrelGeo, glowMat);
  podBarrelL.position.set(-0.16, 0.04, 0.44);
  const podBarrelR = new THREE.Mesh(barrelGeo, glowMat);
  podBarrelR.position.set(0.16, 0.04, 0.44);
  roofRailgunPod.add(podBase, podBarrelL, podBarrelR);
  roofRailgunPod.position.set(0, 0.94, -0.15);
  bodyGroup.add(roofRailgunPod);
  disposables.push(podBaseGeo);

  const flameGeo = new THREE.ConeGeometry(0.18, 1.05, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(flameGeo, flameMat);

  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.36, 0.34, -2.22);
  flameL.visible = false;
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.36, 0.34, -2.22);
  flameR.visible = false;
  bodyGroup.add(flameL, flameR);

  const dragonAura = new THREE.Group();
  const auraRingGeo = new THREE.TorusGeometry(2.05, 0.11, 10, 28);
  const auraRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
  });
  const auraGoldMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
  });
  const ring1 = new THREE.Mesh(auraRingGeo, auraRingMat);
  ring1.rotation.x = Math.PI / 2.4;
  const ring2 = new THREE.Mesh(auraRingGeo, auraGoldMat);
  ring2.rotation.y = Math.PI / 3;
  dragonAura.add(ring1, ring2);
  dragonAura.position.y = 0.65;
  dragonAura.visible = false;
  bodyGroup.add(dragonAura);
  disposables.push(auraRingGeo, auraRingMat, auraGoldMat);

  return {
    leftBay: left.bay,
    rightBay: right.bay,
    roofRailgunPod,
    leftChargeOrb: left.orb,
    rightChargeOrb: right.orb,
    boosterFlames: [flameL, flameR],
    dragonAura,
  };
}
