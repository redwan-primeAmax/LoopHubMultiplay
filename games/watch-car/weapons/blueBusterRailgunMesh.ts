import * as THREE from 'three';

export interface BlueBusterRailgunRig {
  root: THREE.Group;
  hatchLeft: THREE.Mesh;
  hatchRight: THREE.Mesh;
  turret: THREE.Group;
  coils: THREE.Mesh[];
  muzzleOrbs: THREE.Mesh[];
}

const HATCH_CLOSED_X = 0.29;
const HATCH_SLIDE_DIST = 0.52;
const TURRET_RETRACTED_Y = -0.16;
const TURRET_DEPLOYED_Y = 0.52;
const BARREL_OFFSETS_X = [-0.38, 0.38] as const;
const COIL_Z_POSITIONS = [0.0, 0.45, 0.9, 1.35] as const;
const VENT_Z_POSITIONS = [-0.32, 0.02, 0.36, 0.7, 1.04] as const;
const BARREL_Y = 0.22;

const COIL_CYAN = new THREE.Color(0x38bdf8);
const COIL_WHITE = new THREE.Color(0xffffff);
const ORB_CYAN = new THREE.Color(0x7dd3fc);
let pulsePhase = 0;

export function createBlueBusterRailgun(
  bodyGroup: THREE.Group,
  disposables: Array<{ dispose: () => void }>
): BlueBusterRailgunRig {
  const track = <T extends { dispose: () => void }>(item: T): T => (disposables.push(item), item);
  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  // Bold cartoon-mecha Blue Buster materials
  const cobaltMat = track(new THREE.MeshPhongMaterial({ color: 0x1d4ed8, specular: 0x93c5fd, shininess: 110 }));
  const brightBlueMat = track(new THREE.MeshPhongMaterial({ color: 0x2563eb, specular: 0xffffff, shininess: 120 }));
  const pearlWhiteMat = track(new THREE.MeshPhongMaterial({ color: 0xf8fafc, specular: 0xffffff, shininess: 100 }));
  const gunMetalMat = track(new THREE.MeshPhongMaterial({ color: 0x0f172a, specular: 0x94a3b8, shininess: 85 }));
  const chromeMat = track(new THREE.MeshPhongMaterial({ color: 0xdbeafe, specular: 0xffffff, shininess: 140 }));
  const cyanAccentMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

  const root = new THREE.Group();
  root.position.set(0, 1.32, -0.35);
  bodyGroup.add(root);

  // Recessed roof bay rim & split sliding roof hatch covers (world roof top y ≈ 1.38)
  addMesh(root, track(new THREE.BoxGeometry(1.18, 0.08, 1.32)), gunMetalMat, 0, 0.03, 0.08);
  const hatchGeo = track(new THREE.BoxGeometry(0.56, 0.07, 1.28));
  const hatchTrimGeo = track(new THREE.BoxGeometry(0.08, 0.082, 1.24));
  const hatchLeft = addMesh(root, hatchGeo, brightBlueMat, -HATCH_CLOSED_X, 0.07, 0.08);
  addMesh(hatchLeft, hatchTrimGeo, pearlWhiteMat, 0.22, 0.005, 0);
  const hatchRight = addMesh(root, hatchGeo, brightBlueMat, HATCH_CLOSED_X, 0.07, 0.08);
  addMesh(hatchRight, hatchTrimGeo, pearlWhiteMat, -0.22, 0.005, 0);

  // Deployable twin-cannon turret rising above the roof to world y ≈ 1.84
  const turret = new THREE.Group();
  turret.position.set(0, TURRET_RETRACTED_Y, 0);
  turret.visible = false;
  root.add(turret);

  // Hydraulic lift column, central armored yoke & energy reactor core
  addMesh(turret, track(new THREE.CylinderGeometry(0.24, 0.3, 0.42, 12)), gunMetalMat, 0, -0.08, -0.05);
  addMesh(turret, track(new THREE.BoxGeometry(0.98, 0.32, 0.92)), cobaltMat, 0, BARREL_Y - 0.02, -0.06);
  addMesh(turret, track(new THREE.BoxGeometry(0.62, 0.14, 0.84)), pearlWhiteMat, 0, BARREL_Y + 0.19, -0.1);
  addMesh(turret, track(new THREE.BoxGeometry(0.24, 0.18, 0.96)), cyanAccentMat, 0, BARREL_Y, -0.05);

  // Shared geometries for twin 2.35m railgun cannons (outer radius = 0.15m)
  const outerBarrelGeo = track(new THREE.CylinderGeometry(0.15, 0.15, 2.35, 16)).rotateX(Math.PI / 2);
  const innerBoreGeo = track(new THREE.CylinderGeometry(0.088, 0.098, 2.4, 14)).rotateX(Math.PI / 2);
  const boreHoleGeo = track(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 12)).rotateX(Math.PI / 2);
  const muzzleCrownGeo = track(new THREE.CylinderGeometry(0.175, 0.165, 0.16, 14)).rotateX(Math.PI / 2);
  const blueRailGeo = track(new THREE.BoxGeometry(0.19, 0.075, 2.35));
  const whiteRailGeo = track(new THREE.BoxGeometry(0.11, 0.048, 2.22));
  const breechGeo = track(new THREE.BoxGeometry(0.34, 0.36, 0.54));
  const ventGeo = track(new THREE.BoxGeometry(0.065, 0.11, 0.16));
  const coilGeo = track(new THREE.TorusGeometry(0.205, 0.042, 10, 20));
  const muzzleOrbGeo = track(new THREE.SphereGeometry(0.26, 16, 14));

  const coils: THREE.Mesh[] = [];
  const muzzleOrbs: THREE.Mesh[] = [];

  for (const ox of BARREL_OFFSETS_X) {
    const sideSign = Math.sign(ox);
    const czBase = 0.45; // Spans z = -0.725 (breech) to +1.625 (muzzle)
    addMesh(turret, outerBarrelGeo, gunMetalMat, ox, BARREL_Y, czBase);
    addMesh(turret, innerBoreGeo, chromeMat, ox, BARREL_Y, czBase + 0.02);
    addMesh(turret, boreHoleGeo, cyanAccentMat, ox, BARREL_Y, 1.63);
    addMesh(turret, blueRailGeo, cobaltMat, ox, BARREL_Y + 0.155, czBase);
    addMesh(turret, whiteRailGeo, pearlWhiteMat, ox, BARREL_Y + 0.21, czBase - 0.03);
    addMesh(turret, blueRailGeo, cobaltMat, ox, BARREL_Y - 0.155, czBase);
    addMesh(turret, whiteRailGeo, pearlWhiteMat, ox, BARREL_Y - 0.205, czBase - 0.03);
    addMesh(turret, breechGeo, pearlWhiteMat, ox, BARREL_Y, -0.58);
    addMesh(turret, muzzleCrownGeo, brightBlueMat, ox, BARREL_Y, 1.56);

    for (const vz of VENT_Z_POSITIONS) {
      addMesh(turret, ventGeo, gunMetalMat, ox + sideSign * 0.165, BARREL_Y, vz);
    }

    // 4 sequential glowing cyan electromagnetic charge coils back-to-front per barrel
    for (const cz of COIL_Z_POSITIONS) {
      const coilMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      coils.push(addMesh(turret, coilGeo, coilMat, ox, BARREL_Y, cz));
    }

    // Large additive plasma muzzle orb at front tip (z = 1.68)
    const orbMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const orb = addMesh(turret, muzzleOrbGeo, orbMat, ox, BARREL_Y, 1.68);
    orb.visible = false;
    muzzleOrbs.push(orb);
  }

  return { root, hatchLeft, hatchRight, turret, coils, muzzleOrbs };
}

