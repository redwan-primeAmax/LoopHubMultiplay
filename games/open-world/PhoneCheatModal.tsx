'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BatteryFull,
  Bomb,
  BookOpen,
  Car,
  Check,
  Copy,
  Delete,
  Flag,
  FolderOpen,
  Home,
  Paintbrush,
  Phone,
  PhoneCall,
  Radio,
  RotateCcw,
  RotateCw,
  Search,
  Shirt,
  Signal,
  Sparkles,
  Square,
  Terminal,
  TrainFront,
  Trash2,
  Upload,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { soundFx } from '@/lib/audio/soundFx';
import {
  CHEAT_DIRECTORY,
  GARAGE_PAINTS,
  OUTFIT_CATALOG,
  RGS_PRESET_PACKS,
  RGS_PROP_CATALOG,
  RGS_QUICK_CHIPS,
  SCALE_CATALOG,
} from './cheats';
import { MEGA_RAMP_COURSES, MISSION_CATALOG } from './missionsAndModes';
import {
  DragRaceState,
  GameModeId,
  MegaRampCourseId,
  MissionState,
  MissionType,
  OpenWorldVehicle,
  OutfitId,
  PlayerScaleMode,
  RgsPropKind,
  TrainState,
  VehicleModState,
  WorldModifiers,
} from './types';

type PhoneAppId =
  | 'home'
  | 'dialer'
  | 'rgs'
  | 'carmod'
  | 'train'
  | 'sticky'
  | 'race'
  | 'menu'
  | 'gallery';

interface PhoneCheatModalProps {
  open: boolean;
  modifiers: WorldModifiers;
  hasJetpack: boolean;
  infinityHealth: boolean;
  currentOutfit: OutfitId;
  currentScale: PlayerScaleMode;
  activeVehicle: OpenWorldVehicle | null;
  train: TrainState;
  activeStickyCount: number;
  streetRaceStatus: 'idle' | 'countdown' | 'active' | 'finished';
  inGameClock: string;
  rgsExportJson: string;
  onClose: () => void;
  onDialCheat: (code: string) => void;
  onRgsTextCommand: (cmd: string) => void;
  onSpawnRgsProp: (kind: RgsPropKind) => void;
  onClearRgsProps: () => void;
  onLoadRgsPreset: (presetId: 'showroom' | 'airport' | 'megaramp') => void;
  onSaveWorld: () => void;
  onLoadWorld: () => void;
  onImportRgsJson: (jsonText: string) => boolean;
  onModVehicle: (patch: Partial<VehicleModState> & { color?: string }) => void;
  onTrainControl: (
    action:
      | 'forward'
      | 'reverse'
      | 'stop'
      | 'slow'
      | 'express'
      | 'bullet'
      | 'horn'
      | 'express_train'
      | 'freight_train'
  ) => void;
  onDetonateSticky: () => void;
  onEquipStickyWeapon: () => void;
  onStartRace: () => void;
  rampCourse?: MegaRampCourseId;
  missionState?: MissionState;
  dragRace?: DragRaceState;
  onStartMission?: (mission: MissionType) => void;
  onSelectRampCourse?: (course: MegaRampCourseId) => void;
  onStartDrag?: () => void;
  onChangeGameMode?: (mode: GameModeId) => void;
  onSelectOutfit: (outfit: OutfitId) => void;
  onSelectScale: (scale: PlayerScaleMode) => void;
  onToggleDrone: () => void;
}

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
const QUICK_CODES = [
  { code: '3000', tag: 'H2R' },
  { code: '03333', tag: 'M.Lambo' },
  { code: '8001', tag: 'Heli' },
  { code: '0701', tag: 'Dragon' },
];

const DEFAULT_MODS: VehicleModState = {
  finish: 'gloss',
  frontWheelScale: 1,
  rearWheelScale: 1,
  rimStyle: 'stock',
  suspensionLift: 0,
  underglow: false,
  underglowColor: '#22D3EE',
  headlightsOn: false,
};

