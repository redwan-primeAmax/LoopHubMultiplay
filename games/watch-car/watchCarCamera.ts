import * as THREE from 'three';
import { WatchBattleSnapshot } from './types';

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _smoothTarget = new THREE.Vector3(0, 1, 0);
let _targetInitialized = false;
let _currentRoll = 0;

export function resetCameraDirector(): void {
  _targetInitialized = false;
  _currentRoll = 0;
}

export function stepAnimeCamera(
  camera: THREE.PerspectiveCamera,
  snap: WatchBattleSnapshot,
  dt: number
): void {
  const p = snap.player;
  const r = snap.rival;

  if (snap.phase === 'intro') {
    camera.up.set(0, 1, 0);
    _currentRoll = 0;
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
    camera.position.lerp(_camPos, 1 - Math.exp(-6.5 * dt));
    _smoothTarget.copy(_camTarget);
    _targetInitialized = true;
    camera.lookAt(_smoothTarget);
    return;
  }

  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  const rx = Math.cos(p.heading);
  const rz = -Math.sin(p.heading);

  const trauma = snap.cameraShake * snap.cameraShake;
  const shakeX = trauma > 0.001 ? (Math.random() - 0.5) * trauma * 0.85 : 0;
  const shakeY = trauma > 0.001 ? (Math.random() - 0.5) * trauma * 0.55 : 0;

  const dist = Math.hypot(r.x - p.x, r.z - p.z);
  const attackCam = p.railgunCharge > 0 || p.railgunFireTimer > 0;
  const neckAndNeck = dist < 8.5 && p.speed > 16 && r.speed > 16;

  const zoom = attackCam ? 7.2 : snap.slowMoTimer > 0 ? 7.8 : neckAndNeck ? 9.0 : 10.2;
  const camH = attackCam ? 3.5 : snap.slowMoTimer > 0 ? 4.1 : neckAndNeck ? 3.8 : 5.2;
  const sideOffset = attackCam ? 2.1 : neckAndNeck ? 1.8 : 0;

  _camPos.set(
    p.x - fx * zoom + rx * sideOffset + shakeX,
    camH + shakeY,
    p.z - fz * zoom + rz * sideOffset
  );
  camera.position.lerp(_camPos, 1 - Math.exp(-8.5 * dt));

  const lookX = p.x + fx * 5.2;
  const lookZ = p.z + fz * 5.2;
  _camTarget.set(lookX * 0.82 + r.x * 0.18, 0.95, lookZ * 0.82 + r.z * 0.18);
  if (!_targetInitialized) {
    _smoothTarget.copy(_camTarget);
    _targetInitialized = true;
  } else {
    _smoothTarget.lerp(_camTarget, 1 - Math.exp(-12 * dt));
  }

  // Gimbal-safe drift bank roll via camera.up BEFORE lookAt()
  const targetRoll = p.isDrifting ? -p.driftDir * 0.12 : 0;
  _currentRoll += (targetRoll - _currentRoll) * (1 - Math.exp(-7 * dt));
  if (Math.abs(_currentRoll) > 0.001) {
    camera.up.set(rx * Math.sin(_currentRoll), Math.cos(_currentRoll), rz * Math.sin(_currentRoll));
  } else {
    camera.up.set(0, 1, 0);
  }
  camera.lookAt(_smoothTarget);

  const targetFov = attackCam
    ? 44
    : snap.slowMoTimer > 0
      ? 46
      : p.boostTimer > 0 || p.dragonTimer > 0
        ? 63
        : 52 + Math.min(6, p.speed * 0.18);

  if (Math.abs(camera.fov - targetFov) > 0.1) {
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-7 * dt));
    camera.updateProjectionMatrix();
  }
}
