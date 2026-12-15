import * as THREE from 'three';
import { WatchCarId } from './types';

export interface CarWeaponsRig {
  carId: WatchCarId;
  leftBay: THREE.Group;
  rightBay: THREE.Group;
  roofRailgunPod: THREE.Group;
  leftChargeOrb: THREE.Mesh;
  rightChargeOrb: THREE.Mesh;
  boosterFlames: THREE.Mesh[];
  dragonAura: THREE.Group;
  shieldDome: THREE.Mesh;
  drills: THREE.Mesh[];
}

export function attachCarWeapons(
  bodyGroup: THREE.Group,
  glowColor: number,
  glowMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  carId: WatchCarId = 'bluewill'
): CarWeaponsRig {
  const gunMetalMat = new THREE.MeshPhongMaterial({ color: 0x1e293b, specular: 0x94a3b8, shininess: 80 });
  const doorMat = new THREE.MeshPhongMaterial({ color: glowColor, specular: 0xffffff, shininess: 70 });
  const bayHousingGeo = new THREE.BoxGeometry(0.28, 0.28, 0.85);
  const doorGeo = new THREE.BoxGeometry(0.06, 0.34, 0.92);
  const barrelGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.78, 12);
  barrelGeo.rotateX(Math.PI / 2);
  const chargeRingGeo = new THREE.TorusGeometry(0.18, 0.035, 8, 18);
  const orbGeo = new THREE.SphereGeometry(0.22, 12, 10);
  const baseOrbMat = new THREE.MeshBasicMaterial({
    color: carId === 'avan' ? 0xfdba74 : carId === 'blood' ? 0xf87171 : 0xe0f2fe,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(gunMetalMat, doorMat, bayHousingGeo, doorGeo, barrelGeo, chargeRingGeo, orbGeo, baseOrbMat);

  const buildWeaponBay = (side: -1 | 1) => {
    const bay = new THREE.Group();
    const housing = new THREE.Mesh(bayHousingGeo, gunMetalMat);
    const door = new THREE.Mesh(doorGeo, doorMat);
    door.position.set(side * 0.16, 0.02, 0);
    const barrel = new THREE.Mesh(barrelGeo, gunMetalMat);
    barrel.position.set(side * 0.04, 0.02, 0.42);
    const ring = new THREE.Mesh(chargeRingGeo, glowMat);
    ring.position.set(side * 0.04, 0.02, 0.76);
    const orb = new THREE.Mesh(orbGeo, baseOrbMat.clone());
    disposables.push(orb.material);
    orb.position.set(side * 0.04, 0.02, 0.84);
    bay.add(housing, door, barrel, ring, orb);
    bay.position.set(side * 0.74, 0.5, carId === 'avan' ? 0.25 : -0.35);
    bodyGroup.add(bay);
    return { bay, orb };
  };

  const left = buildWeaponBay(-1);
  const right = buildWeaponBay(1);

  // Car-specific roof/hood heavy weapon pod
  const roofRailgunPod = new THREE.Group();
  const podBaseGeo = new THREE.BoxGeometry(0.62, 0.22, 0.72);
  const podBase = new THREE.Mesh(podBaseGeo, gunMetalMat);
  const podHatchGeo = new THREE.BoxGeometry(0.66, 0.06, 0.76);
  const podHatch = new THREE.Mesh(podHatchGeo, doorMat);
  podHatch.position.set(0, 0.14, -0.05);
  podHatch.rotation.x = 0.25;
  roofRailgunPod.add(podBase, podHatch);

  if (carId === 'blood') {
    // 3-prong Dark Glow cannon
    for (const ox of [-0.22, 0, 0.22]) {
      const b = new THREE.Mesh(barrelGeo, glowMat);
      b.position.set(ox, ox === 0 ? 0.12 : 0.03, 0.48);
      roofRailgunPod.add(b);
    }
    roofRailgunPod.position.set(0, 0.78, -0.58);
  } else if (carId === 'avan') {
    // Hood of the Fireball front-deck cannon
    const centerBarrel = new THREE.Mesh(barrelGeo, glowMat);
    centerBarrel.scale.set(1.4, 1.4, 1.0);
    centerBarrel.position.set(0, 0.05, 0.46);
    roofRailgunPod.add(centerBarrel);
    roofRailgunPod.position.set(0, 0.62, 0.85);
  } else {
    // Bluewill twin-barrel Buster Railgun
    for (const ox of [-0.17, 0.17]) {
      const b = new THREE.Mesh(barrelGeo, glowMat);
      b.position.set(ox, 0.04, 0.44);
      roofRailgunPod.add(b);
    }
    roofRailgunPod.position.set(0, 0.78, -0.68);
  }
  bodyGroup.add(roofRailgunPod);
  disposables.push(podBaseGeo, podHatchGeo);

  // Blood's 4 telescoping Phantom Screw wheel drills
  const drills: THREE.Mesh[] = [];
  if (carId === 'blood') {
    const drillGeo = new THREE.ConeGeometry(0.14, 0.48, 8);
    drillGeo.rotateZ(Math.PI / 2);
    disposables.push(drillGeo);
    for (const [sx, sz] of [[-1, 1.1], [1, 1.1], [-1, -1.1], [1, -1.1]] as const) {
      const d = new THREE.Mesh(drillGeo, glowMat);
      d.position.set(sx * 0.88, 0.34, sz);
      d.rotation.z = sx > 0 ? 0 : Math.PI;
      bodyGroup.add(d);
      drills.push(d);
    }
  }

  // Twin rear Booster flames
  const flameGeo = new THREE.ConeGeometry(0.18, 1.15, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(flameGeo, flameMat);
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.38, 0.34, -2.28);
  flameL.visible = false;
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.38, 0.34, -2.28);
  flameR.visible = false;
  bodyGroup.add(flameL, flameR);

  // Power Coin Rush Aura
  const dragonAura = new THREE.Group();
  const auraRingGeo = new THREE.TorusGeometry(2.08, 0.11, 10, 28);
  const auraRingMat = new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending });
  const auraGoldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending });
  const ring1 = new THREE.Mesh(auraRingGeo, auraRingMat);
  ring1.rotation.x = Math.PI / 2.4;
  const ring2 = new THREE.Mesh(auraRingGeo, auraGoldMat);
  ring2.rotation.y = Math.PI / 3;
  dragonAura.add(ring1, ring2);
  dragonAura.position.y = 0.65;
  dragonAura.visible = false;
  bodyGroup.add(dragonAura);
  disposables.push(auraRingGeo, auraRingMat, auraGoldMat);

  const shieldGeo = new THREE.SphereGeometry(2.35, 18, 14);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.28,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldDome = new THREE.Mesh(shieldGeo, shieldMat);
  shieldDome.scale.set(0.95, 0.72, 1.15);
  shieldDome.position.y = 0.55;
  shieldDome.visible = false;
  bodyGroup.add(shieldDome);
  disposables.push(shieldGeo, shieldMat);

  return {
    carId,
    leftBay: left.bay,
    rightBay: right.bay,
    roofRailgunPod,
    leftChargeOrb: left.orb,
    rightChargeOrb: right.orb,
    boosterFlames: [flameL, flameR],
    dragonAura,
    shieldDome,
    drills,
  };
}
