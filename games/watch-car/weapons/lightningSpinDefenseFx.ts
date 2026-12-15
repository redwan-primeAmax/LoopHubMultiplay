import * as THREE from 'three';

export interface SpinDefenseRig {
  root: THREE.Group;
  rings: THREE.Mesh[];
  dome: THREE.Mesh;
}

interface SpinDefenseState {
  phase: number;
  blend: number;
  electricTex: THREE.CanvasTexture | null;
  domeShellMat: THREE.MeshBasicMaterial;
  coreMats: THREE.MeshBasicMaterial[];
  groundRing: THREE.Mesh;
}

// Normalized bluewill.glb: 2.37m W x 1.40m H x 3.78m L -> vortex clears hull (r 2.2..2.65m, y 0.15..2.1m)
const RING_SPECS = [
  { r: 2.45, tube: 0.055, y: 0.85, tiltX: Math.PI / 2 + 0.24, tiltY: 0.14, speed: 12 },
  { r: 2.65, tube: 0.062, y: 1.02, tiltX: Math.PI / 2 - 0.28, tiltY: -0.18, speed: -9 },
  { r: 2.2, tube: 0.048, y: 1.2, tiltX: Math.PI / 2 + 0.36, tiltY: 0.22, speed: 15 },
] as const;

function makeHexTexture(glowColor: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const col = new THREE.Color(glowColor);
  ctx.strokeStyle = `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},0.85)`;
  ctx.lineWidth = 2.2;
  const r = 18, dx = r * 1.5, dy = r * Math.sqrt(3);
  for (let row = -1; row < 10; row++) {
    for (let colIdx = -1; colIdx < 12; colIdx++) {
      const cx = colIdx * dx, cy = row * dy + (colIdx % 2 ? dy * 0.5 : 0);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = cx + Math.cos(a) * (r - 1.5), py = cy + Math.sin(a) * (r - 1.5);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function makeStreakTexture(glowColor: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const col = new THREE.Color(glowColor);
  const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  for (let i = 0; i < 6; i++) {
    const x = i * 44;
    const g = ctx.createLinearGradient(x, 0, x + 36, 0);
    g.addColorStop(0, `rgba(${rgb},0)`);
    g.addColorStop(0.45, `rgba(${rgb},0.95)`);
    g.addColorStop(0.7, 'rgba(255,255,255,1)');
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, 6, 36, 20);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export function createSpinDefenseRig(
  bodyGroup: THREE.Group,
  glowColor: number,
  disposables: Array<{ dispose: () => void }>
): SpinDefenseRig {
  const root = new THREE.Group();
  root.visible = false;
  const electricTex = makeStreakTexture(glowColor);
  const hexTex = makeHexTexture(glowColor);
  if (electricTex) disposables.push(electricTex);
  if (hexTex) disposables.push(hexTex);

  const rings: THREE.Mesh[] = [];
  const coreMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < RING_SPECS.length; i++) {
    const s = RING_SPECS[i];
    const ringGeo = new THREE.TorusGeometry(s.r, s.tube, 10, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: i === 1 ? 0x7dd3fc : glowColor, map: electricTex ?? undefined,
      transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.order = 'YXZ';
    ring.position.set(0, s.y, 0);
    ring.rotation.set(s.tiltX, s.tiltY, i * 1.1);

    const coreGeo = new THREE.TorusGeometry(s.r, s.tube * 0.42, 8, 40);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    ring.add(new THREE.Mesh(coreGeo, coreMat));
    root.add(ring);
    rings.push(ring);
    coreMats.push(coreMat);
    disposables.push(ringGeo, ringMat, coreGeo, coreMat);
  }

  const domeGeo = new THREE.SphereGeometry(2.75, 16, 12);
  const domeMat = new THREE.MeshBasicMaterial({
    color: glowColor, wireframe: true, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.scale.set(1.0, 0.72, 1.18);
  dome.position.set(0, 0.75, 0);

  const domeShellGeo = new THREE.SphereGeometry(2.71, 16, 12);
  const domeShellMat = new THREE.MeshBasicMaterial({
    color: glowColor, map: hexTex ?? undefined, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  dome.add(new THREE.Mesh(domeShellGeo, domeShellMat));
  root.add(dome);
  disposables.push(domeGeo, domeMat, domeShellGeo, domeShellMat);

  const groundGeo = new THREE.RingGeometry(2.25, 2.65, 36);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshBasicMaterial({
    color: glowColor, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const groundRing = new THREE.Mesh(groundGeo, groundMat);
  groundRing.position.set(0, 0.15, 0);
  root.add(groundRing);
  disposables.push(groundGeo, groundMat);

  const state: SpinDefenseState = { phase: 0, blend: 0, electricTex, domeShellMat, coreMats, groundRing };
  root.userData.spinDefenseState = state;
  bodyGroup.add(root);
  return { root, rings, dome };
}

export function updateSpinDefenseRig(rig: SpinDefenseRig, active: boolean, dt: number): void {
  const state = rig.root.userData.spinDefenseState as SpinDefenseState | undefined;
  if (!state) return;
  const step = Math.min(Math.max(dt, 0), 0.1);
  state.blend = active ? Math.min(1, state.blend + step * 8.5) : Math.max(0, state.blend - step * 6.5);
  if (state.blend <= 0.001) {
    rig.root.visible = false;
    return;
  }
  rig.root.visible = true;
  state.phase += step;
  const pulse = 0.78 + 0.22 * Math.sin(state.phase * 18);
  const flicker = 0.88 + 0.12 * Math.sin(state.phase * 47);

  for (let i = 0; i < rig.rings.length; i++) {
    const ring = rig.rings[i];
    const spec = RING_SPECS[i] ?? RING_SPECS[0];
    ring.rotation.z += spec.speed * step;
    ring.rotation.y += spec.speed * 0.45 * step;
    ring.rotation.x = spec.tiltX + Math.sin(state.phase * 6 + i * 2.1) * 0.08;
    (ring.material as THREE.MeshBasicMaterial).opacity =
      state.blend * (0.68 + 0.26 * Math.sin(state.phase * 22 + i * 1.9)) * flicker;
    if (state.coreMats[i]) state.coreMats[i].opacity = state.blend * 0.52 * pulse * flicker;
  }
  if (state.electricTex) state.electricTex.offset.x = (state.electricTex.offset.x + 1.8 * step) % 1;

  rig.dome.rotation.y -= 2.4 * step;
  const s = 1 + 0.025 * Math.sin(state.phase * 14);
  rig.dome.scale.set(1.0 * s, 0.72 * s, 1.18 * s);
  (rig.dome.material as THREE.MeshBasicMaterial).opacity =
    state.blend * (0.28 + 0.16 * Math.sin(state.phase * 16)) * flicker;
  state.domeShellMat.opacity = state.blend * (0.14 + 0.09 * Math.sin(state.phase * 11 + 0.8));
  if (state.domeShellMat.map) state.domeShellMat.map.offset.y = (state.domeShellMat.map.offset.y + 0.45 * step) % 1;

  state.groundRing.rotation.y += 6.5 * step;
  (state.groundRing.material as THREE.MeshBasicMaterial).opacity =
    state.blend * (0.34 + 0.16 * Math.sin(state.phase * 20));
}
