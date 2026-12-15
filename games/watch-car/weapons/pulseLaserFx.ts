import * as THREE from 'three';

export interface PulseLaserBoltInput {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: number;
  isHeavy: boolean;
}

interface PooledBoltSlot {
  root: THREE.Group;
  sheathMat: THREE.MeshBasicMaterial;
  flareGroup: THREE.Group;
  flareMat: THREE.MeshBasicMaterial;
  phase: number;
}

const DEFAULT_CYAN = 0x38bdf8;
const INNER_RADIUS = 0.11;
const INNER_LENGTH = 2.2;
const SHEATH_RADIUS = 0.28;
const SHEATH_LENGTH = 2.6;

/**
 * Builds a crisp 2-blade anime cross-flare diamond geometry in the XY plane
 * so bolts have a bright energy glint without requiring external textures.
 */
function createCrossFlareGeometry(span: number, thickness: number): THREE.BufferGeometry {
  const h = span * 0.5;
  const t = thickness * 0.5;
  const positions = new Float32Array([
    // Horizontal diamond blade (2 triangles)
    -h, 0, 0,   0, -t, 0,   h, 0, 0,
    -h, 0, 0,   h,  0, 0,   0, t, 0,
    // Vertical diamond blade (2 triangles)
     0, -h, 0,  t,  0, 0,   0, h, 0,
     0, -h, 0,  0,  h, 0,  -t, 0, 0,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export class PulseLaserFx {
  private readonly slots: PooledBoltSlot[] = [];
  private readonly lookTarget = new THREE.Vector3();
  private elapsed = 0;

  constructor(
    scene: THREE.Scene,
    maxBolts: number,
    disposables: Array<{ dispose: () => void }>
  ) {
    const count = Math.max(0, Math.floor(maxBolts));

    // Blazing white-hot inner plasma needle (radius 0.11, total length 2.2m)
    const innerGeo = new THREE.CapsuleGeometry(
      INNER_RADIUS,
      Math.max(0.01, INNER_LENGTH - INNER_RADIUS * 2),
      4,
      8
    );
    innerGeo.rotateX(Math.PI / 2);

    // Glowing electric-cyan outer energy sheath (radius 0.28, total length 2.6m)
    const sheathGeo = new THREE.CapsuleGeometry(
      SHEATH_RADIUS,
      Math.max(0.01, SHEATH_LENGTH - SHEATH_RADIUS * 2),
      4,
      10
    );
    sheathGeo.rotateX(Math.PI / 2);

    // Small anime cross-flare halo near the bolt nose
    const flareGeo = createCrossFlareGeometry(1.05, 0.18);
    const flareCoreGeo = createCrossFlareGeometry(0.62, 0.12);

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    disposables.push(innerGeo, sheathGeo, flareGeo, flareCoreGeo, innerMat);

    for (let i = 0; i < count; i++) {
      const root = new THREE.Group();
      root.visible = false;

      const innerMesh = new THREE.Mesh(innerGeo, innerMat);
      innerMesh.renderOrder = 3;

      const sheathMat = new THREE.MeshBasicMaterial({
        color: DEFAULT_CYAN,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const sheathMesh = new THREE.Mesh(sheathGeo, sheathMat);
      sheathMesh.renderOrder = 2;

      const flareMat = new THREE.MeshBasicMaterial({
        color: DEFAULT_CYAN,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const flareGroup = new THREE.Group();
      flareGroup.position.set(0, 0, 0.55);

      const outerFlare = new THREE.Mesh(flareGeo, flareMat);
      const innerFlare = new THREE.Mesh(flareCoreGeo, innerMat);
      innerFlare.rotation.z = Math.PI / 4;
      outerFlare.renderOrder = 4;
      innerFlare.renderOrder = 5;
      flareGroup.add(outerFlare, innerFlare);

      root.add(sheathMesh, innerMesh, flareGroup);
      scene.add(root);

      disposables.push(sheathMat, flareMat);
      this.slots.push({
        root,
        sheathMat,
        flareGroup,
        flareMat,
        phase: i * 1.37,
      });
    }
  }

  public syncBolts(bolts: Array<PulseLaserBoltInput>, dt: number): void {
    this.elapsed += Number.isFinite(dt) && dt > 0 ? dt : 0;
    const slotCount = this.slots.length;
    const inputCount = bolts.length;

    for (let i = 0; i < slotCount; i++) {
      const slot = this.slots[i];
      const bolt = i < inputCount ? bolts[i] : undefined;

      if (!bolt || !bolt.active) {
        slot.root.visible = false;
        continue;
      }

      slot.root.visible = true;
      slot.root.position.set(bolt.x, bolt.y, bolt.z);

      const speedSq = bolt.vx * bolt.vx + bolt.vy * bolt.vy + bolt.vz * bolt.vz;
      if (speedSq > 1e-6) {
        this.lookTarget.set(bolt.x + bolt.vx, bolt.y + bolt.vy, bolt.z + bolt.vz);
        slot.root.lookAt(this.lookTarget);
      }

      const boltColor = bolt.color || DEFAULT_CYAN;
      slot.sheathMat.color.setHex(boltColor);
      slot.flareMat.color.setHex(boltColor);

      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 26 + slot.phase);
      if (bolt.isHeavy) {
        slot.root.scale.set(1.42, 1.42, 1.32);
        slot.sheathMat.opacity = 0.64 + pulse * 0.22;
        slot.flareMat.opacity = 0.78 + pulse * 0.2;
        slot.flareGroup.scale.setScalar(1.18 + pulse * 0.16);
      } else {
        slot.root.scale.set(1, 1, 1);
        slot.sheathMat.opacity = 0.5 + pulse * 0.22;
        slot.flareMat.opacity = 0.66 + pulse * 0.22;
        slot.flareGroup.scale.setScalar(0.92 + pulse * 0.14);
      }

      slot.flareGroup.rotation.z = this.elapsed * 7.5 + slot.phase;
    }
  }
}
