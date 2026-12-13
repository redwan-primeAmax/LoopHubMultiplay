import * as THREE from 'three';
import { createContactShadow } from '@/lib/three/sceneKit';
import { VehicleCategory, VehicleSpecialFx } from './types';

export interface VehicleMeshHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group; // pitches for wheelie & leans for cornering!
  turretPivot?: THREE.Group; // 360-degree rotating Tank turret pivot
  paintMat: THREE.MeshStandardMaterial;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[]; // steer left/right naturally around Y
  steeringWheel: THREE.Object3D | null; // driver cockpit steering wheel
  rotors: THREE.Object3D[];
  seatAnchor: THREE.Vector3; // primary seat anchor (compat)
  seatAnchors: THREE.Vector3[]; // 2 to 4 passenger seat local positions in bodyPivot space
  dispose: () => void;
}

/**
 * Shared geometry & static material pool to keep draw calls & GC minimal
 * even when 10 players spam cheat codes to spawn bikes, SUVs, and helicopters.
 */
export class VehicleAssetPool {
  // Shared static materials
  public readonly tireMat: THREE.MeshLambertMaterial;
  public readonly chromeMat: THREE.MeshStandardMaterial;
  public readonly darkMetalMat: THREE.MeshStandardMaterial;
  public readonly glassMat: THREE.MeshStandardMaterial;
  public readonly headlightMat: THREE.MeshBasicMaterial;
  public readonly taillightMat: THREE.MeshBasicMaterial;
  public readonly flameMat: THREE.MeshBasicMaterial;
  public readonly neonMat: THREE.MeshBasicMaterial;
  public readonly seatMat: THREE.MeshLambertMaterial;
  public readonly interiorTrimMat: THREE.MeshLambertMaterial;

