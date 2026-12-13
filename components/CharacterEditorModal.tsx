'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, Palette, Shuffle, Sparkles, User, X } from 'lucide-react';
import {
  ACCESSORY_OPTIONS,
  CharacterProfile,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFIT_STYLES,
  PANTS_COLORS,
  randomizeCharacterProfile,
  SHIRT_COLORS,
  SKIN_TONES,
} from '@/lib/character/characterProfile';
import { createStudioRenderer } from '@/lib/three/sceneKit';
import { createProceduralHeroCharacter, ProceduralCharacterHandle } from '@/games/open-world/characterMesh';

interface CharacterEditorModalProps {
  open: boolean;
  initialProfile: CharacterProfile;
  playerName: string;
  onSave: (profile: CharacterProfile) => void;
  onClose: () => void;
}

type EditorTab = 'look' | 'outfit' | 'colors';

export default function CharacterEditorModal({
  open,
  initialProfile,
  playerName,
  onSave,
  onClose,
}: CharacterEditorModalProps) {
  const [draft, setDraft] = useState<CharacterProfile>(initialProfile);
  const [tab, setTab] = useState<EditorTab>('look');
  const stageRef = useRef<HTMLDivElement | null>(null);
  const charHandleRef = useRef<ProceduralCharacterHandle | null>(null);
  const dragRotRef = useRef({ dragging: false, lastX: 0, yaw: 0.35 });
  const initialProfileRef = useRef(initialProfile);
  useEffect(() => {
    initialProfileRef.current = initialProfile;
  }, [initialProfile]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setDraft(initialProfile);
    });
    return () => {
      active = false;
    };
  }, [open, initialProfile]);

  const [webglFallback, setWebglFallback] = useState(false);
  const [retrySeq, setRetrySeq] = useState(0);

  useEffect(() => {
    if (!open || !stageRef.current) return;
    const container = stageRef.current;
    let disposed = false;
    let rafId = 0;
    let character: ProceduralCharacterHandle | null = null;
    let pedestal: THREE.Mesh | null = null;
    let ring: THREE.Mesh | null = null;
    let studio: ReturnType<typeof createStudioRenderer> | null = null;
    let onResize: (() => void) | null = null;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0F172A');

    try {
      const camera = new THREE.PerspectiveCamera(
        36,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.1,
        40
      );
      camera.position.set(0, 1.38, 3.6);
      camera.lookAt(0, 1.02, 0);

      studio = createStudioRenderer(container, scene, {
        maxPixelRatio: 1.5,
        onContextLost: () => { if (!disposed) setWebglFallback(true); },
        onContextRestored: () => { if (!disposed) setWebglFallback(false); },
      });

      const ambient = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.35);
      const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.5);
      keyLight.position.set(2.5, 4.5, 3.5);
      const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
      rimLight.position.set(-3, 2.5, -2.5);
      scene.add(ambient, keyLight, rimLight);

      pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.08, 0.14, 24),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.35 })
      );
      pedestal.position.y = -0.07;
      ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.96, 0.03, 8, 32),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.55,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.01;
      scene.add(pedestal, ring);

      character = createProceduralHeroCharacter('casual', false, initialProfileRef.current);
      character.root.rotation.y = Math.PI + dragRotRef.current.yaw;
      scene.add(character.root);
      charHandleRef.current = character;

      let lastTime = performance.now();
      let stride = 0;

      const animate = (now: number) => {
        if (disposed || !studio) return;
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        stride += dt * 2.2;
        if (!dragRotRef.current.dragging) {
          dragRotRef.current.yaw += dt * 0.45;
        }
        if (character) {
          character.root.rotation.y = Math.PI + dragRotRef.current.yaw;
          character.update(dt, 0.25, stride);
        }
        if (!studio.isContextLost()) {
          try {
            studio.renderer.render(scene, camera);
          } catch {
            setWebglFallback(true);
          }
        }
        rafId = window.requestAnimationFrame(animate);
      };
      rafId = window.requestAnimationFrame(animate);

      onResize = () => {
        if (!studio) return;
        const w = Math.max(200, container.clientWidth);
        const h = Math.max(180, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        studio.resize(w, h);
      };
      window.addEventListener('resize', onResize);
      queueMicrotask(() => { if (!disposed) setWebglFallback(false); });
    } catch {
      queueMicrotask(() => { if (!disposed) setWebglFallback(true); });
    }

    return () => {
      disposed = true;
      if (onResize) window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(rafId);
      charHandleRef.current = null;
      character?.dispose();
      pedestal?.geometry.dispose();
      if (pedestal) (pedestal.material as THREE.Material).dispose();
      ring?.geometry.dispose();
      if (ring) (ring.material as THREE.Material).dispose();
      studio?.dispose();
    };
  }, [open, retrySeq]);

  useEffect(() => {
    if (open && charHandleRef.current) {
      charHandleRef.current.applyProfile(draft);
    }
  }, [draft, open]);

  if (!open) return null;

  return (
    <div
      data-testid="character-editor-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/88 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#131C31] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0B1120] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
              <User className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold text-white">
                Edit Your Character
              </h2>
              <p className="truncate text-[11px] text-slate-400">
                {playerName || 'Player'} · Syncs across every LanPlay game
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDraft(randomizeCharacterProfile())}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <Shuffle className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Random</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Character Editor"
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: Live 3D Turntable + Customizer Controls */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[260px_1fr]">
          {/* Live 3D Character Stage */}
          <div className="relative flex flex-col items-center justify-center border-b border-white/10 bg-[#0F172A] md:border-b-0 md:border-r">
            <div
              ref={stageRef}
              onPointerDown={(e) => {
                dragRotRef.current.dragging = true;
                dragRotRef.current.lastX = e.clientX;
              }}
              onPointerMove={(e) => {
                if (!dragRotRef.current.dragging) return;
                const dx = e.clientX - dragRotRef.current.lastX;
                dragRotRef.current.lastX = e.clientX;
                dragRotRef.current.yaw += dx * 0.015;
              }}
              onPointerUp={() => {
                dragRotRef.current.dragging = false;
              }}
              onPointerLeave={() => {
                dragRotRef.current.dragging = false;
              }}
              className="h-52 w-full cursor-grab active:cursor-grabbing md:h-full md:min-h-[320px] touch-none"
            />
            {webglFallback ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#0F172A] p-4 text-center">
                <div className="flex flex-col items-center gap-1">
                  <div className="h-9 w-9 rounded-full border-2 border-white/25" style={{ backgroundColor: draft.skinTone }} />
                  <div className="h-11 w-12 rounded-xl border border-white/20" style={{ backgroundColor: draft.shirtColor }} />
                  <div className="h-9 w-9 rounded-lg border border-white/20" style={{ backgroundColor: draft.pantsColor }} />
                </div>
                <p className="text-[11px] text-slate-300">
                  3D preview unavailable on this WebGL context — swatches still save live!
                </p>
                <button
                  type="button"
                  onClick={() => setRetrySeq((n) => n + 1)}
                  className="rounded-lg bg-amber-500/20 px-3 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30"
                >
                  Retry 3D Preview
                </button>
              </div>
            ) : (
              <span className="pointer-events-none absolute bottom-2.5 rounded-md bg-slate-950/75 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                Drag to rotate 360°
              </span>
            )}
          </div>

          {/* Right Controls Column */}
          <div className="flex flex-col p-4 space-y-4">
            {/* Section Tabs */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#0B1120] p-1">
              {(
                [
                  { id: 'look', label: 'Head & Style', icon: User },
                  { id: 'outfit', label: 'Outfit & Gear', icon: Sparkles },
                  { id: 'colors', label: 'Colors', icon: Palette },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                    tab === id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {tab === 'look' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">Skin Tone</p>
                  <div className="flex flex-wrap gap-2">
                    {SKIN_TONES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, skinTone: s.hex }))}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                          draft.skinTone === s.hex
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-white/10 bg-[#0B1120] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="h-4 w-4 rounded-full border border-white/20"
                          style={{ backgroundColor: s.hex }}
                        />
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">Hair / Headgear</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {HAIR_STYLES.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, hairStyle: h.id }))}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          draft.hairStyle === h.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-[#0B1120] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">Hair / Helmet Color</p>
                  <div className="flex flex-wrap gap-2">
                    {HAIR_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Hair color ${hex}`}
                        onClick={() => setDraft((prev) => ({ ...prev, hairColor: hex }))}
                        className={`h-8 w-8 rounded-lg border-2 transition-transform active:scale-95 ${
                          draft.hairColor === hex
                            ? 'border-amber-400 scale-110'
                            : 'border-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'outfit' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">Outfit Style</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {OUTFIT_STYLES.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, outfitStyle: o.id }))}
                        className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                          draft.outfitStyle === o.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-[#0B1120] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">Face Accessory</p>
                  <div className="grid grid-cols-2 gap-2">
                    {ACCESSORY_OPTIONS.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, accessory: a.id }))}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          draft.accessory === a.id
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/10 bg-[#0B1120] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'colors' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">Jacket / Shirt Color</p>
                  <div className="flex flex-wrap gap-2">
                    {SHIRT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Shirt color ${hex}`}
                        onClick={() => setDraft((prev) => ({ ...prev, shirtColor: hex }))}
                        className={`h-8 w-8 rounded-lg border-2 transition-transform active:scale-95 ${
                          draft.shirtColor === hex
                            ? 'border-amber-400 scale-110'
                            : 'border-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">Pants Color</p>
                  <div className="flex flex-wrap gap-2">
                    {PANTS_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Pants color ${hex}`}
                        onClick={() => setDraft((prev) => ({ ...prev, pantsColor: hex }))}
                        className={`h-8 w-8 rounded-lg border-2 transition-transform active:scale-95 ${
                          draft.pantsColor === hex
                            ? 'border-amber-400 scale-110'
                            : 'border-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-300">Trim / Accent Color</p>
                  <div className="flex flex-wrap gap-2">
                    {SHIRT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Accent color ${hex}`}
                        onClick={() => setDraft((prev) => ({ ...prev, accentColor: hex }))}
                        className={`h-7 w-7 rounded-lg border-2 transition-transform active:scale-95 ${
                          draft.accentColor === hex
                            ? 'border-white scale-110'
                            : 'border-white/15'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 border-t border-white/10 bg-[#0B1120] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="save-character-btn"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            <Check className="h-4 w-4" />
            Save Character
          </button>
        </div>
      </div>
    </div>
  );
}
