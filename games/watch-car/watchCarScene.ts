import * as THREE from 'three';
import { createWatchCarRig, WatchCarRig } from './carModels';
import { QUALITY_CONFIG } from './constants';
import { WatchSceneFxPool } from './sceneFxPool';
import { createStadiumArena } from './stadiumArena';
import { QualityPreset, WatchBattleSnapshot, WatchCarId, WatchCarState } from './types';

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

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
    rig.root.rotation.y = car.heading;

    const wheelSpin = car.speed * dt * 2.4;
    for (let i = 0; i < rig.wheels.length; i++) {
      rig.wheels[i].rotation.x += wheelSpin;
    }

    const baySlide = car.bayOpen * 0.42;
    rig.leftBay.position.x = -0.72 - baySlide;
    rig.rightBay.position.x = 0.72 + baySlide;
    rig.roofRailgunPod.position.y = 0.78 + car.bayOpen * 0.34;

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
    this.fxPool.syncAndStep(snap.projectiles, snap.pendingEffects, fxDt);
    this.arenaEnergyRing.rotation.y += dt * 0.15;

    const p = snap.player;
    const r = snap.rival;

    if (snap.phase === 'intro') {
      const t = 6.0 - snap.introTimer;
      if (t < 1.4) {
        _camPos.set(22 * Math.sin(t * 0.8), 16 - t * 2, 22 * Math.cos(t * 0.8));
        _camTarget.set(0, 3, 0);
      } else if (t < 3.0) {
        _camPos.set(p.x + 3.4, 2.0, p.z - 5.0);
        _camTarget.set(p.x, 0.7, p.z);
      } else if (t < 4.5) {
        _camPos.set(r.x - 3.4, 2.0, r.z + 5.0);
        _camTarget.set(r.x, 0.7, r.z);
      } else {
        _camPos.set(13, 5.2, 1.5);
        _camTarget.set(0, 0.8, 0);
      }
      this.camera.position.lerp(_camPos, Math.min(1, dt * 6.5));
      this.camera.lookAt(_camTarget);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const fx = Math.sin(p.heading);
    const fz = Math.cos(p.heading);
    const rx = Math.cos(p.heading);
    const rz = -Math.sin(p.heading);
    const shakeX = snap.cameraShake > 0 ? (Math.random() - 0.5) * snap.cameraShake : 0;
    const shakeY = snap.cameraShake > 0 ? (Math.random() - 0.5) * snap.cameraShake * 0.7 : 0;

    const attackCam = p.railgunCharge > 0 || p.railgunFireTimer > 0;
    const zoom = attackCam ? 7.2 : snap.slowMoTimer > 0 ? 7.8 : 10.4;
    const camH = attackCam ? 3.8 : snap.slowMoTimer > 0 ? 4.4 : 5.6;
    const sideOffset = attackCam ? 2.4 : 0;
    _camPos.set(p.x - fx * zoom + rx * sideOffset + shakeX, camH + shakeY, p.z - fz * zoom + rz * sideOffset);
    this.camera.position.lerp(_camPos, Math.min(1, dt * 8.5));

    const lookX = p.x + fx * 5.2;
    const lookZ = p.z + fz * 5.2;
    _camTarget.set(lookX * 0.82 + r.x * 0.18, 0.95, lookZ * 0.82 + r.z * 0.18);
    this.camera.lookAt(_camTarget);

    const targetFov = snap.slowMoTimer > 0 ? 46 : p.boostTimer > 0 || p.dragonTimer > 0 ? 64 : 52 + Math.min(6, p.speed * 0.18);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 7);
      this.camera.updateProjectionMatrix();
    }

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
