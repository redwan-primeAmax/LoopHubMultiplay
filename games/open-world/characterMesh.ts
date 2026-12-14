import * as THREE from 'three';
import type { CharacterProfile } from '@/lib/character/characterProfile';
import { OutfitId, PlayerScaleMode, WeaponId } from './types';

export interface ProceduralCharacterHandle {
  root: THREE.Group;
  setOutfit: (outfitId: OutfitId) => void;
  setWeapon: (weapon: WeaponId) => void;
  setScaleMode: (scaleMode: PlayerScaleMode) => void;
  applyProfile: (profile?: CharacterProfile) => void;
  update: (
    dt: number,
    speedNorm: number,
    stride: number,
    opts?: {
      ridingBike?: boolean;
      ridingCreature?: boolean;
      seatedCar?: boolean;
      seatIsDriver?: boolean;
      airborne?: boolean;
      aiming?: boolean;
      punching?: boolean;
      dancing?: boolean;
      ragdoll?: boolean;
      rgbMode?: boolean;
      elapsedSec?: number;
    }
  ) => void;
  dispose: () => void;
}

const OUTFIT_COLORS: Record<
  OutfitId,
  { jacket: number; pants: number; accent: number; skin: number; sleeveless?: boolean; emissive?: boolean }
> = {
  casual: { jacket: 0x0f172a, pants: 0x1e3a8a, accent: 0xf59e0b, skin: 0xd99b66 },
  tattoo002: { jacket: 0xd99b66, pants: 0x111827, accent: 0x0f172a, skin: 0xd99b66, sleeveless: true },
  police: { jacket: 0x1d4ed8, pants: 0x1e293b, accent: 0xfacc15, skin: 0xd99b66 },
  army: { jacket: 0x3f6212, pants: 0x365314, accent: 0xa3e635, skin: 0xd99b66 },
  stunt: { jacket: 0xdc2626, pants: 0x18181b, accent: 0xf8fafc, skin: 0xd99b66 },
  cyber: { jacket: 0x0f172a, pants: 0x1e1b4b, accent: 0x22d3ee, skin: 0xd99b66, emissive: true },
  suit: { jacket: 0x1e293b, pants: 0x0f172a, accent: 0xe11d48, skin: 0xd99b66 },
  swat: { jacket: 0x1e293b, pants: 0x334155, accent: 0x38bdf8, skin: 0xd99b66 },
  punk: { jacket: 0x991b1b, pants: 0x18181b, accent: 0xfacc15, skin: 0xd99b66 },
  soldier: { jacket: 0x3f6212, pants: 0x365314, accent: 0x84cc16, skin: 0xd99b66 },
  rgb: { jacket: 0x06b6d4, pants: 0x1e1b4b, accent: 0xf43f5e, skin: 0xd99b66, emissive: true },
};

