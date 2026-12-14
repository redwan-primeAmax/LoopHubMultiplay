import * as THREE from 'three';
import { createStadiumArena, createWatchCarRig, WatchCarRig } from './carModels';
import { MAX_PROJECTILES, QUALITY_CONFIG } from './constants';
import { QualityPreset, WatchBattleSnapshot, WatchCarState } from './types';

interface PooledFx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
  growRate: number;
  baseScale: number;
}

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

export class WatchCarSceneManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly playerRig: WatchCarRig;
  private readonly rivalRig: WatchCarRig;
  private readonly arenaDispose: () => void;
  private readonly arenaEnergyRing: THREE.Mesh;

  private readonly projectileMeshes: THREE.Mesh[] = [];
  private readonly projectileMats: THREE.MeshBasicMaterial[] = [];
  private readonly fxPool: PooledFx[] = [];
  private readonly railgunBeamGroup: THREE.Group;
  private readonly railgunOuterMat: THREE.MeshBasicMaterial;
  private readonly railgunInnerMat: THREE.MeshBasicMaterial;
  private railgunBeamTimer = 0;

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private maxActiveFx: number;
  private lowFpsAccum = 0;

  constructor(container: HTMLElement, quality: QualityPreset) {
    const cfg = QUALITY_CONFIG[quality];
    this.maxActiveFx = cfg.maxParticles;

    this.renderer = new THREE.WebGLRenderer({
      antialias: cfg.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.dprCap));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 450);
    // Low-end mobile optimization: disable expensive shadow maps (cars use baked drop shadows)
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060b16);
    this.scene.fog = new THREE.FogExp2(0x060b16, 0.011);

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 450;
    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.5, 160);
    this.camera.position.set(0, 12, 26);

    // Lightweight 2-light setup (ambient + directional)
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 1.1);
    const dir = new THREE.DirectionalLight(0xffffff, 1.25);
    dir.position.set(16, 28, 18);
    this.scene.add(hemi, dir);

    // Stadium Arena
    const arena = createStadiumArena(this.scene, cfg.arenaSegments);
    this.arenaEnergyRing = arena.energyRing;
    this.arenaDispose = arena.dispose;

    // Player Bluewill (Cobalt Blue + Pearl White + Cyan Glow)
    this.playerRig = createWatchCarRig({
      isPlayer: true,
      bodyColor: 0x1d4ed8,
      trimColor: 0xf8fafc,
      glowColor: 0x38bdf8,
      eyeHex: '#38bdf8',
    });
    this.scene.add(this.playerRig.root);

    // Rival Blood (Crimson + Obsidian + Red Glow)
    this.rivalRig = createWatchCarRig({
      isPlayer: false,
      bodyColor: 0x991b1b,
      trimColor: 0x111827,
      glowColor: 0xef4444,
      eyeHex: '#f87171',
    });
    this.scene.add(this.rivalRig.root);

    // Pre-allocated Projectile Pool (zero per-frame allocations)
    const projGeo = new THREE.SphereGeometry(0.45, 8, 8);
    this.disposables.push(projGeo);
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(projGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectileMeshes.push(mesh);
      this.projectileMats.push(mat);
      this.disposables.push(mat);
    }

    // Pre-allocated Blue Buster Railgun Twin-Core Beam
    this.railgunBeamGroup = new THREE.Group();
    const outerBeamGeo = new THREE.CylinderGeometry(0.62, 0.42, 34, 12, 1, true);
    outerBeamGeo.rotateX(Math.PI / 2);
    outerBeamGeo.translate(0, 0, 17);
    this.railgunOuterMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerBeamGeo = new THREE.CylinderGeometry(0.24, 0.16, 34, 10);
    innerBeamGeo.rotateX(Math.PI / 2);
    innerBeamGeo.translate(0, 0, 17);
    this.railgunInnerMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMesh = new THREE.Mesh(outerBeamGeo, this.railgunOuterMat);
    const innerMesh = new THREE.Mesh(innerBeamGeo, this.railgunInnerMat);
    this.railgunBeamGroup.add(outerMesh, innerMesh);
    this.railgunBeamGroup.visible = false;
    this.scene.add(this.railgunBeamGroup);
    this.disposables.push(outerBeamGeo, innerBeamGeo, this.railgunOuterMat, this.railgunInnerMat);

    // Pre-allocated Particle / Ring FX Pool
    const ringGeo = new THREE.RingGeometry(0.75, 1.0, 20);
    ringGeo.rotateX(-Math.PI / 2);
    this.disposables.push(ringGeo);

    for (let i = 0; i < cfg.maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.disposables.push(mat);
      this.fxPool.push({
        mesh,
        mat,
        active: false,
        age: 0,
        maxAge: 0.4,
        vx: 0,
        vy: 0,
        vz: 0,
        growRate: 6,
        baseScale: 1,
      });
    }
  }

  public setQuality(quality: QualityPreset): void {
    const cfg = QUALITY_CONFIG[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.dprCap));
    this.maxActiveFx = Math.min(cfg.maxParticles, this.fxPool.length);
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private spawnRingFx(
    x: number,
    y: number,
    z: number,
    color: number,
    baseScale: number,
    growRate: number,
    maxAge: number
  ): void {
    for (let i = 0; i < this.maxActiveFx; i++) {
      const fx = this.fxPool[i];
      if (!fx.active) {
        fx.active = true;
        fx.age = 0;
        fx.maxAge = maxAge;
        fx.vx = 0;
        fx.vy = 0.4;
        fx.vz = 0;
        fx.growRate = growRate;
        fx.baseScale = baseScale;
        fx.mat.color.setHex(color);
        fx.mat.opacity = 0.9;
        fx.mesh.position.set(x, y, z);
        fx.mesh.scale.setScalar(baseScale);
        fx.mesh.visible = true;
        return;
      }
    }
  }

  private syncCarRig(rig: WatchCarRig, car: WatchCarState, dt: number): void {
    rig.root.position.set(car.x, 0, car.z);
    rig.root.rotation.y = car.heading;

    // Spin wheels proportionally to speed
    const wheelSpin = car.speed * dt * 2.2;
    for (let i = 0; i < rig.wheels.length; i++) {
      rig.wheels[i].rotation.x += wheelSpin;
    }

    // Pop-out side weapon bays (Railgun & Electric Pulse)
    const baySlide = car.bayOpen * 0.42;
    rig.leftBay.position.x = -0.74 - baySlide;
    rig.rightBay.position.x = 0.74 + baySlide;

    // Charge orbs glow during railgun charge
    const chargeMatL = rig.leftChargeOrb.material as THREE.MeshBasicMaterial;
    const chargeMatR = rig.rightChargeOrb.material as THREE.MeshBasicMaterial;
    if (car.railgunCharge > 0) {
      const s = 0.6 + car.railgunCharge * 1.4;
      rig.leftChargeOrb.scale.setScalar(s);
      rig.rightChargeOrb.scale.setScalar(s);
      chargeMatL.opacity = 0.9;
      chargeMatR.opacity = 0.9;
    } else {
      chargeMatL.opacity = 0;
      chargeMatR.opacity = 0;
    }

    // Wind Booster rear flames
    const boosting = car.boostTimer > 0 || car.dragonTimer > 0;
    for (let i = 0; i < rig.boosterFlames.length; i++) {
      rig.boosterFlames[i].visible = boosting;
      if (boosting) {
        rig.boosterFlames[i].scale.set(1, 1, 0.8 + Math.random() * 0.6);
      }
    }

    // Power Coin Blue Dragon Rush aura
    rig.dragonAura.visible = car.dragonTimer > 0;
    if (car.dragonTimer > 0) {
      rig.dragonAura.rotation.y += dt * 9.5;
      rig.dragonAura.rotation.z += dt * 5.2;
    }

    // Windshield expression texture swap (zero canvas redraw during gameplay!)
    if (rig.currentExpression !== car.expression) {
      rig.currentExpression = car.expression;
      rig.windshieldMat.map = rig.eyeTextures[car.expression];
      rig.windshieldMat.needsUpdate = true;
    }

    // Hit flash jitter
    rig.bodyGroup.position.y = car.hitFlashTimer > 0 ? Math.sin(car.hitFlashTimer * 60) * 0.08 : 0;
  }

  public update(snap: WatchBattleSnapshot, dt: number): void {
    // Adaptive FPS guard for low-end mobile
    if (dt > 0.042) {
      this.lowFpsAccum += dt;
      if (this.lowFpsAccum > 1.5 && this.maxActiveFx > 16) {
        this.maxActiveFx = Math.max(16, Math.floor(this.maxActiveFx * 0.7));
        this.lowFpsAccum = 0;
      }
    } else {
      this.lowFpsAccum = Math.max(0, this.lowFpsAccum - dt * 0.5);
    }

    // Sync Watch Cars
    this.syncCarRig(this.playerRig, snap.player, dt);
    this.syncCarRig(this.rivalRig, snap.rival, dt);

    // Sync Projectiles
    for (let i = 0; i < snap.projectiles.length; i++) {
      const p = snap.projectiles[i];
      const mesh = this.projectileMeshes[i];
      if (!p.active) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(p.x, p.y, p.z);
      const isPulse = p.kind === 'pulse' || p.kind === 'enemy_plasma';
      const isPlayer = p.kind === 'laser' || p.kind === 'pulse';
      this.projectileMats[i].color.setHex(
        isPlayer ? (isPulse ? 0x60a5fa : 0x38bdf8) : isPulse ? 0xfb923c : 0xef4444
      );
      mesh.scale.setScalar(isPulse ? 1.55 : 0.75);
    }

    // Process pending visual effects
    for (let i = 0; i < snap.pendingEffects.length; i++) {
      const ev = snap.pendingEffects[i];
      if (ev.kind === 'railgun_beam') {
        this.railgunBeamTimer = 0.34;
        this.railgunBeamGroup.position.set(ev.x, ev.y, ev.z);
        this.railgunBeamGroup.rotation.y = ev.heading;
        this.railgunOuterMat.color.setHex(ev.color);
        this.railgunBeamGroup.visible = true;
        this.spawnRingFx(ev.x, 0.3, ev.z, ev.color, 1.0, 9.0, 0.35);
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

    // Animate Railgun beam fade
    if (this.railgunBeamTimer > 0) {
      this.railgunBeamTimer = Math.max(0, this.railgunBeamTimer - dt);
      const t = this.railgunBeamTimer / 0.34;
      this.railgunBeamGroup.scale.set(0.4 + t * 0.9, 0.4 + t * 0.9, 1);
      this.railgunOuterMat.opacity = t * 0.75;
      this.railgunInnerMat.opacity = t * 0.95;
      if (this.railgunBeamTimer === 0) {
        this.railgunBeamGroup.visible = false;
      }
    }

    // Step pooled ring/particle FX
    for (let i = 0; i < this.fxPool.length; i++) {
      const fx = this.fxPool[i];
      if (!fx.active) continue;
      fx.age += dt;
      if (fx.age >= fx.maxAge) {
        fx.active = false;
        fx.mesh.visible = false;
        continue;
      }
      const p = fx.age / fx.maxAge;
      fx.mesh.position.y += fx.vy * dt;
      fx.mesh.scale.setScalar(fx.baseScale + fx.growRate * fx.age);
      fx.mat.opacity = (1 - p) * 0.85;
    }

    // Subtle arena perimeter pulse
    this.arenaEnergyRing.rotation.y += dt * 0.15;

    // Smooth Battle Camera following behind Bluewill while framing Blood
    const p = snap.player;
    const r = snap.rival;
    const fx = Math.sin(p.heading);
    const fz = Math.cos(p.heading);
    const shakeX = snap.cameraShake > 0 ? (Math.random() - 0.5) * snap.cameraShake : 0;
    const shakeY = snap.cameraShake > 0 ? (Math.random() - 0.5) * snap.cameraShake * 0.7 : 0;

    _camPos.set(p.x - fx * 11.5 + shakeX, 6.4 + shakeY, p.z - fz * 11.5);
    this.camera.position.lerp(_camPos, Math.min(1, dt * 6.5));

    _camTarget.set(p.x * 0.55 + r.x * 0.45, 0.9, p.z * 0.55 + r.z * 0.45);
    this.camera.lookAt(_camTarget);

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