  // Shared geometries (1 unit box reused across all vehicle bodies!)
  public readonly unitBoxGeo: THREE.BoxGeometry;
  public readonly steeringRingGeo: THREE.TorusGeometry;
  public readonly bikeWheelGeo: THREE.CylinderGeometry;
  public readonly bikeRimGeo: THREE.CylinderGeometry;
  public readonly carWheelGeo: THREE.CylinderGeometry;
  public readonly carRimGeo: THREE.CylinderGeometry;
  public readonly monsterWheelGeo: THREE.CylinderGeometry;
  public readonly monsterRimGeo: THREE.CylinderGeometry;
  public readonly scooterWheelGeo: THREE.CylinderGeometry;

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  constructor() {
    this.tireMat = this.trackMat(new THREE.MeshLambertMaterial({ color: 0x111827 }));
    this.chromeMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.9 })
    );
    this.darkMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.5 })
    );
    // Clear tinted automotive glass so driver, steering wheel & passengers remain clearly visible!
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

    this.unitBoxGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    this.steeringRingGeo = this.trackGeo(new THREE.TorusGeometry(0.18, 0.032, 6, 14));
    this.bikeWheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.37, 0.37, 0.2, 12));
    this.bikeWheelGeo.rotateZ(Math.PI / 2);
    this.bikeRimGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 8));
    this.bikeRimGeo.rotateZ(Math.PI / 2);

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
    canDropMissiles = false
  ): VehicleMeshHandle {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const paintMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: category === 'supercar' || category === 'superbike' ? 0.24 : 0.36,
      metalness: category === 'supercar' || category === 'superbike' ? 0.55 : 0.35,
    });
    const accentMat = new THREE.MeshLambertMaterial({
      color: new THREE.Color(accentHex),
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
      addBox(bodyPivot, 0.52, 0.14, 0.52, this.seatMat, x, y, z);
      addBox(bodyPivot, 0.5, 0.62, 0.14, this.seatMat, x, y + 0.33, z + 0.22, -0.14, 0, 0);
      addBox(bodyPivot, 0.24, 0.2, 0.12, accentMat, x, y + 0.72, z + 0.26);
    };

    const addSteeringCockpit = (dx: number, dy: number, dz: number): THREE.Object3D => {
      // Dashboard beam + instrument cluster glow
      addBox(bodyPivot, 1.72, 0.28, 0.42, this.interiorTrimMat, 0, dy + 0.08, dz - 0.55);
      addBox(bodyPivot, 0.42, 0.12, 0.06, this.neonMat, dx, dy + 0.14, dz - 0.36);
      // Angled steering column + rotating wheel
      addBox(bodyPivot, 0.07, 0.07, 0.34, this.darkMetalMat, dx, dy + 0.05, dz - 0.36, -0.42, 0, 0);
      const wheelTilt = new THREE.Group();
      wheelTilt.position.set(dx, dy + 0.14, dz - 0.22);
      wheelTilt.rotation.x = 0.45;
      const wheelSpin = new THREE.Group();
      const ring = new THREE.Mesh(this.steeringRingGeo, this.interiorTrimMat);
      wheelSpin.add(ring);
      addBox(wheelSpin, 0.32, 0.045, 0.03, this.chromeMat, 0, 0, 0);
      addBox(wheelSpin, 0.045, 0.16, 0.03, this.chromeMat, 0, -0.08, 0);
      wheelTilt.add(wheelSpin);
      bodyPivot.add(wheelTilt);
      return wheelSpin;
    };

    const wheels: THREE.Object3D[] = [];
    const frontWheelPivots: THREE.Object3D[] = [];
    const rotors: THREE.Object3D[] = [];
    let steeringWheel: THREE.Object3D | null = null;
    let turretPivot: THREE.Group | undefined;
    const seatAnchor = new THREE.Vector3(0, 0.9, 0.15);
    let seatAnchors: THREE.Vector3[] = [
      new THREE.Vector3(0, 0.9, 0.15),
      new THREE.Vector3(0, 0.92, 0.6),
    ];

    const specialRimMat =
      fx === 'flames' ? this.flameMat : fx === 'neon' ? this.neonMat : this.chromeMat;

    if (category === 'superbike' || category === 'cruiser') {
      const isCruiser = category === 'cruiser';

      // Front (pivoting!) & rear wheels
      for (const [idx, wz] of ([-0.9, 0.86] as const).entries()) {
        const pivot = new THREE.Group();
        pivot.position.set(0, 0.37, wz);
        const wGrp = new THREE.Group();
        const tire = new THREE.Mesh(this.bikeWheelGeo, this.tireMat);
        wGrp.add(tire);
        const rim = new THREE.Mesh(this.bikeRimGeo, specialRimMat);
        wGrp.add(rim);
        pivot.add(wGrp);
        bodyPivot.add(pivot);
        wheels.push(wGrp);
        if (idx === 0) frontWheelPivots.push(pivot);
      }

      // Engine block & lower frame
      addBox(bodyPivot, 0.42, 0.42, 0.88, this.darkMetalMat, 0, 0.52, 0);
      // Chrome / glowing dual exhaust pipes
      const exhaustMat = fx === 'flames' ? this.flameMat : this.chromeMat;
      addBox(bodyPivot, 0.12, 0.14, 1.05, exhaustMat, 0.25, 0.42, 0.42, -0.1, 0, 0);
      if (!isCruiser) {
        addBox(bodyPivot, 0.12, 0.14, 1.05, exhaustMat, -0.25, 0.42, 0.42, -0.1, 0, 0);
      }

      // Sculpted fuel tank
      addBox(
        bodyPivot,
        isCruiser ? 0.46 : 0.54,
        isCruiser ? 0.34 : 0.38,
        0.78,
        paintMat,
        0,
        0.92,
        -0.2,
        isCruiser ? 0.08 : 0.18,
        0,
        0
      );

      // Front fairing cowl (superbike) or classic headlamp & forks (cruiser)
      if (!isCruiser) {
        addBox(bodyPivot, 0.52, 0.56, 0.65, paintMat, 0, 0.86, -0.7, 0.34, 0, 0);
        addBox(bodyPivot, 0.38, 0.28, 0.35, this.glassMat, 0, 1.18, -0.78, 0.55, 0, 0);
        addBox(bodyPivot, 0.36, 0.2, 0.84, paintMat, 0, 0.96, 0.68, -0.16, 0, 0);
      } else {
        addBox(bodyPivot, 0.07, 0.78, 0.07, this.chromeMat, -0.15, 0.78, -0.75, -0.3, 0, 0);
        addBox(bodyPivot, 0.07, 0.78, 0.07, this.chromeMat, 0.15, 0.78, -0.75, -0.3, 0, 0);
        addBox(bodyPivot, 0.3, 0.14, 0.72, accentMat, 0, 0.74, 0.88, -0.14, 0, 0);
      }

      // Dual-rider saddle + rear pillion grab bar!
      addBox(bodyPivot, 0.38, 0.14, 0.96, this.seatMat, 0, 0.82, 0.38);
      addBox(bodyPivot, 0.42, 0.06, 0.22, this.chromeMat, 0, 0.88, 0.92);

      // Steerable handlebar assembly
      const barPivot = new THREE.Group();
      barPivot.position.set(0, 1.12, -0.6);
      addBox(barPivot, isCruiser ? 0.88 : 0.72, 0.07, 0.08, this.chromeMat, 0, 0, 0);
      bodyPivot.add(barPivot);
      frontWheelPivots.push(barPivot);

      // Headlight & taillight
      addBox(bodyPivot, 0.24, 0.18, 0.1, this.headlightMat, 0, 0.95, -1.03);
      addBox(bodyPivot, 0.2, 0.1, 0.08, this.taillightMat, 0, 0.95, 1.03);

      if (fx === 'neon') {
        addBox(bodyPivot, 0.58, 0.08, 1.35, this.neonMat, 0, 0.78, -0.05);
      } else if (fx === 'flames') {
        addBox(bodyPivot, 0.38, 0.22, 0.52, this.flameMat, 0, 1.14, -0.24, 0.25, 0, 0);
        addBox(bodyPivot, 0.18, 0.22, 0.35, this.flameMat, 0, 1.02, 0.95, -0.3, 0, 0);
      }

      // 2 Rider Seats: Front Driver + Rear Pillion Passenger!
      seatAnchor.set(0, 0.76, 0.14);
      seatAnchors = [new THREE.Vector3(0, 0.76, 0.14), new THREE.Vector3(0, 0.82, 0.62)];
      const shadow = createContactShadow(1.1);
      shadow.scale.set(0.55, 1.25, 1);
      root.add(shadow);
    } else if (category === 'scooter') {
      // Activa 4G Dual-Rider Scooter
      for (const [idx, wz] of ([-0.72, 0.68] as const).entries()) {
        const pivot = new THREE.Group();
        pivot.position.set(0, 0.27, wz);
        const wGrp = new THREE.Group();
        wGrp.add(new THREE.Mesh(this.scooterWheelGeo, this.tireMat));
        pivot.add(wGrp);
        bodyPivot.add(pivot);
        wheels.push(wGrp);
        if (idx === 0) frontWheelPivots.push(pivot);
      }
      addBox(bodyPivot, 0.52, 0.16, 1.1, this.darkMetalMat, 0, 0.34, 0);
      addBox(bodyPivot, 0.54, 0.78, 0.32, paintMat, 0, 0.72, -0.58, -0.15, 0, 0);
      addBox(bodyPivot, 0.54, 0.44, 0.9, paintMat, 0, 0.6, 0.44);
      addBox(bodyPivot, 0.48, 0.16, 0.88, this.seatMat, 0, 0.86, 0.4);
      const scBar = new THREE.Group();
      scBar.position.set(0, 1.14, -0.52);
      addBox(scBar, 0.7, 0.12, 0.16, paintMat, 0, 0, 0);
      addBox(scBar, 0.24, 0.16, 0.08, this.headlightMat, 0, -0.02, -0.1);
      bodyPivot.add(scBar);
      frontWheelPivots.push(scBar);
      addBox(bodyPivot, 0.26, 0.12, 0.08, this.taillightMat, 0, 0.74, 0.88);
      seatAnchor.set(0, 0.78, 0.2);
      seatAnchors = [new THREE.Vector3(0, 0.78, 0.2), new THREE.Vector3(0, 0.82, 0.62)];
      const shadow = createContactShadow(0.95);
      shadow.scale.set(0.6, 1.1, 1);
      root.add(shadow);
    } else if (category === 'suv' || category === 'monster') {
      const isMonster = category === 'monster';
      const liftY = isMonster ? 0.72 : 0;

      // Lower chassis, hood & open-window 4-seat cabin so inside seats & driver are visible!
      addBox(bodyPivot, 2.18, 0.62, 4.35, paintMat, 0, 0.72 + liftY, 0);
      addBox(bodyPivot, 2.02, 0.1, 2.45, this.interiorTrimMat, 0, 0.54 + liftY, 0.22); // interior floor
      // Hood (front) + Bumper bullbar
      addBox(bodyPivot, 2.06, 0.34, 1.38, paintMat, 0, 1.14 + liftY, -1.46);
      addBox(bodyPivot, 2.24, 0.28, 0.35, accentMat, 0, 0.56 + liftY, -2.18);
      addBox(bodyPivot, 1.5, 0.45, 0.12, this.darkMetalMat, 0, 0.84 + liftY, -2.19);
      // Rear cargo tail
      addBox(bodyPivot, 2.04, 0.42, 0.48, paintMat, 0, 1.2 + liftY, 1.9);

      // Cabin pillars & roof (clear panoramic windows with real interior seats!)
      for (const px of [-0.95, 0.95]) {
        addBox(bodyPivot, 0.11, 0.88, 0.12, paintMat, px, 1.52 + liftY, -0.78, 0.22, 0, 0); // A-pillar
        addBox(bodyPivot, 0.11, 0.88, 0.14, this.darkMetalMat, px, 1.52 + liftY, 0.32); // B-pillar
        addBox(bodyPivot, 0.12, 0.88, 0.22, paintMat, px, 1.52 + liftY, 1.54); // C-pillar
      }
      addBox(bodyPivot, 2.04, 0.12, 2.52, paintMat, 0, 1.98 + liftY, 0.38); // Roof
      addBox(bodyPivot, 1.82, 0.08, 2.2, this.darkMetalMat, 0, 2.08 + liftY, 0.38); // Roof rack
      // Clear tinted front windshield & side windows
      addBox(bodyPivot, 1.78, 0.74, 0.05, this.glassMat, 0, 1.54 + liftY, -0.78, 0.22, 0, 0);
      addBox(bodyPivot, 0.04, 0.7, 2.22, this.glassMat, -0.96, 1.52 + liftY, 0.42);
      addBox(bodyPivot, 0.04, 0.7, 2.22, this.glassMat, 0.96, 1.52 + liftY, 0.42);

      // 4 REAL INTERIOR SEATS (Front Driver + Co-driver + 2 Rear Thar/SUV Seats) + Turning Steering Wheel!
      addBucketSeat(-0.5, 0.74 + liftY, -0.18);
      addBucketSeat(0.5, 0.74 + liftY, -0.18);
      addBucketSeat(-0.5, 0.76 + liftY, 0.76);
      addBucketSeat(0.5, 0.76 + liftY, 0.76);
      steeringWheel = addSteeringCockpit(-0.5, 0.96 + liftY, -0.22);

      // Rear-mounted spare tire (signature Thar / G-Wagon detail!)
      const spare = new THREE.Mesh(this.carWheelGeo, this.tireMat);
      spare.rotation.y = Math.PI / 2;
      spare.position.set(0, 1.05 + liftY, 2.26);
      bodyPivot.add(spare);

      for (const sx of [-0.72, 0.72]) {
        addBox(bodyPivot, 0.36, 0.24, 0.08, this.headlightMat, sx, 0.92 + liftY, -2.2);
        addBox(bodyPivot, 0.36, 0.24, 0.08, this.taillightMat, sx, 0.92 + liftY, 2.2);
      }

      if (isMonster) {
        addBox(bodyPivot, 2.5, 0.26, 0.26, this.chromeMat, 0, 0.86, -1.42);
        addBox(bodyPivot, 2.5, 0.26, 0.26, this.chromeMat, 0, 0.86, 1.42);
        addBox(bodyPivot, 0.95, 0.4, 2.9, this.darkMetalMat, 0, 1.05, 0);
      }

      const wheelY = isMonster ? 0.86 : 0.42;
      const wheelX = isMonster ? 1.38 : 1.12;
      const wheelZ = isMonster ? 1.42 : 1.34;
      for (const [idx, [wx, wz]] of (
        [
          [-wheelX, -wheelZ],
          [wheelX, -wheelZ],
          [-wheelX, wheelZ],
          [wheelX, wheelZ],
        ] as const
      ).entries()) {
        const pivot = new THREE.Group();
        pivot.position.set(wx, wheelY, wz);
        const wGrp = new THREE.Group();
        const tire = new THREE.Mesh(
          isMonster ? this.monsterWheelGeo : this.carWheelGeo,
          this.tireMat
        );
        wGrp.add(tire);
        wGrp.add(
          new THREE.Mesh(
            isMonster ? this.monsterRimGeo : this.carRimGeo,
            this.chromeMat
          )
        );
        pivot.add(wGrp);
        bodyPivot.add(pivot);
        wheels.push(wGrp);
        if (idx < 2) frontWheelPivots.push(pivot);
      }

      seatAnchor.set(-0.5, 0.66 + liftY, -0.14);
      seatAnchors = [
        new THREE.Vector3(-0.5, 0.66 + liftY, -0.14), // Driver
        new THREE.Vector3(0.5, 0.66 + liftY, -0.14),  // Front Passenger
        new THREE.Vector3(-0.5, 0.68 + liftY, 0.8),   // Rear Left (Thar 4-seat)
        new THREE.Vector3(0.5, 0.68 + liftY, 0.8),    // Rear Right (Thar 4-seat)
      ];

      const shadow = createContactShadow(isMonster ? 2.75 : 2.3);
      shadow.scale.set(0.75, 1.18, 1);
      root.add(shadow);
    } else if (category === 'supercar') {
      // Bugatti / Lamborghini / Ferrari with open-view 2-seat cockpit & turning steering wheel!
      addBox(bodyPivot, 2.22, 0.44, 4.55, paintMat, 0, 0.46, 0);
      addBox(bodyPivot, 2.28, 0.14, 4.65, accentMat, 0, 0.24, 0);
      // Aerodynamic sloped front nose & rear engine deck
      addBox(bodyPivot, 2.08, 0.28, 1.45, paintMat, 0, 0.6, -1.55, 0.14, 0, 0);
      addBox(bodyPivot, 1.98, 0.36, 1.35, paintMat, 0, 0.72, 1.45);
      // Pillars, roof & clear canopy windshield
      for (const px of [-0.78, 0.78]) {
        addBox(bodyPivot, 0.08, 0.64, 0.1, accentMat, px, 0.98, -0.78, 0.52, 0, 0);
        addBox(bodyPivot, 0.09, 0.56, 0.14, paintMat, px, 0.98, 0.76, -0.35, 0, 0);
      }
      addBox(bodyPivot, 1.58, 0.1, 1.25, paintMat, 0, 1.28, 0.05);
      addBox(bodyPivot, 1.48, 0.54, 0.05, this.glassMat, 0, 0.98, -0.72, 0.54, 0, 0);
      addBox(bodyPivot, 0.04, 0.44, 1.35, this.glassMat, -0.79, 0.98, -0.02);
      addBox(bodyPivot, 0.04, 0.44, 1.35, this.glassMat, 0.79, 0.98, -0.02);

      // 2 Sport Bucket Seats + Steering Cockpit
      addBucketSeat(-0.46, 0.48, 0.06);
      addBucketSeat(0.46, 0.48, 0.06);
      steeringWheel = addSteeringCockpit(-0.46, 0.74, 0.02);

      // Racing GT rear wing
      addBox(bodyPivot, 2.1, 0.08, 0.42, accentMat, 0, 1.18, 2.04);
      addBox(bodyPivot, 0.1, 0.38, 0.25, this.darkMetalMat, -0.68, 0.98, 2.0);
      addBox(bodyPivot, 0.1, 0.38, 0.25, this.darkMetalMat, 0.68, 0.98, 2.0);

      for (const sx of [-0.74, 0.74]) {
        addBox(bodyPivot, 0.48, 0.14, 0.08, this.headlightMat, sx, 0.56, -2.3);
        addBox(bodyPivot, 0.54, 0.14, 0.08, this.taillightMat, sx, 0.62, 2.3);
      }

      for (const [idx, [wx, wz]] of (
        [
          [-1.12, -1.36],
          [1.12, -1.36],
          [-1.12, 1.36],
          [1.12, 1.36],
        ] as const
      ).entries()) {
        const pivot = new THREE.Group();
        pivot.position.set(wx, 0.4, wz);
        const w = new THREE.Group();
        w.add(new THREE.Mesh(this.carWheelGeo, this.tireMat));
        w.add(new THREE.Mesh(this.carRimGeo, this.chromeMat));
        pivot.add(w);
        bodyPivot.add(pivot);
        wheels.push(w);
        if (idx < 2) frontWheelPivots.push(pivot);
      }

      seatAnchor.set(-0.46, 0.44, 0.08);
      seatAnchors = [
        new THREE.Vector3(-0.46, 0.44, 0.08),
        new THREE.Vector3(0.46, 0.44, 0.08),
      ];

      const shadow = createContactShadow(2.35);
      shadow.scale.set(0.74, 1.2, 1);
      root.add(shadow);
    } else if (category === 'helicopter') {
      // Flyable City Helicopter (4 Seats!)
      addBox(bodyPivot, 0.12, 0.1, 3.6, this.darkMetalMat, -0.95, 0.1, -0.1);
      addBox(bodyPivot, 0.12, 0.1, 3.6, this.darkMetalMat, 0.95, 0.1, -0.1);
      addBox(bodyPivot, 0.1, 0.65, 0.1, this.darkMetalMat, -0.82, 0.4, -0.85, 0, 0, -0.2);
      addBox(bodyPivot, 0.1, 0.65, 0.1, this.darkMetalMat, 0.82, 0.4, -0.85, 0, 0, 0.2);
      addBox(bodyPivot, 0.1, 0.65, 0.1, this.darkMetalMat, -0.82, 0.4, 0.75, 0, 0, -0.2);
      addBox(bodyPivot, 0.1, 0.65, 0.1, this.darkMetalMat, 0.82, 0.4, 0.75, 0, 0, 0.2);

      addBox(bodyPivot, 1.85, 0.48, 3.2, paintMat, 0, 0.85, -0.1);
      addBox(bodyPivot, 1.85, 0.2, 3.0, paintMat, 0, 2.04, 0);
      addBox(bodyPivot, 1.72, 0.95, 1.45, this.glassMat, 0, 1.48, -1.25, 0.22, 0, 0);
      addBox(bodyPivot, 1.9, 0.28, 2.75, accentMat, 0, 1.05, 0.05);
      addBucketSeat(-0.46, 0.96, -0.45);
      addBucketSeat(0.46, 0.96, -0.45);
      addBucketSeat(-0.46, 0.96, 0.45);
      addBucketSeat(0.46, 0.96, 0.45);

      addBox(bodyPivot, 0.42, 0.45, 3.6, paintMat, 0, 1.56, 3.05);
      addBox(bodyPivot, 0.14, 1.15, 0.65, accentMat, 0, 2.02, 4.68, -0.2, 0, 0);
      addBox(bodyPivot, 0.24, 0.55, 0.24, this.darkMetalMat, 0, 2.38, 0);

      const mainRotor = new THREE.Group();
      mainRotor.position.set(0, 2.66, 0);
      addBox(mainRotor, 7.6, 0.06, 0.28, this.darkMetalMat, 0, 0, 0);
      addBox(mainRotor, 0.28, 0.06, 7.6, this.darkMetalMat, 0, 0, 0);
      bodyPivot.add(mainRotor);
      rotors.push(mainRotor);

      const tailRotor = new THREE.Group();
      tailRotor.position.set(0.16, 2.0, 4.72);
      addBox(tailRotor, 0.06, 1.25, 0.14, this.chromeMat, 0, 0, 0);
      bodyPivot.add(tailRotor);
      rotors.push(tailRotor);

      addBox(bodyPivot, 0.35, 0.2, 0.15, this.headlightMat, 0, 0.85, -1.85);
      if (canDropMissiles) {
        // Apache Military Stub Wings + Under-wing Missile Pods
        addBox(bodyPivot, 4.4, 0.16, 0.72, paintMat, 0, 1.08, -0.15);
        for (const mx of [-1.65, 1.65]) {
          addBox(bodyPivot, 0.44, 0.42, 1.35, this.darkMetalMat, mx, 0.86, -0.2);
          addBox(bodyPivot, 0.26, 0.26, 0.35, this.flameMat, mx, 0.86, -0.95);
        }
        addBox(bodyPivot, 0.2, 0.2, 1.2, this.darkMetalMat, 0, 0.56, -2.05);
      }
      seatAnchor.set(-0.46, 0.92, -0.4);
      seatAnchors = [
        new THREE.Vector3(-0.46, 0.92, -0.4),
        new THREE.Vector3(0.46, 0.92, -0.4),
        new THREE.Vector3(-0.46, 0.92, 0.48),
        new THREE.Vector3(0.46, 0.92, 0.48),
      ];
      root.add(createContactShadow(2.9));
    } else if (category === 'plane') {
      // Flyable Aero Stunt Plane / Stealth Fighter Jet (2 Tandem Seats)
      addBox(bodyPivot, 1.25, 1.15, 5.2, paintMat, 0, 1.25, 0);
      addBox(bodyPivot, 1.1, 0.65, 1.95, this.glassMat, 0, 1.92, -0.2);
      addBox(bodyPivot, 8.6, 0.18, 1.65, accentMat, 0, 1.35, -0.55);
      addBox(bodyPivot, 2.8, 0.14, 0.78, accentMat, 0, 1.5, 2.35);
      addBox(bodyPivot, 0.16, 1.55, 1.05, paintMat, 0, 2.15, 2.32, -0.18, 0, 0);
      if (canDropMissiles) {
        for (const mx of [-2.5, 2.5]) {
          addBox(bodyPivot, 0.32, 0.32, 1.65, this.darkMetalMat, mx, 1.06, -0.6);
          addBox(bodyPivot, 0.22, 0.22, 0.38, this.flameMat, mx, 1.06, -1.52);
        }
        // Afterburner exhaust glow
        addBox(bodyPivot, 0.72, 0.52, 0.35, this.flameMat, 0, 1.25, 2.75);
      }
      for (const lx of [-0.95, 0.95]) {
        addBox(bodyPivot, 0.12, 0.75, 0.14, this.darkMetalMat, lx, 0.6, -1.1);
        const w = new THREE.Mesh(this.scooterWheelGeo, this.tireMat);
        w.position.set(lx, 0.28, -1.1);
        bodyPivot.add(w);
        wheels.push(w);
      }
      const prop = new THREE.Group();
      prop.position.set(0, 1.25, -2.7);
      addBox(prop, 2.1, 0.14, 0.06, this.chromeMat, 0, 0, 0);
      addBox(prop, 0.14, 2.1, 0.06, this.chromeMat, 0, 0, 0);
      bodyPivot.add(prop);
      rotors.push(prop);
      seatAnchor.set(0, 1.35, -0.45);
      seatAnchors = [new THREE.Vector3(0, 1.35, -0.45), new THREE.Vector3(0, 1.35, 0.35)];
      root.add(createContactShadow(3.6));
    } else if (category === 'police') {
      // Police Patrol SUV (4-Seat + Clear Glass + Steering Cockpit + Red/Blue Lightbar!)
      addBox(bodyPivot, 2.22, 0.62, 4.45, paintMat, 0, 0.72, 0);
      addBox(bodyPivot, 2.26, 0.24, 4.48, accentMat, 0, 0.76, 0);
      addBox(bodyPivot, 2.08, 0.34, 1.35, paintMat, 0, 1.12, -1.5);
      for (const px of [-0.96, 0.96]) {
        addBox(bodyPivot, 0.11, 0.82, 0.12, paintMat, px, 1.48, -0.75, 0.2, 0, 0);
        addBox(bodyPivot, 0.11, 0.82, 0.14, accentMat, px, 1.48, 0.28);
        addBox(bodyPivot, 0.12, 0.82, 0.22, paintMat, px, 1.48, 1.45);
      }
      addBox(bodyPivot, 2.02, 0.12, 2.42, paintMat, 0, 1.9, 0.32);
      addBox(bodyPivot, 1.82, 0.68, 0.05, this.glassMat, 0, 1.48, -0.75, 0.2, 0, 0);
      addBox(bodyPivot, 0.04, 0.64, 2.15, this.glassMat, -0.97, 1.48, 0.35);
      addBox(bodyPivot, 0.04, 0.64, 2.15, this.glassMat, 0.97, 1.48, 0.35);
      addBucketSeat(-0.5, 0.7, -0.18);
      addBucketSeat(0.5, 0.7, -0.18);
      addBucketSeat(-0.5, 0.72, 0.74);
      addBucketSeat(0.5, 0.72, 0.74);
      steeringWheel = addSteeringCockpit(-0.5, 0.94, -0.22);

      addBox(bodyPivot, 0.58, 0.2, 0.26, this.taillightMat, -0.34, 2.04, 0.12);
      addBox(bodyPivot, 0.58, 0.2, 0.26, this.neonMat, 0.34, 2.04, 0.12);
      for (const sx of [-0.72, 0.72]) {
        addBox(bodyPivot, 0.42, 0.22, 0.1, this.headlightMat, sx, 0.84, -2.25);
        addBox(bodyPivot, 0.42, 0.2, 0.1, this.taillightMat, sx, 0.84, 2.25);
      }
      for (const [idx, [wx, wz]] of (
        [
          [-1.14, -1.34],
          [1.14, -1.34],
          [-1.14, 1.34],
          [1.14, 1.34],
        ] as const
      ).entries()) {
        const pivot = new THREE.Group();
        pivot.position.set(wx, 0.42, wz);
        const w = new THREE.Group();
        w.add(new THREE.Mesh(this.carWheelGeo, this.tireMat));
        w.add(new THREE.Mesh(this.carRimGeo, this.chromeMat));
        pivot.add(w);
        bodyPivot.add(pivot);
        wheels.push(w);
        if (idx < 2) frontWheelPivots.push(pivot);
      }
      seatAnchor.set(-0.5, 0.64, -0.14);
      seatAnchors = [
        new THREE.Vector3(-0.5, 0.64, -0.14),
        new THREE.Vector3(0.5, 0.64, -0.14),
        new THREE.Vector3(-0.5, 0.66, 0.76),
        new THREE.Vector3(0.5, 0.66, 0.76),
      ];
      const shadow = createContactShadow(2.35);
      shadow.scale.set(0.75, 1.18, 1);
      root.add(shadow);
    } else if (category === 'tank') {
      // Articulated Heavy Battle Tank with 360-degree Rotating Turret Pivot (2 Crew Seats)
      addBox(bodyPivot, 2.85, 0.96, 5.0, paintMat, 0, 0.74, 0);
      addBox(bodyPivot, 2.95, 0.25, 4.9, this.darkMetalMat, 0, 1.24, 0.05);
      // Heavy Armored Treads + Side Skirts
      addBox(bodyPivot, 0.58, 0.76, 5.2, this.tireMat, -1.5, 0.44, 0);
      addBox(bodyPivot, 0.58, 0.76, 5.2, this.tireMat, 1.5, 0.44, 0);
      addBox(bodyPivot, 0.14, 0.48, 5.24, accentMat, -1.78, 0.62, 0);
      addBox(bodyPivot, 0.14, 0.48, 5.24, accentMat, 1.78, 0.62, 0);
      addBox(bodyPivot, 0.35, 0.2, 0.1, this.headlightMat, -0.9, 0.92, -2.52);
      addBox(bodyPivot, 0.35, 0.2, 0.1, this.headlightMat, 0.9, 0.92, -2.52);

      // Independent 360 Rotating Turret Pivot!
      turretPivot = new THREE.Group();
      turretPivot.position.set(0, 1.38, 0.1);
      addBox(turretPivot, 2.05, 0.74, 2.35, paintMat, 0, 0.32, 0);
      addBox(turretPivot, 1.65, 0.2, 1.9, accentMat, 0, 0.72, 0.15);
      addBox(turretPivot, 0.62, 0.24, 0.62, this.darkMetalMat, -0.45, 0.85, 0.3);
      // Main 120mm Cannon Barrel + Muzzle Brake pointing along -Z
      addBox(turretPivot, 0.28, 0.28, 3.85, this.darkMetalMat, 0, 0.36, -2.35);
      addBox(turretPivot, 0.4, 0.38, 0.45, accentMat, 0, 0.36, -4.15);
      bodyPivot.add(turretPivot);

      seatAnchor.set(0, 1.35, 0.1);
      seatAnchors = [new THREE.Vector3(-0.4, 1.35, 0.1), new THREE.Vector3(0.4, 1.35, 0.1)];
      root.add(createContactShadow(3.1));
    } else if (category === 'truck') {
      // Heavy Cargo Truck (4 Crew Seats)
      const fallback = new THREE.Group();
      addBox(fallback, 2.4, 1.6, 2.2, paintMat, 0, 1.25, -1.9);
      addBox(fallback, 2.5, 2.3, 4.4, accentMat, 0, 1.7, 1.35);
      bodyPivot.add(fallback);
      import('@/lib/three/glbLibrary').then(({ instantiateStaticGlb }) => {
        instantiateStaticGlb('/models/truck-red.glb', {
          targetHeight: 2.8,
          yawOffset: Math.PI,
          castShadow: false,
        })
          .then((glb) => {
            bodyPivot.remove(fallback);
            bodyPivot.add(glb);
          })
          .catch(() => {});
      });
      seatAnchor.set(-0.52, 1.15, -1.7);
      seatAnchors = [
        new THREE.Vector3(-0.52, 1.15, -1.7),
        new THREE.Vector3(0.52, 1.15, -1.7),
        new THREE.Vector3(-0.52, 1.2, 0.4),
        new THREE.Vector3(0.52, 1.2, 0.4),
      ];
      root.add(createContactShadow(3.0));
    }

    return {
      root,
      bodyPivot,
      turretPivot,
      paintMat,
      wheels,
      frontWheelPivots,
      steeringWheel,
      rotors,
      seatAnchor,
      seatAnchors,
      dispose: () => {
        paintMat.dispose();
        accentMat.dispose();
      },
    };
  }

  public dispose() {
    this.ownedGeometries.forEach((g) => g.dispose());
    this.ownedMaterials.forEach((m) => m.dispose());
  }
}

