import * as THREE from 'three';
import { CarCustomization, DEFAULT_CAR_CUSTOMIZATION } from './types';

export interface CustomRaceCarRig {
  group: THREE.Group;
  frontWheelPivots: THREE.Group[];
  allWheels: THREE.Group[];
  flames: { left: THREE.Mesh; right: THREE.Mesh };
  rebuildParts: (cfg: CarCustomization) => void;
}

const UNDERGLOW_HEX: Record<CarCustomization['underglow'], number> = {
  none: 0x000000,
  amber: 0xf59e0b,
  cyan: 0x06b6d4,
  emerald: 0x10b981,
  crimson: 0xf43f5e,
};

function buildWheelMesh(rimType: CarCustomization['rims'], accentHex: string): THREE.Group {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    roughness: 0.85,
    metalness: 0.1,
  });
  const rimColor =
    rimType === 'mesh-gold'
      ? 0xfbbf24
      : rimType === 'aero-disc'
      ? 0x1e293b
      : rimType === 'deep-dish'
      ? 0xe2e8f0
      : new THREE.Color(accentHex).getHex();

  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.25,
    metalness: 0.88,
  });

  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.34, 18),
    tireMat
  );
  tire.rotation.z = Math.PI / 2;
  wheel.add(tire);

  const hubRadius = rimType === 'deep-dish' ? 0.3 : 0.27;
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(hubRadius, hubRadius, 0.36, 14),
    rimMat
  );
  rim.rotation.z = Math.PI / 2;
  wheel.add(rim);

  if (rimType === 'sport-5' || rimType === 'mesh-gold') {
    const spokeCount = rimType === 'mesh-gold' ? 8 : 5;
    for (let i = 0; i < spokeCount; i++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.05, 0.44),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.7 })
      );
      spoke.rotation.x = (i * Math.PI) / spokeCount;
      wheel.add(spoke);
    }
  }
  return wheel;
}

