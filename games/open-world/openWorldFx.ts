import * as THREE from 'three';
import { BlockKind, MissionCoin } from './types';

interface FxParticle {
  active: boolean;
  kind: 'wake' | 'splash' | 'spark' | 'debris' | 'fire';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  age: number;
  maxAge: number;
}

const MAX_FX = 140;

export class OpenWorldFxManager {
  private instWake: THREE.InstancedMesh;
  private instSpark: THREE.InstancedMesh;
  private instDebris: THREE.InstancedMesh;
  private particles: FxParticle[];
  private writeIdx = 0;
  private dummy = new THREE.Object3D();
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];

  constructor(private scene: THREE.Scene) {
    const wakeGeo = new THREE.RingGeometry(0.45, 0.95, 10);
    wakeGeo.rotateX(-Math.PI / 2);
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.45);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

    const debrisGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const debrisMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });

    this.ownedGeos.push(wakeGeo, sparkGeo, debrisGeo);
    this.ownedMats.push(wakeMat, sparkMat, debrisMat);

    this.instWake = new THREE.InstancedMesh(wakeGeo, wakeMat, MAX_FX);
    this.instSpark = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_FX);
    this.instDebris = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_FX);

    this.instWake.frustumCulled = false;
    this.instSpark.frustumCulled = false;
    this.instDebris.frustumCulled = false;

    scene.add(this.instWake, this.instSpark, this.instDebris);

    this.particles = Array.from({ length: MAX_FX }, () => ({
      active: false,
      kind: 'wake',
      x: 0,
      y: -80,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 1,
      age: 1,
      maxAge: 0.5,
    }));
  }

  private push(p: Omit<FxParticle, 'active' | 'age'>) {
    this.particles[this.writeIdx] = { ...p, active: true, age: 0 };
    this.writeIdx = (this.writeIdx + 1) % MAX_FX;
  }

  spawnBoatWake(x: number, z: number, rotY: number) {
    const bx = x + Math.sin(rotY) * 2.2;
    const bz = z + Math.cos(rotY) * 2.2;
    this.push({ kind: 'wake', x: bx, y: 0.14, z: bz, vx: 0, vy: 0, vz: 0, scale: 0.9, maxAge: 0.85 });
  }

  spawnSplashBurst(x: number, y: number, z: number, count = 6) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      this.push({
        kind: 'splash',
        x,
        y: Math.max(0.25, y),
        z,
        vx: Math.cos(a) * 3.5,
        vy: 3.5 + Math.random() * 2.5,
        vz: Math.sin(a) * 3.5,
        scale: 0.45,
        maxAge: 0.55,
      });
    }
  }

  spawnWheelieSparks(x: number, y: number, z: number, rotY: number) {
    const rx = x + Math.sin(rotY) * 1.1;
    const rz = z + Math.cos(rotY) * 1.1;
    for (let i = 0; i < 3; i++) {
      this.push({
        kind: 'spark',
        x: rx + (Math.random() - 0.5) * 0.3,
        y: y + 0.18,
        z: rz + (Math.random() - 0.5) * 0.3,
        vx: Math.sin(rotY) * 4 + (Math.random() - 0.5) * 2.5,
        vy: 2.2 + Math.random() * 2.5,
        vz: Math.cos(rotY) * 4 + (Math.random() - 0.5) * 2.5,
        scale: 0.9,
        maxAge: 0.32,
      });
    }
  }

  spawnDebrisBurst(x: number, y: number, z: number, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.push({
        kind: 'debris',
        x,
        y: y + 1.0,
        z,
        vx: Math.cos(a) * (3 + Math.random() * 4),
        vy: 4 + Math.random() * 5,
        vz: Math.sin(a) * (3 + Math.random() * 4),
        scale: 0.85,
        maxAge: 0.75,
      });
    }
  }

  spawnDragonEmbers(x: number, y: number, z: number) {
    this.push({
      kind: 'fire',
      x: x + (Math.random() - 0.5) * 0.6,
      y: y + (Math.random() - 0.5) * 0.4,
      z: z + (Math.random() - 0.5) * 0.6,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 1.8 + Math.random() * 2,
      vz: (Math.random() - 0.5) * 2.2,
      scale: 1.35,
      maxAge: 0.45,
    });
  }

  update(dt: number) {
    let wakeN = 0;
    let sparkN = 0;
    let debrisN = 0;

    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }
      const prog = p.age / p.maxAge;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'splash' || p.kind === 'debris' || p.kind === 'spark') {
        p.vy -= 14 * dt;
      }

      if (p.kind === 'wake' || p.kind === 'splash') {
        this.dummy.position.set(p.x, Math.max(0.1, p.y), p.z);
        this.dummy.rotation.set(0, 0, 0);
        const s = p.kind === 'wake' ? p.scale * (1 + prog * 1.9) : p.scale * (1 - prog * 0.5);
        this.dummy.scale.setScalar(s);
        this.dummy.updateMatrix();
        this.instWake.setMatrixAt(wakeN++, this.dummy.matrix);
      } else if (p.kind === 'spark' || p.kind === 'fire') {
        this.dummy.position.set(p.x, Math.max(0.08, p.y), p.z);
        this.dummy.rotation.set(p.age * 8, p.age * 5, 0);
        this.dummy.scale.setScalar(p.scale * (1 - prog * 0.7));
        this.dummy.updateMatrix();
        this.instSpark.setMatrixAt(sparkN++, this.dummy.matrix);
      } else {
        this.dummy.position.set(p.x, Math.max(0.2, p.y), p.z);
        this.dummy.rotation.set(p.age * 6, p.age * 4, p.age * 5);
        this.dummy.scale.setScalar(p.scale * (1 - prog * 0.6));
        this.dummy.updateMatrix();
        this.instDebris.setMatrixAt(debrisN++, this.dummy.matrix);
      }
    }

    this.instWake.count = wakeN;
    this.instSpark.count = sparkN;
    this.instDebris.count = debrisN;
    this.instWake.instanceMatrix.needsUpdate = true;
    this.instSpark.instanceMatrix.needsUpdate = true;
    this.instDebris.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.instWake, this.instSpark, this.instDebris);
    this.ownedGeos.forEach((g) => g.dispose());
    this.ownedMats.forEach((m) => m.dispose());
  }
}

