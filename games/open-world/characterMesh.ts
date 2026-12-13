import * as THREE from 'three';
import type { CharacterProfile } from '@/lib/character/characterProfile';
import { OutfitId, WeaponId } from './types';

export interface ProceduralCharacterHandle {
  root: THREE.Group;
  setOutfit: (outfitId: OutfitId) => void;
  setWeapon: (weapon: WeaponId) => void;
  applyProfile: (profile?: CharacterProfile) => void;
  update: (
    dt: number,
    speedNorm: number,
    stride: number,
    opts?: {
      ridingBike?: boolean;
      seatedCar?: boolean;
      seatIsDriver?: boolean;
      airborne?: boolean;
      aiming?: boolean;
      punching?: boolean;
      rgbMode?: boolean;
      elapsedSec?: number;
    }
  ) => void;
  dispose: () => void;
}

const OUTFIT_COLORS: Record<
  OutfitId,
  { jacket: number; pants: number; accent: number; skin: number }
> = {
  casual: { jacket: 0x0f172a, pants: 0x1e3a8a, accent: 0xf59e0b, skin: 0xd99b66 },
  suit: { jacket: 0x1e293b, pants: 0x0f172a, accent: 0xe11d48, skin: 0xd99b66 },
  swat: { jacket: 0x1e293b, pants: 0x334155, accent: 0x38bdf8, skin: 0xd99b66 },
  punk: { jacket: 0x991b1b, pants: 0x18181b, accent: 0xfacc15, skin: 0xd99b66 },
  soldier: { jacket: 0x3f6212, pants: 0x365314, accent: 0x84cc16, skin: 0xd99b66 },
  rgb: { jacket: 0x06b6d4, pants: 0x1e1b4b, accent: 0xf43f5e, skin: 0xd99b66 },
};

/**
 * Ultra-fast, articulated Three.js 3D Character rig (zero .glb clone stalls).
 * Supports unified custom CharacterProfile across every game.
 * Faces -Z by default to match OpenWorld player heading rotY.
 */
