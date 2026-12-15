import * as THREE from 'three';

const BEAM_LEN = 38;
const BEAM_OX = 0.38;
const BEAM_DURATION = 0.48;
const SHOCK_COUNT = 6;
const SHOCK_SPACING = 5.5;
const MAX_SEGMENTS = 180;
const REGEN_INTERVAL = 0.03;

interface ShockNode {
  group: THREE.Group;
  coneMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  baseZ: number;
}

export class RailgunBeamFx {
  private readonly beamGroup = new THREE.Group();
  private readonly coreMat: THREE.MeshBasicMaterial;
  private readonly sheathMat: THREE.MeshBasicMaterial;
  private readonly flareMat: THREE.MeshBasicMaterial;
  private readonly coreMeshes: THREE.Mesh[] = [];
  private readonly sheathMeshes: THREE.Mesh[] = [];
  private readonly flareMesh: THREE.Mesh;
  private readonly shocks: ShockNode[] = [];
  private readonly corePos = new Float32Array(MAX_SEGMENTS * 6);
  private readonly glowPos = new Float32Array(MAX_SEGMENTS * 6);
  private readonly coreGeo = new THREE.BufferGeometry();
  private readonly glowGeo = new THREE.BufferGeometry();
  private readonly glowMat: THREE.LineBasicMaterial;
  private readonly beam = { x: 0, y: 1.84, z: 0, h: 0, t: 0 };
  private coreCursor = 0;
  private glowCursor = 0;
  private flickerAccum = 0;
  private seed = 1337;
  private rng = 1337;

