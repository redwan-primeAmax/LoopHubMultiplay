import * as THREE from 'three';
import { CityBuilding, StuntRamp } from './types';

export const HOUSE1_POOL_BOUNDS = {
  minX: 6.7,
  maxX: 12.9,
  minZ: -7.6,
  maxZ: 1.6,
};

export function isInHouse1Pool(x: number, y: number, z: number): boolean {
  return (
    y < 1.35 &&
    x >= HOUSE1_POOL_BOUNDS.minX &&
    x <= HOUSE1_POOL_BOUNDS.maxX &&
    z >= HOUSE1_POOL_BOUNDS.minZ &&
    z <= HOUSE1_POOL_BOUNDS.maxZ
  );
}

/**
 * Generates hollow walkable colliders for Police Station, Airport Terminal,
 * Airport Hangar, plus flat 2F/rooftop deck ramps & stairs-to-roof ramps.
 */
export function buildEnterableInteriorData(startId: number): {
  buildings: CityBuilding[];
  ramps: StuntRamp[];
  nextId: number;
} {
  let bId = startId;
  const buildings: CityBuilding[] = [];
  const ramps: StuntRamp[] = [];

  // 1. Hollow Police Station at (42, -84) — Open front door (+z)
  const px = 84;
  const pz = -84;
  buildings.push(
    { id: bId++, x: px, z: pz - 7.8, w: 18, d: 0.65, h: 9.0, color: 0xe2e8f0, roofAccent: 0x1e3a8a, isPoliceStation: true, skipRender: true },
    { id: bId++, x: px - 8.75, z: pz, w: 0.65, d: 16, h: 9.0, color: 0xe2e8f0, roofAccent: 0x1e3a8a, isPoliceStation: true, skipRender: true },
    { id: bId++, x: px + 8.75, z: pz, w: 0.65, d: 16, h: 9.0, color: 0xe2e8f0, roofAccent: 0x1e3a8a, isPoliceStation: true, skipRender: true },
    { id: bId++, x: px - 5.4, z: pz + 7.8, w: 7.2, d: 0.65, h: 9.0, color: 0xe2e8f0, roofAccent: 0x1e3a8a, isPoliceStation: true, skipRender: true },
    { id: bId++, x: px + 5.4, z: pz + 7.8, w: 7.2, d: 0.65, h: 9.0, color: 0xe2e8f0, roofAccent: 0x1e3a8a, isPoliceStation: true, skipRender: true },
    // Reception desk & interior jail cell partition
    { id: bId++, x: px + 3.2, z: pz - 2.0, w: 5.0, d: 1.0, h: 1.1, color: 0x1e3a8a, roofAccent: 0x334155, isPoliceStation: true, skipRender: true },
    { id: bId++, x: px - 3.8, z: pz - 3.0, w: 0.45, d: 8.5, h: 4.5, color: 0x334155, roofAccent: 0x1e3a8a, isPoliceStation: true, skipRender: true },
    // Police Station 2nd floor / roof slab collider (above head height 5.0)
    { id: bId++, x: px, z: pz, w: 18.2, d: 16.2, h: 9.2, minY: 4.8, color: 0xe2e8f0, roofAccent: 0x1e3a8a, isPoliceStation: true, skipRender: true }
  );
  // Police Station Roof Deck + Exterior Helipad Stairs
  ramps.push(
    { id: 201, x: px, y: 9.2, z: pz, w: 18.2, l: 16.2, h: 0.02, rotY: 0, color: 0x1e3a8a },
    { id: 202, x: px + 10.6, y: 0, z: pz, w: 2.4, l: 14.5, h: 9.2, rotY: 0, color: 0x475569 }
  );

  // 2. Hollow Walkable International Airport Terminal at (184, -20)
  const tx = 204;
  const tz = -20;
  buildings.push(
    { id: bId++, x: tx + 7.7, z: tz, w: 0.7, d: 34, h: 9.0, color: 0xe2e8f0, roofAccent: 0x0f172a, isAirportTerminal: true, skipRender: true },
    { id: bId++, x: tx, z: tz - 16.7, w: 16, d: 0.7, h: 9.0, color: 0xe2e8f0, roofAccent: 0x0f172a, isAirportTerminal: true, skipRender: true },
    { id: bId++, x: tx, z: tz + 16.7, w: 16, d: 0.7, h: 9.0, color: 0xe2e8f0, roofAccent: 0x0f172a, isAirportTerminal: true, skipRender: true },
    // West apron glass facade with 7m central automatic entrance opening
    { id: bId++, x: tx - 7.7, z: tz - 10.2, w: 0.7, d: 13.5, h: 9.0, color: 0xe2e8f0, roofAccent: 0x0f172a, isAirportTerminal: true, skipRender: true },
    { id: bId++, x: tx - 7.7, z: tz + 10.2, w: 0.7, d: 13.5, h: 9.0, color: 0xe2e8f0, roofAccent: 0x0f172a, isAirportTerminal: true, skipRender: true },
    // Interior Check-in Counter & Terminal Roof Slab (above ground floor)
    { id: bId++, x: tx + 3.2, z: tz - 5.5, w: 1.5, d: 10.0, h: 1.15, color: 0x0284c7, roofAccent: 0x0f172a, isAirportTerminal: true, skipRender: true },
    { id: bId++, x: tx, z: tz, w: 17.8, d: 35.8, h: 9.1, minY: 5.2, color: 0x0f172a, roofAccent: 0x0f172a, isAirportTerminal: true, skipRender: true }
  );

  // 3. Hollow Open-Front Airport Hangar at (184, 28) — Open on West (-x) toward runway!
  const hx = 204;
  const hz = 28;
  buildings.push(
    { id: bId++, x: hx + 7.6, z: hz, w: 0.8, d: 26, h: 10.5, color: 0x64748b, roofAccent: 0xf59e0b, isHangar: true, skipRender: true },
    { id: bId++, x: hx, z: hz - 12.6, w: 16, d: 0.8, h: 10.5, color: 0x64748b, roofAccent: 0xf59e0b, isHangar: true, skipRender: true },
    { id: bId++, x: hx, z: hz + 12.6, w: 16, d: 0.8, h: 10.5, color: 0x64748b, roofAccent: 0xf59e0b, isHangar: true, skipRender: true },
    { id: bId++, x: hx, z: hz, w: 16.4, d: 26.4, h: 10.6, minY: 7.4, color: 0x475569, roofAccent: 0xf59e0b, isHangar: true, skipRender: true }
  );

  // 4. Hillside Railway Tunnel Flank Cliffs (tracks pass along Z-axis at x=236)
  buildings.push(
    { id: bId++, x: 236 - 11, z: 0, w: 5.5, d: 30, h: 12.5, color: 0x57534e, roofAccent: 0x3f6212, skipRender: true },
    { id: bId++, x: 236 + 11, z: 0, w: 5.5, d: 30, h: 12.5, color: 0x57534e, roofAccent: 0x3f6212, skipRender: true },
    { id: bId++, x: 236, z: 0, w: 18, d: 30, h: 13.0, minY: 7.2, color: 0x57534e, roofAccent: 0x3f6212, skipRender: true }
  );

  // 5. Drivable Showroom 2F Deck + Walkable Stairs-to-Roof for Houses 1, 2, 3
  ramps.push(
    // Showroom 2F flat drivable floor deck at (42, 39.5, y=4.6)
    { id: 203, x: 84, y: 4.6, z: 39.5, w: 20.5, l: 12.5, h: 0.02, rotY: 0, color: 0x64748b },
    // House 1 Exterior Courtyard Stairs to Balcony (y=4.65) & Roof Helipad (y=9.25)
    { id: 204, x: -6.5, y: 0, z: 1.2, w: 2.2, l: 8.0, h: 4.65, rotY: -Math.PI / 2, color: 0x94a3b8 },
    { id: 205, x: 1.5, y: 4.65, z: 1.2, w: 8.5, l: 3.2, h: 0.02, rotY: 0, color: 0x334155 },
    { id: 206, x: 6.8, y: 4.65, z: -4.2, w: 2.2, l: 9.2, h: 4.6, rotY: 0, color: 0x475569 },
    { id: 207, x: -1.2, y: 9.25, z: -5.2, w: 14.2, l: 11.2, h: 0.02, rotY: 0, color: 0x1e293b },
    // House 2 (42, 84) & House 3 (-42, 84) Walkable Stairs + Roof Pads
    { id: 208, x: 91.8, y: 0, z: 84, w: 2.2, l: 10.2, h: 4.8, rotY: 0, color: 0x94a3b8 },
    { id: 209, x: 84, y: 4.8, z: 84, w: 14.0, l: 11.4, h: 0.02, rotY: 0, color: 0x334155 },
    { id: 210, x: -76.2, y: 0, z: 84, w: 2.2, l: 10.2, h: 4.8, rotY: 0, color: 0x94a3b8 },
    { id: 211, x: -84, y: 4.8, z: 84, w: 14.0, l: 11.4, h: 0.02, rotY: 0, color: 0x334155 }
  );

  return { buildings, ramps, nextId: bId };
}

