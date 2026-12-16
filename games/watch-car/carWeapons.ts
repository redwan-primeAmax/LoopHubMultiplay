import * as THREE from 'three';
import { attachWeaponGlbModel } from './carGlbLoader';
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

interface GlbAnimController {
  mixer: THREE.AnimationMixer;
  deploy: THREE.AnimationAction | null;
  fire: THREE.AnimationAction | null;
  charge: THREE.AnimationAction | null;
  spin: THREE.AnimationAction | null;
  wasVisible: boolean;
  wasCharging: boolean;
  wasFiring: boolean;
}

function bindGlbAnimations(instance: THREE.Group, list: GlbAnimController[]): void {
  const clips = (instance.userData.animations as THREE.AnimationClip[] | undefined) ?? [];
  if (clips.length === 0) return;
  const mixer = new THREE.AnimationMixer(instance);
  const findAction = (prefix: string, loop: THREE.AnimationActionLoopStyles, clamp = false) => {
    const clip = clips.find((c) => c.name.toLowerCase().startsWith(prefix));
    if (!clip) return null;
    const act = mixer.clipAction(clip);
    act.setLoop(loop, loop === THREE.LoopOnce ? 1 : Infinity);
    act.clampWhenFinished = clamp;
    return act;
  };
  list.push({
    mixer,
    deploy: findAction('deploy', THREE.LoopOnce, true),
    fire: findAction('fire', THREE.LoopOnce, false),
    charge: findAction('charge', THREE.LoopRepeat),
    spin: findAction('spin', THREE.LoopRepeat),
    wasVisible: false,
    wasCharging: false,
    wasFiring: false,
  });
}

function stepGlbAnim(
  ctrls: GlbAnimController[],
  visible: boolean,
  charging: boolean,
  firing: boolean,
  spinning: boolean,
  dt: number
): void {
  for (let i = 0; i < ctrls.length; i++) {
    const c = ctrls[i];
    if (visible && !c.wasVisible && c.deploy) {
      c.deploy.reset().play();
    }
    c.wasVisible = visible;

    if (c.charge) {
      if (charging && !c.wasCharging) c.charge.reset().play();
      else if (!charging && c.wasCharging) c.charge.stop();
    }
    c.wasCharging = charging;

    if (c.fire && firing && !c.wasFiring) {
      c.fire.reset().play();
    }
    c.wasFiring = firing;

    if (c.spin) {
      if (spinning && !c.spin.isRunning()) c.spin.reset().play();
      else if (!spinning && c.spin.isRunning()) c.spin.stop();
    }

    if (visible) c.mixer.update(dt);
  }
}

export interface CarWeaponsRig {
  carId: WatchCarId;
  railgun: BlueBusterRailgunRig;
  pulseBays: BluePulseBayRig;
  rainPod: BlueRainPodRig;
  spinDefense: SpinDefenseRig;
  windDragon: WindDragonRig;
  drills: THREE.Mesh[];
  glbPrimaryRoof: THREE.Group;
  glbSideLeft: THREE.Group;
  glbSideRight: THREE.Group;
  glbBoosterOrRing: THREE.Group;
  glbDomePod: THREE.Group;
  glbWheelDrillsL: THREE.Group;
  glbWheelDrillsR: THREE.Group;
  animRoof: GlbAnimController[];
  animSide: GlbAnimController[];
  animBooster: GlbAnimController[];
  animDome: GlbAnimController[];
  animDrills: GlbAnimController[];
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

  const glbPrimaryRoof = new THREE.Group();
  const glbSideLeft = new THREE.Group();
  const glbSideRight = new THREE.Group();
  const glbBoosterOrRing = new THREE.Group();
  const glbDomePod = new THREE.Group();
  const glbWheelDrillsL = new THREE.Group();
  const glbWheelDrillsR = new THREE.Group();

  glbPrimaryRoof.visible = false;
  glbSideLeft.visible = false;
  glbSideRight.visible = false;
  glbBoosterOrRing.visible = false;
  glbDomePod.visible = false;
  glbWheelDrillsL.visible = false;
  glbWheelDrillsR.visible = false;

