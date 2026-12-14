import * as THREE from 'three';
import { RgsPropKind } from './types';

function makeSignboardTexture(title: string, bg = '#090D16', border = '#f59e0b', fg = '#fbbf24') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 104);
    ctx.fillStyle = fg;
    ctx.font = '900 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 56);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Enterable White Modern Safehouse Mansion + Bedroom + Living Room TV + Rooftop Helipad + Pool
 * Paintable dynamically via RGS `house <color>`.
 */
export function createIndianSafehouse(initialColor = '#F8FAFC'): {
  group: THREE.Group;
  setWallColor: (hex: string) => void;
} {
  const group = new THREE.Group();

  const whiteWall = new THREE.MeshLambertMaterial({ color: new THREE.Color(initialColor) });
  const warmStone = new THREE.MeshLambertMaterial({ color: 0xd6d3d1 });
  const roomFloorMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
  const accentDark = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const mattressMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
  const blanketMat = new THREE.MeshLambertMaterial({ color: 0x2563eb });
  const pillowMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const rugMat = new THREE.MeshLambertMaterial({ color: 0xbe123c });
  const sofaMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const tvMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.14,
    metalness: 0.72,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.12,
    transparent: true,
    opacity: 0.55,
  });
  const poolWater = new THREE.MeshLambertMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 0.25,
  });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.16, 24), warmStone);
  pad.position.set(0, 0.08, 0);
  pad.receiveShadow = true;
  group.add(pad);

  const innerFloor = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.06, 11.2), roomFloorMat);
  innerFloor.position.set(-2, 0.18, -3.5);
  group.add(innerFloor);

  const rug = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.04, 4.2), rugMat);
  rug.position.set(-1.5, 0.22, -3.0);
  group.add(rug);

  // Hollow Ground-Floor Walls (Doorway opening at local x: 0.4..4.0, z: +2.2)
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(16, 4.6, 0.5), whiteWall);
  wallBack.position.set(-2, 2.3, -9.2);
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 11.8), whiteWall);
  wallLeft.position.set(-9.75, 2.3, -3.5);
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 11.8), whiteWall);
  wallRight.position.set(5.75, 2.3, -3.5);
  const wallFrontLeft = new THREE.Mesh(new THREE.BoxGeometry(10.2, 4.6, 0.5), whiteWall);
  wallFrontLeft.position.set(-4.85, 2.3, 2.2);
  const wallFrontRight = new THREE.Mesh(new THREE.BoxGeometry(2.0, 4.6, 0.5), whiteWall);
  wallFrontRight.position.set(4.9, 2.3, 2.2);
  const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.3, 0.55), whiteWall);
  doorLintel.position.set(2.2, 3.95, 2.2);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.18, 0.65), woodMat);
  doorFrame.position.set(2.2, 3.25, 2.2);

  const win1 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.4, 0.56), glassMat);
  win1.position.set(-4.8, 2.4, 2.2);

  const ceiling1 = new THREE.Mesh(new THREE.BoxGeometry(16, 0.35, 11.8), whiteWall);
  ceiling1.position.set(-2, 4.6, -3.5);
  group.add(wallBack, wallLeft, wallRight, wallFrontLeft, wallFrontRight, doorLintel, doorFrame, win1, ceiling1);

  // Bedroom Bed + Nightstand + Living Room Sofa & TV
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 3.4), woodMat);
  bedBase.position.set(-5.8, 0.4, -6.2);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.35, 0.22), woodMat);
  headboard.position.set(-5.8, 0.9, -7.85);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 3.2), mattressMat);
  mattress.position.set(-5.8, 0.72, -6.15);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.16, 2.0), blanketMat);
  blanket.position.set(-5.8, 0.84, -5.5);
  const pillowL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.55), pillowMat);
  pillowL.position.set(-6.35, 0.92, -7.35);
  const pillowR = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.55), pillowMat);
  pillowR.position.set(-5.25, 0.92, -7.35);
  const nightstand = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.75), woodMat);
  nightstand.position.set(-3.9, 0.52, -7.45);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.38, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  lampShade.position.set(-3.9, 1.12, -7.45);
  // L-shaped Living Room Sofa, Coffee Table, TV Console & Wall Art
  const sofa = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 1.1), sofaMat);
  sofa.position.set(1.3, 0.6, -5.1);
  const sofaChaise = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 2.3), sofaMat);
  sofaChaise.position.set(3.1, 0.6, -5.7);
  const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 1.05), woodMat);
  coffeeTable.position.set(1.2, 0.41, -6.65);
  const tvConsole = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 0.7), accentDark);
  tvConsole.position.set(1.2, 0.52, -8.6);
  const tvScreen = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.45, 0.12), tvMat);
  tvScreen.position.set(1.2, 2.0, -8.85);
  const wallArt = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.15, 0.08), new THREE.MeshLambertMaterial({ color: 0xf59e0b }));
  wallArt.position.set(-5.8, 2.55, -8.9);

  // IBD3D Home Gym Corner (Treadmill, Weight Bench, Barbell & Dumbbell Rack)
  const gymMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const chromeMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const treadmillDeck = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 2.2), gymMat);
  treadmillDeck.position.set(-1.6, 0.31, -7.2);
  const treadmillPost = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.24), accentDark);
  treadmillPost.position.set(-1.6, 0.95, -8.15);
  const weightBench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.48, 1.65), gymMat);
  weightBench.position.set(-3.2, 0.44, -4.6);
  const barbell = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.7, 8), chromeMat);
  barbell.rotation.z = Math.PI / 2;
  barbell.position.set(-3.2, 1.05, -5.1);
  const dbRack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.72, 0.45), accentDark);
  dbRack.position.set(-3.2, 0.56, -8.45);

  // Kitchenette Counter, Fridge & Bar Stools (front-left interior)
  const kitchenCounter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.96, 0.95), whiteWall);
  kitchenCounter.position.set(-7.1, 0.68, -0.5);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.08, 1.02), accentDark);
  counterTop.position.set(-7.1, 1.18, -0.5);
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.15, 0.95), chromeMat);
  fridge.position.set(-8.95, 1.27, -2.0);

  // Indoor Potted Plants & Bright Interior Ceiling Lights
  const potMat = new THREE.MeshLambertMaterial({ color: 0xb45309 });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x16a34a });
  const plantPot1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.5, 10), potMat);
  plantPot1.position.set(4.8, 0.45, -8.3);
  const plantLeaf1 = new THREE.Mesh(new THREE.SphereGeometry(0.52, 8, 8), leafMat);
  plantLeaf1.position.set(4.8, 1.05, -8.3);
  const plantPot2 = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.48, 10), potMat);
  plantPot2.position.set(-0.4, 0.44, 1.3);
  const plantLeaf2 = new THREE.Mesh(new THREE.SphereGeometry(0.48, 8, 8), leafMat);
  plantLeaf2.position.set(-0.4, 1.0, 1.3);

  const ceilingLightMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
  const lightPanel1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.4), ceilingLightMat);
  lightPanel1.position.set(1.2, 4.38, -4.5);
  const lightPanel2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.4), ceilingLightMat);
  lightPanel2.position.set(-5.6, 4.38, -4.5);
  const interiorLight = new THREE.PointLight(0xfffbeb, 1.5, 26, 1.2);
  interiorLight.position.set(-1.5, 3.9, -4.0);

  // Front Welcome Porch Canopy & Mat outside doorway
  const porchMat = new THREE.MeshLambertMaterial({ color: 0x991b1b });
  const welcomeMat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 1.3), porchMat);
  welcomeMat.position.set(2.2, 0.19, 3.0);
  const porchCanopy = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.2, 2.2), accentDark);
  porchCanopy.position.set(2.2, 3.45, 3.25);

  group.add(
    bedBase, headboard, mattress, blanket, pillowL, pillowR, nightstand, lampShade,
    sofa, sofaChaise, coffeeTable, tvConsole, tvScreen, wallArt,
    treadmillDeck, treadmillPost, weightBench, barbell, dbRack,
    kitchenCounter, counterTop, fridge,
    plantPot1, plantLeaf1, plantPot2, plantLeaf2,
    lightPanel1, lightPanel2, interiorLight,
    welcomeMat, porchCanopy
  );

  // Second floor + Rooftop Helipad
  const floor2 = new THREE.Mesh(new THREE.BoxGeometry(13.5, 4.2, 10.5), whiteWall);
  floor2.position.set(-1.2, 6.8, -3.2);
  floor2.castShadow = true;
  floor2.receiveShadow = true;
  group.add(floor2);

  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.45, 11.2), accentDark);
  roofTrim.position.set(-1.2, 9.05, -3.2);
  group.add(roofTrim);

  const helipadRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.1, 20),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  helipadRing.rotation.x = -Math.PI / 2;
  helipadRing.position.set(-1.2, 9.3, -3.2);
  group.add(helipadRing);

  const balcony = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.3, 3.2), accentDark);
  balcony.position.set(1.5, 4.65, 3.2);
  const balconyGlass = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.0, 0.12), glassMat);
  balconyGlass.position.set(1.5, 5.25, 4.72);
  const win2 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.4, 0.15), glassMat);
  win2.position.set(0.8, 6.7, 2.12);
  const stairMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const stairs1 = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.28, 2.2), stairMat);
  stairs1.position.set(-6.5, 2.32, 3.2);
  stairs1.rotation.z = Math.atan2(4.65, 8.0);
  const stairs2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 10.3), accentDark);
  stairs2.position.set(6.8, 6.95, -2.2);
  stairs2.rotation.x = Math.atan2(4.6, 9.2);
  group.add(balcony, balconyGlass, win2, stairs1, stairs2);

  // IBD3D Safehouse Garage / Car Shed (front-left courtyard, keeping x: -14..14 clean)
  const shedPad = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.1, 5.8), accentDark);
  shedPad.position.set(-11.4, 0.19, 7.8);
  const shedBack = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.0, 0.25), whiteWall);
  shedBack.position.set(-11.4, 1.65, 5.0);
  const shedSideL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.0, 5.6), whiteWall);
  shedSideL.position.set(-13.55, 1.65, 7.8);
  const shedPillarR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 0.28), accentDark);
  shedPillarR.position.set(-9.25, 1.65, 10.45);
  const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.26, 6.1), accentDark);
  shedRoof.position.set(-11.4, 3.22, 7.8);
  shedRoof.rotation.x = 0.06;
  const shedTrim = new THREE.Mesh(new THREE.BoxGeometry(4.94, 0.14, 0.24), new THREE.MeshLambertMaterial({ color: 0xf59e0b }));
  shedTrim.position.set(-11.4, 3.04, 10.8);
  group.add(shedPad, shedBack, shedSideL, shedPillarR, shedRoof, shedTrim);

  // Courtyard Pool
  const poolRim = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 10.2), whiteWall);
  poolRim.position.set(9.8, 0.18, -1.0);
  const pool = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.28, 9.2), poolWater);
  pool.position.set(9.8, 0.2, -1.0);
  group.add(poolRim, pool);

  // Courtyard Boundary Walls & Pillars
  const cWallBack = new THREE.Mesh(new THREE.BoxGeometry(28.2, 1.9, 0.45), whiteWall);
  cWallBack.position.set(0, 0.95, -12.0);
  const cWallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.9, 24.0), whiteWall);
  cWallLeft.position.set(-14.0, 0.95, 0);
  const cWallRight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.9, 24.0), whiteWall);
  cWallRight.position.set(14.0, 0.95, 0);
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.7, 1.1), accentDark);
  pillarL.position.set(-8.5, 1.35, 11.8);
  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.7, 1.1), accentDark);
  pillarR.position.set(8.5, 1.35, 11.8);
  const gateLampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const lampL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.55), gateLampMat);
  lampL.position.set(-8.5, 2.86, 11.8);
  const lampR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.55), gateLampMat);
  lampR.position.set(8.5, 2.86, 11.8);
  group.add(cWallBack, cWallLeft, cWallRight, pillarL, pillarR, lampL, lampR);

  return {
    group,
    setWallColor: (hex: string) => {
      whiteWall.color.set(hex);
    },
  };
}

