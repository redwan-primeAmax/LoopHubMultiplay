import * as THREE from 'three';
import { createWatchCarRig, WatchCarRig } from './carModels';
import { QUALITY_CONFIG } from './constants';
import { WatchSceneFxPool } from './sceneFxPool';
import { createStadiumArena } from './stadiumArena';
import { QualityPreset, WatchBattleSnapshot, WatchCarId, WatchCarState } from './types';
import { stepAnimeCamera } from './watchCarCamera';

export class WatchCarSceneManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private playerRig: WatchCarRig;
  private rivalRig: WatchCarRig;
  private playerRigCarId: WatchCarId = 'bluewill';
  private rivalRigCarId: WatchCarId = 'blood';
  private readonly arenaDispose: () => void;
  private readonly arenaEnergyRing: THREE.Mesh;
  private readonly fxPool: WatchSceneFxPool;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private lowFpsAccum = 0;

  constructor(container: HTMLElement, quality: QualityPreset) {
    const cfg = QUALITY_CONFIG[quality];

    this.renderer = new THREE.WebGLRenderer({
      antialias: cfg.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.dprCap));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 450);
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1930);
    this.scene.fog = new THREE.FogExp2(0x0c1930, 0.0075);

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 450;
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.5, 160);
    this.camera.position.set(0, 6.2, 22);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.55);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
    keyLight.position.set(18, 30, 20);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-18, 14, -18);
    this.scene.add(hemi, keyLight, rimLight);

    const arena = createStadiumArena(this.scene, cfg.arenaSegments);
    this.arenaEnergyRing = arena.energyRing;
    this.arenaDispose = arena.dispose;

    this.playerRig = createWatchCarRig(this.playerRigCarId);
    this.scene.add(this.playerRig.root);

    this.rivalRig = createWatchCarRig(this.rivalRigCarId);
    this.scene.add(this.rivalRig.root);

    this.fxPool = new WatchSceneFxPool(this.scene, cfg.maxParticles, this.disposables);
  }

  private ensureRigsMatchSnapshot(snap: WatchBattleSnapshot): void {
    if (snap.playerCarId !== this.playerRigCarId) {
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRigCarId = snap.playerCarId;
      this.playerRig = createWatchCarRig(this.playerRigCarId);
      this.scene.add(this.playerRig.root);
    }
    if (snap.rivalCarId !== this.rivalRigCarId) {
      this.scene.remove(this.rivalRig.root);
      this.rivalRig.dispose();
      this.rivalRigCarId = snap.rivalCarId;
      this.rivalRig = createWatchCarRig(this.rivalRigCarId);
      this.scene.add(this.rivalRig.root);
    }
  }

  public setQuality(quality: QualityPreset): void {
    const cfg = QUALITY_CONFIG[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.dprCap));
    this.fxPool.maxActiveFx = Math.min(cfg.maxParticles, this.fxPool.poolCapacity);
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private syncCarRig(rig: WatchCarRig, car: WatchCarState, dt: number): void {
    rig.root.position.set(car.x, 0, car.z);
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.y = car.heading;
    // 2-Wheel Tilt Dodge & Drift Lean
    const driftLean = car.isDrifting ? car.driftDir * 0.14 : 0;
    rig.root.rotation.z = car.tiltAngle + driftLean;

    const wheelSpin = car.speed * dt * 2.4;
    for (let i = 0; i < rig.wheels.length; i++) {
      rig.wheels[i].rotation.x += wheelSpin;
      rig.wheels[i].visible = i < car.wheelsIntact;
    }

    // Distinct per-car weapon deployment animations
    const baySlide = car.bayOpen * 0.42;
    rig.leftBay.position.x = -0.72 - baySlide;
    rig.rightBay.position.x = 0.72 + baySlide;
    rig.leftBay.rotation.y = car.carId === 'bluewill' ? -car.bayOpen * 0.94 : 0;
    rig.rightBay.rotation.y = car.carId === 'bluewill' ? car.bayOpen * 0.94 : 0;
    if (car.carId === 'avan') {
      rig.roofRailgunPod.rotation.x = -car.bayOpen * 0.84;
      rig.roofRailgunPod.position.y = 0.62 + car.bayOpen * 0.25;
    } else {
      rig.roofRailgunPod.position.y = 0.78 + car.bayOpen * 0.34;
    }

    for (let i = 0; i < rig.drills.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const extend = car.cooldowns.laser > 0.6 || car.boostTimer > 0 ? 0.36 : 0;
      rig.drills[i].position.x = side * (0.88 + extend);
      rig.drills[i].rotation.x += dt * 18;
    }

    const chargeMatL = rig.leftChargeOrb.material as THREE.MeshBasicMaterial;
    const chargeMatR = rig.rightChargeOrb.material as THREE.MeshBasicMaterial;
    if (car.railgunCharge > 0) {
      const s = 0.65 + car.railgunCharge * 1.45;
      rig.leftChargeOrb.scale.setScalar(s);
      rig.rightChargeOrb.scale.setScalar(s);
      chargeMatL.opacity = 0.92;
      chargeMatR.opacity = 0.92;
    } else {
      chargeMatL.opacity = 0;
      chargeMatR.opacity = 0;
    }

    const boosting = car.boostTimer > 0 || car.dragonTimer > 0;
    for (let i = 0; i < rig.boosterFlames.length; i++) {
      rig.boosterFlames[i].visible = boosting;
      if (boosting) rig.boosterFlames[i].scale.set(1, 1, 0.85 + Math.random() * 0.65);
    }
    rig.bodyGroup.rotation.x = boosting ? -0.08 : 0;

    rig.shieldDome.visible = car.shieldTimer > 0;
    if (car.shieldTimer > 0) rig.shieldDome.rotation.y += dt * 3.5;

    rig.dragonAura.visible = car.dragonTimer > 0;
    if (car.dragonTimer > 0) {
      rig.dragonAura.rotation.y += dt * 10.5;
      rig.dragonAura.rotation.z += dt * 5.8;
    }

    if (rig.currentExpression !== car.expression) {
      rig.currentExpression = car.expression;
      rig.windshieldMat.map = rig.eyeTextures[car.expression];
      rig.windshieldMat.needsUpdate = true;
    }

    rig.bodyGroup.position.y = car.hitFlashTimer > 0 ? Math.sin(car.hitFlashTimer * 60) * 0.08 : 0;
  }

  public update(snap: WatchBattleSnapshot, dt: number): void {
    this.ensureRigsMatchSnapshot(snap);

    if (dt > 0.042) {
      this.lowFpsAccum += dt;
      if (this.lowFpsAccum > 1.5 && this.fxPool.maxActiveFx > 16) {
        this.lowFpsAccum = 0;
        this.fxPool.maxActiveFx = Math.max(16, Math.floor(this.fxPool.maxActiveFx * 0.7));
      }
    } else {
      this.lowFpsAccum = Math.max(0, this.lowFpsAccum - dt * 0.5);
    }

    const fxDt = dt * snap.slowMoScale;
    this.syncCarRig(this.playerRig, snap.player, fxDt);
    this.syncCarRig(this.rivalRig, snap.rival, fxDt);
    this.fxPool.syncAndStep(snap.projectiles, snap.pendingEffects, snap.coinDrop, fxDt);
    this.arenaEnergyRing.rotation.y += dt * 0.15;

    stepAnimeCamera(this.camera, snap, dt);
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.playerRig.dispose();
    this.rivalRig.dispose();
    this.arenaDispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
