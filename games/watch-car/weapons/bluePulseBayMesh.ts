import * as THREE from 'three';

export interface BluePulseBayRig {
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  leftGunPod: THREE.Group;
  rightGunPod: THREE.Group;
  leftMuzzleFlash: THREE.Mesh;
  rightMuzzleFlash: THREE.Mesh;
}

const REST_X = 1.19;
const DEPLOYED_X = 1.68;
const DOOR_Y = 0.78;
const DOOR_HINGE_Z = 0.35;
const DOOR_THICKNESS = 0.14;
const DOOR_HEIGHT = 0.52;
const DOOR_LENGTH = 1.28;
const MAX_DOOR_RAD = THREE.MathUtils.degToRad(62);

export function createBluePulseBays(
  bodyGroup: THREE.Group,
  disposables: Array<{ dispose: () => void }>
): BluePulseBayRig {
  const cobaltMat = new THREE.MeshPhongMaterial({
    color: 0x1d4ed8, emissive: 0x0b1f5c, specular: 0xe0f2fe, shininess: 115,
  });
  const whiteArmorMat = new THREE.MeshPhongMaterial({
    color: 0xf8fafc, specular: 0xffffff, shininess: 105,
  });
  const gunmetalMat = new THREE.MeshPhongMaterial({
    color: 0x1e293b, specular: 0x94a3b8, shininess: 90,
  });
  const chromeMat = new THREE.MeshPhongMaterial({
    color: 0xcbd5e1, specular: 0xffffff, shininess: 140,
  });
  const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // Wing door geometries (0.14m thick, 0.52m tall, 1.28m long)
  const doorSlabGeo = new THREE.BoxGeometry(DOOR_THICKNESS, DOOR_HEIGHT, DOOR_LENGTH);
  const doorStripeGeo = new THREE.BoxGeometry(0.032, 0.16, DOOR_LENGTH - 0.12);
  const doorGlowGeo = new THREE.BoxGeometry(0.036, 0.055, DOOR_LENGTH - 0.18);
  const hingeGeo = new THREE.CylinderGeometry(0.065, 0.065, DOOR_HEIGHT * 0.82, 10);

  // Heavy twin-barrel pulse pod geometries (radius 0.11m, length 1.35m)
  const armGeo = new THREE.BoxGeometry(0.58, 0.18, 0.44);
  const receiverGeo = new THREE.BoxGeometry(0.34, 0.44, 0.92);
  const shroudGeo = new THREE.BoxGeometry(0.36, 0.12, 0.84);
  const barrelGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.35, 14);
  barrelGeo.rotateX(Math.PI / 2);
  const accelRingGeo = new THREE.TorusGeometry(0.142, 0.034, 8, 18);
  const podGlowGeo = new THREE.BoxGeometry(0.04, 0.08, 0.78);

  // Additive star/cone muzzle flash geometries
  const flashConeGeo = new THREE.ConeGeometry(0.28, 0.96, 6);
  flashConeGeo.rotateX(Math.PI / 2);
  flashConeGeo.translate(0, 0, 0.48);
  const flashStarGeo = new THREE.OctahedronGeometry(0.26, 0);

  disposables.push(
    cobaltMat, whiteArmorMat, gunmetalMat, chromeMat, cyanGlowMat,
    doorSlabGeo, doorStripeGeo, doorGlowGeo, hingeGeo,
    armGeo, receiverGeo, shroudGeo, barrelGeo, accelRingGeo, podGlowGeo,
    flashConeGeo, flashStarGeo
  );

  const buildSide = (side: -1 | 1) => {
    // Armored cobalt-blue & white wing door hinged at (±1.19, 0.78, 0.35)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(side * REST_X, DOOR_Y, DOOR_HINGE_Z);

    const doorSlab = new THREE.Mesh(doorSlabGeo, cobaltMat);
    doorSlab.position.set(side * (DOOR_THICKNESS * 0.5), 0, -DOOR_LENGTH * 0.5);

    const whiteStripe = new THREE.Mesh(doorStripeGeo, whiteArmorMat);
    whiteStripe.position.set(side * (DOOR_THICKNESS + 0.008), 0.1, -DOOR_LENGTH * 0.5);

    const cyanSeam = new THREE.Mesh(doorGlowGeo, cyanGlowMat);
    cyanSeam.position.set(side * (DOOR_THICKNESS + 0.006), -0.11, -DOOR_LENGTH * 0.5);

    const hinge = new THREE.Mesh(hingeGeo, gunmetalMat);
    hinge.position.set(side * 0.03, 0, -0.02);

    doorPivot.add(doorSlab, whiteStripe, cyanSeam, hinge);
    bodyGroup.add(doorPivot);

    // Heavy telescoping twin-barrel pulse gun pod
    const gunPod = new THREE.Group();
    gunPod.position.set(side * REST_X, DOOR_Y, -0.18);
    gunPod.visible = false;

    const supportArm = new THREE.Mesh(armGeo, gunmetalMat);
    supportArm.position.set(-side * 0.28, 0, -0.18);
    const receiver = new THREE.Mesh(receiverGeo, gunmetalMat);
    receiver.position.set(0, 0, -0.06);
    const topShroud = new THREE.Mesh(shroudGeo, cobaltMat);
    topShroud.position.set(0, 0.24, -0.04);
    const sideGlow = new THREE.Mesh(podGlowGeo, cyanGlowMat);
    sideGlow.position.set(side * 0.175, 0, -0.04);

    const topBarrel = new THREE.Mesh(barrelGeo, chromeMat);
    topBarrel.position.set(0, 0.13, 0.62);
    const botBarrel = new THREE.Mesh(barrelGeo, gunmetalMat);
    botBarrel.position.set(0, -0.13, 0.58);
    gunPod.add(supportArm, receiver, topShroud, sideGlow, topBarrel, botBarrel);

    // Glowing cyan muzzle accelerator rings on both barrels
    for (const [by, bzList] of [[0.13, [0.92, 1.22]], [-0.13, [0.88, 1.18]]] as const) {
      for (const bz of bzList) {
        const ring = new THREE.Mesh(accelRingGeo, cyanGlowMat);
        ring.position.set(0, by, bz);
        gunPod.add(ring);
      }
    }

    // Additive star/cone muzzle flash at barrel tips
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const coreStarMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    disposables.push(flashMat, coreStarMat);

    const muzzleFlash = new THREE.Mesh(flashConeGeo, flashMat);
    muzzleFlash.position.set(0, 0, 1.3);
    muzzleFlash.visible = false;

    const starCore = new THREE.Mesh(flashStarGeo, coreStarMat);
    starCore.scale.set(1.25, 1.25, 0.6);
    muzzleFlash.add(starCore);

    gunPod.add(muzzleFlash);
    bodyGroup.add(gunPod);
    return { doorPivot, gunPod, muzzleFlash };
  };

  const left = buildSide(-1);
  const right = buildSide(1);

  return {
    leftDoorPivot: left.doorPivot,
    rightDoorPivot: right.doorPivot,
    leftGunPod: left.gunPod,
    rightGunPod: right.gunPod,
    leftMuzzleFlash: left.muzzleFlash,
    rightMuzzleFlash: right.muzzleFlash,
  };
}

