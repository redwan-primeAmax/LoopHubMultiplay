'use client';

import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';

let bvhPatched = false;

export function ensureBvhRaycastPatch(): void {
  if (bvhPatched) return;
  bvhPatched = true;
  (THREE.BufferGeometry.prototype as unknown as { computeBoundsTree: typeof computeBoundsTree }).computeBoundsTree =
    computeBoundsTree;
  (THREE.BufferGeometry.prototype as unknown as { disposeBoundsTree: typeof disposeBoundsTree }).disposeBoundsTree =
    disposeBoundsTree;
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
}

export function accelerateMeshBvh(root: THREE.Object3D): () => void {
  ensureBvhRaycastPatch();
  const geometries: Array<THREE.BufferGeometry & { disposeBoundsTree?: () => void; computeBoundsTree?: () => void }> = [];

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const geo = mesh.geometry as THREE.BufferGeometry & {
        boundsTree?: unknown;
        computeBoundsTree?: () => void;
        disposeBoundsTree?: () => void;
      };
      if (!geo.boundsTree && geo.computeBoundsTree) {
        geo.computeBoundsTree();
        geometries.push(geo);
      }
    }
  });

  return () => {
    for (const geo of geometries) {
      geo.disposeBoundsTree?.();
    }
  };
}

export async function createLazyPhysicsWorld(gravityY = -18.0) {
  if (typeof window === 'undefined') return null;
  const RAPIER = await import('@dimforge/rapier3d-compat');
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: gravityY, z: 0 });
  return { RAPIER, world };
}