  bodyGroup.add(
    glbPrimaryRoof,
    glbSideLeft,
    glbSideRight,
    glbBoosterOrRing,
    glbDomePod,
    glbWheelDrillsL,
    glbWheelDrillsR
  );

  const drills: THREE.Mesh[] = [];
  const animRoof: GlbAnimController[] = [];
  const animSide: GlbAnimController[] = [];
  const animBooster: GlbAnimController[] = [];
  const animDome: GlbAnimController[] = [];
  const animDrills: GlbAnimController[] = [];

  if (carId === 'bluewill') {
    attachWeaponGlbModel('blue_buster_railgun.glb', glbPrimaryRoof, 1.38, 0x38bdf8, 0x0ea5e9, 0.22, disposables, {
      anchorBottom: true,
      position: [0, 1.18, 0.02],
      onAttached: (inst) => bindGlbAnimations(inst, animRoof),
    });
    attachWeaponGlbModel('blue_pulse_gun.glb', glbSideLeft, 0.92, 0x38bdf8, 0x0284c7, 0.25, disposables, {
      rotation: [0, Math.PI, 0],
      onAttached: (inst) => bindGlbAnimations(inst, animSide),
    });
    attachWeaponGlbModel('blue_pulse_gun.glb', glbSideRight, 0.92, 0x38bdf8, 0x0284c7, 0.25, disposables, { onAttached: (inst) => bindGlbAnimations(inst, animSide) });
    attachWeaponGlbModel('bluewind_booster.glb', glbBoosterOrRing, 1.15, 0x38bdf8, 0x22d3ee, 0.28, disposables, {
      position: [0, 0.58, -1.78],
      onAttached: (inst) => bindGlbAnimations(inst, animBooster),
    });
    attachWeaponGlbModel('blue_electric_dome.glb', glbDomePod, 0.9, 0x38bdf8, 0x38bdf8, 0.35, disposables, {
      anchorBottom: true,
      position: [0, 1.12, -0.08],
      onAttached: (inst) => bindGlbAnimations(inst, animDome),
    });
  } else if (carId === 'avan') {
    attachWeaponGlbModel('avan_steel_cannon.glb', glbPrimaryRoof, 1.32, 0xf87171, 0xf97316, 0.24, disposables, {
      anchorBottom: true,
      position: [0, 1.16, 0.04],
      onAttached: (inst) => bindGlbAnimations(inst, animRoof),
    });
    attachWeaponGlbModel('avan_micro_missiles.glb', glbSideLeft, 0.98, 0xef4444, 0xfb923c, 0.22, disposables, { onAttached: (inst) => bindGlbAnimations(inst, animSide) });
    attachWeaponGlbModel('avan_micro_missiles.glb', glbSideRight, 0.98, 0xef4444, 0xfb923c, 0.22, disposables, { onAttached: (inst) => bindGlbAnimations(inst, animSide) });
    attachWeaponGlbModel('avan_fireball_cannon.glb', glbDomePod, 1.24, 0xef4444, 0xf97316, 0.3, disposables, {
      anchorBottom: true,
      position: [0.68, 0.84, 0.65],
      onAttached: (inst) => bindGlbAnimations(inst, animDome),
    });
    attachWeaponGlbModel('avan_fire_spin_ring.glb', glbBoosterOrRing, 2.75, 0xf97316, 0xfb923c, 0.42, disposables, {
      rotation: [Math.PI / 2, 0, 0],
      position: [0, 0.22, 0],
      onAttached: (inst) => bindGlbAnimations(inst, animBooster),
    });
  } else {
    // Blood
    attachWeaponGlbModel('blood_dark_glow.glb', glbPrimaryRoof, 1.35, 0x3f3f46, 0xef4444, 0.28, disposables, {
      anchorBottom: true,
      position: [0, 1.16, -0.04],
      onAttached: (inst) => bindGlbAnimations(inst, animRoof),
    });
    attachWeaponGlbModel('blood_hood_cannon.glb', glbDomePod, 1.2, 0x52525b, 0xef4444, 0.26, disposables, {
      anchorBottom: true,
      position: [0, 0.72, 1.05],
      onAttached: (inst) => bindGlbAnimations(inst, animDome),
    });
    attachWeaponGlbModel('blood_wheel_drills.glb', glbWheelDrillsL, 0.92, 0xef4444, 0xdc2626, 0.32, disposables, {
      rotation: [0, -Math.PI / 2, 0],
      onAttached: (inst) => bindGlbAnimations(inst, animDrills),
    });
    attachWeaponGlbModel('blood_wheel_drills.glb', glbWheelDrillsR, 0.92, 0xef4444, 0xdc2626, 0.32, disposables, {
      rotation: [0, Math.PI / 2, 0],
      onAttached: (inst) => bindGlbAnimations(inst, animDrills),
    });

    // Procedural fallback/accent drills for wheel hubs
    const drillGeo = new THREE.ConeGeometry(0.16, 0.56, 8);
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
    glbPrimaryRoof,
    glbSideLeft,
    glbSideRight,
    glbBoosterOrRing,
    glbDomePod,
    glbWheelDrillsL,
    glbWheelDrillsR,
    animRoof,
    animSide,
    animBooster,
    animDome,
    animDrills,
  };
}

