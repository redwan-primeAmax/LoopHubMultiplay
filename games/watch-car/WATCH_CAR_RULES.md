# Power Battle Watch Car — 16 Universal Rules

1. **Zero Cross-Car Bleed**: Never render another car's doors, hatches, or weapon bases on a different `carId`.
2. **Canonical Metallic Color Lock**: Override `.glb` `vertexColors`/default textures on weapons with `carId`-matched PBR metallic + emissive tints.
3. **Restrained Neon & Bloom**: Keep bloom (`luminanceThreshold >= 1.05`) strictly on seam lines, wheel rings, muzzle flashes, and energy cores—never wash out silhouettes.
4. **Dynamic Face-Expression Sync**: Sync windshield eyes to active state (`determined`, `attack`, `boost`, `hurt`, `dragon`).
5. **State-Isolated Weapon Rule**: Opening one skill (`laser`, `pulse`, `booster`, `shield`, `railgun`, `dragon`) must never open another skill's hatch, pod, or cannon.
6. **4-Step Cartoon Weapon Sequence**: Every major weapon follows: open panel/hatch -> charge/load -> clear release & recoil -> close & cooldown.
7. **Exact Muzzle-Anchor Origin**: Spawn projectiles and muzzle flashes from the exact barrel, side pod, or trunk launcher origin—never the center of the car.
8. **Release & Recoil Physics**: Heavy shots and railguns kick back the barrel/turret + body pitch/pushback + 50-90ms hit-stop and camera shake.
9. **Live Driving & Suspension Feedback**: Front-wheel steering pivots, acceleration squat/dive, cornering roll, drift tire glow, and boost exhaust flames stay live.
10. **Automated Special Maneuvers**: Acrobatic moves (e.g., Avan *Spin Jump*) temporarily lock steering and execute a smooth airborne arc/spin over or past the opponent while allowing weapon firing mid-air.
11. **Active Minions & Homing**: Sub-units and traps (*Phantom Spider*, *Micro Missile*, *Blue Rain*) actively chase/track inside range and remain destructible.
12. **Battle Pacing & Clash/Counter**: Follow the cartoon rhythm: Opening Chase -> Weapon Exchange -> Guard/Dodge -> Counter/Clash Prompt -> Power Coin Rush (Round 2+).
13. **Canonical Scale & Arena Landmarks**: Maintain car-length to stadium-diameter ratio (~1:14 to 1:18), glossy ice-blue floor, H-wing emblem, royal-blue curved wall, and LED ribbon.
14. **Frame-Safe Animations & Preview Camera**: Keep missiles, arcs, boosters, and fire rings cleanly inside the camera frame and above the floor (`y > 0`).
15. **Zero-Latency Preloaded Audio (1.5x)**: Eagerly preload active car MP3s on selection/mount (no lazy `HEAD` fetch on click) and play at `1.5x` speed immediately on trigger.
16. **Minimal Car-Matched UI**: No confusing duplicate buttons (no separate `Quick Shot`). Use car-matched icons, colors, short names, and Two-Step Flow (`Select Weapon -> Fire`).
