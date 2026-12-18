'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, RotateCcw, Shield, Sparkles, Wind, Zap } from 'lucide-react';
import { createWatchCarRig, WatchCarRig } from './carModels';
import { updateCarWeaponsRig } from './carWeapons';
import { MAX_PROJECTILES, WATCH_CARS } from './constants';
import { WatchSceneFxPool } from './sceneFxPool';
import { watchCarAudio } from './watchCarAudio';
import {
  ArmedWeaponId,
  GunBayPhase,
  ProjectileState,
  SkillId,
  VisualEffectEvent,
  WatchCarId,
  WatchCarState,
} from './types';

interface WatchCarPreviewProps {
  carId: WatchCarId;
}

const SKILL_ORDER: SkillId[] = ['laser', 'pulse', 'booster', 'shield', 'railgun', 'dragon'];

function makePreviewCarState(carId: WatchCarId): WatchCarState {
  const profile = WATCH_CARS[carId];
  return {
    id: 'preview-car',
    carId,
    name: profile.nameBn,
    isPlayer: true,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    heading: 0,
    speed: 0,
    hp: profile.maxHp,
    maxHp: profile.maxHp,
    energy: 100,
    boostFuel: 100,
    guardMeter: 100,
    powerCoin: 100,
    weaponHeat: 0,
    overheatedTimer: 0,
    consecutiveShots: 0,
    lastShotTimer: 0,
    isDrifting: false,
    driftTime: 0,
    driftDir: 0,
    slipstreamTimer: 0,
    wallRideTimer: 0,
    tiltAngle: 0,
    wheelsIntact: 4,
    clutchUsed: false,
    expression: 'determined',
    expressionTimer: 0,
    bayOpen: 0,
    sideBayOpen: 0,
    sideBayHoldTimer: 0,
    trunkOpen: 0,
    trunkHoldTimer: 0,
    gunPhase: 'closed',
    gunPhaseTimer: 0,
    gunAmmo: 0,
    gunWindowTimer: 0,
    gunShotCooldown: 0,
    gunCharge: 0,
    armedWeapon: 'none',
    quickShotCooldown: 0,
    fireRainTimer: 0,
    fireRainTick: 0,
    lightningStreamActive: false,
    lightningStreamTick: 0,
    microMissileAmmo: 0,
    microMissilePodOpen: false,
    darkGlowWaveTimer: 0,
    drillAttackTimer: 0,
    electrifiedTimer: 0,
    hitRecoilX: 0,
    hitRecoilZ: 0,
    railgunCharge: 0,
    railgunFireTimer: 0,
    boostTimer: 0,
    dragonTimer: 0,
    dodgeTimer: 0,
    invulnTimer: 0,
    shieldTimer: 0,
    guardBreakTimer: 0,
    stunTimer: 0,
    hitFlashTimer: 0,
    aiState: 'CHASE_AND_ORBIT',
    aiStateTimer: 0,
    aiReactionTimer: 0,
    cooldowns: { laser: 0, pulse: 0, booster: 0, shield: 0, railgun: 0, dragon: 0 },
  };
}

function makeProjectilePool(): ProjectileState[] {
  return Array.from({ length: MAX_PROJECTILES }, () => ({
    active: false,
    kind: 'laser',
    element: 'electric',
    ownerId: 'preview-car',
    carId: 'bluewill',
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    ttl: 0,
    damage: 0,
    radius: 0.5,
    power: 1,
  }));
}

function spawnPreviewProj(
  pool: ProjectileState[],
  carId: WatchCarId,
  kind: ProjectileState['kind'],
  x: number,
  y: number,
  z: number,
  heading: number,
  speed: number,
  ttl: number,
  vy = 0
): void {
  const el = WATCH_CARS[carId].element;
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (!p.active) {
      p.active = true;
      p.kind = kind;
      p.element = el;
      p.carId = carId;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.sin(heading) * speed;
      p.vy = vy;
      p.vz = Math.cos(heading) * speed;
      p.ttl = ttl;
      return;
    }
  }
}

