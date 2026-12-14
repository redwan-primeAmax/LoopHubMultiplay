import * as THREE from 'three';
import { EyeExpression } from './types';

function drawWindshieldEyes(
  expression: EyeExpression,
  primaryHex: string,
  eyeGlowHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#0b1528');
  bg.addColorStop(0.5, '#070d1a');
  bg.addColorStop(1, '#111c33');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.beginPath();
  ctx.moveTo(16, 10);
  ctx.lineTo(240, 10);
  ctx.lineTo(210, 26);
  ctx.lineTo(46, 26);
  ctx.closePath();
  ctx.fill();

  const eyeColor =
    expression === 'dragon'
      ? '#fde047'
      : expression === 'hit'
      ? '#f87171'
      : eyeGlowHex;

  ctx.save();
  ctx.shadowColor = eyeColor;
  ctx.shadowBlur = 16;

  const drawSingleEye = (cx: number, flip: number) => {
    ctx.save();
    ctx.translate(cx, 68);
    ctx.scale(flip, 1);

    if (expression === 'hit') {
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.strokeStyle = eyeColor;
      ctx.beginPath();
      ctx.moveTo(-24, -15);
      ctx.lineTo(14, 0);
      ctx.lineTo(-24, 15);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      if (expression === 'attack' || expression === 'dragon') {
        ctx.moveTo(-36, -18);
        ctx.lineTo(30, -4);
        ctx.lineTo(22, 18);
        ctx.lineTo(-30, 14);
      } else if (expression === 'boost') {
        ctx.moveTo(-36, -11);
        ctx.lineTo(32, -6);
        ctx.lineTo(26, 12);
        ctx.lineTo(-32, 10);
      } else {
        ctx.moveTo(-32, -16);
        ctx.lineTo(28, -8);
        ctx.lineTo(24, 18);
        ctx.lineTo(-28, 16);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.ellipse(4, 2, 14, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(5, 2, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -3, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  drawSingleEye(74, 1);
  drawSingleEye(182, -1);
  ctx.restore();

  ctx.fillStyle = primaryHex;
  ctx.fillRect(122, 6, 12, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEyeTextureSet(
  isPlayer: boolean,
  eyeHex: string
): Record<EyeExpression, THREE.CanvasTexture> {
  const primary = isPlayer ? '#38bdf8' : '#ef4444';
  return {
    determined: drawWindshieldEyes('determined', primary, eyeHex),
    attack: drawWindshieldEyes('attack', primary, eyeHex),
    boost: drawWindshieldEyes('boost', primary, eyeHex),
    hit: drawWindshieldEyes('hit', primary, eyeHex),
    dragon: drawWindshieldEyes('dragon', isPlayer ? '#facc15' : '#ef4444', eyeHex),
  };
}
