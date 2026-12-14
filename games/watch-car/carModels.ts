import * as THREE from 'three';
import { ARENA_RADIUS } from './constants';
import { EyeExpression } from './types';

export interface WatchCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Mesh[];
  leftBay: THREE.Group;
  rightBay: THREE.Group;
  leftChargeOrb: THREE.Mesh;
  rightChargeOrb: THREE.Mesh;
  boosterFlames: THREE.Mesh[];
  dragonAura: THREE.Group;
  windshieldMat: THREE.MeshBasicMaterial;
  currentExpression: EyeExpression;
  eyeTextures: Record<EyeExpression, THREE.CanvasTexture>;
  dispose: () => void;
}

function drawWindshieldEyes(
  expression: EyeExpression,
  primaryHex: string,
  eyeGlowHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle visor reflection
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  const eyeColor =
    expression === 'dragon'
      ? '#fde047'
      : expression === 'hit'
      ? '#f87171'
      : eyeGlowHex;

  ctx.save();
  ctx.shadowColor = eyeColor;
  ctx.shadowBlur = 14;
  ctx.fillStyle = eyeColor;

  const drawSingleEye = (cx: number, flip: number) => {
    ctx.save();
    ctx.translate(cx, 66);
    ctx.scale(flip, 1);
    ctx.beginPath();
    if (expression === 'hit') {
      // Wince / X-arc eye
      ctx.lineWidth = 8;
      ctx.strokeStyle = eyeColor;
      ctx.moveTo(-26, -16);
      ctx.lineTo(16, 0);
      ctx.lineTo(-26, 16);
      ctx.stroke();
    } else if (expression === 'attack' || expression === 'dragon') {
      // Sharp determined anime battle eyes
      ctx.moveTo(-34, -18);
      ctx.lineTo(28, -4);
      ctx.lineTo(20, 16);
      ctx.lineTo(-28, 12);
      ctx.closePath();
      ctx.fill();
      // Pupil highlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4, 2, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (expression === 'boost') {
      // Narrowed speed eyes
      ctx.moveTo(-34, -10);
      ctx.lineTo(30, -6);
      ctx.lineTo(24, 10);
      ctx.lineTo(-30, 8);
      ctx.closePath();
      ctx.fill();
    } else {
      // Determined default Watch Car eyes
      ctx.moveTo(-30, -14);
      ctx.lineTo(26, -8);
      ctx.lineTo(22, 16);
      ctx.lineTo(-26, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 1, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  drawSingleEye(74, 1);
  drawSingleEye(182, -1);
  ctx.restore();

  // Center bridge accent
  ctx.fillStyle = primaryHex;
  ctx.fillRect(122, 10, 12, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWatchCarRig(options: {
  isPlayer: boolean;
  bodyColor: number;
  trimColor: number;
  glowColor: number;
  eyeHex: string;
}): WatchCarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // Baked drop-shadow oval (replaces expensive ShadowMap on low-end mobile)
  const shadowGeo = new THREE.CircleGeometry(1.75, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x020617,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.scale.set(0.88, 1, 1.32);
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);
  disposables.push(shadowGeo, shadowMat);

  // Underglow ring
  const underGeo = new THREE.RingGeometry(1.15, 1.38, 24);
  underGeo.rotateX(-Math.PI / 2);
  const underMat = new THREE.MeshBasicMaterial({
    color: options.glowColor,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const underMesh = new THREE.Mesh(underGeo, underMat);
  underMesh.scale.set(0.85, 1, 1.35);
  underMesh.position.y = 0.045;
  root.add(underMesh);
  disposables.push(underGeo, underMat);

  // Sleek aerodynamic Watch Car side silhouette extruded along X then centered
  const profile = new THREE.Shape();
  profile.moveTo(-1.68, 0.24);
  profile.lineTo(1.72, 0.22); // low front splitter
  profile.lineTo(1.82, 0.44); // nose tip
  profile.lineTo(1.05, 0.68); // hood slope
  profile.lineTo(0.42, 1.08); // windshield
  profile.lineTo(-0.56, 1.08); // roof
  profile.lineTo(-1.42, 0.78); // fastback rear
  profile.lineTo(-1.74, 0.56); // tail
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.54,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  // Center extrusion on X and orient nose along +Z
  bodyGeo.translate(0, 0, -0.77);
  bodyGeo.rotateY(-Math.PI / 2);
  const bodyMat = new THREE.MeshLambertMaterial({ color: options.bodyColor });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyGroup.add(bodyMesh);
  disposables.push(bodyGeo, bodyMat);

  // Racing hood & roof center stripe
  const stripeGeo = new THREE.BoxGeometry(0.46, 0.06, 2.75);
  const stripeMat = new THREE.MeshLambertMaterial({ color: options.trimColor });
  const stripeMesh = new THREE.Mesh(stripeGeo, stripeMat);
  stripeMesh.position.set(0, 0.94, 0.05);
  bodyGroup.add(stripeMesh);
  disposables.push(stripeGeo, stripeMat);

  // Rear sporty GT spoiler wing
  const wingGeo = new THREE.BoxGeometry(1.72, 0.08, 0.34);
  const wingMat = new THREE.MeshLambertMaterial({ color: options.trimColor });
  const wingMesh = new THREE.Mesh(wingGeo, wingMat);
  wingMesh.position.set(0, 1.15, -1.48);
  bodyGroup.add(wingMesh);

  const strutGeo = new THREE.BoxGeometry(0.1, 0.34, 0.16);
  const leftStrut = new THREE.Mesh(strutGeo, bodyMat);
  leftStrut.position.set(-0.55, 0.96, -1.46);
  const rightStrut = new THREE.Mesh(strutGeo, bodyMat);
  rightStrut.position.set(0.55, 0.96, -1.46);
  bodyGroup.add(leftStrut, rightStrut);
  disposables.push(wingGeo, wingMat, strutGeo);

  // Expressive animated windshield eyes
  const eyeTextures: Record<EyeExpression, THREE.CanvasTexture> = {
    determined: drawWindshieldEyes('determined', options.isPlayer ? '#38bdf8' : '#ef4444', options.eyeHex),
    attack: drawWindshieldEyes('attack', options.isPlayer ? '#38bdf8' : '#ef4444', options.eyeHex),
    boost: drawWindshieldEyes('boost', options.isPlayer ? '#38bdf8' : '#ef4444', options.eyeHex),
    hit: drawWindshieldEyes('hit', options.isPlayer ? '#38bdf8' : '#ef4444', options.eyeHex),
    dragon: drawWindshieldEyes('dragon', options.isPlayer ? '#facc15' : '#ef4444', options.eyeHex),
  };
  Object.values(eyeTextures).forEach((t) => disposables.push(t));

  const windshieldGeo = new THREE.PlaneGeometry(1.24, 0.52);
  const windshieldMat = new THREE.MeshBasicMaterial({
    map: eyeTextures.determined,
  });
  const windshieldMesh = new THREE.Mesh(windshieldGeo, windshieldMat);
  windshieldMesh.position.set(0, 0.89, 0.72);
  windshieldMesh.rotation.x = -0.92;
  bodyGroup.add(windshieldMesh);
  disposables.push(windshieldGeo, windshieldMat);

  // Headlights
  const headGeo = new THREE.BoxGeometry(0.32, 0.12, 0.08);
  const headMat = new THREE.MeshBasicMaterial({ color: options.glowColor });
  const headL = new THREE.Mesh(headGeo, headMat);
  headL.position.set(-0.58, 0.42, 1.78);
  const headR = new THREE.Mesh(headGeo, headMat);
  headR.position.set(0.58, 0.42, 1.78);
  bodyGroup.add(headL, headR);
  disposables.push(headGeo, headMat);

  // 4 glowing Watch Car wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshBasicMaterial({ color: options.glowColor });
  disposables.push(wheelGeo, tireMat, rimGeo, rimMat);

  const wheels: THREE.Mesh[] = [];
  const wheelPositions: Array<[number, number, number]> = [
    [-0.92, 0.36, 1.08],
    [0.92, 0.36, 1.08],
    [-0.92, 0.36, -1.04],
    [0.92, 0.36, -1.04],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    tire.add(rim);
    tire.position.set(wx, wy, wz);
    bodyGroup.add(tire);
    wheels.push(tire);
  }

  // Pop-out side weapon bays (Blue Buster Railgun & Electric Pulse cannons)
  const bayGeo = new THREE.BoxGeometry(0.36, 0.26, 0.88);
  const bayMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const barrelGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.72, 10);
  barrelGeo.rotateX(Math.PI / 2);
  const barrelMat = new THREE.MeshBasicMaterial({ color: options.glowColor });
  const orbGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const orbMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(bayGeo, bayMat, barrelGeo, barrelMat, orbGeo, orbMat);

  const buildWeaponBay = (side: -1 | 1) => {
    const bay = new THREE.Group();
    const housing = new THREE.Mesh(bayGeo, bayMat);
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(side * 0.08, 0.02, 0.36);
    const orb = new THREE.Mesh(orbGeo, orbMat.clone());
    disposables.push(orb.material);
    orb.position.set(side * 0.08, 0.02, 0.76);
    bay.add(housing, barrel, orb);
    bay.position.set(side * 0.74, 0.54, 0.08);
    bodyGroup.add(bay);
    return { bay, orb };
  };

  const left = buildWeaponBay(-1);
  const right = buildWeaponBay(1);

  // Twin rear Wind Booster flames
  const flameGeo = new THREE.ConeGeometry(0.18, 0.95, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: options.glowColor,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(flameGeo, flameMat);
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.38, 0.36, -2.08);
  flameL.visible = false;
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.38, 0.36, -2.08);
  flameR.visible = false;
  bodyGroup.add(flameL, flameR);

  // Power Coin Blue Dragon Rush Aura
  const dragonAura = new THREE.Group();
  const auraRingGeo = new THREE.TorusGeometry(1.9, 0.11, 10, 28);
  const auraRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
  });
  const auraGoldMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
  });
  const ring1 = new THREE.Mesh(auraRingGeo, auraRingMat);
  ring1.rotation.x = Math.PI / 2.4;
  const ring2 = new THREE.Mesh(auraRingGeo, auraGoldMat);
  ring2.rotation.y = Math.PI / 3;
  dragonAura.add(ring1, ring2);
  dragonAura.position.y = 0.65;
  dragonAura.visible = false;
  bodyGroup.add(dragonAura);
  disposables.push(auraRingGeo, auraRingMat, auraGoldMat);

  return {
    root,
    bodyGroup,
    wheels,
    leftBay: left.bay,
    rightBay: right.bay,
    leftChargeOrb: left.orb,
    rightChargeOrb: right.orb,
    boosterFlames: [flameL, flameR],
    dragonAura,
    windshieldMat,
    currentExpression: 'determined',
    eyeTextures,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function createStadiumArena(
  scene: THREE.Scene,
  segments: number
): {
  energyRing: THREE.Mesh;
  dispose: () => void;
} {
  const disposables: Array<{ dispose: () => void }> = [];

  // Battle Arena Platform
  const floorGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 1.2, 1.4, segments);
  const floorMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.7;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  // Inner tech battle grid markings
  const outerTrackGeo = new THREE.RingGeometry(ARENA_RADIUS - 3.2, ARENA_RADIUS - 2.6, segments);
  outerTrackGeo.rotateX(-Math.PI / 2);
  const trackMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.5,
  });
  const outerTrack = new THREE.Mesh(outerTrackGeo, trackMat);
  outerTrack.position.y = 0.02;
  scene.add(outerTrack);

  const centerRingGeo = new THREE.RingGeometry(5.6, 6.2, segments);
  centerRingGeo.rotateX(-Math.PI / 2);
  const centerMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.55,
  });
  const centerRing = new THREE.Mesh(centerRingGeo, centerMat);
  centerRing.position.y = 0.02;
  scene.add(centerRing);
  disposables.push(outerTrackGeo, trackMat, centerRingGeo, centerMat);

  // Glowing perimeter Watch Car energy barrier
  const barrierGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.28, 10, segments);
  barrierGeo.rotateX(Math.PI / 2);
  const barrierMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const energyRing = new THREE.Mesh(barrierGeo, barrierMat);
  energyRing.position.y = 0.38;
  scene.add(energyRing);
  disposables.push(barrierGeo, barrierMat);

  // 6 Stadium Floodlight Pylons around perimeter
  const pylonGeo = new THREE.BoxGeometry(1.1, 9.5, 1.1);
  const pylonMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const lampGeo = new THREE.BoxGeometry(1.8, 0.85, 0.6);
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
