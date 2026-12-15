import * as THREE from 'three';

interface ActiveBlast {
  active: boolean;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  flashMesh: THREE.Mesh;
  flashMat: THREE.MeshBasicMaterial;
  domeMesh: THREE.Mesh;
  domeMat: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
}

interface SparkParticle {
  active: boolean;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

const MAX_BLASTS = 10;
const MAX_SPARKS = 140;
const _dummy = new THREE.Object3D();

export class BlastFxPool {
  private readonly blasts: ActiveBlast[] = [];
  private readonly sparks: SparkParticle[] = [];
  private readonly sparkInstanced: THREE.InstancedMesh;
  private readonly flashLight: THREE.PointLight;
  private lightTimer = 0;

  constructor(scene: THREE.Scene, disposables: Array<{ dispose: () => void }>) {
    const sphereGeo = new THREE.SphereGeometry(0.65, 14, 10);
    const ringGeo = new THREE.TorusGeometry(0.9, 0.11, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.36);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(sphereGeo, ringGeo, sparkGeo, sparkMat);

    for (let i = 0; i < MAX_BLASTS; i++) {
      const flashMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const domeMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flashMesh = new THREE.Mesh(sphereGeo, flashMat);
      const domeMesh = new THREE.Mesh(sphereGeo, domeMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      flashMesh.visible = false;
      domeMesh.visible = false;
      ringMesh.visible = false;
      scene.add(flashMesh, domeMesh, ringMesh);
      disposables.push(flashMat, domeMat, ringMat);
      this.blasts.push({
        active: false, age: 0, maxAge: 0.45, x: 0, y: 0, z: 0, scale: 1,
        flashMesh, flashMat, domeMesh, domeMat, ringMesh, ringMat,
      });
    }

    this.sparkInstanced = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkInstanced.frustumCulled = false;
    this.sparkInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.sparkInstanced);

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({ active: false, age: 0, maxAge: 0.4, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0 });
      _dummy.position.set(0, -20, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.sparkInstanced.setMatrixAt(i, _dummy.matrix);
    }

    this.flashLight = new THREE.PointLight(0x38bdf8, 0, 18);
    scene.add(this.flashLight);
  }

  public spawnBlast(x: number, y: number, z: number, color: number, scale: number, sparkCount = 18): void {
    for (let i = 0; i < this.blasts.length; i++) {
      const b = this.blasts[i];
      if (!b.active) {
        b.active = true;
        b.age = 0;
        b.maxAge = 0.34 + scale * 0.1;
        b.x = x; b.y = y; b.z = z; b.scale = scale;
        b.domeMat.color.setHex(color);
        b.ringMat.color.setHex(color);
        b.flashMesh.position.set(x, y, z);
        b.domeMesh.position.set(x, y, z);
        b.ringMesh.position.set(x, Math.max(0.22, y * 0.5), z);
        b.flashMesh.visible = true;
        b.domeMesh.visible = true;
        b.ringMesh.visible = true;
        break;
      }
    }

    this.flashLight.color.setHex(color);
    this.flashLight.position.set(x, y + 0.8, z);
    this.flashLight.intensity = 5.5 * Math.min(2, scale);
    this.lightTimer = 0.16;

    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < sparkCount; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        s.active = true;
        s.age = 0;
        s.maxAge = 0.28 + Math.random() * 0.28;
        s.x = x; s.y = y; s.z = z;
        const ang = Math.random() * Math.PI * 2;
        const spd = (6 + Math.random() * 14) * Math.min(1.6, scale);
        s.vx = Math.cos(ang) * spd;
        s.vy = 3.5 + Math.random() * 8.5;
        s.vz = Math.sin(ang) * spd;
        spawned++;
      }
    }
  }

  public step(dt: number): void {
    if (this.lightTimer > 0) {
      this.lightTimer = Math.max(0, this.lightTimer - dt);
      this.flashLight.intensity = (this.lightTimer / 0.16) * 5.5;
    }

    for (let i = 0; i < this.blasts.length; i++) {
      const b = this.blasts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.maxAge) {
        b.active = false;
        b.flashMesh.visible = false;
        b.domeMesh.visible = false;
        b.ringMesh.visible = false;
        continue;
      }
      const p = b.age / b.maxAge;
      const flashP = Math.max(0, 1 - b.age / 0.09);
      b.flashMesh.scale.setScalar(b.scale * (0.6 + (1 - flashP) * 1.1));
      b.flashMat.opacity = flashP * 0.98;

      const domeS = b.scale * (0.5 + Math.pow(p, 0.55) * 2.4);
      b.domeMesh.scale.setScalar(domeS);
      b.domeMat.opacity = (1 - p) * 0.72;

      const ringS = b.scale * (0.6 + p * 3.8);
      b.ringMesh.scale.set(ringS, ringS, ringS);
      b.ringMat.opacity = (1 - p) * 0.9;
    }

    let anySpark = false;
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      anySpark = true;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        _dummy.position.set(0, -20, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.sparkInstanced.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.vy -= 26 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.08) {
        s.y = 0.08;
        s.vy = Math.abs(s.vy) * 0.42;
        s.vx *= 0.72;
        s.vz *= 0.72;
      }
      const fade = 1 - s.age / s.maxAge;
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      _dummy.scale.set(fade, fade, 0.7 + fade * 1.4);
      _dummy.updateMatrix();
      this.sparkInstanced.setMatrixAt(i, _dummy.matrix);
    }
    if (anySpark) this.sparkInstanced.instanceMatrix.needsUpdate = true;
  }
}
