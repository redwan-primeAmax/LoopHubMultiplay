'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Delete,
  MapPin,
  Palette,
  Phone,
  PhoneCall,
  PlusSquare,
  Shirt,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { soundFx } from '@/lib/audio/soundFx';
import {
  CHEAT_DIRECTORY,
  GARAGE_PAINTS,
  MAP_TELEPORTS,
  OUTFIT_CATALOG,
  RGS_PROP_CATALOG,
} from './cheats';
import { OutfitId, RgsPropKind, WorldModifiers } from './types';

interface PhoneCheatModalProps {
  open: boolean;
  modifiers: WorldModifiers;
  hasJetpack: boolean;
  infinityHealth: boolean;
  currentOutfit: OutfitId;
  onClose: () => void;
  onDialCheat: (code: string) => void;
  onPaintVehicle: (hex: string) => void;
  onSelectOutfit: (outfit: OutfitId) => void;
  onSpawnRgsProp: (kind: RgsPropKind) => void;
  onClearRgsProps: () => void;
  onTeleport: (spotId: string) => void;
}

type PhoneTab = 'dialer' | 'cheats' | 'style' | 'rgs';

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
const QUICK_CODES = [
  { code: '3000', tag: 'H2R' },
  { code: '51', tag: 'T-Rex' },
  { code: '4040', tag: 'Tank' },
  { code: '555', tag: 'Plane' },
];

/**
 * Landscape-optimized BD3D Smartphone Drawer.
 * Flex-column pinned within `calc(100dvh - 16px)` with compact height-aware controls so
 * 100% of the keypad, Call button, cheats, wardrobe, and RGS tools fit cleanly even on
 * 360px-tall mobile landscape screens with zero clipping!
 */