/**
 * Enterable White Modern Safehouse Mansion + Interior Bedroom (with 3D Bed!) + Turquoise Swimming Pool
 * Positioned at world (0, 0, -2), doorway open at local z = +2.2 (x: 0.4..4.0) so players walk freely inside!
 */
export function createIndianSafehouse(): THREE.Group {
  const group = new THREE.Group();

  const whiteWall = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const warmStone = new THREE.MeshLambertMaterial({ color: 0xd6d3d1 });
  const roomFloorMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
  const accentDark = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const mattressMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
  const blanketMat = new THREE.MeshLambertMaterial({ color: 0x2563eb });
  const pillowMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const rugMat = new THREE.MeshLambertMaterial({ color: 0xbe123c });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.14,
    metalness: 0.72,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.12,
    transparent: true,
    opacity: 0.55,
  });
  const poolWater = new THREE.MeshLambertMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 0.25,
  });

  // Ground courtyard terrace pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.16, 24), warmStone);
  pad.position.set(0, 0.08, 0);
  pad.receiveShadow = true;
  group.add(pad);

  // Interior Bedroom Floor (local x: -10..+6, z: -9.5..+2.2)
  const innerFloor = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.06, 11.2), roomFloorMat);
  innerFloor.position.set(-2, 0.18, -3.5);
  group.add(innerFloor);

  // Interior Cozy Rug
  const rug = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.04, 4.2), rugMat);
  rug.position.set(-1.5, 0.22, -3.0);
  group.add(rug);

  // Hollow Ground-Floor Walls (Exact Doorway Opening at local x: 0.4..4.0, z: +2.2!)
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(16, 4.6, 0.5), whiteWall);
  wallBack.position.set(-2, 2.3, -9.2);
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 11.8), whiteWall);
  wallLeft.position.set(-9.75, 2.3, -3.5);
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.6, 11.8), whiteWall);
  wallRight.position.set(5.75, 2.3, -3.5);
  const wallFrontLeft = new THREE.Mesh(new THREE.BoxGeometry(10.2, 4.6, 0.5), whiteWall);
  wallFrontLeft.position.set(-4.85, 2.3, 2.2);
  const wallFrontRight = new THREE.Mesh(new THREE.BoxGeometry(2.0, 4.6, 0.5), whiteWall);
  wallFrontRight.position.set(4.9, 2.3, 2.2);
  const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.3, 0.55), whiteWall);
  doorLintel.position.set(2.2, 3.95, 2.2);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.18, 0.65), woodMat);
  doorFrame.position.set(2.2, 3.25, 2.2);

  // Large Panoramic Window on Front-Left Wall
  const win1 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.4, 0.56), glassMat);
  win1.position.set(-4.8, 2.4, 2.2);

  // Ground-floor Ceiling / Floor2 Base
  const ceiling1 = new THREE.Mesh(new THREE.BoxGeometry(16, 0.35, 11.8), whiteWall);
  ceiling1.position.set(-2, 4.6, -3.5);
  group.add(wallBack, wallLeft, wallRight, wallFrontLeft, wallFrontRight, doorLintel, doorFrame, win1, ceiling1);

  // Visible 3D King Bed + Pillows + Blanket + Nightstand & Warm Lamp inside Bedroom!
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 3.4), woodMat);
  bedBase.position.set(-5.8, 0.4, -6.2);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.35, 0.22), woodMat);
  headboard.position.set(-5.8, 0.9, -7.85);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 3.2), mattressMat);
  mattress.position.set(-5.8, 0.72, -6.15);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.16, 2.0), blanketMat);
  blanket.position.set(-5.8, 0.84, -5.5);
  const pillowL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.55), pillowMat);
  pillowL.position.set(-6.35, 0.92, -7.35);
  const pillowR = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.55), pillowMat);
  pillowR.position.set(-5.25, 0.92, -7.35);
  const nightstand = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.75), woodMat);
  nightstand.position.set(-3.9, 0.52, -7.45);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.38, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lampShade.position.set(-3.9, 1.12, -7.45);
  const ceilingLight = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.12, 1.4),
    new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
  );
  ceilingLight.position.set(-2, 4.38, -3.5);
  group.add(bedBase, headboard, mattress, blanket, pillowL, pillowR, nightstand, lampShade, ceilingLight);

  // Second floor cantilevered modern block
  const floor2 = new THREE.Mesh(new THREE.BoxGeometry(13.5, 4.2, 10.5), whiteWall);
  floor2.position.set(-1.2, 6.8, -3.2);
  floor2.castShadow = true;
  floor2.receiveShadow = true;
  group.add(floor2);

  // Roof parapet dark trim
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.45, 11.2), accentDark);
  roofTrim.position.set(-1.2, 9.05, -3.2);
  group.add(roofTrim);

  // Balcony deck & glass railing
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.3, 3.2), accentDark);
  balcony.position.set(1.5, 4.65, 3.2);
  group.add(balcony);

  const balconyGlass = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.0, 0.12), glassMat);
  balconyGlass.position.set(1.5, 5.25, 4.72);
  group.add(balconyGlass);

  const win2 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.4, 0.15), glassMat);
  win2.position.set(0.8, 6.7, 2.12);
  group.add(win2);

  // Courtyard Swimming Pool on the right
  const poolRim = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 10.2), whiteWall);
  poolRim.position.set(9.8, 0.18, -1.0);
  group.add(poolRim);

  const pool = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.28, 9.2), poolWater);
  pool.position.set(9.8, 0.2, -1.0);
  group.add(pool);

  // Compound Boundary Walls + Front Gate Pillars (Authentic Villa Courtyard!)
  const cWallBack = new THREE.Mesh(new THREE.BoxGeometry(28.2, 1.9, 0.45), whiteWall);
  cWallBack.position.set(0, 0.95, -12.0);
  const cWallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.9, 24.0), whiteWall);
  cWallLeft.position.set(-14.0, 0.95, 0);
  const cWallRight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.9, 24.0), whiteWall);
  cWallRight.position.set(14.0, 0.95, 0);
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.7, 1.1), accentDark);
  pillarL.position.set(-8.5, 1.35, 11.8);
  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.7, 1.1), accentDark);
  pillarR.position.set(8.5, 1.35, 11.8);
  const gateLampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const lampL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.55), gateLampMat);
  lampL.position.set(-8.5, 2.86, 11.8);
  const lampR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.55), gateLampMat);
  lampR.position.set(8.5, 2.86, 11.8);
  group.add(cWallBack, cWallLeft, cWallRight, pillarL, pillarR, lampL, lampR);

  return group;
}