/**
 * House 2 & House 3 Enterable Modern Villas (City 1)
 */
export function createVillaHouseMesh(primaryColor = 0xfef3c7, trimColor = 0x0f172a): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshLambertMaterial({ color: primaryColor });
  const trimMat = new THREE.MeshLambertMaterial({ color: trimColor });
  const floorMat = new THREE.MeshLambertMaterial({ color: 0xd6d3d1 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.15,
    transparent: true,
    opacity: 0.55,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(14, 0.18, 12), floorMat);
  base.position.y = 0.09;
  const back = new THREE.Mesh(new THREE.BoxGeometry(13, 4.4, 0.45), wallMat);
  back.position.set(0, 2.2, -5.2);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 10.6), wallMat);
  left.position.set(-6.3, 2.2, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 10.6), wallMat);
  right.position.set(6.3, 2.2, 0);
  const fL = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.4, 0.45), wallMat);
  fL.position.set(-4.3, 2.2, 5.2);
  const fR = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.4, 0.45), wallMat);
  fR.position.set(4.3, 2.2, 5.2);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.3, 0.5), trimMat);
  lintel.position.set(0, 3.75, 5.2);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.5, 11.4), trimMat);
  roof.position.set(0, 4.65, 0);
  const upperBox = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.2, 7.2), wallMat);
  upperBox.position.set(-1.4, 6.45, -1.0);
  const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.8, 0.15), glassMat);
  upperGlass.position.set(-1.4, 6.45, 2.65);

  g.add(base, back, left, right, fL, fR, lintel, roof, upperBox, upperGlass);
  return g;
}

