import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CharacterProfile } from '@/lib/character/characterProfile';

let cachedSoftwareWebGL: boolean | null = null;

export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareWebGL !== null) return cachedSoftwareWebGL;
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareWebGL = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareWebGL = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareWebGL;
  } catch {
    cachedSoftwareWebGL = true;
    return true;
  }
}

export interface StudioRendererOptions {
  maxPixelRatio?: number;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface StudioRendererBundle {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  isContextLost: () => boolean;
  resize: (width: number, height: number) => void;
  scheduleNextFrame: (cb: () => void) => void;
  cancelPendingFrame: () => void;
  dispose: () => void;
}

function createWebGLRendererWithFallback(
  isSoftwareGl: boolean,
  isTouchMobile: boolean
): THREE.WebGLRenderer {
  const attempts: THREE.WebGLRendererParameters[] = [
    {
      antialias: !isSoftwareGl && !isTouchMobile,
      powerPreference: isSoftwareGl ? 'default' : 'high-performance',
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false,
    },
    {
      antialias: false,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false,
    },
    {
      antialias: false,
      powerPreference: 'low-power',
      alpha: false,
      failIfMajorPerformanceCaveat: false,
    },
  ];
  let lastErr: unknown = null;
  for (const params of attempts) {
    try {
      const r = new THREE.WebGLRenderer(params);
      const gl = r.getContext();
      if (gl) return r;
      r.dispose();
    } catch (err) {
      lastErr = err;
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : 'WebGL context creation failed';
  throw new Error(`WebGL unavailable: ${msg}`);
}

export function createStudioRenderer(
  container: HTMLElement,
  scene: THREE.Scene,
  options?: StudioRendererOptions
): StudioRendererBundle {
  const isSoftwareGl = detectSoftwareWebGL();
  const isTouchMobile =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth < 900);
  const renderer = createWebGLRendererWithFallback(isSoftwareGl, isTouchMobile);

  try {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const maxDpr = options?.maxPixelRatio ?? (isTouchMobile ? 1.0 : 1.35);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr)
    );
    renderer.shadowMap.enabled = false;
  } catch {
    // Ignore optional renderer configuration issues on constrained WebGL contexts
  }

  const width = Math.max(320, container.clientWidth);
  const height = Math.max(240, container.clientHeight);
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  // Zero-dependency procedural studio environment map on hardware GPUs
  let envTex: THREE.Texture | null = null;
  if (!isSoftwareGl && !isTouchMobile) {
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();
    } catch {
      envTex = null;
    }
  }

  let frameId = 0;
  let timerId = 0;
  let disposed = false;
  let contextLost = false;

  const handleContextLost = (ev: Event) => {
    ev.preventDefault();
    contextLost = true;
    options?.onContextLost?.();
  };

  const handleContextRestored = () => {
    contextLost = false;
    options?.onContextRestored?.();
  };

  renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

  const afterDraw = (cb: () => void) => {
    if (disposed) return;
    try {
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) {
              try { gl.deleteSync(sync); } catch { /* ignore */ }
            }
            return;
          }
          try {
            const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
            if (state === gl.UNSIGNALED) {
              timerId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              timerId = window.setTimeout(cb, 80);
            }
          } catch {
            timerId = window.setTimeout(cb, 80);
          }
        };
        timerId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback to timer delay when fenceSync is unsupported
    }
    timerId = window.setTimeout(cb, 80);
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

  const resize = (nextW: number, nextH: number) => {
    if (disposed || contextLost) return;
    const safeW = Math.max(200, Math.round(nextW));
    const safeH = Math.max(160, Math.round(nextH));
    renderer.setSize(safeW, safeH, false);
  };

  const dispose = () => {
    disposed = true;
    cancelPendingFrame();
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored, false);
    envTex?.dispose();
    try {
      renderer.dispose();
    } catch {
      // Ignore WebGL dispose issues after context loss
    }
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    renderer,
    isSoftwareGl,
    isContextLost: () => contextLost,
    resize,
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
  labelSprite: THREE.Sprite;
}

/**
 * Smooth, anatomically proportioned 3D human character rig pivoted at bottom-center (y = 0).
 * Uses CapsuleGeometry, SphereGeometry, and tapered CylinderGeometry for realistic Play-Store visuals at 60fps.
 */