/**
 * Iconic Bangladesh Express 3-Car Passenger Train (Green & Red Locomotive + Coaches)
 */
export function createIndianExpressTrain(): THREE.Group {
  const group = new THREE.Group();

  const locoMat = new THREE.MeshLambertMaterial({ color: 0x059669 });
  const coachGreen = new THREE.MeshLambertMaterial({ color: 0x047857 });
  const stripeRed = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const stripeGold = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });

  const makeCar = (zOffset: number, isLoco: boolean) => {
    const car = new THREE.Group();
    const len = 13.5;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.3, len), isLoco ? locoMat : coachGreen);
    hull.position.y = 2.0;
    hull.castShadow = true;
    car.add(hull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.48, len + 0.04), stripeRed);
    stripe.position.y = 1.65;
    car.add(stripe);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.14, len + 0.06), stripeGold);
    trim.position.y = 1.98;
    car.add(trim);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.28, len - 0.2), roofMat);
    roof.position.y = 3.74;
    car.add(roof);

    const windows = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.85, len - 2.0), glassMat);
    windows.position.y = 2.68;
    car.add(windows);

    if (isLoco) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.14), lightMat);
      hl.position.set(0, 1.25, -len / 2 - 0.05);
      car.add(hl);
    }

    car.position.z = zOffset;
    group.add(car);
  };

  makeCar(-14.5, true);
  makeCar(0, false);
  makeCar(14.5, false);

  return group;
}

