import * as THREE from 'three';
import { cloneWeaponWithCartoonMaterial, loadWeaponGlbTemplate } from './carGlbLoader';
import { MAX_PROJECTILES, WATCH_CARS } from './constants';
import { ElectricArcFx } from './electricArcFx';
import { CoinDropState, ProjectileState, VisualEffectEvent, WatchCarState } from './types';
import { AnimeImpactBlastFx } from './weapons/animeImpactBlastFx';
import { BlueRainMissileFx, BlueRainMissileState } from './weapons/blueRainMissileFx';
import { ElectricOrbInput, ElectricPulseBombFx } from './weapons/electricPulseBombFx';
import { PulseLaserBoltInput, PulseLaserFx } from './weapons/pulseLaserFx';
import { RailgunBeamFx } from './weapons/railgunBeamFx';

const MAX_MINES = 8;

export class WatchSceneFxPool {
  private readonly pulseLaserFx: PulseLaserFx;
  private readonly pulseBombFx: ElectricPulseBombFx;
  private readonly blueRainFx: BlueRainMissileFx;
  private readonly railgunBeamFx: RailgunBeamFx;
  private readonly impactBlastFx: AnimeImpactBlastFx;
  private readonly chassisElectricFx: ElectricArcFx;
  private readonly mineMeshes: THREE.Group[] = [];
  private readonly coinMesh: THREE.Group;

  private readonly boltPool: PulseLaserBoltInput[] = [];
  private readonly orbPool: ElectricOrbInput[] = [];
  private readonly missilePool: BlueRainMissileState[] = [];
  public maxActiveFx: number;

