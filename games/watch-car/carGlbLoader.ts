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
        const mat = new THREE.MeshPhongMaterial({
          color: origMat?.color ?? fallbackColor,
          emissive: origMat?.emissive ?? 0x000000,
          map,
          vertexColors: hasVertexColors,
          specular: 0xe0f2fe,
          shininess: 110,
        });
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
      const mat = new THREE.MeshPhongMaterial({
        color: hasVertexColors ? 0xffffff : tintColor,
        emissive: emissiveColor,
        emissiveIntensity,
        map,
        vertexColors: hasVertexColors,
        specular: 0xf1f5f9,
        shininess: 95,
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
  options?: {
    anchorBottom?: boolean;
    rotation?: [number, number, number];
    position?: [number, number, number];
    onAttached?: (instance: THREE.Group) => void;
  }
): void {
  void loadWeaponGlbTemplate(weaponFileName, targetMaxSize, options?.anchorBottom ?? false).then((template) => {
    if (!template) return;
    const instance = cloneWeaponWithCartoonMaterial(
      template,
      tintColor,
      emissiveColor,
      emissiveIntensity,
      disposables
    );
    if (options?.rotation) {
      instance.rotation.set(options.rotation[0], options.rotation[1], options.rotation[2]);
    }
    if (options?.position) {
      instance.position.set(options.position[0], options.position[1], options.position[2]);
    }
    targetGroup.add(instance);
    options?.onAttached?.(instance);
  });
}
