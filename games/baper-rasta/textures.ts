import * as THREE from 'three';
import { HoodArtId, StickerStyleId } from './garageProfile';

export function makeCanvasLabelTexture(
  bgHex: string,
  borderHex: string,
  title: string,
  subtitle?: string,
  brokenCrack?: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 176);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = subtitle ? 'bold 42px sans-serif' : 'bold 54px sans-serif';
    ctx.fillText(title.slice(0, 26), 256, subtitle ? 86 : 114);
    if (subtitle) {
      ctx.fillStyle = borderHex;
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(subtitle.slice(0, 38), 256, 146);
    }
    if (brokenCrack) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(90, 20);
      ctx.lineTo(230, 96);
      ctx.lineTo(180, 175);
      ctx.moveTo(230, 96);
      ctx.lineTo(410, 44);
      ctx.moveTo(230, 96);
      ctx.lineTo(465, 160);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeHoodArtTexture(hoodHex: string, art: HoodArtId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = hoodHex;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 18;
    ctx.strokeRect(16, 16, 480, 480);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 6;
    ctx.strokeRect(30, 30, 452, 452);

    if (art === 'lal_ful') {
      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.arc(256, 256, 165, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 12; i++) {
        ctx.save();
        ctx.translate(256, 256);
        ctx.rotate((i * Math.PI) / 6);
        ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#f97316';
        ctx.beginPath();
        ctx.ellipse(0, -105, 36, 75, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(256, 256, 52, 0, Math.PI * 2);
      ctx.fill();
    } else if (art === 'moyur') {
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(40, 40, 432, 432);
      for (let i = -4; i <= 4; i++) {
        ctx.save();
        ctx.translate(256, 360);
        ctx.rotate(i * 0.22);
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.ellipse(0, -170, 28, 120, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(0, -230, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, -230, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.ellipse(256, 310, 44, 95, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (art === 'nodi_nouka') {
      const sky = ctx.createLinearGradient(0, 40, 0, 280);
      sky.addColorStop(0, '#f97316');
      sky.addColorStop(1, '#fde047');
      ctx.fillStyle = sky;
      ctx.fillRect(40, 40, 432, 240);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(330, 175, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(40, 280, 432, 192);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(235, 145);
      ctx.lineTo(325, 295);
      ctx.lineTo(165, 295);
      ctx.fill();
    } else if (art === 'urojahaj') {
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(40, 40, 432, 432);
      ctx.save();
      ctx.translate(256, 256);
      ctx.rotate(-0.55);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-130, -24, 260, 48);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-20, -24);
      ctx.lineTo(35, -135);
      ctx.lineTo(65, -24);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-20, 24);
      ctx.lineTo(35, 135);
      ctx.lineTo(65, 24);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(40, 40, 432, 432);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(256, 260, 135, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      for (const sy of [170, 210, 310]) {
        ctx.fillRect(150, sy, 68, 18);
        ctx.fillRect(294, sy, 68, 18);
      }
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(256, 315, 72, 54, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function getStickerLabel(sticker: StickerStyleId): { bg: string; border: string; text: string } {
  switch (sticker) {
    case 'press':
      return { bg: '#dc2626', border: '#ffffff', text: 'প্রেস · PRESS' };
    case 'doctor':
      return { bg: '#f8fafc', border: '#dc2626', text: '+ ডাক্তার +' };
    case 'applied_plate':
      return { bg: '#0f172a', border: '#22c55e', text: 'নম্বর প্লেট আবেদনকৃত' };
    case 'ma_er_doa':
      return { bg: '#991b1b', border: '#fde047', text: 'মায়ের দোয়া' };
    case 'brake_nai':
      return { bg: '#7f1d1d', border: '#f97316', text: 'ব্রেক নাই!' };
    default:
      return { bg: '#0f172a', border: '#facc15', text: '' };
  }
}

export function makeAutoBackArtTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#be123c';
    ctx.fillRect(0, 0, 512, 384);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 16;
    ctx.strokeRect(10, 10, 492, 364);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, 464, 336);

    // Top banner
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(48, 34, 416, 54);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('বাপের রাস্তা · মায়ের দোয়া', 256, 72);

    // Center rickshaw-art lotus & sunburst
    ctx.fillStyle = accentHex || '#0284c7';
    ctx.fillRect(54, 102, 404, 210);
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.translate(256, 208);
      ctx.rotate((i * Math.PI) / 6);
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#f43f5e';
      ctx.beginPath();
      ctx.ellipse(0, -62, 18, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(256, 208, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(256, 208, 18, 0, Math.PI * 2);
    ctx.fill();

    // Side painted flowers
    for (const cx of [108, 404]) {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(cx, 208, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, 208, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bottom triangle garland
    const triColors = ['#facc15', '#22c55e', '#38bdf8', '#f43f5e'];
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = triColors[i % triColors.length];
      ctx.beginPath();
      ctx.moveTo(40 + i * 36, 320);
      ctx.lineTo(58 + i * 36, 354);
      ctx.lineTo(76 + i * 36, 320);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