/**
 * Ultra-fast, articulated Three.js 3D Character rig (zero .glb clone stalls).
 * Supports all IBD3D outfits (including Tattoo 002, Police, Army, Stunt, Cyber),
 * all 8 IBD3D weapons (incl. Shotgun, Sniper, Minigun, Sticky Bomb), scales, dance & ragdoll.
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
  const tattooMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });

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

  // Tattoo chest/shoulder tribal markings for Tattoo 002 skin
  const tattooChest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.275), tattooMat);
  tattooChest.position.set(0, 1.28, -0.005);
  tattooChest.visible = false;
  bodyRoot.add(tattooChest);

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

  // Articulated Left & Right Legs (Thigh + Knee/Shin + Shoe)
  const thighGeo = new THREE.BoxGeometry(0.17, 0.38, 0.19);
  const shinGeo = new THREE.BoxGeometry(0.155, 0.36, 0.175);
  const shoeGeo = new THREE.BoxGeometry(0.18, 0.13, 0.26);

  const legL = new THREE.Group();
  legL.position.set(-0.12, 0.82, 0);
  const thighMeshL = new THREE.Mesh(thighGeo, pantsMat);
  thighMeshL.position.y = -0.19;
  const shinL = new THREE.Group();
  shinL.position.set(0, -0.36, 0);
  const shinMeshL = new THREE.Mesh(shinGeo, pantsMat);
  shinMeshL.position.y = -0.18;
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(0, -0.38, -0.04);
  shinL.add(shinMeshL, shoeL);
  legL.add(thighMeshL, shinL);

  const legR = new THREE.Group();
  legR.position.set(0.12, 0.82, 0);
  const thighMeshR = new THREE.Mesh(thighGeo, pantsMat);
  thighMeshR.position.y = -0.19;
  const shinR = new THREE.Group();
  shinR.position.set(0, -0.36, 0);
  const shinMeshR = new THREE.Mesh(shinGeo, pantsMat);
  shinMeshR.position.y = -0.18;
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.position.set(0, -0.38, -0.04);
  shinR.add(shinMeshR, shoeR);
  legR.add(thighMeshR, shinR);

  bodyRoot.add(legL, legR);

  // Articulated Left & Right Arms (UpperArm + Elbow/Forearm + Hand + Weapon)
  const upperArmGeo = new THREE.BoxGeometry(0.14, 0.29, 0.16);
  const forearmGeo = new THREE.BoxGeometry(0.125, 0.27, 0.145);
  const handGeo = new THREE.BoxGeometry(0.115, 0.115, 0.115);

  const armL = new THREE.Group();
  armL.position.set(-0.32, 1.42, 0);
  const upperArmL = new THREE.Mesh(upperArmGeo, jacketMat);
  upperArmL.position.y = -0.145;
  const forearmL = new THREE.Group();
  forearmL.position.set(0, -0.28, 0);
  const forearmMeshL = new THREE.Mesh(forearmGeo, jacketMat);
  forearmMeshL.position.y = -0.135;
  const handL = new THREE.Mesh(handGeo, skinMat);
  handL.position.y = -0.28;
  const armTatL = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.22, 0.168), tattooMat);
  armTatL.position.y = -0.14;
  armTatL.visible = false;
  forearmL.add(forearmMeshL, handL);
  armL.add(upperArmL, forearmL, armTatL);

  const armR = new THREE.Group();
  armR.position.set(0.32, 1.42, 0);
  const upperArmR = new THREE.Mesh(upperArmGeo, jacketMat);
  upperArmR.position.y = -0.145;
  const forearmR = new THREE.Group();
  forearmR.position.set(0, -0.28, 0);
  const forearmMeshR = new THREE.Mesh(forearmGeo, jacketMat);
  forearmMeshR.position.y = -0.135;
  const handR = new THREE.Mesh(handGeo, skinMat);
  handR.position.y = -0.28;
  const armTatR = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.22, 0.168), tattooMat);
  armTatR.position.y = -0.14;
  armTatR.visible = false;
  forearmR.add(forearmMeshR, handR);
  armR.add(upperArmR, forearmR, armTatR);

  // 3D Weapon Meshes attached to Right Forearm/Hand
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.30, -0.14);
  forearmR.add(weaponGroup);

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
  const stickyLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  // 1. Pistol
  const pistolGroup = new THREE.Group();
  const pistolSlide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.26), darkGunSteelMat);
  const pistolGrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.13, 0.08), woodGunMat);
  pistolGrip.position.set(0, -0.07, 0.08);
  pistolGrip.rotation.x = 0.2;
  pistolGroup.add(pistolSlide, pistolGrip);
  pistolGroup.visible = false;

  // 2. Shotgun (pump-action)
  const shotgunGroup = new THREE.Group();
  const sgBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.42), darkGunSteelMat);
  const sgStock = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.12, 0.24), woodGunMat);
  sgStock.position.set(0, -0.04, 0.26);
  sgStock.rotation.x = 0.18;
  const sgBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.46, 8).rotateX(Math.PI / 2),
    darkGunSteelMat
  );
  sgBarrel.position.set(0, 0.02, -0.35);
  const sgPump = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.2), woodGunMat);
  sgPump.position.set(0, -0.025, -0.26);
  shotgunGroup.add(sgBody, sgStock, sgBarrel, sgPump);
  shotgunGroup.visible = false;

  // 3. AK-47 Rifle
  const akGroup = new THREE.Group();
  const akReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.11, 0.34), darkGunSteelMat);
  const akStock = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.125, 0.26), woodGunMat);
  akStock.position.set(0, -0.025, 0.27);
  akStock.rotation.x = 0.14;
  const akGrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.075), woodGunMat);
  akGrip.position.set(0, -0.1, 0.09);
  akGrip.rotation.x = 0.28;
  const akMagTop = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.13, 0.085), darkGunSteelMat);
  akMagTop.position.set(0, -0.11, -0.06);
  akMagTop.rotation.x = -0.18;
  const akMagBot = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.12, 0.08), darkGunSteelMat);
  akMagBot.position.set(0, -0.21, -0.095);
  akMagBot.rotation.x = -0.45;
  const akHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.09, 0.24), woodGunMat);
  akHandguard.position.set(0, 0.005, -0.27);
  const akGasTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6).rotateX(Math.PI / 2),
    darkGunSteelMat
  );
  akGasTube.position.set(0, 0.06, -0.27);
  const akBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.019, 0.34, 8).rotateX(Math.PI / 2),
    darkGunSteelMat
  );
  akBarrel.position.set(0, 0.022, -0.49);
  const akSight = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.065, 0.03), darkGunSteelMat);
  akSight.position.set(0, 0.065, -0.58);
  akGroup.add(akReceiver, akStock, akGrip, akMagTop, akMagBot, akHandguard, akGasTube, akBarrel, akSight);
  akGroup.visible = false;

  // 4. Sniper Rifle (long fluted barrel + optic scope)
  const sniperGroup = new THREE.Group();
  const snBody = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.1, 0.44), darkGunSteelMat);
  const snBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.018, 0.68, 8).rotateX(Math.PI / 2),
    darkGunSteelMat
  );
  snBarrel.position.set(0, 0.02, -0.52);
  const snScope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.032, 0.32, 8).rotateX(Math.PI / 2),
    gunMetalMat
  );
  snScope.position.set(0, 0.095, -0.05);
  const snStock = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.12, 0.3), darkGunSteelMat);
  snStock.position.set(0, -0.02, 0.3);
  sniperGroup.add(snBody, snBarrel, snScope, snStock);
  sniperGroup.visible = false;

  // 5. Minigun (rotary multi-barrel + drum)
  const minigunGroup = new THREE.Group();
  const mgDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.28, 10).rotateX(Math.PI / 2),
    darkGunSteelMat
  );
  mgDrum.position.set(0, -0.04, 0.04);
  const mgBarrels = new THREE.Group();
  mgBarrels.position.set(0, -0.02, -0.38);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.62, 6).rotateX(Math.PI / 2),
      gunMetalMat
    );
    b.position.set(Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0);
    mgBarrels.add(b);
  }
  minigunGroup.add(mgDrum, mgBarrels);
  minigunGroup.visible = false;

  // 6. RPG / Bazooka
  const rpgMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.08, 0.92, 8).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.45 })
  );
  rpgMesh.visible = false;

  // 7. Sticky Bomb C4 pack
  const stickyGroup = new THREE.Group();
  const c4Block = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.22), darkGunSteelMat);
  const c4Led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.05), stickyLedMat);
  c4Led.position.set(0, 0.04, -0.04);
  stickyGroup.add(c4Block, c4Led);
  stickyGroup.visible = false;

  // 8. Frag Grenade
  const grenadeHandGroup = new THREE.Group();
  const gBody = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), grenadeMat);
  const gPin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.04), gunMetalMat);
  gPin.position.y = 0.09;
  grenadeHandGroup.add(gBody, gPin);
  grenadeHandGroup.visible = false;

  weaponGroup.add(
    pistolGroup,
    shotgunGroup,
    akGroup,
    sniperGroup,
    minigunGroup,
    rpgMesh,
    stickyGroup,
    grenadeHandGroup
  );
  bodyRoot.add(armL, armR);

  let activeProfile: CharacterProfile | undefined = initialProfile;
  let currentOutfit: OutfitId = initialOutfit;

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
    tattooChest.visible = false;
    armTatL.visible = false;
    armTatR.visible = false;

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
    currentOutfit = outfitId;
    if (outfitId === 'casual' && activeProfile) {
      applyProfile(activeProfile);
      return;
    }
    const pal = OUTFIT_COLORS[outfitId] || OUTFIT_COLORS.casual;
    jacketMat.color.setHex(pal.jacket);
    pantsMat.color.setHex(pal.pants);
    accentMat.color.setHex(pal.accent);

    if (pal.emissive) {
      jacketMat.emissive.setHex(pal.jacket);
      jacketMat.emissiveIntensity = 0.28;
      accentMat.emissive.setHex(pal.accent);
      accentMat.emissiveIntensity = 0.55;
    } else {
      jacketMat.emissive.setHex(0x000000);
      jacketMat.emissiveIntensity = 0;
      accentMat.emissive.setHex(0x000000);
      accentMat.emissiveIntensity = 0;
    }

    const isTattoo = outfitId === 'tattoo002';
    tattooChest.visible = isTattoo;
    armTatL.visible = isTattoo;
    armTatR.visible = isTattoo;
    shoulderPadL.visible = outfitId === 'stunt' || outfitId === 'swat' || outfitId === 'army';
    shoulderPadR.visible = shoulderPadL.visible;
    capGroup.visible = outfitId === 'police' || activeProfile?.hairStyle === 'cap';
    if (outfitId === 'police') {
      hairFade.visible = false;
      helmetGroup.visible = false;
    }
    cyberVisor.visible = outfitId === 'cyber';
  };

  const setWeapon = (weapon: WeaponId) => {
    pistolGroup.visible = weapon === 'pistol';
    shotgunGroup.visible = weapon === 'shotgun';
    akGroup.visible = weapon === 'ak47';
    sniperGroup.visible = weapon === 'sniper';
    minigunGroup.visible = weapon === 'minigun';
    rpgMesh.visible = weapon === 'rpg';
    stickyGroup.visible = weapon === 'stickybomb';
    grenadeHandGroup.visible = weapon === 'grenade';
  };

  const setScaleMode = (scaleMode: PlayerScaleMode) => {
    const f = scaleMode === 'small' ? 0.56 : scaleMode === 'giant' ? 2.05 : 1.0;
    root.scale.setScalar(f);
  };

  let smoothAim = 0;
  let smoothPunch = 0;

  const update = (
    dt: number,
    speedNorm: number,
    stride: number,
    opts?: {
      ridingBike?: boolean;
      ridingCreature?: boolean;
      seatedCar?: boolean;
      seatIsDriver?: boolean;
      airborne?: boolean;
      aiming?: boolean;
      punching?: boolean;
      dancing?: boolean;
      ragdoll?: boolean;
      rgbMode?: boolean;
      elapsedSec?: number;
    }
  ) => {
    const t = opts?.elapsedSec || 0;
    if (opts?.rgbMode || currentOutfit === 'rgb') {
      const hue = (t * 0.45) % 1;
      jacketMat.color.setHSL(hue, 0.85, 0.48);
    }
    if (stickyGroup.visible) {
      stickyLedMat.color.setHex(Math.floor(t * 4) % 2 === 0 ? 0xef4444 : 0x450a0a);
    }
    if (minigunGroup.visible && opts?.aiming) {
      mgBarrels.rotation.z += dt * 18;
    }

    if (opts?.ragdoll) {
      bodyRoot.position.y = 0.52;
      bodyRoot.rotation.set(Math.PI / 2, 0, Math.sin(t * 14) * 0.35);
      legL.rotation.set(0.4, 0, -0.35);
      legR.rotation.set(-0.35, 0, 0.35);
      shinL.rotation.x = -0.5;
      shinR.rotation.x = -0.3;
      armL.rotation.set(-0.8, 0, -0.6);
      armR.rotation.set(0.6, 0, 0.6);
      forearmL.rotation.x = 0.4;
      forearmR.rotation.x = 0.4;
      return;
    }
    bodyRoot.rotation.z = 0;

    if (opts?.ridingBike) {
      bodyRoot.position.y = -0.54;
      bodyRoot.rotation.x = opts.seatIsDriver === false ? -0.14 : -0.22;
      bodyRoot.rotation.y = 0;
      legL.rotation.set(0.88, 0, -0.24);
      legR.rotation.set(0.88, 0, 0.24);
      shinL.rotation.x = -1.12;
      shinR.rotation.x = -1.12;
      armL.rotation.set(opts.seatIsDriver === false ? 0.55 : 0.82, 0, -0.08);
      armR.rotation.set(opts.seatIsDriver === false ? 0.55 : 0.82, 0, 0.08);
      forearmL.rotation.x = 0.36;
      forearmR.rotation.x = 0.36;
      return;
    }

    if (opts?.ridingCreature) {
      bodyRoot.position.y = -0.52;
      bodyRoot.rotation.x = -0.12;
      bodyRoot.rotation.y = 0;
      legL.rotation.set(0.72, 0, -0.45);
      legR.rotation.set(0.72, 0, 0.45);
      shinL.rotation.x = -0.85;
      shinR.rotation.x = -0.85;
      armL.rotation.set(0.75, 0, -0.1);
      armR.rotation.set(0.75, 0, 0.1);
      forearmL.rotation.x = 0.38;
      forearmR.rotation.x = 0.38;
      return;
    }

    if (opts?.seatedCar) {
      bodyRoot.position.y = -0.66;
      bodyRoot.rotation.x = 0.04;
      bodyRoot.rotation.y = 0;
      legL.rotation.set(1.38, 0, -0.06);
      legR.rotation.set(1.38, 0, 0.06);
      shinL.rotation.x = -1.35;
      shinR.rotation.x = -1.35;
      armL.rotation.set(opts.seatIsDriver ? 0.85 : 0.35, 0, -0.08);
      armR.rotation.set(opts.seatIsDriver ? 0.85 : 0.35, 0, 0.08);
      forearmL.rotation.x = opts.seatIsDriver ? 0.42 : 0.25;
      forearmR.rotation.x = opts.seatIsDriver ? 0.42 : 0.25;
      return;
    }

    if (opts?.dancing) {
      const beat = t * 9.5;
      bodyRoot.position.y = Math.abs(Math.sin(beat)) * 0.14;
      bodyRoot.rotation.x = Math.sin(beat * 0.5) * 0.12;
      bodyRoot.rotation.y = Math.sin(beat * 0.5) * 0.45;
      legL.rotation.set(Math.sin(beat) * 0.45, 0, -0.15);
      legR.rotation.set(-Math.sin(beat) * 0.45, 0, 0.15);
      shinL.rotation.x = -0.35 - Math.abs(Math.sin(beat)) * 0.35;
      shinR.rotation.x = -0.35 - Math.abs(Math.cos(beat)) * 0.35;
      armL.rotation.set(-Math.PI * 0.55 + Math.sin(beat * 2) * 0.55, 0, -0.45);
      armR.rotation.set(-Math.PI * 0.55 - Math.sin(beat * 2) * 0.55, 0, 0.45);
      forearmL.rotation.x = 0.65;
      forearmR.rotation.x = 0.65;
      return;
    }

    const isMoving = speedNorm > 0.06;
    const clampedSpd = Math.min(1, speedNorm);
    const swing = isMoving ? Math.sin(stride) * 0.78 * clampedSpd : 0;
    const breath = Math.sin(t * 2.4);
    const bob = isMoving
      ? Math.abs(Math.cos(stride)) * 0.065 * clampedSpd
      : breath * 0.012;
    bodyRoot.position.y = bob;
    bodyRoot.rotation.x = isMoving ? -0.07 * clampedSpd : 0;

    if (opts?.airborne) {
      legL.rotation.x = 0.42;
      legR.rotation.x = -0.25;
      shinL.rotation.x = -0.68;
      shinR.rotation.x = -0.45;
      armL.rotation.set(-0.55, 0, -0.25);
      armR.rotation.set(-0.55, 0, 0.25);
      forearmL.rotation.x = 0.55;
      forearmR.rotation.x = 0.55;
      bodyRoot.rotation.y = 0;
    } else if (isMoving) {
      legL.rotation.set(swing, 0, -0.03);
      legR.rotation.set(-swing, 0, 0.03);
      shinL.rotation.x = -Math.max(0, -swing) * 0.85 - 0.12;
      shinR.rotation.x = -Math.max(0, swing) * 0.85 - 0.12;

      armL.rotation.set(-swing * 0.88, 0, -0.07);
      forearmL.rotation.x = 0.42 + Math.max(0, -swing) * 0.55;

      smoothAim += ((opts?.aiming ? 1 : 0) - smoothAim) * Math.min(1, dt * 14);
      smoothPunch += ((opts?.punching ? 1 : 0) - smoothPunch) * Math.min(1, dt * 24);
      const baseArmR = THREE.MathUtils.lerp(swing * 0.88, 1.32, smoothAim);
      armR.rotation.set(THREE.MathUtils.lerp(baseArmR, 1.65, smoothPunch), 0, 0.07);
      forearmR.rotation.x = THREE.MathUtils.lerp(0.42 + Math.max(0, swing) * 0.55, 0.22, Math.max(smoothAim, smoothPunch));
      bodyRoot.rotation.y = smoothPunch * 0.25;
    } else {
      // Natural athletic idle stance with bent elbows (never stiff straight arms)
      legL.rotation.set(0.03, 0, -0.04);
      legR.rotation.set(-0.03, 0, 0.04);
      shinL.rotation.x = -0.06;
      shinR.rotation.x = -0.04;

      armL.rotation.set(0.08 + breath * 0.025, 0, -0.08);
      forearmL.rotation.x = 0.32 + breath * 0.03;

      smoothAim += ((opts?.aiming ? 1 : 0) - smoothAim) * Math.min(1, dt * 14);
      smoothPunch += ((opts?.punching ? 1 : 0) - smoothPunch) * Math.min(1, dt * 24);
      const idleArmR = THREE.MathUtils.lerp(0.08 - breath * 0.025, 1.32, smoothAim);
      armR.rotation.set(THREE.MathUtils.lerp(idleArmR, 1.65, smoothPunch), 0, 0.08);
      forearmR.rotation.x = THREE.MathUtils.lerp(0.32 - breath * 0.03, 0.22, Math.max(smoothAim, smoothPunch));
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
    tattooMat.dispose();
    stickyLedMat.dispose();
  };

  return {
    root,
    setOutfit,
    setWeapon,
    setScaleMode,
    applyProfile,
    update,
    dispose,
  };
}
