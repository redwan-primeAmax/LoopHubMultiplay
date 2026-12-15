import * as THREE from 'three';

interface BlastSlot {
  active: boolean; age: number; maxAge: number; scale: number; spinY: number;
  flashMesh: THREE.Mesh; flashMat: THREE.MeshBasicMaterial;
  plasmaMesh: THREE.Mesh; plasmaMat: THREE.MeshBasicMaterial;
  shockMesh: THREE.Mesh; shockMat: THREE.MeshBasicMaterial;
  groundMesh: THREE.Mesh; groundMat: THREE.MeshBasicMaterial;
}

interface SparkShard {
  active: boolean; age: number; maxAge: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
}

interface SmokePuff {
  active: boolean; age: number; maxAge: number; baseScale: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  rx: number; ry: number; spin: number;
}

const MAX_BLASTS = 12, MAX_SPARKS = 160, MAX_SMOKE = 48, FLASH_PEAK_S = 0.06;
const _dummy = new THREE.Object3D();
const _col = new THREE.Color(), _white = new THREE.Color(0xffffff), _orange = new THREE.Color(0xf97316);

const makeAddMat = (color: number, doubleSide = false) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  ...(doubleSide ? { side: THREE.DoubleSide } : {}),
});

const hideInstance = (mesh: THREE.InstancedMesh, i: number) => {
  _dummy.position.set(0, -30, 0);
  _dummy.scale.setScalar(0.0001);
  _dummy.updateMatrix();
  mesh.setMatrixAt(i, _dummy.matrix);
};

export class AnimeImpactBlastFx {
  private readonly blasts: BlastSlot[] = [];
  private readonly sparks: SparkShard[] = [];
  private readonly smokes: SmokePuff[] = [];
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly impactLight: THREE.PointLight;
  private lightTimer = 0;
  private lightPeak = 7.5;
  private sparkCursor = 0;
  private smokeCursor = 0;

