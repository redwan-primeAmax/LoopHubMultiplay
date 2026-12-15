import * as THREE from 'three';
import { BlastFxPool } from './blastFx';
import { MAX_PROJECTILES, WATCH_CARS } from './constants';
import { ElectricArcFx } from './electricArcFx';
import { CoinDropState, ProjectileState, VisualEffectEvent, WatchCarState } from './types';

export class WatchSceneFxPool {
  private readonly projectileMeshes: THREE.Mesh[] = [];
  private readonly projectileMats: THREE.MeshBasicMaterial[] = [];
  private readonly railgunBeamGroup: THREE.Group;
  private readonly railgunOuterMat: THREE.MeshBasicMaterial;
  private readonly railgunInnerMat: THREE.MeshBasicMaterial;
  private readonly coinMesh: THREE.Group;
  public readonly electricFx: ElectricArcFx;
  public readonly blastFx: BlastFxPool;
  private railgunBeamTimer = 0;
  private railgunOrigin = new THREE.Vector3();
  private railgunHeading = 0;
  public maxActiveFx: number;

  constructor(
    scene: THREE.Scene,
    maxParticles: number,
    disposables: Array<{ dispose: () => void }>
  ) {
    this.maxActiveFx = maxParticles;
    this.electricFx = new ElectricArcFx(scene, disposables);
    this.blastFx = new BlastFxPool(scene, disposables);

    // Elongated bolt geometry for pulse/laser & missiles
    const boltGeo = new THREE.CylinderGeometry(0.14, 0.2, 1.35, 8);
    boltGeo.rotateX(Math.PI / 2);
    disposables.push(boltGeo);
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(boltGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.projectileMeshes.push(mesh);
      this.projectileMats.push(mat);
      disposables.push(mat);
    }

    // Physical Power Coin Drop mesh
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
    this.coinMesh.visible = false;
    scene.add(this.coinMesh);
    disposables.push(coinGeo, coinMat, coinRingGeo, coinRingMat);

    // Twin-Beam Blue Buster Railgun
    this.railgunBeamGroup = new THREE.Group();
    const outerBeamGeo = new THREE.CylinderGeometry(0.46, 0.3, 34, 12, 1, true);
    outerBeamGeo.rotateX(Math.PI / 2);
    outerBeamGeo.translate(0, 0, 17);
    this.railgunOuterMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9, transparent: true, opacity: 0.82,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
    });
    const innerBeamGeo = new THREE.CylinderGeometry(0.18, 0.12, 34, 10);
    innerBeamGeo.rotateX(Math.PI / 2);
    innerBeamGeo.translate(0, 0, 17);
    this.railgunInnerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 1.0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    for (const ox of [-0.24, 0.24]) {
      const outer = new THREE.Mesh(outerBeamGeo, this.railgunOuterMat);
      outer.position.set(ox, 0.56, 0);
      const inner = new THREE.Mesh(innerBeamGeo, this.railgunInnerMat);
      inner.position.set(ox, 0.56, 0);
      this.railgunBeamGroup.add(outer, inner);
    }
    this.railgunBeamGroup.visible = false;
    scene.add(this.railgunBeamGroup);
    disposables.push(outerBeamGeo, innerBeamGeo, this.railgunOuterMat, this.railgunInnerMat);
  }

  public get poolCapacity(): number {
    return 48;
  }

  private renderCarElectricArcs(car: WatchCarState): void {
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);

    // 1. Blue Buster Railgun 0->100% visible charging lightning between twin roof cannons
    if (car.railgunCharge > 0.05) {
      const charge = Math.min(1, car.railgunCharge);
      const yBase = 1.24;
      const rearX = car.x - fx * 0.25;
      const rearZ = car.z - fz * 0.25;
      const tipDist = 0.2 + charge * 1.15;
      const tipX = car.x + fx * tipDist;
      const tipZ = car.z + fz * tipDist;
      const arcCount = charge > 0.65 ? 5 : 3;
      for (let i = 0; i < arcCount; i++) {
        const s = (i % 2 === 0 ? 1 : -1) * 0.24;
        this.electricFx.addBolt(
          rearX + rx * s, yBase, rearZ + rz * s,
          tipX - rx * s * 0.5, yBase + 0.06, tipZ - rz * s * 0.5,
          6, 0.16 + charge * 0.2, true
        );
      }
      // Cross-arc bridging the twin muzzles at high charge
      if (charge > 0.4) {
        this.electricFx.addBolt(
          tipX - rx * 0.26, yBase, tipZ - rz * 0.26,
          tipX + rx * 0.26, yBase, tipZ + rz * 0.26,
          5, 0.18, true
        );
      }
    }

    // 2. Blue Lightning Spin Defense orbiting electric arcs
    if (car.shieldTimer > 0 && car.carId === 'bluewill') {
      this.electricFx.addChassisArcs(car.x, 0.35, car.z, 2.25, 4);
    }

    // 3. Electrified hit car crawling sparks
    if (car.electrifiedTimer > 0) {
      this.electricFx.addChassisArcs(car.x, 0.25, car.z, 1.35, 4);
    }
  }

  public syncAndStep(
    player: WatchCarState,
    rival: WatchCarState,
    projectiles: ProjectileState[],
    pendingEffects: VisualEffectEvent[],
    coinDrop: CoinDropState,
    dt: number
  ): void {
    this.electricFx.beginFrame(dt);
    this.renderCarElectricArcs(player);
    this.renderCarElectricArcs(rival);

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
      if (Math.hypot(p.vx, p.vz) > 0.1) {
        mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      }
      const carColor = WATCH_CARS[p.carId].glowColor;
      this.projectileMats[i].color.setHex(p.kind === 'mine' ? 0xf43f5e : carColor);
      if (p.kind === 'pulse' || p.kind === 'enemy_plasma') {
        mesh.scale.set(2.4, 2.4, 0.9);
        if (p.element === 'electric') this.electricFx.addChassisArcs(p.x, p.y - 0.3, p.z, 0.9, 2);
      } else if (p.kind === 'blue_rain') {
        mesh.scale.set(1.1, 1.1, 1.35);
        this.electricFx.addBolt(p.x, p.y, p.z, p.x - p.vx * 0.04, p.y - p.vy * 0.04, p.z - p.vz * 0.04, 4, 0.14, false);
      } else if (p.kind === 'mine') {
        const s = 1.8 + Math.sin(p.ttl * 10) * 0.25;
        mesh.scale.set(s, 0.6, s);
      } else {
        mesh.scale.set(0.85, 0.85, 1.65);
      }
    }

    for (let i = 0; i < pendingEffects.length; i++) {
      const ev = pendingEffects[i];
      if (ev.kind === 'railgun_beam') {
        this.railgunBeamTimer = 0.42;
        this.railgunOrigin.set(ev.x, ev.y, ev.z);
        this.railgunHeading = ev.heading;
        this.railgunBeamGroup.position.set(ev.x, ev.y, ev.z);
        this.railgunBeamGroup.rotation.y = ev.heading;
        this.railgunOuterMat.color.setHex(ev.color);
        this.railgunBeamGroup.visible = true;
        this.blastFx.spawnBlast(ev.x, ev.y, ev.z, ev.color, 1.1, 14);
      } else if (ev.kind === 'electric_blast' || ev.kind === 'shockwave') {
        this.blastFx.spawnBlast(ev.x, ev.y, ev.z, ev.color, ev.scale, Math.round(16 * ev.scale));
        this.electricFx.addChassisArcs(ev.x, ev.y, ev.z, 1.6 * ev.scale, 5);
      } else if (ev.kind === 'spark' || ev.kind === 'muzzle_flash') {
        this.blastFx.spawnBlast(ev.x, ev.y, ev.z, ev.color, ev.scale * 0.55, 8);
      } else if (ev.kind === 'electric_ring' || ev.kind === 'wind_trail' || ev.kind === 'dragon_aura') {
        this.blastFx.spawnBlast(ev.x, ev.y, ev.z, ev.color, ev.scale * 0.75, 10);
      }
    }

    if (this.railgunBeamTimer > 0) {
      this.railgunBeamTimer = Math.max(0, this.railgunBeamTimer - dt);
      const t = this.railgunBeamTimer / 0.42;
      this.railgunBeamGroup.scale.set(0.45 + t * 0.95, 0.45 + t * 0.95, 1);
      this.railgunOuterMat.opacity = t * 0.85;
      this.railgunInnerMat.opacity = t;
      const fx = Math.sin(this.railgunHeading);
      const fz = Math.cos(this.railgunHeading);
      // Crackling lightning wrapping along the live railgun beam!
      this.electricFx.addBolt(
        this.railgunOrigin.x, 1.15, this.railgunOrigin.z,
        this.railgunOrigin.x + fx * 28, 1.15, this.railgunOrigin.z + fz * 28,
        12, 0.65, true
      );
      if (this.railgunBeamTimer === 0) this.railgunBeamGroup.visible = false;
    }

    this.electricFx.commit();
    this.blastFx.step(dt);
  }
}