/**
 * Modern Glass-Front Bike & Car Showroom Landmark
 */
export function createVehicleShowroom(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.8,
  });
  const signMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  const hall = new THREE.Mesh(new THREE.BoxGeometry(20, 8.2, 18), wallMat);
  hall.position.y = 4.1;
  hall.castShadow = true;
  g.add(hall);

  const glassFront = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.4, 15.2), glassMat);
  glassFront.position.set(-10.05, 3.0, 0);
  g.add(glassFront);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(21.4, 0.75, 19.4), baseMat);
  canopy.position.y = 8.4;
  g.add(canopy);

  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 11.5), signMat);
  sign.position.set(-10.5, 7.6, 0);
  g.add(sign);

  return g;
}

/**
 * City Hospital Landmark with Red Cross Emblem & Rooftop Helipad
 */
export function createCityHospital(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x475569 });

  const main = new THREE.Mesh(new THREE.BoxGeometry(22, 14, 18), whiteMat);
  main.position.y = 7;
  main.castShadow = true;
  g.add(main);

  // Red Cross on East Wall facing Avenue
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 1.4), redMat);
  crossV.position.set(11.1, 9.5, 0);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, 4.4), redMat);
  crossH.position.set(11.1, 9.5, 0);
  g.add(crossV, crossH);

  // Window bands
  for (const wy of [3.5, 7.2, 11.2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(22.2, 1.1, 14.5), glassMat);
    band.position.y = wy;
    g.add(band);
  }

  // Rooftop Helipad Pad
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 0.25, 16), roofMat);
  pad.position.set(0, 14.15, 0);
  g.add(pad);

  return g;
}

