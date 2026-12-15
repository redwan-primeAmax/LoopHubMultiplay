import * as THREE from 'three';

export interface ElectricOrbInput {
  active: boolean; x: number; y: number; z: number; color: number;
}

interface OrbSlot {
  group: THREE.Group; core: THREE.Mesh; cage: THREE.Mesh; halo: THREE.Mesh;
  cageMat: THREE.MeshBasicMaterial; haloMat: THREE.MeshBasicMaterial; phase: number;
}

interface EmpDomeSlot {
  active: boolean; age: number; x: number; y: number; z: number;
  group: THREE.Group; wire: THREE.Mesh; rings: THREE.Mesh[];
  shellMat: THREE.MeshBasicMaterial; wireMat: THREE.MeshBasicMaterial;
  ringMats: THREE.MeshBasicMaterial[];
}

const MAX_DOMES = 6, EMP_DURATION = 0.42, EMP_R_START = 0.8, EMP_R_END = 4.6;
const ARCS_PER_ORB = 4, ARC_STEPS = 4, DOME_ARCS = 4;

const fxMat = (color: number, opacity: number, wireframe = false, doubleSide = false) =>
  new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, wireframe,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });

export class ElectricPulseBombFx {
  private readonly orbs: OrbSlot[] = [];
  private readonly domes: EmpDomeSlot[] = [];
  private readonly arcPositions: Float32Array;
  private readonly arcGeo: THREE.BufferGeometry;
  private readonly maxSegs: number;
  private segCursor = 0;
  private elapsed = 0;
  private flickerAccum = 0;
  private seed = 9187;

