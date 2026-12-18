# Power Battle Watch Car — 100 Graphics, VFX & Animation Status Map

Built with a strict low-end CPU/GPU budget: **4 InstancedMesh pools** (`watchCarVfxExt.ts`) + **1 InstancedMesh skidmark pool** + **1 Points starfield** + GPU-composited CSS/SVG HUD.

## 1. Car Body, Materials & Shaders (1–10)
- [x] 1–7, 9–10: PBR clearcoat paint, PMREM stadium reflections, tire/rim PBR, seam glow, heat exhaust flame, glass specular (`carGlbLoader.ts`, `carModels.ts`, `carLivery.ts`, `watchCarScene.ts`)
- [x] 8: Soft radial canvas contact shadow (`carModels.ts`)

## 2. Face & Expression Animation (11–20)
- [x] 11–12, 17: Auto eye-blink (~4.1s), steering gaze shift, low-HP eye flicker (`watchCarScene.ts`)
- [x] 13–16, 18–20: Dynamic state eyes (`determined`, `attack`, `boost`, `hit`, `dragon`) with dark pupil core & specular glint (`carEyeTextures.ts`)

## 3. Driving, Suspension & Physics Animation (21–30)
- [x] 21–27, 29–30: Squat/dive, drift roll, idle rev vibration, low-HP jitter, Avan `Spin Jump` arc + spin, high-speed rim glow pulse (`watchCarScene.ts`, `enginePhysics.ts`)
- [x] 28: Front-wheel steering pivots & independent wheel spin (`carModels.ts`)

## 4–6. Bluewill, Avan & Blood Weapons/VFX (31–60)
- [x] Bluewill (31–40): Louver wisps, charge implosion wisps, expanding railgun muzzle shock rings, cooling steam, Spin Defense hex sheen & impact ripple halo, Dragon aura puffs (`carWeapons.ts`, `watchCarVfxExt.ts`, `lightningSpinDefenseFx.ts`)
- [x] Avan (41–50): Lifted dark-glass canopy lid, crimson/steel color lock, cannon recoil pushback, distinct Micro Missile side pods, Fire Rope rear fire ring, Spin Jump thrust ring, fireball/rain FX (`carWeapons.ts`, `carGlbLoader.ts`, `engineSkills.ts`, `watchCarVfxExt.ts`)
- [x] Blood (51–60): Red-glowing cylindrical drill drums + friction sparks, active scuttling Phantom Spiders, LED slit-bar scanning on rear spoiler turret, Dark Glow ground vortex rings, Phantom Shield hex glow, bat-wisps (`carWeapons.ts`, `engine.ts`, `watchCarVfxExt.ts`)

## 7. Projectiles, Impacts & Destruction VFX (61–70)
- [x] 61–70: Fading scorch decals (14-slot pool), gravity-bouncing 3D metal sparks (28-slot pool), expanding shock/muzzle/wall rings (16-slot pool), puff/smoke/steam/wisp pool (36-slot pool) (`watchCarVfxExt.ts`, `sceneFxPool.ts`)

## 8. Stadium Arena & Lighting (71–80)
- [x] 71–80: Cartoon ice-blue H-wing floor, reactive scrolling LED ribbon, 8 floodlight buttresses + additive cones, launch portals, 96-particle 1-draw-call night bokeh starfield, 48-slot InstancedMesh drift skidmarks (`stadiumArena.ts`, `watchCarScene.ts`)

## 9. Camera & Scene Presentation (81–90)
- [x] 81–90: Turntable preview with element-colored pulse ring, smooth dual-car framing, damped shake, clash center push-in, stadium wall clamping, victory/defeat orbit camera (`watchCarCamera.ts`, `WatchCarPreview.tsx`)

## 10. UI Micro-Animations & Low-End Optimization (91–100)
- [x] 91–100: Damage-lag HP drain trail bar, shimmering Power Coin glow, directional SVG minimap arrows, thin low-HP edge pulse, adaptive DPR (`1.0` fallback) + auto-PostFX off + particle scale-down + `dt` clamp (`WatchHudTopBar.tsx`, `WatchHudOverlay.tsx`, `watchCarScene.ts`)
