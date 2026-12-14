import * as THREE from 'three';
import { BaperGarageLoadout, DEFAULT_BAPER_LOADOUT, LedStyleId } from './garageProfile';
import { addBox, addWheel, BaperModelPool } from './modelPool';
import { getStickerLabel, makeAutoBackArtTexture, makeCanvasLabelTexture, makeHoodArtTexture } from './textures';
import { BaperVehicleType } from './types';

export function addCustomizedMamaDriver(
  parent: THREE.Object3D,
  pool: BaperModelPool,
  loadout: BaperGarageLoadout,
  px: number,
  py: number,
  pz: number
) {
  const d = new THREE.Group();
  d.position.set(px, py, pz);

  const lungiHex =
    loadout.lungi === 'red_check'
      ? '#dc2626'
      : loadout.lungi === 'green_check'
        ? '#16a34a'
        : loadout.lungi === 'gold_silk'
          ? '#eab308'
          : '#1d4ed8';
  addBox(d, pool, pool.getPaintMat(lungiHex), 0.48, 0.32, 0.44, 0, 0.08, 0.04);

  const shirtHex =
    loadout.shirt === 'striped'
      ? '#0284c7'
      : loadout.shirt === 'panjabi'
        ? '#f59e0b'
        : loadout.shirt === 'neon_jersey'
          ? '#10b981'
          : '#f8fafc';
  const torso = new THREE.Mesh(pool.unitCapsule, pool.getPaintMat(shirtHex));
  torso.scale.set(1.15, 0.72, 0.85);
  torso.position.set(0, 0.42, 0);
  d.add(torso);
  if (loadout.shirt === 'striped') {
    addBox(d, pool, pool.getPaintMat('#f8fafc'), 0.56, 0.08, 0.44, 0, 0.45, 0);
  }

  if (loadout.gamcha !== 'none') {
    const gamchaHex =
      loadout.gamcha === 'green_check'
        ? '#15803d'
        : loadout.gamcha === 'gold'
          ? '#f59e0b'
          : '#e11d48';
    const gm = pool.getPaintMat(gamchaHex);
    addBox(d, pool, gm, 0.58, 0.14, 0.42, 0, 0.65, 0.02);
    addBox(d, pool, gm, 0.14, 0.42, 0.12, 0.24, 0.42, -0.14);
  }

  const head = new THREE.Mesh(pool.unitSphere, pool.skinMat);
  head.scale.set(0.36, 0.4, 0.36);
  head.position.set(0, 0.88, 0);
  d.add(head);

  if (loadout.head === 'classic') {
    const hair = new THREE.Mesh(pool.unitSphere, pool.hairMat);
    hair.scale.set(0.38, 0.24, 0.38);
    hair.position.set(0, 0.99, 0.02);
    d.add(hair);
  } else if (loadout.head === 'cap') {
    const capMat = pool.getPaintMat('#dc2626');
    const cap = new THREE.Mesh(pool.unitSphere, capMat);
    cap.scale.set(0.4, 0.24, 0.4);
    cap.position.set(0, 1.0, 0);
    d.add(cap);
    addBox(d, pool, capMat, 0.34, 0.06, 0.24, 0, 0.96, -0.2);
  } else if (loadout.head === 'bandana') {
    addBox(d, pool, pool.getPaintMat('#facc15'), 0.4, 0.11, 0.4, 0, 0.98, 0);
    addBox(d, pool, pool.getPaintMat('#ef4444'), 0.08, 0.24, 0.08, 0.16, 0.9, 0.22);
  }

  if (loadout.eyes === 'sunglass') {
    addBox(d, pool, pool.getPaintMat('#0f172a'), 0.32, 0.1, 0.08, 0, 0.89, -0.18);
  } else if (loadout.eyes === 'round') {
    addBox(d, pool, pool.getPaintMat('#facc15'), 0.14, 0.12, 0.07, -0.09, 0.89, -0.18);
    addBox(d, pool, pool.getPaintMat('#facc15'), 0.14, 0.12, 0.07, 0.09, 0.89, -0.18);
  } else if (loadout.eyes === 'fire') {
    addBox(d, pool, pool.getPaintMat('#f97316'), 0.1, 0.08, 0.08, -0.08, 0.89, -0.18);
    addBox(d, pool, pool.getPaintMat('#f97316'), 0.1, 0.08, 0.08, 0.08, 0.89, -0.18);
  } else {
    addBox(d, pool, pool.hairMat, 0.06, 0.06, 0.05, -0.07, 0.9, -0.17);
    addBox(d, pool, pool.hairMat, 0.06, 0.06, 0.05, 0.07, 0.9, -0.17);
  }

  parent.add(d);
}