/**
 * Upgraded 2-Story Glass-Front Bike & Car Showroom Landmark with Upper Deck Ramp
 */
export function createVehicleShowroom(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
  const rampMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.8,
    transparent: true,
    opacity: 0.45,
  });

  // Floor slabs
  const groundPad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.25, 20), baseMat);
  groundPad.position.y = 0.12;
  const secondFloor = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.35, 12.5), wallMat);
  secondFloor.position.set(0, 4.6, -2.5);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(20.5, 9.2, 0.6), wallMat);
  backWall.position.set(0, 4.6, -9.2);
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9.2, 18.8), wallMat);
  northWall.position.set(10.0, 4.6, 0);
  const glassFrontN = new THREE.Mesh(new THREE.BoxGeometry(0.22, 8.2, 4.8), glassMat);
  glassFrontN.position.set(-10.0, 4.2, -6.2);
  const glassFrontS = new THREE.Mesh(new THREE.BoxGeometry(0.22, 8.2, 4.8), glassMat);
  glassFrontS.position.set(-10.0, 4.2, 6.2);
  const glassHeader = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 7.6), glassMat);
  glassHeader.position.set(-10.0, 6.7, 0);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.75, 20.4), baseMat);
  canopy.position.y = 9.4;

  // Interior vehicle drive-up ramp to 2nd floor
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.28, 4.2), rampMat);
  ramp.position.set(2.2, 2.4, 6.2);
  ramp.rotation.z = 0.41;

  const tex = makeSignboardTexture('CAR & BIKE SHOWROOM', '#0f172a', '#f59e0b', '#fbbf24');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(13.5, 2.2),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  sign.rotation.y = -Math.PI / 2;
  sign.position.set(-11.3, 9.4, 0);

  g.add(groundPad, secondFloor, backWall, northWall, glassFrontN, glassFrontS, glassHeader, canopy, ramp, sign);
  return g;
}

