import * as THREE from 'three';
import { WatchBattleSnapshot, WatchCarState } from './types';

interface BounceSpark {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface PuffParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  life: number;
  maxLife: number;
  color: number;
}

interface ScorchDecal {
  active: boolean;
  x: number;
  z: number;
  scale: number;
  life: number;
  maxLife: number;
}

const SPARK_COUNT = 28;
const PUFF_COUNT = 36;
const SCORCH_COUNT = 14;
const RING_COUNT = 16;

interface ShockRingFx {
  active: boolean;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  scale: number;
  maxScale: number;
  life: number;
  maxLife: number;
}

/**
 * Low-end CPU/GPU-safe pooled VFX extension:
 * - Only 3 InstancedMesh draw calls total for scorch decals, bouncing metal sparks,
 *   cooling steam, low-HP dark smoke, embers, phoenix wings, and Blood bat-wisps.
 */
export class WatchCarVfxExt {
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly puffMesh: THREE.InstancedMesh;
  private readonly scorchMesh: THREE.InstancedMesh;
  private readonly ringMesh: THREE.InstancedMesh;
  private readonly sparks: BounceSpark[] = [];
  private readonly puffs: PuffParticle[] = [];
  private readonly scorches: ScorchDecal[] = [];
  private readonly rings: ShockRingFx[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private sparkIdx = 0;
  private puffIdx = 0;
  private scorchIdx = 0;
  private ringIdx = 0;
  private emitAcc = 0;

  constructor(scene: THREE.Scene, disposables: Array<{ dispose: () => void }>) {
    // 1. Gravity-bouncing 3D metal sparks (1 draw call)
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.24);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 2. Multi-purpose element wisps / steam / damage smoke / embers (1 draw call)
    const puffGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const puffMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, PUFF_COUNT);
    this.puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 3. Fading ground scorch/crack rings from heavy impacts (1 draw call)
    const scorchGeo = new THREE.RingGeometry(0.25, 1.35, 14);
    scorchGeo.rotateX(-Math.PI / 2);
    const scorchMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.scorchMesh = new THREE.InstancedMesh(scorchGeo, scorchMat, SCORCH_COUNT);
    this.scorchMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparks.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5 });
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
    }
    for (let i = 0; i < PUFF_COUNT; i++) {
      this.puffs.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, scale: 1, life: 0, maxLife: 0.6, color: 0xffffff });
      this.puffMesh.setMatrixAt(i, this.dummy.matrix);
      this.puffMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
    }
    for (let i = 0; i < SCORCH_COUNT; i++) {
      this.scorches.push({ active: false, x: 0, z: 0, scale: 1, life: 0, maxLife: 2.6 });
      this.scorchMesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.puffMesh.instanceMatrix.needsUpdate = true;
    this.scorchMesh.instanceMatrix.needsUpdate = true;

    // 4. Multi-use shock rings: railgun/cannon muzzle rings, Avan landing ring, Blood vortex, wall-hit flat ring (1 draw call)
    const ringGeo = new THREE.RingGeometry(0.68, 0.92, 20);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, RING_COUNT);
    this.ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < RING_COUNT; i++) {
      this.rings.push({ active: false, x: 0, y: 0, z: 0, rotX: -Math.PI / 2, rotY: 0, scale: 0.2, maxScale: 3, life: 0, maxLife: 0.45 });
      this.ringMesh.setMatrixAt(i, this.dummy.matrix);
      this.ringMesh.setColorAt(i, this.tmpColor.setHex(0x38bdf8));
    }
    this.ringMesh.instanceMatrix.needsUpdate = true;

    scene.add(this.sparkMesh, this.puffMesh, this.scorchMesh, this.ringMesh);
    disposables.push(sparkGeo, sparkMat, puffGeo, puffMat, scorchGeo, scorchMat, ringGeo, ringMat);
  }

  private spawnSpark(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.sparkIdx];
      this.sparkIdx = (this.sparkIdx + 1) % SPARK_COUNT;
      const a = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 6.5;
      s.active = true;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = Math.cos(a) * spd;
      s.vy = 2.8 + Math.random() * 4.2;
      s.vz = Math.sin(a) * spd;
      s.life = 0.42 + Math.random() * 0.25;
      s.maxLife = s.life;
    }
  }

  private spawnPuff(x: number, y: number, z: number, color: number, scale: number, life: number, vy = 1.4): void {
    const p = this.puffs[this.puffIdx];
    this.puffIdx = (this.puffIdx + 1) % PUFF_COUNT;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.5;
    p.y = y;
    p.z = z + (Math.random() - 0.5) * 0.5;
    p.vx = (Math.random() - 0.5) * 1.8;
    p.vy = vy + Math.random() * 1.1;
    p.vz = (Math.random() - 0.5) * 1.8;
    p.scale = scale;
    p.life = life;
    p.maxLife = life;
    p.color = color;
    this.puffMesh.setColorAt(this.puffIdx === 0 ? PUFF_COUNT - 1 : this.puffIdx - 1, this.tmpColor.setHex(color));
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    color: number,
    maxScale: number,
    life = 0.42,
    rotX = -Math.PI / 2,
    rotY = 0
  ): void {
    const idx = this.ringIdx;
    this.ringIdx = (this.ringIdx + 1) % RING_COUNT;
    const r = this.rings[idx];
    r.active = true;
    r.x = x;
    r.y = y;
    r.z = z;
    r.rotX = rotX;
    r.rotY = rotY;
    r.scale = 0.25;
    r.maxScale = maxScale;
    r.life = life;
    r.maxLife = life;
    this.ringMesh.setColorAt(idx, this.tmpColor.setHex(color));
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
  }

  private spawnScorch(x: number, z: number, scale: number): void {
    const sc = this.scorches[this.scorchIdx];
    this.scorchIdx = (this.scorchIdx + 1) % SCORCH_COUNT;
    sc.active = true;
    sc.x = x;
    sc.z = z;
    sc.scale = scale;
    sc.life = 2.4;
    sc.maxLife = 2.4;
  }

  private emitCarAmbient(car: WatchCarState): void {
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const hpRatio = car.maxHp > 0 ? car.hp / car.maxHp : 1;

    // Damage smoke (<50% light gray, <25% dark crimson-gray)
    if (hpRatio < 0.5) {
      this.spawnPuff(car.x - fx * 1.0, 0.85, car.z - fz * 1.0, hpRatio < 0.25 ? 0x1e293b : 0x64748b, 0.9, 0.85, 1.9);
    }

    // Railgun cooling steam after firing
    if (car.railgunFireTimer > 0.05) {
      this.spawnPuff(car.x, 1.35, car.z, 0xe0f2fe, 1.15, 0.65, 2.3);
    }

    // Charge implosion wisps / element aura particles
    if (car.railgunCharge > 0.1 || car.dragonTimer > 0 || car.boostTimer > 0) {
      const col =
        car.carId === 'blood'
          ? 0xdc2626
          : car.carId === 'avan'
            ? 0xf97316
            : 0x38bdf8;
      this.spawnPuff(car.x - fx * 1.4, 0.65, car.z - fz * 1.4, col, car.dragonTimer > 0 ? 1.35 : 0.8, 0.5, 1.3);
    }

    // Blood bat-wisps when Phantom Blood or Phantom Booster active
    if (car.carId === 'blood' && (car.dragonTimer > 0 || car.boostTimer > 0)) {
      this.spawnPuff(car.x - fx * 1.2, 0.95, car.z - fz * 1.2, 0x18181b, 0.95, 0.55, 2.0);
    }

    // Drill friction sparks + vortex rings when Blood Phantom Screw / Dark Glow active
    if (car.carId === 'blood' && car.drillAttackTimer > 0) {
      this.spawnSpark(car.x, 0.45, car.z, 2);
    }
    if (car.carId === 'blood' && car.railgunCharge > 0.1) {
      this.spawnRing(car.x, 0.08, car.z, 0xdc2626, 2.8 + car.railgunCharge * 1.4, 0.36);
    }
    // Railgun / cannon muzzle expanding rings on release
    if (car.railgunFireTimer > 0.3) {
      const col = car.carId === 'blood' ? 0xef4444 : car.carId === 'avan' ? 0xf97316 : 0x38bdf8;
      this.spawnRing(car.x + fx * 2.2, 1.1, car.z + fz * 2.2, col, 3.2, 0.32, 0, car.heading);
    }
    // Avan Spin Jump thrust ring
    if (car.carId === 'avan' && car.dodgeTimer > 0.05) {
      this.spawnRing(car.x, 0.15, car.z, 0xfb923c, 2.4, 0.28);
    }
    // Shield impact ripple halo
    if (car.shieldTimer > 0 && car.hitFlashTimer > 0) {
      this.spawnRing(car.x, 0.9, car.z, 0x38bdf8, 2.9, 0.3);
    }
    // Bluewill louver / charge implosion wisps
    if (car.carId === 'bluewill' && (car.sideBayOpen > 0.35 || car.railgunCharge > 0.15)) {
      this.spawnPuff(car.x + fx * 0.6, 0.95, car.z + fz * 0.6, 0x7dd3fc, 0.55, 0.35, 0.9);
    }
  }

  public step(snap: WatchBattleSnapshot, dt: number): void {
    // Process incoming heavy effect events for scorch decals & bouncing sparks
    for (let i = 0; i < snap.pendingEffects.length; i++) {
      const ev = snap.pendingEffects[i];
      if (ev.kind === 'electric_blast' || ev.kind === 'shockwave') {
        this.spawnScorch(ev.x, ev.z, Math.min(1.6, Math.max(0.7, ev.scale * 0.65)));
        this.spawnRing(ev.x, Math.max(0.12, ev.y * 0.35), ev.z, ev.color, Math.min(4.2, ev.scale * 2.1), 0.38);
        this.spawnSpark(ev.x, Math.max(0.35, ev.y), ev.z, 5);
      } else if (ev.kind === 'muzzle_flash') {
        this.spawnRing(ev.x, ev.y, ev.z, ev.color, 1.5, 0.22, 0, ev.heading);
      } else if (ev.kind === 'spark') {
        this.spawnSpark(ev.x, Math.max(0.25, ev.y), ev.z, 2);
      }
    }

    // Throttled ambient emission (light on low-end CPUs)
    this.emitAcc += dt;
    if (this.emitAcc >= 0.08) {
      this.emitAcc = 0;
      this.emitCarAmbient(snap.player);
      this.emitCarAmbient(snap.rival);
    }

    // Step sparks with gravity bounce
    let sparksDirty = false;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      sparksDirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      s.vy -= 18 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.06) {
        s.y = 0.06;
        s.vy = Math.abs(s.vy) * 0.42;
        s.vx *= 0.72;
        s.vz *= 0.72;
      }
      const k = Math.max(0.05, s.life / s.maxLife);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(0, Math.atan2(s.vx, s.vz), 0);
      this.dummy.scale.setScalar(k);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (sparksDirty) this.sparkMesh.instanceMatrix.needsUpdate = true;

    // Step puffs
    let puffsDirty = false;
    for (let i = 0; i < PUFF_COUNT; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      puffsDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.puffMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      const sc = p.scale * (0.65 + t * 0.9) * (1 - t * 0.55);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(t * 2, t * 1.4, 0);
      this.dummy.scale.setScalar(Math.max(0.01, sc));
      this.dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (puffsDirty) this.puffMesh.instanceMatrix.needsUpdate = true;

    // Step ground scorch decals
    let scorchDirty = false;
    for (let i = 0; i < SCORCH_COUNT; i++) {
      const sc = this.scorches[i];
      if (!sc.active) continue;
      scorchDirty = true;
      sc.life -= dt;
      if (sc.life <= 0) {
        sc.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.scorchMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const k = Math.min(1, sc.life / 0.8);
      this.dummy.position.set(sc.x, 0.028, sc.z);
      this.dummy.rotation.set(0, i * 0.7, 0);
      this.dummy.scale.setScalar(sc.scale * k);
      this.dummy.updateMatrix();
      this.scorchMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (scorchDirty) this.scorchMesh.instanceMatrix.needsUpdate = true;

    // Step expanding shock/muzzle/vortex rings
    let ringDirty = false;
    for (let i = 0; i < RING_COUNT; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      ringDirty = true;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.ringMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      const sc = r.scale + (r.maxScale - r.scale) * prog;
      this.dummy.position.set(r.x, r.y, r.z);
      this.dummy.rotation.set(r.rotX, r.rotY, 0);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.ringMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (ringDirty) this.ringMesh.instanceMatrix.needsUpdate = true;
  }
}