export function updateBlueBusterRailgun(
  rig: BlueBusterRailgunRig,
  bayOpen: number,
  charge: number,
  fireTimer: number,
  dt: number
): void {
  const open = THREE.MathUtils.clamp(bayOpen, 0, 1);
  const chg = THREE.MathUtils.clamp(charge, 0, 1);
  const fire = Math.max(0, fireTimer);
  const smooth = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
  pulsePhase += Math.max(0, dt) * 18;

  // Slide split roof hatches apart ±0.52m
  const hatchOffset = HATCH_CLOSED_X + open * HATCH_SLIDE_DIST;
  rig.hatchLeft.position.x = THREE.MathUtils.lerp(rig.hatchLeft.position.x, -hatchOffset, smooth);
  rig.hatchRight.position.x = THREE.MathUtils.lerp(rig.hatchRight.position.x, hatchOffset, smooth);

  // Hide turret when bayOpen < 0.02; raise turret to y = +0.52 and apply recoil
  const showTurret = open >= 0.02;
  rig.turret.visible = showTurret;
  const targetY = THREE.MathUtils.lerp(TURRET_RETRACTED_Y, TURRET_DEPLOYED_Y, open);
  rig.turret.position.y = showTurret ? THREE.MathUtils.lerp(rig.turret.position.y, targetY, smooth) : TURRET_RETRACTED_Y;
  rig.turret.position.z = -fire * 0.48;

  // Sequentially light up the 8 coils from 0% -> 100% (0x38bdf8 -> 0xffffff)
  const fireFlash = Math.min(1, fire * 3.2);
  for (let i = 0; i < rig.coils.length; i++) {
    const coil = rig.coils[i];
    const mat = coil.material as THREE.MeshBasicMaterial;
    const slot = i % 4;
    const lit = Math.max(THREE.MathUtils.clamp((chg - slot * 0.25) / 0.25, 0, 1), fireFlash);
    mat.color.copy(COIL_CYAN).lerp(COIL_WHITE, lit);
    mat.opacity = showTurret ? Math.min(1, 0.14 * open + lit * 0.86) : 0;
    const pulse = lit > 0.05 ? Math.sin(pulsePhase - slot * 0.9) * 0.05 * lit : 0;
    const s = 0.94 + lit * 0.22 + pulse;
    coil.scale.set(s, s, 1 + lit * 0.35);
  }

  // Grow additive plasma muzzle orbs during charge and surge on firing
  const orbPower = Math.max(chg, Math.min(1, fire * 2.6));
  const shimmer = 1 + Math.sin(pulsePhase * 1.4) * 0.09;
  for (let i = 0; i < rig.muzzleOrbs.length; i++) {
    const orb = rig.muzzleOrbs[i];
    const mat = orb.material as THREE.MeshBasicMaterial;
    orb.visible = showTurret && orbPower > 0.01;
    if (orb.visible) {
      orb.scale.setScalar((0.12 + orbPower * 1.08 + fireFlash * 0.35) * shimmer);
      mat.color.copy(ORB_CYAN).lerp(COIL_WHITE, Math.min(1, orbPower * 0.85 + fireFlash * 0.5));
      mat.opacity = Math.min(1, orbPower * 0.95);
    } else {
      mat.opacity = 0;
    }
  }
}
