import * as THREE from 'three';
import { EyeExpression } from './types';

function drawFrontBumperFace(
  expression: EyeExpression,
  isPlayer: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const neonColor =
    expression === 'dragon'
      ? '#facc15'
      : isPlayer
      ? '#38bdf8'
      : '#ef4444';

  // Dark recess background
  ctx.fillStyle = isPlayer ? '#0f172a' : '#09090b';
  ctx.fillRect(0, 0, 256, 128);

  // Rounded glowing front face mask (Bluewill white mask / Blood dark mask)
  ctx.save();
  ctx.shadowColor = neonColor;
  ctx.shadowBlur = 16;
  ctx.fillStyle = isPlayer ? '#f8fafc' : '#18181b';
  ctx.strokeStyle = neonColor;
  ctx.lineWidth = 7;

  ctx.beginPath();
  ctx.moveTo(22, 18);
  ctx.quadraticCurveTo(128, 30, 234, 18);
  ctx.quadraticCurveTo(246, 64, 224, 108);
  ctx.quadraticCurveTo(128, 120, 32, 108);
  ctx.quadraticCurveTo(10, 64, 22, 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Large expressive Watch Car eyes on front bumper (act as headlights!)
  const drawEye = (cx: number, flip: number) => {
    ctx.save();
    ctx.translate(cx, 54);
    ctx.scale(flip, 1);

    if (expression === 'hit') {
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.strokeStyle = isPlayer ? '#0284c7' : '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-22, -12);
      ctx.lineTo(12, 0);
      ctx.lineTo(-22, 12);
      ctx.stroke();
    } else {
      // Dark eye socket / sclera outline
      ctx.fillStyle = isPlayer ? '#0c192c' : '#2a0808';
      ctx.beginPath();
      if (expression === 'attack' || expression === 'dragon') {
        ctx.moveTo(-30, -18);
        ctx.lineTo(26, -2);
        ctx.lineTo(18, 18);
        ctx.lineTo(-24, 14);
      } else if (expression === 'boost') {
        ctx.moveTo(-30, -12);
        ctx.lineTo(26, -6);
        ctx.lineTo(20, 12);
        ctx.lineTo(-26, 10);
      } else {
        ctx.moveTo(-28, -16);
        ctx.lineTo(24, -6);
        ctx.lineTo(20, 18);
        ctx.lineTo(-24, 15);
      }
      ctx.closePath();
      ctx.fill();

      // Glowing iris
      ctx.fillStyle = isPlayer ? (expression === 'dragon' ? '#facc15' : '#38bdf8') : '#ef4444';
      ctx.beginPath();
      ctx.arc(2, 2, 11, 0, Math.PI * 2);
      ctx.fill();

      // Pupil + white anime glint
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(3, 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-1, -3, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  drawEye(66, 1);
  drawEye(190, -1);

  // Expressive Watch Car mouth on front bumper
  ctx.save();
  ctx.strokeStyle = isPlayer ? '#334155' : '#ef4444';
  ctx.fillStyle = isPlayer ? '#1e293b' : '#450a0a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (expression === 'attack' || expression === 'dragon') {
    // Fierce battle mouth
    ctx.moveTo(96, 86);
    ctx.quadraticCurveTo(128, 76, 160, 86);
    ctx.quadraticCurveTo(128, 102, 96, 86);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'hit') {
    ctx.moveTo(104, 92);
    ctx.quadraticCurveTo(128, 80, 152, 92);
    ctx.stroke();
  } else {
    // Confident smirk / determined mouth
    ctx.moveTo(102, 86);
    ctx.quadraticCurveTo(128, 96, 154, 84);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEyeTextureSet(
  isPlayer: boolean
): Record<EyeExpression, THREE.CanvasTexture> {
  return {
    determined: drawFrontBumperFace('determined', isPlayer),
    attack: drawFrontBumperFace('attack', isPlayer),
    boost: drawFrontBumperFace('boost', isPlayer),
    hit: drawFrontBumperFace('hit', isPlayer),
    dragon: drawFrontBumperFace('dragon', isPlayer),
  };
}