/**
 * Animated working TV texture shared by safehouse / villas living rooms
 */
export function createAnimatedTvRig(): {
  material: THREE.MeshBasicMaterial;
  update: (elapsedSec: number) => void;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: tex });
  let lastDraw = -1;

  const update = (elapsedSec: number) => {
    if (!ctx || elapsedSec - lastDraw < 0.14) return;
    lastDraw = elapsedSec;
    const t = elapsedSec;
    const grad = ctx.createLinearGradient(0, 0, 256, 144);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#0369a1');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 144);

    // Moving superbike silhouette on screen
    const bx = ((t * 95) % 300) - 22;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(bx, 92, 46, 14);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(bx + 10, 108, 7, 0, Math.PI * 2);
    ctx.arc(bx + 36, 108, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('BD3D STUNT TV LIVE', 14, 26);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(14, 128, Math.round((Math.sin(t * 2) * 0.5 + 0.5) * 228), 5);
    tex.needsUpdate = true;
  };

  update(0);
  return {
    material,
    update,
    dispose: () => {
      tex.dispose();
      material.dispose();
    },
  };
}

/**
 * Interior Living Room Sofa + Coffee Table + Animated TV + Staircase Mesh for Houses 2 & 3
 */
export function createVillaInteriorExtras(tvMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const sofaMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const stairMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });

  const sofa = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 1.1), sofaMat);
  sofa.position.set(0, 0.52, -1.6);
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.9), woodMat);
  table.position.set(0, 0.34, -3.1);
  const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.14), new THREE.MeshLambertMaterial({ color: 0x090d16 }));
  tvFrame.position.set(0, 1.9, -4.82);
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.28), tvMat);
  tvScreen.position.set(0, 1.9, -4.74);

  // Exterior Stairway to roof
  const stairs = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.32, 11.2), stairMat);
  stairs.position.set(7.8, 2.4, 0);
  stairs.rotation.x = Math.atan2(4.8, 10.2);

  g.add(sofa, table, tvFrame, tvScreen, stairs);
  return g;
}

