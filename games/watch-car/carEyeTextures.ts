import * as THREE from 'three';
import { EyeExpression, WatchCarId } from './types';

const CAR_EYE_HEX: Record<WatchCarId, string> = {
  bluewill: '#38bdf8',
  avan: '#fb923c',
  blood: '#ef4444',
};

const CAR_MASK_BG: Record<WatchCarId, string> = {
  bluewill: '#f8fafc',
  avan: '#18181b',
  blood: '#18181b',
};

function drawFrontMaskExpression(
  ctx: CanvasRenderingContext2D,
  expression: EyeExpression,
  carId: WatchCarId
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const accent = CAR_EYE_HEX[carId];
  const bg = CAR_MASK_BG[carId];

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(10, 6, w - 20, h - 14);

  const eyeColor =
    expression === 'hit'
      ? '#f87171'
      : expression === 'dragon'
      ? '#fde047'
      : expression === 'boost'
      ? '#22d3ee'
      : accent;

  ctx.save();
  ctx.shadowColor = eyeColor;
  ctx.shadowBlur = 12;

  if (expression === 'hit') {
    ctx.strokeStyle = eyeColor;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(46, 20);
    ctx.lineTo(86, 46);
    ctx.moveTo(86, 20);
    ctx.lineTo(46, 46);
    ctx.moveTo(w - 86, 20);
    ctx.lineTo(w - 46, 46);
    ctx.moveTo(w - 46, 20);
    ctx.lineTo(w - 86, 46);
    ctx.stroke();
  } else {
    const browTilt = expression === 'attack' || expression === 'dragon' ? 14 : 7;
    const eyeH = expression === 'boost' ? 16 : 24;

    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.roundRect(40, 20, 66, eyeH, 8);
    ctx.roundRect(w - 106, 20, 66, eyeH, 8);
    ctx.fill();

    const iy = 20 + eyeH * 0.55;
    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.arc(76, iy, 9.5, 0, Math.PI * 2);
    ctx.arc(w - 76, iy, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Inner dark pupil core
    ctx.fillStyle = '#090f1d';
    ctx.beginPath();
    ctx.arc(76, iy, 4.4, 0, Math.PI * 2);
    ctx.arc(w - 76, iy, 4.4, 0, Math.PI * 2);
    ctx.fill();

    // Crisp anime specular glint dots
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(72.5, iy - 3.4, 2.2, 0, Math.PI * 2);
    ctx.arc(w - 79.5, iy - 3.4, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(36, 14);
    ctx.lineTo(110, 14 + browTilt);
    ctx.lineTo(110, 22 + browTilt);
    ctx.lineTo(36, 20);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w - 36, 14);
    ctx.lineTo(w - 110, 14 + browTilt);
    ctx.lineTo(w - 110, 22 + browTilt);
    ctx.lineTo(w - 36, 20);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = carId === 'bluewill' ? '#38bdf8' : accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (expression === 'hit') {
    ctx.arc(w / 2, h - 10, 18, Math.PI, Math.PI * 2);
  } else {
    ctx.moveTo(w / 2 - 26, h - 22);
    ctx.quadraticCurveTo(w / 2, h - 10, w / 2 + 26, h - 22);
  }
  ctx.stroke();
  ctx.restore();
}

export function createEyeTextureSet(carId: WatchCarId): Record<EyeExpression, THREE.CanvasTexture> {
  const expressions: EyeExpression[] = ['determined', 'attack', 'boost', 'hit', 'dragon'];
  const out = {} as Record<EyeExpression, THREE.CanvasTexture>;
  for (const exp of expressions) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) drawFrontMaskExpression(ctx, exp, carId);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    out[exp] = tex;
  }
  return out;
}
