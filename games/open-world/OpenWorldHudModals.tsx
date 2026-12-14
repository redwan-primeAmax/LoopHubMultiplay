'use client';

import React, { useRef, useState } from 'react';
import {
  Bomb,
  Box,
  Compass,
  Crosshair,
  Flag,
  Flame,
  Gamepad2,
  Hand,
  LogOut,
  MapPin,
  Moon,
  Rocket,
  RotateCcw,
  Settings,
  Shield,
  ShoppingBag,
  Sliders,
  Sun,
  Target,
  Undo2,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import { MAP_TELEPORTS, STORE_ITEMS, WEAPON_CATALOG } from './cheats';
import { MEGA_RAMP_COURSES } from './missionsAndModes';
import {
  BlockKind,
  ControlLayoutMode,
  GameModeId,
  GraphicsQuality,
  MegaRampCourseId,
  OpenWorldSnapshot,
  WeaponId,
  WORLD_HALF_SIZE,
} from './types';
import {
  DINO_PARK_CENTER,
  MILITARY_BASE_CENTER,
  PETROL_PUMP_POS,
  RACE_START_POS,
  WATER_ZONE,
  WEAPON_STORE_POS,
} from './engine';

interface SettingsModalProps {
  open: boolean;
  graphicsQuality: GraphicsQuality;
  cameraSensitivity: number;
  controlLayout: ControlLayoutMode;
  sfxVolume: number;
  gameMode: GameModeId;
  rampCourse?: MegaRampCourseId;
  nightMode: boolean;
  onClose: () => void;
  onChangeGraphics: (q: GraphicsQuality) => void;
  onChangeSensitivity: (val: number) => void;
  onChangeControlLayout: (mode: ControlLayoutMode) => void;
  onChangeVolume: (vol: number) => void;
  onChangeGameMode: (mode: GameModeId) => void;
  onSelectRampCourse?: (course: MegaRampCourseId) => void;
  onToggleNight: () => void;
  onOpenFullMap: () => void;
  onExitToLobby: () => void;
}

export function SettingsAndModeModal({
  open,
  graphicsQuality,
  cameraSensitivity,
  controlLayout,
  sfxVolume,
  gameMode,
  rampCourse = 1,
  nightMode,
  onClose,
  onChangeGraphics,
  onChangeSensitivity,
  onChangeControlLayout,
  onChangeVolume,
  onChangeGameMode,
  onSelectRampCourse,
  onToggleNight,
  onOpenFullMap,
  onExitToLobby,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-white/15 bg-[#090F1E] p-4 shadow-2xl space-y-3.5">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <Settings className="h-4 w-4 text-amber-400" />
            Game Modes &amp; Settings
          </div>
          <button
            type="button"
            tabIndex={-1}
            onClick={onClose}
            aria-label="Close Settings"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Game Mode Switcher */}
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
            <Gamepad2 className="h-3.5 w-3.5" />
            Quick Mode Switcher
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'freeroam', label: 'Free Roam' },
                { id: 'megaramp', label: 'Mega Ramp Stunts' },
                { id: 'zombies', label: 'Zombie Survival' },
                { id: 'race', label: 'Street Race' },
                { id: 'mission', label: 'City Missions' },
                { id: 'drag', label: 'Highway Drag' },
                { id: 'sandbox', label: 'Block Sandbox' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                tabIndex={-1}
                onClick={() => {
                  onChangeGameMode(m.id);
                  if (m.id !== 'megaramp') onClose();
                }}
                className={`rounded-xl border py-2 text-xs font-bold ${
                  gameMode === m.id
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-white/10 bg-[#131C31] text-slate-200 hover:border-white/30'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {onSelectRampCourse && (
            <div className="space-y-1 pt-1">
              <p className="text-[10px] font-bold text-rose-300">Mega Ramp Course (1–5)</p>
              <div className="grid grid-cols-5 gap-1">
                {MEGA_RAMP_COURSES.map((rc) => (
                  <button
                    key={rc.id}
                    type="button"
                    tabIndex={-1}
                    title={rc.title}
                    onClick={() => {
                      onSelectRampCourse(rc.id);
                      onClose();
                    }}
                    className={`rounded-lg border py-1.5 text-[10px] font-black ${
                      rampCourse === rc.id && gameMode === 'megaramp'
                        ? 'border-rose-400 bg-rose-500 text-white'
                        : 'border-white/10 bg-[#131C31] text-slate-300 hover:border-rose-400/50'
                    }`}
                  >
                    #{rc.id}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Control Layout Selector */}
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
            <Compass className="h-3.5 w-3.5" />
            Vehicle Steering Layout
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'buttons', label: 'Buttons' },
                { id: 'wheel', label: 'Steer Wheel' },
                { id: 'tilt', label: 'Tilt Gyro' },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                tabIndex={-1}
                onClick={() => onChangeControlLayout(c.id)}
                className={`rounded-xl border py-1.5 text-xs font-bold ${
                  controlLayout === c.id
                    ? 'border-sky-400 bg-sky-500 text-slate-950'
                    : 'border-white/10 bg-[#131C31] text-slate-200'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Graphics Quality */}
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
            <Sliders className="h-3.5 w-3.5" />
            Graphics Quality
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(['low', 'medium', 'high'] as const).map((q) => (
              <button
                key={q}
                type="button"
                tabIndex={-1}
                onClick={() => onChangeGraphics(q)}
                className={`rounded-xl border py-1.5 text-xs font-bold uppercase ${
                  graphicsQuality === q
                    ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                    : 'border-white/10 bg-[#131C31] text-slate-200'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Sliders: Sensitivity + Sound Volume */}
        <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#131C31] p-3">
          <label className="block">
            <div className="flex justify-between text-xs font-semibold text-slate-200">
              <span>Camera Sensitivity</span>
              <span className="font-mono text-amber-300">{cameraSensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={1.8}
              step={0.1}
              value={cameraSensitivity}
              onChange={(e) => onChangeSensitivity(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
          </label>
          <label className="block">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                {sfxVolume <= 0.01 ? (
                  <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                )}
                SFX Volume
              </span>
              <span className="font-mono text-emerald-300">{Math.round(sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVolume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </label>
        </div>

        {/* Bottom Utility Actions */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            tabIndex={-1}
            onClick={onToggleNight}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#131C31] py-2 text-xs font-bold text-slate-200 hover:text-white"
          >
            {nightMode ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-sky-300" />}
            {nightMode ? 'Day' : 'Night'}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              onClose();
              onOpenFullMap();
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 py-2 text-xs font-bold text-sky-300"
          >
            <MapPin className="h-3.5 w-3.5" />
            World Map
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={onExitToLobby}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 py-2 text-xs font-bold text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Lobby
          </button>
        </div>
      </div>
    </div>
  );
}

interface FullWorldMapModalProps {
  open: boolean;
  snapshot: OpenWorldSnapshot;
  localPlayerId: string;
  onClose: () => void;
  onTeleport: (spotId: string) => void;
}

export function FullWorldMapModal({
  open,
  snapshot,
  localPlayerId,
  onClose,
  onTeleport,
}: FullWorldMapModalProps) {
  const [zoneFilter, setZoneFilter] = useState<'All' | 'City 1' | 'City 2' | 'City 3'>('All');
  if (!open) return null;

  const toPct = (v: number) => Math.max(2, Math.min(98, ((v + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100));
  const spots = MAP_TELEPORTS.filter((s) => zoneFilter === 'All' || s.zone === zoneFilter);

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="flex h-full max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-[#080E1C] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#0F172A] px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <MapPin className="h-4 w-4 text-amber-400" />
            Dhaka 3-Zone Interactive Map &amp; Fast Travel
          </div>
          <button
            type="button"
            tabIndex={-1}
            onClick={onClose}
            aria-label="Close Map"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:flex-row">
          {/* Interactive Radar Canvas */}
          <div className="relative aspect-square h-full max-h-[360px] sm:max-h-none mx-auto overflow-hidden rounded-2xl border-2 border-amber-400/50 bg-[#172C22]">
            {/* Water Zone */}
            <div
              style={{
                left: `${toPct(WATER_ZONE.minX)}%`,
                top: `${toPct(WATER_ZONE.minZ)}%`,
                width: `${toPct(WATER_ZONE.maxX) - toPct(WATER_ZONE.minX)}%`,
                height: `${toPct(WATER_ZONE.maxZ) - toPct(WATER_ZONE.minZ)}%`,
              }}
              className="absolute rounded-md bg-cyan-600/65 border border-cyan-300/40"
            />
            {/* Railway Perimeter Loop */}
            <div className="pointer-events-none absolute inset-[8%] rounded-2xl border border-dashed border-amber-300/50" />
            {/* Perimeter Ring Highway + Central Safehouse Highway + Center Playground */}
            <div
              style={{
                left: `${toPct(-147)}%`,
                top: `${toPct(-147)}%`,
                width: `${toPct(147) - toPct(-147)}%`,
                height: `${toPct(147) - toPct(-147)}%`,
              }}
              className="pointer-events-none absolute border-2 border-slate-500/85"
            />
            <div
              style={{
                left: `${toPct(-147)}%`,
                top: `${toPct(21)}%`,
                width: `${toPct(147) - toPct(-147)}%`,
              }}
              className="pointer-events-none absolute h-1 bg-slate-400/85"
            />
            <div
              style={{
                left: `${toPct(-43)}%`,
                top: `${toPct(32)}%`,
                width: `${toPct(43) - toPct(-43)}%`,
                height: `${toPct(84) - toPct(32)}%`,
              }}
              className="pointer-events-none absolute rounded-sm bg-emerald-500/45 border border-emerald-300/70"
            />
            {/* Airport Runway */}
            <div
              style={{ left: `${toPct(178)}%`, top: `${toPct(-10)}%` }}
              className="absolute h-28 w-4 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-slate-400/85 border border-sky-300"
            />
            {/* Military Base */}
            <div
              style={{ left: `${toPct(MILITARY_BASE_CENTER.x)}%`, top: `${toPct(MILITARY_BASE_CENTER.z)}%` }}
              className="absolute h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-md border border-lime-400/70 bg-lime-900/60"
            />
            {/* Dino Park */}
            <div
              style={{ left: `${toPct(DINO_PARK_CENTER.x)}%`, top: `${toPct(DINO_PARK_CENTER.z)}%` }}
              className="absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border border-emerald-300/70 bg-emerald-700/55"
            />

            {/* Clickable POI Teleport Pins */}
            {MAP_TELEPORTS.map((spot) => (
              <button
                key={spot.id}
                type="button"
                tabIndex={-1}
                onClick={() => {
                  onTeleport(spot.id);
                  onClose();
                }}
                title={`Teleport: ${spot.label}`}
                style={{ left: `${toPct(spot.x)}%`, top: `${toPct(spot.z)}%` }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              >
                <span
                  style={{ backgroundColor: spot.color }}
                  className="h-3 w-3 rounded-full border border-slate-950 shadow group-hover:scale-125 transition-transform"
                />
                <span className="mt-0.5 rounded bg-black/75 px-1 text-[8px] font-bold text-white whitespace-nowrap opacity-85 group-hover:opacity-100">
                  {spot.label.split(' ')[0]}
                </span>
              </button>
            ))}

            {/* Express Train */}
            <span
              title="Express Train"
              style={{ left: `${toPct(snapshot.train.x)}%`, top: `${toPct(snapshot.train.z)}%` }}
              className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-cyan-300 ring-2 ring-slate-950"
            />

            {/* Police Units */}
            {snapshot.policeUnits.map((cop) => (
              <span
                key={cop.id}
                style={{ left: `${toPct(cop.x)}%`, top: `${toPct(cop.z)}%` }}
                className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-400 ring-1 ring-rose-500"
              />
            ))}

            {/* Players */}
            {snapshot.players.map((pl) => {
              const isSelf = pl.id === localPlayerId;
              return (
                <span
                  key={pl.id}
                  title={pl.name}
                  style={{
                    left: `${toPct(pl.x)}%`,
                    top: `${toPct(pl.z)}%`,
                    backgroundColor: pl.color,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                    isSelf ? 'z-20 h-4 w-4 border-2 border-white shadow-lg' : 'z-10 h-3 w-3 border border-slate-950'
                  }`}
                />
              );
            })}
          </div>

          {/* Right Fast-Travel Directory */}
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#131C31] p-1">
              {(['All', 'City 1', 'City 2', 'City 3'] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  tabIndex={-1}
                  onClick={() => setZoneFilter(z)}
                  className={`rounded-lg py-1 text-[11px] font-bold ${
                    zoneFilter === z ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  {z}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto space-y-1 pr-1">
              {spots.map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    onTeleport(spot.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#131C31] px-3 py-2 text-left hover:border-amber-400/60"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: spot.color }}
                    />
                    {spot.label}
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-sky-300">
                    {spot.zone} →
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface WeaponWheelModalProps {
  open: boolean;
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  grenadeCount: number;
  onClose: () => void;
  onSelectWeapon: (id: WeaponId) => void;
}

export function WeaponWheelModal({
  open,
  activeWeapon,
  unlockedWeapons,
  grenadeCount,
  onClose,
  onSelectWeapon,
}: WeaponWheelModalProps) {
  if (!open) return null;

  const getIcon = (id: WeaponId) => {
    if (id === 'fists') return Hand;
    if (id === 'rpg') return Rocket;
    if (id === 'stickybomb') return Bomb;
    if (id === 'minigun' || id === 'ak47') return Flame;
    return Crosshair;
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-[#090F1E] p-4 shadow-2xl space-y-3">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <span className="flex items-center gap-2 text-sm font-black text-white">
            <Crosshair className="h-4 w-4 text-amber-400" />
            Weapon Arsenal
          </span>
          <button
            type="button"
            tabIndex={-1}
            onClick={onClose}
            aria-label="Close Weapon Wheel"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {WEAPON_CATALOG.map((w) => {
            const Icon = getIcon(w.id);
            const active = activeWeapon === w.id;
            const unlocked = unlockedWeapons.includes(w.id) || true;
            return (
              <button
                key={w.id}
                type="button"
                tabIndex={-1}
                disabled={!unlocked}
                onClick={() => {
                  onSelectWeapon(w.id);
                  onClose();
                }}
                className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-amber-300 bg-amber-500 text-slate-950'
                    : 'border-white/10 bg-[#131C31] text-white hover:border-amber-400/60'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-black">{w.label}</p>
                  <p className={`text-[10px] font-mono ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                    DMG {w.damage} · {w.range}m
                  </p>
                </div>
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#131C31] px-3 py-2 text-xs font-semibold text-slate-200">
          <span className="inline-flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5 text-cyan-300" />
            Grenades Available
          </span>
          <span className="font-mono font-black text-amber-300">{grenadeCount}</span>
        </div>
      </div>
    </div>
  );
}

interface ArsenalStoreModalProps {
  open: boolean;
  cash: number;
  unlockedWeapons: WeaponId[];
  onClose: () => void;
  onBuy: (itemId: string) => void;
}

export function ArsenalStoreModal({
  open,
  cash,
  unlockedWeapons,
  onClose,
  onBuy,
}: ArsenalStoreModalProps) {
  if (!open) return null;
  return (
    <div className="w-64 rounded-2xl border border-emerald-400/40 bg-[#070D19]/96 p-2.5 shadow-2xl">
      <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
        <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
          <ShoppingBag className="h-3.5 w-3.5" />
          Arsenal Store (৳{cash})
        </span>
        <button
          type="button"
          tabIndex={-1}
          onClick={onClose}
          className="rounded-md p-0.5 text-slate-400 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="space-y-1.5">
        {STORE_ITEMS.map((item) => {
          const alreadyOwned =
            (item.id === 'ak47' && unlockedWeapons.includes('ak47')) ||
            (item.id === 'rpg' && unlockedWeapons.includes('rpg'));
          return (
            <button
              key={item.id}
              type="button"
              tabIndex={-1}
              disabled={alreadyOwned || cash < item.price}
              onClick={() => onBuy(item.id)}
              className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-left text-[11px] hover:border-emerald-400/50 hover:bg-emerald-500/15 disabled:opacity-45"
            >
              <div>
                <p className="font-bold text-white">{item.label}</p>
                <p className="text-[10px] text-slate-400">{item.desc}</p>
              </div>
              <span className="font-mono font-bold text-amber-300">
                {alreadyOwned ? 'OWNED' : `৳${item.price}`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface TouchSteeringWheelProps {
  onSteer: (value: number) => void;
}

export function TouchSteeringWheel({ onSteer }: TouchSteeringWheelProps) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [angleDeg, setAngleDeg] = useState(0);

  const updateAngle = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    deg = Math.max(-75, Math.min(75, deg));
    setAngleDeg(deg);
    onSteer(Math.max(-1, Math.min(1, deg / 65)));
  };

  const resetWheel = () => {
    pointerIdRef.current = null;
    setAngleDeg(0);
    onSteer(0);
  };

  return (
    <div
      ref={wheelRef}
      role="slider"
      aria-label="Steering Wheel"
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={Math.round((angleDeg / 65) * 100) / 100}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pointerIdRef.current !== null) return;
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
        updateAngle(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        updateAngle(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        resetWheel();
      }}
      onPointerCancel={resetWheel}
      onLostPointerCapture={resetWheel}
      style={{ transform: `rotate(${angleDeg}deg)` }}
      className="relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border-[6px] border-slate-300/80 bg-[#070D19]/85 shadow-2xl"
    >
      <div className="pointer-events-none h-2 w-full bg-slate-400/75" />
      <div className="pointer-events-none absolute h-12 w-2 bottom-2 bg-slate-400/75" />
      <div className="pointer-events-none h-8 w-8 rounded-full border-2 border-amber-400 bg-slate-900" />
    </div>
  );
}

export const HUD_ICON_BADGE_MAP = {
  flag: Flag,
  petrol: Flame,
  store: ShoppingBag,
  dino: Compass,
  military: Shield,
  petrolPos: PETROL_PUMP_POS,
  storePos: WEAPON_STORE_POS,
  racePos: RACE_START_POS,
};

interface ModeHudOverlayProps {
  gameMode: GameModeId;
  rampCourse?: MegaRampCourseId;
  mission?: OpenWorldSnapshot['mission'];
  dragRace?: OpenWorldSnapshot['dragRace'];
  isSwimming?: boolean;
  lastJumpDistM?: number;
  bestJumpDistM?: number;
  blockCount?: number;
  onRetryDrag: () => void;
  onSelectRampCourse: (c: MegaRampCourseId) => void;
  onPlaceBlock: (kind: BlockKind) => void;
  onRemoveBlock: () => void;
}

export function ModeHudOverlay({
  gameMode,
  rampCourse = 1,
  mission,
  dragRace,
  isSwimming,
  lastJumpDistM = 0,
  bestJumpDistM = 0,
  blockCount = 0,
  onRetryDrag,
  onSelectRampCourse,
  onPlaceBlock,
  onRemoveBlock,
}: ModeHudOverlayProps) {
  const showMission = mission && mission.status === 'active';
  const showDrag = gameMode === 'drag' || (dragRace && dragRace.status !== 'idle');
  const showRampBar = gameMode === 'megaramp';
  const showJump = showRampBar || lastJumpDistM >= 8;

  return (
    <>
      {(showMission || showDrag || showRampBar || showJump || isSwimming) && (
        <div className="pointer-events-none fixed top-16 left-1/2 z-20 flex -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 max-w-[92vw]">
          {showMission && mission && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/55 bg-[#070D19]/92 px-3 py-1 text-xs font-bold text-white shadow-xl">
              <Target className="h-3.5 w-3.5 text-amber-400" />
              <span className="uppercase text-amber-300">{mission.type.replace('_', ' ')}</span>
              <span className="font-mono text-emerald-300">
                {mission.collected}/{mission.target}
              </span>
              <span className="font-mono text-rose-300">{Math.ceil(mission.timeLeftSec)}s</span>
            </div>
          )}

          {showDrag && dragRace && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-sky-400/55 bg-[#070D19]/92 px-3 py-1 text-xs font-bold text-white shadow-xl">
              <Flag className="h-3.5 w-3.5 text-sky-400" />
              {dragRace.status === 'countdown' ? (
                <span className="font-mono text-amber-300">
                  DRAG IN {Math.max(1, Math.ceil(dragRace.countdownSec))}
                </span>
              ) : (
                <span className="font-mono text-sky-300">
                  {dragRace.distanceM}/{dragRace.targetDistM}m
                </span>
              )}
              {(dragRace.status === 'wrecked' || dragRace.status === 'won') && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={onRetryDrag}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2 py-0.5 text-[10px] font-black text-slate-950 hover:bg-amber-400"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          )}

          {showJump && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-[#070D19]/92 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-300 shadow-lg">
              <span>JUMP {lastJumpDistM}m</span>
              {bestJumpDistM > 0 && <span className="text-amber-300">BEST {bestJumpDistM}m</span>}
            </div>
          )}

          {showRampBar && (
            <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-rose-400/45 bg-[#070D19]/92 p-1 shadow-lg">
              {([1, 2, 3, 4, 5] as const).map((cid) => (
                <button
                  key={cid}
                  type="button"
                  tabIndex={-1}
                  onClick={() => onSelectRampCourse(cid)}
                  className={`rounded-lg px-2 py-0.5 text-[10px] font-black ${
                    rampCourse === cid
                      ? 'bg-rose-500 text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  R{cid}
                </button>
              ))}
            </div>
          )}

          {isSwimming && (
            <div className="flex items-center gap-1 rounded-xl border border-cyan-400/55 bg-[#070D19]/92 px-2.5 py-1 text-[11px] font-bold text-cyan-300 shadow-lg">
              <Waves className="h-3.5 w-3.5" />
              Swimming
            </div>
          )}
        </div>
      )}

      {gameMode === 'sandbox' && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-violet-400/55 bg-[#070D19]/92 p-1.5 shadow-2xl">
          {(
            [
              { kind: 'block_concrete', label: 'Concrete' },
              { kind: 'block_grass', label: 'Grass' },
              { kind: 'block_wood', label: 'Wood' },
              { kind: 'block_tree', label: 'Tree' },
            ] as const
          ).map((b) => (
            <button
              key={b.kind}
              type="button"
              tabIndex={-1}
              onClick={() => onPlaceBlock(b.kind)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#131C31] px-2.5 py-1.5 text-[11px] font-bold text-white hover:border-violet-400 hover:bg-violet-500/25 active:scale-95 touch-none select-none"
            >
              <Box className="h-3.5 w-3.5 text-violet-300" />
              {b.label}
            </button>
          ))}
          <button
            type="button"
            tabIndex={-1}
            disabled={blockCount === 0}
            onClick={onRemoveBlock}
            className="inline-flex items-center gap-1 rounded-xl border border-rose-400/45 bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 disabled:opacity-40 touch-none select-none"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo ({blockCount})
          </button>
        </div>
      )}
    </>
  );
}
