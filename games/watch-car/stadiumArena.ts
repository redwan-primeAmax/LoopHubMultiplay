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

  // Glowing Launch Turntables + Mechanical Wheel Clamps at (0, 0.03, 25) Blue & (0, 0.03, -25) Red
  const ttBaseGeo = new THREE.CylinderGeometry(2.6, 2.85, 0.14, 28);
  const ttBaseMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const ttOuterGeo = new THREE.RingGeometry(2.3, 2.7, 28);
  ttOuterGeo.rotateX(-Math.PI / 2);
  const ttInnerGeo = new THREE.RingGeometry(1.05, 1.35, 24);
  ttInnerGeo.rotateX(-Math.PI / 2);
  const clampHousingGeo = new THREE.BoxGeometry(0.55, 0.42, 0.78);
  const clampJawGeo = new THREE.BoxGeometry(0.46, 0.22, 0.56);
  const clampTrimGeo = new THREE.BoxGeometry(0.14, 0.45, 0.72);
  const clampMetalMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const ttBlueMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
  const ttRedMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.9 });
  disposables.push(
    ttBaseGeo,
    ttBaseMat,
    ttOuterGeo,
    ttInnerGeo,
    clampHousingGeo,
    clampJawGeo,
    clampTrimGeo,
    clampMetalMat,
    ttBlueMat,
    ttRedMat
  );

  for (const [tz, glowMat] of [[25, ttBlueMat], [-25, ttRedMat]] as const) {
    const turntable = new THREE.Group();
    turntable.position.set(0, 0.03, tz);

    const base = new THREE.Mesh(ttBaseGeo, ttBaseMat);
    base.position.y = 0.07;
    const outerGlow = new THREE.Mesh(ttOuterGeo, glowMat);
    outerGlow.position.y = 0.145;
    const innerGlow = new THREE.Mesh(ttInnerGeo, glowMat);
    innerGlow.position.y = 0.145;
    turntable.add(base, outerGlow, innerGlow);

    for (const [cx, cz] of [[-1.55, -1.2], [1.55, -1.2], [-1.55, 1.2], [1.55, 1.2]]) {
      const clamp = new THREE.Group();
      clamp.position.set(cx, 0.26, cz);
      const housing = new THREE.Mesh(clampHousingGeo, clampMetalMat);
      const jaw = new THREE.Mesh(clampJawGeo, clampMetalMat);
      jaw.position.set(cx > 0 ? -0.32 : 0.32, 0.06, 0);
      jaw.rotation.z = cx > 0 ? 0.22 : -0.22;
      const trim = new THREE.Mesh(clampTrimGeo, glowMat);
      trim.position.set(cx > 0 ? 0.24 : -0.24, 0.02, 0);
      clamp.add(housing, jaw, trim);
      turntable.add(clamp);
    }

    scene.add(turntable);
  }

  // Floating 4-Sided Jumbotron suspended above arena center (y = 14.5)
  const jumbotron = new THREE.Group();
  jumbotron.position.set(0, 14.5, 0);

  const jCoreGeo = new THREE.BoxGeometry(6.8, 3.6, 6.8);
  const jCoreMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const jCrownGeo = new THREE.CylinderGeometry(1.9, 3.2, 0.9, 4);
  jCrownGeo.rotateY(Math.PI / 4);
  const jFrameGeo = new THREE.BoxGeometry(7.2, 0.26, 7.2);
  const jPillarGeo = new THREE.BoxGeometry(0.32, 3.9, 0.32);
  const jCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const jOrangeMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const jScreenGeo = new THREE.PlaneGeometry(5.6, 2.5);
  const jScreenMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
  const jScreenBarGeo = new THREE.PlaneGeometry(5.6, 0.2);
  disposables.push(
    jCoreGeo,
    jCoreMat,
    jCrownGeo,
    jFrameGeo,
    jPillarGeo,
    jCyanMat,
    jOrangeMat,
    jScreenGeo,
    jScreenMat,
    jScreenBarGeo
  );

  const jCore = new THREE.Mesh(jCoreGeo, jCoreMat);
  const jCrown = new THREE.Mesh(jCrownGeo, jCoreMat);
  jCrown.position.y = 2.25;
  const jTopFrame = new THREE.Mesh(jFrameGeo, jCyanMat);
  jTopFrame.position.y = 1.85;
  const jBotFrame = new THREE.Mesh(jFrameGeo, jOrangeMat);
  jBotFrame.position.y = -1.85;
  jumbotron.add(jCore, jCrown, jTopFrame, jBotFrame);

  for (const [px, pz] of [[-3.45, -3.45], [3.45, -3.45], [-3.45, 3.45], [3.45, 3.45]]) {
    const pillar = new THREE.Mesh(jPillarGeo, jCyanMat);
    pillar.position.set(px, 0, pz);
    jumbotron.add(pillar);
  }

  for (let s = 0; s < 4; s++) {
    const face = new THREE.Group();
    face.rotation.y = (s * Math.PI) / 2;
    const screen = new THREE.Mesh(jScreenGeo, jScreenMat);
    screen.position.z = 3.43;
    const topBar = new THREE.Mesh(jScreenBarGeo, s % 2 === 0 ? jCyanMat : jOrangeMat);
    topBar.position.set(0, 1.15, 3.44);
    face.add(screen, topBar);
    jumbotron.add(face);
  }
  scene.add(jumbotron);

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
  const beamLen = 30;
  const beamGeo = new THREE.ConeGeometry(5.2, beamLen, 16, 1, true);
  beamGeo.translate(0, -beamLen / 2, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(pylonGeo, pylonMat, lampGeo, lampMat, beamGeo, beamMat);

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

    const beamDist = dist - 0.65;
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(Math.cos(angle) * beamDist, 10.2, Math.sin(angle) * beamDist);
    beam.lookAt(0, 0.2, 0);
    scene.add(beam);
  }

  return {
    energyRing,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
