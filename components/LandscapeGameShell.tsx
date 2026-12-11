'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';

interface LandscapeGameShellProps {
  gameTitle: string;
  children: React.ReactNode;
}

/**
 * Native Play-Store-style fullscreen landscape wrapper for all 3D multiplayer games.
 * - Occupies 100% viewport (fixed inset-0 h-dvh w-dvw) with zero page scroll or web chrome.
 * - Prompts portrait mobile users to rotate to landscape (and offers 1-tap Fullscreen Landscape lock).
 */
export default function LandscapeGameShell({
  gameTitle,
  children,
}: LandscapeGameShellProps) {
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissedPortrait, setDismissedPortrait] = useState(false);

  useEffect(() => {
    const checkOrientation = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const portrait = h > w && w < 920;
      setIsPortraitMobile(portrait);
      if (!portrait) {
        setDismissedPortrait(false);
      }
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const requestLandscapeFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen may be restricted inside some iframes — silently ignore
    }
    try {
      const ori = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      if (ori && typeof ori.lock === 'function') {
        await ori.lock('landscape');
      }
    } catch {
      // Orientation lock is only supported on mobile browsers in fullscreen
    }
  }, []);

  return (
    <div className="fixed inset-0 z-50 h-dvh w-dvw overflow-hidden bg-[#060B16] select-none touch-none">
      {children}

      {/* Mandatory Mobile Portrait -> Landscape Prompt Overlay */}
      {isPortraitMobile && !dismissedPortrait && (
        <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#060B16]/96 p-6 text-center">
          <div className="w-full max-w-sm space-y-5 rounded-2xl border border-white/15 bg-[#0F172A] p-6 shadow-2xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
              <div className="relative flex items-center justify-center">
                <Smartphone className="h-9 w-9 rotate-90 transition-transform" />
                <RotateCw className="absolute -right-2 -top-2 h-4 w-4 text-emerald-400" />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                {gameTitle}
              </p>
              <h2 className="font-display text-2xl font-bold text-white">
                Rotate Phone to Landscape
              </h2>
              <p className="text-sm text-slate-300">
                মোবাইলটি আড়াআড়ি (Landscape) ঘোরান — বেস্ট কন্ট্রোল ও আসল মোবাইল গেম এক্সপেরিয়েন্সের জন্য।
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => void requestLandscapeFullscreen()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.99] transition-all"
              >
                <Maximize2 className="h-4 w-4" />
                Switch to Landscape Fullscreen
              </button>
              <button
                type="button"
                onClick={() => setDismissedPortrait(true)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
              >
                Continue Anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