/**
 * Police Station Landmark with Twin Red/Blue Roof Beacons
 */
export function createPoliceStation(): THREE.Group {
  const g = new THREE.Group();
  const navyMat = new THREE.MeshLambertMaterial({ color: 0x1e3a8a });
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const redGlow = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const blueGlow = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(18, 9, 16), whiteMat);
  body.position.y = 4.5;
  body.castShadow = true;
  g.add(body);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(18.4, 1.6, 16.4), navyMat);
  trim.position.y = 8.4;
  g.add(trim);

  const beaconR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 2.2), redGlow);
  beaconR.position.set(-9.1, 9.5, -1.6);
  const beaconB = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 2.2), blueGlow);
  beaconB.position.set(-9.1, 9.5, 1.6);
  g.add(beaconR, beaconB);

  return g;
}

/**
 * Iconic Yellow Tower Crane & Construction Site Structure
 */
export function createConstructionCrane(): THREE.Group {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshLambertMaterial({ color: 0xeab308 });
  const concreteMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x475569 });

  // Half-built concrete slabs + pillars
  for (let floor = 0; floor < 4; floor++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(15, 0.55, 15), concreteMat);
    slab.position.y = floor * 4.2 + 0.3;
    g.add(slab);
  }
  for (const [px, pz] of [
    [-6.5, -6.5],
    [6.5, -6.5],
    [-6.5, 6.5],
    [6.5, 6.5],
  ]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 16.5, 1.1), concreteMat);
    col.position.set(px, 8.25, pz);
    g.add(col);
  }

  // Tall Yellow Crane Mast + Horizontal Jib Arm
  const mast = new THREE.Mesh(new THREE.BoxGeometry(1.5, 34, 1.5), yellowMat);
  mast.position.set(8.2, 17, 0);
  g.add(mast);

  const jib = new THREE.Mesh(new THREE.BoxGeometry(28, 1.3, 1.3), yellowMat);
  jib.position.set(-1.5, 33.2, 0);
  g.add(jib);

  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.16, 12, 0.16), steelMat);
  cable.position.set(-11, 27, 0);
  g.add(cable);

  return g;
}

