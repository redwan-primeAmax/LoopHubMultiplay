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
import { WatchCarVfxExt } from './watchCarVfxExt';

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
  private readonly arenaLedTex: THREE.CanvasTexture;
  private readonly arenaLedMat: THREE.MeshBasicMaterial;
  private readonly skidMesh: THREE.InstancedMesh;
  private readonly skidDummy = new THREE.Object3D();
  private skidIdx = 0;
  private skidTimer = 0;
  private dprDownscaled = false;
  private readonly fxPool: WatchSceneFxPool;
  private readonly vfxExt: WatchCarVfxExt;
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
    this.arenaLedTex = arena.ledTex;
    this.arenaLedMat = arena.ledMat;
    this.arenaLedTex.wrapS = THREE.RepeatWrapping;

    // Mobile-safe pooled InstancedMesh tire skidmarks (zero per-frame allocations)
    const skidGeo = new THREE.PlaneGeometry(0.28, 0.9);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.34, depthWrite: false });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, 48);
    this.skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.skidDummy.scale.setScalar(0);
    this.skidDummy.updateMatrix();
    for (let i = 0; i < 48; i++) this.skidMesh.setMatrixAt(i, this.skidDummy.matrix);
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.skidMesh);
    this.disposables.push(skidGeo, skidMat);
    this.arenaDispose = arena.dispose;

    this.playerRig = createWatchCarRig(this.playerRigCarId);
    this.scene.add(this.playerRig.root);

    this.rivalRig = createWatchCarRig(this.rivalRigCarId);
    this.scene.add(this.rivalRig.root);

    this.fxPool = new WatchSceneFxPool(this.scene, cfg.maxParticles, this.disposables);
    this.vfxExt = new WatchCarVfxExt(this.scene, this.disposables);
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
    const revVib = Math.abs(car.speed) < 1.2 ? Math.sin(kin.animTime * 34) * 0.008 : 0;
    const lowHpJitter = car.maxHp > 0 && car.hp / car.maxHp < 0.25 ? Math.sin(kin.animTime * 42) * 0.014 : 0;
    const roadBounce = Math.abs(car.speed) > 1 ? Math.sin(kin.animTime * (8 + Math.abs(car.speed) * 0.5)) * 0.022 : 0;
    const hitShake = car.hitFlashTimer > 0 ? Math.sin(car.hitFlashTimer * 60) * 0.09 : 0;

    const railgunKick = car.railgunFireTimer > 0.2 ? -0.14 * (car.railgunFireTimer / 0.55) : 0;
    rig.bodyGroup.rotation.x = kin.smoothPitch + car.hitRecoilZ * 0.32 + railgunKick;
    rig.bodyGroup.rotation.z = -car.hitRecoilX * 0.32 + lowHpJitter * 0.6;
    rig.bodyGroup.position.y = idleBreath + revVib + roadBounce + hitShake + lowHpJitter;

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
    rig.underglowMat.opacity = THREE.MathUtils.clamp(baseGlow + glowPulse + (car.hitFlashTimer > 0 ? 0.24 : 0), 0.2, 0.92);
    if (car.hitFlashTimer > 0) {
      rig.underglowMat.color.setHex(0xffffff);
    } else if (car.dragonTimer > 0) {
      rig.underglowMat.color.setHex(0xfacc15);
    } else {
      rig.underglowMat.color.setHex(car.carId === 'avan' ? 0xfb923c : car.carId === 'blood' ? 0xf43f5e : 0x38bdf8);
    }

    // Auto eye-blink (every ~4s) + steering gaze shift + low-HP flicker (zero extra draw calls)
    const blinkCycle = (kin.animTime + (car.isPlayer ? 0 : 1.7)) % 4.1;
    const isBlinking = car.expression === 'determined' && blinkCycle > 3.96;
    const eyeFlicker = car.maxHp > 0 && car.hp / car.maxHp < 0.25 && Math.sin(kin.animTime * 55) > 0.85;
    rig.faceMesh.scale.y = isBlinking ? 0.12 : 1.0;
    rig.windshieldMat.opacity = eyeFlicker ? 0.45 : 1.0;
    rig.windshieldMat.transparent = eyeFlicker;
    rig.faceMesh.position.x = kin.smoothSteer * 0.11;

    // High-speed rim / trim glow pulse
    const speedGlow = Math.abs(car.speed) > 16 ? 1.85 + Math.sin(kin.animTime * 18) * 0.25 : 1.35;
    rig.glowMat.emissiveIntensity = car.dragonTimer > 0 ? 2.15 : speedGlow;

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
      if (this.lowFpsAccum > 1.4) {
        this.lowFpsAccum = 0;
        if (!this.dprDownscaled) {
          this.dprDownscaled = true;
          this.renderer.setPixelRatio(1.0);
          this.postFx.setEnabled(false);
        }
        if (this.fxPool.maxActiveFx > 16) {
          this.fxPool.maxActiveFx = Math.max(16, Math.floor(this.fxPool.maxActiveFx * 0.7));
        }
      }
    } else {
      this.lowFpsAccum = Math.max(0, this.lowFpsAccum - dt * 0.5);
    }

    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const fxDt = clampedDt * snap.slowMoScale;
    this.syncCarRig(this.playerRig, snap.player, this.playerKin, fxDt);
    this.syncCarRig(this.rivalRig, snap.rival, this.rivalKin, fxDt);
    this.vfxExt.step(snap, fxDt);
    this.fxPool.syncAndStep(
      snap.player,
      snap.rival,
      snap.projectiles,
      snap.pendingEffects,
      snap.coinDrop,
      fxDt
    );
    const highEnergy = snap.player.boostTimer > 0 || snap.player.dragonTimer > 0 || snap.player.railgunFireTimer > 0 || snap.rival.railgunFireTimer > 0;
    this.arenaEnergyRing.rotation.y += dt * (highEnergy ? 0.55 : 0.15);
    this.arenaLedTex.offset.x = (this.arenaLedTex.offset.x + dt * (highEnergy ? 0.18 : 0.045)) % 1;
    this.arenaLedMat.color.setHex(
      snap.player.railgunFireTimer > 0 ? 0x7dd3fc : snap.rival.railgunFireTimer > 0 ? 0xfda4af : 0xffffff
    );

    // Emit pooled tire skidmarks while drifting (zero GC)
    this.skidTimer += dt;
    if (this.skidTimer > 0.045) {
      this.skidTimer = 0;
      for (const c of [snap.player, snap.rival]) {
        if (!c.isDrifting) continue;
        const fx = Math.sin(c.heading);
        const fz = Math.cos(c.heading);
        const rx = Math.cos(c.heading);
        const rz = -Math.sin(c.heading);
        for (const side of [-0.72, 0.72]) {
          this.skidDummy.position.set(c.x - fx * 1.1 + rx * side, 0.032, c.z - fz * 1.1 + rz * side);
          this.skidDummy.rotation.set(0, c.heading, 0);
          this.skidDummy.scale.set(1, 1, 1);
          this.skidDummy.updateMatrix();
          this.skidMesh.setMatrixAt(this.skidIdx, this.skidDummy.matrix);
          this.skidIdx = (this.skidIdx + 1) % 48;
        }
        this.skidMesh.instanceMatrix.needsUpdate = true;
      }
    }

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
