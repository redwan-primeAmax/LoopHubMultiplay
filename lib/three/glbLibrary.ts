import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { withBasePath } from '@/lib/basePath';

const loader = new GLTFLoader();
const templateCache = new Map<string, Promise<GLTF>>();

export function loadGlbTemplate(url: string): Promise<GLTF> {
  const resolvedUrl = withBasePath(url);
  let cached = templateCache.get(resolvedUrl);
  if (!cached) {
    cached = new Promise<GLTF>((resolve, reject) => {
      loader.load(
        resolvedUrl,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          templateCache.delete(resolvedUrl);
          reject(err);
        }
      );
    });
    templateCache.set(resolvedUrl, cached);
  }
  return cached;
}

export interface StaticGlbOptions {
  targetHeight?: number;
  targetWidth?: number;
  targetDepth?: number;
  yawOffset?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/**
 * Loads a cached static .glb model, normalizes its scale, grounds its bottom-center to y = 0,
 * and returns a ready-to-place THREE.Group.
 */
export async function instantiateStaticGlb(
  url: string,
  opts: StaticGlbOptions = {}
): Promise<THREE.Group> {
  const gltf = await loadGlbTemplate(url);
  const clone = gltf.scene.clone(true);
  const wrapper = new THREE.Group();

  // Compute raw bounding box before centering
  clone.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(clone);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  let sx = 1;
  let sy = 1;
  let sz = 1;
  if (opts.targetHeight && rawSize.y > 0.001) {
    const uniform = opts.targetHeight / rawSize.y;
    sx = uniform;
    sy = uniform;
    sz = uniform;
  }
  if (opts.targetWidth && rawSize.x > 0.001) {
    sx = opts.targetWidth / rawSize.x;
  }
  if (opts.targetDepth && rawSize.z > 0.001) {
    sz = opts.targetDepth / rawSize.z;
  }

  clone.scale.set(sx, sy, sz);
  // Pivot bottom-center at (0, 0, 0)
  clone.position.set(-rawCenter.x * sx, -rawBox.min.y * sy, -rawCenter.z * sz);

  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = opts.castShadow ?? false;
      mesh.receiveShadow = opts.receiveShadow ?? true;
    }
  });

  if (opts.yawOffset) {
    const yawGroup = new THREE.Group();
    yawGroup.rotation.y = opts.yawOffset;
    yawGroup.add(clone);
    wrapper.add(yawGroup);
  } else {
    wrapper.add(clone);
  }
  return wrapper;
}

export type AnimStateName = 'idle' | 'walk' | 'run' | 'attack' | 'jump';

export interface AnimatedGlbHandle {
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  hasClips: boolean;
  setClip: (state: AnimStateName) => void;
  update: (
    dt: number,
    speedNorm: number,
    phase: number,
    options?: {
      ridingBike?: boolean;
      aiming?: boolean;
      airborne?: boolean;
      rgbMode?: boolean;
      elapsedSec?: number;
    }
  ) => void;
  dispose: () => void;
}

interface QuaterniusBones {
  hips?: THREE.Object3D;
  torso?: THREE.Object3D;
  shoulderL?: THREE.Object3D;
  shoulderR?: THREE.Object3D;
  upperLegL?: THREE.Object3D;
  lowerLegL?: THREE.Object3D;
  upperLegR?: THREE.Object3D;
  lowerLegR?: THREE.Object3D;
  upperArmL?: THREE.Object3D;
  upperArmR?: THREE.Object3D;
  baseHipsY: number;
  qHips: THREE.Quaternion;
  qTorso: THREE.Quaternion;
  qShL: THREE.Quaternion;
  qShLInv: THREE.Quaternion;
  qShR: THREE.Quaternion;
  qShRInv: THREE.Quaternion;
  qArmL: THREE.Quaternion;
  qArmR: THREE.Quaternion;
  qLegL: THREE.Quaternion;
  qLegR: THREE.Quaternion;
  qLowLegL: THREE.Quaternion;
  qLowLegR: THREE.Quaternion;
}

function matchClip(clips: THREE.AnimationClip[], keywords: string[]): THREE.AnimationClip | null {
  for (const kw of keywords) {
    const found = clips.find((c) => c.name.toLowerCase().includes(kw));
    if (found) return found;
  }
  return null;
}