/**
 * Parked Commercial Jumbo Jetliner at the International Airport Apron
 */
export function createAirportJetliner(): THREE.Group {
  const g = new THREE.Group();
  const fuselageMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const greenMat = new THREE.MeshLambertMaterial({ color: 0x059669 });
  const redMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.0, 26, 14), fuselageMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 3.2;
  body.castShadow = true;
  g.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.05, 5.2, 14), fuselageMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 3.2, -15.5);
  g.add(nose);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(27, 0.45, 5.4), fuselageMat);
  wings.position.set(0, 2.7, -1.5);
  g.add(wings);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 4.6), greenMat);
  tailFin.position.set(0, 6.2, 11.2);
  g.add(tailFin);

  const tailDot = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.52, 12), redMat);
  tailDot.rotation.z = Math.PI / 2;
  tailDot.position.set(0, 6.6, 11.4);
  g.add(tailDot);

  for (const ex of [-6.8, 6.8]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 3.6, 10), darkMat);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(ex, 1.9, -2.5);
    g.add(engine);
  }

  return g;
}

/**
 * Wearable Dual-Thruster Jetpack attached to runner avatar back when Code 320/330 active
 */
export function createJetpackAttachment(): { group: THREE.Group; flameMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const accent = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });

  const tankGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.54, 10);
  const leftTank = new THREE.Mesh(tankGeo, metal);
  leftTank.position.set(-0.15, 1.12, 0.32);
  const rightTank = new THREE.Mesh(tankGeo, metal);
  rightTank.position.set(0.15, 1.12, 0.32);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.14), accent);
  bridge.position.set(0, 1.22, 0.32);

  const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.65, 8), flameMat);
  flameMesh.rotation.x = Math.PI;
  flameMesh.position.set(0, 0.52, 0.32);
  flameMesh.visible = false;

  group.add(leftTank, rightTank, bridge, flameMesh);
  group.visible = false;
  return { group, flameMesh };
}

