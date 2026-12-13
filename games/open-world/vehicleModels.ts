import * as THREE from 'three';
import { createContactShadow } from '@/lib/three/sceneKit';
import { VehicleCategory, VehicleModState, VehicleSpecialFx } from './types';

export interface VehicleMeshHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group; // pitches for wheelie & leans for cornering
  chassisPivot: THREE.Group; // lifts for suspension modifications
  turretPivot?: THREE.Group; // 360-degree rotating Tank turret pivot
  paintMat: THREE.MeshStandardMaterial;
  wheels: THREE.Object3D[];
  frontWheelGroups: THREE.Object3D[];
  rearWheelGroups: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[]; // steer left/right around Y
  rimMeshes: THREE.Mesh[];
  steeringWheel: THREE.Object3D | null;
  rotors: THREE.Object3D[];
  underglowMesh: THREE.Mesh | null;
  headlightCones: THREE.Group | null;
  seatAnchor: THREE.Vector3;
  seatAnchors: THREE.Vector3[];
  fppCamAnchor: THREE.Vector3;
  applyMods: (mods?: VehicleModState, colorHex?: string, elapsedSec?: number) => void;
  dispose: () => void;
}

/**
 * Shared geometry & static material pool to keep draw calls & GC minimal
 * across all 17 procedural vehicle categories (bikes, cycles, CNG, supercars,
 * monster trucks, heavy machinery, boats, helicopters, jets, UFOs, balloons).
 */
export class VehicleAssetPool {
  public readonly tireMat: THREE.MeshLambertMaterial;
  public readonly chromeMat: THREE.MeshStandardMaterial;
  public readonly sportRimMat: THREE.MeshStandardMaterial;
  public readonly offroadRimMat: THREE.MeshStandardMaterial;
  public readonly darkMetalMat: THREE.MeshStandardMaterial;
  public readonly glassMat: THREE.MeshStandardMaterial;
  public readonly headlightMat: THREE.MeshBasicMaterial;
  public readonly taillightMat: THREE.MeshBasicMaterial;
  public readonly flameMat: THREE.MeshBasicMaterial;
  public readonly neonMat: THREE.MeshBasicMaterial;
  public readonly seatMat: THREE.MeshLambertMaterial;
  public readonly interiorTrimMat: THREE.MeshLambertMaterial;
  public readonly beamMat: THREE.MeshBasicMaterial;
  public readonly wickerMat: THREE.MeshLambertMaterial;