  constructor(
    scene: THREE.Scene,
    maxParticles: number,
    disposables: Array<{ dispose: () => void }>
  ) {
    this.maxActiveFx = maxParticles;
    this.pulseLaserFx = new PulseLaserFx(scene, MAX_PROJECTILES, disposables);
    this.pulseBombFx = new ElectricPulseBombFx(scene, MAX_PROJECTILES, disposables);
    this.blueRainFx = new BlueRainMissileFx(scene, MAX_PROJECTILES, disposables);
    this.railgunBeamFx = new RailgunBeamFx(scene, disposables);
    this.impactBlastFx = new AnimeImpactBlastFx(scene, disposables);
    this.chassisElectricFx = new ElectricArcFx(scene, disposables);

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.boltPool.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, color: 0x38bdf8, isHeavy: false });
      this.orbPool.push({ active: false, x: 0, y: 0, z: 0, color: 0x38bdf8 });
      this.missilePool.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
    }

    // Phantom Spider drones (for Blood's track traps)
    const fallbackGeo = new THREE.CylinderGeometry(0.45, 0.55, 0.2, 8);
    const fallbackMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, blending: THREE.AdditiveBlending });
    const glowRingGeo = new THREE.RingGeometry(0.58, 0.72, 20);
    glowRingGeo.rotateX(-Math.PI / 2);
    const glowRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(fallbackGeo, fallbackMat, glowRingGeo, glowRingMat);

    for (let i = 0; i < MAX_MINES; i++) {
      const group = new THREE.Group();
      const fb = new THREE.Mesh(fallbackGeo, fallbackMat);
      const ring = new THREE.Mesh(glowRingGeo, glowRingMat);
      ring.position.y = 0.04;
      group.add(fb, ring);
      group.visible = false;
      scene.add(group);
      this.mineMeshes.push(group);
    }

    void loadWeaponGlbTemplate('blood_phantom_spider.glb', 1.15, true).then((template) => {
      if (!template) return;
      for (const group of this.mineMeshes) {
        const spider = cloneWeaponWithCartoonMaterial(template, 0x27272a, 0xef4444, 0.32, disposables);
        // Hide fallback cylinder once GLB spider is attached
        if (group.children[0]) group.children[0].visible = false;
        group.add(spider);
      }
    });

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
  }

  public get poolCapacity(): number {
    return 48;
  }

  private renderCarElectricFx(car: WatchCarState): void {
    if (car.railgunCharge > 0.04) {
      if (car.carId === 'blood') {
        // Dark Glow 3s wavy crimson energy ripples around turret
        const waveR = 1.15 + Math.sin(car.darkGlowWaveTimer * 12) * 0.45 + car.railgunCharge * 1.1;
        this.chassisElectricFx.addChassisArcs(car.x, 1.45, car.z, waveR, 6);
        if (Math.sin(car.darkGlowWaveTimer * 18) > 0.72) {
          this.pulseBombFx.spawnEmpDome(car.x, 1.4, car.z, 0xef4444);
        }
      } else {
        this.railgunBeamFx.renderChargeLightning(car.x, car.z, car.heading, car.railgunCharge);
      }
    }
    if (car.gunPhase === 'opening' && car.gunCharge > 0.15) {
      this.chassisElectricFx.addChassisArcs(car.x, 0.78, car.z, 1.4 + car.gunCharge * 0.5, 4);
    }
    if (car.lightningStreamActive && car.carId === 'bluewill') {
      const fx = Math.sin(car.heading);
      const fz = Math.cos(car.heading);
      for (let step = 2; step <= 20; step += 3.5) {
        this.chassisElectricFx.addChassisArcs(car.x + fx * step, 0.85, car.z + fz * step, 1.1, 4);
      }
    }
    if (car.shieldTimer > 0 && car.carId === 'bluewill') {
      this.chassisElectricFx.addChassisArcs(car.x, 0.45, car.z, 2.05, 5);
    }
    if (car.electrifiedTimer > 0) {
      this.chassisElectricFx.addChassisArcs(car.x, 0.35, car.z, 1.55, 5);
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
    this.railgunBeamFx.beginFrame(dt);
    this.chassisElectricFx.beginFrame(dt);
    this.renderCarElectricFx(player);
    this.renderCarElectricFx(rival);

    this.coinMesh.visible = coinDrop.active;
    if (coinDrop.active) {
      this.coinMesh.position.set(coinDrop.x, 1.05 + Math.sin(coinDrop.ttl * 5) * 0.2, coinDrop.z);
      this.coinMesh.rotation.y += dt * 4.5;
    }

    let boltCount = 0;
    let orbCount = 0;
    let missileCount = 0;
    let mineCount = 0;

    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p.active) continue;
      const color = WATCH_CARS[p.carId].glowColor;

      if (p.kind === 'blue_rain' || p.kind === 'homing_missile') {
        const m = this.missilePool[missileCount++];
        m.active = true;
        m.x = p.x; m.y = p.y; m.z = p.z;
        m.vx = p.vx; m.vy = p.vy; m.vz = p.vz;
      } else if (p.kind === 'pulse' || p.kind === 'enemy_plasma' || p.kind === 'fire_rain') {
        const o = this.orbPool[orbCount++];
        o.active = true;
        o.x = p.x; o.y = p.y; o.z = p.z;
        o.color = color;
      } else if (p.kind === 'mine') {
        if (mineCount < MAX_MINES) {
          const m = this.mineMeshes[mineCount++];
          m.visible = true;
          m.position.set(p.x, 0.04, p.z);
          m.rotation.y += dt * 2.4;
          const s = 1 + Math.sin(p.ttl * 10) * 0.1;
          m.scale.set(s, s, s);
        }
      } else {
        const b = this.boltPool[boltCount++];
        b.active = true;
        b.x = p.x; b.y = p.y; b.z = p.z;
        b.vx = p.vx; b.vy = p.vy; b.vz = p.vz;
        b.color = color;
        b.isHeavy = p.carId === 'avan';
      }
    }

    for (let i = boltCount; i < MAX_PROJECTILES; i++) this.boltPool[i].active = false;
    for (let i = orbCount; i < MAX_PROJECTILES; i++) this.orbPool[i].active = false;
    for (let i = missileCount; i < MAX_PROJECTILES; i++) this.missilePool[i].active = false;
    for (let i = mineCount; i < MAX_MINES; i++) this.mineMeshes[i].visible = false;

    this.pulseLaserFx.syncBolts(this.boltPool, dt);
    this.pulseBombFx.syncOrbs(this.orbPool, dt);
    this.blueRainFx.syncMissiles(this.missilePool, dt);

    for (let i = 0; i < pendingEffects.length; i++) {
      const ev = pendingEffects[i];
      if (ev.kind === 'railgun_beam') {
        this.railgunBeamFx.triggerBeam(ev.x, 1.84, ev.z, ev.heading, ev.color);
        this.impactBlastFx.spawnImpact(ev.x, 1.84, ev.z, ev.color, 1.35, 22);
      } else if (ev.kind === 'electric_blast') {
        this.impactBlastFx.spawnImpact(ev.x, ev.y, ev.z, ev.color, ev.scale, Math.round(28 * ev.scale));
        this.pulseBombFx.spawnEmpDome(ev.x, ev.y, ev.z, ev.color);
        this.chassisElectricFx.addChassisArcs(ev.x, ev.y, ev.z, 2.2 * ev.scale, 6);
      } else if (ev.kind === 'shockwave' || ev.kind === 'electric_ring') {
        this.impactBlastFx.spawnImpact(ev.x, ev.y, ev.z, ev.color, ev.scale * 0.9, 18);
        this.pulseBombFx.spawnEmpDome(ev.x, ev.y, ev.z, ev.color);
      } else if (ev.kind === 'muzzle_flash' || ev.kind === 'spark') {
        this.impactBlastFx.spawnImpact(ev.x, ev.y, ev.z, ev.color, ev.scale * 0.65, 12);
      } else if (ev.kind === 'wind_trail' || ev.kind === 'dragon_aura') {
        this.impactBlastFx.spawnImpact(ev.x, ev.y, ev.z, ev.color, ev.scale * 0.85, 14);
      }
    }

    this.railgunBeamFx.stepAndCommit(dt);
    this.chassisElectricFx.commit();
    this.impactBlastFx.step(dt);
  }
}
