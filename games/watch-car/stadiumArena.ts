import * as THREE from 'three';
import { ARENA_RADIUS, BOOST_PAD_COORDS } from './constants';

function createArenaFloorTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;

    // Glossy ice-blue / steel-blue stadium radial gradient matching cartoon overhead frames
    const bg = ctx.createRadialGradient(c, c, size * 0.04, c, c, c);
    bg.addColorStop(0.0, '#e2eef9');
    bg.addColorStop(0.32, '#cce0f3');
    bg.addColorStop(0.7, '#abc6e2');
    bg.addColorStop(0.91, '#84a5cb');
    bg.addColorStop(1.0, '#4f739f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric arena floor seams
    ctx.strokeStyle = 'rgba(30, 64, 175, 0.12)';
    ctx.lineWidth = 3;
    for (const r of [size * 0.22, size * 0.35, size * 0.455]) {
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer deep-blue inner boundary track ring
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.58)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(c, c, size * 0.468, 0, Math.PI * 2);
    ctx.stroke();

    // Giant iconic glowing cyan H-wing Watch Car Battle League emblem (~38% of arena diameter)
    ctx.save();
    ctx.translate(c, c);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.195, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#38bdf8';

    // Left wing chevron
    ctx.beginPath();
    ctx.moveTo(-38, -50);
    ctx.lineTo(-172, -96);
    ctx.lineTo(-134, 0);
    ctx.lineTo(-172, 96);
    ctx.lineTo(-38, 50);
    ctx.closePath();
    ctx.fill();

    // Right wing chevron
    ctx.beginPath();
    ctx.moveTo(38, -50);
    ctx.lineTo(172, -96);
    ctx.lineTo(134, 0);
    ctx.lineTo(172, 96);
    ctx.lineTo(38, 50);
    ctx.closePath();
    ctx.fill();

    // Central hexagonal battle bridge bar
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.moveTo(-48, -38);
    ctx.lineTo(48, -38);
    ctx.lineTo(62, 0);
    ctx.lineTo(48, 38);
    ctx.lineTo(-48, 38);
    ctx.lineTo(-62, 0);
    ctx.closePath();
    ctx.fill();

    // Dark recessed center hatch core
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0f2342';
    ctx.beginPath();
    ctx.roundRect(-22, -32, 44, 64, 9);
    ctx.fill();
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createLedRibbonTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const panelW = w / 4;

    // Panel 0: Fiery orange/red energy wave
    const g0 = ctx.createLinearGradient(0, 0, panelW, 0);
    g0.addColorStop(0, '#ea580c');
    g0.addColorStop(0.5, '#f97316');
    g0.addColorStop(1, '#dc2626');
    ctx.fillStyle = g0;
    ctx.fillRect(0, 0, panelW, h);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.68);
    ctx.bezierCurveTo(panelW * 0.3, h * 0.15, panelW * 0.7, h * 0.85, panelW, h * 0.3);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.45);
    ctx.bezierCurveTo(panelW * 0.35, h * 0.85, panelW * 0.65, h * 0.18, panelW, h * 0.62);
    ctx.stroke();

    // Panel 1: Ice-white & cyan racing chevron
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(panelW, 0, panelW, h);
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(panelW + 24, 18);
    ctx.lineTo(panelW + 135, 18);
    ctx.lineTo(panelW + 100, h - 18);
    ctx.lineTo(panelW + 24, h - 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(panelW + 148, 28);
    ctx.lineTo(panelW + 232, h * 0.5);
    ctx.lineTo(panelW + 148, h - 28);
    ctx.closePath();
    ctx.fill();

    // Panel 2: Deep amber & dark car silhouette banner
    const g2 = ctx.createLinearGradient(panelW * 2, 0, panelW * 3, h);
    g2.addColorStop(0, '#f8fafc');
    g2.addColorStop(0.55, '#e2e8f0');
    g2.addColorStop(0.56, '#78350f');
    g2.addColorStop(1, '#451a03');
    ctx.fillStyle = g2;
    ctx.fillRect(panelW * 2, 0, panelW, h);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(panelW * 2 + 56, 46, 144, 34, 14);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(panelW * 2 + 90, 82, 13, 0, Math.PI * 2);
    ctx.arc(panelW * 2 + 168, 82, 13, 0, Math.PI * 2);
    ctx.fill();

    // Panel 3: Royal blue & gold league lightning strip
    const g3 = ctx.createLinearGradient(panelW * 3, 0, w, 0);
    g3.addColorStop(0, '#1d4ed8');
    g3.addColorStop(0.5, '#0ea5e9');
    g3.addColorStop(1, '#2563eb');
    ctx.fillStyle = g3;
    ctx.fillRect(panelW * 3, 0, panelW, h);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(panelW * 3 + 128, 16);
    ctx.lineTo(panelW * 3 + 178, h * 0.5);
    ctx.lineTo(panelW * 3 + 128, h - 16);
    ctx.lineTo(panelW * 3 + 78, h * 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(i * panelW, 0, 8, h);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 4;
  return tex;
}

export function createStadiumArena(
  scene: THREE.Scene,
  segments: number
): { energyRing: THREE.Mesh; ledTex: THREE.CanvasTexture; ledMat: THREE.MeshBasicMaterial; dispose: () => void } {
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Glossy Ice-Blue Circular Arena Floor with Giant Cyan H-Wing Emblem
  const floorTex = createArenaFloorTexture();
  const floorGeo = new THREE.CircleGeometry(ARENA_RADIUS + 0.35, segments);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.26,
    metalness: 0.16,
    envMapIntensity: 0.62,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = 0.0;
  scene.add(floor);

  const baseGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 0.8, ARENA_RADIUS + 1.8, 1.4, segments);
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55, metalness: 0.35 });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = -0.71;
  scene.add(base);
  disposables.push(floorTex, floorGeo, floorMat, baseGeo, baseMat);

  // 2. Subtle Glowing Cyan Center Emblem Rim Ring
  const centerRimGeo = new THREE.RingGeometry(4.5, 4.82, segments);
  centerRimGeo.rotateX(-Math.PI / 2);
  const centerRimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.48 });
  const centerRim = new THREE.Mesh(centerRimGeo, centerRimMat);
  centerRim.position.y = 0.015;
  scene.add(centerRim);
  disposables.push(centerRimGeo, centerRimMat);

  // 3. Minimalist Subtle Boost Pads so the floor stays ultra-clean like the cartoon
  const padOuterGeo = new THREE.RingGeometry(1.25, 1.55, 20);
  padOuterGeo.rotateX(-Math.PI / 2);
  const padOuterMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 });
  for (const [px, pz] of BOOST_PAD_COORDS) {
    const ring = new THREE.Mesh(padOuterGeo, padOuterMat);
    ring.position.set(px, 0.022, pz);
    scene.add(ring);
  }
  disposables.push(padOuterGeo, padOuterMat);

  // 4. Lower Glowing Cyan Perimeter Energy Ring
  const barrierGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.2, 10, segments);
  barrierGeo.rotateX(Math.PI / 2);
  const barrierMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const energyRing = new THREE.Mesh(barrierGeo, barrierMat);
  energyRing.position.y = 0.24;
  scene.add(energyRing);
  disposables.push(barrierGeo, barrierMat);

  // 5. Proportion-Tuned Curved Royal-Blue Stadium Wall (sleeker cartoon height: 3.85m vs old 5.4m)
  const wallGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 2.5, ARENA_RADIUS + 0.6, 3.85, segments, 1, true);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.4,
    metalness: 0.25,
    side: THREE.BackSide,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = 1.92;
  scene.add(wall);

  const ledTex = createLedRibbonTexture();
  const ledGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 1.95, ARENA_RADIUS + 1.32, 1.75, segments, 1, true);
  const ledMat = new THREE.MeshBasicMaterial({
    map: ledTex,
    side: THREE.BackSide,
  });
  const ledRibbon = new THREE.Mesh(ledGeo, ledMat);
  ledRibbon.position.y = 2.08;
  scene.add(ledRibbon);

  // Sleek dark-navy upper stadium rim lip
  const upperRimGeo = new THREE.TorusGeometry(ARENA_RADIUS + 2.55, 0.28, 8, segments);
  upperRimGeo.rotateX(Math.PI / 2);
  const upperRimMat = new THREE.MeshStandardMaterial({ color: 0x0f2557, roughness: 0.35, metalness: 0.5 });
  const upperRim = new THREE.Mesh(upperRimGeo, upperRimMat);
  upperRim.position.y = 3.85;
  scene.add(upperRim);
  disposables.push(wallGeo, wallMat, ledTex, ledGeo, ledMat, upperRimGeo, upperRimMat);

  // 6. 8 Sculpted Dark-Navy Buttress Pillars + Overhead Floodlights (matched to 3.85m wall height)
  const buttressGeo = new THREE.BoxGeometry(1.32, 4.45, 1.65);
  const buttressMat = new THREE.MeshStandardMaterial({ color: 0x162d5e, roughness: 0.4, metalness: 0.45 });
  const slitGeo = new THREE.BoxGeometry(0.16, 2.7, 0.12);
  const slitMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const lampHeadGeo = new THREE.BoxGeometry(2.35, 0.72, 0.5);
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  const beamLen = 26;
  const beamGeo = new THREE.ConeGeometry(4.0, beamLen, 14, 1, true);
  beamGeo.translate(0, -beamLen / 2, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.038,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(buttressGeo, buttressMat, slitGeo, slitMat, lampHeadGeo, lampHeadMat, beamGeo, beamMat);

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const dist = ARENA_RADIUS + 2.1;
    const pillar = new THREE.Group();
    pillar.position.set(Math.cos(angle) * dist, 2.0, Math.sin(angle) * dist);
    pillar.lookAt(0, 2.0, 0);

    const body = new THREE.Mesh(buttressGeo, buttressMat);
    body.rotation.x = 0.22;
    const slit = new THREE.Mesh(slitGeo, slitMat);
    slit.position.set(0, 0.08, 0.85);
    slit.rotation.x = 0.22;
    pillar.add(body, slit);

    const lamp = new THREE.Mesh(lampHeadGeo, lampHeadMat);
    lamp.position.set(0, 2.38, -0.35);
    pillar.add(lamp);
    scene.add(pillar);

    if (i % 2 === 0) {
      const beamDist = dist - 0.5;
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(Math.cos(angle) * beamDist, 4.4, Math.sin(angle) * beamDist);
      beam.lookAt(0, 0, 0);
      scene.add(beam);
    }
  }

  // 7. Two Glowing Entrance Launch Portals (+Z Player Cyan, -Z Rival Crimson)
  const portalFrameGeo = new THREE.BoxGeometry(6.2, 2.6, 1.25);
  const portalFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f2557, roughness: 0.4, metalness: 0.5 });
  const portalGlowGeo = new THREE.PlaneGeometry(4.8, 1.75);
  const bluePortalMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const redPortalMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  disposables.push(portalFrameGeo, portalFrameMat, portalGlowGeo, bluePortalMat, redPortalMat);

  for (const [zPos, rotY, gMat] of [
    [ARENA_RADIUS + 0.85, Math.PI, bluePortalMat],
    [-ARENA_RADIUS - 0.85, 0, redPortalMat],
  ] as const) {
    const portal = new THREE.Group();
    portal.position.set(0, 1.22, zPos);
    portal.rotation.y = rotY;
    const frame = new THREE.Mesh(portalFrameGeo, portalFrameMat);
    const glow = new THREE.Mesh(portalGlowGeo, gMat);
    glow.position.z = 0.65;
    portal.add(frame, glow);
    scene.add(portal);
  }

  // 8. Single-draw-call ambient night star/bokeh field around stadium skyline
  const starCount = 96;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = (i / starCount) * Math.PI * 2 + (i % 7) * 0.37;
    const rad = ARENA_RADIUS + 18 + (i % 5) * 6.5;
    starPositions[i * 3] = Math.cos(a) * rad;
    starPositions[i * 3 + 1] = 10 + (i % 9) * 3.8;
    starPositions[i * 3 + 2] = Math.sin(a) * rad;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe0f2fe,
    size: 0.52,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  scene.add(new THREE.Points(starGeo, starMat));
  disposables.push(starGeo, starMat);

  return {
    energyRing,
    ledTex,
    ledMat,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
