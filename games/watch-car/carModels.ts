import * as THREE from 'three';
import { ARENA_RADIUS } from './constants';
import { EyeExpression } from './types';

export interface WatchCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  leftBay: THREE.Group;
  rightBay: THREE.Group;
  roofRailgunPod: THREE.Group;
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

  // Sleek dark-tinted anime visor glass
  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#0b1528');
  bg.addColorStop(0.5, '#070d1a');
  bg.addColorStop(1, '#111c33');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle top glass specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.beginPath();
  ctx.moveTo(16, 10);
  ctx.lineTo(240, 10);
  ctx.lineTo(210, 26);
  ctx.lineTo(46, 26);
  ctx.closePath();
  ctx.fill();

  const eyeColor =
    expression === 'dragon'
      ? '#fde047'
      : expression === 'hit'
      ? '#f87171'
      : eyeGlowHex;

  ctx.save();
  ctx.shadowColor = eyeColor;
  ctx.shadowBlur = 16;

  const drawSingleEye = (cx: number, flip: number) => {
    ctx.save();
    ctx.translate(cx, 68);
    ctx.scale(flip, 1);

    if (expression === 'hit') {
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.strokeStyle = eyeColor;
      ctx.beginPath();
      ctx.moveTo(-24, -15);
      ctx.lineTo(14, 0);
      ctx.lineTo(-24, 15);
      ctx.stroke();
    } else {
      // Anime sclera + colored iris + bright pupil highlight
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      if (expression === 'attack' || expression === 'dragon') {
        ctx.moveTo(-36, -18);
        ctx.lineTo(30, -4);
        ctx.lineTo(22, 18);
        ctx.lineTo(-30, 14);
      } else if (expression === 'boost') {
        ctx.moveTo(-36, -11);
        ctx.lineTo(32, -6);
        ctx.lineTo(26, 12);
        ctx.lineTo(-32, 10);
      } else {
        ctx.moveTo(-32, -16);
        ctx.lineTo(28, -8);
        ctx.lineTo(24, 18);
        ctx.lineTo(-28, 16);
      }
      ctx.closePath();
      ctx.fill();

      // Glowing iris
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.ellipse(4, 2, 14, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep pupil + specular glint
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(5, 2, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -3, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  drawSingleEye(74, 1);
  drawSingleEye(182, -1);
  ctx.restore();

  // Center visor divider
  ctx.fillStyle = primaryHex;
  ctx.fillRect(122, 6, 12, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSculptedWheel(
  tireGeo: THREE.CylinderGeometry,
  tireMat: THREE.Material,
  hubGeo: THREE.CylinderGeometry,
  hubMat: THREE.Material,
  spokeGeo: THREE.BoxGeometry,
  rimMat: THREE.Material
): THREE.Group {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(tireGeo, tireMat);
  const hub = new THREE.Mesh(hubGeo, hubMat);

  // Iconic Watch Car X-shaped glowing rim spokes on outer face
  const spoke1 = new THREE.Mesh(spokeGeo, rimMat);
  spoke1.rotation.x = Math.PI / 4;
  const spoke2 = new THREE.Mesh(spokeGeo, rimMat);
  spoke2.rotation.x = -Math.PI / 4;

  wheel.add(tire, hub, spoke1, spoke2);
  return wheel;
}

export function createWatchCarRig(options: {
  isPlayer: boolean;
  bodyColor: number;
  secondaryColor: number;
  trimColor: number;
  glowColor: number;
  eyeHex: string;
}): WatchCarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // Baked drop-shadow oval
  const shadowGeo = new THREE.CircleGeometry(1.9, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x020617,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.scale.set(0.92, 1, 1.38);
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);
  disposables.push(shadowGeo, shadowMat);

  // Underglow ring
  const underGeo = new THREE.RingGeometry(1.22, 1.48, 28);
  underGeo.rotateX(-Math.PI / 2);
  const underMat = new THREE.MeshBasicMaterial({
    color: options.glowColor,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const underMesh = new THREE.Mesh(underGeo, underMat);
  underMesh.scale.set(0.88, 1, 1.36);
  underMesh.position.y = 0.04;
  root.add(underMesh);
  disposables.push(underGeo, underMat);

  // Glossy supercar materials (MeshPhongMaterial for crisp specular highlights)
  const paintMat = new THREE.MeshPhongMaterial({
    color: options.bodyColor,
    specular: 0x93c5fd,
    shininess: 75,
  });
  const secondaryMat = new THREE.MeshPhongMaterial({
    color: options.secondaryColor,
    specular: 0xffffff,
    shininess: 65,
  });
  const darkTrimMat = new THREE.MeshPhongMaterial({
    color: options.trimColor,
    specular: 0x64748b,
    shininess: 40,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: options.glowColor });
  disposables.push(paintMat, secondaryMat, darkTrimMat, glowMat);

  // 1. Low carbon-fiber aerodynamic chassis floor & front splitter
  const chassisGeo = new THREE.BoxGeometry(1.76, 0.16, 3.62);
  const chassis = new THREE.Mesh(chassisGeo, darkTrimMat);
  chassis.position.set(0, 0.24, 0);
  bodyGroup.add(chassis);
  disposables.push(chassisGeo);

  // Tapered front splitter lip (Viper / Lamborghini nose)
  const splitterGeo = new THREE.CylinderGeometry(0.68, 0.88, 0.12, 6);
  splitterGeo.scale(1.18, 1, 0.72);
  const splitter = new THREE.Mesh(splitterGeo, secondaryMat);
  splitter.position.set(0, 0.23, 1.66);
  bodyGroup.add(splitter);
  disposables.push(splitterGeo);

  // 2. Sculpted central body fuselage (tapered nose -> wide rear)
  const centerBodyGeo = new THREE.BoxGeometry(1.26, 0.42, 3.22);
  const centerBody = new THREE.Mesh(centerBodyGeo, paintMat);
  centerBody.position.set(0, 0.48, -0.02);
  bodyGroup.add(centerBody);
  disposables.push(centerBodyGeo);

  // Sloped hood curve (angled wedge from windshield down to front nose)
  const hoodGeo = new THREE.BoxGeometry(1.18, 0.22, 1.28);
  const hood = new THREE.Mesh(hoodGeo, paintMat);
  hood.position.set(0, 0.56, 1.06);
  hood.rotation.x = 0.22;
  bodyGroup.add(hood);

  // Dual hood air-intake vents + racing center stripe
  const ventGeo = new THREE.BoxGeometry(0.32, 0.08, 0.56);
  const ventL = new THREE.Mesh(ventGeo, darkTrimMat);
  ventL.position.set(-0.34, 0.68, 1.02);
  ventL.rotation.x = 0.22;
  const ventR = new THREE.Mesh(ventGeo, darkTrimMat);
  ventR.position.set(0.34, 0.68, 1.02);
  ventR.rotation.x = 0.22;
  const hoodStripeGeo = new THREE.BoxGeometry(0.28, 0.06, 1.22);
  const hoodStripe = new THREE.Mesh(hoodStripeGeo, secondaryMat);
  hoodStripe.position.set(0, 0.68, 1.08);
  hoodStripe.rotation.x = 0.22;
  bodyGroup.add(ventL, ventR, hoodStripe);
  disposables.push(hoodGeo, ventGeo, hoodStripeGeo);

  // Bluewill's iconic White Face / Blood's aggressive front grille bumper
  const faceGeo = new THREE.BoxGeometry(1.36, 0.28, 0.34);
  const faceMesh = new THREE.Mesh(faceGeo, options.isPlayer ? secondaryMat : darkTrimMat);
  faceMesh.position.set(0, 0.4, 1.72);
  bodyGroup.add(faceMesh);
  disposables.push(faceGeo);

  // 3. Four sculpted rounded wheel-arch fenders (widebody Viper/Lamborghini stance!)
  const fenderGeo = new THREE.CylinderGeometry(0.46, 0.48, 0.44, 14, 1, false, 0, Math.PI);
  fenderGeo.rotateZ(Math.PI / 2);
  fenderGeo.rotateY(Math.PI / 2);
  // Actually let's orient half-cylinders as arched wheel fenders along X
  const archGeo = new THREE.CylinderGeometry(0.5, 0.52, 0.42, 14);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.scale(1, 0.85, 1.12);
  const archPositions: Array<[number, number, number]> = [
    [-0.84, 0.46, 1.1],
    [0.84, 0.46, 1.1],
    [-0.88, 0.5, -1.04],
    [0.88, 0.5, -1.04],
  ];
  for (const [ax, ay, az] of archPositions) {
    const arch = new THREE.Mesh(archGeo, paintMat);
    arch.position.set(ax, ay, az);
    bodyGroup.add(arch);
  }
  disposables.push(fenderGeo, archGeo);

  // Side aero skirts connecting front & rear fenders
  const skirtGeo = new THREE.BoxGeometry(0.26, 0.32, 1.45);
  const skirtL = new THREE.Mesh(skirtGeo, secondaryMat);
  skirtL.position.set(-0.84, 0.38, 0.04);
  const skirtR = new THREE.Mesh(skirtGeo, secondaryMat);
  skirtR.position.set(0.84, 0.38, 0.04);
  bodyGroup.add(skirtL, skirtR);
  disposables.push(skirtGeo);

  // 4. Sculpted aerodynamic cockpit canopy (sleek sloped cabin)
  const cabinGeo = new THREE.CylinderGeometry(0.58, 0.78, 1.42, 6);
  cabinGeo.rotateX(Math.PI / 2);
  cabinGeo.scale(1.12, 0.62, 1);
  const cabin = new THREE.Mesh(cabinGeo, paintMat);
  cabin.position.set(0, 0.84, -0.14);
  bodyGroup.add(cabin);

  // Fastback rear engine decklouvers
  const deckGeo = new THREE.BoxGeometry(1.12, 0.24, 0.96);
  const deck = new THREE.Mesh(deckGeo, darkTrimMat);
  deck.position.set(0, 0.72, -1.12);
  deck.rotation.x = -0.18;
  bodyGroup.add(deck);
  disposables.push(cabinGeo, deckGeo);

  // 5. Expressive animated windshield eyes (angled smoothly on front canopy)
  const eyeTextures: Record<EyeExpression, THREE.CanvasTexture> = {
    determined: drawWindshieldEyes('determined', options.isPlayer ? '#38bdf8' : '#ef4444', options.eyeHex),
    attack: drawWindshieldEyes('attack', options.isPlayer ? '#38bdf8' : '#ef4444', options.eyeHex),
    boost: drawWindshieldEyes('boost', options.isPlayer ? '#38bdf8' : '#ef4444', options.eyeHex),
    hit: drawWindshieldEyes('hit', options.isPlayer ? '#38bdf8' : '#ef4444', options.eyeHex),
    dragon: drawWindshieldEyes('dragon', options.isPlayer ? '#facc15' : '#ef4444', options.eyeHex),
  };
  Object.values(eyeTextures).forEach((t) => disposables.push(t));

  const windshieldGeo = new THREE.PlaneGeometry(1.18, 0.56);
  const windshieldMat = new THREE.MeshBasicMaterial({
    map: eyeTextures.determined,
  });
  const windshield = new THREE.Mesh(windshieldGeo, windshieldMat);
  windshield.position.set(0, 0.86, 0.56);
  windshield.rotation.x = -0.82;
  bodyGroup.add(windshield);
  disposables.push(windshieldGeo, windshieldMat);

  // 6. GT-Inspired Twin-Strut Rear Spoiler Wing (swept + endplates!)
  const wingBladeGeo = new THREE.BoxGeometry(1.88, 0.08, 0.36);
  const wingBlade = new THREE.Mesh(wingBladeGeo, options.isPlayer ? paintMat : darkTrimMat);
  wingBlade.position.set(0, 1.16, -1.56);
  wingBlade.rotation.x = 0.08;

  const endPlateGeo = new THREE.BoxGeometry(0.06, 0.24, 0.42);
  const endL = new THREE.Mesh(endPlateGeo, secondaryMat);
  endL.position.set(-0.94, 1.14, -1.56);
  const endR = new THREE.Mesh(endPlateGeo, secondaryMat);
  endR.position.set(0.94, 1.14, -1.56);

  const strutGeo = new THREE.BoxGeometry(0.08, 0.42, 0.18);
  const strutL = new THREE.Mesh(strutGeo, darkTrimMat);
  strutL.position.set(-0.46, 0.94, -1.52);
  strutL.rotation.x = -0.2;
  const strutR = new THREE.Mesh(strutGeo, darkTrimMat);
  strutR.position.set(0.46, 0.94, -1.52);
  strutR.rotation.x = -0.2;
  bodyGroup.add(wingBlade, endL, endR, strutL, strutR);
  disposables.push(wingBladeGeo, endPlateGeo, strutGeo);

  // 7. Angular LED Headlights & Lamborghini-style Rear Taillights + Twin Exhausts
  const headGeo = new THREE.BoxGeometry(0.38, 0.11, 0.14);
  const headL = new THREE.Mesh(headGeo, glowMat);
  headL.position.set(-0.56, 0.44, 1.78);
  headL.rotation.y = -0.24;
  const headR = new THREE.Mesh(headGeo, glowMat);
  headR.position.set(0.56, 0.44, 1.78);
  headR.rotation.y = 0.24;
  bodyGroup.add(headL, headR);

  const tailMat = new THREE.MeshBasicMaterial({ color: options.isPlayer ? 0x38bdf8 : 0xf97316 });
  const tailGeo = new THREE.BoxGeometry(0.46, 0.12, 0.1);
  const tailL = new THREE.Mesh(tailGeo, tailMat);
  tailL.position.set(-0.56, 0.56, -1.78);
  const tailR = new THREE.Mesh(tailGeo, tailMat);
  tailR.position.set(0.56, 0.56, -1.78);

  const exhaustGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.28, 10);
  exhaustGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(exhaustGeo, darkTrimMat);
  exL.position.set(-0.36, 0.34, -1.78);
  const exR = new THREE.Mesh(exhaustGeo, darkTrimMat);
  exR.position.set(0.36, 0.34, -1.78);
  bodyGroup.add(tailL, tailR, exL, exR);
  disposables.push(headGeo, tailMat, tailGeo, exhaustGeo);

  // 8. 4 Sculpted Wheels with Iconic X-Shaped Glowing Rims
  const tireGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.28, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.3, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hubMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const spokeGeo = new THREE.BoxGeometry(0.32, 0.07, 0.44);
  disposables.push(tireGeo, tireMat, hubGeo, hubMat, spokeGeo);

  const wheels: THREE.Group[] = [];
  const wheelPositions: Array<[number, number, number]> = [
    [-0.95, 0.39, 1.1],
    [0.95, 0.39, 1.1],
    [-0.98, 0.39, -1.04],
    [0.98, 0.39, -1.04],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    const w = createSculptedWheel(tireGeo, tireMat, hubGeo, hubMat, spokeGeo, glowMat);
    w.position.set(wx, wy, wz);
    bodyGroup.add(w);
    wheels.push(w);
  }

  // 9. Pop-out Side Weapon Bays + Pop-up Roof Railgun Pod (Blue Buster Railgun!)
  const bayGeo = new THREE.BoxGeometry(0.34, 0.26, 0.92);
  const bayMat = new THREE.MeshPhongMaterial({ color: 0x1e293b, shininess: 60 });
  const barrelGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.76, 10);
  barrelGeo.rotateX(Math.PI / 2);
  const orbGeo = new THREE.SphereGeometry(0.2, 12, 10);
  const baseOrbMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(bayGeo, bayMat, barrelGeo, orbGeo, baseOrbMat);

  const buildWeaponBay = (side: -1 | 1) => {
    const bay = new THREE.Group();
    const housing = new THREE.Mesh(bayGeo, bayMat);
    const barrel = new THREE.Mesh(barrelGeo, glowMat);
    barrel.position.set(side * 0.08, 0.02, 0.38);
    const orb = new THREE.Mesh(orbGeo, baseOrbMat.clone());
    disposables.push(orb.material);
    orb.position.set(side * 0.08, 0.02, 0.8);
    bay.add(housing, barrel, orb);
    bay.position.set(side * 0.72, 0.52, -0.15);
    bodyGroup.add(bay);
    return { bay, orb };
  };

  const left = buildWeaponBay(-1);
  const right = buildWeaponBay(1);

  // Roof-mounted Blue Buster Railgun twin-cannon pod (rises up during Railgun!)
  const roofRailgunPod = new THREE.Group();
  const podBaseGeo = new THREE.BoxGeometry(0.54, 0.2, 0.68);
  const podBase = new THREE.Mesh(podBaseGeo, bayMat);
  const podBarrelL = new THREE.Mesh(barrelGeo, glowMat);
  podBarrelL.position.set(-0.16, 0.04, 0.44);
  const podBarrelR = new THREE.Mesh(barrelGeo, glowMat);
  podBarrelR.position.set(0.16, 0.04, 0.44);
  roofRailgunPod.add(podBase, podBarrelL, podBarrelR);
  roofRailgunPod.position.set(0, 0.94, -0.15);
  bodyGroup.add(roofRailgunPod);
  disposables.push(podBaseGeo);

  // 10. Twin Rear Wind Booster Flames
  const flameGeo = new THREE.ConeGeometry(0.18, 1.05, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: options.glowColor,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(flameGeo, flameMat);
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.36, 0.34, -2.22);
  flameL.visible = false;
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.36, 0.34, -2.22);
  flameR.visible = false;
  bodyGroup.add(flameL, flameR);

  // 11. Power Coin Blue Dragon Rush Aura
  const dragonAura = new THREE.Group();
  const auraRingGeo = new THREE.TorusGeometry(2.05, 0.11, 10, 28);
  const auraRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
  });
  const auraGoldMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.78,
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
    roofRailgunPod,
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

  // Metallic slate-navy Watch Car Battle Stadium deck (good contrast with both cars)
  const floorGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 1.4, 1.4, segments);
  const floorMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.7;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  // Inner metallic battle ring surface
  const innerDeckGeo = new THREE.CircleGeometry(ARENA_RADIUS - 3.0, segments);
  innerDeckGeo.rotateX(-Math.PI / 2);
  const innerDeckMat = new THREE.MeshLambertMaterial({ color: 0x263449 });
  const innerDeck = new THREE.Mesh(innerDeckGeo, innerDeckMat);
  innerDeck.position.y = 0.01;
  scene.add(innerDeck);
  disposables.push(innerDeckGeo, innerDeckMat);

  // Outer cyan tech track ring + inner orange Watch Car Battle emblem ring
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

  // Glowing perimeter Watch Car energy barrier
  const barrierGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.28, 10, segments);
  barrierGeo.rotateX(Math.PI / 2);
  const barrierMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const energyRing = new THREE.Mesh(barrierGeo, barrierMat);
  energyRing.position.y = 0.36;
  scene.add(energyRing);
  disposables.push(barrierGeo, barrierMat);

  // 6 Stadium Floodlight Pylons around perimeter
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
