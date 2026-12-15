import * as THREE from 'three';

export interface WindDragonRig {
  boostGroup: THREE.Group;
  innerFlames: THREE.Mesh[];
  outerFlames: THREE.Mesh[];
  windRings: THREE.Mesh[];
  dragonGroup: THREE.Group;
  dragonCone: THREE.Mesh;
  dragonRings: THREE.Mesh[];
}

interface RigAnimState {
  boostTime: number;
  dragonTime: number;
}

const rigStates = new WeakMap<WindDragonRig, RigAnimState>();
const EXHAUST_X = [-0.46, 0.46] as const;

function additiveMat(
  color: number,
  opacity: number,
  opts: Partial<THREE.MeshBasicMaterialParameters> = {}
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    ...opts,
  });
}

export function createWindDragonRig(
  bodyGroup: THREE.Group,
  glowColor: number,
  disposables: Array<{ dispose: () => void }>
): WindDragonRig {
  const boostGroup = new THREE.Group();
  boostGroup.visible = false;

  // Twin oversized rear thruster cones at (±0.46, 0.48, -2.55), apex pointing -Z
  const outerFlameGeo = new THREE.ConeGeometry(0.38, 2.1, 14, 1, true);
  outerFlameGeo.rotateX(-Math.PI / 2);
  const innerFlameGeo = new THREE.ConeGeometry(0.2, 1.4, 12);
  innerFlameGeo.rotateX(-Math.PI / 2);
  innerFlameGeo.translate(0, 0, 0.28);

  const nozzleHaloGeo = new THREE.RingGeometry(0.14, 0.34, 16);
  const nozzleHaloMat = additiveMat(0xe0f2fe, 0.72, { side: THREE.DoubleSide });
  const windRingGeo = new THREE.TorusGeometry(1.32, 0.08, 10, 32);
  disposables.push(outerFlameGeo, innerFlameGeo, nozzleHaloGeo, nozzleHaloMat, windRingGeo);

  const outerFlames: THREE.Mesh[] = [];
  const innerFlames: THREE.Mesh[] = [];

  for (const ex of EXHAUST_X) {
    const outerMat = additiveMat(glowColor, 0.86, { side: THREE.DoubleSide });
    const innerMat = additiveMat(0xf0f9ff, 0.96);
    disposables.push(outerMat, innerMat);

    const outerMesh = new THREE.Mesh(outerFlameGeo, outerMat);
    outerMesh.position.set(ex, 0.48, -2.55);
    const innerMesh = new THREE.Mesh(innerFlameGeo, innerMat);
    innerMesh.position.set(ex, 0.48, -2.55);
    const halo = new THREE.Mesh(nozzleHaloGeo, nozzleHaloMat);
    halo.position.set(ex, 0.48, -1.92);

    boostGroup.add(outerMesh, innerMesh, halo);
    outerFlames.push(outerMesh);
    innerFlames.push(innerMesh);
  }

  // 2 expanding cyan wind-slipstream rings around the rear of the car
  const windRings: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const ringMat = additiveMat(i === 0 ? glowColor : 0x7dd3fc, 0.72);
    disposables.push(ringMat);
    const ring = new THREE.Mesh(windRingGeo, ringMat);
    ring.position.set(0, 0.58, -1.55 - i * 0.9);
    boostGroup.add(ring);
    windRings.push(ring);
  }
  bodyGroup.add(boostGroup);

  // Power Coin Blue Dragon Rush: forward shock-cone (z=+2.35, r=1.85m, len=4.4m) + counter-rotating rings
  const dragonGroup = new THREE.Group();
  dragonGroup.visible = false;

  const dragonConeGeo = new THREE.ConeGeometry(1.85, 4.4, 24, 1, true);
  dragonConeGeo.rotateX(Math.PI / 2);
  const dragonConeMat = additiveMat(glowColor, 0.52, { side: THREE.DoubleSide });

  const dragonWireGeo = new THREE.ConeGeometry(1.7, 4.14, 14, 2, true);
  dragonWireGeo.rotateX(Math.PI / 2);
  const dragonWireMat = additiveMat(0xe0f2fe, 0.42, { wireframe: true });

  const dragonRingGeo = new THREE.TorusGeometry(2.65, 0.13, 12, 40);
  const cyanRingMat = additiveMat(glowColor, 0.88);
  const goldRingMat = additiveMat(0xfacc15, 0.86);
  disposables.push(
    dragonConeGeo, dragonConeMat, dragonWireGeo, dragonWireMat,
    dragonRingGeo, cyanRingMat, goldRingMat
  );

  const dragonCone = new THREE.Mesh(dragonConeGeo, dragonConeMat);
  dragonCone.position.set(0, 0.64, 2.35);
  dragonCone.add(new THREE.Mesh(dragonWireGeo, dragonWireMat));
  dragonGroup.add(dragonCone);

  const cyanRing = new THREE.Mesh(dragonRingGeo, cyanRingMat);
  cyanRing.position.set(0, 0.68, 0.25);
  cyanRing.rotation.set(Math.PI / 2.6, 0.32, 0);

  const goldRing = new THREE.Mesh(dragonRingGeo, goldRingMat);
  goldRing.position.set(0, 0.68, 0.25);
  goldRing.rotation.set(-Math.PI / 2.8, -0.36, 0);

  const dragonRings = [cyanRing, goldRing];
  dragonGroup.add(cyanRing, goldRing);
  bodyGroup.add(dragonGroup);

  const rig: WindDragonRig = {
    boostGroup, innerFlames, outerFlames, windRings,
    dragonGroup, dragonCone, dragonRings,
  };
  rigStates.set(rig, { boostTime: 0, dragonTime: 0 });
  return rig;
}