function addEducatedRoofGoat(parent: THREE.Object3D, pool: BaperModelPool, yBase: number) {
  const goat = new THREE.Group();
  goat.position.set(0, yBase, 0.35);
  const whiteMat = pool.getPaintMat('#f8fafc');
  const darkMat = pool.getPaintMat('#1e293b');
  const goldMat = pool.getPaintMat('#facc15');
  addBox(goat, pool, whiteMat, 0.42, 0.38, 0.78, 0, 0.46, 0);
  for (const sx of [-0.14, 0.14]) {
    for (const sz of [-0.26, 0.26]) {
      addBox(goat, pool, whiteMat, 0.09, 0.34, 0.09, sx, 0.17, sz);
    }
  }
  addBox(goat, pool, whiteMat, 0.18, 0.32, 0.2, 0, 0.72, -0.35, 0.25, 0, 0);
  addBox(goat, pool, whiteMat, 0.24, 0.22, 0.34, 0, 0.88, -0.48);
  addBox(goat, pool, darkMat, 0.05, 0.18, 0.05, -0.08, 1.04, -0.44, -0.25, 0, 0.2);
  addBox(goat, pool, darkMat, 0.05, 0.18, 0.05, 0.08, 1.04, -0.44, -0.25, 0, -0.2);
  addBox(goat, pool, darkMat, 0.38, 0.05, 0.38, 0, 1.05, -0.46);
  addBox(goat, pool, goldMat, 0.05, 0.18, 0.05, 0.18, 0.96, -0.46);
  addBox(goat, pool, darkMat, 0.26, 0.07, 0.06, 0, 0.9, -0.64);
  parent.add(goat);
}

export interface PlayerAutoHandle {
  group: THREE.Group;
  wheels: THREE.Group[];
  batteryGlow: THREE.Mesh;
  vehicleType: BaperVehicleType;
  loadoutKey: string;
  labelSprite?: THREE.Sprite;
  updateLights: (elapsedMs: number) => void;
  dispose: () => void;
}

const LED_PALETTES: Record<LedStyleId, number[]> = {
  four_color: [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xef4444],
  biye_bari: [0xec4899, 0xfde047, 0x22d3ee, 0xf97316, 0xa855f7],
  rainbow: [0xef4444, 0xf97316, 0x22c55e, 0x38bdf8, 0xc084fc],
  lal_sobuj: [0x16a34a, 0xef4444, 0x16a34a, 0xef4444, 0x16a34a],
};

