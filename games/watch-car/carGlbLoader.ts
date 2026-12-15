import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WatchCarId } from './types';

const CAR_GLB_FILES: Partial<Record<WatchCarId, string>> = {
  bluewill: 'bluewill.glb',
};

const templateCache = new Map<WatchCarId, Promise<THREE.Group | null>>();
let sharedLoader: GLTFLoader | null = null;

function getGlbUrl(fileName: string): string {
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
  return `${basePath}/models/watch-car/${fileName}`;
}

function loadCarTemplate(carId: WatchCarId): Promise<THREE.Group | null> {
  const cached = templateCache.get(carId);
  if (cached) return cached;

  const fileName = CAR_GLB_FILES[carId];
  if (!fileName) return Promise.resolve(null);

  if (!sharedLoader) sharedLoader = new GLTFLoader();
  const loader = sharedLoader;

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