export function WatchCarPreview({ carId }: WatchCarPreviewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<WatchCarRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const fxPoolRef = useRef<WatchSceneFxPool | null>(null);
  const carStateRef = useRef<WatchCarState>(makePreviewCarState(carId));
  const dummyRivalRef = useRef<WatchCarState>(makePreviewCarState('avan'));
  const projectilesRef = useRef<ProjectileState[]>(makeProjectilePool());
  const pendingEffectsRef = useRef<VisualEffectEvent[]>([]);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0, yaw: 0.72, pitch: 0.3, idleTimer: 0 });
  const [activeSkill, setActiveSkill] = useState<SkillId | null>(null);
  const fireHeldRef = useRef(false);
  const [gunStatus, setGunStatus] = useState<{
    phase: GunBayPhase;
    ammo: number;
    cd: number;
    armed: ArmedWeaponId;
    microAmmo: number;
    railCharge: number;
  }>({
    phase: 'closed',
    ammo: 0,
    cd: 0,
    armed: 'none',
    microAmmo: 0,
    railCharge: 0,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(host.clientWidth || 420, host.clientHeight || 208);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, (host.clientWidth || 420) / (host.clientHeight || 208), 0.2, 50);
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.55);
    const key = new THREE.DirectionalLight(0xffffff, 1.75);
    key.position.set(5, 8, 6);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rim.position.set(-5, 4, -5);
    scene.add(hemi, key, rim);

    const floorGeo = new THREE.RingGeometry(1.9, 2.25, 44);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    const floorRing = new THREE.Mesh(floorGeo, floorMat);
    floorRing.position.y = 0.01;
    scene.add(floorRing);

    const fxDisposables: Array<{ dispose: () => void }> = [];
    const fxPool = new WatchSceneFxPool(scene, 48, fxDisposables);
    fxPoolRef.current = fxPool;

    const ro = new ResizeObserver(() => {
      if (!host) return;
      const w = host.clientWidth || 420;
      const h = host.clientHeight || 208;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    const dummyCoin = { active: false, x: 0, z: 0, ownerId: '', ttl: 0 };
    let rafId = 0;
    let last = performance.now();
    let uiSyncAcc = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const d = dragRef.current;
      if (!d.active) {
        d.idleTimer += dt;
        if (d.idleTimer > 1.8) d.yaw += dt * 0.45;
      }

      const cs = carStateRef.current;
      const projs = projectilesRef.current;
      const fx = pendingEffectsRef.current;

      if (cs.expressionTimer > 0) {
        cs.expressionTimer = Math.max(0, cs.expressionTimer - dt);
        if (cs.expressionTimer === 0) cs.expression = 'determined';
      }
      if (cs.gunShotCooldown > 0) cs.gunShotCooldown = Math.max(0, cs.gunShotCooldown - dt);
      if (cs.sideBayHoldTimer > 0) cs.sideBayHoldTimer = Math.max(0, cs.sideBayHoldTimer - dt);

      // Gun Bay Open -> Power Load -> 7-Shot Ready Window -> Close -> Cooldown
      if (cs.gunPhase === 'opening') {
        cs.gunPhaseTimer = Math.max(0, cs.gunPhaseTimer - dt);
        const elapsed = 0.75 - cs.gunPhaseTimer;
        cs.sideBayOpen = Math.min(1, elapsed / 0.35);
        cs.gunCharge = elapsed > 0.35 ? Math.min(1, (elapsed - 0.35) / 0.4) : 0;
        if (cs.gunPhaseTimer <= 0) {
          cs.gunPhase = 'ready';
          cs.gunAmmo = 7;
          cs.gunWindowTimer = 6.5;
          cs.gunCharge = 1;
          cs.sideBayOpen = 1;
        }
      } else if (cs.gunPhase === 'ready') {
        cs.sideBayOpen = 1;
        cs.gunWindowTimer = Math.max(0, cs.gunWindowTimer - dt);
        if (cs.gunWindowTimer <= 0 || cs.gunAmmo <= 0) {
          cs.gunPhase = 'closing';
          cs.gunPhaseTimer = 0.42;
          cs.gunCharge = 0;
          cs.cooldowns.laser = 3.2;
        }
      } else if (cs.gunPhase === 'closing') {
        cs.gunPhaseTimer = Math.max(0, cs.gunPhaseTimer - dt);
        cs.sideBayOpen = Math.max(0, cs.gunPhaseTimer / 0.42);
        if (cs.gunPhaseTimer <= 0) {
          cs.gunPhase = 'closed';
          cs.sideBayOpen = 0;
        }
      } else if (cs.sideBayHoldTimer > 0) {
        cs.sideBayOpen = Math.min(1, cs.sideBayOpen + dt * 9);
      } else {
        cs.sideBayOpen = Math.max(0, cs.sideBayOpen - dt * 5);
      }

      if (cs.trunkHoldTimer > 0) cs.trunkHoldTimer = Math.max(0, cs.trunkHoldTimer - dt);
      cs.trunkOpen = cs.trunkHoldTimer > 0
        ? Math.min(1, cs.trunkOpen + dt * 8)
        : Math.max(0, cs.trunkOpen - dt * 4);

      if (cs.quickShotCooldown > 0) cs.quickShotCooldown = Math.max(0, cs.quickShotCooldown - dt);
      if (cs.drillAttackTimer > 0) cs.drillAttackTimer = Math.max(0, cs.drillAttackTimer - dt);
      if (cs.boostTimer > 0) cs.boostTimer = Math.max(0, cs.boostTimer - dt);
      if (cs.shieldTimer > 0) cs.shieldTimer = Math.max(0, cs.shieldTimer - dt);
      if (cs.dodgeTimer > 0) cs.dodgeTimer = Math.max(0, cs.dodgeTimer - dt);
      if (cs.dragonTimer > 0) cs.dragonTimer = Math.max(0, cs.dragonTimer - dt);
      if (cs.railgunFireTimer > 0) cs.railgunFireTimer = Math.max(0, cs.railgunFireTimer - dt);

      if (cs.fireRainTimer > 0) {
        cs.fireRainTimer = Math.max(0, cs.fireRainTimer - dt);
        cs.fireRainTick -= dt;
        if (cs.fireRainTick <= 0) {
          cs.fireRainTick = 0.24;
          const ox = (Math.random() - 0.5) * 6.5;
          const oz = 4.5 + Math.random() * 5.5;
          spawnPreviewProj(projs, cs.carId, 'fire_rain', ox, 8.2, oz, 0, 0, 1.8, -6.5);
        }
      }

      if (cs.carId === 'bluewill' && cs.armedWeapon === 'pulse' && fireHeldRef.current) {
        cs.lightningStreamActive = true;
        cs.sideBayHoldTimer = 0.35;
      } else {
        cs.lightningStreamActive = false;
      }

      for (const k of SKILL_ORDER) {
        if (cs.cooldowns[k] > 0) cs.cooldowns[k] = Math.max(0, cs.cooldowns[k] - dt);
      }

      if (cs.railgunCharge > 0) {
        const dur = cs.carId === 'blood' ? 3.0 : 0.78;
        cs.railgunCharge += dt / dur;
        if (cs.carId === 'blood') cs.darkGlowWaveTimer += dt;
        cs.bayOpen = Math.min(1, cs.bayOpen + dt * 7);
        if (cs.railgunCharge >= 1) {
          cs.railgunCharge = 0;
          cs.darkGlowWaveTimer = 0;
          cs.railgunFireTimer = 0.65;
          watchCarAudio.playEvent('railgun_fire', cs.carId);
          cs.cooldowns.railgun = cs.carId === 'blood' ? 2.0 : 1.0;
          cs.armedWeapon = 'none';
          const spec = WATCH_CARS[cs.carId].skills.railgun;
          fx.push({ kind: 'railgun_beam', x: 0, y: 1.5, z: 10, heading: 0, color: spec.colorNum, scale: cs.carId === 'blood' ? 1.85 : 1.45 });
          fx.push({ kind: 'electric_blast', x: 0, y: 0.9, z: 7.5, heading: 0, color: spec.colorNum, scale: 1.7 });
        }
      } else {
        cs.bayOpen = cs.railgunFireTimer > 0 || cs.fireRainTimer > 0 || cs.armedWeapon === 'railgun'
          ? Math.min(1, cs.bayOpen + dt * 7)
          : Math.max(0, cs.bayOpen - dt * 4.5);
      }

      for (let i = 0; i < projs.length; i++) {
        const p = projs[i];
        if (!p.active) continue;
        p.ttl -= dt;
        if (p.kind === 'blue_rain') p.vy -= 20 * dt;
        if (p.kind === 'fire_rain') p.vy -= 22 * dt;
        if (p.kind === 'homing_missile') {
          // Gentle homing curve toward forward target zone at dodgeable speed
          const tx = Math.sin(p.ttl * 1.4) * 2.5;
          const tz = 9.0;
          const hdx = tx - p.x;
          const hdz = tz - p.z;
          const hdist = Math.hypot(hdx, hdz) || 1;
          const blend = Math.min(1, dt * 2.0);
          p.vx += ((hdx / hdist) * 14 - p.vx) * blend;
          p.vz += ((hdz / hdist) * 14 - p.vz) * blend;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.ttl <= 0 || p.y < -0.2 || Math.hypot(p.x, p.z) > 16) {
          if ((p.kind === 'blue_rain' || p.kind === 'fire_rain') && p.y <= 0.1) {
            fx.push({ kind: 'electric_blast', x: p.x, y: 0.4, z: p.z, heading: 0, color: WATCH_CARS[cs.carId].glowColor, scale: 0.95 });
          }
          p.active = false;
        }
      }

      const rig = rigRef.current;
      if (rig) {
        updateCarWeaponsRig(rig.weapons, cs, dt);
        if (rig.currentExpression !== cs.expression) {
          rig.currentExpression = cs.expression;
          rig.windshieldMat.map = rig.eyeTextures[cs.expression];
          rig.windshieldMat.needsUpdate = true;
        }
      }

      fxPool.syncAndStep(cs, dummyRivalRef.current, projs, fx, dummyCoin, dt);
      fx.length = 0;

      uiSyncAcc += dt;
      if (uiSyncAcc >= 0.08) {
        uiSyncAcc = 0;
        setGunStatus({ phase: cs.gunPhase, ammo: cs.gunAmmo, cd: cs.cooldowns.laser, armed: cs.armedWeapon, microAmmo: cs.microMissileAmmo, railCharge: cs.railgunCharge });
      }

      const dist = 6.2;
      const cp = Math.cos(d.pitch);
      camera.position.set(
        Math.sin(d.yaw) * cp * dist,
        Math.sin(d.pitch) * dist + 0.65,
        Math.cos(d.yaw) * cp * dist
      );
      floorMat.color.setHex(WATCH_CARS[cs.carId].glowColor);
      floorMat.opacity = 0.28 + Math.sin(now * 0.004) * 0.1;
      camera.lookAt(0, 0.58, 0.2);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      fxDisposables.forEach((d) => d.dispose());
      floorGeo.dispose();
      floorMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      fxPoolRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }
    const rig = createWatchCarRig(carId);
    rigRef.current = rig;
    scene.add(rig.root);

    carStateRef.current = makePreviewCarState(carId);
    projectilesRef.current.forEach((p) => { p.active = false; });
    pendingEffectsRef.current.length = 0;
    setActiveSkill(null);
    watchCarAudio.preloadCar(carId);
    setGunStatus({ phase: 'closed', ammo: 0, cd: 0, armed: 'none', microAmmo: 0, railCharge: 0 });
  }, [carId]);

  const triggerTestSkill = useCallback((skillId: SkillId) => {
    const cs = carStateRef.current;
    const fx = pendingEffectsRef.current;
    const spec = WATCH_CARS[cs.carId].skills[skillId];
    setActiveSkill(skillId);

    if (skillId === 'laser') {
      if (cs.gunPhase === 'opening' || cs.gunPhase === 'closing') return;
      if (cs.gunPhase === 'closed') {
        if (cs.cooldowns.laser > 0) return;
        cs.gunPhase = 'opening';
        cs.gunPhaseTimer = 0.75;
        cs.gunCharge = 0;
        cs.armedWeapon = 'laser';
        cs.expression = 'attack';
        cs.expressionTimer = 0.9;
        setGunStatus({ phase: 'opening', ammo: 0, cd: 0, armed: 'laser', microAmmo: cs.microMissileAmmo, railCharge: cs.railgunCharge });
        return;
      }
      cs.armedWeapon = 'laser';
      return;
    }

    if (skillId === 'pulse') {
      cs.armedWeapon = 'pulse';
      cs.expression = 'attack';
      cs.expressionTimer = 0.9;
      if (cs.carId === 'avan') {
        cs.microMissilePodOpen = true;
        cs.microMissileAmmo = 4;
        cs.sideBayHoldTimer = 9.0;
      } else if (cs.carId === 'bluewill') {
        cs.sideBayHoldTimer = 6.0;
      }
      return;
    }

    if (skillId === 'railgun') {
      if (cs.cooldowns.railgun > 0) return;
      cs.armedWeapon = 'railgun';
      cs.bayOpen = Math.max(cs.bayOpen, 0.35);
      cs.expression = 'attack';
      cs.expressionTimer = 1.2;
      return;
    }

    if (skillId === 'booster') {
      cs.expression = 'boost';
      cs.expressionTimer = 1.6;
      cs.boostTimer = 2.0;
      if (cs.carId === 'blood') cs.drillAttackTimer = 2.4;
      fx.push({ kind: 'wind_trail', x: 0, y: 0.45, z: -1.6, heading: 0, color: spec.colorNum, scale: 1.5 });
      return;
    }

    if (skillId === 'shield') {
      if (cs.carId === 'avan') {
        cs.dodgeTimer = 1.4;
        fx.push({ kind: 'shockwave', x: 0, y: 0.5, z: 0, heading: 0, color: spec.colorNum, scale: 1.8 });
      } else {
        cs.shieldTimer = 2.2;
        fx.push({ kind: 'electric_ring', x: 0, y: 0.65, z: 0, heading: 0, color: spec.colorNum, scale: 1.7 });
      }
      return;
    }

    if (skillId === 'dragon') {
      cs.expression = 'dragon';
      cs.expressionTimer = 2.2;
      cs.dragonTimer = 2.2;
      fx.push({ kind: 'dragon_aura', x: 0, y: 0.8, z: 1.0, heading: 0, color: spec.colorNum, scale: 1.8 });
    }
  }, []);

  const _unusedQuick = useCallback(() => {
    const cs = carStateRef.current;
    if (cs.quickShotCooldown > 0) return;
    cs.quickShotCooldown = 0.35;
    cs.expression = 'attack';
    cs.expressionTimer = 0.35;
    const spec = WATCH_CARS[cs.carId].skills.laser;
    pendingEffectsRef.current.push({ kind: 'muzzle_flash', x: 0, y: 0.68, z: 1.85, heading: 0, color: spec.colorNum, scale: 0.85 });
    spawnPreviewProj(projectilesRef.current, cs.carId, 'quick_bolt', 0, 0.65, 1.9, 0, 22, 0.8);
  }, []);

  const triggerPreviewFire = useCallback((isHoldStart = false) => {
    const cs = carStateRef.current;
    const projs = projectilesRef.current;
    const fx = pendingEffectsRef.current;
    if (cs.armedWeapon === 'none') return;

    if (cs.armedWeapon === 'laser') {
      if (cs.gunPhase !== 'ready' || cs.gunAmmo <= 0 || cs.gunShotCooldown > 0) return;
      const spec = WATCH_CARS[cs.carId].skills.laser;
      cs.gunAmmo -= 1;
      cs.gunShotCooldown = 0.22;
      cs.expression = 'attack';
      cs.expressionTimer = 0.65;
      watchCarAudio.playEvent('laser', cs.carId);
      if (cs.carId === 'bluewill') {
        cs.sideBayHoldTimer = 0.65;
        for (const side of [1, -1]) {
          fx.push({ kind: 'muzzle_flash', x: 1.55 * side, y: 0.72, z: 0.85, heading: 0, color: spec.colorNum, scale: 1.1 });
          spawnPreviewProj(projs, cs.carId, 'laser', 1.55 * side, 0.7, 1.1, 0, 22, 0.8);
        }
      } else if (cs.carId === 'avan') {
        fx.push({ kind: 'muzzle_flash', x: 0, y: 1.45, z: 1.2, heading: 0, color: spec.colorNum, scale: 1.25 });
        spawnPreviewProj(projs, cs.carId, 'laser', 0, 1.35, 1.35, 0, 20, 0.85);
      } else {
        fx.push({ kind: 'muzzle_flash', x: 0, y: 1.05, z: 1.8, heading: 0, color: spec.colorNum, scale: 1.15 });
        spawnPreviewProj(projs, cs.carId, 'laser', 0.55, 0.65, 1.85, -0.05, 19, 0.85);
        spawnPreviewProj(projs, cs.carId, 'laser', -0.55, 0.65, 1.85, 0.05, 19, 0.85);
      }
      if (cs.gunAmmo <= 0) {
        cs.gunPhase = 'closing';
        cs.gunPhaseTimer = 0.42;
        cs.gunCharge = 0;
        cs.cooldowns.laser = 3.2;
        cs.armedWeapon = 'none';
      }
      return;
    }

    if (cs.armedWeapon === 'pulse') {
      watchCarAudio.playEvent('pulse', cs.carId);
      if (cs.carId === 'avan') {
        if (!cs.microMissilePodOpen || cs.microMissileAmmo <= 0) return;
        const side = cs.microMissileAmmo % 2 === 0 ? 1 : -1;
        cs.microMissileAmmo -= 1;
        cs.sideBayHoldTimer = 1.5;
        spawnPreviewProj(projs, cs.carId, 'homing_missile', 1.35 * side, 0.78, 1.4, side * 0.18, 14, 5.5);
        if (cs.microMissileAmmo <= 0) {
          cs.microMissilePodOpen = false;
          cs.armedWeapon = 'none';
          cs.cooldowns.pulse = 3.0;
        }
      } else if (cs.carId === 'blood') {
        spawnPreviewProj(projs, cs.carId, 'mine', 1.55, 0.1, 1.35, 0, 0, 4.5);
        spawnPreviewProj(projs, cs.carId, 'mine', -1.55, 0.1, 1.35, 0, 0, 4.5);
        cs.armedWeapon = 'none';
      } else if (!isHoldStart) {
        cs.trunkHoldTimer = 1.2;
        const spreads = [-0.26, -0.15, -0.05, 0.05, 0.15, 0.26];
        for (let i = 0; i < 6; i++) {
          spawnPreviewProj(projs, cs.carId, 'blue_rain', (i - 2.5) * 0.24, 1.45, -1.35, spreads[i], 9.5, 1.1, 4.2 + (i % 3) * 0.4);
        }
      }
      return;
    }

    if (cs.armedWeapon === 'railgun') {
      if (cs.carId === 'avan' && isHoldStart && cs.fireRainTimer <= 0) {
        cs.fireRainTimer = 3.2;
        cs.fireRainTick = 0.24;
        cs.armedWeapon = 'none';
      } else if (cs.railgunCharge <= 0 && cs.cooldowns.railgun <= 0) {
        cs.railgunCharge = 0.02;
        watchCarAudio.playEvent('railgun_charge', cs.carId);
        if (cs.carId === 'blood') cs.darkGlowWaveTimer = 0.02;
      }
    }
  }, []);

  const profile = WATCH_CARS[carId];

  const getSkillIcon = (id: SkillId) => {
    if (id === 'laser' || id === 'railgun') return <Zap className="h-3 w-3 shrink-0" />;
    if (id === 'pulse') return <Flame className="h-3 w-3 shrink-0" />;
    if (id === 'booster') return <Wind className="h-3 w-3 shrink-0" />;
    if (id === 'shield') return <Shield className="h-3 w-3 shrink-0" />;
    return <Sparkles className="h-3 w-3 shrink-0" />;
  };

  const gunStatusLabel =
    gunStatus.phase === 'opening'
      ? 'ওপেন ও পাওয়ার লোড হচ্ছে...'
      : gunStatus.phase === 'ready'
        ? `রেডি! ফায়ার করুন (${gunStatus.ammo}/7)`
        : gunStatus.phase === 'closing'
          ? 'গান ক্লোজ হচ্ছে...'
          : gunStatus.cd > 0
            ? `কুলডাউন (${gunStatus.cd.toFixed(1)}s)`
            : activeSkill
              ? profile.skills[activeSkill].nameBn
              : 'যেকোনো বাটনে ট্যাপ করুন';

  return (
    <div className="mt-2.5 overflow-hidden rounded-xl border border-sky-400/25 bg-[radial-gradient(circle_at_50%_40%,#0f294a_0%,#060d1c_78%)]">
      <div className="relative">
        <div
          ref={hostRef}
          onPointerDown={(e) => {
            dragRef.current.active = true;
            dragRef.current.lastX = e.clientX;
            dragRef.current.lastY = e.clientY;
            dragRef.current.idleTimer = 0;
            (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = dragRef.current;
            if (!d.active) return;
            d.yaw -= (e.clientX - d.lastX) * 0.012;
            d.pitch = Math.max(0.06, Math.min(0.85, d.pitch + (e.clientY - d.lastY) * 0.008));
            d.lastX = e.clientX;
            d.lastY = e.clientY;
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          onPointerCancel={() => {
            dragRef.current.active = false;
          }}
          className="h-48 w-full cursor-grab touch-none active:cursor-grabbing sm:h-52"
        />
        <div className="pointer-events-none absolute left-2.5 top-2 rounded-md border border-white/10 bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold text-sky-200">
          {profile.nameBn} · {profile.elementBn}
        </div>
        <button
          type="button"
          onClick={() => {
            dragRef.current.yaw = 0.72;
            dragRef.current.pitch = 0.3;
            dragRef.current.idleTimer = 0;
          }}
          className="absolute right-2.5 top-2 flex items-center gap-1 rounded-md border border-white/15 bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-800"
        >
          <RotateCcw className="h-2.5 w-2.5" /> রিসেট ভিউ
        </button>
        <div className="pointer-events-none absolute bottom-1.5 right-2.5 rounded-md border border-white/10 bg-slate-950/75 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
          আঙুল দিয়ে 360° ঘুরিয়ে পাওয়ার দেখুন
        </div>
      </div>

      {/* 6 Interactive Power Test Buttons */}
      <div className="border-t border-white/10 bg-slate-950/75 p-2">
        <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold text-slate-400">
          <span>ওয়েপেন ও পাওয়ার টেস্ট করুন:</span>
          <span className="text-sky-300">{gunStatusLabel}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {SKILL_ORDER.map((id) => {
            const sk = profile.skills[id];
            const isSel = activeSkill === id;
            const isLaser = id === 'laser';
            const laserBusy = isLaser && (gunStatus.phase === 'opening' || gunStatus.phase === 'closing' || (gunStatus.phase === 'closed' && gunStatus.cd > 0));
            const label = isLaser
              ? gunStatus.phase === 'opening'
                ? 'লোড হচ্ছে...'
                : gunStatus.phase === 'ready'
                  ? `${sk.nameBn} (${gunStatus.ammo}/7)`
                  : gunStatus.phase === 'closing'
                    ? 'ক্লোজ...'
                    : gunStatus.cd > 0
                      ? `${gunStatus.cd.toFixed(1)}s`
                      : sk.nameBn
              : sk.nameBn;
            return (
              <button
                key={id}
                type="button"
                disabled={laserBusy}
                onClick={() => triggerTestSkill(id)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[10px] font-bold transition active:scale-95 ${
                  laserBusy
                    ? 'border-white/10 bg-slate-900/50 text-slate-500'
                    : isSel
                      ? 'border-sky-400 bg-sky-500/25 text-white shadow-[0_0_10px_rgba(56,189,248,0.35)]'
                      : 'border-white/10 bg-slate-900/90 text-slate-200 hover:border-white/25 hover:bg-slate-800'
                }`}
              >
                <span style={{ color: sk.colorHex }}>{getSkillIcon(id)}</span>
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Dedicated Two-Step FIRE + Quick Shot Row */}
        <div className="mt-1.5 flex items-center gap-1.5">

          <button
            type="button"
            disabled={gunStatus.armed === 'none'}
            onPointerDown={(e) => {
              e.preventDefault();
              if (gunStatus.armed !== 'none') {
                fireHeldRef.current = true;
                triggerPreviewFire(false);
              }
            }}
            onPointerUp={() => {
              if (fireHeldRef.current && gunStatus.armed === 'railgun' && carId === 'avan') {
                triggerPreviewFire(true);
              }
              fireHeldRef.current = false;
            }}
            onPointerCancel={() => { fireHeldRef.current = false; }}
            onPointerLeave={() => { fireHeldRef.current = false; }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border-2 py-1.5 text-[11px] font-black transition active:scale-95 ${
              gunStatus.armed !== 'none'
                ? 'border-rose-400 bg-rose-500/30 text-white shadow-[0_0_14px_rgba(244,63,94,0.45)]'
                : 'border-white/10 bg-slate-900/60 text-slate-500'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>
              {gunStatus.armed === 'none'
                ? 'আগে ওয়েপেন ওপেন করুন'
                : gunStatus.armed === 'pulse' && carId === 'avan'
                  ? `ফায়ার: মাইক্রো মিসাইল (${gunStatus.microAmmo}/4)`
                  : gunStatus.railCharge > 0
                    ? `চার্জ হচ্ছে... (${Math.round(gunStatus.railCharge * 100)}%)`
                    : `ফায়ার: ${profile.skills[gunStatus.armed].nameBn}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