/**
 * Petrol Pump Station (City 1)
 */
export function createPetrolPump(): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const canopyMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(18, 0.16, 14), concreteMat);
  pad.position.y = 0.08;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.9, 10), canopyMat);
  canopy.position.set(0, 5.4, 0);
  const band = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.3, 10.2), trimMat);
  band.position.set(0, 5.1, 0);

  for (const [px, pz] of [[-5.8, -3.5], [5.8, -3.5], [-5.8, 3.5], [5.8, 3.5]]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 0.55), whiteMat);
    col.position.set(px, 2.6, pz);
    g.add(col);
  }
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.4, 3.6), whiteMat);
  kiosk.position.set(0, 1.7, -5.8);
  const tex = makeSignboardTexture('PETROL PUMP 24H', '#7f1d1d', '#facc15', '#fef08a');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 1.6),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  sign.position.set(0, 5.6, 5.15);

  g.add(pad, canopy, band, kiosk, sign);
  return g;
}

/**
 * Bangladesh Express + Freight Train
 */
export function createIndianExpressTrain(): THREE.Group {
  const group = new THREE.Group();

  const locoMat = new THREE.MeshLambertMaterial({ color: 0x059669 });
  const coachGreen = new THREE.MeshLambertMaterial({ color: 0x047857 });
  const freightRust = new THREE.MeshLambertMaterial({ color: 0x9a3412 });
  const stripeRed = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const stripeGold = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });

  const makeCar = (zOffset: number, kind: 'loco' | 'coach' | 'freight') => {
    const car = new THREE.Group();
    const len = 13.5;
    const mat = kind === 'loco' ? locoMat : kind === 'freight' ? freightRust : coachGreen;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.3, len), mat);
    hull.position.y = 2.0;
    hull.castShadow = true;
    car.add(hull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.48, len + 0.04), stripeRed);
    stripe.position.y = 1.65;
    car.add(stripe);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.14, len + 0.06), stripeGold);
    trim.position.y = 1.98;
    car.add(trim);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.28, len - 0.2), roofMat);
    roof.position.y = 3.74;
    car.add(roof);

    if (kind !== 'freight') {
      const windows = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.85, len - 2.0), glassMat);
      windows.position.y = 2.68;
      car.add(windows);
    }

    if (kind === 'loco') {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.14), lightMat);
      hl.position.set(0, 1.25, -len / 2 - 0.05);
      car.add(hl);
    }

    car.position.z = zOffset;
    group.add(car);
  };

  makeCar(-14.5, 'loco');
  makeCar(0, 'coach');
  makeCar(14.5, 'freight');

  return group;
}

/**
 * Railway Station & Covered Platform + Hillside Tunnel
 */
export function createRailwayStation(): THREE.Group {
  const g = new THREE.Group();
  const platMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x059669 });
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });

  const platform = new THREE.Mesh(new THREE.BoxGeometry(38, 0.75, 7.2), platMat);
  platform.position.set(0, 0.375, 7.0);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(22, 5.4, 6.2), wallMat);
  hall.position.set(0, 2.7, 13.5);
  const shed = new THREE.Mesh(new THREE.BoxGeometry(36, 0.45, 7.6), roofMat);
  shed.position.set(0, 5.2, 7.2);
  for (const px of [-14, -7, 0, 7, 14]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.6, 0.45), platMat);
    col.position.set(px, 2.7, 7.0);
    g.add(col);
  }
  const tex = makeSignboardTexture('RAILWAY STATION', '#064e3b', '#facc15', '#ffffff');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 2.2),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  sign.position.set(0, 5.9, 3.3);

  g.add(platform, hall, shed, sign);
  return g;
}

export function createHillsideRailwayTunnel(): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x57534e });
  const grassMat = new THREE.MeshLambertMaterial({ color: 0x3f6212 });

  // Two thick cliff flanks + hill arch aligned along Z-axis so train at x=236 drives right through!
  const leftPier = new THREE.Mesh(new THREE.BoxGeometry(5.5, 8.5, 30), rockMat);
  leftPier.position.set(-5.6, 4.25, 0);
  const rightPier = new THREE.Mesh(new THREE.BoxGeometry(5.5, 8.5, 30), rockMat);
  rightPier.position.set(5.6, 4.25, 0);
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(16.8, 5.2, 30), rockMat);
  archTop.position.set(0, 9.6, 0);
  const grassCap = new THREE.Mesh(new THREE.BoxGeometry(14.5, 1.4, 28), grassMat);
  grassCap.position.set(0, 12.6, 0);
  g.add(leftPier, rightPier, archTop, grassCap);
  return g;
}

