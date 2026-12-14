import * as THREE from 'three';

export interface BaperModelPool {
  unitBox: THREE.BoxGeometry;
  unitCyl: THREE.CylinderGeometry;
  unitSphere: THREE.SphereGeometry;
  unitCone: THREE.ConeGeometry;
  unitCapsule: THREE.CapsuleGeometry;
  chargeRing: THREE.RingGeometry;
  dangerRing: THREE.RingGeometry;
  tireMat: THREE.MeshLambertMaterial;
  rimMat: THREE.MeshLambertMaterial;
  chromeMat: THREE.MeshLambertMaterial;
  glassMat: THREE.MeshLambertMaterial;
  headlightMat: THREE.MeshBasicMaterial;
  taillightMat: THREE.MeshBasicMaterial;
  dangerRingMat: THREE.MeshBasicMaterial;
  skinMat: THREE.MeshLambertMaterial;
  hairMat: THREE.MeshLambertMaterial;
  darkPantsMat: THREE.MeshLambertMaterial;
  busStripeMat: THREE.MeshLambertMaterial;
  busRoofMat: THREE.MeshLambertMaterial;
  truckArtMat: THREE.MeshLambertMaterial;
  truckTarpMat: THREE.MeshLambertMaterial;
  truckWoodMat: THREE.MeshLambertMaterial;
  rickshawHoodMat: THREE.MeshLambertMaterial;
  rickshawTrimMat: THREE.MeshLambertMaterial;
  tongWoodMat: THREE.MeshLambertMaterial;
  tongAwningRed: THREE.MeshLambertMaterial;
  tongAwningWhite: THREE.MeshLambertMaterial;
  tongLanternMat: THREE.MeshBasicMaterial;
  poleConcreteMat: THREE.MeshLambertMaterial;
  poleTransMat: THREE.MeshLambertMaterial;
  poleRingMat: THREE.MeshBasicMaterial;
  yellowBayMat: THREE.MeshBasicMaterial;
  greenBayMat: THREE.MeshBasicMaterial;
  pinkBayMat: THREE.MeshBasicMaterial;
  signalMetalMat: THREE.MeshLambertMaterial;
  sgtShirtMat: THREE.MeshLambertMaterial;
  sgtVestMat: THREE.MeshBasicMaterial;
  sgtHelmetMat: THREE.MeshLambertMaterial;
  sgtStopMat: THREE.MeshBasicMaterial;
  buildingFacadeMat: THREE.MeshLambertMaterial;
  footpathMat: THREE.MeshLambertMaterial;
  curbStripeMat: THREE.MeshLambertMaterial;
  waterTankMat: THREE.MeshLambertMaterial;
  treeLeafMat: THREE.MeshLambertMaterial;
  krishnochuraMat: THREE.MeshLambertMaterial;
  trunkMat: THREE.MeshLambertMaterial;
  shopShowcaseMat: THREE.MeshLambertMaterial;
  metroMuralMat: THREE.MeshLambertMaterial;
  getPaintMat: (hex: string) => THREE.MeshLambertMaterial;
  dispose: () => void;
}

function makeBuildingFacadeTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#d97757';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, y, 256, 6);
      for (let col = 0; col < 4; col++) {
        const x = 14 + col * 60;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - 3, y + 12, 42, 38);
        ctx.fillStyle = (row + col) % 3 === 0 ? '#fef08a' : '#334155';
        ctx.fillRect(x, y + 15, 36, 32);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 17, y + 15, 2, 32);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  return tex;
}

function makeFootpathTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5c2614';
    ctx.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      const offset = (row % 2) * 16;
      for (let col = -1; col < 4; col++) {
        const x = col * 32 + offset;
        ctx.fillStyle = (row + col) % 2 === 0 ? '#9a3412' : '#7c2d12';
        ctx.fillRect(x + 2, y + 2, 28, 28);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 130);
  return tex;
}

function makeCurbStripeTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 64, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 140);
  return tex;
}

function makeShopShowcaseTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(0, 0, 256, 128);
    const items = ['#ef4444', '#0284c7', '#16a34a', '#f97316', '#db2777', '#7c3aed', '#eab308', '#0d9488'];
    for (let row = 0; row < 3; row++) {
      const y = 8 + row * 40;
      ctx.fillStyle = '#92400e';
      ctx.fillRect(0, y + 30, 256, 5);
      for (let col = 0; col < 10; col++) {
        ctx.fillStyle = items[(row * 5 + col) % items.length];
        ctx.fillRect(8 + col * 24, y + 5, 17, 24);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMetroMuralTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#f97316');
    grad.addColorStop(0.55, '#fde047');
    grad.addColorStop(0.56, '#0284c7');
    grad.addColorStop(1, '#15803d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(64, 92, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(26, 148, 76, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(40, 146);
    ctx.lineTo(88, 146);
    ctx.lineTo(64, 108);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 248);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBaperModelPool(): BaperModelPool {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
  const unitSphere = new THREE.SphereGeometry(0.5, 10, 8);
  const unitCone = new THREE.ConeGeometry(0.5, 1, 8);
  const unitCapsule = new THREE.CapsuleGeometry(0.24, 0.55, 4, 8);
  const chargeRing = new THREE.RingGeometry(1.5, 2.35, 20);
  chargeRing.rotateX(-Math.PI / 2);
  const dangerRing = new THREE.RingGeometry(2.3, 3.05, 24);
  dangerRing.rotateX(-Math.PI / 2);

  const facadeTex = makeBuildingFacadeTex();
  const footpathTex = makeFootpathTex();
  const curbTex = makeCurbStripeTex();
  const shopShowcaseTex = makeShopShowcaseTex();
  const metroMuralTex = makeMetroMuralTex();

  const tireMat = new THREE.MeshLambertMaterial({ color: 0x161922 });
  const rimMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const chromeMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x1e3a5f });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const dangerRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
  });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xcf9468 });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x1a1410 });
  const darkPantsMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const busStripeMat = new THREE.MeshLambertMaterial({ color: 0xfef08a });
  const busRoofMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const truckArtMat = new THREE.MeshLambertMaterial({ color: 0xf43f5e });
  const truckTarpMat = new THREE.MeshLambertMaterial({ color: 0x166534 });
  const truckWoodMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const rickshawHoodMat = new THREE.MeshLambertMaterial({ color: 0xe11d48 });
  const rickshawTrimMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const tongWoodMat = new THREE.MeshLambertMaterial({ color: 0x7c4a21 });
  const tongAwningRed = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const tongAwningWhite = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
  const tongLanternMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const poleConcreteMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const poleTransMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const poleRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
  });
  const yellowBayMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.42 });
  const greenBayMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.36 });
  const pinkBayMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.65 });

  const signalMetalMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const sgtShirtMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
  const sgtVestMat = new THREE.MeshBasicMaterial({ color: 0xa3e635 });
  const sgtHelmetMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const sgtStopMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const buildingFacadeMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: facadeTex });
  const footpathMat = new THREE.MeshLambertMaterial({ map: footpathTex });
  const curbStripeMat = new THREE.MeshLambertMaterial({ map: curbTex });
  const waterTankMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const treeLeafMat = new THREE.MeshLambertMaterial({ color: 0x15803d });
  const krishnochuraMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const shopShowcaseMat = new THREE.MeshLambertMaterial({ map: shopShowcaseTex });
  const metroMuralMat = new THREE.MeshLambertMaterial({ map: metroMuralTex });

  const paintCache = new Map<string, THREE.MeshLambertMaterial>();
  const getPaintMat = (hex: string) => {
    let m = paintCache.get(hex);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: hex });
      paintCache.set(hex, m);
    }
    return m;
  };

  const allMats: THREE.Material[] = [
    tireMat, rimMat, chromeMat, glassMat, headlightMat, taillightMat, dangerRingMat,
    skinMat, hairMat, darkPantsMat, busStripeMat, busRoofMat, truckArtMat,
    truckTarpMat, truckWoodMat, rickshawHoodMat, rickshawTrimMat,
    tongWoodMat, tongAwningRed, tongAwningWhite, tongLanternMat,
    poleConcreteMat, poleTransMat, poleRingMat, yellowBayMat, greenBayMat,
    pinkBayMat, signalMetalMat, sgtShirtMat, sgtVestMat, sgtHelmetMat, sgtStopMat,
    buildingFacadeMat, footpathMat, curbStripeMat, waterTankMat, treeLeafMat,
    krishnochuraMat, trunkMat, shopShowcaseMat, metroMuralMat,
  ];

  return {
    unitBox, unitCyl, unitSphere, unitCone, unitCapsule, chargeRing, dangerRing,
    tireMat, rimMat, chromeMat, glassMat, headlightMat, taillightMat, dangerRingMat,
    skinMat, hairMat, darkPantsMat, busStripeMat, busRoofMat, truckArtMat,
    truckTarpMat, truckWoodMat, rickshawHoodMat, rickshawTrimMat,
    tongWoodMat, tongAwningRed, tongAwningWhite, tongLanternMat,
    poleConcreteMat, poleTransMat, poleRingMat, yellowBayMat, greenBayMat,
    pinkBayMat, signalMetalMat, sgtShirtMat, sgtVestMat, sgtHelmetMat, sgtStopMat,
    buildingFacadeMat, footpathMat, curbStripeMat, waterTankMat, treeLeafMat,
    krishnochuraMat, trunkMat, shopShowcaseMat, metroMuralMat,
    getPaintMat,
    dispose: () => {
      unitBox.dispose(); unitCyl.dispose(); unitSphere.dispose();
      unitCone.dispose(); unitCapsule.dispose(); chargeRing.dispose(); dangerRing.dispose();
      facadeTex.dispose(); footpathTex.dispose(); curbTex.dispose(); shopShowcaseTex.dispose(); metroMuralTex.dispose();
      allMats.forEach((m) => m.dispose());
      paintCache.forEach((m) => m.dispose());
      paintCache.clear();
    },
  };
}

export function addBox(
  parent: THREE.Object3D,
  pool: BaperModelPool,
  mat: THREE.Material,
  sx: number, sy: number, sz: number,
  px: number, py: number, pz: number,
  rx = 0, ry = 0, rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(pool.unitBox, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(px, py, pz);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

export function addWheel(
  parent: THREE.Object3D,
  pool: BaperModelPool,
  radius: number, width: number,
  px: number, py: number, pz: number,
  rimColorHex?: string
): THREE.Group {
  const w = new THREE.Group();
  w.position.set(px, py, pz);
  const tire = new THREE.Mesh(pool.unitCyl, pool.tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.scale.set(radius * 2, width, radius * 2);
  w.add(tire);
  const rim = new THREE.Mesh(
    pool.unitCyl,
    rimColorHex ? pool.getPaintMat(rimColorHex) : pool.rimMat
  );
  rim.rotation.z = Math.PI / 2;
  rim.scale.set(radius * 1.08, width + 0.03, radius * 1.08);
  w.add(rim);
  parent.add(w);
  return w;
}