export function updateBluePulseBays(
  rig: BluePulseBayRig,
  sideBayOpen: number,
  flashTimer: number
): void {
  const open = THREE.MathUtils.clamp(sideBayOpen, 0, 1);

  // Swing armored wing doors outward 62° around hinge
  rig.leftDoorPivot.rotation.y = open * MAX_DOOR_RAD;
  rig.rightDoorPivot.rotation.y = -open * MAX_DOOR_RAD;

  // Telescope twin-barrel pods from ±1.19m out to ±1.68m
  const podX = REST_X + open * (DEPLOYED_X - REST_X);
  const podZ = -0.18 + open * 0.24;
  const podVisible = open > 0.02;

  rig.leftGunPod.position.set(-podX, DOOR_Y, podZ);
  rig.rightGunPod.position.set(podX, DOOR_Y, podZ);
  rig.leftGunPod.visible = podVisible;
  rig.rightGunPod.visible = podVisible;

  // Animate additive star/cone muzzle flashes
  const flashActive = flashTimer > 0 && open > 0.15;
  const intensity = flashActive ? THREE.MathUtils.clamp(flashTimer * 6, 0, 1) : 0;

  for (const flash of [rig.leftMuzzleFlash, rig.rightMuzzleFlash]) {
    flash.visible = flashActive;
    if (!flashActive) continue;
    (flash.material as THREE.MeshBasicMaterial).opacity = 0.4 + intensity * 0.6;
    const radial = 0.78 + intensity * 0.62;
    flash.scale.set(radial, radial, 0.8 + intensity * 0.85);
    flash.rotation.z = flashTimer * 28;
    const core = flash.children[0] as THREE.Mesh | undefined;
    if (core) {
      (core.material as THREE.MeshBasicMaterial).opacity = 0.55 + intensity * 0.45;
    }
  }
}
