import * as THREE from 'three';

export interface BlueRainMissileState {
  active: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
}

interface TrailPuff {
  life: number; maxLife: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  baseScale: number;
}

const TRAIL_COUNT = 120;
const EMIT_INTERVAL = 0.016;
const FWD = new THREE.Vector3(0, 0, 1);
const COLOR_HOT = new THREE.Color(0xe0f7ff);
const COLOR_MID = new THREE.Color(0x38bdf8);
const COLOR_TAIL = new THREE.Color(0x0284c7);

export class BlueRainMissileFx {
  private readonly missiles: THREE.Group[] = [];
  private readonly thrusters: THREE.Mesh[] = [];
  private readonly emitAccums: Float32Array;
  private readonly trailMesh: THREE.InstancedMesh;
  private readonly puffs: TrailPuff[] = [];
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  private trailCursor = 0;
  private elapsed = 0;

  constructor(scene: THREE.Scene, maxMissiles: number, disposables: Array<{ dispose: () => void }>) {
    const count = Math.max(1, maxMissiles);
    this.emitAccums = new Float32Array(count);

    // Bold ~1.15m anime homing missile geometries oriented along +Z (tip +0.65m to thruster -0.50m)
    const bodyGeo = new THREE.CylinderGeometry(0.085, 0.105, 0.62, 10).rotateX(Math.PI / 2);
    const noseGeo = new THREE.ConeGeometry(0.088, 0.34, 10).rotateX(Math.PI / 2);
    const bandGeo = new THREE.CylinderGeometry(0.102, 0.102, 0.08, 10).rotateX(Math.PI / 2);
    const finHGeo = new THREE.BoxGeometry(0.30, 0.022, 0.20);
    const finVGeo = new THREE.BoxGeometry(0.022, 0.30, 0.20);
    const thrusterGeo = new THREE.ConeGeometry(0.095, 0.28, 10).rotateX(-Math.PI / 2);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1, metalness: 0.78, roughness: 0.24, emissive: 0x0c4a6e, emissiveIntensity: 0.35,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x00f0ff, emissiveIntensity: 1.85, metalness: 0.15, roughness: 0.15,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8, emissive: 0x0ea5e9, emissiveIntensity: 0.45, metalness: 0.55, roughness: 0.3,
    });
    const thrusterMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const puffGeo = new THREE.SphereGeometry(0.15, 7, 6);
    const puffMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
    });

    disposables.push(
      bodyGeo, noseGeo, bandGeo, finHGeo, finVGeo, thrusterGeo, puffGeo,
      bodyMat, noseMat, finMat, thrusterMat, puffMat
    );

    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const nose = new THREE.Mesh(noseGeo, noseMat); nose.position.z = 0.48;
      const band = new THREE.Mesh(bandGeo, noseMat); band.position.z = 0.20;
      const finH = new THREE.Mesh(finHGeo, finMat); finH.position.z = -0.21;
      const finV = new THREE.Mesh(finVGeo, finMat); finV.position.z = -0.21;
      const thruster = new THREE.Mesh(thrusterGeo, thrusterMat); thruster.position.z = -0.37;

      group.add(body, nose, band, finH, finV, thruster);
      group.visible = false;
      scene.add(group);
      this.missiles.push(group);
      this.thrusters.push(thruster);
    }

    this.trailMesh = new THREE.InstancedMesh(puffGeo, puffMat, TRAIL_COUNT);
    this.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.trailMesh.frustumCulled = false;

    for (let i = 0; i < TRAIL_COUNT; i++) {
      this.puffs.push({ life: 0, maxLife: 0.36, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, baseScale: 1 });
      this.trailMesh.setMatrixAt(i, this.zeroMat);
      this.trailMesh.setColorAt(i, COLOR_MID);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
    scene.add(this.trailMesh);
  }

  private spawnPuff(x: number, y: number, z: number, dx: number, dy: number, dz: number): void {
    const p = this.puffs[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % TRAIL_COUNT;
    const jx = (Math.random() - 0.5) * 0.16;
    const jy = (Math.random() - 0.5) * 0.16;
    const jz = (Math.random() - 0.5) * 0.16;
    p.maxLife = 0.28 + Math.random() * 0.16;
    p.life = p.maxLife;
    p.x = x - dx * 0.48 + jx * 0.35;
    p.y = y - dy * 0.48 + jy * 0.35;
    p.z = z - dz * 0.48 + jz * 0.35;
    p.vx = -dx * 1.4 + jx * 2.2;
    p.vy = -dy * 1.4 + 0.45 + jy * 1.8;
    p.vz = -dz * 1.4 + jz * 2.2;
    p.baseScale = 0.75 + Math.random() * 0.35;
  }

  public syncMissiles(missiles: BlueRainMissileState[], dt: number): void {
    const step = Math.min(Math.max(dt, 0), 0.1);
    this.elapsed += step;

    for (let i = 0; i < this.missiles.length; i++) {
      const mesh = this.missiles[i];
      const state = missiles[i];
      if (!state || !state.active) {
        mesh.visible = false;
        this.emitAccums[i] = 0;
        continue;
      }

      mesh.visible = true;
      mesh.position.set(state.x, state.y, state.z);
      this.tmpDir.set(state.vx, state.vy, state.vz);
      const speedSq = this.tmpDir.lengthSq();
      if (speedSq > 1e-6) {
        this.tmpDir.multiplyScalar(1 / Math.sqrt(speedSq));
        mesh.quaternion.setFromUnitVectors(FWD, this.tmpDir);
      } else {
        this.tmpDir.copy(FWD);
      }

      const flicker = 0.85 + 0.3 * Math.sin(this.elapsed * 42 + i * 1.7);
      this.thrusters[i].scale.set(flicker, flicker, 0.8 + flicker * 0.55);

      this.emitAccums[i] += step;
      let emitted = 0;
      while (this.emitAccums[i] >= EMIT_INTERVAL && emitted < 3) {
        this.emitAccums[i] -= EMIT_INTERVAL;
        this.spawnPuff(state.x, state.y, state.z, this.tmpDir.x, this.tmpDir.y, this.tmpDir.z);
        emitted++;
      }
    }

    this.tmpQuat.identity();
    for (let i = 0; i < TRAIL_COUNT; i++) {
      const p = this.puffs[i];
      if (p.life <= 0) { this.trailMesh.setMatrixAt(i, this.zeroMat); continue; }
      p.life -= step;
      if (p.life <= 0) { p.life = 0; this.trailMesh.setMatrixAt(i, this.zeroMat); continue; }
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.z += p.vz * step;
      const t = 1 - p.life / p.maxLife;
      const s = p.baseScale * (0.65 + t * 2.15);
      this.tmpPos.set(p.x, p.y, p.z);
      this.tmpScale.set(s, s, s);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.trailMesh.setMatrixAt(i, this.tmpMat);

      if (t < 0.35) this.tmpColor.lerpColors(COLOR_HOT, COLOR_MID, t / 0.35);
      else this.tmpColor.lerpColors(COLOR_MID, COLOR_TAIL, (t - 0.35) / 0.65);
      this.trailMesh.setColorAt(i, this.tmpColor.multiplyScalar((1 - t) * (1 - t)));
    }

    this.trailMesh.instanceMatrix.needsUpdate = true;
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
  }
}