export function createPlayerAutoMesh(
  pool: BaperModelPool,
  vehicleType: BaperVehicleType,
  accentHex: string,
  loadout: BaperGarageLoadout = DEFAULT_BAPER_LOADOUT,
  playerName?: string
): PlayerAutoHandle {
  const group = new THREE.Group();
  const wheels: THREE.Group[] = [];
  const ownedDisposables: Array<() => void> = [];
  const ledMats: THREE.MeshBasicMaterial[] = [];
  const accentMat = pool.getPaintMat(accentHex);

  const batteryColorHex =
    loadout.battery === 'lithium'
      ? 0x38bdf8
      : loadout.battery === 'five_battery'
        ? 0xfacc15
        : 0x22c55e;
  const batteryMat = new THREE.MeshBasicMaterial({ color: batteryColorHex });
  ownedDisposables.push(() => batteryMat.dispose());

  const hoodHex =
    loadout.hood === 'red_classic'
      ? '#dc2626'
      : loadout.hood === 'yellow_taxi'
        ? '#eab308'
        : loadout.hood === 'royal_purple'
          ? '#7c3aed'
          : '#0d9488';
  const hoodMat = pool.getPaintMat(hoodHex);

  const rimHex =
    loadout.tires === 'racing_slick'
      ? '#ef4444'
      : loadout.tires === 'grip_master'
        ? '#facc15'
        : undefined;
  const tireWidthMul =
    loadout.tires === 'racing_slick' ? 1.32 : loadout.tires === 'grip_master' ? 1.15 : 1.0;

  let batteryGlow: THREE.Mesh;
  let roofY = 2.08;
  let rearZ = 1.32;
  let frontHandleZ = -0.92;
  let frontHandleY = 1.16;
  let roofW = 1.54;
  let roofL = 2.25;
  let roofZ = 0.1;

  if (vehicleType === 'rickshaw') {
    addBox(group, pool, pool.getPaintMat('#16a34a'), 0.14, 0.14, 1.85, 0, 0.46, -0.1);
    addBox(group, pool, pool.chromeMat, 0.68, 0.08, 0.08, 0, 1.08, -0.78);
    addBox(group, pool, pool.chromeMat, 0.1, 0.7, 0.1, 0, 0.72, -0.82);
    addBox(group, pool, pool.rickshawTrimMat, 1.16, 0.2, 1.25, 0, 0.56, 0.45);
    addBox(group, pool, hoodMat, 1.22, 0.92, 0.96, 0, 1.24, 0.62);
    addBox(group, pool, pool.rickshawTrimMat, 1.26, 0.12, 1.0, 0, 1.72, 0.62);
    batteryGlow = addBox(group, pool, batteryMat, 0.58, 0.22, 0.22, 0, 0.68, 1.08);
    roofY = 1.8; rearZ = 1.15; frontHandleZ = -0.78; frontHandleY = 1.12; roofW = 1.2; roofL = 0.94; roofZ = 0.62;
    wheels.push(addWheel(group, pool, 0.36, 0.1 * tireWidthMul, 0, 0.36, -0.95, rimHex));
    wheels.push(addWheel(group, pool, 0.43, 0.11 * tireWidthMul, -0.62, 0.43, 0.62, rimHex));
    wheels.push(addWheel(group, pool, 0.43, 0.11 * tireWidthMul, 0.62, 0.43, 0.62, rimHex));
    addCustomizedMamaDriver(group, pool, loadout, 0, 0.68, -0.45);
  } else if (vehicleType === 'auto') {
    const roofMat = pool.getPaintMat('#facc15');
    const seatMat = pool.getPaintMat('#dc2626');
    addBox(group, pool, hoodMat, 1.5, 0.26, 2.58, 0, 0.42, 0);
    addBox(group, pool, hoodMat, 1.18, 0.72, 0.64, 0, 0.82, -1.08);
    addBox(group, pool, accentMat, 1.22, 0.14, 0.68, 0, 0.92, -1.08);
    addBox(group, pool, accentMat, 1.56, 0.12, 1.44, 0, 0.56, 0.35);
    addBox(group, pool, pool.glassMat, 1.08, 0.55, 0.08, 0, 1.42, -1.05);
    addBox(group, pool, seatMat, 1.3, 0.24, 0.75, 0, 0.68, 0.55);
    addBox(group, pool, seatMat, 1.3, 0.62, 0.2, 0, 1.05, 0.94);
    for (const sx of [-0.66, 0.66]) {
      for (const sz of [-0.85, 1.05]) {
        addBox(group, pool, pool.chromeMat, 0.06, 1.22, 0.06, sx, 1.38, sz);
      }
    }
    addBox(group, pool, roofMat, 1.58, 0.14, 2.42, 0, 2.02, 0.1);
    const backArtTex = makeAutoBackArtTexture(accentHex);
    const backArtMat = new THREE.MeshBasicMaterial({ map: backArtTex });
    const backArtGeo = new THREE.PlaneGeometry(1.42, 0.96);
    const backArtMesh = new THREE.Mesh(backArtGeo, backArtMat);
    backArtMesh.position.set(0, 1.05, 1.32);
    group.add(backArtMesh);
    ownedDisposables.push(() => { backArtTex.dispose(); backArtMat.dispose(); backArtGeo.dispose(); });
    const tasselColors = ['#facc15', '#22c55e', '#ef4444', '#38bdf8', '#ec4899'];
    for (let ti = 0; ti < 7; ti++) {
      addBox(group, pool, pool.getPaintMat(tasselColors[ti % tasselColors.length]), 0.08, 0.18, 0.06, -0.54 + ti * 0.18, 0.48, 1.32);
    }
    batteryGlow = addBox(group, pool, batteryMat, 0.72, 0.1, 0.12, 0, 0.34, 1.3);
    addBox(group, pool, pool.headlightMat, 0.28, 0.2, 0.09, -0.34, 0.82, -1.41);
    addBox(group, pool, pool.headlightMat, 0.28, 0.2, 0.09, 0.34, 0.82, -1.41);
    addBox(group, pool, pool.taillightMat, 0.22, 0.14, 0.08, -0.52, 0.64, 1.31);
    addBox(group, pool, pool.taillightMat, 0.22, 0.14, 0.08, 0.52, 0.64, 1.31);
    addBox(group, pool, pool.chromeMat, 0.74, 0.06, 0.06, 0, 1.12, -0.92);
    wheels.push(addWheel(group, pool, 0.32, 0.18 * tireWidthMul, 0, 0.32, -1.16, rimHex));
    wheels.push(addWheel(group, pool, 0.34, 0.2 * tireWidthMul, -0.74, 0.34, 0.85, rimHex));
    wheels.push(addWheel(group, pool, 0.34, 0.2 * tireWidthMul, 0.74, 0.34, 0.85, rimHex));
    addCustomizedMamaDriver(group, pool, loadout, 0, 0.64, -0.45);
  } else if (vehicleType === 'cng') {
    const cngYellow = pool.getPaintMat('#facc15');
    const cageMat = pool.getPaintMat('#334155');
    addBox(group, pool, pool.getPaintMat('#16a34a'), 1.44, 0.72, 2.45, 0, 0.68, 0.02);
    addBox(group, pool, pool.getPaintMat('#16a34a'), 1.12, 0.64, 0.56, 0, 0.72, -1.18);
    addBox(group, pool, cngYellow, 1.48, 0.16, 2.48, 0, 0.98, 0.02);
    addBox(group, pool, cageMat, 1.48, 0.56, 0.1, 0, 1.38, -0.15);
    addBox(group, pool, cageMat, 1.48, 0.56, 0.1, 0, 1.38, 0.95);
    addBox(group, pool, pool.glassMat, 1.08, 0.56, 0.08, 0, 1.42, -1.04);
    addBox(group, pool, cngYellow, 1.44, 0.24, 2.15, 0, 1.88, 0.08);
    batteryGlow = addBox(group, pool, batteryMat, 0.84, 0.32, 0.36, 0, 0.58, 1.24);
    addBox(group, pool, pool.headlightMat, 0.24, 0.2, 0.08, -0.34, 0.76, -1.47);
    addBox(group, pool, pool.headlightMat, 0.24, 0.2, 0.08, 0.34, 0.76, -1.47);
    wheels.push(addWheel(group, pool, 0.3, 0.18 * tireWidthMul, 0, 0.3, -1.16, rimHex));
    wheels.push(addWheel(group, pool, 0.32, 0.2 * tireWidthMul, -0.72, 0.32, 0.84, rimHex));
    wheels.push(addWheel(group, pool, 0.32, 0.2 * tireWidthMul, 0.72, 0.32, 0.84, rimHex));
    addCustomizedMamaDriver(group, pool, loadout, 0, 0.64, -0.52);
    roofY = 2.02; rearZ = 1.28; frontHandleZ = -0.95; frontHandleY = 1.15; roofW = 1.4; roofL = 2.05;
  } else if (vehicleType === 'supercar') {
    addBox(group, pool, hoodMat, 1.98, 0.52, 4.15, 0, 0.52, 0);
    addBox(group, pool, pool.glassMat, 1.66, 0.44, 2.1, 0, 0.98, 0.1);
    addBox(group, pool, accentMat, 1.96, 0.14, 0.4, 0, 1.05, 1.9);
    batteryGlow = addBox(group, pool, batteryMat, 1.1, 0.2, 0.24, 0, 0.46, 2.08);
    addBox(group, pool, pool.headlightMat, 0.38, 0.14, 0.08, -0.66, 0.56, -2.08);
    addBox(group, pool, pool.headlightMat, 0.38, 0.14, 0.08, 0.66, 0.56, -2.08);
    for (const sx of [-0.96, 0.96]) {
      wheels.push(addWheel(group, pool, 0.36, 0.26 * tireWidthMul, sx, 0.36, -1.32, rimHex));
      wheels.push(addWheel(group, pool, 0.36, 0.26 * tireWidthMul, sx, 0.36, 1.32, rimHex));
    }
    addCustomizedMamaDriver(group, pool, loadout, 0.3, 0.55, -0.45);
    roofY = 1.25; rearZ = 2.08; frontHandleZ = -1.1; frontHandleY = 0.95; roofW = 1.6; roofL = 1.8;
  } else {
    const scaleL = vehicleType === 'bus' ? 6.8 : 3.7;
    const bodyH = vehicleType === 'bus' ? 2.0 : 0.92;
    addBox(group, pool, hoodMat, 1.96, bodyH, scaleL, 0, 0.45 + bodyH * 0.5, 0);
    addBox(group, pool, accentMat, 2.02, 0.22, scaleL + 0.04, 0, 0.72, 0);
    addBox(group, pool, pool.glassMat, 1.66, 0.62, 0.08, 0, 1.56, -scaleL * 0.46);
    batteryGlow = addBox(group, pool, batteryMat, 1.1, 0.32, 0.28, 0, 0.64, scaleL * 0.5);
    addBox(group, pool, pool.headlightMat, 0.32, 0.2, 0.08, -0.62, 0.82, -scaleL * 0.5 - 0.02);
    addBox(group, pool, pool.headlightMat, 0.32, 0.2, 0.08, 0.62, 0.82, -scaleL * 0.5 - 0.02);
    for (const sx of [-0.94, 0.94]) {
      wheels.push(addWheel(group, pool, 0.42, 0.24 * tireWidthMul, sx, 0.42, -scaleL * 0.32, rimHex));
      wheels.push(addWheel(group, pool, 0.42, 0.24 * tireWidthMul, sx, 0.42, scaleL * 0.32, rimHex));
    }
    addCustomizedMamaDriver(group, pool, loadout, 0.34, 0.85, -scaleL * 0.28);
    roofY = 0.52 + bodyH + 0.25; rearZ = scaleL * 0.52; frontHandleZ = -scaleL * 0.38; frontHandleY = 1.28; roofW = 1.84; roofL = scaleL * 0.76;
  }

  const artTex = makeHoodArtTexture(hoodHex, loadout.hoodArt);
  const artMat = new THREE.MeshBasicMaterial({ map: artTex, side: THREE.DoubleSide });
  const artGeo = new THREE.PlaneGeometry(roofW * 0.92, roofL * 0.9);
  const artMesh = new THREE.Mesh(artGeo, artMat);
  artMesh.rotation.x = -Math.PI / 2;
  artMesh.position.set(0, roofY + 0.02, roofZ);
  group.add(artMesh);
  ownedDisposables.push(() => { artTex.dispose(); artMat.dispose(); artGeo.dispose(); });

  const boardText =
    loadout.board === 'custom'
      ? (loadout.customBoardText || 'বাপের রাস্তা').trim() || 'বাপের রাস্তা'
      : loadout.board === 'baper_rasta'
        ? 'বাপের রাস্তা'
        : loadout.board === 'mama_express'
          ? 'মামা এক্সপ্রেস'
          : loadout.board === 'gold_vip'
            ? 'VIP ঢাকা কিং'
            : 'ঢাকা অটো';
  const boardTex = makeCanvasLabelTexture(loadout.board === 'gold_vip' ? '#854d0e' : '#0f172a', loadout.board === 'gold_vip' ? '#fde047' : '#f43f5e', boardText);
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, side: THREE.DoubleSide });
  const boardGeo = new THREE.PlaneGeometry(1.36, 0.34);
  const boardMesh = new THREE.Mesh(boardGeo, boardMat);
  boardMesh.position.set(0, roofY + 0.16, -roofL * 0.45);
  group.add(boardMesh);
  const rearBoardMesh = new THREE.Mesh(boardGeo, boardMat);
  rearBoardMesh.position.set(0, roofY - 0.35, rearZ + 0.05);
  group.add(rearBoardMesh);
  ownedDisposables.push(() => { boardTex.dispose(); boardMat.dispose(); boardGeo.dispose(); });

  const pal = LED_PALETTES[loadout.lights] || LED_PALETTES.four_color;
  for (let i = 0; i < 5; i++) {
    const m = new THREE.MeshBasicMaterial({ color: pal[i] });
    ledMats.push(m);
    ownedDisposables.push(() => m.dispose());
    addBox(group, pool, m, 0.2, 0.08, 0.12, (i - 2) * 0.26, roofY + 0.05, -roofL * 0.42);
    addBox(group, pool, m, 0.2, 0.08, 0.12, (i - 2) * 0.26, 0.48, rearZ + 0.04);
  }

  if (loadout.jhalor !== 'none') {
    const jColors = loadout.jhalor === 'rainbow' ? ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#a855f7'] : loadout.jhalor === 'emerald' ? ['#10b981', '#fde047'] : ['#ef4444', '#facc15'];
    for (let i = 0; i < 9; i++) {
      const mat = pool.getPaintMat(jColors[i % jColors.length]);
      addBox(group, pool, mat, 0.07, 0.18, 0.04, -0.64 + i * 0.16, roofY - 0.15, -roofL * 0.45);
      addBox(group, pool, mat, 0.07, 0.18, 0.04, -0.64 + i * 0.16, roofY - 0.15, rearZ * 0.92);
    }
  }

  if (loadout.sticker !== 'none') {
    const st = getStickerLabel(loadout.sticker);
    const stTex = makeCanvasLabelTexture(st.bg, st.border, st.text);
    const stMat = new THREE.MeshBasicMaterial({ map: stTex, side: THREE.DoubleSide });
    const stGeo = new THREE.PlaneGeometry(1.02, 0.36);
    const stMesh = new THREE.Mesh(stGeo, stMat);
    stMesh.position.set(0, 1.15, rearZ + 0.05);
    group.add(stMesh);
    ownedDisposables.push(() => { stTex.dispose(); stMat.dispose(); stGeo.dispose(); });
  }

  if (loadout.roofGoat === 'educated_goat') addEducatedRoofGoat(group, pool, roofY);

  if (loadout.rearTail !== 'none') {
    const tailColor = loadout.rearTail === 'peacock_plume' ? '#06b6d4' : '#f97316';
    const stripeColor = loadout.rearTail === 'peacock_plume' ? '#a855f7' : '#0f172a';
    for (let s = 0; s < 5; s++) {
      addBox(group, pool, pool.getPaintMat(s % 2 === 0 ? tailColor : stripeColor), 0.14 - s * 0.015, 0.14 - s * 0.015, 0.26, 0, 0.65 + s * 0.08, rearZ + 0.18 + s * 0.22, 0.25, 0, 0);
    }
  }

  if (loadout.extraHorn !== 'classic') {
    const hornMat = pool.getPaintMat(loadout.extraHorn === 'bus_airhorn' ? '#cbd5e1' : '#facc15');
    addBox(group, pool, hornMat, 0.14, 0.14, 0.45, 0.56, roofY + 0.06, -0.78);
    addBox(group, pool, hornMat, 0.22, 0.22, 0.12, 0.56, roofY + 0.06, -1.02);
  }

  if (loadout.mirror !== 'none') {
    const mirrorMat = pool.getPaintMat(loadout.mirror === 'sport_twin' ? '#ef4444' : '#e2e8f0');
    for (const sx of [-0.56, 0.56]) {
      addBox(group, pool, pool.chromeMat, 0.04, 0.22, 0.04, sx, frontHandleY + 0.1, frontHandleZ);
      addBox(group, pool, mirrorMat, 0.18, 0.12, 0.05, sx, frontHandleY + 0.22, frontHandleZ);
    }
  }

  if (loadout.flag !== 'none') {
    addBox(group, pool, pool.chromeMat, 0.03, 0.65, 0.03, -0.52, frontHandleY + 0.35, frontHandleZ - 0.15);
    addBox(group, pool, pool.getPaintMat(loadout.flag === 'victory_flag' ? '#facc15' : '#006a4e'), 0.03, 0.24, 0.38, -0.52, frontHandleY + 0.56, frontHandleZ + 0.03);
    const dot = new THREE.Mesh(pool.unitSphere, pool.getPaintMat('#f42a41'));
    dot.scale.set(0.05, 0.12, 0.12);
    dot.position.set(-0.52, frontHandleY + 0.56, frontHandleZ + 0.03);
    group.add(dot);
  }

  const dispTex = makeCanvasLabelTexture(
    loadout.display === 'hd_lcd' ? '#0369a1' : loadout.display === 'patched' ? '#334155' : '#090d16',
    loadout.display === 'hd_lcd' ? '#38bdf8' : loadout.display === 'patched' ? '#facc15' : '#64748b',
    loadout.display === 'hd_lcd' ? 'HD 100%' : loadout.display === 'patched' ? 'টেপ মারা' : 'ভাঙা!',
    undefined,
    loadout.display === 'broken'
  );
  const dispMat = new THREE.MeshBasicMaterial({ map: dispTex, side: THREE.DoubleSide });
  const dispGeo = new THREE.PlaneGeometry(0.34, 0.2);
  const dispMesh = new THREE.Mesh(dispGeo, dispMat);
  dispMesh.position.set(0, frontHandleY + 0.14, frontHandleZ + 0.05);
  dispMesh.rotation.x = -0.35;
  group.add(dispMesh);
  ownedDisposables.push(() => { dispTex.dispose(); dispMat.dispose(); dispGeo.dispose(); });

  let labelSprite: THREE.Sprite | undefined;
  if (playerName) {
    const labelTex = makeCanvasLabelTexture('#0f172a', accentHex, playerName);
    const labelMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false });
    labelSprite = new THREE.Sprite(labelMat);
    labelSprite.scale.set(2.4, 0.85, 1);
    labelSprite.position.set(0, roofY + 1.25, 0);
    group.add(labelSprite);
    ownedDisposables.push(() => { labelTex.dispose(); labelMat.dispose(); });
  }

  return {
    group, wheels, batteryGlow, vehicleType, loadoutKey: JSON.stringify(loadout), labelSprite,
    updateLights: (elapsedMs: number) => {
      const step = Math.floor(elapsedMs / 160);
      if (loadout.lights === 'biye_bari' || loadout.lights === 'rainbow') {
        ledMats.forEach((m, i) => m.color.setHex(pal[(i + step) % pal.length]));
      } else if (loadout.lights === 'lal_sobuj') {
        const swap = step % 2;
        ledMats.forEach((m, i) => m.color.setHex((i + swap) % 2 === 0 ? 0x16a34a : 0xef4444));
      }
    },
    dispose: () => ownedDisposables.forEach((fn) => fn()),
  };
}