export default function PhoneCheatModal({
  open,
  modifiers,
  hasJetpack,
  infinityHealth,
  currentOutfit,
  onClose,
  onDialCheat,
  onPaintVehicle,
  onSelectOutfit,
  onSpawnRgsProp,
  onClearRgsProps,
  onTeleport,
}: PhoneCheatModalProps) {
  const [tab, setTab] = useState<PhoneTab>('dialer');
  const [dialValue, setDialValue] = useState('');
  const [cheatFilter, setCheatFilter] = useState<'Bikes' | 'Cars & Air' | 'Dinos & Powers'>('Bikes');

  useEffect(() => {
    if (!open || tab !== 'dialer') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        e.stopPropagation();
        soundFx.playKeypadBeep(Number(e.key));
        setDialValue((prev) => (prev.length < 6 ? prev + e.key : prev));
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        setDialValue((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter' && dialValue.trim()) {
        e.preventDefault();
        e.stopPropagation();
        onDialCheat(dialValue.trim());
        setDialValue('');
        onClose();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [dialValue, onClose, onDialCheat, open, tab]);

  if (!open) return null;

  const handleDigit = (d: string) => {
    if (d === '*' || d === '#') return;
    soundFx.playKeypadBeep(Number(d));
    setDialValue((prev) => (prev.length < 6 ? prev + d : prev));
  };

  const handleCall = () => {
    const clean = dialValue.trim();
    if (!clean) return;
    onDialCheat(clean);
    setDialValue('');
    onClose();
  };

  const filteredCheats = CHEAT_DIRECTORY.filter((c) => c.group === cheatFilter);

  return (
    <div
      data-testid="bd3d-phone-modal"
      className="pointer-events-auto fixed top-2 bottom-2 left-2 z-40 flex w-[min(268px,calc(100vw-16px))] sm:w-[292px] max-h-[calc(100dvh-16px)] flex-col overflow-hidden rounded-2xl border border-slate-600/80 bg-[#0B1120]/96 shadow-2xl backdrop-blur-md"
    >
      {/* Compact Sticky Phone Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#131C31] px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <Phone className="h-3.5 w-3.5 text-emerald-400" />
          <span className="font-display text-xs font-bold text-white whitespace-nowrap">
            BD3D Phone
          </span>
        </div>
        <button
          type="button"
          tabIndex={-1}
          onClick={onClose}
          aria-label="Close Phone"
          className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Compact Active Modifiers Strip */}
      {(modifiers.nightMode ||
        modifiers.slowMotion ||
        modifiers.superJumpLevel > 0 ||
        hasJetpack ||
        infinityHealth) && (
        <div className="flex shrink-0 flex-wrap gap-x-2 gap-y-0.5 border-b border-white/10 bg-[#0F172A] px-2.5 py-1 text-[10px] font-semibold">
          {modifiers.nightMode && <span className="text-sky-400">Night</span>}
          {modifiers.slowMotion && <span className="text-amber-400">Slow-Mo</span>}
          {modifiers.superJumpLevel === 1 && <span className="text-emerald-400">SuperJump</span>}
          {modifiers.superJumpLevel === 2 && <span className="text-emerald-300">UltraJump</span>}
          {hasJetpack && <span className="text-cyan-400">Jetpack</span>}
          {infinityHealth && <span className="text-rose-400">Inf HP</span>}
        </div>
      )}

      {/* Scrollable Adaptive Body — Never clips on short landscape phones */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-2.5">
        {tab === 'dialer' && (
          <div className="flex flex-col gap-1.5 sm:gap-2">
            {/* Compact Number Display + Inline Call Button */}
            <div className="flex items-center gap-1.5">
              <div className="flex h-9 flex-1 items-center justify-between rounded-lg border border-white/10 bg-[#070B14] px-2.5">
                <span className="font-mono text-lg font-bold tracking-[0.15em] text-white tabular-nums">
                  {dialValue || (
                    <span className="text-[11px] tracking-normal font-sans text-slate-500">
                      Dial code (3000, 51...)
                    </span>
                  )}
                </span>
                {dialValue && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setDialValue((v) => v.slice(0, -1))}
                    aria-label="Backspace"
                    className="p-0.5 text-slate-400 hover:text-white"
                  >
                    <Delete className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                tabIndex={-1}
                disabled={!dialValue.trim()}
                onClick={handleCall}
                aria-label="Call Cheat Code"
                className="flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 transition-colors"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                Call
              </button>
            </div>

            {/* Compact Tactile 3x4 Keypad */}
            <div className="grid grid-cols-3 gap-1.5">
              {KEYPAD.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  tabIndex={-1}
                  onClick={() => handleDigit(digit)}
                  disabled={digit === '*' || digit === '#'}
                  className="flex h-8 sm:h-9 items-center justify-center rounded-lg border border-white/10 bg-[#131C31] font-mono text-sm font-bold text-white hover:bg-[#1E293B] active:scale-95 disabled:opacity-35 transition-transform"
                >
                  {digit}
                </button>
              ))}
            </div>

            {/* 1-Tap Quick Favorites */}
            <div className="grid grid-cols-4 gap-1 pt-0.5">
              {QUICK_CODES.map((q) => (
                <button
                  key={q.code}
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    onDialCheat(q.code);
                    onClose();
                  }}
                  className="rounded-md border border-white/10 bg-[#131C31] py-1 text-center hover:border-emerald-400/50 hover:bg-[#1B2845]"
                >
                  <span className="block font-mono text-[10px] font-bold text-emerald-400 leading-tight">
                    {q.code}
                  </span>
                  <span className="block text-[9px] text-slate-300 leading-tight">{q.tag}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'cheats' && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#131C31] p-1">
              {(['Bikes', 'Cars & Air', 'Dinos & Powers'] as const).map((grp) => (
                <button
                  key={grp}
                  type="button"
                  tabIndex={-1}
                  onClick={() => setCheatFilter(grp)}
                  className={`rounded-md py-1 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                    cheatFilter === grp
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {grp === 'Dinos & Powers' ? 'Dinos/Pwr' : grp}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              {filteredCheats.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    onDialCheat(item.code);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#131C31] px-2.5 py-1.5 text-left hover:border-emerald-400/50 hover:bg-[#19243D] transition-colors"
                >
                  <span className="text-[11px] font-medium text-white truncate pr-2">
                    {item.label}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-emerald-400 shrink-0 tabular-nums">
                    {item.code}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'style' && (
          <div className="space-y-2.5">
            {/* Character Wardrobe */}
            <div className="space-y-1">
              <p className="flex items-center gap-1 text-[10px] font-semibold text-amber-400">
                <Shirt className="h-3 w-3" />
                Character Clothes (3D Models)
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {OUTFIT_CATALOG.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      onSelectOutfit(o.id);
                      onClose();
                    }}
                    className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition-colors ${
                      currentOutfit === o.id
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-[#131C31] text-white hover:border-white/30'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Vehicle Paint */}
            <div className="space-y-1 border-t border-white/10 pt-2">
              <p className="flex items-center gap-1 text-[10px] font-semibold text-sky-400">
                <Palette className="h-3 w-3" />
                Vehicle Paint
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {GARAGE_PAINTS.map((swatch) => (
                  <button
                    key={swatch.name}
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      onPaintVehicle(swatch.hex);
                      onClose();
                    }}
                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#131C31] px-2 py-1.5 text-left hover:border-white/30 transition-colors"
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <span className="truncate text-[11px] font-medium text-white">
                      {swatch.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'rgs' && (
          <div className="space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold text-amber-400">RGS Prop Builder</p>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    onClearRgsProps();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {RGS_PROP_CATALOG.map((prop) => (
                  <button
                    key={prop.kind}
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      onSpawnRgsProp(prop.kind);
                      onClose();
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#131C31] px-2 py-1.5 text-left text-[11px] font-semibold text-white hover:border-amber-400/60 hover:bg-[#19243D]"
                  >
                    <PlusSquare className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="truncate">{prop.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1 border-t border-white/10 pt-2">
              <p className="text-[10px] font-semibold text-sky-400">Fast Travel Map</p>
              <div className="grid grid-cols-2 gap-1.5">
                {MAP_TELEPORTS.map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      onTeleport(spot.id);
                      onClose();
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#131C31] px-2 py-1.5 text-[11px] font-medium text-white hover:border-sky-400/50 hover:bg-[#19243D] transition-colors"
                  >
                    <MapPin className="h-3 w-3 text-sky-400 shrink-0" />
                    <span className="truncate">{spot.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Compact Sticky Bottom 4-Tab Bar (Always Visible!) */}
      <div className="grid shrink-0 grid-cols-4 border-t border-white/10 bg-[#131C31]">
        {(
          [
            { id: 'dialer', label: 'Dial', icon: Phone },
            { id: 'cheats', label: 'Cheats', icon: BookOpen },
            { id: 'style', label: 'Style', icon: Shirt },
            { id: 'rgs', label: 'RGS', icon: Wrench },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            tabIndex={-1}
            onClick={() => setTab(id)}
            className={`flex flex-col items-center gap-0.5 py-1.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
              tab === id ? 'text-amber-400 bg-white/5' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
