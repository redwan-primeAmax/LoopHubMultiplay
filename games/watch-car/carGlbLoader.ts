import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WatchCarId } from './types';

const CAR_GLB_FILES: Partial<Record<WatchCarId, string>> = {
  bluewill: 'bluewill.glb',
};

const templateCache = new Map<WatchCarId, Promise<THREE.Group | null>>();
const weaponTemplateCache = new Map<string, Promise<THREE.Group | null>>();
let sharedLoader: GLTFLoader | null = null;

function getGlbUrl(fileName: string): string {
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
  return `${basePath}/models/watch-car/${fileName}`;
}

function getSharedLoader(): GLTFLoader {
  if (!sharedLoader) sharedLoader = new GLTFLoader();
  return sharedLoader;
}

function loadCarTemplate(carId: WatchCarId): Promise<THREE.Group | null> {
  const cached = templateCache.get(carId);
  if (cached) return cached;

  const fileName = CAR_GLB_FILES[carId];
  if (!fileName) return Promise.resolve(null);

  const loader = getSharedLoader();

  const promise = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      getGlbUrl(fileName),
      (gltf) => {
        const root = gltf.scene || gltf.scenes[0];
        if (!root) {
          resolve(null);
          return;
        }
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const targetLength = 3.78;
        const scale = size.z > 0.001 ? targetLength / size.z : 1.88;
        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -box.min.y * scale + 0.015, -center.z * scale);

        const container = new THREE.Group();
        container.userData.animations = gltf.animations || [];
        container.add(root);
        resolve(container);
      },
      undefined,
      () => resolve(null)
    );
  });

  templateCache.set(carId, promise);
  return promise;
}

export function attachGlbCarModel(
  carId: WatchCarId,
  bodyGroup: THREE.Group,
  fallbackColor: number,
  disposables: Array<{ dispose: () => void }>,
  isDisposed: () => boolean,
  onAttached: () => void
): void {
  if (!CAR_GLB_FILES[carId]) return;

  void loadCarTemplate(carId).then((template) => {
    if (!template || isDisposed()) return;

    const instance = template.clone(true);
    instance.userData.animations = template.userData.animations || [];
    instance.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !mesh.geometry.getAttribute('normal')) {
          mesh.geometry.computeVertexNormals();
        }
        const origMat = mesh.material as THREE.MeshStandardMaterial | undefined;
        const map = origMat?.map ?? null;
        if (map) {
          map.colorSpace = THREE.SRGBColorSpace;
          map.anisotropy = 4;
          map.needsUpdate = true;
        }
        const hasVertexColors = !map && Boolean(mesh.geometry?.getAttribute('color'));
        const nameLower = `${mesh.name} ${origMat?.name ?? ''}`.toLowerCase();
        const isTireOrRubber = nameLower.includes('tire') || nameLower.includes('tyre') || nameLower.includes('rubber');
        const isGlass = nameLower.includes('glass') || nameLower.includes('window') || nameLower.includes('windshield');
        const isGlow = nameLower.includes('glow') || nameLower.includes('emissive') || nameLower.includes('neon') || nameLower.includes('light');

        let mat: THREE.Material;
        if (isTireOrRubber) {
          mat = new THREE.MeshStandardMaterial({
            color: origMat?.color ?? 0x0f172a,
            map,
            vertexColors: hasVertexColors,
            roughness: 0.85,
            metalness: 0.08,
          });
        } else if (isGlass) {
          mat = new THREE.MeshPhysicalMaterial({
            color: origMat?.color ?? 0x0a2548,
            map,
            roughness: 0.06,
            metalness: 0.15,
            clearcoat: 1.0,
            clearcoatRoughness: 0.04,
            envMapIntensity: 1.6,
          });
        } else if (isGlow) {
          mat = new THREE.MeshStandardMaterial({
            color: origMat?.color ?? 0x38bdf8,
            emissive: origMat?.emissive ?? origMat?.color ?? 0x38bdf8,
            emissiveIntensity: Math.max(1.2, origMat?.emissiveIntensity ?? 1.2),
            roughness: 0.2,
            metalness: 0.1,
          });
        } else {
          mat = new THREE.MeshPhysicalMaterial({
            color: origMat?.color ?? fallbackColor,
            emissive: origMat?.emissive ?? 0x000000,
            emissiveIntensity: origMat?.emissiveIntensity ?? 0,
            map,
            vertexColors: hasVertexColors,
            metalness: 0.36,
            roughness: 0.2,
            clearcoat: 1.0,
            clearcoatRoughness: 0.08,
            envMapIntensity: 1.35,
          });
        }
        mesh.material = mat;
        disposables.push(mat);
      }
    });

    bodyGroup.add(instance);
    onAttached();
  });
}