export function createRunnerAvatar(
  colorHex: string,
  label: string,
  avatar?: CharacterProfile,
  showLabel = true
): RunnerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const jacketMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color(avatar?.shirtColor || colorHex),
  });
  const shirtInnerMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color(avatar?.accentColor || '#F1F5F9'),
  });
  const pantsMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color(avatar?.pantsColor || '#1E293B'),
  });
  const skinMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color(avatar?.skinTone || '#DCA57C'),
  });
  const hairMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color(avatar?.hairColor || '#18181B'),
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: avatar?.accessory === 'visor' ? 0x38bdf8 : 0x090d16,
    emissive: avatar?.accessory === 'visor' ? 0x0284c7 : 0x000000,
    emissiveIntensity: avatar?.accessory === 'visor' ? 0.7 : 0,
    roughness: 0.14,
    metalness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.42,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshLambertMaterial({
    color: 0x0f172a,
  });

  // Sculpted athletic upper torso (tapered chest -> waist)
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.56, 12), jacketMat);
  chest.scale.set(1.25, 1, 0.72);
  chest.position.y = 1.12;
  chest.castShadow = true;
  bodyGroup.add(chest);

  // Rounded shoulders cap
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.36, 6, 10), jacketMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.scale.set(1, 1, 0.82);
  shoulders.position.set(0, 1.36, 0);
  shoulders.castShadow = true;
  bodyGroup.add(shoulders);

  // Subtle front T-shirt V-panel + jacket collar + waist belt
  const frontShirt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.48, 8), shirtInnerMat);
  frontShirt.position.set(0, 1.14, -0.13);
  bodyGroup.add(frontShirt);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 12), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.44, 0.01);
  bodyGroup.add(collar);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), trimMat);
  belt.scale.set(1.2, 1, 0.75);
  belt.position.set(0, 0.84, 0);
  bodyGroup.add(belt);

  // Rounded pelvis / hips
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), pantsMat);
  pelvis.scale.set(1.18, 0.78, 0.78);
  pelvis.position.set(0, 0.78, 0);
  bodyGroup.add(pelvis);

  // Smooth Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.16, 10), skinMat);
  neck.position.set(0, 1.49, 0);
  bodyGroup.add(neck);

  // Realistic Smooth Oval Head + Styled Hair + Ears + Aviator Shades
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), skinMat);
  head.scale.set(0.92, 1.12, 0.96);
  head.position.set(0, 1.71, -0.01);
  head.castShadow = true;
  bodyGroup.add(head);

  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(
      avatar?.hairStyle === 'helmet' ? 0.225 : 0.196,
      14,
      10,
      0,
      Math.PI * 2,
      0,
      avatar?.hairStyle === 'helmet' ? Math.PI * 0.82 : Math.PI * 0.56
    ),
    hairMat
  );
  hairCrown.scale.set(0.95, 1.08, 1.02);
  hairCrown.position.set(0, 1.73, 0.01);
  bodyGroup.add(hairCrown);

  if (avatar?.hairStyle === 'cap') {
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.16), shirtInnerMat);
    brim.position.set(0, 1.77, -0.18);
    bodyGroup.add(brim);
  } else if (avatar?.hairStyle === 'mohawk') {
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.3), hairMat);
    crest.position.set(0, 1.9, 0.01);
    bodyGroup.add(crest);
  }

  // Styled front hair quiff + back hair fade
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), hairMat);
  hairBack.scale.set(1.0, 0.85, 0.65);
  hairBack.position.set(0, 1.69, 0.09);
  bodyGroup.add(hairBack);

  if (avatar?.accessory !== 'none') {
    const glasses = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.17, 4, 8), visorMat);
    glasses.rotation.z = Math.PI / 2;
    glasses.position.set(0, 1.72, -0.17);
    bodyGroup.add(glasses);
  }

  // Smooth Articulated Arms (pivoted at shoulder)
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.31, 1.35, 0);

    const upperSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.24, 6, 10), jacketMat);
    upperSleeve.position.set(0, -0.14, 0);
    upperSleeve.castShadow = true;
    pivot.add(upperSleeve);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 6, 8), skinMat);
    forearm.position.set(0, -0.39, -0.02);
    forearm.rotation.x = 0.08;
    pivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
    hand.scale.set(0.85, 1.1, 0.9);
    hand.position.set(0, -0.54, -0.03);
    pivot.add(hand);

    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Smooth Tapered Athletic Legs + Sneakers (pivoted at hip)
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.125, 0.74, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.26, 6, 10), pantsMat);
    thigh.position.set(0, -0.18, 0);
    thigh.castShadow = true;
    pivot.add(thigh);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.28, 6, 10), pantsMat);
    shin.position.set(0, -0.46, 0.01);
    shin.castShadow = true;
    pivot.add(shin);

    // Smooth athletic sneaker
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.14, 5, 8), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.05, 1.0, 0.78);
    shoe.position.set(0, -0.66, -0.055);
    pivot.add(shoe);

    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Sleek Hoverboard (visible during Turbo Dash burst)
  const hoverboard = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 0.96, 6, 10),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.2,
      metalness: 0.75,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
    })
  );
  deck.rotation.x = Math.PI / 2;
  deck.scale.set(1.25, 1.0, 0.22);
  deck.position.y = 0.08;
  hoverboard.add(deck);
  hoverboard.visible = false;
  root.add(hoverboard);

  // Floating player tag
  const sprite = createLabelSprite(label, colorHex);
  sprite.position.set(0, 2.38, 0);
  sprite.visible = showLabel;
  root.add(sprite);

  // Contact shadow
  const shadow = createContactShadow(0.58);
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
    labelSprite: sprite,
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
export function createBumperKart(
  colorHex: string,
  label: string,
  avatar?: CharacterProfile
): THREE.Group {
  const root = new THREE.Group();

  const primaryColor = avatar?.shirtColor || colorHex;
  const accentColor = avatar?.accentColor || colorHex;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryColor),
    roughness: 0.3,
    metalness: 0.45,
  });
  const bumperMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
    metalness: 0.15,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentColor),
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(avatar?.hairColor || '#F8FAFC'),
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

  // Smooth sculpted seat backrest
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.25, 6, 10), bumperMat);
  seat.scale.set(1.1, 1.0, 0.45);
  seat.position.set(0, 0.85, 0.34);
  root.add(seat);

  // Smooth rounded racing driver torso + shoulders + helmet + tinted visor
  const driverBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.26, 6, 12), bodyMat);
  driverBody.scale.set(1.12, 1.0, 0.82);
  driverBody.position.set(0, 0.94, 0.02);
  root.add(driverBody);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 12), helmetMat);
  helmet.position.set(0, 1.38, 0.01);
  helmet.castShadow = true;
  root.add(helmet);

  const helmetVisor = new THREE.Mesh(
    new THREE.SphereGeometry(0.296, 12, 8, -Math.PI * 0.78, Math.PI * 0.56, Math.PI * 0.34, Math.PI * 0.28),
    bumperMat
  );
  helmetVisor.position.set(0, 1.38, 0.01);
  root.add(helmetVisor);

  // Front nose pointer (-Z is forward)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.55, 10), glowMat);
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
