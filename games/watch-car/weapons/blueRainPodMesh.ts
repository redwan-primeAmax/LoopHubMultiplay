import * as THREE from 'three';

export interface BlueRainPodRig {
  hatchPivot: THREE.Group;
  podGroup: THREE.Group;
  warheadTips: THREE.Mesh[];
}

const HATCH_PIVOT_POS = new THREE.Vector3(0, 1.15, -1.12);
const HATCH_OPEN_RAD = THREE.MathUtils.degToRad(68);
const POD_TILT_RAD = THREE.MathUtils.degToRad(-24);
const POD_Y_CLOSED = 0.92;
const POD_Y_OPEN = 1.56;
const POD_Z = -1.52;

const TUBE_COLS = [-0.36, 0, 0.36] as const;
const TUBE_ROWS = [-0.145, 0.145] as const;

export function createBlueRainPod(
  bodyGroup: THREE.Group,
  disposables: Array<{ dispose: () => void }>
): BlueRainPodRig {
  // Materials
  const armorMat = new THREE.MeshPhongMaterial({
    color: 0x0f172a,
    specular: 0x94a3b8,
    shininess: 95,
  });
  const blueArmorMat = new THREE.MeshPhongMaterial({
    color: 0x0284c7,
    specular: 0xe0f2fe,
    shininess: 115,
  });
  const chromeMat = new THREE.MeshPhongMaterial({
    color: 0xdbeafe,
    specular: 0xffffff,
    shininess: 150,
  });
  const cyanGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
  });
  const baseWarheadMat = new THREE.MeshPhongMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.9,
    specular: 0xffffff,
    shininess: 140,
  });

  disposables.push(armorMat, blueArmorMat, chromeMat, cyanGlowMat, baseWarheadMat);

  // 1. Hinged Armored Rear Trunk Lid (1.35m W x 0.10m H x 0.78m D)
  // Pivoted at front edge (0, 1.15, -1.12); lid extends rearward to z = -1.90.
  const hatchPivot = new THREE.Group();
  hatchPivot.position.copy(HATCH_PIVOT_POS);

  const lidGeo = new THREE.BoxGeometry(1.35, 0.1, 0.78);
  const lidTrimGeo = new THREE.BoxGeometry(1.26, 0.035, 0.12);
  const lidStripGeo = new THREE.BoxGeometry(0.08, 0.04, 0.66);
  const hingeGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10);
  hingeGeo.rotateZ(Math.PI / 2);
  disposables.push(lidGeo, lidTrimGeo, lidStripGeo, hingeGeo);

  const lidMesh = new THREE.Mesh(lidGeo, blueArmorMat);
  lidMesh.position.set(0, 0, -0.39);
  hatchPivot.add(lidMesh);

  const rearSpoilerTrim = new THREE.Mesh(lidTrimGeo, armorMat);
  rearSpoilerTrim.position.set(0, 0.06, -0.7);
  hatchPivot.add(rearSpoilerTrim);

  for (const sx of [-0.54, 0.54]) {
    const glowStrip = new THREE.Mesh(lidStripGeo, cyanGlowMat);
    glowStrip.position.set(sx, 0.045, -0.39);
    hatchPivot.add(glowStrip);

    const hinge = new THREE.Mesh(hingeGeo, chromeMat);
    hinge.position.set(sx * 0.78, 0.02, 0);
    hatchPivot.add(hinge);
  }

  bodyGroup.add(hatchPivot);

  // 2. Rising 6-Tube Honeycomb Missile Pod (1.18m W x 0.42m H x 0.62m D)
  const podGroup = new THREE.Group();
  podGroup.position.set(0, POD_Y_CLOSED, POD_Z);
  podGroup.rotation.x = POD_TILT_RAD;
  podGroup.visible = false;

  const housingGeo = new THREE.BoxGeometry(1.18, 0.42, 0.62);
  const collarGeo = new THREE.BoxGeometry(1.24, 0.07, 0.66);
  const sideGlowGeo = new THREE.BoxGeometry(0.03, 0.22, 0.54);
  const pistonGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.56, 10);
  const tubeGeo = new THREE.CylinderGeometry(0.132, 0.145, 0.46, 14);
  const rimGeo = new THREE.TorusGeometry(0.132, 0.022, 8, 16);
  rimGeo.rotateX(Math.PI / 2);
  const warheadGeo = new THREE.SphereGeometry(0.11, 14, 10);
  disposables.push(
    housingGeo,
    collarGeo,
    sideGlowGeo,
    pistonGeo,
    tubeGeo,
    rimGeo,
    warheadGeo
  );

  const housing = new THREE.Mesh(housingGeo, armorMat);
  const topCollar = new THREE.Mesh(collarGeo, blueArmorMat);
  topCollar.position.y = 0.16;
  podGroup.add(housing, topCollar);

  for (const sx of [-0.6, 0.6]) {
    const strip = new THREE.Mesh(sideGlowGeo, cyanGlowMat);
    strip.position.set(sx, 0, 0);
    podGroup.add(strip);
  }

  for (const px of [-0.34, 0.34]) {
    const piston = new THREE.Mesh(pistonGeo, chromeMat);
    piston.position.set(px, -0.34, 0);
    podGroup.add(piston);
  }

  // 6 Chunky Chrome Launch Tubes + 6 Glowing Cyan Warhead Tips (radius 0.11m)
  const warheadTips: THREE.Mesh[] = [];
  for (let rowIdx = 0; rowIdx < TUBE_ROWS.length; rowIdx++) {
    const cz = TUBE_ROWS[rowIdx];
    for (let colIdx = 0; colIdx < TUBE_COLS.length; colIdx++) {
      const cx = TUBE_COLS[colIdx];
      const tube = new THREE.Mesh(tubeGeo, chromeMat);
      tube.position.set(cx, 0.14, cz);
      podGroup.add(tube);

      const rim = new THREE.Mesh(rimGeo, cyanGlowMat);
      rim.position.set(cx, 0.365, cz);
      podGroup.add(rim);

      const tipMat = baseWarheadMat.clone();
      disposables.push(tipMat);
      const tip = new THREE.Mesh(warheadGeo, tipMat);
      tip.scale.set(1, 1.32, 1);
      tip.position.set(cx, 0.38, cz);
      podGroup.add(tip);
      warheadTips.push(tip);
    }
  }

  bodyGroup.add(podGroup);

  return { hatchPivot, podGroup, warheadTips };
}

export function updateBlueRainPod(rig: BlueRainPodRig, trunkOpen: number): void {
  const t = THREE.MathUtils.clamp(trunkOpen, 0, 1);

  // Positive X-rotation lifts the rear-extending lid upward (+Y) by 68 deg.
  rig.hatchPivot.rotation.x = HATCH_OPEN_RAD * t;

  // Rise smoothly from y = 0.92 (stowed) up to y = 1.56 (towering above trunk).
  rig.podGroup.position.y = THREE.MathUtils.lerp(POD_Y_CLOSED, POD_Y_OPEN, t);
  rig.podGroup.visible = t > 0.02;

  const tipScaleXZ = 0.85 + t * 0.2;
  const tipScaleY = 1.1 + t * 0.3;
  const emissiveBoost = 0.35 + t * 1.45;

  for (let i = 0; i < rig.warheadTips.length; i++) {
    const tip = rig.warheadTips[i];
    tip.scale.set(tipScaleXZ, tipScaleY, tipScaleXZ);
    const mat = tip.material as THREE.MeshPhongMaterial;
    mat.emissiveIntensity = emissiveBoost;
  }
}