export function loadWeaponGlbTemplate(
  weaponFileName: string,
  targetMaxSize: number,
  anchorBottom = false
): Promise<THREE.Group | null> {
  const key = `${weaponFileName}:${targetMaxSize}:${anchorBottom ? 1 : 0}`;
  const cached = weaponTemplateCache.get(key);
  if (cached) return cached;

  const loader = getSharedLoader();
  const promise = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      getGlbUrl(`weapons/${weaponFileName}`),
      (gltf) => {
        const root = gltf.scene || gltf.scenes[0];
        if (!root) {
          resolve(null);
          return;
        }
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = targetMaxSize / maxDim;
        root.scale.setScalar(scale);
        const yOffset = anchorBottom ? -box.min.y * scale : -center.y * scale;
        root.position.set(-center.x * scale, yOffset, -center.z * scale);

        const container = new THREE.Group();
        container.userData.animations = gltf.animations || [];
        container.add(root);
        resolve(container);
      },
      undefined,
      () => resolve(null)
    );
  });

  weaponTemplateCache.set(key, promise);
  return promise;
}

export function cloneWeaponWithCartoonMaterial(
  template: THREE.Group,
  tintColor: number,
  emissiveColor: number,
  emissiveIntensity: number,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const instance = template.clone(true);
  instance.userData.animations = template.userData.animations || [];
  instance.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !mesh.geometry.getAttribute('normal')) {
        mesh.geometry.computeVertexNormals();
      }
      const origMat = mesh.material as THREE.MeshStandardMaterial | undefined;
      const map = origMat?.map ?? null;
      if (map) {
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 4;
        map.needsUpdate = true;
      }
      const hasVertexColors = !map && Boolean(mesh.geometry?.getAttribute('color'));
      const mat = new THREE.MeshStandardMaterial({
        color: hasVertexColors ? 0xffffff : tintColor,
        emissive: emissiveColor,
        emissiveIntensity: Math.max(emissiveIntensity, 0.25),
        map,
        vertexColors: hasVertexColors,
        metalness: 0.62,
        roughness: 0.24,
        envMapIntensity: 1.25,
      });
      mesh.material = mat;
      disposables.push(mat);
    }
  });
  return instance;
}

export function attachWeaponGlbModel(
  weaponFileName: string,
  targetGroup: THREE.Group,
  targetMaxSize: number,
  tintColor: number,
  emissiveColor: number,
  emissiveIntensity: number,
  disposables: Array<{ dispose: () => void }>,
  opts?: {
    anchorBottom?: boolean;
    position?: [number, number, number];
    rotation?: [number, number, number];
    onAttached?: (instance: THREE.Group) => void;
  }
): void {
  void loadWeaponGlbTemplate(weaponFileName, targetMaxSize, opts?.anchorBottom ?? false).then((template) => {
    if (!template) return;
    const instance = cloneWeaponWithCartoonMaterial(
      template,
      tintColor,
      emissiveColor,
      emissiveIntensity,
      disposables
    );
    if (opts?.position) instance.position.set(...opts.position);
    if (opts?.rotation) instance.rotation.set(...opts.rotation);
    targetGroup.add(instance);
    opts?.onAttached?.(instance);
  });
}