/**
 * City Hospital Landmark with Red Cross Emblem & Rooftop Helipad
 */
export function createCityHospital(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x475569 });

  const main = new THREE.Mesh(new THREE.BoxGeometry(22, 14, 18), whiteMat);
  main.position.y = 7;
  main.castShadow = true;
  g.add(main);

  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 1.4), redMat);
  crossV.position.set(11.1, 9.5, 0);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, 4.4), redMat);
  crossH.position.set(11.1, 9.5, 0);
  g.add(crossV, crossH);

  for (const wy of [3.5, 7.2, 11.2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(22.2, 1.1, 14.5), glassMat);
    band.position.y = wy;
    g.add(band);
  }

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 0.25, 16), roofMat);
  pad.position.set(0, 14.15, 0);
  g.add(pad);

  return g;
}

/**
 * Police Station Landmark with Helipad + Jail Bars + Twin Beacons
 */
export function createPoliceStation(): THREE.Group {
  const g = new THREE.Group();
  const navyMat = new THREE.MeshLambertMaterial({ color: 0x1e3a8a });
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const blueGlow = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
  const barMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(18, 9, 16), whiteMat);
  body.position.y = 4.5;
  body.castShadow = true;
  g.add(body);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(18.4, 1.6, 16.4), navyMat);
  trim.position.y = 8.4;
  g.add(trim);

  const helipad = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 0.2, 16), barMat);
  helipad.position.set(0, 9.25, 0);
  g.add(helipad);

  // Exterior visible jail cell annex
  for (let i = 0; i < 6; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 0.14), barMat);
    bar.position.set(-9.1, 1.8, -3.5 + i * 1.1);
    g.add(bar);
  }

  const beaconR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 2.2), redGlow);
  beaconR.position.set(-9.1, 9.5, -1.6);
  const beaconB = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 2.2), blueGlow);
  beaconB.position.set(-9.1, 9.5, 1.6);
  g.add(beaconR, beaconB);

  return g;
}

/**
 * Iconic Yellow Tower Crane & Construction Site Structure
 */
export function createConstructionCrane(): THREE.Group {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshLambertMaterial({ color: 0xeab308 });
  const concreteMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x475569 });

  for (let floor = 0; floor < 4; floor++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(15, 0.55, 15), concreteMat);
    slab.position.y = floor * 4.2 + 0.3;
    g.add(slab);
  }
  for (const [px, pz] of [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5]]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 16.5, 1.1), concreteMat);
    col.position.set(px, 8.25, pz);
    g.add(col);
  }

  const mast = new THREE.Mesh(new THREE.BoxGeometry(1.5, 34, 1.5), yellowMat);
  mast.position.set(8.2, 17, 0);
  const jib = new THREE.Mesh(new THREE.BoxGeometry(28, 1.3, 1.3), yellowMat);
  jib.position.set(-1.5, 33.2, 0);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.16, 12, 0.16), steelMat);
  cable.position.set(-11, 27, 0);
  g.add(mast, jib, cable);

  return g;
}

/**
 * International Airport Terminal + Aero-Bridge + 4 Helipads
 */
export function createAirportTerminal(): THREE.Group {
  const g = new THREE.Group();
  const termMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.75 });
  const padMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });

  const main = new THREE.Mesh(new THREE.BoxGeometry(16, 8.5, 34), termMat);
  main.position.set(0, 4.25, 0);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 36), roofMat);
  roof.position.set(0, 8.85, 0);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.2, 30), glassMat);
  glass.position.set(-8.1, 4.2, 0);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 2.6), termMat);
  bridge.position.set(-13.5, 4.4, -4);

  const tex = makeSignboardTexture('DHAKA INTL AIRPORT', '#0c4a6e', '#38bdf8', '#ffffff');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 2.6),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  sign.rotation.y = -Math.PI / 2;
  sign.position.set(-9.2, 8.6, 0);

  g.add(main, roof, glass, bridge, sign);

  // 4 Helipads lined along Airport apron
  for (const hz of [-22, -10, 2, 14]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.12, 16), padMat);
    pad.position.set(-22, 0.06, hz);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.6, 16), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-22, 0.14, hz);
    g.add(pad, ring);
  }
  return g;
}

export function createAirportJetliner(): THREE.Group {
  const g = new THREE.Group();
  const fuselageMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const greenMat = new THREE.MeshLambertMaterial({ color: 0x059669 });
  const redMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.0, 26, 14), fuselageMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 3.2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.05, 5.2, 14), fuselageMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 3.2, -15.5);
  const wings = new THREE.Mesh(new THREE.BoxGeometry(27, 0.45, 5.4), fuselageMat);
  wings.position.set(0, 2.7, -1.5);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 4.6), greenMat);
  tailFin.position.set(0, 6.2, 11.2);
  const tailDot = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.52, 12), redMat);
  tailDot.rotation.z = Math.PI / 2;
  tailDot.position.set(0, 6.6, 11.4);

  g.add(body, nose, wings, tailFin, tailDot);
  for (const ex of [-6.8, 6.8]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 3.6, 10), darkMat);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(ex, 1.9, -2.5);
    g.add(engine);
  }
  return g;
}