/**
 * Attaches & animates Police Lightbar strobe beacon rig on police SUVs & choppers
 */
export function attachPoliceLightbarRig(root: THREE.Group, isHeli = false): {
  redMat: THREE.MeshBasicMaterial;
  blueMat: THREE.MeshBasicMaterial;
} {
  const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const blueMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
  const barY = isHeli ? 2.6 : 1.98;
  const barZ = isHeli ? 0.5 : -0.15;
  const red = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.2, 0.3), redMat);
  red.position.set(-0.28, barY, barZ);
  const blue = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.2, 0.3), blueMat);
  blue.position.set(0.28, barY, barZ);
  root.add(red, blue);
  return { redMat, blueMat };
}

export function updatePoliceLightbarRig(
  rig: { redMat: THREE.MeshBasicMaterial; blueMat: THREE.MeshBasicMaterial },
  elapsedSec: number
) {
  const redOn = Math.floor(elapsedSec * 7.5) % 2 === 0;
  rig.redMat.color.setHex(redOn ? 0xff2222 : 0x450a0a);
  rig.blueMat.color.setHex(redOn ? 0x172554 : 0x38bdf8);
}

/**
 * Procedural 3D Minecraft-style Block Mesh for Sandbox Mode
 */
export function createSandboxBlockMesh(kind: BlockKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'block_concrete') {
    const m = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
    m.position.y = 1.5;
    g.add(m);
  } else if (kind === 'block_grass') {
    const dirt = new THREE.Mesh(new THREE.BoxGeometry(3, 2.3, 3), new THREE.MeshLambertMaterial({ color: 0x78350f }));
    dirt.position.y = 1.15;
    const turf = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.72, 3.04), new THREE.MeshLambertMaterial({ color: 0x16a34a }));
    turf.position.y = 2.64;
    g.add(dirt, turf);
  } else if (kind === 'block_wood') {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), new THREE.MeshLambertMaterial({ color: 0xb45309 }));
    plank.position.y = 1.5;
    g.add(plank);
  } else {
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.0, 1.1), new THREE.MeshLambertMaterial({ color: 0x713f12 }));
    trunk.position.y = 1.5;
    const leaves = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.4, 3.0), new THREE.MeshLambertMaterial({ color: 0x15803d }));
    leaves.position.y = 4.0;
    g.add(trunk, leaves);
  }
  return g;
}

export function createMissionCoinMesh(coin: MissionCoin): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 0.25, 14),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.85,
    })
  );
  m.rotation.z = Math.PI / 2;
  m.position.set(coin.x, coin.y, coin.z);
  return m;
}
