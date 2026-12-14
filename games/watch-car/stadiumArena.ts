import * as THREE from 'three';
import { ARENA_RADIUS } from './constants';

export function createStadiumArena(
  scene: THREE.Scene,
  segments: number
): {
  energyRing: THREE.Mesh;
  dispose: () => void;
} {
  const disposables: Array<{ dispose: () => void }> = [];

  const floorGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 1.4, 1.4, segments);
  const floorMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.7;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  const innerDeckGeo = new THREE.CircleGeometry(ARENA_RADIUS - 3.0, segments);
  innerDeckGeo.rotateX(-Math.PI / 2);
  const innerDeckMat = new THREE.MeshLambertMaterial({ color: 0x263449 });
  const innerDeck = new THREE.Mesh(innerDeckGeo, innerDeckMat);
  innerDeck.position.y = 0.01;
  scene.add(innerDeck);
  disposables.push(innerDeckGeo, innerDeckMat);

  const outerTrackGeo = new THREE.RingGeometry(ARENA_RADIUS - 3.3, ARENA_RADIUS - 2.6, segments);
  outerTrackGeo.rotateX(-Math.PI / 2);
  const trackMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.65,
  });
  const outerTrack = new THREE.Mesh(outerTrackGeo, trackMat);
  outerTrack.position.y = 0.025;
  scene.add(outerTrack);

  const centerRingGeo = new THREE.RingGeometry(5.5, 6.2, segments);
  centerRingGeo.rotateX(-Math.PI / 2);
  const centerMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.72,
  });
  const centerRing = new THREE.Mesh(centerRingGeo, centerMat);
  centerRing.position.y = 0.025;
  scene.add(centerRing);
  disposables.push(outerTrackGeo, trackMat, centerRingGeo, centerMat);

  const barrierGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.28, 10, segments);
  barrierGeo.rotateX(Math.PI / 2);
  const barrierMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const energyRing = new THREE.Mesh(barrierGeo, barrierMat);
  energyRing.position.y = 0.36;
  scene.add(energyRing);
  disposables.push(barrierGeo, barrierMat);

  const pylonGeo = new THREE.BoxGeometry(1.1, 9.5, 1.1);
  const pylonMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const lampGeo = new THREE.BoxGeometry(2.0, 0.9, 0.6);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
  disposables.push(pylonGeo, pylonMat, lampGeo, lampMat);

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const dist = ARENA_RADIUS + 2.4;
    const pylon = new THREE.Mesh(pylonGeo, pylonMat);
    pylon.position.set(Math.cos(angle) * dist, 4.2, Math.sin(angle) * dist);
    pylon.lookAt(0, 4.2, 0);
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(0, 4.4, 0.65);
    pylon.add(lamp);
    scene.add(pylon);
  }

  return {
    energyRing,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