/**
 * Military Base Compound (Watchtowers, Bunkers, Fences & Restricted Area Warning)
 */
export function createMilitaryBaseCompound(): THREE.Group {
  const g = new THREE.Group();
  const oliveMat = new THREE.MeshLambertMaterial({ color: 0x3f6212 });
  const sandbagMat = new THREE.MeshLambertMaterial({ color: 0xa8a29e });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const tarmac = new THREE.Mesh(new THREE.BoxGeometry(58, 0.14, 58), darkMat);
  tarmac.position.y = 0.07;
  g.add(tarmac);

  // Command Bunker + Aircraft Hangar
  const bunker = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 12), oliveMat);
  bunker.position.set(0, 3.25, -16);
  const roofPad = new THREE.Mesh(new THREE.BoxGeometry(17, 0.6, 13), sandbagMat);
  roofPad.position.set(0, 6.7, -16);
  g.add(bunker, roofPad);

  // 4 Corner Guard Watchtowers
  for (const [wx, wz] of [[-26, -26], [26, -26], [-26, 26], [26, 26]]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 9.5, 2.6), sandbagMat);
    tower.position.set(wx, 4.75, wz);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.2, 4.0), oliveMat);
    roof.position.set(wx, 9.9, wz);
    g.add(tower, roof);
  }

  // Perimeter Fence Segments (South opening for gate)
  const fenceBack = new THREE.Mesh(new THREE.BoxGeometry(56, 3.2, 0.5), oliveMat);
  fenceBack.position.set(0, 1.6, -28);
  const fenceLeft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.2, 56), oliveMat);
  fenceLeft.position.set(-28, 1.6, 0);
  const fenceRight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.2, 56), oliveMat);
  fenceRight.position.set(28, 1.6, 0);
  const fenceFrontL = new THREE.Mesh(new THREE.BoxGeometry(21, 3.2, 0.5), oliveMat);
  fenceFrontL.position.set(-17.5, 1.6, 28);
  const fenceFrontR = new THREE.Mesh(new THREE.BoxGeometry(21, 3.2, 0.5), oliveMat);
  fenceFrontR.position.set(17.5, 1.6, 28);
  g.add(fenceBack, fenceLeft, fenceRight, fenceFrontL, fenceFrontR);

  const tex = makeSignboardTexture('MILITARY ZONE - NO ENTRY', '#450a0a', '#ef4444', '#fecaca');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 2.2),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  sign.position.set(0, 5.2, 28.4);
  g.add(sign);

  return g;
}

/**
 * Rural Village Cluster + Waterfront Pier
 */
export function createVillageCluster(): THREE.Group {
  const g = new THREE.Group();
  const mudMat = new THREE.MeshLambertMaterial({ color: 0xd6d3d1 });
  const thatchMat = new THREE.MeshLambertMaterial({ color: 0xb45309 });
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x78350f });

  for (const [hx, hz, ry] of [[-12, -10, 0.2], [12, -12, -0.3], [-14, 10, 0.45], [14, 12, -0.2]]) {
    const hut = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.2, 6.2), mudMat);
    walls.position.y = 1.6;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.5, 2.6, 4), thatchMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.5;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.2), woodMat);
    door.position.set(0, 1.1, 3.15);
    hut.add(walls, roof, door);
    hut.position.set(hx, 0, hz);
    hut.rotation.y = ry;
    g.add(hut);
  }
  return g;
}

export function createWaterfrontDock(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.4, 18), woodMat);
  deck.position.set(0, 0.55, 7);
  g.add(deck);
  for (const px of [-2.8, 2.8]) {
    for (const pz of [0, 6, 12, 16]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.45), woodMat);
      post.position.set(px, 0.4, pz);
      g.add(post);
    }
  }
  return g;
}

export function createJetpackAttachment(): { group: THREE.Group; flameMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const accent = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });

  const tankGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.54, 10);
  const leftTank = new THREE.Mesh(tankGeo, metal);
  leftTank.position.set(-0.15, 1.12, 0.32);
  const rightTank = new THREE.Mesh(tankGeo, metal);
  rightTank.position.set(0.15, 1.12, 0.32);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.14), accent);
  bridge.position.set(0, 1.22, 0.32);

  const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.65, 8), flameMat);
  flameMesh.rotation.x = Math.PI;
  flameMesh.position.set(0, 0.52, 0.32);
  flameMesh.visible = false;

  group.add(leftTank, rightTank, bridge, flameMesh);
  group.visible = false;
  return { group, flameMesh };
}