/**
 * Jurassic Dino Park Entrance Gate & Perimeter Fence (NW Zone)
 */
export function createJurassicDinoParkGate(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x44403c });
  const timberMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const torchMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const fenceMat = new THREE.MeshLambertMaterial({ color: 0x57534e });

  // Ground dirt clearing inside Dino Park
  const dirt = new THREE.Mesh(
    new THREE.CircleGeometry(33, 28),
    new THREE.MeshLambertMaterial({ color: 0x5c5346 })
  );
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.04;
  g.add(dirt);

  // Iconic Jurassic Twin Stone Arch Pillars at South Entrance (z = +32)
  for (const sx of [-5.2, 5.2]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 9.5, 2.2), stoneMat);
    pillar.position.set(sx, 4.75, 32);
    g.add(pillar);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), torchMat);
    flame.position.set(sx, 10.1, 32);
    g.add(flame);
  }
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.1, 2.4), timberMat);
  archBeam.position.set(0, 8.8, 32);
  g.add(archBeam);

  // Canvas Signboard: "JURASSIC DINO PARK"
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 88);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JURASSIC DINO PARK', 256, 50);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(11.4, 1.85),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  signMesh.position.set(0, 8.8, 33.25);
  g.add(signMesh);

  // Octagonal Perimeter Electric Fence Posts (leaving entrance gap on south)
  const postCount = 24;
  for (let i = 0; i < postCount; i++) {
    const angle = (i / postCount) * Math.PI * 2;
    const px = Math.sin(angle) * 33;
    const pz = Math.cos(angle) * 33;
    if (pz > 28 && Math.abs(px) < 7.5) continue; // Entrance gate opening
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 0.55), fenceMat);
    post.position.set(px, 2.6, pz);
    g.add(post);
  }

  return g;
}

/**
 * Glowing Tactical Weapons & Gear Store Building + Shop Pad
 */
export function createWeaponStoreMesh(): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.65,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 14), wallMat);
  body.position.y = 3.75;
  g.add(body);

  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.7, 14.8), trimMat);
  roofTrim.position.y = 7.6;
  g.add(roofTrim);

  const frontWindow = new THREE.Mesh(new THREE.BoxGeometry(11, 3.6, 0.25), glassMat);
  frontWindow.position.set(0, 2.8, 7.05);
  g.add(frontWindow);

  // Storefront Signboard
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 104);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARSENAL STORE', 256, 56);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 2.1),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  sign.position.set(0, 6.2, 7.2);
  g.add(sign);

  // Glowing green Shop Ring Zone in front of Store entrance
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.3, 24),
    new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.12, 11.0);
  g.add(ring);

  return g;
}

/**
 * Golden-Cyan Random Map Loot Chest (Spawns every 20s)
 */
export function createLootChestMesh(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.25,
    metalness: 0.75,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
  });
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 1.05), baseMat);
  base.position.y = 0.42;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.35, 1.12), goldMat);
  lid.position.y = 0.94;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.8, 1.14), goldMat);
  trim.position.y = 0.62;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.45, 20), auraMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;

  g.add(base, lid, trim, ring);
  return g;
}

/**
 * Curved Protective 3D Gloo Wall Barrier
 */
export function createGlooWallMesh(): THREE.Group {
  const g = new THREE.Group();
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.78,
    roughness: 0.15,
  });
  const frameMat = new THREE.MeshLambertMaterial({ color: 0xe0f2fe });

  const centerPanel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 0.45), shieldMat);
  centerPanel.position.set(0, 1.35, 0);
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.65, 0.45), shieldMat);
  leftWing.position.set(-1.75, 1.32, 0.32);
  leftWing.rotation.y = 0.42;
  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.65, 0.45), shieldMat);
  rightWing.position.set(1.75, 1.32, 0.32);
  rightWing.rotation.y = -0.42;
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 0.52), frameMat);
  topTrim.position.set(0, 2.7, 0);

  g.add(centerPanel, leftWing, rightWing, topTrim);
  return g;
}
