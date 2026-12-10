import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface StudioRendererBundle {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  scheduleNextFrame: (cb: () => void) => void;
  cancelPendingFrame: () => void;
  dispose: () => void;
}

export function createStudioRenderer(
  container: HTMLElement,
  scene: THREE.Scene
): StudioRendererBundle {
  const isSoftwareGl = detectSoftwareWebGL();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const width = Math.max(320, container.clientWidth);
  const height = Math.max(240, container.clientHeight);
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  // Zero-dependency procedural studio environment map on every device
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  let frameId = 0;
  let timerId = 0;
  let disposed = false;

  const afterDraw = (cb: () => void) => {
    if (disposed) return;
    const gl = renderer.getContext() as WebGL2RenderingContext | null;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    } else {
      timerId = window.setTimeout(cb, 80);
    }
  };

  const scheduleNextFrame = (cb: () => void) => {
    if (disposed) return;
    if (isSoftwareGl) {
      afterDraw(cb);
    } else {
      frameId = window.requestAnimationFrame(cb);
    }
  };

  const cancelPendingFrame = () => {
    if (frameId) window.cancelAnimationFrame(frameId);
    if (timerId) window.clearTimeout(timerId);
    frameId = 0;
    timerId = 0;
  };

  const dispose = () => {
    disposed = true;
    cancelPendingFrame();
    envTex.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    renderer,
    isSoftwareGl,
    scheduleNextFrame,
    cancelPendingFrame,
    dispose,
  };
}

export function createLabelSprite(text: string, accentHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(11, 17, 32, 0.85)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 44, 10);
    ctx.fill();

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 14), 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.2, 0.55, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export function createContactShadow(radius = 0.7): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0,0,0,0.52)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

export interface RunnerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hoverboard: THREE.Group;
  shadow: THREE.Mesh;
}

/**
 * Composite 10-part procedural low-poly character rig pivoted at bottom-center (y = 0).
 */
export function createRunnerAvatar(colorHex: string, label: string): RunnerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.45,
    metalness: 0.1,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.8,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf1c27d,
    roughness: 0.72,
    metalness: 0.0,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.5,
    metalness: 0.05,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.55,
    metalness: 0.35,
  });

  // Torso jacket
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), jacketMat);
  torso.position.y = 1.06;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Collar / hoodie trim
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.4), packMat);
  collar.position.set(0, 1.42, 0.02);
  bodyGroup.add(collar);

  // Backpack
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.22), packMat);
  backpack.position.set(0, 1.08, 0.27);
  backpack.castShadow = true;
  bodyGroup.add(backpack);

  // Head + Cap + Visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  head.position.y = 1.68;
  head.castShadow = true;
  bodyGroup.add(head);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.48), jacketMat);
  cap.position.set(0, 1.9, -0.04);
  bodyGroup.add(cap);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.08), visorMat);
  visor.position.set(0, 1.71, -0.21);
  bodyGroup.add(visor);

  // Arms (pivoted at shoulder)
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.42, 1.34, 0);
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), jacketMat);
    armMesh.position.y = -0.24;
    armMesh.castShadow = true;
    pivot.add(armMesh);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.15), skinMat);
    hand.position.y = -0.55;
    pivot.add(hand);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Legs (pivoted at hip)
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.17, 0.7, 0);
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.22), pantsMat);
    legMesh.position.y = -0.28;
    legMesh.castShadow = true;
    pivot.add(legMesh);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.34), shoeMat);
    shoe.position.set(0, -0.62, -0.05);
    pivot.add(shoe);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Hoverboard (visible during Turbo Dash burst)
  const hoverboard = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.1, 1.5),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.2,
      metalness: 0.75,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
    })
  );
  deck.position.y = 0.08;
  hoverboard.add(deck);
  hoverboard.visible = false;
  root.add(hoverboard);

  // Floating player tag
  const sprite = createLabelSprite(label, colorHex);
  sprite.position.set(0, 2.55, 0);
  root.add(sprite);

  // Contact shadow
  const shadow = createContactShadow(0.65);
  root.add(shadow);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hoverboard,
    shadow,
  };
}

/**
 * Composite 8-part procedural low-poly Subway Train Car pivoted at bottom-center (y = 0).
 */
