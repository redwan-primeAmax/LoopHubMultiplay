'use client';

import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { Camera, Check, Copy, X } from 'lucide-react';

interface QrCodeDisplayProps {
  value: string;
  label: string;
}

export function QrCodeDisplay({ value, label }: QrCodeDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    QRCode.toCanvas(canvas, value, {
      width: 212,
      margin: 2,
      errorCorrectionLevel: 'L',
      color: {
        dark: '#0B1120',
        light: '#F8FAFC',
      },
    }).catch(() => {});
  }, [value]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-white/10 bg-[#0B1120] p-4">
      <div className="rounded-lg bg-slate-50 p-2">
        <canvas ref={canvasRef} className="block h-[212px] w-[212px]" />
      </div>
      <div className="w-full space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>{label}</span>
          <span className="font-mono tabular-nums">{value.length} chars</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={value}
            onClick={(e) => e.currentTarget.select()}
            className="w-full rounded-lg border border-white/10 bg-[#131C31] px-2.5 py-1.5 font-mono text-[11px] text-slate-300 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface QrScannerModalProps {
  title: string;
  onScan: (token: string) => void;
  onClose: () => void;
}

export function QrScannerModal({ title, onScan, onClose }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [camError, setCamError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let rafId = 0;
    let stopped = false;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamError('Camera access is unavailable in this browser. Paste the pairing code instead.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const scanTick = () => {
          if (stopped) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height);
              if (decoded && decoded.data) {
                onScan(decoded.data);
                return;
              }
            }
          }
          rafId = requestAnimationFrame(scanTick);
        };
        rafId = requestAnimationFrame(scanTick);
      } catch {
        setCamError('Could not open camera permission. You can close this and paste the pairing code.');
      }
    };

    startCamera();

    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [onScan]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#131C31] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-white">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {camError ? (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
            {camError}
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-lg border border-white/10 bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="block w-full aspect-square object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
            <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-amber-400/70" />
          </div>
        )}

        <p className="mt-3 text-center text-xs text-slate-400">
          Point camera at the QR code on the other device
        </p>
      </div>
    </div>
  );
}