  constructor(scene: THREE.Scene, disposables: Array<{ dispose: () => void }>) {
    const addBlend = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    const coreGeo = new THREE.CylinderGeometry(0.22, 0.22, BEAM_LEN, 12).rotateX(Math.PI / 2);
    const sheathGeo = new THREE.CylinderGeometry(0.56, 0.56, BEAM_LEN, 14, 1, true).rotateX(Math.PI / 2);
    const flareGeo = new THREE.SphereGeometry(0.95, 14, 12);

    this.coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, opacity: 0.98, ...addBlend });
    this.sheathMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, opacity: 0.62, side: THREE.DoubleSide, ...addBlend });
    this.flareMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, opacity: 0.95, ...addBlend });
    disposables.push(coreGeo, sheathGeo, flareGeo, this.coreMat, this.sheathMat, this.flareMat);

    for (const ox of [-BEAM_OX, BEAM_OX]) {
      const core = new THREE.Mesh(coreGeo, this.coreMat);
      const sheath = new THREE.Mesh(sheathGeo, this.sheathMat);
      core.position.set(ox, 0, BEAM_LEN * 0.5);
      sheath.position.set(ox, 0, BEAM_LEN * 0.5);
      this.beamGroup.add(sheath, core);
      this.coreMeshes.push(core);
      this.sheathMeshes.push(sheath);
    }

    this.flareMesh = new THREE.Mesh(flareGeo, this.flareMat);
    this.flareMesh.position.set(0, 0, 0.35);
    this.beamGroup.add(this.flareMesh);

    const coneGeo = new THREE.ConeGeometry(1.18, 1.55, 18, 1, true).rotateX(-Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.84, 0.085, 8, 22);
    disposables.push(coneGeo, ringGeo);

    for (let i = 0; i < SHOCK_COUNT; i++) {
      const baseZ = (i + 1) * SHOCK_SPACING;
      const coneMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, opacity: 0.52, side: THREE.DoubleSide, ...addBlend });
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, opacity: 0.88, ...addBlend });
      disposables.push(coneMat, ringMat);
      const group = new THREE.Group();
      group.position.set(0, 0, baseZ);
      group.add(new THREE.Mesh(coneGeo, coneMat), new THREE.Mesh(ringGeo, ringMat));
      this.beamGroup.add(group);
      this.shocks.push({ group, coneMat, ringMat, baseZ });
    }

    this.beamGroup.visible = false;
    scene.add(this.beamGroup);

    this.coreGeo.setAttribute('position', new THREE.BufferAttribute(this.corePos, 3));
    this.glowGeo.setAttribute('position', new THREE.BufferAttribute(this.glowPos, 3));
    const lineCoreMat = new THREE.LineBasicMaterial({ color: 0xffffff, opacity: 0.98, ...addBlend });
    this.glowMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, opacity: 0.85, ...addBlend });
    const coreLines = new THREE.LineSegments(this.coreGeo, lineCoreMat);
    const glowLines = new THREE.LineSegments(this.glowGeo, this.glowMat);
    coreLines.frustumCulled = glowLines.frustumCulled = false;
    scene.add(glowLines, coreLines);
    disposables.push(this.coreGeo, lineCoreMat, this.glowGeo, this.glowMat);
  }

  private rand(): number {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    return (this.rng & 0xffff) / 0xffff - 0.5;
  }

  private pushSeg(ax: number, ay: number, az: number, bx: number, by: number, bz: number, glowOnly = false): void {
    if (!glowOnly && this.coreCursor < MAX_SEGMENTS) {
      const o = this.coreCursor++ * 6;
      this.corePos[o] = ax; this.corePos[o + 1] = ay; this.corePos[o + 2] = az;
      this.corePos[o + 3] = bx; this.corePos[o + 4] = by; this.corePos[o + 5] = bz;
    }
    if (this.glowCursor < MAX_SEGMENTS) {
      const o = this.glowCursor++ * 6, off = glowOnly ? 0 : 0.032;
      this.glowPos[o] = ax + off; this.glowPos[o + 1] = ay + off; this.glowPos[o + 2] = az;
      this.glowPos[o + 3] = bx + off; this.glowPos[o + 4] = by + off; this.glowPos[o + 5] = bz;
    }
  }

  private addBolt(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, steps: number, jitter: number): void {
    let px = x0, py = y0, pz = z0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, amp = Math.sin(t * Math.PI) * jitter;
      const nx = x0 + (x1 - x0) * t + this.rand() * amp * 2;
      const ny = y0 + (y1 - y0) * t + this.rand() * amp * 1.7;
      const nz = z0 + (z1 - z0) * t + this.rand() * amp * 2;
      this.pushSeg(px, py, pz, nx, ny, nz);
      if (i > 1 && i < steps && this.rand() > 0.18) {
        this.pushSeg(nx, ny, nz, nx + this.rand() * jitter * 2.1, ny + this.rand() * jitter * 1.8, nz + this.rand() * jitter * 2.1, true);
      }
      px = nx; py = ny; pz = nz;
    }
  }

  public beginFrame(dt: number): void {
    this.flickerAccum += dt;
    if (this.flickerAccum >= REGEN_INTERVAL) {
      this.flickerAccum %= REGEN_INTERVAL;
      this.seed = ((Math.random() * 0xffffffff) >>> 0) || 1337;
    }
    this.rng = this.seed;
    this.coreCursor = this.glowCursor = 0;
  }

  public renderChargeLightning(carX: number, carZ: number, heading: number, charge: number): void {
    const c = Math.max(0, Math.min(1, charge));
    if (c <= 0.01) return;
    const fx = Math.sin(heading), fz = Math.cos(heading), rx = Math.cos(heading), rz = -Math.sin(heading);
    const y = 1.84, zBack = -0.65, zFront = zBack + 1.98 * c;
    const bolts = c > 0.55 ? 2 : 1, steps = Math.max(3, Math.round(3 + c * 4)), jitter = 0.09 + c * 0.16;

    for (const ox of [-BEAM_OX, BEAM_OX]) {
      const sx = carX + rx * ox + fx * zBack, sz = carZ + rz * ox + fz * zBack;
      const ex = carX + rx * ox + fx * zFront, ez = carZ + rz * ox + fz * zFront;
      for (let b = 0; b < bolts; b++) this.addBolt(sx, y, sz, ex, y, ez, steps, jitter);
    }

    if (c > 0.35) {
      const intensity = (c - 0.35) / 0.65, bridges = 1 + Math.floor(intensity * 3);
      for (let i = 0; i < bridges; i++) {
        const bz = 1.15 + this.rand() * 0.24;
        this.addBolt(carX - rx * BEAM_OX + fx * bz, y, carZ - rz * BEAM_OX + fz * bz, carX + rx * BEAM_OX + fx * bz, y, carZ + rz * BEAM_OX + fz * bz, 5, 0.14 + intensity * 0.22);
      }
    }
  }

  public triggerBeam(x: number, y: number, z: number, heading: number, color: number): void {
    this.beam.x = x; this.beam.y = y; this.beam.z = z; this.beam.h = heading; this.beam.t = BEAM_DURATION;
    this.sheathMat.color.setHex(color);
    this.glowMat.color.setHex(color);
    for (const s of this.shocks) s.coneMat.color.setHex(color);
    this.beamGroup.position.set(x, y, z);
    this.beamGroup.rotation.y = heading;
    this.beamGroup.visible = true;
  }

  public stepAndCommit(dt: number): void {
    if (this.beam.t > 0) {
      this.beam.t = Math.max(0, this.beam.t - dt);
      const life = this.beam.t / BEAM_DURATION, p = 1 - life;
      const pulse = 0.88 + Math.sin(p * Math.PI * 10) * 0.14, rad = (0.35 + life * 0.85) * pulse;
      for (const m of this.coreMeshes) m.scale.set(rad, rad, 1);
      for (const m of this.sheathMeshes) m.scale.set(rad * 1.08, rad * 1.08, 1);
      this.coreMat.opacity = Math.min(1, life * 1.45);
      this.sheathMat.opacity = life * 0.68;
      this.flareMat.opacity = life * 0.95;
      this.flareMesh.scale.setScalar(0.6 + life * 1.1 * pulse);

      for (let i = 0; i < this.shocks.length; i++) {
        const s = this.shocks[i], wave = 1 + p * (1.35 + i * 0.14) + Math.sin(p * 18 - i * 1.1) * 0.12;
        s.group.position.z = s.baseZ + p * 2.4;
        s.group.scale.set(wave, wave, 1 + p * 0.55);
        s.coneMat.opacity = life * 0.56;
        s.ringMat.opacity = life * 0.88;
      }

      const fx = Math.sin(this.beam.h), fz = Math.cos(this.beam.h), rx = Math.cos(this.beam.h), rz = -Math.sin(this.beam.h);
      for (let h = 0; h < 2; h++) {
        let px = this.beam.x, py = this.beam.y, pz = this.beam.z;
        const phase = h * Math.PI + p * 14;
        for (let i = 1; i <= 16; i++) {
          const zOff = (i / 16) * BEAM_LEN, ang = phase + i * 1.15;
          const sr = (0.72 + Math.sin(i * 0.7) * 0.18) * (0.65 + life * 0.55);
          const lx = Math.cos(ang) * sr + this.rand() * 0.34;
          const nx = this.beam.x + rx * lx + fx * zOff, ny = this.beam.y + Math.sin(ang) * sr + this.rand() * 0.34, nz = this.beam.z + rz * lx + fz * zOff;
          this.pushSeg(px, py, pz, nx, ny, nz);
          if (i % 3 === 0) this.pushSeg(nx, ny, nz, nx + this.rand() * 1.1, ny + this.rand() * 1.1, nz + this.rand() * 1.1, true);
          px = nx; py = ny; pz = nz;
        }
      }
      if (this.beam.t <= 0) this.beamGroup.visible = false;
    }

    this.coreGeo.setDrawRange(0, this.coreCursor * 2);
    this.glowGeo.setDrawRange(0, this.glowCursor * 2);
    (this.coreGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.glowGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
