import * as THREE from 'three';

const MAX_SEGMENTS = 260;

export class ElectricArcFx {
  private readonly corePositions = new Float32Array(MAX_SEGMENTS * 6);
  private readonly glowPositions = new Float32Array(MAX_SEGMENTS * 6);
  private readonly coreGeo: THREE.BufferGeometry;
  private readonly glowGeo: THREE.BufferGeometry;
  private readonly coreLines: THREE.LineSegments;
  private readonly glowLines: THREE.LineSegments;
  private segCursor = 0;
  private glowCursor = 0;
  private flickerAccum = 0;
  private seed = 1;

  constructor(scene: THREE.Scene, disposables: Array<{ dispose: () => void }>) {
    this.coreGeo = new THREE.BufferGeometry();
    this.coreGeo.setAttribute('position', new THREE.BufferAttribute(this.corePositions, 3));
    const coreMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.coreLines = new THREE.LineSegments(this.coreGeo, coreMat);
    this.coreLines.frustumCulled = false;

    this.glowGeo = new THREE.BufferGeometry();
    this.glowGeo.setAttribute('position', new THREE.BufferAttribute(this.glowPositions, 3));
    const glowMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.glowLines = new THREE.LineSegments(this.glowGeo, glowMat);
    this.glowLines.frustumCulled = false;

    scene.add(this.glowLines, this.coreLines);
    disposables.push(this.coreGeo, coreMat, this.glowGeo, glowMat);
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return (this.seed & 0xffff) / 0xffff - 0.5;
  }

  public beginFrame(dt: number): void {
    this.flickerAccum += dt;
    if (this.flickerAccum >= 0.032) {
      this.flickerAccum = 0;
      this.seed = ((Math.random() * 0xffffffff) >>> 0) || 1337;
    }
    this.segCursor = 0;
    this.glowCursor = 0;
  }

  private pushSeg(ax: number, ay: number, az: number, bx: number, by: number, bz: number, isGlow = false): void {
    if (!isGlow && this.segCursor < MAX_SEGMENTS) {
      const o = this.segCursor * 6;
      this.corePositions[o] = ax;
      this.corePositions[o + 1] = ay;
      this.corePositions[o + 2] = az;
      this.corePositions[o + 3] = bx;
      this.corePositions[o + 4] = by;
      this.corePositions[o + 5] = bz;
      this.segCursor++;
    }
    if (this.glowCursor < MAX_SEGMENTS) {
      const o = this.glowCursor * 6;
      this.glowPositions[o] = ax + (isGlow ? 0 : 0.03);
      this.glowPositions[o + 1] = ay + (isGlow ? 0 : 0.03);
      this.glowPositions[o + 2] = az;
      this.glowPositions[o + 3] = bx + (isGlow ? 0 : 0.03);
      this.glowPositions[o + 4] = by + (isGlow ? 0 : 0.03);
      this.glowPositions[o + 5] = bz;
      this.glowCursor++;
    }
  }

  public addBolt(
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    steps = 7,
    jitter = 0.28,
    branch = true
  ): void {
    let px = x0;
    let py = y0;
    let pz = z0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const amp = Math.sin(t * Math.PI) * jitter;
      const nx = x0 + (x1 - x0) * t + this.rand() * amp * 2;
      const ny = y0 + (y1 - y0) * t + this.rand() * amp * 1.6;
      const nz = z0 + (z1 - z0) * t + this.rand() * amp * 2;
      this.pushSeg(px, py, pz, nx, ny, nz, false);
      if (branch && i > 1 && i < steps && this.rand() > 0.15) {
        const bx = nx + this.rand() * jitter * 2.2;
        const by = ny + this.rand() * jitter * 1.8;
        const bz = nz + this.rand() * jitter * 2.2;
        this.pushSeg(nx, ny, nz, bx, by, bz, true);
      }
      px = nx;
      py = ny;
      pz = nz;
    }
  }

  public addChassisArcs(cx: number, cy: number, cz: number, radius: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const a0 = this.rand() * Math.PI * 2;
      const a1 = a0 + 0.9 + this.rand() * 0.9;
      this.addBolt(
        cx + Math.cos(a0) * radius,
        cy + 0.25 + Math.abs(this.rand()) * 0.85,
        cz + Math.sin(a0) * radius,
        cx + Math.cos(a1) * radius,
        cy + 0.25 + Math.abs(this.rand()) * 0.85,
        cz + Math.sin(a1) * radius,
        5,
        0.24,
        true
      );
    }
  }

  public commit(): void {
    this.coreGeo.setDrawRange(0, this.segCursor * 2);
    this.glowGeo.setDrawRange(0, this.glowCursor * 2);
    (this.coreGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.glowGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