export function updateCarWeaponsRig(
  rig: CarWeaponsRig,
  car: WatchCarState,
  dt: number
): void {
  const railgunOpen = Math.max(car.bayOpen, car.railgunCharge > 0 ? 1 : 0, car.railgunFireTimer > 0 ? 1 : 0, car.armedWeapon === 'railgun' ? 0.85 : 0);
  const pulseFlash = car.gunCharge > 0 && car.gunPhase === 'opening' ? car.gunCharge * 0.75 : car.sideBayHoldTimer > 0.45 ? (car.sideBayHoldTimer - 0.45) / 0.2 : 0;
  const boosting = car.boostTimer > 0 || car.dragonTimer > 0;

  if (rig.carId === 'bluewill') {
    updateBlueBusterRailgun(rig.railgun, railgunOpen, car.railgunCharge, car.railgunFireTimer, dt);
    updateBluePulseBays(rig.pulseBays, car.sideBayOpen, pulseFlash);
    updateBlueRainPod(rig.rainPod, car.trunkOpen);

    rig.glbPrimaryRoof.visible = railgunOpen > 0.08;
    if (rig.glbPrimaryRoof.visible) {
      const s = 0.4 + 0.6 * railgunOpen;
      rig.glbPrimaryRoof.scale.setScalar(s);
      rig.glbPrimaryRoof.position.z = car.railgunFireTimer > 0.25 ? -0.18 : 0;
    }

    const sideVis = car.sideBayOpen > 0.08 || car.lightningStreamActive || car.armedWeapon === 'pulse';
    rig.glbSideLeft.visible = sideVis;
    rig.glbSideRight.visible = sideVis;
    if (sideVis) {
      const recoil = pulseFlash > 0 ? -0.16 * pulseFlash : 0;
      rig.glbSideLeft.position.set(-1.12 - 0.35 * car.sideBayOpen, 0.7, 0.25 + recoil);
      rig.glbSideRight.position.set(1.12 + 0.35 * car.sideBayOpen, 0.7, 0.25 + recoil);
      rig.glbSideLeft.scale.setScalar(car.sideBayOpen);
      rig.glbSideRight.scale.setScalar(car.sideBayOpen);
    }

    rig.glbBoosterOrRing.visible = boosting;
    rig.glbDomePod.visible = car.shieldTimer > 0;
  } else if (rig.carId === 'avan') {
    updateBlueBusterRailgun(rig.railgun, 0, 0, 0, dt);
    updateBluePulseBays(rig.pulseBays, 0, 0);
    updateBlueRainPod(rig.rainPod, 0);

    const steelCannonActive = car.gunPhase !== 'closed' || car.cooldowns.laser > 0.45 || car.bayOpen > 0.1;
    rig.glbPrimaryRoof.visible = steelCannonActive;
    if (steelCannonActive) {
      const recoil = car.gunShotCooldown > 0.08 ? -0.22 : 0;
      rig.glbPrimaryRoof.position.z = recoil;
      rig.glbPrimaryRoof.scale.setScalar(Math.max(0.35, car.sideBayOpen || 1));
    }

    const missileActive = car.microMissilePodOpen || car.armedWeapon === 'pulse' || car.cooldowns.pulse > 2.0 || car.sideBayOpen > 0.1;
    rig.glbSideLeft.visible = missileActive;
    rig.glbSideRight.visible = missileActive;
    if (missileActive) {
      rig.glbSideLeft.position.set(-1.35, 0.72, 0.35);
      rig.glbSideRight.position.set(1.35, 0.72, 0.35);
    }

    const fireballActive = car.armedWeapon === 'railgun' || car.railgunCharge > 0 || car.railgunFireTimer > 0 || car.fireRainTimer > 0 || car.bayOpen > 0.08;
    rig.glbDomePod.visible = fireballActive;
    if (fireballActive) {
      rig.glbDomePod.position.z = car.railgunFireTimer > 0.25 ? -0.18 : 0;
    }

    const spinActive = car.dodgeTimer > 0 || car.boostTimer > 0;
    rig.glbBoosterOrRing.visible = spinActive;
    if (spinActive) {
      rig.glbBoosterOrRing.rotation.y += dt * 11;
    }
  } else {
    // Blood
    updateBlueBusterRailgun(rig.railgun, 0, 0, 0, dt);
    updateBluePulseBays(rig.pulseBays, 0, 0);
    updateBlueRainPod(rig.rainPod, 0);

    rig.glbPrimaryRoof.visible = railgunOpen > 0.08;
    if (rig.glbPrimaryRoof.visible) {
      rig.glbPrimaryRoof.scale.setScalar(0.45 + 0.55 * railgunOpen);
      rig.glbPrimaryRoof.position.z = car.railgunFireTimer > 0.25 ? -0.18 : 0;
    }

    const hoodActive = car.gunPhase !== 'closed' || car.armedWeapon === 'laser' || car.cooldowns.laser > 0.35 || car.sideBayOpen > 0.1;
    rig.glbDomePod.visible = hoodActive;

    const drillActive = car.drillAttackTimer > 0 || car.boostTimer > 0 || car.cooldowns.laser > 0.35;
    rig.glbWheelDrillsL.visible = drillActive;
    rig.glbWheelDrillsR.visible = drillActive;
    if (drillActive) {
      rig.glbWheelDrillsL.position.set(-1.42, 0.42, 0.0);
      rig.glbWheelDrillsR.position.set(1.42, 0.42, 0.0);
      rig.glbWheelDrillsL.rotation.x += dt * 22;
      rig.glbWheelDrillsR.rotation.x += dt * 22;
    }

    for (let i = 0; i < rig.drills.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const extend = drillActive ? 0.36 : 0;
      rig.drills[i].position.x = side * (1.18 + extend);
      rig.drills[i].rotation.x += dt * 20;
    }
  }

  const isChargingRoof = car.railgunCharge > 0;
  const isFiringRoof = car.railgunFireTimer > 0.32;
  const isChargingSide = car.gunPhase === 'opening' && car.gunCharge > 0.1;
  const isFiringSide = car.gunShotCooldown > 0.12 || car.lightningStreamActive;
  stepGlbAnim(rig.animRoof, rig.glbPrimaryRoof.visible, isChargingRoof, isFiringRoof, false, dt);
  stepGlbAnim(rig.animSide, rig.glbSideLeft.visible, isChargingSide, isFiringSide, false, dt);
  stepGlbAnim(rig.animBooster, rig.glbBoosterOrRing.visible, false, false, rig.carId === 'avan', dt);
  stepGlbAnim(rig.animDome, rig.glbDomePod.visible, isChargingRoof || isChargingSide, isFiringRoof || car.gunShotCooldown > 0.12, false, dt);
  stepGlbAnim(rig.animDrills, rig.glbWheelDrillsL.visible, false, false, true, dt);

  updateSpinDefenseRig(rig.spinDefense, car.shieldTimer > 0, dt);
  updateWindDragonRig(rig.windDragon, boosting, car.dragonTimer > 0, dt);
}