  constructor(scene: THREE.Scene, maxOrbs: number, disposables: Array<{ dispose: () => void }>) {
    const coreGeo = new THREE.SphereGeometry(0.38, 12, 10);
    const cageGeo = new THREE.IcosahedronGeometry(0.72, 1);
    const haloGeo = new THREE.SphereGeometry(0.95, 14, 10);
    const coreMat = fxMat(0xffffff, 0.98);
    const domeGeo = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const domeWireGeo = new THREE.SphereGeometry(1.015, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const ringGeo = new THREE.TorusGeometry(1, 0.032, 6, 28);
    ringGeo.rotateX(Math.PI / 2);
    disposables.push(coreGeo, cageGeo, haloGeo, coreMat, domeGeo, domeWireGeo, ringGeo);

    for (let i = 0; i < maxOrbs; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const core = new THREE.Mesh(coreGeo, coreMat);
      const cageMat = fxMat(0x38bdf8, 0.92, true);
      const cage = new THREE.Mesh(cageGeo, cageMat);
      const haloMat = fxMat(0x22d3ee, 0.36, false, true);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      group.add(core, cage, halo);
      scene.add(group);
      disposables.push(cageMat, haloMat);
      this.orbs.push({ group, core, cage, cageMat, halo, haloMat, phase: i * 1.73 });
    }

    const ringHeights = [0.04, 0.36, 0.7], ringRadii = [1.0, 0.93, 0.71];
    for (let i = 0; i < MAX_DOMES; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const shellMat = fxMat(0x38bdf8, 0, false, true);
      const wireMat = fxMat(0xe0f7ff, 0, true);
      const wire = new THREE.Mesh(domeWireGeo, wireMat);
      group.add(new THREE.Mesh(domeGeo, shellMat), wire);
      disposables.push(shellMat, wireMat);
      const rings: THREE.Mesh[] = [], ringMats: THREE.MeshBasicMaterial[] = [];
      for (let r = 0; r < ringHeights.length; r++) {
        const rm = fxMat(r === 0 ? 0xffffff : 0x7dd3fc, 0);
        const ring = new THREE.Mesh(ringGeo, rm);
        ring.position.y = ringHeights[r];
        ring.scale.setScalar(ringRadii[r]);
        group.add(ring);
        rings.push(ring);
        ringMats.push(rm);
        disposables.push(rm);
      }
      scene.add(group);
      this.domes.push({ active: false, age: 0, x: 0, y: 0, z: 0, group, shellMat, wire, wireMat, rings, ringMats });
    }

    this.maxSegs = Math.max(1, maxOrbs) * ARCS_PER_ORB * ARC_STEPS + MAX_DOMES * DOME_ARCS * ARC_STEPS;
    this.arcPositions = new Float32Array(this.maxSegs * 6);
    this.arcGeo = new THREE.BufferGeometry();
    this.arcGeo.setAttribute('position', new THREE.BufferAttribute(this.arcPositions, 3));
    const arcMat = new THREE.LineBasicMaterial({
      color: 0xe0f7ff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const arcLines = new THREE.LineSegments(this.arcGeo, arcMat);
    arcLines.frustumCulled = false;
    scene.add(arcLines);
    disposables.push(this.arcGeo, arcMat);
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return (this.seed & 0xffff) / 0xffff - 0.5;
  }

  private addBolt(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, jitter: number): void {
    let px = x0, py = y0, pz = z0;
    for (let s = 1; s <= ARC_STEPS; s++) {
      const t = s / ARC_STEPS, amp = Math.sin(t * Math.PI) * jitter * 2;
      const nx = x0 + (x1 - x0) * t + this.rand() * amp;
      const ny = y0 + (y1 - y0) * t + this.rand() * amp;
      const nz = z0 + (z1 - z0) * t + this.rand() * amp;
      if (this.segCursor < this.maxSegs) {
        const o = this.segCursor * 6;
        this.arcPositions[o] = px; this.arcPositions[o + 1] = py; this.arcPositions[o + 2] = pz;
        this.arcPositions[o + 3] = nx; this.arcPositions[o + 4] = ny; this.arcPositions[o + 5] = nz;
        this.segCursor++;
      }
      px = nx; py = ny; pz = nz;
    }
  }

  public spawnEmpDome(x: number, y: number, z: number, color: number): void {
    const slot = this.domes.find((d) => !d.active) ?? this.domes.reduce((a, b) => (b.age > a.age ? b : a));
    slot.active = true; slot.age = 0; slot.x = x; slot.y = y; slot.z = z;
    slot.group.position.set(x, y, z);
    slot.group.scale.setScalar(EMP_R_START);
    slot.group.visible = true;
    slot.shellMat.color.setHex(color);
    slot.wireMat.color.setHex(0xe0f7ff).lerp(slot.shellMat.color, 0.35);
    slot.ringMats[0].color.setHex(0xffffff);
    slot.ringMats[1].color.setHex(color);
    slot.ringMats[2].color.setHex(0x7dd3fc);
  }

  public syncOrbs(orbs: ElectricOrbInput[], dt: number): void {
    this.elapsed += dt;
    this.flickerAccum += dt;
    if (this.flickerAccum >= 0.03) {
      this.flickerAccum = 0;
      this.seed = ((Math.random() * 0xffffffff) >>> 0) || 4219;
    }
    this.segCursor = 0;

    for (let i = 0; i < this.orbs.length; i++) {
      const slot = this.orbs[i], st = orbs[i];
      if (!st || !st.active) { slot.group.visible = false; continue; }
      slot.group.visible = true;
      slot.group.position.set(st.x, st.y, st.z);
      slot.cageMat.color.setHex(st.color || 0x38bdf8);
      slot.haloMat.color.setHex(st.color || 0x22d3ee);
      const t = this.elapsed + slot.phase;
      slot.cage.rotation.set(t * 4.6, t * 6.2, t * 3.1);
      slot.core.scale.setScalar(0.92 + Math.sin(t * 24) * 0.14);
      slot.halo.scale.setScalar(0.92 + Math.sin(t * 15) * 0.16);
      slot.haloMat.opacity = 0.28 + Math.sin(t * 18) * 0.12;
      for (let a = 0; a < ARCS_PER_ORB; a++) {
        const a0 = this.rand() * Math.PI * 2, e0 = this.rand() * Math.PI;
        const a1 = a0 + 1.1 + this.rand() * 1.4, e1 = e0 + this.rand() * 1.1;
        const r0 = 0.42 + Math.abs(this.rand()) * 0.32, r1 = 0.85 + Math.abs(this.rand()) * 0.35;
        this.addBolt(
          st.x + Math.cos(a0) * Math.cos(e0) * r0, st.y + Math.sin(e0) * r0, st.z + Math.sin(a0) * Math.cos(e0) * r0,
          st.x + Math.cos(a1) * Math.cos(e1) * r1, st.y + Math.sin(e1) * r1, st.z + Math.sin(a1) * Math.cos(e1) * r1, 0.22
        );
      }
    }

    for (const d of this.domes) {
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= EMP_DURATION) { d.active = false; d.group.visible = false; continue; }
      const p = d.age / EMP_DURATION, ease = 1 - Math.pow(1 - p, 2.2), fade = 1 - p;
      const radius = EMP_R_START + (EMP_R_END - EMP_R_START) * ease;
      const crackle = 0.72 + Math.abs(this.rand()) * 0.56;
      d.group.scale.setScalar(radius);
      d.wire.rotation.y += dt * 4.5;
      d.shellMat.opacity = fade * 0.34;
      d.wireMat.opacity = fade * 0.85 * crackle;
      for (let r = 0; r < d.rings.length; r++) {
        d.rings[r].rotation.y += dt * (r % 2 === 0 ? 6.5 : -7.5);
        d.rings[r].rotation.z = r === 0 ? 0 : Math.sin(this.elapsed * 22 + r * 2) * 0.18;
        d.ringMats[r].opacity = fade * (r === 0 ? 0.95 : 0.82) * crackle;
      }
      for (let a = 0; a < DOME_ARCS; a++) {
        const a0 = this.rand() * Math.PI * 2, a1 = a0 + 0.7 + this.rand() * 0.9;
        const h0 = 0.08 + Math.abs(this.rand()) * 1.4, h1 = 0.1 + Math.abs(this.rand()) * 1.4;
        const r0 = Math.sqrt(Math.max(0.05, 1 - h0 * h0)) * radius;
        const r1 = Math.sqrt(Math.max(0.05, 1 - h1 * h1)) * radius;
        this.addBolt(
          d.x + Math.cos(a0) * r0, d.y + Math.min(0.95, h0) * radius, d.z + Math.sin(a0) * r0,
          d.x + Math.cos(a1) * r1, d.y + Math.min(0.95, h1) * radius, d.z + Math.sin(a1) * r1, 0.26 * (0.5 + ease)
        );
      }
    }
    this.arcGeo.setDrawRange(0, this.segCursor * 2);
    (this.arcGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