  constructor(scene: THREE.Scene, disposables: Array<{ dispose: () => void }>) {
    const flashGeo = new THREE.SphereGeometry(0.62, 14, 10);
    const plasmaGeo = new THREE.IcosahedronGeometry(0.76, 1);
    const shockGeo = new THREE.TorusGeometry(0.95, 0.1, 8, 28);
    shockGeo.rotateX(Math.PI / 2);
    const groundGeo = new THREE.RingGeometry(0.45, 1.05, 24);
    groundGeo.rotateX(-Math.PI / 2);
    const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.44);
    const smokeGeo = new THREE.DodecahedronGeometry(0.44, 0);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false });
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.92, metalness: 0.05, transparent: true, opacity: 0.74, depthWrite: false,
    });
    disposables.push(flashGeo, plasmaGeo, shockGeo, groundGeo, sparkGeo, smokeGeo, sparkMat, smokeMat);

    for (let i = 0; i < MAX_BLASTS; i++) {
      const flashMat = makeAddMat(0xffffff), plasmaMat = makeAddMat(0x38bdf8);
      const shockMat = makeAddMat(0x7dd3fc), groundMat = makeAddMat(0xf97316, true);
      const flashMesh = new THREE.Mesh(flashGeo, flashMat);
      const plasmaMesh = new THREE.Mesh(plasmaGeo, plasmaMat);
      const shockMesh = new THREE.Mesh(shockGeo, shockMat);
      const groundMesh = new THREE.Mesh(groundGeo, groundMat);
      flashMesh.visible = plasmaMesh.visible = shockMesh.visible = groundMesh.visible = false;
      scene.add(flashMesh, plasmaMesh, shockMesh, groundMesh);
      disposables.push(flashMat, plasmaMat, shockMat, groundMat);
      this.blasts.push({
        active: false, age: 0, maxAge: 0.48, scale: 1, spinY: 6,
        flashMesh, flashMat, plasmaMesh, plasmaMat, shockMesh, shockMat, groundMesh, groundMat,
      });
    }

    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
    this.sparkMesh.frustumCulled = this.smokeMesh.frustumCulled = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.sparkMesh, this.smokeMesh);

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({ active: false, age: 0, maxAge: 0.4, x: 0, y: -30, z: 0, vx: 0, vy: 0, vz: 0 });
      hideInstance(this.sparkMesh, i);
      this.sparkMesh.setColorAt(i, _col.setHex(0xe0f2fe));
    }
    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokes.push({
        active: false, age: 0, maxAge: 0.85, baseScale: 1,
        x: 0, y: -30, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, spin: 1,
      });
      hideInstance(this.smokeMesh, i);
      this.smokeMesh.setColorAt(i, _col.setHex(i % 2 === 0 ? 0x2b3648 : 0x475569));
    }

    this.impactLight = new THREE.PointLight(0x38bdf8, 0, 22);
    scene.add(this.impactLight);
  }

  public spawnImpact(x: number, y: number, z: number, color: number, scale: number, sparkCount = 24): void {
    let slot = this.blasts[0];
    for (let i = 0; i < MAX_BLASTS; i++) {
      if (!this.blasts[i].active) { slot = this.blasts[i]; break; }
      if (this.blasts[i].age > slot.age) slot = this.blasts[i];
    }
    slot.active = true; slot.age = 0; slot.maxAge = 0.42 + scale * 0.14; slot.scale = scale;
    slot.spinY = (Math.random() > 0.5 ? 1 : -1) * (5.5 + Math.random() * 4.5);
    slot.plasmaMat.color.setHex(color);
    slot.shockMat.color.setHex(color).lerp(_white, 0.35);
    slot.groundMat.color.setHex(color).lerp(_orange, 0.25);
    slot.flashMesh.position.set(x, y, z);
    slot.plasmaMesh.position.set(x, y, z);
    slot.plasmaMesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    slot.shockMesh.position.set(x, Math.max(0.24, y), z);
    slot.shockMesh.rotation.set((Math.random() - 0.5) * 0.9, Math.random() * Math.PI, (Math.random() - 0.5) * 0.9);
    slot.groundMesh.position.set(x, 0.08, z);
    slot.flashMesh.visible = slot.plasmaMesh.visible = slot.shockMesh.visible = slot.groundMesh.visible = true;

    this.impactLight.color.setHex(color);
    this.impactLight.position.set(x, y + 0.9, z);
    this.lightPeak = 7.5 * Math.min(2.2, Math.max(0.6, scale));
    this.impactLight.intensity = this.lightPeak;
    this.lightTimer = 0.18;

    const count = Math.min(MAX_SPARKS, Math.max(4, Math.round(sparkCount)));
    for (let n = 0; n < count; n++) {
      const idx = this.sparkCursor++ % MAX_SPARKS, s = this.sparks[idx];
      const ang = Math.random() * Math.PI * 2, spd = (7.5 + Math.random() * 15) * Math.min(1.75, scale);
      s.active = true; s.age = 0; s.maxAge = 0.3 + Math.random() * 0.34;
      s.x = x; s.y = Math.max(0.12, y); s.z = z;
      s.vx = Math.cos(ang) * spd; s.vy = 4.2 + Math.random() * 9.5; s.vz = Math.sin(ang) * spd;
      this.sparkMesh.setColorAt(idx, _col.setHex(color).lerp(_white, n % 3 === 0 ? 0.72 : 0.32));
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

    const puffs = Math.min(10, Math.max(4, Math.round(4 + scale * 3)));
    for (let n = 0; n < puffs; n++) {
      const idx = this.smokeCursor++ % MAX_SMOKE, m = this.smokes[idx];
      const ang = Math.random() * Math.PI * 2;
      const rad = (0.25 + Math.random() * 0.65) * scale, spd = (1.2 + Math.random() * 2.4) * scale;
      m.active = true; m.age = 0; m.maxAge = 0.55 + Math.random() * 0.45;
      m.x = x + Math.cos(ang) * rad; m.y = Math.max(0.2, y) + Math.random() * 0.35; m.z = z + Math.sin(ang) * rad;
      m.vx = Math.cos(ang) * spd; m.vy = 1.6 + Math.random() * 2.6; m.vz = Math.sin(ang) * spd;
      m.baseScale = (0.55 + Math.random() * 0.65) * scale;
      m.rx = Math.random() * Math.PI; m.ry = Math.random() * Math.PI; m.spin = (Math.random() - 0.5) * 3.2;
      this.smokeMesh.setColorAt(idx, _col.setHex(n % 2 === 0 ? 0x2b3648 : 0x475569));
    }
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
  }

  public step(dt: number): void {
    if (this.lightTimer > 0) {
      this.lightTimer = Math.max(0, this.lightTimer - dt);
      this.impactLight.intensity = (this.lightTimer / 0.18) * this.lightPeak;
    }

    for (let i = 0; i < MAX_BLASTS; i++) {
      const b = this.blasts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.maxAge) {
        b.active = false;
        b.flashMesh.visible = b.plasmaMesh.visible = b.shockMesh.visible = b.groundMesh.visible = false;
        continue;
      }
      const p = b.age / b.maxAge;
      b.flashMesh.scale.setScalar(b.scale * (0.45 + Math.min(1, b.age / FLASH_PEAK_S) * 1.45));
      b.flashMat.opacity = b.age <= FLASH_PEAK_S ? 1 : Math.max(0, 1 - (b.age - FLASH_PEAK_S) / 0.075);
      b.plasmaMesh.scale.setScalar(b.scale * (0.48 + Math.pow(p, 0.48) * 2.45));
      b.plasmaMesh.rotation.y += b.spinY * dt;
      b.plasmaMesh.rotation.x += b.spinY * 0.45 * dt;
      b.plasmaMat.opacity = Math.pow(1 - p, 1.25) * 0.88;
      b.shockMesh.scale.setScalar(b.scale * (0.55 + Math.pow(p, 0.65) * 4.2));
      b.shockMat.opacity = Math.pow(1 - p, 1.1) * 0.92;
      b.groundMesh.scale.setScalar(b.scale * (0.7 + Math.pow(p, 0.52) * 3.4));
      b.groundMat.opacity = Math.pow(1 - p, 1.4) * 0.85;
    }

    let dirtySparks = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      dirtySparks = true; s.age += dt;
      if (s.age >= s.maxAge) { s.active = false; hideInstance(this.sparkMesh, i); continue; }
      s.vy -= 28 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.y < 0.06) { s.y = 0.06; s.vy = Math.abs(s.vy) * 0.45; s.vx *= 0.74; s.vz *= 0.74; }
      const fade = 1 - s.age / s.maxAge;
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      _dummy.scale.set(fade * 1.1, fade * 1.1, 0.65 + fade * 1.75);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirtySparks) this.sparkMesh.instanceMatrix.needsUpdate = true;

    let dirtySmoke = false;
    for (let i = 0; i < MAX_SMOKE; i++) {
      const m = this.smokes[i];
      if (!m.active) continue;
      dirtySmoke = true; m.age += dt;
      if (m.age >= m.maxAge) { m.active = false; hideInstance(this.smokeMesh, i); continue; }
      const p = m.age / m.maxAge, drag = Math.max(0, 1 - 2.4 * dt);
      m.vx *= drag; m.vz *= drag; m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      m.rx += m.spin * dt; m.ry += m.spin * 0.7 * dt;
      const puffScale = m.baseScale * (p < 0.3 ? 0.35 + (p / 0.3) * 1.15 : 1.5 * (1 - (p - 0.3) / 0.7));
      _dummy.position.set(m.x, m.y, m.z); _dummy.rotation.set(m.rx, m.ry, 0);
      _dummy.scale.setScalar(Math.max(0.001, puffScale)); _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirtySmoke) this.smokeMesh.instanceMatrix.needsUpdate = true;
  }
}