export default function PhoneCheatModal({
  open,
  modifiers,
  hasJetpack,
  infinityHealth,
  currentOutfit,
  currentScale,
  activeVehicle,
  train,
  activeStickyCount,
  streetRaceStatus,
  inGameClock,
  rgsExportJson,
  onClose,
  onDialCheat,
  onRgsTextCommand,
  onSpawnRgsProp,
  onClearRgsProps,
  onLoadRgsPreset,
  onSaveWorld,
  onLoadWorld,
  onImportRgsJson,
  onModVehicle,
  onTrainControl,
  onDetonateSticky,
  onEquipStickyWeapon,
  onStartRace,
  rampCourse = 1,
  missionState,
  dragRace,
  onStartMission,
  onSelectRampCourse,
  onStartDrag,
  onChangeGameMode,
  onSelectOutfit,
  onSelectScale,
  onToggleDrone,
}: PhoneCheatModalProps) {
  const [activeApp, setActiveApp] = useState<PhoneAppId>('home');
  const [dialerTab, setDialerTab] = useState<'pad' | 'book'>('pad');
  const [dialValue, setDialValue] = useState('');
  const [cheatFilter, setCheatFilter] = useState<
    'Bikes' | 'Cars & Monsters' | 'Air & Heavy' | 'Dinos & Powers'
  >('Bikes');
  const [cheatSearch, setCheatSearch] = useState('');
  const [rgsInput, setRgsInput] = useState('');
  const [rgsLog, setRgsLog] = useState<string[]>([
    'RGS Tool Ready. Try: m1, c6, c7, car rgb, house cyan, npdance, drone, save',
  ]);
  const [importJsonText, setImportJsonText] = useState('');
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (activeApp !== 'dialer' || dialerTab !== 'pad') return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        e.stopPropagation();
        soundFx.playKeypadBeep(Number(e.key));
        setDialValue((prev) => (prev.length < 7 ? prev + e.key : prev));
      } else if (e.key === '#' || e.key === '*') {
        e.preventDefault();
        e.stopPropagation();
        soundFx.playKeypadBeep(11);
        setDialValue((prev) => (prev.length < 7 ? prev + e.key : prev));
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
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeApp, dialValue, dialerTab, onClose, onDialCheat, open]);

  if (!open) return null;

  const showToast = (msg: string) => {
    setStatusFeedback(msg);
    window.setTimeout(() => setStatusFeedback(null), 1800);
  };

  const handleDigit = (d: string) => {
    soundFx.playKeypadBeep(d === '*' || d === '#' ? 10 : Number(d));
    setDialValue((prev) => (prev.length < 7 ? prev + d : prev));
  };

  const handleCall = () => {
    const clean = dialValue.trim();
    if (!clean) return;
    onDialCheat(clean);
    setDialValue('');
    onClose();
  };

  const submitRgs = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();
    setRgsLog((prev) => [`> ${trimmed}`, ...prev].slice(0, 14));
    setRgsInput('');

    if (lower === 'save') {
      onSaveWorld();
      showToast('World layout saved to browser!');
      return;
    }
    if (lower === 'load') {
      onLoadWorld();
      showToast('Loaded saved world layout!');
      return;
    }
    if (lower === 'drone') {
      onRgsTextCommand('drone');
      onToggleDrone();
      onClose();
      return;
    }
    onRgsTextCommand(trimmed);
  };

  const vehMods: VehicleModState = activeVehicle?.mods ?? DEFAULT_MODS;
  const qTrim = cheatSearch.trim().toLowerCase();
  const filteredCheats = qTrim
    ? CHEAT_DIRECTORY.filter(
        (c) => c.label.toLowerCase().includes(qTrim) || c.code.toLowerCase().includes(qTrim)
      )
    : CHEAT_DIRECTORY.filter((c) => c.group === cheatFilter);
  const frameHex = modifiers.phoneColor || '#1E293B';

  const APPS: Array<{
    id: Exclude<PhoneAppId, 'home'>;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    bg: string;
    badge?: number;
  }> = [
    { id: 'dialer', label: 'Dialer', icon: Phone, bg: 'bg-emerald-500 text-slate-950' },
    { id: 'rgs', label: 'RGS Tool', icon: Terminal, bg: 'bg-amber-500 text-slate-950' },
    { id: 'carmod', label: 'Car Mod', icon: Car, bg: 'bg-sky-500 text-slate-950' },
    { id: 'train', label: 'Train', icon: TrainFront, bg: 'bg-cyan-500 text-slate-950' },
    {
      id: 'sticky',
      label: 'C4 Bomb',
      icon: Bomb,
      bg: 'bg-rose-500 text-white',
      badge: activeStickyCount > 0 ? activeStickyCount : undefined,
    },
    { id: 'race', label: 'Race', icon: Flag, bg: 'bg-orange-500 text-slate-950' },
    { id: 'menu', label: 'RGS Menu', icon: FolderOpen, bg: 'bg-violet-500 text-white' },
    { id: 'gallery', label: 'Style', icon: Shirt, bg: 'bg-pink-500 text-white' },
  ];

  return (
    <div
      data-testid="bd3d-phone-modal"
      style={{ borderColor: frameHex }}
      className="pointer-events-auto fixed top-2 bottom-2 left-2 z-40 flex w-[min(282px,calc(100vw-16px))] sm:w-[308px] max-h-[calc(100dvh-16px)] flex-col overflow-hidden rounded-[28px] border-[3px] bg-gradient-to-b from-[#0b1326] via-[#070B14] to-[#050811] shadow-[0_24px_60px_rgba(0,0,0,0.8)] ring-1 ring-white/15"
    >
      {/* Realistic Smartphone Notch & Status Bar */}
      <div className="relative flex shrink-0 items-center justify-between border-b border-white/10 bg-[#0F172A] px-3.5 pt-2 pb-1.5 text-[10px] font-semibold text-slate-200">
        <span className="font-mono tabular-nums">{inGameClock}</span>
        {/* Speaker Notch */}
        <div className="mx-auto flex h-3 w-16 items-center justify-center rounded-full bg-black border border-white/10">
          <span className="h-1 w-7 rounded-full bg-slate-700" />
        </div>
        <div className="flex items-center gap-1 text-slate-300">
          <Signal className="h-3 w-3 text-emerald-400" />
          <Wifi className="h-3 w-3" />
          <BatteryFull className="h-3.5 w-3.5 text-emerald-400" />
        </div>
      </div>

      {/* App Title Bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#131C31] px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          {activeApp !== 'home' && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setActiveApp('home')}
              aria-label="Back to Phone Home"
              className="rounded-md p-0.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}
          <span className="font-display text-xs font-bold text-white">
            {activeApp === 'home'
              ? 'BD3D Phone OS'
              : APPS.find((a) => a.id === activeApp)?.label || 'Phone'}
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

      {statusFeedback && (
        <div className="shrink-0 bg-emerald-500/20 px-3 py-1 text-center text-[10px] font-bold text-emerald-300 border-b border-emerald-400/30">
          {statusFeedback}
        </div>
      )}

      {/* Main Scrollable App Viewport */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {/* === APP 0: SMARTPHONE HOME SCREEN GRID === */}
        {activeApp === 'home' && (
          <div className="flex h-full flex-col justify-between gap-3">
            {/* Wallpaper Hero Widget */}
            <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#13223F] via-[#0E172B] to-[#1A1333] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xl font-black text-white tabular-nums">{inGameClock}</p>
                  <p className="text-[10px] font-semibold text-sky-300">
                    {modifiers.zombieMode
                      ? 'Zombie Outbreak'
                      : modifiers.moonGravity
                      ? 'Moon Gravity'
                      : modifiers.nightMode
                      ? 'Dhaka Night'
                      : 'Dhaka Clear Day'}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 text-[9px] font-bold">
                  {infinityHealth && <span className="text-rose-400">INF HP</span>}
                  {hasJetpack && <span className="text-cyan-400">JETPACK</span>}
                  {modifiers.superJumpLevel > 0 && (
                    <span className="text-emerald-400">
                      {modifiers.superJumpLevel === 2 ? 'ULTRA JUMP' : 'SUPER JUMP'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 8 Interactive App Icons Grid */}
            <div className="grid grid-cols-4 gap-x-2 gap-y-3 py-1">
              {APPS.map((app) => {
                const Icon = app.icon;
                return (
                  <button
                    key={app.id}
                    type="button"
                    tabIndex={-1}
                    data-testid={`phone-app-${app.id}`}
                    onClick={() => setActiveApp(app.id)}
                    className="group relative flex flex-col items-center gap-1 text-center"
                  >
                    <div
                      className={`relative flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg transition-transform group-hover:scale-105 group-active:scale-95 ${app.bg}`}
                    >
                      <Icon className="h-5 w-5" />
                      {app.badge !== undefined && (
                        <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[9px] font-black text-slate-950">
                          {app.badge}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-semibold text-slate-200 leading-tight">
                      {app.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick World Toggles Dock */}
            <div className="grid grid-cols-3 gap-1.5 border-t border-white/10 pt-2">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onDialCheat('9')}
                className={`rounded-xl border px-2 py-1.5 text-[10px] font-bold ${
                  modifiers.nightMode
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-[#131C31] text-slate-300'
                }`}
              >
                Night (9)
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onDialCheat('7112')}
                className={`rounded-xl border px-2 py-1.5 text-[10px] font-bold ${
                  modifiers.moonGravity
                    ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                    : 'border-white/10 bg-[#131C31] text-slate-300'
                }`}
              >
                Moon (7112)
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onDialCheat('9110')}
                className="rounded-xl border border-white/10 bg-[#131C31] px-2 py-1.5 text-[10px] font-bold text-emerald-300 hover:border-emerald-400/50"
              >
                Clear Stars
              </button>
            </div>
          </div>
        )}

        {/* === APP 1: DIALER & 100+ CHEAT BOOK === */}
        {activeApp === 'dialer' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#131C31] p-1">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setDialerTab('pad')}
                className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-bold ${
                  dialerTab === 'pad' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                <Phone className="h-3 w-3" />
                Keypad
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setDialerTab('book')}
                className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-bold ${
                  dialerTab === 'book' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                <BookOpen className="h-3 w-3" />
                Cheat Book
              </button>
            </div>

            {dialerTab === 'pad' ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5">
                  <div className="flex h-9 flex-1 items-center justify-between rounded-xl border border-white/15 bg-[#0D1424] px-2.5 shadow-inner">
                    <span className="font-mono text-base font-bold tracking-[0.14em] text-white tabular-nums">
                      {dialValue || (
                        <span className="font-sans text-[11px] tracking-normal text-slate-500">
                          Code (3000, 1#, 0701)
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
                    className="flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-emerald-500 px-3 text-xs font-black text-slate-950 shadow-lg hover:bg-emerald-400 disabled:opacity-40"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    Call
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {KEYPAD.map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      tabIndex={-1}
                      onClick={() => handleDigit(digit)}
                      className="flex h-8 items-center justify-center rounded-xl border border-white/10 bg-[#131C31]/90 font-mono text-sm font-bold text-white shadow-sm hover:bg-[#1E293B] active:scale-95"
                    >
                      {digit}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {QUICK_CODES.map((q) => (
                    <button
                      key={q.code}
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        onDialCheat(q.code);
                        onClose();
                      }}
                      className="rounded-lg border border-white/10 bg-[#131C31] py-1 text-center hover:border-emerald-400/50 active:scale-95"
                    >
                      <span className="block font-mono text-[10px] font-bold text-emerald-400 leading-tight">
                        {q.code}
                      </span>
                      <span className="block text-[9px] text-slate-300 leading-tight">{q.tag}</span>
                    </button>
                  ))}
                </div>
                <p className="text-center text-[9px] text-slate-400 leading-tight">
                  Tip: Prefix <span className="font-mono text-amber-300">0</span> to cars for Monster Truck (e.g. 09191)
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={cheatSearch}
                    onChange={(e) => setCheatSearch(e.target.value)}
                    placeholder="Search bike, car, dino, code..."
                    className="h-8 w-full rounded-xl border border-white/15 bg-[#0D1424] pr-2.5 pl-8 text-[11px] text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#131C31] p-1">
                  {(['Bikes', 'Cars & Monsters', 'Air & Heavy', 'Dinos & Powers'] as const).map(
                    (grp) => (
                      <button
                        key={grp}
                        type="button"
                        tabIndex={-1}
                        onClick={() => setCheatFilter(grp)}
                        className={`rounded-lg py-1 text-[10px] font-bold transition-colors ${
                          cheatFilter === grp
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {grp}
                      </button>
                    )
                  )}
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
                      className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#131C31] px-2.5 py-1.5 text-left hover:border-emerald-400/50"
                    >
                      <span className="truncate pr-2 text-[11px] font-medium text-white">
                        {item.label}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-emerald-400 tabular-nums">
                        {item.code}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* === APP 2: LIVE RGS TOOL TEXT COMMAND CONSOLE === */}
        {activeApp === 'rgs' && (
          <div className="space-y-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitRgs(rgsInput);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={rgsInput}
                onChange={(e) => setRgsInput(e.target.value)}
                placeholder="Type b1, h2, m3, c6, car rgb..."
                className="h-9 min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0D1424] px-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                tabIndex={-1}
                className="h-9 shrink-0 rounded-xl bg-amber-500 px-3 text-xs font-black text-slate-950 hover:bg-amber-400"
              >
                Run
              </button>
            </form>

            {/* Quick Command Chips */}
            <div className="flex flex-wrap gap-1">
              {RGS_QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  tabIndex={-1}
                  onClick={() => submitRgs(chip)}
                  className="rounded-lg border border-white/10 bg-[#131C31] px-2 py-1 font-mono text-[10px] font-semibold text-amber-300 hover:border-amber-400/60"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Console Output Log */}
            <div className="max-h-24 overflow-y-auto rounded-xl border border-white/10 bg-black/50 p-2 font-mono text-[10px] text-emerald-300 space-y-0.5">
              {rgsLog.map((line, idx) => (
                <p key={idx} className="break-words">
                  {line}
                </p>
              ))}
            </div>

            {/* 1-Tap RGS Prop Palette */}
            <div className="space-y-1 border-t border-white/10 pt-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-[10px] font-bold text-slate-300">
                  <Wrench className="h-3 w-3 text-amber-400" />
                  1-Tap Props
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onClearRgsProps()}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear All
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {RGS_PROP_CATALOG.map((prop) => (
                  <button
                    key={prop.kind}
                    type="button"
                    tabIndex={-1}
                    onClick={() => onSpawnRgsProp(prop.kind)}
                    className="rounded-lg border border-white/10 bg-[#131C31] px-2 py-1 text-left text-[10px] font-semibold text-white hover:border-amber-400/50 truncate"
                  >
                    {prop.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* === APP 3: CAR MODIFICATION STUDIO === */}
        {activeApp === 'carmod' && (
          <div className="space-y-2.5">
            {!activeVehicle ? (
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-center">
                <Car className="mx-auto mb-1.5 h-6 w-6 text-amber-400" />
                <p className="text-xs font-bold text-white">No Vehicle Nearby</p>
                <p className="mt-1 text-[10px] text-slate-300">
                  Sit inside or stand near any car, bike, or truck to modify wheels, paint, suspension, and neon!
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#131C31] px-2.5 py-1.5">
                  <span className="truncate text-xs font-bold text-white">{activeVehicle.name}</span>
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-white/40"
                    style={{ backgroundColor: activeVehicle.color }}
                  />
                </div>

                {/* Body Paint */}
                <div className="space-y-1">
                  <p className="flex items-center gap-1 text-[10px] font-bold text-sky-300">
                    <Paintbrush className="h-3 w-3" />
                    Body Paint
                  </p>
                  <div className="grid grid-cols-6 gap-1.5">
                    {GARAGE_PAINTS.map((sw) => (
                      <button
                        key={sw.name}
                        type="button"
                        tabIndex={-1}
                        title={sw.name}
                        onClick={() => onModVehicle({ color: sw.hex, finish: vehMods.finish === 'rgb' ? 'gloss' : vehMods.finish })}
                        style={{ backgroundColor: sw.hex }}
                        className={`h-6 w-full rounded-md border ${
                          activeVehicle.color.toUpperCase() === sw.hex.toUpperCase()
                            ? 'border-white ring-2 ring-amber-400'
                            : 'border-white/25'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Finish Mode */}
                <div className="grid grid-cols-4 gap-1">
                  {(['gloss', 'metallic', 'matte', 'rgb'] as const).map((fin) => (
                    <button
                      key={fin}
                      type="button"
                      tabIndex={-1}
                      onClick={() => onModVehicle({ finish: fin })}
                      className={`rounded-lg border py-1 text-[10px] font-bold uppercase ${
                        vehMods.finish === fin
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-white/10 bg-[#131C31] text-slate-300'
                      }`}
                    >
                      {fin}
                    </button>
                  ))}
                </div>

                {/* Front & Rear Wheel Scale Sliders */}
                <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#131C31] p-2">
                  <label className="block">
                    <div className="flex justify-between text-[10px] font-semibold text-slate-200">
                      <span>Front Wheel Size</span>
                      <span className="font-mono text-amber-300">{vehMods.frontWheelScale.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={2.0}
                      step={0.1}
                      value={vehMods.frontWheelScale}
                      onChange={(e) => onModVehicle({ frontWheelScale: Number(e.target.value) })}
                      className="w-full accent-amber-400"
                    />
                  </label>
                  <label className="block">
                    <div className="flex justify-between text-[10px] font-semibold text-slate-200">
                      <span>Rear Wheel Size</span>
                      <span className="font-mono text-amber-300">{vehMods.rearWheelScale.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={2.0}
                      step={0.1}
                      value={vehMods.rearWheelScale}
                      onChange={(e) => onModVehicle({ rearWheelScale: Number(e.target.value) })}
                      className="w-full accent-amber-400"
                    />
                  </label>
                  <label className="block">
                    <div className="flex justify-between text-[10px] font-semibold text-slate-200">
                      <span>Suspension Lift</span>
                      <span className="font-mono text-sky-300">{vehMods.suspensionLift.toFixed(2)}m</span>
                    </div>
                    <input
                      type="range"
                      min={-0.25}
                      max={0.6}
                      step={0.05}
                      value={vehMods.suspensionLift}
                      onChange={(e) => onModVehicle({ suspensionLift: Number(e.target.value) })}
                      className="w-full accent-sky-400"
                    />
                  </label>
                </div>

                {/* Rim Styles */}
                <div className="space-y-1">
                  <p className="text-[10px] font-bold text-slate-300">Rim Style</p>
                  <div className="grid grid-cols-4 gap-1">
                    {(['stock', 'sport', 'offroad', 'neon'] as const).map((rim) => (
                      <button
                        key={rim}
                        type="button"
                        tabIndex={-1}
                        onClick={() => onModVehicle({ rimStyle: rim })}
                        className={`rounded-lg border py-1 text-[10px] font-bold capitalize ${
                          vehMods.rimStyle === rim
                            ? 'border-sky-400 bg-sky-500 text-slate-950'
                            : 'border-white/10 bg-[#131C31] text-slate-300'
                        }`}
                      >
                        {rim}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Neon Underglow */}
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#131C31] px-2.5 py-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Neon Underglow
                  </span>
                  <div className="flex items-center gap-1.5">
                    {['#22D3EE', '#EC4899', '#22C55E', '#FACC15'].map((nc) => (
                      <button
                        key={nc}
                        type="button"
                        tabIndex={-1}
                        onClick={() => onModVehicle({ underglow: true, underglowColor: nc })}
                        style={{ backgroundColor: nc }}
                        className={`h-4 w-4 rounded-full border ${
                          vehMods.underglow && vehMods.underglowColor === nc
                            ? 'border-white scale-110'
                            : 'border-white/30'
                        }`}
                      />
                    ))}
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => onModVehicle({ underglow: !vehMods.underglow })}
                      className={`ml-1 rounded-md px-2 py-0.5 text-[10px] font-black ${
                        vehMods.underglow ? 'bg-cyan-400 text-slate-950' : 'bg-slate-700 text-slate-200'
                      }`}
                    >
                      {vehMods.underglow ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* === APP 4: EXPRESS & FREIGHT TRAIN REMOTE CONTROLLER === */}
        {activeApp === 'train' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-3 text-center">
              <TrainFront className="mx-auto mb-1 h-7 w-7 text-cyan-300" />
              <p className="text-xs font-bold text-white">
                {train.trainKind === 'freight' ? 'Goods Freight Train' : 'Bangladesh Express Remote'}
              </p>
              <p className="text-[10px] text-cyan-200">
                Direction:{' '}
                {train.direction === 1
                  ? 'FORWARD'
                  : train.direction === -1
                  ? 'REVERSE'
                  : 'STOPPED'}{' '}
                · {train.speedTier.toUpperCase()}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onTrainControl('express_train')}
                className={`rounded-xl border py-1.5 text-[11px] font-bold ${
                  (train.trainKind ?? 'express') === 'express'
                    ? 'border-cyan-300 bg-cyan-500 text-slate-950'
                    : 'border-white/10 bg-[#131C31] text-slate-300'
                }`}
              >
                Express Coach
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onTrainControl('freight_train')}
                className={`rounded-xl border py-1.5 text-[11px] font-bold ${
                  train.trainKind === 'freight'
                    ? 'border-orange-300 bg-orange-500 text-slate-950'
                    : 'border-white/10 bg-[#131C31] text-slate-300'
                }`}
              >
                Goods Freight
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onTrainControl('reverse')}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-[11px] font-bold ${
                  train.direction === -1
                    ? 'border-amber-300 bg-amber-500 text-slate-950'
                    : 'border-white/10 bg-[#131C31] text-white'
                }`}
              >
                <RotateCcw className="h-4 w-4" />
                Reverse
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onTrainControl('stop')}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-[11px] font-bold ${
                  train.direction === 0
                    ? 'border-rose-300 bg-rose-500 text-white'
                    : 'border-white/10 bg-[#131C31] text-white'
                }`}
              >
                <Square className="h-4 w-4" />
                Brake
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onTrainControl('forward')}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-[11px] font-bold ${
                  train.direction === 1
                    ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                    : 'border-white/10 bg-[#131C31] text-white'
                }`}
              >
                <RotateCw className="h-4 w-4" />
                Forward
              </button>
            </div>

            <div className="space-y-1">
              <p className="text-[10px] font-bold text-slate-300">Speed Mode</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['slow', 'express', 'bullet'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    tabIndex={-1}
                    onClick={() => onTrainControl(tier)}
                    className={`rounded-xl border py-2 text-[11px] font-bold uppercase ${
                      train.speedTier === tier
                        ? 'border-cyan-300 bg-cyan-500 text-slate-950'
                        : 'border-white/10 bg-[#131C31] text-slate-300'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              tabIndex={-1}
              onClick={() => {
                soundFx.playTrainHorn();
                onTrainControl('horn');
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 py-2.5 text-xs font-black text-amber-300 hover:bg-amber-500/30"
            >
              <Radio className="h-4 w-4" />
              Sound Train Horn
            </button>
          </div>
        )}

        {/* === APP 5: STICKY BOMB DETONATOR === */}
        {activeApp === 'sticky' && (
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/50 bg-rose-500/20 text-rose-400">
              <Bomb className="h-8 w-8" />
            </div>
            <div>
              <p className="text-sm font-black text-white">C4 Detonator</p>
              <p className="mt-0.5 font-mono text-xs font-bold text-amber-300">
                Active Bombs: {activeStickyCount}
              </p>
            </div>

            <button
              type="button"
              tabIndex={-1}
              disabled={activeStickyCount === 0}
              onClick={() => {
                soundFx.playStickyBeep();
                onDetonateSticky();
                onClose();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-rose-300 bg-rose-600 py-3.5 text-sm font-black tracking-wider text-white shadow-xl hover:bg-rose-500 active:scale-95 disabled:opacity-40"
            >
              <Zap className="h-5 w-5" />
              ACTIVATE
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={() => {
                onEquipStickyWeapon();
                onClose();
              }}
              className="w-full rounded-xl border border-white/15 bg-[#131C31] py-2 text-xs font-bold text-slate-200 hover:border-white/35"
            >
              Equip Sticky Bombs in Hand
            </button>
          </div>
        )}

        {/* === APP 6: RACES, MISSIONS, 5 MEGA RAMPS & SANDBOX === */}
        {activeApp === 'race' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                disabled={streetRaceStatus === 'countdown' || streetRaceStatus === 'active'}
                onClick={() => {
                  onStartRace();
                  onClose();
                }}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-emerald-400/60 bg-emerald-500/20 py-2 text-[11px] font-black text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40"
              >
                <Flag className="h-4 w-4" />
                Street Race
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => {
                  onStartDrag?.();
                  onClose();
                }}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-sky-400/60 bg-sky-500/20 py-2 text-[11px] font-black text-sky-300 hover:bg-sky-500/30"
              >
                <Zap className="h-4 w-4" />
                Highway Drag
              </button>
            </div>
            {(dragRace && dragRace.bestDistM > 0) || (missionState && missionState.status !== 'idle') ? (
              <p className="text-center font-mono text-[10px] font-bold text-amber-300">
                {missionState && missionState.status !== 'idle'
                  ? `Mission: ${missionState.collected}/${missionState.target} (${missionState.status})`
                  : `Best Drag: ${dragRace?.bestDistM ?? 0}m`}
              </p>
            ) : null}

            {/* 3 Missions */}
            <div className="space-y-1 border-t border-white/10 pt-2">
              <p className="text-[10px] font-bold text-amber-300">Action Missions</p>
              {MISSION_CATALOG.map((m) => (
                <button
                  key={m.type}
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    onStartMission?.(m.type);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#131C31] px-2.5 py-1.5 text-left hover:border-amber-400/50"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-[11px] font-bold text-white">{m.label}</p>
                    <p className="truncate text-[9px] text-slate-400">{m.desc}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] font-bold text-emerald-300">
                    +৳{m.reward}
                  </span>
                </button>
              ))}
            </div>

            {/* 5 Mega Ramp Challenges */}
            <div className="space-y-1 border-t border-white/10 pt-2">
              <p className="text-[10px] font-bold text-rose-300">5 Mega Ramp Courses</p>
              <div className="space-y-1">
                {MEGA_RAMP_COURSES.map((rc) => (
                  <button
                    key={rc.id}
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      onSelectRampCourse?.(rc.id);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left ${
                      rampCourse === rc.id
                        ? 'border-rose-400 bg-rose-500/20 text-white'
                        : 'border-white/10 bg-[#131C31] text-slate-200 hover:border-rose-400/50'
                    }`}
                  >
                    <div className="min-w-0 pr-1">
                      <p className="truncate text-[11px] font-bold">{rc.title}</p>
                      <p className="truncate text-[9px] text-slate-400">{rc.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              tabIndex={-1}
              onClick={() => {
                onChangeGameMode?.('sandbox');
                onClose();
              }}
              className="w-full rounded-xl border border-violet-400/50 bg-violet-500/20 py-2 text-[11px] font-black text-violet-200 hover:bg-violet-500/30"
            >
              Open Block Sandbox Mode
            </button>
          </div>
        )}

        {/* === APP 7: RGS MENU / PRESETS & CUSTOM SAVE/LOAD/JSON === */}
        {activeApp === 'menu' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => {
                  onSaveWorld();
                  showToast('Saved world to IndexedDB!');
                }}
                className="flex items-center justify-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-2 text-[11px] font-bold text-emerald-300"
              >
                <Check className="h-3.5 w-3.5" />
                Save World
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => {
                  onLoadWorld();
                  showToast('Reloaded saved world!');
                }}
                className="flex items-center justify-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 py-2 text-[11px] font-bold text-sky-300"
              >
                <Upload className="h-3.5 w-3.5" />
                Load Saved
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-bold text-violet-300">1-Tap Preset World Packs</p>
              {RGS_PRESET_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    onLoadRgsPreset(pack.id);
                    onClose();
                  }}
                  className="w-full rounded-xl border border-white/10 bg-[#131C31] p-2 text-left hover:border-violet-400/60"
                >
                  <p className="text-[11px] font-bold text-white">{pack.title}</p>
                  <p className="mt-0.5 text-[9px] text-slate-400">{pack.desc}</p>
                </button>
              ))}
            </div>

            <div className="space-y-1.5 border-t border-white/10 pt-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold text-slate-300">Export / Import RGS JSON</p>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    setImportJsonText(rgsExportJson);
                    navigator.clipboard?.writeText(rgsExportJson).catch(() => {});
                    showToast('Copied current RGS JSON!');
                  }}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300"
                >
                  <Copy className="h-3 w-3" />
                  Export
                </button>
              </div>
              <textarea
                rows={3}
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder="Paste RGS layout JSON here..."
                className="w-full rounded-xl border border-white/15 bg-[#0D1424] p-2 font-mono text-[10px] text-slate-200 focus:border-violet-400 focus:outline-none"
              />
              <button
                type="button"
                tabIndex={-1}
                disabled={!importJsonText.trim()}
                onClick={() => {
                  const ok = onImportRgsJson(importJsonText);
                  showToast(ok ? 'Imported RGS layout!' : 'Invalid RGS JSON');
                }}
                className="w-full rounded-xl bg-violet-500 py-1.5 text-[11px] font-bold text-white disabled:opacity-40"
              >
                Import Layout JSON
              </button>
            </div>
          </div>
        )}

        {/* === APP 8: GALLERY & CHARACTER OUTFIT / SCALE === */}
        {activeApp === 'gallery' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <p className="flex items-center gap-1 text-[10px] font-bold text-pink-300">
                <Shirt className="h-3 w-3" />
                Character Outfits (Live 3D)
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
                    className={`rounded-xl border px-2 py-1.5 text-left text-[11px] font-semibold ${
                      currentOutfit === o.id
                        ? 'border-pink-400 bg-pink-500/20 text-pink-200'
                        : 'border-white/10 bg-[#131C31] text-white'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1 border-t border-white/10 pt-2">
              <p className="text-[10px] font-bold text-amber-300">Player Scale Mode</p>
              <div className="grid grid-cols-3 gap-1.5">
                {SCALE_CATALOG.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      onSelectScale(sc.id);
                      onClose();
                    }}
                    className={`rounded-xl border py-1.5 text-[10px] font-bold ${
                      currentScale === sc.id
                        ? 'border-amber-400 bg-amber-500 text-slate-950'
                        : 'border-white/10 bg-[#131C31] text-slate-200'
                    }`}
                  >
                    {sc.label.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Smartphone Navigation Bar */}
      <div className="flex shrink-0 items-center justify-around border-t border-white/10 bg-[#0F172A] py-1.5">
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setActiveApp('home')}
          aria-label="Phone Home"
          className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-bold text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <Home className="h-3.5 w-3.5" />
          Home
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={onClose}
          aria-label="Hide Phone"
          className="h-1.5 w-16 rounded-full bg-slate-500 hover:bg-white"
        />
      </div>
    </div>
  );
}