export function updateWindDragonRig(
  rig: WindDragonRig,
  boosting: boolean,
  dragonActive: boolean,
  dt: number
): void {
  const step = Math.min(Math.max(dt, 0), 0.1);
  let state = rigStates.get(rig);
  if (!state) {
    state = { boostTime: 0, dragonTime: 0 };
    rigStates.set(rig, state);
  }

  rig.boostGroup.visible = boosting;
  if (boosting) {
    state.boostTime += step;
    const t = state.boostTime;

    for (let i = 0; i < rig.outerFlames.length; i++) {
      const phase = t * 28 + i * 2.1;
      const lenPulse = 1 + Math.sin(phase) * 0.22 + Math.cos(phase * 1.7) * 0.08;
      const radPulse = 1 + Math.cos(phase * 1.3) * 0.14;
      const outer = rig.outerFlames[i];
      outer.scale.set(radPulse, radPulse, lenPulse);
      outer.rotation.z += step * (i === 0 ? 10 : -10);
      (outer.material as THREE.MeshBasicMaterial).opacity = 0.76 + Math.sin(phase) * 0.14;

      const inner = rig.innerFlames[i];
      if (inner) {
        inner.scale.set(radPulse * 0.96, radPulse * 0.96, 0.94 + Math.sin(phase * 1.4) * 0.2);
        inner.rotation.z -= step * (i === 0 ? 14 : -14);
      }
    }

    for (let i = 0; i < rig.windRings.length; i++) {
      const cycle = (t * 2.4 + i * 0.5) % 1;
      const ring = rig.windRings[i];
      ring.position.z = -1.25 - cycle * 2.25;
      const s = 0.66 + cycle * 0.95;
      ring.scale.set(s, s * 0.78, 1);
      ring.rotation.z += step * (i === 0 ? 4.5 : -4.5);
      (ring.material as THREE.MeshBasicMaterial).opacity = Math.sin(cycle * Math.PI) * 0.8;
    }
  }

  rig.dragonGroup.visible = dragonActive;
  if (dragonActive) {
    state.dragonTime += step;
    const t = state.dragonTime;

    const conePulse = 1 + Math.sin(t * 16) * 0.08;
    rig.dragonCone.scale.set(conePulse, conePulse, 1 + Math.cos(t * 12) * 0.09);
    rig.dragonCone.rotation.z += step * 5.2;
    (rig.dragonCone.material as THREE.MeshBasicMaterial).opacity = 0.44 + Math.sin(t * 14) * 0.14;

    const [cyanRing, goldRing] = rig.dragonRings;
    if (cyanRing) {
      cyanRing.scale.setScalar(0.95 + Math.sin(t * 10) * 0.08);
      cyanRing.rotation.z += step * 5.8;
      cyanRing.rotation.y += step * 2.2;
    }
    if (goldRing) {
      goldRing.scale.setScalar(0.95 + Math.cos(t * 10) * 0.08);
      goldRing.rotation.z -= step * 6.4;
      goldRing.rotation.y -= step * 2.6;
    }
  }
}
