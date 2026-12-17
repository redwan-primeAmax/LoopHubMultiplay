import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { accelerateMeshBvh } from '@/lib/three/bvhPhysics';
import { AdaptivePostFx } from '@/lib/three/postFx';
import { createWatchCarRig, WatchCarRig } from './carModels';
import { updateCarWeaponsRig } from './carWeapons';
import { QUALITY_CONFIG } from './constants';
import { WatchSceneFxPool } from './sceneFxPool';
import { createStadiumArena } from './stadiumArena';
import { QualityPreset, WatchBattleSnapshot, WatchCarId, WatchCarState } from './types';
import { stepAnimeCamera } from './watchCarCamera';

interface RigKinematics {
  prevSpeed: number;
  prevHeading: number;
  smoothSteer: number;
  smoothPitch: number;
  smoothRoll: number;
  animTime: number;
}

function createKinematics(): RigKinematics {
  return {
    prevSpeed: 0,
    prevHeading: 0,
    smoothSteer: 0,
    smoothPitch: 0,
    smoothRoll: 0,
    animTime: 0,
  };
}

function shortestAngleDiff(next: number, prev: number): number {
  let diff = next - prev;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class WatchCarSceneManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private playerRig: WatchCarRig;
  private rivalRig: WatchCarRig;
  private playerRigCarId: WatchCarId = 'bluewill';
  private rivalRigCarId: WatchCarId = 'blood';
  private readonly playerKin = createKinematics();
  private readonly rivalKin = createKinematics();
  private readonly arenaDispose: () => void;
  private readonly arenaEnergyRing: THREE.Mesh;
  private readonly fxPool: WatchSceneFxPool;
  private readonly postFx: AdaptivePostFx;
  private readonly envRT: THREE.WebGLRenderTarget;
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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x091326);
    this.scene.fog = new THREE.FogExp2(0x091326, 0.0082);

    // Balanced studio environment reflections without washing out particles
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;
    roomEnv.dispose();
    pmrem.dispose();

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 450;
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.5, 160);
    this.camera.position.set(0, 6.2, 22);

    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 0.85);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(18, 30, 20);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.58);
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
    this.disposables.push({ dispose: accelerateMeshBvh(this.scene) });
    this.postFx = new AdaptivePostFx(this.renderer, this.scene, this.camera, quality !== 'low');
    this.postFx.setSize(w, h);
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
    this.postFx.setEnabled(quality !== 'low');
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.postFx.setSize(width, height);
  }

  private syncCarRig(rig: WatchCarRig, car: WatchCarState, kin: RigKinematics, dt: number): void {
    const safeDt = Math.max(0.001, dt);
    kin.animTime += dt;

    const avanSpinActive = car.carId === 'avan' && car.dodgeTimer > 0;
    const spinT = avanSpinActive ? THREE.MathUtils.clamp(car.dodgeTimer / 0.55, 0, 1) : 0;
    const jumpHeight = avanSpinActive ? Math.sin(spinT * Math.PI) * 2.15 : 0;
    const spinYaw = avanSpinActive ? (1 - spinT) * Math.PI * 2 : 0;

    rig.root.position.set(car.x, jumpHeight, car.z);
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.y = car.heading + spinYaw;

    const yawRate = shortestAngleDiff(car.heading, kin.prevHeading) / safeDt;
    const rawSteer = THREE.MathUtils.clamp(yawRate * 0.22 + (car.isDrifting ? car.driftDir * 0.26 : 0), -0.42, 0.42);
    const blend = 1 - Math.exp(-12 * safeDt);
    kin.smoothSteer = THREE.MathUtils.lerp(kin.smoothSteer, rawSteer, blend);

    const accel = (car.speed - kin.prevSpeed) / safeDt;
    const boosting = car.boostTimer > 0 || car.dragonTimer > 0;
    const targetPitch = THREE.MathUtils.clamp(-accel * 0.0045 + (boosting ? -0.075 : 0), -0.14, 0.11);
    kin.smoothPitch = THREE.MathUtils.lerp(kin.smoothPitch, targetPitch, 1 - Math.exp(-10 * safeDt));

    const targetRoll = THREE.MathUtils.clamp(
      -yawRate * Math.min(car.speed, 22) * 0.0038 + (car.isDrifting ? car.driftDir * 0.14 : 0),
      -0.22,
      0.22
    );
    kin.smoothRoll = THREE.MathUtils.lerp(kin.smoothRoll, targetRoll, 1 - Math.exp(-10 * safeDt));

    rig.root.rotation.z = car.tiltAngle + kin.smoothRoll;

    const wheelSpin = car.speed * dt * 2.4;
    for (let i = 0; i < rig.wheels.length; i++) {
      rig.wheels[i].rotation.x += wheelSpin;
      rig.wheels[i].visible = i < car.wheelsIntact;
    }
    for (let i = 0; i < rig.frontWheelPivots.length; i++) {
      rig.frontWheelPivots[i].rotation.y = kin.smoothSteer;
    }

    updateCarWeaponsRig(rig.weapons, car, dt);

    const idleBreath = Math.sin(kin.animTime * 4.2) * 0.014;
    const roadBounce = Math.abs(car.speed) > 1 ? Math.sin(kin.animTime * (8 + Math.abs(car.speed) * 0.5)) * 0.022 : 0;
    const hitShake = car.hitFlashTimer > 0 ? Math.sin(car.hitFlashTimer * 60) * 0.09 : 0;

    const railgunKick = car.railgunFireTimer > 0.2 ? -0.14 * (car.railgunFireTimer / 0.55) : 0;
    rig.bodyGroup.rotation.x = kin.smoothPitch + car.hitRecoilZ * 0.32 + railgunKick;
    rig.bodyGroup.rotation.z = -car.hitRecoilX * 0.32;
    rig.bodyGroup.position.y = idleBreath + roadBounce + hitShake;

    const flameActive = boosting || Math.abs(car.speed) > 10 || car.railgunFireTimer > 0;
    for (let i = 0; i < rig.exhaustFlames.length; i++) {
      const flame = rig.exhaustFlames[i];
      flame.visible = flameActive;
      if (flameActive) {
        const flicker = 0.85 + Math.sin(kin.animTime * 48 + i * 2.1) * 0.25;
        const lengthBoost = car.dragonTimer > 0 ? 2.4 : car.boostTimer > 0 ? 1.75 : 0.72;
        flame.scale.set(0.9 + (boosting ? 0.35 : 0), 0.9 + (boosting ? 0.35 : 0), lengthBoost * flicker);
      }
    }

    const baseGlow = boosting ? 0.72 : car.railgunCharge > 0 ? 0.6 : 0.34;
    const glowPulse = Math.sin(kin.animTime * (boosting ? 14 : 3.2)) * 0.08;
    rig.underglowMat.opacity = THREE.MathUtils.clamp(baseGlow + glowPulse + (car.hitFlashTimer > 0 ? 0.2 : 0), 0.2, 0.88);

    if (rig.currentExpression !== car.expression) {
      rig.currentExpression = car.expression;
      rig.windshieldMat.map = rig.eyeTextures[car.expression];
      rig.windshieldMat.needsUpdate = true;
    }

    kin.prevSpeed = car.speed;
    kin.prevHeading = car.heading;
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
    this.syncCarRig(this.playerRig, snap.player, this.playerKin, fxDt);
    this.syncCarRig(this.rivalRig, snap.rival, this.rivalKin, fxDt);
    this.fxPool.syncAndStep(
      snap.player,
      snap.rival,
      snap.projectiles,
      snap.pendingEffects,
      snap.coinDrop,
      fxDt
    );
    this.arenaEnergyRing.rotation.y += dt * 0.15;

    stepAnimeCamera(this.camera, snap, dt);
    this.postFx.render(dt);
  }

  public dispose(): void {
    this.postFx.dispose();
    this.playerRig.dispose();
    this.rivalRig.dispose();
    this.arenaDispose();
    this.envRT.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