/**
 * Walkable Police Station Exterior + Interior Reception & Jail Cell + Helipad Stairs
 */
export function createEnterablePoliceStation(): THREE.Group {
  const g = new THREE.Group();
  const navyMat = new THREE.MeshLambertMaterial({ color: 0x1e3a8a });
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const floorMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const deskMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const blueGlow = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
  const barMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, 16), floorMat);
  floor.position.y = 0.07;
  const back = new THREE.Mesh(new THREE.BoxGeometry(18, 9, 0.6), whiteMat);
  back.position.set(0, 4.5, -7.8);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 16), whiteMat);
  left.position.set(-8.75, 4.5, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 16), whiteMat);
  right.position.set(8.75, 4.5, 0);
  const fL = new THREE.Mesh(new THREE.BoxGeometry(7.2, 9, 0.6), whiteMat);
  fL.position.set(-5.4, 4.5, 7.8);
  const fR = new THREE.Mesh(new THREE.BoxGeometry(7.2, 9, 0.6), whiteMat);
  fR.position.set(5.4, 4.5, 7.8);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.5, 0.62), navyMat);
  lintel.position.set(0, 6.75, 7.8);
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.6, 16.4), navyMat);
  roofSlab.position.set(0, 9.0, 0);

  // Reception desk + interior Jail cell bars
  const reception = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.1, 1.0), deskMat);
  reception.position.set(3.2, 0.55, -2.0);
  const jailWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 8.2), floorMat);
  jailWall.position.set(-3.8, 2.2, -3.5);
  for (let i = 0; i < 6; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.2, 0.12), barMat);
    bar.position.set(-8.2 + i * 0.85, 2.1, 0.6);
    g.add(bar);
  }
  // Roof stairs + Helipad
  const stairs = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.3, 17.0), barMat);
  stairs.position.set(10.6, 4.6, 0);
  stairs.rotation.x = Math.atan2(9.2, 14.5);
  const helipad = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 0.2, 16), barMat);
  helipad.position.set(0, 9.35, 0);
  const beaconR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 2.2), redGlow);
  beaconR.position.set(-8.9, 9.6, -1.6);
  const beaconB = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 2.2), blueGlow);
  beaconB.position.set(-8.9, 9.6, 1.6);

  g.add(floor, back, left, right, fL, fR, lintel, roofSlab, reception, jailWall, stairs, helipad, beaconR, beaconB);
  return g;
}

