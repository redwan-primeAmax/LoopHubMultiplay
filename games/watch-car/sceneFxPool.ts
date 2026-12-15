import * as THREE from 'three';
import { MAX_PROJECTILES, WATCH_CARS } from './constants';
import { CoinDropState, ProjectileState, VisualEffectEvent } from './types';

interface PooledFx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  vy: number;
  growRate: number;
  baseScale: number;
}

export class WatchSceneFxPool {
  private readonly projectileMeshes: THREE.Mesh[] = [];
  private readonly projectileMats: THREE.MeshBasicMaterial[] = [];
  private readonly fxPool: PooledFx[] = [];
  private readonly railgunBeamGroup: THREE.Group;
  private readonly railgunOuterMat: THREE.MeshBasicMaterial;
  private readonly railgunInnerMat: THREE.MeshBasicMaterial;
  private readonly coinMesh: THREE.Group;
  private railgunBeamTimer = 0;
  public maxActiveFx: number;

  constructor(
    scene: THREE.Scene,
    maxParticles: number,
    disposables: Array<{ dispose: () => void }>
  ) {
    this.maxActiveFx = maxParticles;

    const projGeo = new THREE.SphereGeometry(0.45, 10, 8);
    disposables.push(projGeo);
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(projGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.projectileMeshes.push(mesh);
      this.projectileMats.push(mat);
      disposables.push(mat);
    }

    // Physical Power Coin Drop mesh on center ring
    this.coinMesh = new THREE.Group();
    const coinGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.22, 24);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const coinRingGeo = new THREE.TorusGeometry(1.65, 0.1, 8, 24);
    coinRingGeo.rotateX(Math.PI / 2);
    const coinRingMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, blending: THREE.AdditiveBlending });
    const disc = new THREE.Mesh(coinGeo, coinMat);
    const halo = new THREE.Mesh(coinRingGeo, coinRingMat);
    halo.position.y = -0.6;
    this.coinMesh.add(disc, halo);
    this.coinMesh.position.set(0, 1.0, 0);
    this.coinMesh.visible = false;
    scene.add(this.coinMesh);
    disposables.push(coinGeo, coinMat, coinRingGeo, coinRingMat);

    this.railgunBeamGroup = new THREE.Group();
    const outerBeamGeo = new THREE.CylinderGeometry(0.42, 0.28, 34, 12, 1, true);
    outerBeamGeo.rotateX(Math.PI / 2);
    outerBeamGeo.translate(0, 0, 17);
    this.railgunOuterMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9, transparent: true, opacity: 0.78,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
    });
    const innerBeamGeo = new THREE.CylinderGeometry(0.16, 0.1, 34, 10);
    innerBeamGeo.rotateX(Math.PI / 2);
    innerBeamGeo.translate(0, 0, 17);
    this.railgunInnerMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff, transparent: true, opacity: 0.98,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    for (const ox of [-0.24, 0.24]) {
      const outer = new THREE.Mesh(outerBeamGeo, this.railgunOuterMat);
      outer.position.set(ox, 0.48, 0);
      const inner = new THREE.Mesh(innerBeamGeo, this.railgunInnerMat);
      inner.position.set(ox, 0.48, 0);
      this.railgunBeamGroup.add(outer, inner);
    }
    this.railgunBeamGroup.visible = false;
    scene.add(this.railgunBeamGroup);
    disposables.push(outerBeamGeo, innerBeamGeo, this.railgunOuterMat, this.railgunInnerMat);

    const ringGeo = new THREE.RingGeometry(0.75, 1.0, 22);
    ringGeo.rotateX(-Math.PI / 2);
    disposables.push(ringGeo);
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8, transparent: true, opacity: 0,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      disposables.push(mat);
      this.fxPool.push({ mesh, mat, active: false, age: 0, maxAge: 0.4, vy: 0, growRate: 6, baseScale: 1 });
    }
  }

  public get poolCapacity(): number {
    return this.fxPool.length;
  }

  private spawnRingFx(x: number, y: number, z: number, color: number, baseScale: number, growRate: number, maxAge: number): void {
    for (let i = 0; i < this.maxActiveFx; i++) {
      const fx = this.fxPool[i];
      if (!fx.active) {
        fx.active = true; fx.age = 0; fx.maxAge = maxAge; fx.vy = 0.4;
        fx.growRate = growRate; fx.baseScale = baseScale;
        fx.mat.color.setHex(color); fx.mat.opacity = 0.92;
        fx.mesh.position.set(x, y, z); fx.mesh.scale.setScalar(baseScale); fx.mesh.visible = true;
        return;
      }
    }
  }

  public syncAndStep(
    projectiles: ProjectileState[],
    pendingEffects: VisualEffectEvent[],
    coinDrop: CoinDropState,
    dt: number
  ): void {
    this.coinMesh.visible = coinDrop.active;
    if (coinDrop.active) {
      this.coinMesh.position.set(coinDrop.x, 1.05 + Math.sin(coinDrop.ttl * 5) * 0.2, coinDrop.z);
      this.coinMesh.rotation.y += dt * 4.5;
    }

    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      const mesh = this.projectileMeshes[i];
      if (!p.active) { mesh.visible = false; continue; }
      mesh.visible = true;
      mesh.position.set(p.x, p.y, p.z);
      const carColor = WATCH_CARS[p.carId].glowColor;
      this.projectileMats[i].color.setHex(p.kind === 'mine' ? 0xf43f5e : carColor);
      const isHeavy = p.kind === 'pulse' || p.kind === 'enemy_plasma' || p.kind === 'mine';
      mesh.scale.setScalar(p.kind === 'mine' ? 1.35 + Math.sin(p.ttl * 10) * 0.2 : isHeavy ? 1.5 : 0.78);
    }

    for (let i = 0; i < pendingEffects.length; i++) {
      const ev = pendingEffects[i];
      if (ev.kind === 'railgun_beam') {
        this.railgunBeamTimer = 0.36;
        this.railgunBeamGroup.position.set(ev.x, ev.y, ev.z);
        this.railgunBeamGroup.rotation.y = ev.heading;
        this.railgunOuterMat.color.setHex(ev.color);
        this.railgunBeamGroup.visible = true;
        this.spawnRingFx(ev.x, 0.35, ev.z, ev.color, 1.0, 9.5, 0.36);
      } else if (ev.kind === 'shockwave') {
        this.spawnRingFx(ev.x, 0.35, ev.z, ev.color, 0.9, 14.0 * ev.scale, 0.42);
      } else if (ev.kind === 'electric_ring') {
        this.spawnRingFx(ev.x, 0.4, ev.z, ev.color, 0.8, 9.5, 0.36);
      } else if (ev.kind === 'wind_trail') {
        this.spawnRingFx(ev.x, 0.25, ev.z, ev.color, 0.7, 5.5, 0.28);
      } else if (ev.kind === 'dragon_aura') {
        this.spawnRingFx(ev.x, 0.4, ev.z, 0xfacc15, 1.2, 16.0, 0.5);
      } else if (ev.kind === 'spark') {
        this.spawnRingFx(ev.x, 0.5, ev.z, ev.color, 0.5, 7.0, 0.22);
      }
    }

    if (this.railgunBeamTimer > 0) {
      this.railgunBeamTimer = Math.max(0, this.railgunBeamTimer - dt);
      const t = this.railgunBeamTimer / 0.36;
      this.railgunBeamGroup.scale.set(0.45 + t * 0.9, 0.45 + t * 0.9, 1);
      this.railgunOuterMat.opacity = t * 0.8;
      this.railgunInnerMat.opacity = t * 0.98;
      if (this.railgunBeamTimer === 0) this.railgunBeamGroup.visible = false;
    }

    for (let i = 0; i < this.fxPool.length; i++) {
      const fx = this.fxPool[i];
      if (!fx.active) continue;
      fx.age += dt;
      if (fx.age >= fx.maxAge) { fx.active = false; fx.mesh.visible = false; continue; }
      const p = fx.age / fx.maxAge;
      fx.mesh.position.y += fx.vy * dt;
      fx.mesh.scale.setScalar(fx.baseScale + fx.growRate * fx.age);
      fx.mat.opacity = (1 - p) * 0.88;
    }
  }
}