export function createProceduralHeroCharacter(
  initialOutfit: OutfitId = 'casual',
  isNpc = false,
  initialProfile?: CharacterProfile
): ProceduralCharacterHandle {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const palette = OUTFIT_COLORS[initialOutfit] || OUTFIT_COLORS.casual;
  const jacketMat = new THREE.MeshStandardMaterial({
    color: palette.jacket,
    roughness: 0.52,
    metalness: 0.16,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: palette.pants,
    roughness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    roughness: 0.35,
    metalness: 0.3,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: palette.skin,
    roughness: 0.65,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.72,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.15,
    metalness: 0.85,
  });
  const neonVisorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.75,
  });
  const gunMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.75,
  });

  // Hips / Waist
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.24), pantsMat);
  hips.position.y = 0.86;
  bodyRoot.add(hips);

  // Torso Jacket + Shirt Accent + Optional Outfit Details
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.54, 0.26), jacketMat);
  torso.position.y = 1.22;
  bodyRoot.add(torso);

  const collarStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.28), accentMat);
  collarStripe.position.set(0, 1.23, 0);
  bodyRoot.add(collarStripe);

  const shoulderPadL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), accentMat);
  shoulderPadL.position.set(-0.28, 1.47, 0);
  shoulderPadL.visible = false;
  const shoulderPadR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), accentMat);
  shoulderPadR.position.set(0.28, 1.47, 0);
  shoulderPadR.visible = false;
  const hoodCollar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.3), jacketMat);
  hoodCollar.position.set(0, 1.5, 0.04);
  hoodCollar.visible = false;
  bodyRoot.add(shoulderPadL, shoulderPadR, hoodCollar);

  // Head + Hair/Headgear Variants + Accessories
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), skinMat);
  headGroup.add(head);

  // Hair / Hat variants
  const hairFade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.31), hairMat);
  hairFade.position.set(0, 0.13, 0.01);

  const hairSpikyGroup = new THREE.Group();
  const spikyBase = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.3), hairMat);
  spikyBase.position.set(0, 0.13, 0);
  const spike1 = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.15, 5), hairMat);
  spike1.position.set(-0.07, 0.23, -0.02);
  const spike2 = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 5), hairMat);
  spike2.position.set(0, 0.25, -0.05);
  const spike3 = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.15, 5), hairMat);
  spike3.position.set(0.07, 0.23, -0.02);
  hairSpikyGroup.add(spikyBase, spike1, spike2, spike3);
  hairSpikyGroup.visible = false;

  const capGroup = new THREE.Group();
  const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.14, 0.31), hairMat);
  capCrown.position.set(0, 0.14, 0);
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.16), accentMat);
  capBrim.position.set(0, 0.09, -0.19);
  capGroup.add(capCrown, capBrim);
  capGroup.visible = false;

  const helmetGroup = new THREE.Group();
  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.225, 14, 10), hairMat);
  helmetShell.position.set(0, 0.04, 0);
  const helmetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.43), accentMat);
  helmetStripe.position.set(0, 0.12, 0);
  const helmetGlass = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.12), visorMat);
  helmetGlass.position.set(0, 0.03, -0.17);
  helmetGroup.add(helmetShell, helmetStripe, helmetGlass);
  helmetGroup.visible = false;

  const beanieMesh = new THREE.Mesh(new THREE.SphereGeometry(0.195, 12, 8), hairMat);
  beanieMesh.scale.set(1, 0.9, 1);
  beanieMesh.position.set(0, 0.14, 0.01);
  beanieMesh.visible = false;

  const mohawkMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.34), hairMat);
  mohawkMesh.position.set(0, 0.21, 0.01);
  mohawkMesh.visible = false;

  headGroup.add(hairFade, hairSpikyGroup, capGroup, helmetGroup, beanieMesh, mohawkMesh);

  // Accessories
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.07, 0.06), visorMat);
  shades.position.set(0, 0.02, -0.14);
  shades.visible = !isNpc;

  const cyberVisor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.085, 0.08), neonVisorMat);
  cyberVisor.position.set(0, 0.03, -0.145);
  cyberVisor.visible = false;

  const bikerMask = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.13, 0.12), visorMat);
  bikerMask.position.set(0, -0.07, -0.11);
  bikerMask.visible = false;

  headGroup.add(shades, cyberVisor, bikerMask);
  bodyRoot.add(headGroup);

  // Articulated Left & Right Legs
  const legGeo = new THREE.BoxGeometry(0.17, 0.72, 0.19);
  const shoeGeo = new THREE.BoxGeometry(0.18, 0.14, 0.26);

  const legL = new THREE.Group();
  legL.position.set(-0.12, 0.82, 0);
  const legMeshL = new THREE.Mesh(legGeo, pantsMat);
  legMeshL.position.y = -0.36;
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(0, -0.74, -0.04);
  legL.add(legMeshL, shoeL);

  const legR = new THREE.Group();
  legR.position.set(0.12, 0.82, 0);
  const legMeshR = new THREE.Mesh(legGeo, pantsMat);
  legMeshR.position.y = -0.36;
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.position.set(0, -0.74, -0.04);
  legR.add(legMeshR, shoeR);

  bodyRoot.add(legL, legR);

  // Articulated Left & Right Arms + Weapon Attachments
  const armGeo = new THREE.BoxGeometry(0.14, 0.56, 0.16);
  const handGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);

  const armL = new THREE.Group();
  armL.position.set(-0.32, 1.42, 0);
  const armMeshL = new THREE.Mesh(armGeo, jacketMat);
  armMeshL.position.y = -0.26;
  const handL = new THREE.Mesh(handGeo, skinMat);
  handL.position.y = -0.56;
  armL.add(armMeshL, handL);

  const armR = new THREE.Group();
  armR.position.set(0.32, 1.42, 0);
  const armMeshR = new THREE.Mesh(armGeo, jacketMat);
  armMeshR.position.y = -0.26;
  const handR = new THREE.Mesh(handGeo, skinMat);
  handR.position.y = -0.56;
  armR.add(armMeshR, handR);

  // 3D Weapon Meshes attached to Right Hand
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.58, -0.14);
  armR.add(weaponGroup);

  const woodGunMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const darkGunSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.3,
    metalness: 0.85,
  });
  const grenadeMat = new THREE.MeshStandardMaterial({
    color: 0x365314,
    roughness: 0.45,
    metalness: 0.25,
  });

  // Pistol (slide + grip)
  const pistolGroup = new THREE.Group();
  const pistolSlide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.26), darkGunSteelMat);
  const pistolGrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 0.08), woodGunMat);
  pistolGrip.position.set(0, -0.07, 0.08);
  pistolGrip.rotation.x = 0.2;
  pistolGroup.add(pistolSlide, pistolGrip);
  pistolGroup.visible = false;

  // Detailed Iconic AK-47 Rifle (Wood Stock, Receiver, Pistol Grip, Curved Banana Mag, Handguard, Gas Tube, Barrel, Front Sight)
  const akGroup = new THREE.Group();
  const akReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.11, 0.34), darkGunSteelMat);
  const akStock = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.125, 0.26), woodGunMat);
  akStock.position.set(0, -0.025, 0.27);
  akStock.rotation.x = 0.14;
  const akGrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.075), woodGunMat);
  akGrip.position.set(0, -0.1, 0.09);
  akGrip.rotation.x = 0.28;
  // Curved banana magazine (2-segment curved steel clip)
  const akMagTop = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.13, 0.085), darkGunSteelMat);
  akMagTop.position.set(0, -0.11, -0.06);
  akMagTop.rotation.x = -0.18;
  const akMagBot = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.12, 0.08), darkGunSteelMat);
  akMagBot.position.set(0, -0.21, -0.095);
  akMagBot.rotation.x = -0.45;
  // Wooden front handguard + upper gas tube
  const akHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.09, 0.24), woodGunMat);
  akHandguard.position.set(0, 0.005, -0.27);
  const akGasTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6).rotateX(Math.PI / 2),
    darkGunSteelMat
  );
  akGasTube.position.set(0, 0.06, -0.27);
  // Long steel barrel + front sight post + muzzle brake
  const akBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.019, 0.34, 8).rotateX(Math.PI / 2),
    darkGunSteelMat
  );
  akBarrel.position.set(0, 0.022, -0.49);
  const akSight = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.065, 0.03), darkGunSteelMat);
  akSight.position.set(0, 0.065, -0.58);
  akGroup.add(
    akReceiver,
    akStock,
    akGrip,
    akMagTop,
    akMagBot,
    akHandguard,
    akGasTube,
    akBarrel,
    akSight
  );
  akGroup.visible = false;

  const rpgMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.08, 0.92, 8).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.45 })
  );
  rpgMesh.visible = false;

  const grenadeHandGroup = new THREE.Group();
  const gBody = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), grenadeMat);
  const gPin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.04), gunMetalMat);
  gPin.position.y = 0.09;
  grenadeHandGroup.add(gBody, gPin);
  grenadeHandGroup.visible = false;

  weaponGroup.add(pistolGroup, akGroup, rpgMesh, grenadeHandGroup);
  bodyRoot.add(armL, armR);

  let activeProfile: CharacterProfile | undefined = initialProfile;

  const applyProfile = (profile?: CharacterProfile) => {
    activeProfile = profile;
    if (!profile) return;

    skinMat.color.set(profile.skinTone);
    hairMat.color.set(profile.hairColor);
    jacketMat.color.set(profile.shirtColor);
    pantsMat.color.set(profile.pantsColor);
    accentMat.color.set(profile.accentColor);

    if (profile.outfitStyle === 'neon') {
      jacketMat.emissive.set(profile.shirtColor);
      jacketMat.emissiveIntensity = 0.24;
      accentMat.emissive.set(profile.accentColor);
      accentMat.emissiveIntensity = 0.45;
    } else {
      jacketMat.emissive.setHex(0x000000);
      jacketMat.emissiveIntensity = 0;
      accentMat.emissive.setHex(0x000000);
      accentMat.emissiveIntensity = 0;
    }

    shoulderPadL.visible = profile.outfitStyle === 'racer' || profile.outfitStyle === 'tactical';
    shoulderPadR.visible = shoulderPadL.visible;
    hoodCollar.visible = profile.outfitStyle === 'hoodie';

    hairFade.visible = profile.hairStyle === 'fade';
    hairSpikyGroup.visible = profile.hairStyle === 'spiky';
    capGroup.visible = profile.hairStyle === 'cap';
    helmetGroup.visible = profile.hairStyle === 'helmet';
    beanieMesh.visible = profile.hairStyle === 'beanie';
    mohawkMesh.visible = profile.hairStyle === 'mohawk';

    const showAcc = profile.hairStyle !== 'helmet';
    shades.visible = showAcc && profile.accessory === 'shades';
    cyberVisor.visible = showAcc && profile.accessory === 'visor';
    bikerMask.visible = showAcc && profile.accessory === 'mask';
  };

  if (initialProfile) {
    applyProfile(initialProfile);
  }

  const setOutfit = (outfitId: OutfitId) => {
    if (outfitId === 'casual' && activeProfile) {
      applyProfile(activeProfile);
      return;
    }
    const pal = OUTFIT_COLORS[outfitId] || OUTFIT_COLORS.casual;
    jacketMat.color.setHex(pal.jacket);
    pantsMat.color.setHex(pal.pants);
    accentMat.color.setHex(pal.accent);
  };

  const setWeapon = (weapon: WeaponId) => {
    pistolGroup.visible = weapon === 'pistol';
    akGroup.visible = weapon === 'ak47';
    rpgMesh.visible = weapon === 'rpg';
    grenadeHandGroup.visible = weapon === 'grenade';
  };

  let smoothAim = 0;
  let smoothPunch = 0;

  const update = (
    dt: number,
    speedNorm: number,
    stride: number,
    opts?: {
      ridingBike?: boolean;
      seatedCar?: boolean;
      seatIsDriver?: boolean;
      airborne?: boolean;
      aiming?: boolean;
      punching?: boolean;
      rgbMode?: boolean;
      elapsedSec?: number;
    }
  ) => {
    if (opts?.rgbMode) {
      const hue = ((opts.elapsedSec || 0) * 0.45) % 1;
      jacketMat.color.setHSL(hue, 0.85, 0.48);
    }

    if (opts?.ridingBike) {
      bodyRoot.position.y = -0.56;
      bodyRoot.rotation.x = opts.seatIsDriver === false ? -0.14 : -0.24;
      legL.rotation.set(0.95, 0, -0.2);
      legR.rotation.set(0.95, 0, 0.2);
      armL.rotation.x = opts.seatIsDriver === false ? 0.72 : 1.05;
      armR.rotation.x = opts.seatIsDriver === false ? 0.72 : 1.05;
      return;
    }

    if (opts?.seatedCar) {
      bodyRoot.position.y = -0.68;
      bodyRoot.rotation.x = 0.04;
      legL.rotation.set(1.42, 0, 0);
      legR.rotation.set(1.42, 0, 0);
      armL.rotation.x = opts.seatIsDriver ? 1.15 : 0.48;
      armR.rotation.x = opts.seatIsDriver ? 1.15 : 0.48;
      return;
    }

    bodyRoot.rotation.x = 0;
    legL.rotation.z = 0;
    legR.rotation.z = 0;
    const isMoving = speedNorm > 0.06;
    const swing = isMoving ? Math.sin(stride) * 0.72 * Math.min(1, speedNorm) : 0;
    const bob = isMoving
      ? Math.abs(Math.cos(stride)) * 0.06 * Math.min(1, speedNorm)
      : Math.sin(stride * 0.35) * 0.015;
    bodyRoot.position.y = bob;

    if (opts?.airborne) {
      legL.rotation.x = 0.35;
      legR.rotation.x = -0.35;
      armL.rotation.x = -0.6;
      armR.rotation.x = -0.6;
    } else {
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -swing * 0.8;
      smoothAim += ((opts?.aiming ? 1 : 0) - smoothAim) * Math.min(1, dt * 14);
      smoothPunch += ((opts?.punching ? 1 : 0) - smoothPunch) * Math.min(1, dt * 24);
      const baseArmR = THREE.MathUtils.lerp(swing * 0.8, 1.48, smoothAim);
      armR.rotation.x = THREE.MathUtils.lerp(baseArmR, 1.85, smoothPunch);
      bodyRoot.rotation.y = smoothPunch * 0.25;
    }
  };

  const dispose = () => {
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.geometry.dispose();
      }
    });
    jacketMat.dispose();
    pantsMat.dispose();
    accentMat.dispose();
    skinMat.dispose();
    hairMat.dispose();
    shoeMat.dispose();
    visorMat.dispose();
    neonVisorMat.dispose();
    gunMetalMat.dispose();
    woodGunMat.dispose();
    darkGunSteelMat.dispose();
    grenadeMat.dispose();
  };

  return {
    root,
    setOutfit,
    setWeapon,
    applyProfile,
    update,
    dispose,
  };
}
