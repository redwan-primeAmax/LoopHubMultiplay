import * as THREE from 'three';
import { WatchCarId } from './types';

export interface CarWeaponsRig {
  carId: WatchCarId;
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
}

export function attachCarWeapons(
  bodyGroup: THREE.Group,
  glowColor: number,
  glowMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  carId: WatchCarId = 'bluewill'
): CarWeaponsRig {
  const gunMetalMat = new THREE.MeshPhongMaterial({ color: 0x1e293b, specular: 0xcbd5e1, shininess: 95 });
  const chromeMat = new THREE.MeshPhongMaterial({ color: 0x94a3b8, specular: 0xffffff, shininess: 120 });
  const doorMat = new THREE.MeshPhongMaterial({ color: glowColor, specular: 0xffffff, shininess: 80 });
  const bayHousingGeo = new THREE.BoxGeometry(0.26, 0.26, 0.88);
  const doorGeo = new THREE.BoxGeometry(0.06, 0.34, 0.96);
  const barrelGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.92, 12);
  barrelGeo.rotateX(Math.PI / 2);
  const chargeRingGeo = new THREE.TorusGeometry(0.14, 0.032, 8, 18);
  const orbGeo = new THREE.SphereGeometry(0.2, 12, 10);
  const baseOrbMat = new THREE.MeshBasicMaterial({
    color: carId === 'avan' ? 0xfdba74 : carId === 'blood' ? 0xf87171 : 0xe0f2fe,
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  disposables.push(gunMetalMat, chromeMat, doorMat, bayHousingGeo, doorGeo, barrelGeo, chargeRingGeo, orbGeo, baseOrbMat);

  // Hinged Side Doors + Telescoping Dual Barrels (Blue Pulse / Laser)
  const buildSideBay = (side: -1 | 1) => {
    const doorPivot = new THREE.Group();
    doorPivot.position.set(side * 0.88, 0.48, carId === 'avan' ? 0.25 : -0.05);
    const door = new THREE.Mesh(doorGeo, doorMat);
    door.position.set(0, 0, -0.35);
    doorPivot.add(door);
    bodyGroup.add(doorPivot);

    const bay = new THREE.Group();
    const housing = new THREE.Mesh(bayHousingGeo, gunMetalMat);
    const barrelTop = new THREE.Mesh(barrelGeo, chromeMat);
    barrelTop.position.set(side * 0.05, 0.07, 0.46);
    const barrelBot = new THREE.Mesh(barrelGeo, gunMetalMat);
    barrelBot.position.set(side * 0.05, -0.06, 0.42);
    const ring = new THREE.Mesh(chargeRingGeo, glowMat);
    ring.position.set(side * 0.05, 0.02, 0.86);
    const orb = new THREE.Mesh(orbGeo, baseOrbMat.clone());
    disposables.push(orb.material);
    orb.position.set(side * 0.05, 0.02, 0.94);
    bay.add(housing, barrelTop, barrelBot, ring, orb);
    bay.position.set(side * 0.68, 0.48, carId === 'avan' ? 0.25 : -0.32);
    bodyGroup.add(bay);
    return { bay, doorPivot, orb };
  };

  const left = buildSideBay(-1);
  const right = buildSideBay(1);

  // Cartoon-Exact Twin-Cannon Roof Blue Buster Railgun (with 0->100% Sequential Coils)
  const roofRailgunPod = new THREE.Group();
  const podBaseGeo = new THREE.BoxGeometry(0.68, 0.2, 0.82);
  const podBase = new THREE.Mesh(podBaseGeo, gunMetalMat);
  const railBarGeo = new THREE.BoxGeometry(0.05, 0.05, 1.38);
  const railBarrelGeo = new THREE.CylinderGeometry(0.075, 0.095, 1.42, 12);
  railBarrelGeo.rotateX(Math.PI / 2);
  const coilGeo = new THREE.TorusGeometry(0.125, 0.03, 8, 16);
  disposables.push(podBaseGeo, railBarGeo, railBarrelGeo, coilGeo);
  roofRailgunPod.add(podBase);

  const railgunCoils: THREE.Mesh[] = [];
  const railgunMuzzleOrbs: THREE.Mesh[] = [];

  if (carId === 'bluewill') {
    for (const ox of [-0.22, 0.22]) {
      const barrel = new THREE.Mesh(railBarrelGeo, chromeMat);
      barrel.position.set(ox, 0.14, 0.62);
      const topRail = new THREE.Mesh(railBarGeo, doorMat);
      topRail.position.set(ox, 0.24, 0.62);
      const botRail = new THREE.Mesh(railBarGeo, gunMetalMat);
      botRail.position.set(ox, 0.04, 0.62);
      roofRailgunPod.add(barrel, topRail, botRail);

      // 3 sequential charge coils from back (z=0.22) to front (z=1.12)
      for (const cz of [0.22, 0.67, 1.12]) {
        const cMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false,
        });
        disposables.push(cMat);
        const coil = new THREE.Mesh(coilGeo, cMat);
        coil.position.set(ox, 0.14, cz);
        roofRailgunPod.add(coil);
        railgunCoils.push(coil);
      }

      const mOrb = new THREE.Mesh(orbGeo, baseOrbMat.clone());
      disposables.push(mOrb.material);
      mOrb.position.set(ox, 0.14, 1.38);
      roofRailgunPod.add(mOrb);
      railgunMuzzleOrbs.push(mOrb);
    }
    roofRailgunPod.position.set(0, 0.62, -0.52);
  } else if (carId === 'blood') {
    for (const ox of [-0.22, 0, 0.22]) {
      const b = new THREE.Mesh(railBarrelGeo, glowMat);
      b.position.set(ox, ox === 0 ? 0.16 : 0.06, 0.56);
      roofRailgunPod.add(b);
    }
    roofRailgunPod.position.set(0, 0.72, -0.58);
  } else {
    const centerBarrel = new THREE.Mesh(railBarrelGeo, glowMat);
    centerBarrel.scale.set(1.4, 1.4, 0.9);
    centerBarrel.position.set(0, 0.08, 0.52);
    roofRailgunPod.add(centerBarrel);
    roofRailgunPod.position.set(0, 0.62, 0.85);
  }
  bodyGroup.add(roofRailgunPod);

  // Rear 6-Cell Blue Rain Trunk Hatch & Missile Pod
  const trunkHatchPivot = new THREE.Group();
  trunkHatchPivot.position.set(0, 0.72, -1.25);
  const hatchGeo = new THREE.BoxGeometry(0.86, 0.06, 0.62);
  const hatchMesh = new THREE.Mesh(hatchGeo, doorMat);
  hatchMesh.position.set(0, 0, -0.31);
  trunkHatchPivot.add(hatchMesh);
  bodyGroup.add(trunkHatchPivot);

  const trunkPod = new THREE.Group();
  const podBoxGeo = new THREE.BoxGeometry(0.76, 0.24, 0.44);
  const cellGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.28, 10);
  trunkPod.add(new THREE.Mesh(podBoxGeo, gunMetalMat));
  for (const cx of [-0.24, 0, 0.24]) {
    for (const cz of [-0.1, 0.1]) {
      const cell = new THREE.Mesh(cellGeo, glowMat);
      cell.position.set(cx, 0.08, cz);
      trunkPod.add(cell);
    }
  }
  trunkPod.position.set(0, 0.52, -1.52);
  trunkPod.rotation.x = -0.35;
  bodyGroup.add(trunkPod);
  disposables.push(hatchGeo, podBoxGeo, cellGeo);

  // Blood's 4 telescoping wheel drills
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
  const flameGeo = new THREE.ConeGeometry(0.18, 1.25, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending });
  disposables.push(flameGeo, flameMat);
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.38, 0.34, -2.28);
  flameL.visible = false;
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.38, 0.34, -2.28);
  flameR.visible = false;
  bodyGroup.add(flameL, flameR);

  // Power Coin Rush Aura + Shield Dome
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

  const shieldGeo = new THREE.SphereGeometry(2.35, 18, 14);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: glowColor, transparent: true, opacity: 0.28, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const shieldDome = new THREE.Mesh(shieldGeo, shieldMat);
  shieldDome.scale.set(0.95, 0.72, 1.15);
  shieldDome.position.y = 0.55;
  shieldDome.visible = false;
  bodyGroup.add(shieldDome);
  disposables.push(auraRingGeo, auraRingMat, auraGoldMat, shieldGeo, shieldMat);

  return {
    carId, leftBay: left.bay, rightBay: right.bay,
    leftDoorPivot: left.doorPivot, rightDoorPivot: right.doorPivot,
    roofRailgunPod, railgunCoils, railgunMuzzleOrbs,
    trunkHatchPivot, trunkPod,
    leftChargeOrb: left.orb, rightChargeOrb: right.orb,
    boosterFlames: [flameL, flameR], dragonAura, shieldDome, drills,
  };
}
