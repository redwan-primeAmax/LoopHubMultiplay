import * as THREE from 'three';
import { CreatureKind } from './types';

export interface ProceduralCreatureRig {
  root: THREE.Group;
  seatAnchor: THREE.Vector3;
  update: (dt: number, state: 'idle' | 'walk' | 'run' | 'attack' | 'dance' | 'flee', phase: number) => void;
  dispose: () => void;
}

/**
 * Pure procedural Three.js rigs for all IBD3D dinosaurs, rideable animals,
 * Flying Dragon (0701), Zombies (2030), and Military Soldiers.
 * Zero external .glb fetches so spawns are instantaneous and 404-free.
 */
export function createProceduralCreatureRig(kind: CreatureKind, variant = 0): ProceduralCreatureRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = body) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const legs: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];
  const headGroup = new THREE.Group();
  let tailGroup: THREE.Group | null = null;
  const seatAnchor = new THREE.Vector3(0, 1.5, 0);

  if (kind === 'trex' || kind === 'spinosaurus' || kind === 'raptor') {
    const scale = kind === 'trex' ? 1.55 : kind === 'spinosaurus' ? 1.7 : 0.9;
    const hideColor =
      kind === 'trex'
        ? variant % 2 === 0 ? 0x3f6212 : 0x78350f
        : kind === 'spinosaurus'
        ? 0x0f766e
        : 0x4d7c0f;
    const bellyColor = kind === 'spinosaurus' ? 0xf59e0b : 0xa3e635;
    const skinMat = trackMat(new THREE.MeshLambertMaterial({ color: hideColor }));
    const bellyMat = trackMat(new THREE.MeshLambertMaterial({ color: bellyColor }));
    const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    const teethMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xf8fafc }));

    // Torso
    box(1.1 * scale, 0.95 * scale, 1.85 * scale, skinMat, 0, 1.85 * scale, 0);
    box(0.8 * scale, 0.25 * scale, 1.55 * scale, bellyMat, 0, 1.38 * scale, 0);

    // Spinosaurus Dorsal Sail
    if (kind === 'spinosaurus') {
      const sail = box(0.14 * scale, 0.95 * scale, 1.45 * scale, bellyMat, 0, 2.55 * scale, 0.05 * scale);
      sail.rotation.x = -0.05;
    }

    // Neck & Snapping Head
    headGroup.position.set(0, 2.35 * scale, -1.05 * scale);
    box(0.75 * scale, 0.65 * scale, 1.05 * scale, skinMat, 0, 0.2 * scale, -0.35 * scale, headGroup);
    box(0.66 * scale, 0.22 * scale, 0.95 * scale, skinMat, 0, -0.18 * scale, -0.32 * scale, headGroup);
    box(0.54 * scale, 0.08 * scale, 0.72 * scale, teethMat, 0, -0.06 * scale, -0.45 * scale, headGroup);
    box(0.8 * scale, 0.14 * scale, 0.14 * scale, eyeMat, 0, 0.34 * scale, -0.58 * scale, headGroup);
    body.add(headGroup);

    // Muscular Hind Legs
    for (const lx of [-0.52 * scale, 0.52 * scale]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 1.45 * scale, 0.2 * scale);
      box(0.38 * scale, 1.25 * scale, 0.5 * scale, skinMat, 0, -0.62 * scale, 0, leg);
      box(0.44 * scale, 0.22 * scale, 0.7 * scale, skinMat, 0, -1.32 * scale, -0.14 * scale, leg);
      body.add(leg);
      legs.push(leg);
    }

    // Counterbalance Tail
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 1.85 * scale, 0.92 * scale);
    box(0.55 * scale, 0.55 * scale, 1.8 * scale, skinMat, 0, 0, 0.85 * scale, tailGroup);
    box(0.28 * scale, 0.28 * scale, 1.15 * scale, bellyMat, 0, 0.04 * scale, 2.0 * scale, tailGroup);
    body.add(tailGroup);

    seatAnchor.set(0, 2.42 * scale, 0.1 * scale);
  } else if (kind === 'brachiosaurus') {
    const skinMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x65a30d }));
    const spotMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xfde047 }));
    box(2.2, 1.8, 3.6, skinMat, 0, 2.5, 0);
    box(1.9, 0.5, 2.6, spotMat, 0, 3.2, 0);

    // Tall Long Neck
    headGroup.position.set(0, 3.3, -1.6);
    const neck = box(0.75, 4.4, 0.75, skinMat, 0, 2.0, -0.7, headGroup);
    neck.rotation.x = 0.26;
    box(0.9, 0.65, 1.2, skinMat, 0, 4.15, -1.45, headGroup);
    body.add(headGroup);

    for (const [lx, lz] of [[-0.85, -1.2], [0.85, -1.2], [-0.85, 1.2], [0.85, 1.2]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 1.8, lz);
      box(0.58, 1.8, 0.58, skinMat, 0, -0.9, 0, leg);
      body.add(leg);
      legs.push(leg);
    }
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 2.4, 1.8);
    box(0.65, 0.65, 3.2, skinMat, 0, -0.1, 1.5, tailGroup);
    body.add(tailGroup);
    seatAnchor.set(0, 3.5, 0.1);
  } else if (kind === 'dragon') {
    const scaleMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x991b1b }));
    const wingMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xf97316, side: THREE.DoubleSide }));
    const hornMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
    const fireEye = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));

    box(1.4, 1.15, 3.2, scaleMat, 0, 1.8, 0);
    box(0.95, 0.25, 2.6, hornMat, 0, 1.22, 0);

    headGroup.position.set(0, 2.35, -1.7);
    box(0.82, 0.72, 1.35, scaleMat, 0, 0.25, -0.55, headGroup);
    box(0.7, 0.2, 1.15, scaleMat, 0, -0.15, -0.5, headGroup);
    box(0.16, 0.72, 0.16, hornMat, -0.32, 0.75, -0.1, headGroup);
    box(0.16, 0.72, 0.16, hornMat, 0.32, 0.75, -0.1, headGroup);
    box(0.86, 0.14, 0.14, fireEye, 0, 0.36, -0.82, headGroup);
    body.add(headGroup);

    // Flapping Dragon Wings
    for (const side of [-1, 1] as const) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.7, 2.3, -0.35);
      box(3.8, 0.1, 2.1, wingMat, side * 1.9, 0.15, 0.25, wing);
      box(3.8, 0.14, 0.22, scaleMat, side * 1.9, 0.2, -0.75, wing);
      body.add(wing);
      wings.push(wing);
    }

    for (const [lx, lz] of [[-0.65, -0.95], [0.65, -0.95], [-0.65, 1.05], [0.65, 1.05]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 1.4, lz);
      box(0.38, 1.3, 0.42, scaleMat, 0, -0.65, 0, leg);
      body.add(leg);
      legs.push(leg);
    }

    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 1.85, 1.6);
    box(0.55, 0.52, 2.6, scaleMat, 0, 0, 1.25, tailGroup);
    box(0.45, 0.18, 0.65, hornMat, 0, 0.2, 2.55, tailGroup);
    body.add(tailGroup);
    seatAnchor.set(0, 2.48, -0.05);
  } else if (kind === 'horse' || kind === 'buffalo' || kind === 'elephant' || kind === 'dog') {
    const isElephant = kind === 'elephant';
    const isDog = kind === 'dog';
    const isBuffalo = kind === 'buffalo';
    const s = isElephant ? 1.55 : isDog ? 0.52 : isBuffalo ? 1.15 : 1.05;
    const col = isElephant ? 0x64748b : isBuffalo ? 0x1e293b : isDog ? 0xb45309 : (variant % 2 === 0 ? 0x78350f : 0xf8fafc);
    const bodyMat = trackMat(new THREE.MeshLambertMaterial({ color: col }));
    const accent = trackMat(new THREE.MeshLambertMaterial({ color: isElephant ? 0xf8fafc : isBuffalo ? 0x94a3b8 : 0x451a03 }));

    box(0.95 * s, 0.85 * s, 1.95 * s, bodyMat, 0, 1.25 * s, 0);

    headGroup.position.set(0, 1.65 * s, -1.0 * s);
    if (isElephant) {
      box(0.95 * s, 0.9 * s, 0.95 * s, bodyMat, 0, 0.15 * s, -0.35 * s, headGroup);
      // Trunk & Tusks
      box(0.28 * s, 1.15 * s, 0.28 * s, bodyMat, 0, -0.45 * s, -0.85 * s, headGroup);
      box(0.14 * s, 0.2 * s, 0.72 * s, accent, -0.32 * s, -0.1 * s, -0.95 * s, headGroup);
      box(0.14 * s, 0.2 * s, 0.72 * s, accent, 0.32 * s, -0.1 * s, -0.95 * s, headGroup);
      // Big Ears
      box(1.75 * s, 0.85 * s, 0.14 * s, bodyMat, 0, 0.18 * s, -0.1 * s, headGroup);
    } else {
      box(0.55 * s, 0.65 * s, 0.75 * s, bodyMat, 0, 0.28 * s, -0.3 * s, headGroup);
      if (kind === 'horse') {
        box(0.18 * s, 0.65 * s, 0.32 * s, accent, 0, 0.25 * s, 0.08 * s, headGroup);
      } else if (isBuffalo) {
        box(1.15 * s, 0.16 * s, 0.18 * s, accent, 0, 0.52 * s, -0.25 * s, headGroup);
      }
    }
    body.add(headGroup);

    for (const [lx, lz] of [[-0.36 * s, -0.72 * s], [0.36 * s, -0.72 * s], [-0.36 * s, 0.72 * s], [0.36 * s, 0.72 * s]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.95 * s, lz);
      box(0.26 * s, 0.95 * s, 0.28 * s, bodyMat, 0, -0.475 * s, 0, leg);
      body.add(leg);
      legs.push(leg);
    }

    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 1.35 * s, 0.98 * s);
    box(0.14 * s, 0.65 * s, 0.14 * s, accent, 0, -0.25 * s, 0.12 * s, tailGroup);
    body.add(tailGroup);
    seatAnchor.set(0, 1.75 * s, 0);
  } else {
    // Zombie (2030) or Military Base Soldier (humanoid hostile)
    const isZombie = kind === 'zombie';
    const skinMat = trackMat(new THREE.MeshLambertMaterial({ color: isZombie ? 0x65a30d : 0xd99b66 }));
    const suitMat = trackMat(new THREE.MeshLambertMaterial({ color: isZombie ? 0x334155 : 0x3f6212 }));
    const pantsMat = trackMat(new THREE.MeshLambertMaterial({ color: isZombie ? 0x1e293b : 0x365314 }));
    const darkMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x0f172a }));

    box(0.5, 0.65, 0.28, suitMat, 0, 1.15, 0);
    headGroup.position.set(0, 1.65, 0);
    box(0.3, 0.3, 0.3, skinMat, 0, 0, 0, headGroup);
    if (!isZombie) {
      box(0.34, 0.16, 0.34, suitMat, 0, 0.12, 0, headGroup);
    } else {
      const eyeRed = trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      box(0.22, 0.05, 0.04, eyeRed, 0, 0.03, -0.15, headGroup);
    }
    body.add(headGroup);

    for (const lx of [-0.14, 0.14]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.82, 0);
      box(0.18, 0.78, 0.2, pantsMat, 0, -0.39, 0, leg);
      body.add(leg);
      legs.push(leg);
    }
    for (const [idx, ax] of ([-0.34, 0.34] as const).entries()) {
      const arm = new THREE.Group();
      arm.position.set(ax, 1.4, 0);
      box(0.15, 0.58, 0.15, isZombie ? skinMat : suitMat, 0, -0.26, 0, arm);
      if (isZombie) {
        arm.rotation.x = 1.45; // outstretched zombie arms!
      } else if (idx === 1) {
        arm.rotation.x = 1.35;
        box(0.06, 0.08, 0.55, darkMat, 0, -0.52, -0.22, arm); // rifle!
      }
      body.add(arm);
      legs.push(arm);
    }
    seatAnchor.set(0, 1.75, 0);
  }

  return {
    root,
    seatAnchor,
    update: (_dt, state, phase) => {
      const isMoving = state === 'walk' || state === 'run' || state === 'flee';
      const amp = state === 'run' || state === 'flee' ? 0.65 : isMoving ? 0.42 : 0;
      const swing = isMoving ? Math.sin(phase) * amp : 0;

      if (legs.length === 2) {
        legs[0].rotation.x = swing;
        legs[1].rotation.x = -swing;
      } else if (legs.length >= 4) {
        if (kind === 'zombie' || kind === 'soldier') {
          legs[0].rotation.x = swing;
          legs[1].rotation.x = -swing;
        } else {
          legs[0].rotation.x = swing;
          legs[1].rotation.x = -swing;
          legs[2].rotation.x = -swing;
          legs[3].rotation.x = swing;
        }
      }

      if (wings.length === 2) {
        const flap = Math.sin(phase * 1.45) * 0.48 + 0.12;
        wings[0].rotation.z = flap;
        wings[1].rotation.z = -flap;
      }

      if (tailGroup) {
        tailGroup.rotation.y = Math.sin(phase * 0.7) * 0.24;
      }

      if (state === 'dance') {
        body.position.y = Math.abs(Math.sin(phase * 2.2)) * 0.28;
        body.rotation.y = Math.sin(phase * 1.1) * 0.35;
      } else if (state === 'attack') {
        headGroup.rotation.x = Math.sin(phase * 2.4) * 0.25;
        body.position.y = 0;
        body.rotation.y = 0;
      } else {
        headGroup.rotation.x = 0;
        body.position.y = isMoving ? Math.abs(Math.cos(phase)) * 0.08 : 0;
        body.rotation.y = 0;
      }
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