export function createCustomRaceCar(
  initialConfig: CarCustomization = DEFAULT_CAR_CUSTOMIZATION
): CustomRaceCarRig {
  const group = new THREE.Group();
  const bodyContainer = new THREE.Group();
  group.add(bodyContainer);

  const frontWheelPivots: THREE.Group[] = [];
  const allWheels: THREE.Group[] = [];

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  const flameLeft = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.75, 8), flameMat);
  flameLeft.rotation.x = Math.PI / 2;
  flameLeft.position.set(-0.42, 0.34, 2.38);
  flameLeft.visible = false;

  const flameRight = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.75, 8), flameMat);
  flameRight.rotation.x = Math.PI / 2;
  flameRight.position.set(0.42, 0.34, 2.38);
  flameRight.visible = false;

  group.add(flameLeft, flameRight);
  const flames = { left: flameLeft, right: flameRight };

  const rebuildParts = (cfg: CarCustomization) => {
    bodyContainer.clear();
    frontWheelPivots.length = 0;
    allWheels.length = 0;

    const paintMat = new THREE.MeshStandardMaterial({
      color: cfg.paintColor || '#EF4444',
      roughness: 0.24,
      metalness: 0.72,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: cfg.accentColor || '#F59E0B',
      roughness: 0.3,
      metalness: 0.65,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.55,
      metalness: 0.45,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.15,
      metalness: 0.9,
      transparent: true,
      opacity: 0.78,
    });

    const widthScale = cfg.bodyKit === 'widebody' ? 1.12 : 1.0;

    // Ground baked contact shadow
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55 * widthScale, 4.9),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.03;
    bodyContainer.add(contactShadow);

    // Lower chassis & sculpted hood
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(1.96 * widthScale, 0.52, 4.35),
      paintMat
    );
    chassis.position.set(0, 0.52, 0);
    bodyContainer.add(chassis);

    const noseSlope = new THREE.Mesh(
      new THREE.BoxGeometry(1.86 * widthScale, 0.34, 1.45),
      paintMat
    );
    noseSlope.position.set(0, 0.58, -1.38);
    noseSlope.rotation.x = 0.14;
    bodyContainer.add(noseSlope);

    // Aerodynamic cabin
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.48, 1.95),
      glassMat
    );
    cabin.position.set(0, 0.96, 0.18);
    bodyContainer.add(cabin);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.12, 1.32),
      paintMat
    );
    roof.position.set(0, 1.21, 0.24);
    bodyContainer.add(roof);

    // Headlights & Taillight bar
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    [-0.68, 0.68].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headMat);
      hl.position.set(hx, 0.55, -2.18);
      bodyContainer.add(hl);
    });
    const tailBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.78 * widthScale, 0.12, 0.08),
      tailMat
    );
    tailBar.position.set(0, 0.62, 2.18);
    bodyContainer.add(tailBar);

    // Body Kit additions
    if (cfg.bodyKit === 'aero-gt' || cfg.bodyKit === 'widebody') {
      const splitter = new THREE.Mesh(
        new THREE.BoxGeometry(2.14 * widthScale, 0.09, 0.48),
        carbonMat
      );
      splitter.position.set(0, 0.26, -2.15);
      bodyContainer.add(splitter);

      const diffuser = new THREE.Mesh(
        new THREE.BoxGeometry(1.92 * widthScale, 0.14, 0.32),
        carbonMat
      );
      diffuser.position.set(0, 0.26, 2.12);
      bodyContainer.add(diffuser);

      [-1, 1].forEach((side) => {
        const skirt = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.12, 2.55),
          accentMat
        );
        skirt.position.set(side * (1.02 * widthScale), 0.28, 0);
        bodyContainer.add(skirt);
      });
    }

    if (cfg.bodyKit === 'widebody') {
      const archPositions: Array<[number, number]> = [
        [-1.08, -1.35],
        [1.08, -1.35],
        [-1.08, 1.35],
        [1.08, 1.35],
      ];
      for (const [ax, az] of archPositions) {
        const arch = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.36, 1.05),
          paintMat
        );
        arch.position.set(ax, 0.52, az);
        bodyContainer.add(arch);
      }
    }

    // Livery Stripes
    if (cfg.livery === 'racing-twin') {
      [-0.24, 0.24].forEach((sx) => {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.04, 4.18),
          accentMat
        );
        stripe.position.set(sx, 0.8, 0);
        bodyContainer.add(stripe);
        const roofStripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.04, 1.3),
          accentMat
        );
        roofStripe.position.set(sx, 1.27, 0.24);
        bodyContainer.add(roofStripe);
      });
    } else if (cfg.livery === 'side-flash') {
      [-1, 1].forEach((side) => {
        const flash = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 0.16, 3.2),
          accentMat
        );
        flash.position.set(side * (0.99 * widthScale), 0.54, 0.1);
        bodyContainer.add(flash);
      });
    }

    // Hood Scoop
    if (cfg.hoodScoop === 'vented') {
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), carbonMat);
      scoop.position.set(0, 0.81, -1.15);
      bodyContainer.add(scoop);
    } else if (cfg.hoodScoop === 'supercharger') {
      const blower = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.28, 0.72),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 })
      );
      blower.position.set(0, 0.88, -1.15);
      bodyContainer.add(blower);
    }

    // Rear Wings
    if (cfg.wing === 'street-lip') {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 0.28), carbonMat);
      lip.position.set(0, 0.85, 2.02);
      bodyContainer.add(lip);
    } else if (cfg.wing === 'gt-carbon' || cfg.wing === 'twin-aero') {
      [-0.58, 0.58].forEach((px) => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.22), carbonMat);
        pylon.position.set(px, 1.0, 1.96);
        bodyContainer.add(pylon);
      });
      const mainBlade = new THREE.Mesh(
        new THREE.BoxGeometry(2.12 * widthScale, 0.08, 0.42),
        carbonMat
      );
      mainBlade.position.set(0, 1.24, 2.02);
      mainBlade.rotation.x = 0.12;
      bodyContainer.add(mainBlade);

      [-1.06 * widthScale, 1.06 * widthScale].forEach((ex) => {
        const endplate = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.34, 0.52),
          accentMat
        );
        endplate.position.set(ex, 1.22, 2.02);
        bodyContainer.add(endplate);
      });

      if (cfg.wing === 'twin-aero') {
        const upperBlade = new THREE.Mesh(
          new THREE.BoxGeometry(2.04 * widthScale, 0.07, 0.3),
          accentMat
        );
        upperBlade.position.set(0, 1.42, 2.08);
        upperBlade.rotation.x = 0.16;
        bodyContainer.add(upperBlade);
      }
    }

    // Exhaust tips
    const tipMat = new THREE.MeshStandardMaterial({
      color: cfg.exhaust === 'quad-titanium' ? 0x60a5fa : 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.2,
    });
    const exPositions =
      cfg.exhaust === 'single'
        ? [0.45]
        : cfg.exhaust === 'dual-chrome'
        ? [-0.42, 0.42]
        : [-0.56, -0.34, 0.34, 0.56];
    for (const ex of exPositions) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 10), tipMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.32, 2.22);
      bodyContainer.add(pipe);
    }

    // Underglow strip
    if (cfg.underglow !== 'none') {
      const glowHex = UNDERGLOW_HEX[cfg.underglow];
      const glowMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.25 * widthScale, 4.45),
        new THREE.MeshBasicMaterial({
          color: glowHex,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      );
      glowMesh.rotation.x = -Math.PI / 2;
      glowMesh.position.y = 0.04;
      bodyContainer.add(glowMesh);
    }

    // 4 Wheels (Front have Y steer pivots)
    const wheelX = 1.02 * widthScale;
    const wheelLayout: Array<{ x: number; z: number; front: boolean }> = [
      { x: -wheelX, z: -1.36, front: true },
      { x: wheelX, z: -1.36, front: true },
      { x: -wheelX, z: 1.36, front: false },
      { x: wheelX, z: 1.36, front: false },
    ];

    for (const wl of wheelLayout) {
      const wMesh = buildWheelMesh(cfg.rims, cfg.accentColor);
      if (wl.front) {
        const pivot = new THREE.Group();
        pivot.position.set(wl.x, 0.42, wl.z);
        pivot.add(wMesh);
        bodyContainer.add(pivot);
        frontWheelPivots.push(pivot);
      } else {
        wMesh.position.set(wl.x, 0.42, wl.z);
        bodyContainer.add(wMesh);
      }
      allWheels.push(wMesh);
    }
  };

  rebuildParts(initialConfig);

  return {
    group,
    frontWheelPivots,
    allWheels,
    flames,
    rebuildParts,
  };
}
