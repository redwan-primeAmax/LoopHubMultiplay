import * as THREE from 'three';
import { WatchBattleSnapshot } from './types';

const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

export function stepAnimeCamera(
  camera: THREE.PerspectiveCamera,
  snap: WatchBattleSnapshot,
  dt: number
): void {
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
    camera.position.lerp(_camPos, Math.min(1, dt * 6.5));
    camera.lookAt(_camTarget);
    return;
  }

  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  const rx = Math.cos(p.heading);
  const rz = -Math.sin(p.heading);
  const trauma = snap.cameraShake * snap.cameraShake;
  const shakeX = trauma > 0 ? (Math.random() - 0.5) * trauma * 1.4 : 0;
  const shakeY = trauma > 0 ? (Math.random() - 0.5) * trauma * 0.95 : 0;

  const dist = Math.hypot(r.x - p.x, r.z - p.z);
  const attackCam = p.railgunCharge > 0 || p.railgunFireTimer > 0;
  const neckAndNeck = dist < 8.5 && p.speed > 16 && r.speed > 16;

  const zoom = attackCam ? 6.8 : snap.slowMoTimer > 0 ? 7.4 : neckAndNeck ? 8.6 : 9.8;
  const camH = attackCam ? 3.2 : snap.slowMoTimer > 0 ? 3.8 : neckAndNeck ? 3.4 : 4.9;
  const sideOffset = attackCam ? 2.4 : neckAndNeck ? 2.1 : 0;

  _camPos.set(
    p.x - fx * zoom + rx * sideOffset + shakeX,
    camH + shakeY,
    p.z - fz * zoom + rz * sideOffset
  );
  camera.position.lerp(_camPos, Math.min(1, dt * 8.5));

  const lookX = p.x + fx * 5.2;
  const lookZ = p.z + fz * 5.2;
  _camTarget.set(lookX * 0.78 + r.x * 0.22, 0.95, lookZ * 0.78 + r.z * 0.22);
  camera.lookAt(_camTarget);

  // Drift bank roll ±8°
  const targetRoll = p.isDrifting ? -p.driftDir * 0.14 : 0;
  camera.rotation.z += (targetRoll - camera.rotation.z) * Math.min(1, dt * 7);

  const targetFov = attackCam
    ? 42
    : snap.slowMoTimer > 0
      ? 45
      : p.boostTimer > 0 || p.dragonTimer > 0
        ? 65
        : 52 + Math.min(7, p.speed * 0.2);

  if (Math.abs(camera.fov - targetFov) > 0.1) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
    camera.updateProjectionMatrix();
  }
}