/**
 * Loads a skinned/rigged .glb model (Soldier, Quaternius heroes, T-Rex, Velociraptor, Horse, Dog, Tank)
 * using SkeletonUtils.clone so multiple instances animate independently without breaking skinning!
 */
export async function instantiateAnimatedGlb(
  url: string,
  opts: {
    targetHeight: number;
    yawOffset?: number;
    castShadow?: boolean;
  }
): Promise<AnimatedGlbHandle> {
  const gltf = await loadGlbTemplate(url);
  const cloned = cloneSkinned(gltf.scene);
  const root = new THREE.Group();

  cloned.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(cloned);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const scale = rawSize.y > 0.001 ? opts.targetHeight / rawSize.y : 1;
  cloned.scale.setScalar(scale);
  cloned.position.set(-rawCenter.x * scale, -rawBox.min.y * scale, -rawCenter.z * scale);

  const clonedMats: THREE.MeshStandardMaterial[] = [];
  cloned.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = opts.castShadow ?? false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // Prevent skinned meshes from vanishing at certain camera angles
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => {
            const cm = m.clone();
            if ((cm as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
              clonedMats.push(cm as THREE.MeshStandardMaterial);
            }
            return cm;
          });
        } else {
          const cm = mesh.material.clone();
          mesh.material = cm;
          if ((cm as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            clonedMats.push(cm as THREE.MeshStandardMaterial);
          }
        }
      }
    }
  });

  const pivot = new THREE.Group();
  if (opts.yawOffset) pivot.rotation.y = opts.yawOffset;
  pivot.add(cloned);
  root.add(pivot);

  const clips = gltf.animations || [];
  let mixer: THREE.AnimationMixer | null = null;
  const actions: Partial<Record<AnimStateName, THREE.AnimationAction>> = {};
  let activeState: AnimStateName | null = null;

  if (clips.length > 0) {
    mixer = new THREE.AnimationMixer(cloned);
    const idleClip = matchClip(clips, ['idle']) || clips[0];
    const walkClip = matchClip(clips, ['walk', 'forward']) || idleClip;
    const runClip = matchClip(clips, ['run', 'gallop', 'forward']) || walkClip;
    const attackClip = matchClip(clips, ['attack', 'bite', 'kick']) || runClip;
    const jumpClip = matchClip(clips, ['jump']) || runClip;

    if (idleClip) actions.idle = mixer.clipAction(idleClip);
    if (walkClip) actions.walk = mixer.clipAction(walkClip);
    if (runClip) actions.run = mixer.clipAction(runClip);
    if (attackClip) actions.attack = mixer.clipAction(attackClip);
    if (jumpClip) actions.jump = mixer.clipAction(jumpClip);

    if (actions.idle) {
      actions.idle.play();
      activeState = 'idle';
    }
  }

  // Capture Quaternius procedural rig bones & rest quaternions if no embedded clips exist
  // Note: Three.js GLTFLoader sanitizes node names (e.g. 'UpperArm.L' -> 'UpperArmL')
  const findBone = (rawName: string): THREE.Object3D | undefined => {
    const sanitized = THREE.PropertyBinding.sanitizeNodeName(rawName);
    const dotless = rawName.replace(/\./g, '');
    return (
      cloned.getObjectByName(rawName) ||
      cloned.getObjectByName(sanitized) ||
      cloned.getObjectByName(dotless) ||
      undefined
    );
  };

  let bones: QuaterniusBones | null = null;
  {
    const hips = findBone('Hips');
    const torso = findBone('Torso');
    const shoulderL = findBone('Shoulder.L');
    const shoulderR = findBone('Shoulder.R');
    const upperLegL = findBone('UpperLeg.L');
    const lowerLegL = findBone('LowerLeg.L');
    const upperLegR = findBone('UpperLeg.R');
    const lowerLegR = findBone('LowerLeg.R');
    const upperArmL = findBone('UpperArm.L');
    const upperArmR = findBone('UpperArm.R');
    if (upperLegL || upperArmL) {
      const qShL = shoulderL ? shoulderL.quaternion.clone() : new THREE.Quaternion();
      const qShR = shoulderR ? shoulderR.quaternion.clone() : new THREE.Quaternion();
      bones = {
        hips,
        torso,
        shoulderL,
        shoulderR,
        upperLegL,
        lowerLegL,
        upperLegR,
        lowerLegR,
        upperArmL,
        upperArmR,
        baseHipsY: hips ? hips.position.y : 0,
        qHips: hips ? hips.quaternion.clone() : new THREE.Quaternion(),
        qTorso: torso ? torso.quaternion.clone() : new THREE.Quaternion(),
        qShL,
        qShLInv: qShL.clone().invert(),
        qShR,
        qShRInv: qShR.clone().invert(),
        qArmL: upperArmL ? upperArmL.quaternion.clone() : new THREE.Quaternion(),
        qArmR: upperArmR ? upperArmR.quaternion.clone() : new THREE.Quaternion(),
        qLegL: upperLegL ? upperLegL.quaternion.clone() : new THREE.Quaternion(),
        qLegR: upperLegR ? upperLegR.quaternion.clone() : new THREE.Quaternion(),
        qLowLegL: lowerLegL ? lowerLegL.quaternion.clone() : new THREE.Quaternion(),
        qLowLegR: lowerLegR ? lowerLegR.quaternion.clone() : new THREE.Quaternion(),
      };
    }
  }

  const setClip = (state: AnimStateName) => {
    if (!mixer || activeState === state) return;
    const nextAction = actions[state] || actions.idle;
    const prevAction = activeState ? actions[activeState] : undefined;
    if (nextAction && nextAction !== prevAction) {
      nextAction.reset().fadeIn(0.16).play();
      if (prevAction) prevAction.fadeOut(0.16);
      activeState = state;
    }
  };

  const tmpColor = new THREE.Color();
  const tmpEuler = new THREE.Euler();
  const tmpDelta = new THREE.Quaternion();
  const tmpConj = new THREE.Quaternion();
  const tmpAxisX = new THREE.Vector3(1, 0, 0);

  const poseArmInChest = (
    arm: THREE.Object3D | undefined,
    qSh: THREE.Quaternion,
    qShInv: THREE.Quaternion,
    qBase: THREE.Quaternion,
    rx: number,
    ry: number,
    rz: number
  ) => {
    if (!arm) return;
    tmpEuler.set(rx, ry, rz, 'XYZ');
    tmpDelta.setFromEuler(tmpEuler);
    arm.quaternion.copy(qShInv).multiply(tmpDelta).multiply(qSh).multiply(qBase);
  };

  const poseLegAndKnee = (
    upper: THREE.Object3D | undefined,
    lower: THREE.Object3D | undefined,
    qLegBase: THREE.Quaternion,
    qLowBase: THREE.Quaternion,
    hipForwardRad: number,
    kneeBendRad: number
  ) => {
    if (!upper) return;
    tmpDelta.setFromAxisAngle(tmpAxisX, -hipForwardRad);
    upper.quaternion.copy(tmpDelta).multiply(qLegBase);
    if (lower) {
      tmpConj.copy(upper.quaternion).invert();
      tmpDelta.setFromAxisAngle(tmpAxisX, kneeBendRad);
      lower.quaternion.copy(tmpConj).multiply(tmpDelta).multiply(upper.quaternion).multiply(qLowBase);
    }
  };

  const update: AnimatedGlbHandle['update'] = (dt, speedNorm, phase, options) => {
    if (options?.ridingBike && bones) {
      if (bones.hips) bones.hips.position.y = bones.baseHipsY - 0.0028;
      if (bones.torso) {
        tmpDelta.setFromAxisAngle(tmpAxisX, 0.28);
        bones.torso.quaternion.copy(tmpDelta).multiply(bones.qTorso);
      }
      poseLegAndKnee(bones.upperLegL, bones.lowerLegL, bones.qLegL, bones.qLowLegL, 1.25, 1.45);
      poseLegAndKnee(bones.upperLegR, bones.lowerLegR, bones.qLegR, bones.qLowLegR, 1.25, 1.45);
      poseArmInChest(bones.upperArmL, bones.qShL, bones.qShLInv, bones.qArmL, 0, -1.18, -0.35);
      poseArmInChest(bones.upperArmR, bones.qShR, bones.qShRInv, bones.qArmR, 0, 1.18, 0.35);
    } else if (mixer) {
      if (options?.ridingBike) {
        setClip('idle');
      } else if (options?.airborne && actions.jump) {
        setClip('jump');
      } else if (speedNorm > 0.58) {
        setClip('run');
      } else if (speedNorm > 0.08) {
        setClip('walk');
      } else {
        setClip('idle');
      }
      mixer.update(dt);
    } else if (bones) {
      // Exact quaternion-conjugated Chest/Hips space posing for rigged Quaternius heroes
      if (options?.ridingBike) {
        if (bones.hips) bones.hips.position.y = bones.baseHipsY - 0.0012;
        if (bones.torso) {
          tmpDelta.setFromAxisAngle(tmpAxisX, 0.22);
          bones.torso.quaternion.copy(tmpDelta).multiply(bones.qTorso);
        }
        poseLegAndKnee(bones.upperLegL, bones.lowerLegL, bones.qLegL, bones.qLowLegL, 1.15, 1.35);
        poseLegAndKnee(bones.upperLegR, bones.lowerLegR, bones.qLegR, bones.qLowLegR, 1.15, 1.35);
        poseArmInChest(bones.upperArmL, bones.qShL, bones.qShLInv, bones.qArmL, 0, -1.12, -0.38);
        poseArmInChest(bones.upperArmR, bones.qShR, bones.qShRInv, bones.qArmR, 0, 1.12, 0.38);
      } else if (options?.airborne) {
        if (bones.hips) bones.hips.position.y = bones.baseHipsY;
        if (bones.torso) {
          tmpDelta.setFromAxisAngle(tmpAxisX, 0.14);
          bones.torso.quaternion.copy(tmpDelta).multiply(bones.qTorso);
        }
        poseLegAndKnee(bones.upperLegL, bones.lowerLegL, bones.qLegL, bones.qLowLegL, 0.55, 0.85);
        poseLegAndKnee(bones.upperLegR, bones.lowerLegR, bones.qLegR, bones.qLowLegR, -0.25, 0.45);
        poseArmInChest(bones.upperArmL, bones.qShL, bones.qShLInv, bones.qArmL, 0, -0.45, -0.85);
        poseArmInChest(bones.upperArmR, bones.qShR, bones.qShRInv, bones.qArmR, 0, 0.45, 0.85);
      } else {
        const amp = Math.min(1, speedNorm);
        const legSwing = Math.sin(phase) * 0.72 * amp;
        const armSwing = Math.sin(phase) * 0.62 * amp;
        const bob = Math.abs(Math.sin(phase)) * 0.00045 * amp;
        if (bones.hips) bones.hips.position.y = bones.baseHipsY + bob;
        if (bones.torso) {
          tmpDelta.setFromAxisAngle(tmpAxisX, 0.12 * amp);
          bones.torso.quaternion.copy(tmpDelta).multiply(bones.qTorso);
        }
        poseLegAndKnee(
          bones.upperLegL,
          bones.lowerLegL,
          bones.qLegL,
          bones.qLowLegL,
          legSwing,
          Math.max(0.06, -legSwing * 0.85 + 0.25 * amp)
        );
        poseLegAndKnee(
          bones.upperLegR,
          bones.lowerLegR,
          bones.qLegR,
          bones.qLowLegR,
          -legSwing,
          Math.max(0.06, legSwing * 0.85 + 0.25 * amp)
        );
        poseArmInChest(bones.upperArmL, bones.qShL, bones.qShLInv, bones.qArmL, -armSwing, 0, -1.32);
        poseArmInChest(
          bones.upperArmR,
          bones.qShR,
          bones.qShRInv,
          bones.qArmR,
          options?.aiming ? 0 : armSwing,
          options?.aiming ? 1.42 : 0,
          options?.aiming ? 0.08 : 1.32
        );
      }
    }

    // Optional Iconic Indian Bikes 3D RGB Glowing Outfit!
    if (options?.rgbMode) {
      const hue = ((options.elapsedSec ?? 0) * 0.45) % 1;
      tmpColor.setHSL(hue, 0.9, 0.48);
      for (const m of clonedMats) {
        m.emissive.copy(tmpColor);
        m.emissiveIntensity = 0.42;
      }
    } else if (clonedMats.length > 0 && clonedMats[0].emissiveIntensity > 0) {
      for (const m of clonedMats) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  };

  const dispose = () => {
    mixer?.stopAllAction();
    for (const m of clonedMats) m.dispose();
  };

  return {
    root,
    model: cloned,
    mixer,
    hasClips: clips.length > 0,
    setClip,
    update,
    dispose,
  };
}
