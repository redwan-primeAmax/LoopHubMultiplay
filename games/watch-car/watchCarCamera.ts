import * as THREE from 'three';
import { normalizeAngle } from './enginePhysics';
import { WatchBattleSnapshot } from './types';

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _smoothTarget = new THREE.Vector3(0, 1, 0);
let _targetInitialized = false;
let _camHeading = Math.PI;

export function resetCameraDirector(): void {
  _targetInitialized = false;
  _camHeading = Math.PI;
}

export function stepAnimeCamera(
  camera: THREE.PerspectiveCamera,
  snap: WatchBattleSnapshot,
  dt: number
): void {
  const p = snap.player;
  const r = snap.rival;

  // Always keep horizon strictly level — zero roll/gimbal tilt
  camera.up.set(0, 1, 0);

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
    camera.position.lerp(_camPos, 1 - Math.exp(-6.5 * dt));
    _smoothTarget.copy(_camTarget);
    _camHeading = p.heading;
    _targetInitialized = true;
    camera.lookAt(_smoothTarget);
    return;
  }

  // Smoothly damp camera heading behind the player car
  if (!_targetInitialized) {
    _camHeading = p.heading;
  } else {
    const hDiff = normalizeAngle(p.heading - _camHeading);
    _camHeading = normalizeAngle(_camHeading + hDiff * (1 - Math.exp(-7.5 * dt)));
  }

  const fx = Math.sin(_camHeading);
  const fz = Math.cos(_camHeading);

  const trauma = Math.min(0.45, snap.cameraShake * snap.cameraShake);
  const shakeX = trauma > 0.005 ? (Math.random() - 0.5) * trauma * 0.55 : 0;
  const shakeY = trauma > 0.005 ? (Math.random() - 0.5) * trauma * 0.35 : 0;

  const attackCam = p.railgunCharge > 0 || p.railgunFireTimer > 0;
  const zoom = attackCam ? 8.6 : 10.2;
  const camH = attackCam ? 4.2 : 4.9;

  _camPos.set(p.x - fx * zoom + shakeX, camH + shakeY, p.z - fz * zoom);
  camera.position.lerp(_camPos, 1 - Math.exp(-9.0 * dt));

  const lookX = p.x + fx * 3.4;
  const lookZ = p.z + fz * 3.4;
  _camTarget.set(lookX * 0.84 + r.x * 0.16, 0.95, lookZ * 0.84 + r.z * 0.16);

  if (!_targetInitialized) {
    _smoothTarget.copy(_camTarget);
    _targetInitialized = true;
  } else {
    _smoothTarget.lerp(_camTarget, 1 - Math.exp(-12.0 * dt));
  }

  camera.lookAt(_smoothTarget);

  const targetFov =
    p.boostTimer > 0 || p.dragonTimer > 0
      ? 56
      : attackCam
        ? 50
        : 52 + Math.min(3.5, p.speed * 0.09);

  if (Math.abs(camera.fov - targetFov) > 0.15) {
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6.0 * dt));
    camera.updateProjectionMatrix();
  }
}
