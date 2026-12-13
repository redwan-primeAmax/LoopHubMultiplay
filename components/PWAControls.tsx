'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { CheckCircle2, Download, Globe, Smartphone, WifiOff, X } from 'lucide-react';
import { BASE_PATH, withBasePath } from '@/lib/basePath';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const KEY_MODELS_TO_WARM = [
  withBasePath('/models/trex.glb'),
  withBasePath('/models/raptor.glb'),
  withBasePath('/models/horse.glb'),
  withBasePath('/models/dog.glb'),
  withBasePath('/models/house-1.glb'),
  withBasePath('/models/tree-1.glb'),
];

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [browserName, setBrowserName] = useState<
    'chrome' | 'opera' | 'edge' | 'safari' | 'firefox' | 'other'
  >('chrome');

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsInstalled(standalone);

      const ua = window.navigator.userAgent.toLowerCase();
      if (/opr\/|opera/.test(ua)) setBrowserName('opera');
      else if (/edg\//.test(ua)) setBrowserName('edge');
      else if (/firefox|fxios/.test(ua)) setBrowserName('firefox');
      else if (/iphone|ipad|ipod/.test(ua) || (/safari/.test(ua) && !/chrome|crios/.test(ua))) {
        setBrowserName('safari');
      } else if (/chrome|crios/.test(ua)) setBrowserName('chrome');
      else setBrowserName('other');
    });

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      active = false;
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    browserName,
    install,
  };
}

export function PWARegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    let cancelled = false;

    const register = async () => {
      try {
        await navigator.serviceWorker.register(withBasePath('/sw.js'), {
          scope: BASE_PATH ? `${BASE_PATH}/` : '/',
        });
        // Quietly warm frequently used 3D models into the SW cache after idle so offline play works immediately
        if (!cancelled && navigator.onLine) {
          window.setTimeout(() => {
            if (cancelled) return;
            KEY_MODELS_TO_WARM.forEach((url) => {
              void fetch(url, { priority: 'low' } as RequestInit).catch(() => {});
            });
          }, 3500);
        }
      } catch {
        // Ignore registration errors in restricted iframe sandboxes
      }
    };

    void register();
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

export function OfflineIndicator() {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    () => navigator.onLine,
    () => true
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isOnline) {
      setDismissed(false);
      return;
    }
    const timer = window.setTimeout(() => setDismissed(true), 4000);
    return () => window.clearTimeout(timer);
  }, [isOnline]);

  if (isOnline || dismissed) return null;

  return (
    <div
      data-testid="offline-indicator"
      className="fixed top-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full border border-amber-400/45 bg-[#070D19]/90 px-3 py-1 text-[11px] font-semibold text-amber-300 shadow-lg "
    >
      <WifiOff className="h-3 w-3 shrink-0" />
      <span>Offline Mode — Cached</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss offline notice"
        className="ml-1 rounded-full p-0.5 text-amber-200/70 hover:text-white"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

export function PWAInstallButton() {
  const { isInstallable, isInstalled, browserName, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void handleClick()}
        className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-semibold text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="sm:hidden">Install</span>
        <span className="hidden sm:inline">Install App</span>
      </button>

      {guideOpen && (
        <div
          data-testid="pwa-install-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#131C31] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    Install LanPlay Arcade
                  </h3>
                  <p className="text-xs text-slate-400">
                    Works offline in Chrome, Opera, Edge, Safari &amp; Firefox
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install guide"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-200">
              <div
                className={`rounded-xl border p-3 ${
                  browserName === 'chrome'
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : 'border-white/10 bg-[#0B1120]'
                }`}
              >
                <p className="font-bold text-white flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-emerald-400" />
                  Chrome (Android / Desktop)
                </p>
                <p className="mt-1 text-slate-300">
                  Tap the <strong>⋮ Menu</strong> (top right) → <strong>Add to Home screen</strong>{' '}
                  or <strong>Install app</strong>.
                </p>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  browserName === 'opera'
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : 'border-white/10 bg-[#0B1120]'
                }`}
              >
                <p className="font-bold text-white">Opera / Opera GX</p>
                <p className="mt-1 text-slate-300">
                  Tap the <strong>⋮ Menu</strong> (or <strong>O</strong> icon) →{' '}
                  <strong>Add to Home screen</strong> / <strong>Install</strong>.
                </p>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  browserName === 'edge'
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : 'border-white/10 bg-[#0B1120]'
                }`}
              >
                <p className="font-bold text-white">Microsoft Edge</p>
                <p className="mt-1 text-slate-300">
                  Tap <strong>⋯ Menu</strong> → <strong>Add to phone</strong> /{' '}
                  <strong>Apps → Install this site as an app</strong>.
                </p>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  browserName === 'safari' || browserName === 'firefox'
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : 'border-white/10 bg-[#0B1120]'
                }`}
              >
                <p className="font-bold text-white">Safari (iPhone/iPad) &amp; Firefox</p>
                <p className="mt-1 text-slate-300">
                  Safari: Tap <strong>Share</strong> → <strong>Add to Home Screen</strong>. Firefox:
                  Tap <strong>⋮ Menu</strong> → <strong>Install</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-[#0B1120] px-3 py-2 text-[11px] text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Offline caching is active — once loaded, games launch without internet.</span>
            </div>

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
