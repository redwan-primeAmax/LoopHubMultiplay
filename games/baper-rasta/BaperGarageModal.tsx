'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, Coins, Lock, RotateCcw, Sparkles, X } from 'lucide-react';
import { createStudioRenderer } from '@/lib/three/sceneKit';
import {
  BAPER_GARAGE_CATEGORIES,
  BaperGarageLoadout,
  BaperGarageProfile,
  DEFAULT_BAPER_LOADOUT,
  GarageCategoryId,
  saveBaperGarageProfile,
} from './garageProfile';
import { createBaperModelPool } from './modelPool';
import { BAPER_VEHICLE_ORDER, BAPER_VEHICLES, BaperVehicleType, DhakaLang } from './types';
import { createPlayerAutoMesh, PlayerAutoHandle } from './vehicleModels';

interface BaperGarageModalProps {
  profile: BaperGarageProfile;
  accentHex: string;
  lang: DhakaLang;
  onUpdateProfile: (next: BaperGarageProfile) => void;
  onClose: () => void;
}

export default function BaperGarageModal({
  profile,
  accentHex,
  lang,
  onUpdateProfile,
  onClose,
}: BaperGarageModalProps) {
  const [activeTab, setActiveTab] = useState<GarageCategoryId>('vehicles');
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const autoHandleRef = useRef<PlayerAutoHandle | null>(null);
  const poolRef = useRef<ReturnType<typeof createBaperModelPool> | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const dragRotRef = useRef({ active: false, lastX: 0, rotY: 0.55 });

  const [previewError, setPreviewError] = useState(false);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    let disposed = false;
    let raf = 0;
    let ro: ResizeObserver | null = null;
    let studio: ReturnType<typeof createStudioRenderer> | null = null;
    let pool: ReturnType<typeof createBaperModelPool> | null = null;
    let floorGeo: THREE.CylinderGeometry | null = null;
    let floorMat: THREE.MeshStandardMaterial | null = null;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1322');
    sceneRef.current = scene;

    try {
      const w = host.clientWidth || 320;
      const h = host.clientHeight || 220;
      studio = createStudioRenderer(host, scene, {
        maxPixelRatio: 1.6,
        onContextLost: () => { if (!disposed) setPreviewError(true); },
        onContextRestored: () => { if (!disposed) setPreviewError(false); },
      });

      const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
      camera.position.set(3.9, 2.35, 4.5);
      camera.lookAt(0, 0.85, 0);

      scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 1.35));
      const dir = new THREE.DirectionalLight(0xffffff, 1.65);
      dir.position.set(5, 8, 6);
      scene.add(dir);

      floorGeo = new THREE.CylinderGeometry(2.7, 2.9, 0.2, 32);
      floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.y = -0.1;
      scene.add(floor);

      pool = createBaperModelPool();
      poolRef.current = pool;

      const startMs = performance.now();
      const tick = (now: number) => {
        if (disposed || !studio) return;
        if (!studio.isContextLost()) {
          if (autoHandleRef.current) {
            if (!dragRotRef.current.active) {
              dragRotRef.current.rotY += 0.0045;
            }
            autoHandleRef.current.group.rotation.y = dragRotRef.current.rotY;
            autoHandleRef.current.updateLights(now - startMs);
          }
          try {
            studio.renderer.render(scene, camera);
          } catch {
            setPreviewError(true);
          }
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);

      ro = new ResizeObserver(() => {
        if (!studio) return;
        const nw = host.clientWidth || 320;
        const nh = host.clientHeight || 220;
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        studio.resize(nw, nh);
      });
      ro.observe(host);
    } catch {
      queueMicrotask(() => { if (!disposed) setPreviewError(true); });
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      if (autoHandleRef.current) {
        scene.remove(autoHandleRef.current.group);
        autoHandleRef.current.dispose();
        autoHandleRef.current = null;
      }
      floorGeo?.dispose();
      floorMat?.dispose();
      pool?.dispose();
      poolRef.current = null;
      studio?.dispose();
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    const pool = poolRef.current;
    if (!scene || !pool) return;
    if (autoHandleRef.current) {
      scene.remove(autoHandleRef.current.group);
      autoHandleRef.current.dispose();
    }
    const mesh = createPlayerAutoMesh(pool, profile.selectedVehicle, accentHex, profile.loadout);
    mesh.group.scale.setScalar(profile.selectedVehicle === 'bus' ? 0.65 : 0.92);
    scene.add(mesh.group);
    autoHandleRef.current = mesh;
  }, [profile.selectedVehicle, profile.loadout, accentHex]);

  const handleSelectOrBuy = (slot: keyof BaperGarageLoadout, value: string, cost: number) => {
    const itemKey = `${slot}:${value}`;
    const isOwned = profile.owned.includes(itemKey) || cost === 0;
    if (!isOwned && profile.coins < cost) return;
    const next: BaperGarageProfile = {
      ...profile,
      coins: isOwned ? profile.coins : profile.coins - cost,
      owned: isOwned ? profile.owned : [...profile.owned, itemKey],
      loadout: { ...profile.loadout, [slot]: value },
    };
    saveBaperGarageProfile(next);
    onUpdateProfile(next);
  };

  const handleSelectOrBuyVehicle = (vType: BaperVehicleType) => {
    const spec = BAPER_VEHICLES[vType];
    const unlocked = profile.unlockedVehicles.includes(vType) || spec.unlockCost === 0;
    if (!unlocked && profile.coins < spec.unlockCost) return;
    const next: BaperGarageProfile = {
      ...profile,
      coins: unlocked ? profile.coins : profile.coins - spec.unlockCost,
      unlockedVehicles: unlocked ? profile.unlockedVehicles : [...profile.unlockedVehicles, vType],
      selectedVehicle: vType,
    };
    saveBaperGarageProfile(next);
    onUpdateProfile(next);
  };

  const updateCustomBoardText = (val: string) => {
    const next: BaperGarageProfile = {
      ...profile,
      loadout: { ...profile.loadout, board: 'custom', customBoardText: val.slice(0, 22) },
    };
    saveBaperGarageProfile(next);
    onUpdateProfile(next);
  };

  const resetDefaults = () => {
    const next: BaperGarageProfile = { ...profile, loadout: { ...DEFAULT_BAPER_LOADOUT } };
    saveBaperGarageProfile(next);
    onUpdateProfile(next);
  };

  const activeCategory = BAPER_GARAGE_CATEGORIES.find((c) => c.id === activeTab) || BAPER_GARAGE_CATEGORIES[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2 sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-400/30 bg-[#0b1322] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-900/95 px-4 py-2.5">
          <div>
            <h2 className="font-display text-lg font-extrabold text-amber-300">
              {lang === 'bn' ? 'মামার ঢাকা গ্যারেজ ও অটো মডিফিকেশন' : "Mama's Dhaka Garage & Mod Shop"}
            </h2>
            <p className="text-[11px] text-slate-400">
              {lang === 'bn' ? 'পকেটের টাকা দিয়ে নতুন গাড়ি, হুড আর্ট, লাইট ও ব্যাটারি আপগ্রেড করুন' : 'Spend Pocket Cash to unlock vehicles, hood art, LED lights & batteries'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 font-mono text-xs font-extrabold text-amber-300">
              <Coins className="h-3.5 w-3.5" /> ৳{profile.coins.toLocaleString()}
            </span>
            <button type="button" onClick={onClose} className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-12">
          <div className="flex flex-col border-b border-white/10 bg-slate-950/60 p-3 md:col-span-5 md:border-b-0 md:border-r">
            <div className="relative h-52 w-full overflow-hidden rounded-xl border border-white/10 bg-[#070b14] md:h-72">
              <div
                ref={canvasHostRef}
                onPointerDown={(e) => { dragRotRef.current.active = true; dragRotRef.current.lastX = e.clientX; }}
                onPointerMove={(e) => {
                  if (!dragRotRef.current.active) return;
                  dragRotRef.current.rotY += (e.clientX - dragRotRef.current.lastX) * 0.012;
                  dragRotRef.current.lastX = e.clientX;
                }}
                onPointerUp={() => { dragRotRef.current.active = false; }}
                onPointerLeave={() => { dragRotRef.current.active = false; }}
                className="h-full w-full cursor-grab touch-none"
              />
              {previewError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#070b14] p-4 text-center">
                  <p className="text-sm font-bold text-amber-300">{BAPER_VEHICLES[profile.selectedVehicle].bnName}</p>
                  <p className="mt-1 text-[11px] text-slate-400">3D preview unavailable in this browser context. You can still customize and equip upgrades here.</p>
                </div>
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>{lang === 'bn' ? 'ঘুরিয়ে দেখতে ড্র্যাগ করুন' : 'Drag 3D preview to rotate'}</span>
              <button type="button" onClick={resetDefaults} className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10">
                <RotateCcw className="h-3 w-3" /> {lang === 'bn' ? 'ডিফল্ট' : 'Reset'}
              </button>
            </div>
            <div className="mt-2 rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-2.5 text-xs">
              <p className="font-bold text-emerald-300">{BAPER_VEHICLES[profile.selectedVehicle].bnName}</p>
              <p className="text-[11px] text-slate-300">
                Max {Math.round(BAPER_VEHICLES[profile.selectedVehicle].maxSpeed * 3.1)} km/h · Drain {BAPER_VEHICLES[profile.selectedVehicle].drainRate}x
              </p>
            </div>
          </div>

          <div className="flex min-h-0 flex-col md:col-span-7">
            <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 bg-slate-900/70 px-3 py-2">
              {BAPER_GARAGE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveTab(cat.id)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    activeTab === cat.id ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
              {activeTab === 'vehicles' ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {BAPER_VEHICLE_ORDER.map((vType) => {
                    const spec = BAPER_VEHICLES[vType];
                    const unlocked = profile.unlockedVehicles.includes(vType) || spec.unlockCost === 0;
                    const equipped = profile.selectedVehicle === vType;
                    const canBuy = profile.coins >= spec.unlockCost;
                    return (
                      <button
                        key={vType}
                        type="button"
                        onClick={() => handleSelectOrBuyVehicle(vType)}
                        disabled={!unlocked && !canBuy}
                        className={`flex items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                          equipped
                            ? 'border-emerald-400 bg-emerald-500/15'
                            : unlocked
                              ? 'border-white/15 bg-white/5 hover:border-white/30'
                              : canBuy
                                ? 'border-amber-400/30 bg-amber-500/5 hover:bg-amber-500/15'
                                : 'border-white/5 bg-white/[0.02] opacity-50'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-bold text-white">{spec.bnName}</p>
                          <p className="text-[11px] text-slate-400">{spec.name} · {Math.round(spec.maxSpeed * 3.1)} km/h</p>
                        </div>
                        <span className="ml-2 shrink-0 font-mono text-xs font-bold">
                          {equipped ? <Check className="h-4 w-4 text-emerald-400" /> : unlocked ? (lang === 'bn' ? 'চালান' : 'Use') : <span className="inline-flex items-center gap-1 text-amber-300"><Lock className="h-3 w-3" /> ৳{spec.unlockCost}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  {activeTab === 'auto' && (
                    <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3">
                      <label className="block text-xs font-bold text-rose-200">
                        <Sparkles className="mr-1 inline h-3.5 w-3.5" />
                        {lang === 'bn' ? 'অটোর পেছনের বোর্ডে নিজের নাম লিখুন (Custom Text)' : 'Custom Back-Board Name'}
                      </label>
                      <input
                        type="text"
                        maxLength={22}
                        value={profile.loadout.customBoardText}
                        onChange={(e) => updateCustomBoardText(e.target.value)}
                        placeholder="বাপের রাস্তা / আপনার নাম"
                        className="mt-1.5 w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-sm font-bold text-white outline-none focus:border-amber-400"
                      />
                    </div>
                  )}
                  {activeCategory.slots.map((slotDef) => (
                    <div key={slotDef.slot}>
                      <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">{slotDef.label}</h3>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {slotDef.options.map((opt) => {
                          const key = `${slotDef.slot}:${opt.value}`;
                          const owned = profile.owned.includes(key) || opt.cost === 0;
                          const equipped = profile.loadout[slotDef.slot] === opt.value;
                          const canBuy = profile.coins >= opt.cost;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => handleSelectOrBuy(slotDef.slot, opt.value, opt.cost)}
                              disabled={!owned && !canBuy}
                              className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                                equipped
                                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                                  : owned
                                    ? 'border-white/15 bg-white/5 text-slate-200 hover:border-white/30'
                                    : canBuy
                                      ? 'border-amber-400/30 bg-amber-500/5 text-amber-100 hover:bg-amber-500/15'
                                      : 'border-white/5 bg-white/[0.02] text-slate-500 opacity-55'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate text-xs font-bold">{opt.label}</span>
                                {equipped ? (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                ) : owned ? null : (
                                  <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300">৳{opt.cost}</span>
                                )}
                              </div>
                              {opt.desc && <p className="mt-0.5 truncate text-[10px] text-slate-400">{opt.desc}</p>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