export function createJurassicDinoParkGate(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x44403c });
  const timberMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const torchMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const fenceMat = new THREE.MeshLambertMaterial({ color: 0x57534e });

  const dirt = new THREE.Mesh(
    new THREE.CircleGeometry(33, 28),
    new THREE.MeshLambertMaterial({ color: 0x5c5346 })
  );
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.04;
  g.add(dirt);

  for (const sx of [-5.2, 5.2]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 9.5, 2.2), stoneMat);
    pillar.position.set(sx, 4.75, 32);
    g.add(pillar);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), torchMat);
    flame.position.set(sx, 10.1, 32);
    g.add(flame);
  }
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.1, 2.4), timberMat);
  archBeam.position.set(0, 8.8, 32);
  g.add(archBeam);

  const tex = makeSignboardTexture('JURASSIC DINO PARK', '#1c1917', '#f59e0b', '#fbbf24');
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(11.4, 1.85),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  signMesh.position.set(0, 8.8, 33.25);
  g.add(signMesh);

  const postCount = 24;
  for (let i = 0; i < postCount; i++) {
    const angle = (i / postCount) * Math.PI * 2;
    const px = Math.sin(angle) * 33;
    const pz = Math.cos(angle) * 33;
    if (pz > 28 && Math.abs(px) < 7.5) continue;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 0.55), fenceMat);
    post.position.set(px, 2.6, pz);
    g.add(post);
  }
  return g;
}

export function createWeaponStoreMesh(): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.65,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 14), wallMat);
  body.position.y = 3.75;
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.7, 14.8), trimMat);
  roofTrim.position.y = 7.6;
  const frontWindow = new THREE.Mesh(new THREE.BoxGeometry(11, 3.6, 0.25), glassMat);
  frontWindow.position.set(0, 2.8, 7.05);

  const tex = makeSignboardTexture('ARSENAL STORE', '#090D16', '#f59e0b', '#fbbf24');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 2.1),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  sign.position.set(0, 6.2, 7.2);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.3, 24),
    new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.12, 11.0);

  g.add(body, roofTrim, frontWindow, sign, ring);
  return g;
}

export function createLootChestMesh(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.25,
    metalness: 0.75,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
  });
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 1.05), baseMat);
  base.position.y = 0.42;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.35, 1.12), goldMat);
  lid.position.y = 0.94;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.8, 1.14), goldMat);
  trim.position.y = 0.62;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.45, 20), auraMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;

  g.add(base, lid, trim, ring);
  return g;
}

export function createGlooWallMesh(): THREE.Group {
  const g = new THREE.Group();
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.78,
    roughness: 0.15,
  });
  const frameMat = new THREE.MeshLambertMaterial({ color: 0xe0f2fe });

  const centerPanel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 0.45), shieldMat);
  centerPanel.position.set(0, 1.35, 0);
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.65, 0.45), shieldMat);
  leftWing.position.set(-1.75, 1.32, 0.32);
  leftWing.rotation.y = 0.42;
  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.65, 0.45), shieldMat);
  rightWing.position.set(1.75, 1.32, 0.32);
  rightWing.rotation.y = -0.42;
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 0.52), frameMat);
  topTrim.position.set(0, 2.7, 0);

  g.add(centerPanel, leftWing, rightWing, topTrim);
  return g;
}

/**
 * Pure Procedural RGS Prop Factory supporting b1-b5, h1-h5, p1-p14, c1-c7, m1-m5, t1-t5 + legacy kinds.
 */