export function createSubwayTrainCar(
  primaryHex: number,
  stripeHex: number,
  length = 14
): THREE.Group {
  const group = new THREE.Group();
  const width = 2.65;
  const height = 3.1;

  const hullMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.42,
    metalness: 0.35,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.65,
    metalness: 0.2,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeHex,
    roughness: 0.3,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.85,
  });
  const bogieMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.85,
    metalness: 0.45,
  });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Undercarriage bogie frame
  const bogie = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.35, 0.48, length - 0.8),
    bogieMat
  );
  bogie.position.y = 0.24;
  group.add(bogie);

  // Main car hull
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(width, height - 0.65, length),
    hullMat
  );
  hull.position.y = 0.48 + (height - 0.65) / 2;
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Colored racing stripe along both sides
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.04, 0.34, length + 0.02),
    stripeMat
  );
  stripe.position.y = 1.35;
  group.add(stripe);

  // Roof deck (walkable / surfable!)
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.22, 0.2, length - 0.2),
    roofMat
  );
  roof.position.y = height - 0.08;
  roof.receiveShadow = true;
  group.add(roof);

  // Roof AC units
  for (let i = -1; i <= 1; i += 2) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 2.2), bogieMat);
    ac.position.set(0, height + 0.08, i * (length * 0.24));
    group.add(ac);
  }

  // Front & back cab windshields
  const frontGlass = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.45, 0.9, 0.08),
    glassMat
  );
  frontGlass.position.set(0, 2.22, length / 2 + 0.01);
  group.add(frontGlass);

  const backGlass = frontGlass.clone();
  backGlass.position.z = -length / 2 - 0.01;
  group.add(backGlass);

  // Side window strip
  const sideWindows = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.05, 0.72, length - 1.8),
    glassMat
  );
  sideWindows.position.y = 2.18;
  group.add(sideWindows);

  // Dual glowing headlights on front (+Z faces camera/player)
  for (const sx of [-0.75, 0.75]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.1), lightMat);
    hl.position.set(sx, 1.0, length / 2 + 0.03);
    group.add(hl);
  }

  return group;
}

/**
 * Composite 10-part low-poly City Vehicle pivoted at bottom-center (y = 0).
 */
export function createLowPolyCar(colorHex: string): {
  root: THREE.Group;
  wheels: THREE.Mesh[];
} {
  const root = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.28,
    metalness: 0.45,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.75,
    metalness: 0.2,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.9,
    metalness: 0.05,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.0,
  });

  // Lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 4.3), bodyMat);
  chassis.position.y = 0.68;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);

  // Bumper skirt
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.2, 4.42), trimMat);
  skirt.position.y = 0.34;
  root.add(skirt);

  // Upper cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 2.2), bodyMat);
  cabin.position.set(0, 1.32, 0.15);
  cabin.castShadow = true;
  root.add(cabin);

  // Windshield & rear glass
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.5, 2.28), cabinMat);
  glass.position.set(0, 1.32, 0.15);
  root.add(glass);

  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 1.85), cabinMat);
  sideGlass.position.set(0, 1.32, 0.15);
  root.add(sideGlass);

  // Rear spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.34), trimMat);
  spoiler.position.set(0, 1.18, 1.92);
  root.add(spoiler);

  // Headlights (-Z is forward!)
  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.08), headlightMat);
    hl.position.set(sx, 0.72, -2.16);
    root.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.08), taillightMat);
    tl.position.set(sx, 0.76, 2.16);
    root.add(tl);
  }

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelOffsets: [number, number, number][] = [
    [-1.08, 0.38, -1.3],
    [1.08, 0.38, -1.3],
    [-1.08, 0.38, 1.3],
    [1.08, 0.38, 1.3],
  ];
  for (const [wx, wy, wz] of wheelOffsets) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    root.add(w);
    wheels.push(w);
  }

  // Contact shadow
  const shadow = createContactShadow(2.2);
  shadow.scale.set(0.7, 1.15, 1);
  root.add(shadow);

  return { root, wheels };
}

/**
 * Composite 8-part low-poly Bumper Kart for Bumper Ring 3D.
 */
export function createBumperKart(colorHex: string, label: string): THREE.Group {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.3,
    metalness: 0.45,
  });
  const bumperMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
    metalness: 0.15,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(colorHex),
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    metalness: 0.3,
  });

  // Rubber outer bumper ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.26, 10, 22), bumperMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.34;
  ring.castShadow = true;
  root.add(ring);

  // Glowing accent strip around ring
  const strip = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.06, 8, 22), glowMat);
  strip.rotation.x = Math.PI / 2;
  strip.position.y = 0.44;
  root.add(strip);

  // Inner sculpted chassis hull
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.0, 0.56, 16), bodyMat);
  hull.position.y = 0.42;
  hull.castShadow = true;
  root.add(hull);

  // Seat backrest
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.65, 0.22), bumperMat);
  seat.position.set(0, 0.85, 0.35);
  root.add(seat);

  // Driver torso + helmet + visor
  const driverBody = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.52, 0.38), bodyMat);
  driverBody.position.set(0, 0.92, 0.02);
  root.add(driverBody);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), helmetMat);
  helmet.position.set(0, 1.38, 0.02);
  helmet.castShadow = true;
  root.add(helmet);

  // Front nose pointer (-Z is forward)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 4), glowMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0.55, -1.18);
  root.add(nose);

  // Floating player label
  const sprite = createLabelSprite(label, colorHex);
  sprite.position.set(0, 2.25, 0);
  root.add(sprite);

  // Contact shadow
  root.add(createContactShadow(1.3));

  return root;
}