/**
 * Walkable International Airport Terminal + Open Plane Hangar + 4 Helipads
 */
export function createEnterableAirportComplex(): { terminal: THREE.Group; hangar: THREE.Group } {
  const terminal = new THREE.Group();
  const termMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const deskMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
  const seatMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.14,
    metalness: 0.72,
    transparent: true,
    opacity: 0.45,
  });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.16, 34.2), seatMat);
  floor.position.y = 0.08;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 34), termMat);
  back.position.set(7.7, 4.5, 0);
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 0.6), termMat);
  wallN.position.set(0, 4.5, -16.7);
  const wallS = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 0.6), termMat);
  wallS.position.set(0, 4.5, 16.7);
  const frontN = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9, 13.5), glassMat);
  frontN.position.set(-7.7, 4.5, -10.2);
  const frontS = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9, 13.5), glassMat);
  frontS.position.set(-7.7, 4.5, 10.2);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 36), roofMat);
  roof.position.set(0, 9.1, 0);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 2.6), termMat);
  bridge.position.set(-13.5, 4.8, -8);

  // Check-in Desks + Security Gate + VIP Lounge Seats
  const checkin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.15, 10), deskMat);
  checkin.position.set(3.2, 0.58, -5.5);
  const scanner = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.0, 2.4), deskMat);
  scanner.position.set(-2.5, 1.5, -2.5);
  for (const sz of [5, 8.5, 12]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.65, 1.1), seatMat);
    bench.position.set(1.5, 0.35, sz);
    terminal.add(bench);
  }

  // 4 Helipads along apron
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
  for (const hz of [-22, -10, 2, 14]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.12, 16), seatMat);
    pad.position.set(-22, 0.06, hz);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.6, 16), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-22, 0.14, hz);
    terminal.add(pad, ring);
  }
  terminal.add(floor, back, wallN, wallS, frontN, frontS, roof, bridge, checkin, scanner);

  // Open-Front Steel Hangar at (184, 0, 28)
  const hangar = new THREE.Group();
  const hMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const stripeMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const hBack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 10.2, 26), hMat);
  hBack.position.set(7.6, 5.1, 0);
  const hSideN = new THREE.Mesh(new THREE.BoxGeometry(16, 10.2, 0.7), hMat);
  hSideN.position.set(0, 5.1, -12.6);
  const hSideS = new THREE.Mesh(new THREE.BoxGeometry(16, 10.2, 0.7), hMat);
  hSideS.position.set(0, 5.1, 12.6);
  const hRoof = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.8, 26.8), hMat);
  hRoof.position.set(0, 10.4, 0);
  const hTrim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 26.6), stripeMat);
  hTrim.position.set(-8.1, 9.8, 0);
  hangar.add(hBack, hSideN, hSideS, hRoof, hTrim);

  return { terminal, hangar };
}