export function createRgsPropMesh(kind: RgsPropKind, colorHex?: string): THREE.Group {
  const g = new THREE.Group();
  const tint = colorHex ? new THREE.Color(colorHex) : null;

  if (kind.startsWith('b')) {
    const idx = Number(kind.slice(1)) || 1;
    const h = 10 + idx * 4.5;
    const wall = new THREE.MeshLambertMaterial({ color: tint ?? [0x334155, 0x475569, 0x1e293b, 0x3b82f6, 0x0f766e][(idx - 1) % 5] });
    const glass = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(9 + idx * 0.8, h, 9 + idx * 0.8), wall);
    tower.position.y = h / 2;
    const bands = new THREE.Mesh(new THREE.BoxGeometry(9.2 + idx * 0.8, h * 0.72, 7.6 + idx * 0.8), glass);
    bands.position.y = h / 2;
    g.add(tower, bands);
  } else if (kind.startsWith('h') || kind === 'house') {
    const idx = kind === 'house' ? 1 : Number(kind.slice(1)) || 1;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(8 + idx * 0.8, 5 + idx * 0.4, 7.5),
      new THREE.MeshLambertMaterial({ color: tint ?? 0xf1f5f9 })
    );
    body.position.y = 2.6;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(6.8, 2.6, 4),
      new THREE.MeshLambertMaterial({ color: [0x991b1b, 0x1d4ed8, 0xd97706, 0x059669, 0x7c3aed][(idx - 1) % 5] })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 6.5;
    g.add(body, roof);
  } else if (kind.startsWith('c')) {
    // Shipping Containers (c1-c5 static, c6 moving horizontal, c7 spinning vertical)
    const idx = Number(kind.slice(1)) || 1;
    const cols = [0xef4444, 0x2563eb, 0x16a34a, 0xf97316, 0x7c3aed, 0x06b6d4, 0xfacc15];
    const mat = new THREE.MeshLambertMaterial({ color: tint ?? cols[(idx - 1) % cols.length] });
    const w = idx === 7 ? 3.2 : 3.4;
    const h = idx === 7 ? 6.8 : 3.2;
    const l = idx === 7 ? 3.2 : 9.6;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
    box.position.y = h / 2;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, 0.35, l + 0.08),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    stripe.position.y = h / 2;
    g.add(box, stripe);
  } else if (kind.startsWith('m') || kind === 'ramp') {
    // Mega Ramps (m1-m5 + ramp)
    const idx = kind === 'ramp' ? 1 : Number(kind.slice(1)) || 1;
    const colors = [0x7c3aed, 0xec4899, 0x06b6d4, 0xf97316, 0x22c55e];
    const len = 14 + idx * 3;
    const h = 4.2 + idx * 1.4;
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.5, len),
      new THREE.MeshLambertMaterial({ color: tint ?? colors[(idx - 1) % colors.length] })
    );
    const angle = Math.atan2(h, len);
    ramp.rotation.x = angle;
    ramp.position.set(0, h / 2, 0);
    g.add(ramp);
  } else if (kind.startsWith('t') || kind === 'tree') {
    const idx = kind === 'tree' ? 1 : Number(kind.slice(1)) || 1;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 4.2 + idx * 0.6, 8),
      new THREE.MeshLambertMaterial({ color: 0x78350f })
    );
    trunk.position.y = 2.1 + idx * 0.3;
    const crown = new THREE.Mesh(
      idx % 2 === 1 ? new THREE.DodecahedronGeometry(2.2, 0) : new THREE.ConeGeometry(2.3, 4.5, 7),
      new THREE.MeshLambertMaterial({ color: tint ?? 0x16a34a })
    );
    crown.position.y = 4.5 + idx * 0.7;
    g.add(trunk, crown);
  } else if (kind === 'boostpad') {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 0.18, 8.2),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    pad.position.y = 0.09;
    g.add(pad);
  } else {
    // Props p1-p14, barrier, crate, square_prop, triangle_prop
    const pIdx = kind.startsWith('p') ? Number(kind.slice(1)) || 1 : 0;
    if (pIdx === 1) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.35, 10), new THREE.MeshLambertMaterial({ color: tint ?? 0xf97316 }));
      cone.position.y = 0.68;
      g.add(cone);
    } else if (pIdx === 3) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8), new THREE.MeshLambertMaterial({ color: 0x475569 }));
      pole.position.y = 3.1;
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.45), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      bulb.position.set(0.4, 6.1, 0);
      g.add(pole, bulb);
    } else if (pIdx === 4 || pIdx === 7) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(4.2, 0.65, 8, 16, Math.PI),
        new THREE.MeshLambertMaterial({ color: tint ?? 0xeab308 })
      );
      g.add(arch);
    } else if (pIdx === 5) {
      const floorTile = new THREE.Mesh(
        new THREE.BoxGeometry(8, 0.35, 8),
        new THREE.MeshLambertMaterial({ color: tint ?? 0x64748b })
      );
      floorTile.position.y = 0.18;
      g.add(floorTile);
    } else if (pIdx === 6) {
      const smallRamp = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.38, 8.5),
        new THREE.MeshLambertMaterial({ color: tint ?? 0x3b82f6 })
      );
      smallRamp.rotation.x = 0.32;
      smallRamp.position.y = 1.35;
      g.add(smallRamp);
    } else if (kind === 'barrier' || pIdx === 2) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.35, 0.9), new THREE.MeshLambertMaterial({ color: tint ?? 0xdc2626 }));
      bar.position.y = 0.68;
      g.add(bar);
    } else {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 2.8, 2.8),
        new THREE.MeshLambertMaterial({ color: tint ?? 0xb45309 })
      );
      crate.position.y = 1.4;
      g.add(crate);
    }
  }
  return g;
}

export function createExplosivePropMesh(kind: 'gas_cylinder' | 'fuel_tank' | 'petrol_pump'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'gas_cylinder') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.35, 12),
      new THREE.MeshLambertMaterial({ color: 0xef4444 })
    );
    body.position.y = 0.68;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.24, 0.25, 10),
      new THREE.MeshLambertMaterial({ color: 0xfacc15 })
    );
    cap.position.y = 1.48;
    g.add(body, cap);
  } else if (kind === 'fuel_tank') {
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 1.85, 14),
      new THREE.MeshLambertMaterial({ color: 0xf97316 })
    );
    drum.rotation.z = Math.PI / 2;
    drum.position.y = 0.85;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.4, 1.3), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    stand.position.y = 0.2;
    g.add(drum, stand);
  } else {
    const dispenser = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 2.2, 0.85),
      new THREE.MeshLambertMaterial({ color: 0xdc2626 })
    );
    dispenser.position.y = 1.1;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.9), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    screen.position.y = 1.65;
    g.add(dispenser, screen);
  }
  return g;
}

export function createStickyBombMesh(): THREE.Group {
  const g = new THREE.Group();
  const c4 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.42), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.1), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  led.position.y = 0.09;
  g.add(c4, led);
  return g;
}
