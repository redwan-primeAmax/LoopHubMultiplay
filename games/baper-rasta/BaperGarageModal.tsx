'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, ChevronLeft, Coins, Lock, Play, Sparkles } from 'lucide-react';
import { createStudioRenderer } from '@/lib/three/sceneKit';
import {
  BAPER_GARAGE_CATEGORIES,
  BaperGarageLoadout,
  BaperGarageProfile,
  GarageCategoryId,
} from './garageProfile';
import { createBaperModelPool, createPlayerAutoMesh } from './models';

interface BaperGarageModalProps {
  profile: BaperGarageProfile;
  accentColor: string;
  onUpdateProfile: (next: BaperGarageProfile) => void;
  onBack: () => void;
  onStartGame: () => void;
}

export default function BaperGarageModal({
  profile,
  accentColor,
  onUpdateProfile,
  onBack,
  onStartGame,
}: BaperGarageModalProps) {
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [activeCat, setActiveCat] = useState<GarageCategoryId>('mama');
  const [notice, setNotice] = useState<string | null>(null);
  const loadoutRef = useRef<BaperGarageLoadout>(profile.loadout);

  useEffect(() => {
    loadoutRef.current = profile.loadout;
  }, [profile.loadout]);

  // Live 3D rotating Rickshaw/Auto showroom preview
  useEffect(() => {
    const mount = previewRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.1,
      80
    );
    camera.position.set(3.4, 2.35, 4.3);
    camera.lookAt(0, 1.05, 0);

    const studio = createStudioRenderer(mount, scene);
    let disposed = false;

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.25);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff3d1, 1.5);
    key.position.set(6, 10, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rim.position.set(-7, 5, -6);
    scene.add(rim);

    const pool = createBaperModelPool();
    const turntableGeo = new THREE.CylinderGeometry(2.35, 2.55, 0.24, 36);
    const turntableMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const ringGeo = new THREE.RingGeometry(2.1, 2.32, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });

    const turntable = new THREE.Mesh(turntableGeo, turntableMat);
    turntable.position.y = -0.12;
    scene.add(turntable);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.02;
    scene.add(ring);

    const showcasePivot = new THREE.Group();
    scene.add(showcasePivot);

    let currentKey = '';
    let handle: ReturnType<typeof createPlayerAutoMesh> | null = null;

    const rebuildVehicle = () => {
      const nextKey = JSON.stringify(loadoutRef.current);
      if (nextKey === currentKey && handle) return;
      currentKey = nextKey;
      if (handle) {
        showcasePivot.remove(handle.group);
        handle.dispose();
      }
      handle = createPlayerAutoMesh(pool, 'auto', accentColor, loadoutRef.current);
      showcasePivot.add(handle.group);
    };
    rebuildVehicle();

    // Drag to rotate preview manually
    let dragging = false;
    let lastX = 0;
    let manualYaw = -0.55;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      manualYaw += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };
    mount.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!mount) return;
      const w = Math.max(240, mount.clientWidth);
      const h = Math.max(200, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      studio.renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    let lastTime = performance.now();
    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      rebuildVehicle();
      if (!dragging) manualYaw += dt * 0.48;
      showcasePivot.rotation.y = manualYaw;
      if (handle) {
        for (const w of handle.wheels) {
          w.rotation.x -= dt * 1.4;
        }
      }

      studio.renderer.render(scene, camera);
      studio.scheduleNextFrame(animate);
    };
    animate();

    return () => {
      disposed = true;
      mount.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      handle?.dispose();
      turntableGeo.dispose();
      turntableMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      pool.dispose();
      studio.dispose();
    };
  }, [accentColor]);

  const currentCat =
    BAPER_GARAGE_CATEGORIES.find((c) => c.id === activeCat) || BAPER_GARAGE_CATEGORIES[0];

  const handleSelectOption = (slot: keyof BaperGarageLoadout, value: string, cost: number) => {
    const key = `${slot}:${value}`;
    const isOwned = cost === 0 || profile.owned.includes(key);
    if (isOwned) {
      onUpdateProfile({
        ...profile,
        loadout: {
          ...profile.loadout,
          [slot]: value,
        },
      });
      setNotice(null);
      return;
    }
    if (profile.coins < cost) {
      setNotice(`আরও ${cost - profile.coins} কয়েন দরকার! (৳১,০০,০০০ জাতীয় ক্ষতি = ৫০ কয়েন)`);
      return;
    }
    onUpdateProfile({
      coins: profile.coins - cost,
      owned: [...profile.owned, key],
      loadout: {
        ...profile.loadout,
        [slot]: value,
      },
    });
    setNotice('কেনা ও লাগানো হয়েছে!');
  };

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-[#070D19]/96 text-white">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B1222] px-3 py-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white hover:border-amber-400"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div>
            <h2 className="font-display text-sm sm:text-base font-black text-amber-400">
              মামার গ্যারেজ · ৩ডি কাস্টমাইজেশন
            </h2>
            <p className="text-[10px] text-slate-400">
              প্রতি ৳১,০০,০০০ জাতীয় ক্ষতিতে ৫০ কয়েন আয় করুন
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-black text-amber-300">
            <Coins className="h-4 w-4 text-amber-400" />
            <span className="font-mono tabular-nums">{profile.coins}</span>
            <span>কয়েন</span>
          </div>
          <button
            type="button"
            onClick={onStartGame}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 active:scale-95"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            খেলা শুরু
          </button>
        </div>
      </div>

      {/* Main Split Body: Left 3D Preview + Right 5-Category Customization Board */}
      <div className="grid flex-1 min-h-0 grid-cols-1 md:grid-cols-12">
        {/* Left: Interactive 3D Preview */}
        <div className="relative md:col-span-5 lg:col-span-6 min-h-[180px] border-b md:border-b-0 md:border-r border-white/10 bg-[#0B1220]">
          <div ref={previewRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
          <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[10px] font-bold text-slate-300">
            <span className="rounded-lg bg-slate-950/75 px-2.5 py-1 border border-white/10">
              টেনে ৩৬০° ঘুরিয়ে দেখুন
            </span>
            {profile.loadout.display === 'broken' && (
              <span className="rounded-lg bg-rose-950/85 px-2.5 py-1 border border-rose-400/40 text-rose-200">
                ডিসপ্লে: ভাঙা (ডিফল্ট)
              </span>
            )}
          </div>
        </div>

        {/* Right: 5 Bengali Category Tabs + Slot Picker */}
        <div className="md:col-span-7 lg:col-span-6 flex flex-col min-h-0 bg-[#090F1D]">
          {/* 5 Category Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 p-2">
            {BAPER_GARAGE_CATEGORIES.map((cat) => {
              const active = cat.id === activeCat;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setActiveCat(cat.id);
                    setNotice(null);
                  }}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-black transition-all ${
                    active
                      ? 'bg-amber-400 text-slate-950 shadow-md'
                      : 'border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {notice && (
            <div className="mx-3 mt-2 flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-200">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Category Slots List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {currentCat.slots.map((slotDef) => {
              const equippedVal = profile.loadout[slotDef.slot];
              return (
                <div
                  key={slotDef.slot}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-black text-amber-300">{slotDef.label}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {slotDef.options.map((opt) => {
                      const key = `${slotDef.slot}:${opt.value}`;
                      const owned = opt.cost === 0 || profile.owned.includes(key);
                      const equipped = equippedVal === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleSelectOption(slotDef.slot, opt.value, opt.cost)}
                          className={`flex flex-col items-start justify-between rounded-xl border p-2 text-left transition-all active:scale-[0.98] ${
                            equipped
                              ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-sm'
                              : owned
                                ? 'border-white/15 bg-white/5 text-slate-200 hover:border-amber-400/60'
                                : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-amber-400/60'
                          }`}
                        >
                          <span className="text-[11px] font-bold leading-snug">{opt.label}</span>
                          {opt.desc && (
                            <span className="mt-0.5 text-[9px] text-slate-400 leading-tight">
                              {opt.desc}
                            </span>
                          )}
                          <div className="mt-1.5 flex w-full items-center justify-between text-[10px] font-black">
                            {equipped ? (
                              <span className="inline-flex items-center gap-0.5 text-emerald-300">
                                <Check className="h-3 w-3" /> লাগানো
                              </span>
                            ) : owned ? (
                              <span className="text-sky-300">ব্যবহার করুন</span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-amber-300">
                                <Lock className="h-3 w-3" /> {opt.cost} কয়েন
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