  public readonly unitBoxGeo: THREE.BoxGeometry;
  public readonly steeringRingGeo: THREE.TorusGeometry;
  public readonly bikeWheelGeo: THREE.CylinderGeometry;
  public readonly bikeRimGeo: THREE.CylinderGeometry;
  public readonly cycleWheelGeo: THREE.CylinderGeometry;
  public readonly cycleRimGeo: THREE.CylinderGeometry;
  public readonly carWheelGeo: THREE.CylinderGeometry;
  public readonly carRimGeo: THREE.CylinderGeometry;
  public readonly monsterWheelGeo: THREE.CylinderGeometry;
  public readonly monsterRimGeo: THREE.CylinderGeometry;
  public readonly scooterWheelGeo: THREE.CylinderGeometry;
  public readonly beamConeGeo: THREE.ConeGeometry;

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  constructor() {
    this.tireMat = this.trackMat(new THREE.MeshLambertMaterial({ color: 0x111827 }));
    this.chromeMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.9 })
    );
    this.sportRimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 })
    );
    this.offroadRimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.6 })
    );
    this.darkMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.5 })
    );
    this.glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.1,
        metalness: 0.2,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    this.headlightMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    this.taillightMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    this.flameMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    this.neonMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    this.seatMat = this.trackMat(new THREE.MeshLambertMaterial({ color: 0x27272a }));
    this.interiorTrimMat = this.trackMat(new THREE.MeshLambertMaterial({ color: 0x0f172a }));
    this.wickerMat = this.trackMat(new THREE.MeshLambertMaterial({ color: 0x92400e }));
    this.beamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    this.unitBoxGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    this.steeringRingGeo = this.trackGeo(new THREE.TorusGeometry(0.18, 0.032, 6, 14));
    this.bikeWheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.37, 0.37, 0.2, 12));
    this.bikeWheelGeo.rotateZ(Math.PI / 2);
    this.bikeRimGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 8));
    this.bikeRimGeo.rotateZ(Math.PI / 2);

    this.cycleWheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 12));
    this.cycleWheelGeo.rotateZ(Math.PI / 2);
    this.cycleRimGeo = this.trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.09, 10));
    this.cycleRimGeo.rotateZ(Math.PI / 2);

    this.scooterWheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.27, 0.27, 0.18, 10));
    this.scooterWheelGeo.rotateZ(Math.PI / 2);

    this.carWheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12));
    this.carWheelGeo.rotateZ(Math.PI / 2);
    this.carRimGeo = this.trackGeo(new THREE.CylinderGeometry(0.23, 0.23, 0.32, 6));
    this.carRimGeo.rotateZ(Math.PI / 2);

    this.monsterWheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.86, 0.86, 0.62, 14));
    this.monsterWheelGeo.rotateZ(Math.PI / 2);
    this.monsterRimGeo = this.trackGeo(new THREE.CylinderGeometry(0.48, 0.48, 0.65, 8));
    this.monsterRimGeo.rotateZ(Math.PI / 2);

    this.beamConeGeo = this.trackGeo(new THREE.ConeGeometry(2.2, 14, 10, 1, true));
    this.beamConeGeo.rotateX(Math.PI / 2);
    this.beamConeGeo.translate(0, 0, -7);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMaterials.push(m);
    return m;
  }

  public createVehicleMesh(
    category: VehicleCategory,
    colorHex: string,
    accentHex: string,
    fx: VehicleSpecialFx = 'none',
    canDropMissiles = false,
    modelId = ''
  ): VehicleMeshHandle {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    const chassisPivot = new THREE.Group();
    bodyPivot.add(chassisPivot);
    root.add(bodyPivot);

    const isInvisible = fx === 'invisible';
    const paintMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: category === 'supercar' || category === 'superbike' ? 0.24 : 0.36,
      metalness: category === 'supercar' || category === 'superbike' ? 0.55 : 0.35,
      transparent: isInvisible,
      opacity: isInvisible ? 0.14 : 1,
    });
    const accentMat = new THREE.MeshLambertMaterial({
      color: new THREE.Color(accentHex),
      transparent: isInvisible,
      opacity: isInvisible ? 0.18 : 1,
    });
    const underglowMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const addBox = (
      parent: THREE.Object3D,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      const m = new THREE.Mesh(this.unitBoxGeo, mat);
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      parent.add(m);
      return m;
    };

    const addBucketSeat = (x: number, y: number, z: number) => {
      addBox(chassisPivot, 0.52, 0.14, 0.52, this.seatMat, x, y, z);
      addBox(chassisPivot, 0.5, 0.62, 0.14, this.seatMat, x, y + 0.33, z + 0.22, -0.14, 0, 0);
      addBox(chassisPivot, 0.24, 0.2, 0.12, accentMat, x, y + 0.72, z + 0.26);
    };

    const addSteeringCockpit = (dx: number, dy: number, dz: number): THREE.Object3D => {
      addBox(chassisPivot, 1.72, 0.28, 0.42, this.interiorTrimMat, 0, dy + 0.08, dz - 0.55);
      addBox(chassisPivot, 0.42, 0.12, 0.06, this.neonMat, dx, dy + 0.14, dz - 0.36);
      addBox(chassisPivot, 0.07, 0.07, 0.34, this.darkMetalMat, dx, dy + 0.05, dz - 0.36, -0.42, 0, 0);
      const wheelTilt = new THREE.Group();
      wheelTilt.position.set(dx, dy + 0.14, dz - 0.22);
      wheelTilt.rotation.x = 0.45;
      const wheelSpin = new THREE.Group();
      const ring = new THREE.Mesh(this.steeringRingGeo, this.interiorTrimMat);
      wheelSpin.add(ring);
      addBox(wheelSpin, 0.32, 0.045, 0.03, this.chromeMat, 0, 0, 0);
      addBox(wheelSpin, 0.045, 0.16, 0.03, this.chromeMat, 0, -0.08, 0);
      wheelTilt.add(wheelSpin);
      chassisPivot.add(wheelTilt);
      return wheelSpin;
    };

    const wheels: THREE.Object3D[] = [];
    const frontWheelGroups: THREE.Object3D[] = [];
    const rearWheelGroups: THREE.Object3D[] = [];
    const frontWheelPivots: THREE.Object3D[] = [];
    const rimMeshes: THREE.Mesh[] = [];
    const rotors: THREE.Object3D[] = [];
    let steeringWheel: THREE.Object3D | null = null;
    let turretPivot: THREE.Group | undefined;
    let underglowMesh: THREE.Mesh | null = null;
    let headlightCones: THREE.Group | null = null;
    const seatAnchor = new THREE.Vector3(0, 0.9, 0.15);
    let seatAnchors: THREE.Vector3[] = [
      new THREE.Vector3(0, 0.9, 0.15),
      new THREE.Vector3(0, 0.92, 0.6),
    ];
    const fppCamAnchor = new THREE.Vector3(0, 1.45, -0.2);

    const specialRimMat =
      fx === 'flames' ? this.flameMat : fx === 'neon' ? this.neonMat : this.chromeMat;

    const addHeadlightCones = (zFront: number, yBeam = 0.72, spreadX = 0.65) => {
      const grp = new THREE.Group();
      if (spreadX <= 0.05) {
        const cone = new THREE.Mesh(this.beamConeGeo, this.beamMat);
        cone.position.set(0, yBeam, zFront);
        grp.add(cone);
      } else {
        for (const sx of [-spreadX, spreadX]) {
          const cone = new THREE.Mesh(this.beamConeGeo, this.beamMat);
          cone.position.set(sx, yBeam, zFront);
          grp.add(cone);
        }
      }
      grp.visible = false;
      chassisPivot.add(grp);
      headlightCones = grp;
    };

    const addUnderglow = (w: number, l: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), underglowMat);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.07;
      m.visible = fx === 'neon';
      root.add(m);
      underglowMesh = m;
    };

    const attachWheel = (
      x: number,
      y: number,
      z: number,
      isFront: boolean,
      wheelGeo: THREE.BufferGeometry,
      rimGeo: THREE.BufferGeometry,
      rimMat: THREE.Material = specialRimMat,
      addPivot = true
    ) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      const wGrp = new THREE.Group();
      wGrp.add(new THREE.Mesh(wheelGeo, this.tireMat));
      const rim = new THREE.Mesh(rimGeo, rimMat);
      wGrp.add(rim);
      rimMeshes.push(rim);
      pivot.add(wGrp);
      bodyPivot.add(pivot);
      wheels.push(wGrp);
      if (isFront) {
        frontWheelGroups.push(wGrp);
        if (addPivot) frontWheelPivots.push(pivot);
      } else {
        rearWheelGroups.push(wGrp);
      }
      return pivot;
    };

    if (category === 'superbike' || category === 'cruiser') {
      const isCruiser = category === 'cruiser';
      attachWheel(0, 0.37, -0.9, true, this.bikeWheelGeo, this.bikeRimGeo);
      attachWheel(0, 0.37, 0.86, false, this.bikeWheelGeo, this.bikeRimGeo);

      addBox(chassisPivot, 0.42, 0.42, 0.88, this.darkMetalMat, 0, 0.52, 0);
      const exhaustMat = fx === 'flames' ? this.flameMat : this.chromeMat;
      addBox(chassisPivot, 0.12, 0.14, 1.05, exhaustMat, 0.25, 0.42, 0.42, -0.1, 0, 0);
      if (!isCruiser) {
        addBox(chassisPivot, 0.12, 0.14, 1.05, exhaustMat, -0.25, 0.42, 0.42, -0.1, 0, 0);
      }
      addBox(chassisPivot, isCruiser ? 0.46 : 0.54, isCruiser ? 0.34 : 0.38, 0.78, paintMat, 0, 0.92, -0.2, isCruiser ? 0.08 : 0.18, 0, 0);

      if (!isCruiser) {
        addBox(chassisPivot, 0.52, 0.56, 0.65, paintMat, 0, 0.86, -0.7, 0.34, 0, 0);
        addBox(chassisPivot, 0.38, 0.28, 0.35, this.glassMat, 0, 1.18, -0.78, 0.55, 0, 0);
        addBox(chassisPivot, 0.36, 0.2, 0.84, paintMat, 0, 0.96, 0.68, -0.16, 0, 0);
      } else {
        addBox(chassisPivot, 0.07, 0.78, 0.07, this.chromeMat, -0.15, 0.78, -0.75, -0.3, 0, 0);
        addBox(chassisPivot, 0.07, 0.78, 0.07, this.chromeMat, 0.15, 0.78, -0.75, -0.3, 0, 0);
        addBox(chassisPivot, 0.3, 0.14, 0.72, accentMat, 0, 0.74, 0.88, -0.14, 0, 0);
      }

      addBox(chassisPivot, 0.38, 0.14, 0.96, this.seatMat, 0, 0.82, 0.38);
      addBox(chassisPivot, 0.42, 0.06, 0.22, this.chromeMat, 0, 0.88, 0.92);

      const barPivot = new THREE.Group();
      barPivot.position.set(0, 1.12, -0.6);
      addBox(barPivot, isCruiser ? 0.88 : 0.72, 0.07, 0.08, this.chromeMat, 0, 0, 0);
      chassisPivot.add(barPivot);
      frontWheelPivots.push(barPivot);

      addBox(chassisPivot, 0.24, 0.18, 0.1, this.headlightMat, 0, 0.95, -1.03);
      addBox(chassisPivot, 0.2, 0.1, 0.08, this.taillightMat, 0, 0.95, 1.03);
      addHeadlightCones(-1.05, 0.95, 0);
      addUnderglow(1.0, 2.1);

      if (fx === 'neon') {
        addBox(chassisPivot, 0.58, 0.08, 1.35, this.neonMat, 0, 0.78, -0.05);
      } else if (fx === 'flames') {
        addBox(chassisPivot, 0.38, 0.22, 0.52, this.flameMat, 0, 1.14, -0.24, 0.25, 0, 0);
        addBox(chassisPivot, 0.18, 0.22, 0.35, this.flameMat, 0, 1.02, 0.95, -0.3, 0, 0);
      }

      seatAnchor.set(0, 0.76, 0.14);
      seatAnchors = [new THREE.Vector3(0, 0.76, 0.14), new THREE.Vector3(0, 0.82, 0.62)];
      fppCamAnchor.set(0, 1.44, -0.28);
      const shadow = createContactShadow(1.1);
      shadow.scale.set(0.55, 1.25, 1);
      root.add(shadow);
    } else if (category === 'cycle') {
      // Mountain Bicycle (1111)
      attachWheel(0, 0.38, -0.78, true, this.cycleWheelGeo, this.cycleRimGeo);
      attachWheel(0, 0.38, 0.76, false, this.cycleWheelGeo, this.cycleRimGeo);
      addBox(chassisPivot, 0.08, 0.08, 1.15, paintMat, 0, 0.84, 0);
      addBox(chassisPivot, 0.08, 0.62, 0.08, paintMat, 0, 0.62, 0.28, -0.28, 0, 0);
      addBox(chassisPivot, 0.08, 0.75, 0.08, paintMat, 0, 0.72, -0.62, -0.22, 0, 0);
      addBox(chassisPivot, 0.22, 0.08, 0.3, this.seatMat, 0, 0.95, 0.32);
      const bar = new THREE.Group();
      bar.position.set(0, 1.08, -0.62);
      addBox(bar, 0.74, 0.05, 0.06, this.chromeMat, 0, 0, 0);
      chassisPivot.add(bar);
      frontWheelPivots.push(bar);
      seatAnchor.set(0, 0.78, 0.18);
      seatAnchors = [new THREE.Vector3(0, 0.78, 0.18)];
      fppCamAnchor.set(0, 1.46, -0.26);
      const shadow = createContactShadow(0.8);
      shadow.scale.set(0.4, 1.05, 1);
      root.add(shadow);
    } else if (category === 'scooter') {
      attachWheel(0, 0.27, -0.72, true, this.scooterWheelGeo, this.carRimGeo);
      attachWheel(0, 0.27, 0.68, false, this.scooterWheelGeo, this.carRimGeo);
      addBox(chassisPivot, 0.52, 0.16, 1.1, this.darkMetalMat, 0, 0.34, 0);
      addBox(chassisPivot, 0.54, 0.78, 0.32, paintMat, 0, 0.72, -0.58, -0.15, 0, 0);
      addBox(chassisPivot, 0.54, 0.44, 0.9, paintMat, 0, 0.6, 0.44);
      addBox(chassisPivot, 0.48, 0.16, 0.88, this.seatMat, 0, 0.86, 0.4);
      const scBar = new THREE.Group();
      scBar.position.set(0, 1.14, -0.52);
      addBox(scBar, 0.7, 0.12, 0.16, paintMat, 0, 0, 0);
      addBox(scBar, 0.24, 0.16, 0.08, this.headlightMat, 0, -0.02, -0.1);
      chassisPivot.add(scBar);
      frontWheelPivots.push(scBar);
      addBox(chassisPivot, 0.26, 0.12, 0.08, this.taillightMat, 0, 0.74, 0.88);
      addHeadlightCones(-0.78, 0.98, 0);
      addUnderglow(0.9, 1.7);
      seatAnchor.set(0, 0.78, 0.2);
      seatAnchors = [new THREE.Vector3(0, 0.78, 0.2), new THREE.Vector3(0, 0.82, 0.62)];
      fppCamAnchor.set(0, 1.44, -0.18);
      const shadow = createContactShadow(0.95);
      shadow.scale.set(0.6, 1.1, 1);
      root.add(shadow);
    } else if (category === 'cng') {
      // Deshi 3-Wheeler CNG Auto Rickshaw (8370)
      attachWheel(0, 0.27, -1.15, true, this.scooterWheelGeo, this.carRimGeo);
      attachWheel(-0.74, 0.27, 0.88, false, this.scooterWheelGeo, this.carRimGeo);
      attachWheel(0.74, 0.27, 0.88, false, this.scooterWheelGeo, this.carRimGeo);
      addBox(chassisPivot, 1.42, 0.2, 2.55, this.darkMetalMat, 0, 0.36, 0);
      addBox(chassisPivot, 0.75, 0.82, 0.72, paintMat, 0, 0.82, -1.0);
      addBox(chassisPivot, 1.46, 0.78, 1.35, paintMat, 0, 0.8, 0.55);
      addBox(chassisPivot, 1.24, 0.58, 0.06, this.glassMat, 0, 1.45, -0.78, 0.18, 0, 0);
      addBox(chassisPivot, 1.48, 0.14, 2.25, accentMat, 0, 1.88, 0.15);
      for (const px of [-0.66, 0.66]) {
        addBox(chassisPivot, 0.08, 0.9, 0.08, this.darkMetalMat, px, 1.42, 1.12);
        addBox(chassisPivot, 0.08, 0.9, 0.08, this.darkMetalMat, px, 1.42, -0.2);
      }
      addBox(chassisPivot, 0.95, 0.16, 0.45, this.seatMat, 0, 0.58, -0.3);
      addBox(chassisPivot, 1.24, 0.18, 0.55, this.seatMat, 0, 0.62, 0.65);
      addBox(chassisPivot, 0.34, 0.22, 0.08, this.headlightMat, 0, 0.82, -1.38);
      addHeadlightCones(-1.4, 0.82, 0);
      seatAnchor.set(0, 0.58, -0.28);
      seatAnchors = [
        new THREE.Vector3(0, 0.58, -0.28),
        new THREE.Vector3(-0.34, 0.62, 0.65),
        new THREE.Vector3(0.34, 0.62, 0.65),
      ];
      fppCamAnchor.set(0, 1.35, -0.35);
      root.add(createContactShadow(1.65));
    } else if (category === 'suv' || category === 'monster') {
      const isMonster = category === 'monster';
      const liftY = isMonster ? 0.72 : 0;

      addBox(chassisPivot, 2.18, 0.62, 4.35, paintMat, 0, 0.72 + liftY, 0);
      addBox(chassisPivot, 2.02, 0.1, 2.45, this.interiorTrimMat, 0, 0.54 + liftY, 0.22);
      addBox(chassisPivot, 2.06, 0.34, 1.38, paintMat, 0, 1.14 + liftY, -1.46);
      addBox(chassisPivot, 2.24, 0.28, 0.35, accentMat, 0, 0.56 + liftY, -2.18);
      addBox(chassisPivot, 1.5, 0.45, 0.12, this.darkMetalMat, 0, 0.84 + liftY, -2.19);
      addBox(chassisPivot, 2.04, 0.42, 0.48, paintMat, 0, 1.2 + liftY, 1.9);

      for (const px of [-0.95, 0.95]) {
        addBox(chassisPivot, 0.11, 0.88, 0.12, paintMat, px, 1.52 + liftY, -0.78, 0.22, 0, 0);
        addBox(chassisPivot, 0.11, 0.88, 0.14, this.darkMetalMat, px, 1.52 + liftY, 0.32);
        addBox(chassisPivot, 0.12, 0.88, 0.22, paintMat, px, 1.52 + liftY, 1.54);
      }
      addBox(chassisPivot, 2.04, 0.12, 2.52, paintMat, 0, 1.98 + liftY, 0.38);
      addBox(chassisPivot, 1.82, 0.08, 2.2, this.darkMetalMat, 0, 2.08 + liftY, 0.38);
      addBox(chassisPivot, 1.78, 0.74, 0.05, this.glassMat, 0, 1.54 + liftY, -0.78, 0.22, 0, 0);
      addBox(chassisPivot, 0.04, 0.7, 2.22, this.glassMat, -0.96, 1.52 + liftY, 0.42);
      addBox(chassisPivot, 0.04, 0.7, 2.22, this.glassMat, 0.96, 1.52 + liftY, 0.42);

      addBucketSeat(-0.5, 0.74 + liftY, -0.18);
      addBucketSeat(0.5, 0.74 + liftY, -0.18);
      addBucketSeat(-0.5, 0.76 + liftY, 0.76);
      addBucketSeat(0.5, 0.76 + liftY, 0.76);
      steeringWheel = addSteeringCockpit(-0.5, 0.96 + liftY, -0.22);

      const spare = new THREE.Mesh(this.carWheelGeo, this.tireMat);
      spare.rotation.y = Math.PI / 2;
      spare.position.set(0, 1.05 + liftY, 2.26);
      chassisPivot.add(spare);

      for (const sx of [-0.72, 0.72]) {
        addBox(chassisPivot, 0.36, 0.24, 0.08, this.headlightMat, sx, 0.92 + liftY, -2.2);
        addBox(chassisPivot, 0.36, 0.24, 0.08, this.taillightMat, sx, 0.92 + liftY, 2.2);
      }
      addHeadlightCones(-2.22, 0.92 + liftY, 0.72);
      addUnderglow(2.25, 4.3);

      if (isMonster) {
        addBox(chassisPivot, 2.5, 0.26, 0.26, this.chromeMat, 0, 0.86, -1.42);
        addBox(chassisPivot, 2.5, 0.26, 0.26, this.chromeMat, 0, 0.86, 1.42);
        addBox(chassisPivot, 0.95, 0.4, 2.9, this.darkMetalMat, 0, 1.05, 0);
      }

      const wheelY = isMonster ? 0.86 : 0.42;
      const wheelX = isMonster ? 1.38 : 1.12;
      const wheelZ = isMonster ? 1.42 : 1.34;
      attachWheel(-wheelX, wheelY, -wheelZ, true, isMonster ? this.monsterWheelGeo : this.carWheelGeo, isMonster ? this.monsterRimGeo : this.carRimGeo);
      attachWheel(wheelX, wheelY, -wheelZ, true, isMonster ? this.monsterWheelGeo : this.carWheelGeo, isMonster ? this.monsterRimGeo : this.carRimGeo);
      attachWheel(-wheelX, wheelY, wheelZ, false, isMonster ? this.monsterWheelGeo : this.carWheelGeo, isMonster ? this.monsterRimGeo : this.carRimGeo);
      attachWheel(wheelX, wheelY, wheelZ, false, isMonster ? this.monsterWheelGeo : this.carWheelGeo, isMonster ? this.monsterRimGeo : this.carRimGeo);

      seatAnchor.set(-0.5, 0.66 + liftY, -0.14);
      seatAnchors = [
        new THREE.Vector3(-0.5, 0.66 + liftY, -0.14),
        new THREE.Vector3(0.5, 0.66 + liftY, -0.14),
        new THREE.Vector3(-0.5, 0.68 + liftY, 0.8),
        new THREE.Vector3(0.5, 0.68 + liftY, 0.8),
      ];
      fppCamAnchor.set(-0.5, 1.46 + liftY, -0.28);

      const shadow = createContactShadow(isMonster ? 2.75 : 2.3);
      shadow.scale.set(0.75, 1.18, 1);
      root.add(shadow);
    } else if (category === 'supercar') {
      addBox(chassisPivot, 2.22, 0.44, 4.55, paintMat, 0, 0.46, 0);
      addBox(chassisPivot, 2.28, 0.14, 4.65, accentMat, 0, 0.24, 0);
      addBox(chassisPivot, 2.08, 0.28, 1.45, paintMat, 0, 0.6, -1.55, 0.14, 0, 0);
      addBox(chassisPivot, 1.98, 0.36, 1.35, paintMat, 0, 0.72, 1.45);
      for (const px of [-0.78, 0.78]) {
        addBox(chassisPivot, 0.08, 0.64, 0.1, accentMat, px, 0.98, -0.78, 0.52, 0, 0);
        addBox(chassisPivot, 0.09, 0.56, 0.14, paintMat, px, 0.98, 0.76, -0.35, 0, 0);
      }
      addBox(chassisPivot, 1.58, 0.1, 1.25, paintMat, 0, 1.28, 0.05);
      addBox(chassisPivot, 1.48, 0.54, 0.05, this.glassMat, 0, 0.98, -0.72, 0.54, 0, 0);
      addBox(chassisPivot, 0.04, 0.44, 1.35, this.glassMat, -0.79, 0.98, -0.02);
      addBox(chassisPivot, 0.04, 0.44, 1.35, this.glassMat, 0.79, 0.98, -0.02);

      addBucketSeat(-0.46, 0.48, 0.06);
      addBucketSeat(0.46, 0.48, 0.06);
      steeringWheel = addSteeringCockpit(-0.46, 0.74, 0.02);

      addBox(chassisPivot, 2.1, 0.08, 0.42, accentMat, 0, 1.18, 2.04);
      addBox(chassisPivot, 0.1, 0.38, 0.25, this.darkMetalMat, -0.68, 0.98, 2.0);
      addBox(chassisPivot, 0.1, 0.38, 0.25, this.darkMetalMat, 0.68, 0.98, 2.0);

      for (const sx of [-0.74, 0.74]) {
        addBox(chassisPivot, 0.48, 0.14, 0.08, this.headlightMat, sx, 0.56, -2.3);
        addBox(chassisPivot, 0.54, 0.14, 0.08, this.taillightMat, sx, 0.62, 2.3);
      }
      addHeadlightCones(-2.32, 0.56, 0.74);
      addUnderglow(2.3, 4.5);

      attachWheel(-1.12, 0.4, -1.36, true, this.carWheelGeo, this.carRimGeo);
      attachWheel(1.12, 0.4, -1.36, true, this.carWheelGeo, this.carRimGeo);
      attachWheel(-1.12, 0.4, 1.36, false, this.carWheelGeo, this.carRimGeo);
      attachWheel(1.12, 0.4, 1.36, false, this.carWheelGeo, this.carRimGeo);

      seatAnchor.set(-0.46, 0.44, 0.08);
      seatAnchors = [
        new THREE.Vector3(-0.46, 0.44, 0.08),
        new THREE.Vector3(0.46, 0.44, 0.08),
      ];
      fppCamAnchor.set(-0.46, 1.1, -0.15);

      const shadow = createContactShadow(2.35);
      shadow.scale.set(0.74, 1.2, 1);
      root.add(shadow);
    } else if (category === 'helicopter') {
      addBox(chassisPivot, 0.12, 0.1, 3.6, this.darkMetalMat, -0.95, 0.1, -0.1);
      addBox(chassisPivot, 0.12, 0.1, 3.6, this.darkMetalMat, 0.95, 0.1, -0.1);
      addBox(chassisPivot, 0.1, 0.65, 0.1, this.darkMetalMat, -0.82, 0.4, -0.85, 0, 0, -0.2);
      addBox(chassisPivot, 0.1, 0.65, 0.1, this.darkMetalMat, 0.82, 0.4, -0.85, 0, 0, 0.2);
      addBox(chassisPivot, 0.1, 0.65, 0.1, this.darkMetalMat, -0.82, 0.4, 0.75, 0, 0, -0.2);
      addBox(chassisPivot, 0.1, 0.65, 0.1, this.darkMetalMat, 0.82, 0.4, 0.75, 0, 0, 0.2);

      addBox(chassisPivot, 1.85, 0.48, 3.2, paintMat, 0, 0.85, -0.1);
      addBox(chassisPivot, 1.85, 0.2, 3.0, paintMat, 0, 2.04, 0);
      addBox(chassisPivot, 1.72, 0.95, 1.45, this.glassMat, 0, 1.48, -1.25, 0.22, 0, 0);
      addBox(chassisPivot, 1.9, 0.28, 2.75, accentMat, 0, 1.05, 0.05);
      addBucketSeat(-0.46, 0.96, -0.45);
      addBucketSeat(0.46, 0.96, -0.45);
      addBucketSeat(-0.46, 0.96, 0.45);
      addBucketSeat(0.46, 0.96, 0.45);

      addBox(chassisPivot, 0.42, 0.45, 3.6, paintMat, 0, 1.56, 3.05);
      addBox(chassisPivot, 0.14, 1.15, 0.65, accentMat, 0, 2.02, 4.68, -0.2, 0, 0);
      addBox(chassisPivot, 0.24, 0.55, 0.24, this.darkMetalMat, 0, 2.38, 0);

      const mainRotor = new THREE.Group();
      mainRotor.position.set(0, 2.66, 0);
      addBox(mainRotor, 7.6, 0.06, 0.28, this.darkMetalMat, 0, 0, 0);
      addBox(mainRotor, 0.28, 0.06, 7.6, this.darkMetalMat, 0, 0, 0);
      chassisPivot.add(mainRotor);
      rotors.push(mainRotor);

      const tailRotor = new THREE.Group();
      tailRotor.position.set(0.16, 2.0, 4.72);
      addBox(tailRotor, 0.06, 1.25, 0.14, this.chromeMat, 0, 0, 0);
      chassisPivot.add(tailRotor);
      rotors.push(tailRotor);

      addBox(chassisPivot, 0.35, 0.2, 0.15, this.headlightMat, 0, 0.85, -1.85);
      addHeadlightCones(-1.9, 0.85, 0);
      if (canDropMissiles) {
        addBox(chassisPivot, 4.4, 0.16, 0.72, paintMat, 0, 1.08, -0.15);
        for (const mx of [-1.65, 1.65]) {
          addBox(chassisPivot, 0.44, 0.42, 1.35, this.darkMetalMat, mx, 0.86, -0.2);
          addBox(chassisPivot, 0.26, 0.26, 0.35, this.flameMat, mx, 0.86, -0.95);
        }
        addBox(chassisPivot, 0.2, 0.2, 1.2, this.darkMetalMat, 0, 0.56, -2.05);
      }
      seatAnchor.set(-0.46, 0.92, -0.4);
      seatAnchors = [
        new THREE.Vector3(-0.46, 0.92, -0.4),
        new THREE.Vector3(0.46, 0.92, -0.4),
        new THREE.Vector3(-0.46, 0.92, 0.48),
        new THREE.Vector3(0.46, 0.92, 0.48),
      ];
      fppCamAnchor.set(-0.46, 1.56, -0.65);
      root.add(createContactShadow(2.9));
    } else if (category === 'plane') {
      addBox(chassisPivot, 1.25, 1.15, 5.2, paintMat, 0, 1.25, 0);
      addBox(chassisPivot, 1.1, 0.65, 1.95, this.glassMat, 0, 1.92, -0.2);
      addBox(chassisPivot, 8.6, 0.18, 1.65, accentMat, 0, 1.35, -0.55);
      addBox(chassisPivot, 2.8, 0.14, 0.78, accentMat, 0, 1.5, 2.35);
      addBox(chassisPivot, 0.16, 1.55, 1.05, paintMat, 0, 2.15, 2.32, -0.18, 0, 0);
      if (canDropMissiles) {
        for (const mx of [-2.5, 2.5]) {
          addBox(chassisPivot, 0.32, 0.32, 1.65, this.darkMetalMat, mx, 1.06, -0.6);
          addBox(chassisPivot, 0.22, 0.22, 0.38, this.flameMat, mx, 1.06, -1.52);
        }
        addBox(chassisPivot, 0.72, 0.52, 0.35, this.flameMat, 0, 1.25, 2.75);
      }
      for (const lx of [-0.95, 0.95]) {
        addBox(chassisPivot, 0.12, 0.75, 0.14, this.darkMetalMat, lx, 0.6, -1.1);
        const w = new THREE.Mesh(this.scooterWheelGeo, this.tireMat);
        w.position.set(lx, 0.28, -1.1);
        chassisPivot.add(w);
        wheels.push(w);
      }
      const prop = new THREE.Group();
      prop.position.set(0, 1.25, -2.7);
      addBox(prop, 2.1, 0.14, 0.06, this.chromeMat, 0, 0, 0);
      addBox(prop, 0.14, 2.1, 0.06, this.chromeMat, 0, 0, 0);
      chassisPivot.add(prop);
      rotors.push(prop);
      addHeadlightCones(-2.6, 1.25, 0);
      seatAnchor.set(0, 1.35, -0.45);
      seatAnchors = [new THREE.Vector3(0, 1.35, -0.45), new THREE.Vector3(0, 1.35, 0.35)];
      fppCamAnchor.set(0, 2.02, -0.65);
      root.add(createContactShadow(3.6));
    } else if (category === 'ufo') {
      // Alien UFO Flying Saucer (0601)
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 2.6, 0.55, 24), paintMat);
      disc.position.y = 1.2;
      const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.14, 8, 24), this.neonMat);
      rimGlow.rotation.x = Math.PI / 2;
      rimGlow.position.y = 1.2;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.45, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.glassMat);
      dome.position.y = 1.45;
      chassisPivot.add(disc, rimGlow, dome);
      rotors.push(rimGlow);
      addUnderglow(4.5, 4.5);
      seatAnchor.set(0, 1.25, 0);
      seatAnchors = [new THREE.Vector3(0, 1.25, 0), new THREE.Vector3(0.65, 1.25, 0.35)];
      fppCamAnchor.set(0, 2.05, -0.8);
      root.add(createContactShadow(3.2));
    } else if (category === 'balloon') {
      // Hot Air Balloon (0606)
      addBox(chassisPivot, 1.7, 1.15, 1.7, this.wickerMat, 0, 0.65, 0);
      for (const [rx, rz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) {
        addBox(chassisPivot, 0.06, 2.6, 0.06, this.darkMetalMat, rx, 2.4, rz);
      }
      const burner = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), this.flameMat);
      burner.position.y = 2.65;
      const bag = new THREE.Mesh(new THREE.SphereGeometry(2.85, 16, 12), paintMat);
      bag.scale.set(1, 1.25, 1);
      bag.position.y = 6.2;
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.84, 0.22, 8, 20), accentMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 6.2;
      chassisPivot.add(burner, bag, band);
      seatAnchor.set(0, 0.7, 0);
      seatAnchors = [new THREE.Vector3(-0.35, 0.7, 0), new THREE.Vector3(0.35, 0.7, 0)];
      fppCamAnchor.set(0, 1.55, -0.6);
      root.add(createContactShadow(2.2));
    } else if (category === 'boat') {
      // Turbo Speed Boat (3001)
      addBox(chassisPivot, 2.2, 0.65, 4.9, paintMat, 0, 0.42, 0.15);
      addBox(chassisPivot, 1.5, 0.6, 1.4, paintMat, 0, 0.45, -2.5, 0, Math.PI / 4, 0);
      addBox(chassisPivot, 2.25, 0.16, 4.95, accentMat, 0, 0.8, 0.15);
      addBox(chassisPivot, 1.9, 0.62, 0.1, this.glassMat, 0, 1.15, -0.9, 0.45, 0, 0);
      addBox(chassisPivot, 1.4, 0.45, 0.45, this.darkMetalMat, 0, 0.55, 2.75);
      addBucketSeat(-0.48, 0.6, 0.1);
      addBucketSeat(0.48, 0.6, 0.1);
      steeringWheel = addSteeringCockpit(-0.48, 0.88, 0.02);
      addHeadlightCones(-2.6, 0.85, 0);
      seatAnchor.set(-0.48, 0.56, 0.12);
      seatAnchors = [
        new THREE.Vector3(-0.48, 0.56, 0.12),
        new THREE.Vector3(0.48, 0.56, 0.12),
      ];
      fppCamAnchor.set(-0.48, 1.38, -0.2);
      root.add(createContactShadow(2.6));
    } else if (category === 'police') {
      addBox(chassisPivot, 2.22, 0.62, 4.45, paintMat, 0, 0.72, 0);
      addBox(chassisPivot, 2.26, 0.24, 4.48, accentMat, 0, 0.76, 0);
      addBox(chassisPivot, 2.08, 0.34, 1.35, paintMat, 0, 1.12, -1.5);
      for (const px of [-0.96, 0.96]) {
        addBox(chassisPivot, 0.11, 0.82, 0.12, paintMat, px, 1.48, -0.75, 0.2, 0, 0);
        addBox(chassisPivot, 0.11, 0.82, 0.14, accentMat, px, 1.48, 0.28);
        addBox(chassisPivot, 0.12, 0.82, 0.22, paintMat, px, 1.48, 1.45);
      }
      addBox(chassisPivot, 2.02, 0.12, 2.42, paintMat, 0, 1.9, 0.32);
      addBox(chassisPivot, 1.82, 0.68, 0.05, this.glassMat, 0, 1.48, -0.75, 0.2, 0, 0);
      addBox(chassisPivot, 0.04, 0.64, 2.15, this.glassMat, -0.97, 1.48, 0.35);
      addBox(chassisPivot, 0.04, 0.64, 2.15, this.glassMat, 0.97, 1.48, 0.35);
      addBucketSeat(-0.5, 0.7, -0.18);
      addBucketSeat(0.5, 0.7, -0.18);
      addBucketSeat(-0.5, 0.72, 0.74);
      addBucketSeat(0.5, 0.72, 0.74);
      steeringWheel = addSteeringCockpit(-0.5, 0.94, -0.22);

      addBox(chassisPivot, 0.58, 0.2, 0.26, this.taillightMat, -0.34, 2.04, 0.12);
      addBox(chassisPivot, 0.58, 0.2, 0.26, this.neonMat, 0.34, 2.04, 0.12);
      for (const sx of [-0.72, 0.72]) {
        addBox(chassisPivot, 0.42, 0.22, 0.1, this.headlightMat, sx, 0.84, -2.25);
        addBox(chassisPivot, 0.42, 0.2, 0.1, this.taillightMat, sx, 0.84, 2.25);
      }
      addHeadlightCones(-2.28, 0.84, 0.72);
      addUnderglow(2.25, 4.35);

      attachWheel(-1.14, 0.42, -1.34, true, this.carWheelGeo, this.carRimGeo);
      attachWheel(1.14, 0.42, -1.34, true, this.carWheelGeo, this.carRimGeo);
      attachWheel(-1.14, 0.42, 1.34, false, this.carWheelGeo, this.carRimGeo);
      attachWheel(1.14, 0.42, 1.34, false, this.carWheelGeo, this.carRimGeo);

      seatAnchor.set(-0.5, 0.64, -0.14);
      seatAnchors = [
        new THREE.Vector3(-0.5, 0.64, -0.14),
        new THREE.Vector3(0.5, 0.64, -0.14),
        new THREE.Vector3(-0.5, 0.66, 0.76),
        new THREE.Vector3(0.5, 0.66, 0.76),
      ];
      fppCamAnchor.set(-0.5, 1.42, -0.28);
      const shadow = createContactShadow(2.35);
      shadow.scale.set(0.75, 1.18, 1);
      root.add(shadow);
    } else if (category === 'tank') {
      addBox(chassisPivot, 2.85, 0.96, 5.0, paintMat, 0, 0.74, 0);
      addBox(chassisPivot, 2.95, 0.25, 4.9, this.darkMetalMat, 0, 1.24, 0.05);
      addBox(chassisPivot, 0.58, 0.76, 5.2, this.tireMat, -1.5, 0.44, 0);
      addBox(chassisPivot, 0.58, 0.76, 5.2, this.tireMat, 1.5, 0.44, 0);
      addBox(chassisPivot, 0.14, 0.48, 5.24, accentMat, -1.78, 0.62, 0);
      addBox(chassisPivot, 0.14, 0.48, 5.24, accentMat, 1.78, 0.62, 0);
      addBox(chassisPivot, 0.35, 0.2, 0.1, this.headlightMat, -0.9, 0.92, -2.52);
      addBox(chassisPivot, 0.35, 0.2, 0.1, this.headlightMat, 0.9, 0.92, -2.52);
      addHeadlightCones(-2.55, 0.92, 0.9);

      turretPivot = new THREE.Group();
      turretPivot.position.set(0, 1.38, 0.1);
      addBox(turretPivot, 2.05, 0.74, 2.35, paintMat, 0, 0.32, 0);
      addBox(turretPivot, 1.65, 0.2, 1.9, accentMat, 0, 0.72, 0.15);
      addBox(turretPivot, 0.62, 0.24, 0.62, this.darkMetalMat, -0.45, 0.85, 0.3);
      addBox(turretPivot, 0.28, 0.28, 3.85, this.darkMetalMat, 0, 0.36, -2.35);
      addBox(turretPivot, 0.4, 0.38, 0.45, accentMat, 0, 0.36, -4.15);
      chassisPivot.add(turretPivot);

      seatAnchor.set(0, 1.35, 0.1);
      seatAnchors = [new THREE.Vector3(-0.4, 1.35, 0.1), new THREE.Vector3(0.4, 1.35, 0.1)];
      fppCamAnchor.set(0, 2.15, -0.35);
      root.add(createContactShadow(3.1));
    } else if (category === 'truck' || category === 'heavy_machinery') {
      const isTrailer = modelId === 'trailer-truck';
      const isBus = modelId === 'city-bus';
      const isFire = modelId === 'fire-truck';
      const isJcb = modelId === 'jcb';
      const isTractor = modelId === 'tractor';

      if (isBus) {
        addBox(chassisPivot, 2.5, 2.35, 8.6, paintMat, 0, 1.65, 0);
        addBox(chassisPivot, 2.54, 0.28, 8.65, accentMat, 0, 0.85, 0);
        addBox(chassisPivot, 2.54, 0.88, 7.6, this.glassMat, 0, 2.05, -0.1);
        steeringWheel = addSteeringCockpit(-0.55, 1.45, -3.5);
        for (const [idx, wz] of ([-2.8, 1.6, 3.1] as const).entries()) {
          attachWheel(-1.26, 0.46, wz, idx === 0, this.carWheelGeo, this.carRimGeo);
          attachWheel(1.26, 0.46, wz, idx === 0, this.carWheelGeo, this.carRimGeo);
        }
        addHeadlightCones(-4.35, 0.9, 0.8);
        seatAnchor.set(-0.55, 1.2, -3.4);
        seatAnchors = [
          new THREE.Vector3(-0.55, 1.2, -3.4),
          new THREE.Vector3(0.55, 1.2, -2.0),
          new THREE.Vector3(-0.55, 1.2, 0.0),
          new THREE.Vector3(0.55, 1.2, 1.6),
        ];
        fppCamAnchor.set(-0.55, 2.05, -3.65);
        root.add(createContactShadow(4.0));
      } else if (isTractor) {
        addBox(chassisPivot, 1.2, 0.85, 1.85, paintMat, 0, 0.95, -0.45);
        addBox(chassisPivot, 1.45, 0.72, 1.25, paintMat, 0, 1.15, 0.75);
        addBox(chassisPivot, 1.4, 0.95, 1.1, this.darkMetalMat, 0, 1.95, 0.75);
        addBox(chassisPivot, 0.14, 0.9, 0.14, this.chromeMat, 0.45, 1.65, -1.05); // exhaust stack
        attachWheel(-0.85, 0.36, -1.2, true, this.carWheelGeo, this.carRimGeo);
        attachWheel(0.85, 0.36, -1.2, true, this.carWheelGeo, this.carRimGeo);
        attachWheel(-1.05, 0.82, 0.85, false, this.monsterWheelGeo, this.monsterRimGeo);
        attachWheel(1.05, 0.82, 0.85, false, this.monsterWheelGeo, this.monsterRimGeo);
        addHeadlightCones(-1.42, 0.95, 0.48);
        seatAnchor.set(0, 1.38, 0.75);
        seatAnchors = [new THREE.Vector3(0, 1.38, 0.75)];
        fppCamAnchor.set(0, 2.1, 0.5);
        root.add(createContactShadow(2.2));
      } else if (isJcb) {
        addBox(chassisPivot, 2.05, 0.65, 3.2, this.darkMetalMat, 0, 0.75, 0.15);
        addBox(chassisPivot, 1.55, 1.45, 1.65, paintMat, 0, 1.75, 0.25);
        addBox(chassisPivot, 1.4, 0.85, 1.45, this.glassMat, 0, 1.95, 0.25);
        // Front Loader Shovel + Rear Articulated Digging Arm
        addBox(chassisPivot, 2.25, 0.72, 0.88, this.darkMetalMat, 0, 0.65, -2.05, 0.22, 0, 0);
        addBox(chassisPivot, 0.34, 1.95, 0.38, paintMat, 0, 2.05, 1.65, -0.55, 0, 0);
        addBox(chassisPivot, 0.32, 1.65, 0.34, paintMat, 0, 1.65, 2.75, 0.55, 0, 0);
        addBox(chassisPivot, 0.72, 0.55, 0.65, this.darkMetalMat, 0, 0.85, 3.15);
        attachWheel(-1.12, 0.42, -1.0, true, this.carWheelGeo, this.carRimGeo);
        attachWheel(1.12, 0.42, -1.0, true, this.carWheelGeo, this.carRimGeo);
        attachWheel(-1.18, 0.68, 0.95, false, this.monsterWheelGeo, this.monsterRimGeo);
        attachWheel(1.18, 0.68, 0.95, false, this.monsterWheelGeo, this.monsterRimGeo);
        addHeadlightCones(-1.65, 1.15, 0.65);
        seatAnchor.set(0, 1.48, 0.25);
        seatAnchors = [new THREE.Vector3(0, 1.48, 0.25)];
        fppCamAnchor.set(0, 2.2, 0.05);
        root.add(createContactShadow(2.6));
      } else {
        // Heavy Cargo Truck (1212), Trailer Truck (01212), or Fire Truck (606)
        const cabZ = isTrailer ? -2.95 : -1.9;
        addBox(chassisPivot, 2.42, 1.85, 2.25, paintMat, 0, 1.38, cabZ);
        addBox(chassisPivot, 2.28, 0.78, 0.08, this.glassMat, 0, 1.75, cabZ - 1.13);
        steeringWheel = addSteeringCockpit(-0.56, 1.38, cabZ - 0.15);

        if (isFire) {
          addBox(chassisPivot, 2.48, 1.65, 4.6, paintMat, 0, 1.42, 1.45);
          addBox(chassisPivot, 2.52, 0.28, 4.65, accentMat, 0, 1.35, 1.45);
          // Extension Ladder & Blue/Red Roof Beacons
          addBox(chassisPivot, 0.78, 0.28, 5.4, this.chromeMat, 0, 2.42, 1.25, 0.08, 0, 0);
          addBox(chassisPivot, 0.55, 0.2, 0.24, this.taillightMat, -0.45, 2.4, cabZ);
          addBox(chassisPivot, 0.55, 0.2, 0.24, this.neonMat, 0.45, 2.4, cabZ);
        } else if (isTrailer) {
          addBox(chassisPivot, 2.55, 2.45, 6.8, accentMat, 0, 1.78, 1.9);
          addBox(chassisPivot, 2.6, 0.35, 6.85, paintMat, 0, 1.75, 1.9);
        } else {
          addBox(chassisPivot, 2.52, 2.25, 4.4, accentMat, 0, 1.7, 1.45);
        }

        const wzArr = isTrailer ? [-3.0, -0.6, 3.2, 4.5] : [-2.0, 0.8, 2.2];
        for (const [idx, wz] of wzArr.entries()) {
          attachWheel(-1.26, 0.46, wz, idx === 0, this.carWheelGeo, this.carRimGeo);
          attachWheel(1.26, 0.46, wz, idx === 0, this.carWheelGeo, this.carRimGeo);
        }
        addHeadlightCones(cabZ - 1.15, 0.92, 0.78);
        seatAnchor.set(-0.56, 1.22, cabZ);
        seatAnchors = [
          new THREE.Vector3(-0.56, 1.22, cabZ),
          new THREE.Vector3(0.56, 1.22, cabZ),
        ];
        fppCamAnchor.set(-0.56, 1.98, cabZ - 0.35);
        root.add(createContactShadow(isTrailer ? 4.4 : 3.1));
      }
    }

    const applyMods = (mods?: VehicleModState, newColorHex?: string, elapsedSec = 0) => {
      if (mods?.finish === 'rgb') {
        const hue = (elapsedSec * 0.35) % 1;
        paintMat.color.setHSL(hue, 0.85, 0.5);
      } else if (newColorHex) {
        paintMat.color.set(newColorHex);
      }

      if (mods) {
        chassisPivot.position.y = mods.suspensionLift;
        for (const fw of frontWheelGroups) {
          fw.scale.setScalar(mods.frontWheelScale);
        }
        for (const rw of rearWheelGroups) {
          rw.scale.setScalar(mods.rearWheelScale);
        }

        if (mods.finish === 'metallic') {
          paintMat.roughness = 0.14;
          paintMat.metalness = 0.85;
        } else if (mods.finish === 'matte') {
          paintMat.roughness = 0.85;
          paintMat.metalness = 0.08;
        } else {
          paintMat.roughness = 0.25;
          paintMat.metalness = 0.52;
        }

        const rimTargetMat =
          mods.rimStyle === 'sport'
            ? this.sportRimMat
            : mods.rimStyle === 'offroad'
            ? this.offroadRimMat
            : mods.rimStyle === 'neon'
            ? this.neonMat
            : specialRimMat;
        for (const rm of rimMeshes) {
          if (rm.material !== rimTargetMat) {
            rm.material = rimTargetMat;
          }
        }

        if (underglowMesh) {
          underglowMesh.visible = mods.underglow || fx === 'neon';
          underglowMat.color.set(mods.underglowColor || '#22D3EE');
        }
        if (headlightCones) {
          headlightCones.visible = Boolean(mods.headlightsOn);
        }
      }
    };

    return {
      root,
      bodyPivot,
      chassisPivot,
      turretPivot,
      paintMat,
      wheels,
      frontWheelGroups,
      rearWheelGroups,
      frontWheelPivots,
      rimMeshes,
      steeringWheel,
      rotors,
      underglowMesh,
      headlightCones,
      seatAnchor,
      seatAnchors,
      fppCamAnchor,
      applyMods,
      dispose: () => {
        paintMat.dispose();
        accentMat.dispose();
        underglowMat.dispose();
        if (underglowMesh) underglowMesh.geometry.dispose();
      },
    };
  }

  public dispose() {
    this.ownedGeometries.forEach((g) => g.dispose());
    this.ownedMaterials.forEach((m) => m.dispose());
  }
}
