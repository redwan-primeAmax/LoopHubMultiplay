import * as THREE from 'three';
import { ARENA_RADIUS, BOOST_PAD_COORDS } from './constants';

export function createStadiumArena(
  scene: THREE.Scene,
  segments: number
): {
  energyRing: THREE.Mesh;
  dispose: () => void;
} {
  const disposables: Array<{ dispose: () => void }> = [];

  // Bright silver-white stadium base & inner battle deck (matches anime Battle League Stadium)
  const floorGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 1.4, 1.4, segments);
  const floorMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.7;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  const innerDeckGeo = new THREE.CircleGeometry(ARENA_RADIUS - 2.8, segments);
  innerDeckGeo.rotateX(-Math.PI / 2);
  const innerDeckMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
  const innerDeck = new THREE.Mesh(innerDeckGeo, innerDeckMat);
  innerDeck.position.y = 0.01;
  scene.add(innerDeck);
  disposables.push(innerDeckGeo, innerDeckMat);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.35 });
  const crossGeo = new THREE.PlaneGeometry(ARENA_RADIUS * 1.85, 0.28);
  crossGeo.rotateX(-Math.PI / 2);
  const cross1 = new THREE.Mesh(crossGeo, lineMat);
  cross1.position.y = 0.02;
  const cross2 = new THREE.Mesh(crossGeo, lineMat);
  cross2.rotation.y = Math.PI / 2;
  cross2.position.y = 0.02;
  scene.add(cross1, cross2);
  disposables.push(lineMat, crossGeo);

  const outerTrackGeo = new THREE.RingGeometry(ARENA_RADIUS - 3.3, ARENA_RADIUS - 2.5, segments);
  outerTrackGeo.rotateX(-Math.PI / 2);
  const trackMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.82 });
  const outerTrack = new THREE.Mesh(outerTrackGeo, trackMat);
  outerTrack.position.y = 0.025;
  scene.add(outerTrack);

  const centerRingGeo = new THREE.RingGeometry(5.2, 6.1, segments);
  centerRingGeo.rotateX(-Math.PI / 2);
  const centerMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 });
  const centerRing = new THREE.Mesh(centerRingGeo, centerMat);
  centerRing.position.y = 0.025;
  scene.add(centerRing);
  disposables.push(outerTrackGeo, trackMat, centerRingGeo, centerMat);

  // 4 Glowing Power-Coin / Speed Boost Pads
  const padOuterGeo = new THREE.RingGeometry(1.45, 2.05, 20);
  padOuterGeo.rotateX(-Math.PI / 2);
  const padCoreGeo = new THREE.CircleGeometry(1.15, 20);
  padCoreGeo.rotateX(-Math.PI / 2);
  const padOuterMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.92 });
  const padCoreMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.65 });
  for (const [px, pz] of BOOST_PAD_COORDS) {
    const ring = new THREE.Mesh(padOuterGeo, padOuterMat);
    ring.position.set(px, 0.035, pz);
    const core = new THREE.Mesh(padCoreGeo, padCoreMat);
    core.position.set(px, 0.03, pz);
    scene.add(ring, core);
  }
  disposables.push(padOuterGeo, padCoreGeo, padOuterMat, padCoreMat);

  const barrierGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.34, 10, segments);
  barrierGeo.rotateX(Math.PI / 2);
  const barrierMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const energyRing = new THREE.Mesh(barrierGeo, barrierMat);
  energyRing.position.y = 0.38;
  scene.add(energyRing);
  disposables.push(barrierGeo, barrierMat);

  // 2 Opposite Glowing Launch Tunnels (Player Blue +Z, Rival Crimson -Z)
  const gateArchGeo = new THREE.TorusGeometry(3.2, 0.35, 8, 20, Math.PI);
  const gatePillarGeo = new THREE.BoxGeometry(0.9, 3.6, 2.2);
  const gatePillarMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const blueGateMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const redGateMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  disposables.push(gateArchGeo, gatePillarGeo, gatePillarMat, blueGateMat, redGateMat);

  for (const [zPos, mat] of [[ARENA_RADIUS + 0.6, blueGateMat], [-ARENA_RADIUS - 0.6, redGateMat]] as const) {
    const arch = new THREE.Mesh(gateArchGeo, mat);
    arch.position.set(0, 0.4, zPos);
    const pL = new THREE.Mesh(gatePillarGeo, gatePillarMat);
    pL.position.set(-3.2, 1.8, zPos);
    const pR = new THREE.Mesh(gatePillarGeo, gatePillarMat);
    pR.position.set(3.2, 1.8, zPos);
    scene.add(arch, pL, pR);
  }

  // Colosseum Stadium Tiers & Neon Crowd Rim
  const tier1Geo = new THREE.CylinderGeometry(ARENA_RADIUS + 6.5, ARENA_RADIUS + 2.2, 4.4, segments, 1, true);
  const tier1Mat = new THREE.MeshLambertMaterial({ color: 0x1e293b, side: THREE.BackSide });
  const tier1 = new THREE.Mesh(tier1Geo, tier1Mat);
  tier1.position.y = 2.2;
  const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS + 4.8, 0.24, 8, segments);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const stadiumRim = new THREE.Mesh(rimGeo, rimMat);
  stadiumRim.position.y = 4.4;
  scene.add(tier1, stadiumRim);
  disposables.push(tier1Geo, tier1Mat, rimGeo, rimMat);

  const pylonGeo = new THREE.BoxGeometry(1.1, 10.5, 1.1);
  const pylonMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const lampGeo = new THREE.BoxGeometry(2.6, 1.1, 0.6);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  disposables.push(pylonGeo, pylonMat, lampGeo, lampMat);

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.52;
    const dist = ARENA_RADIUS + 4.4;
    const pylon = new THREE.Mesh(pylonGeo, pylonMat);
    pylon.position.set(Math.cos(angle) * dist, 5.2, Math.sin(angle) * dist);
    pylon.lookAt(0, 5.2, 0);
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(0, 5.0, 0.65);
    pylon.add(lamp);
    scene.add(pylon);
  }

  return {
    energyRing,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