/**
 * Heavy Goods/Freight Train Variant (Locomotive + Double-Stack Containers + Coal Hopper)
 */
export function createFreightTrainMesh(): THREE.Group {
  const group = new THREE.Group();
  const locoMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const orangeMat = new THREE.MeshLambertMaterial({ color: 0xea580c });
  const flatMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
  const boxColors = [0x2563eb, 0xdc2626, 0x059669, 0xd97706];
  const coalMat = new THREE.MeshLambertMaterial({ color: 0x18181b });

  const loco = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.5, 13.5), locoMat);
  loco.position.set(0, 2.0, -14.5);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.55, 13.6), orangeMat);
  cab.position.set(0, 2.1, -14.5);
  const hl = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 0.16), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  hl.position.set(0, 1.4, -21.3);
  group.add(loco, cab, hl);

  // Container flatbed car
  const flat1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 13.5), flatMat);
  flat1.position.set(0, 0.7, 0);
  const contA = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.5, 6.1), new THREE.MeshLambertMaterial({ color: boxColors[0] }));
  contA.position.set(0, 2.3, -3.3);
  const contB = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.5, 6.1), new THREE.MeshLambertMaterial({ color: boxColors[1] }));
  contB.position.set(0, 2.3, 3.3);
  group.add(flat1, contA, contB);

  // Coal hopper + cargo car
  const hopper = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 13.5), new THREE.MeshLambertMaterial({ color: boxColors[3] }));
  hopper.position.set(0, 1.55, 14.5);
  const coal = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.7, 12.6), coalMat);
  coal.position.set(0, 2.85, 14.5);
  group.add(hopper, coal);

  return group;
}

/**
 * Towering Procedural Godzilla Boss Mesh for Mega Ramp Course 5 (Horror Mode)
 */
export function createGodzillaBossMesh(): THREE.Group {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const bellyMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const spineGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const eyeGlow = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(6.5, 11.5, 6.0), skinMat);
  torso.position.set(0, 8.5, 0);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(4.8, 9.5, 1.2), bellyMat);
  belly.position.set(0, 8.2, -2.9);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.2, 2.8), skinMat);
  legL.position.set(-2.2, 3.1, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.2, 2.8), skinMat);
  legR.position.set(2.2, 3.1, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.4, 5.2), skinMat);
  head.position.set(0, 15.6, -1.6);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 10.5), skinMat);
  tail.position.set(0, 3.8, 6.6);
  tail.rotation.x = 0.25;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), eyeGlow);
  eyeL.position.set(-1.3, 16.2, -4.1);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), eyeGlow);
  eyeR.position.set(1.3, 16.2, -4.1);
  g.add(torso, belly, legL, legR, head, tail, eyeL, eyeR);

  for (let i = 0; i < 6; i++) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.3, 4), spineGlow);
    fin.position.set(0, 13.8 - i * 1.75, 3.1 + i * 0.45);
    fin.rotation.x = Math.PI / 2.3;
    g.add(fin);
  }
  return g;
}
