import * as THREE from 'three';
import { WatchCarId, WatchCarState } from './types';
import {
  BlueBusterRailgunRig,
  createBlueBusterRailgun,
  updateBlueBusterRailgun,
} from './weapons/blueBusterRailgunMesh';
import {
  BluePulseBayRig,
  createBluePulseBays,
  updateBluePulseBays,
} from './weapons/bluePulseBayMesh';
import {
  BlueRainPodRig,
  createBlueRainPod,
  updateBlueRainPod,
} from './weapons/blueRainPodMesh';
import {
  createSpinDefenseRig,
  SpinDefenseRig,
  updateSpinDefenseRig,
} from './weapons/lightningSpinDefenseFx';
import {
  createWindDragonRig,
  updateWindDragonRig,
  WindDragonRig,
} from './weapons/windBoosterDragonFx';

export interface CarWeaponsRig {
  carId: WatchCarId;
  railgun: BlueBusterRailgunRig;
  pulseBays: BluePulseBayRig;
  rainPod: BlueRainPodRig;
  spinDefense: SpinDefenseRig;
  windDragon: WindDragonRig;
  drills: THREE.Mesh[];
}

export function attachCarWeapons(
  bodyGroup: THREE.Group,
  glowColor: number,
  glowMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  carId: WatchCarId = 'bluewill'
): CarWeaponsRig {
  const railgun = createBlueBusterRailgun(bodyGroup, disposables);
  const pulseBays = createBluePulseBays(bodyGroup, disposables);
  const rainPod = createBlueRainPod(bodyGroup, disposables);
  const spinDefense = createSpinDefenseRig(bodyGroup, glowColor, disposables);
  const windDragon = createWindDragonRig(bodyGroup, glowColor, disposables);

  // Blood's 4 telescoping wheel drills (positioned outside 2.37m chassis)
  const drills: THREE.Mesh[] = [];
  if (carId === 'blood') {
    const drillGeo = new THREE.ConeGeometry(0.18, 0.62, 8);
    drillGeo.rotateZ(Math.PI / 2);
    disposables.push(drillGeo);
    for (const [sx, sz] of [[-1, 1.15], [1, 1.15], [-1, -1.15], [1, -1.15]] as const) {
      const d = new THREE.Mesh(drillGeo, glowMat);
      d.position.set(sx * 1.18, 0.42, sz);
      d.rotation.z = sx > 0 ? 0 : Math.PI;
      bodyGroup.add(d);
      drills.push(d);
    }
  }

  return {
    carId,
    railgun,
    pulseBays,
    rainPod,
    spinDefense,
    windDragon,
    drills,
  };
}

export function updateCarWeaponsRig(
  rig: CarWeaponsRig,
  car: WatchCarState,
  dt: number
): void {
  const railgunOpen = Math.max(car.bayOpen, car.railgunCharge > 0 ? 1 : 0, car.railgunFireTimer > 0 ? 1 : 0);
  updateBlueBusterRailgun(rig.railgun, railgunOpen, car.railgunCharge, car.railgunFireTimer, dt);

  const pulseFlash = car.sideBayHoldTimer > 0.45 ? (car.sideBayHoldTimer - 0.45) / 0.2 : 0;
  updateBluePulseBays(rig.pulseBays, car.sideBayOpen, pulseFlash);
  updateBlueRainPod(rig.rainPod, car.trunkOpen);

  updateSpinDefenseRig(rig.spinDefense, car.shieldTimer > 0, dt);

  const boosting = car.boostTimer > 0 || car.dragonTimer > 0;
  updateWindDragonRig(rig.windDragon, boosting, car.dragonTimer > 0, dt);

  for (let i = 0; i < rig.drills.length; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const extend = car.cooldowns.laser > 0.6 || car.boostTimer > 0 ? 0.42 : 0;
    rig.drills[i].position.x = side * (1.18 + extend);
    rig.drills[i].rotation.x += dt * 20;
  }
}
