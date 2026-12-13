'use client';

import React from 'react';
import {
  CheckCircle2,
  CloudRain,
  Compass,
  Flame,
  Languages,
  MapPin,
  Play,
  Sliders,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { BaperDailyState, DEFAULT_TOUCH_HUD, TouchHudPrefs } from './garageProfile';
import {
  BaperGameMode,
  BaperZoneId,
  DHAKA_ZONES,
  DhakaLang,
  DhakaTimeOfDay,
  DhakaWeatherKind,
  SHOWCASE_CHALLENGES,
} from './types';

interface StartStandModalProps {
  selectedZone: BaperZoneId;
  timeOfDay: DhakaTimeOfDay;
  weatherKind: DhakaWeatherKind;
  dailyTasks: BaperDailyState;
  lang: DhakaLang;
  isHost: boolean;
  onSelectZone: (z: BaperZoneId) => void;
  onChangeTime: (t: DhakaTimeOfDay) => void;
  onChangeWeather: (w: DhakaWeatherKind) => void;
  onToggleLang: () => void;
  onClaimTask: (taskId: string) => void;
  onStartMode: (mode: BaperGameMode, zone: BaperZoneId) => void;
  onOpenGarage: () => void;
  onClose: () => void;
}

export function BaperStartModal({
  selectedZone,
  timeOfDay,
  weatherKind,
  dailyTasks,
  lang,
  isHost,
  onSelectZone,
  onChangeTime,
  onChangeWeather,
  onToggleLang,
  onClaimTask,
  onStartMode,
  onOpenGarage,
  onClose,
}: StartStandModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2 sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-emerald-400/30 bg-[#0b1322] text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-900 px-4 py-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-emerald-300">
              {lang === 'bn' ? 'স্ট্যান্ড ও আজকের শো নির্বাচন' : 'Dhaka Stand & Daily Showcases'}
            </h2>
            <p className="text-[11px] text-slate-400">
              {lang === 'bn' ? '৬টি ঢাকা জোন · অফলাইন/ল্যান চ্যালেঞ্জ · আজকের ৩ কাজ' : '6 Dhaka Zones · Offline/LAN Showcases · Daily 3 Tasks'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onToggleLang} className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10">
              <Languages className="h-3.5 w-3.5" /> {lang === 'bn' ? 'English' : 'বাংলা'}
            </button>
            <button type="button" onClick={onOpenGarage} className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300">
              <Wrench className="h-3.5 w-3.5" /> {lang === 'bn' ? 'গ্যারেজ' : 'Garage'}
            </button>
            <button type="button" onClick={onClose} className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {/* 6 Starting Zones */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <MapPin className="h-3.5 w-3.5" /> {lang === 'bn' ? '১. ঢাকার স্ট্যান্ড বাছুন' : '1. Choose Dhaka Stand'}
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {DHAKA_ZONES.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => onSelectZone(z.id)}
                  className={`rounded-xl border p-2.5 text-left transition-colors ${
                    selectedZone === z.id ? 'border-emerald-400 bg-emerald-500/20' : 'border-white/10 bg-white/5 hover:border-white/25'
                  }`}
                >
                  <p className="text-sm font-extrabold">{lang === 'bn' ? z.bn : z.name}</p>
                  <p className="mt-0.5 text-[10px] text-slate-300">{lang === 'bn' ? z.landmarkBn : z.landmark}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Time & Weather */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="mb-1.5 flex items-center gap-1 text-xs font-bold text-amber-300">
                <Sun className="h-3.5 w-3.5" /> {lang === 'bn' ? 'সময়' : 'Time of Day'}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {(['morning', 'noon', 'evening', 'night'] as DhakaTimeOfDay[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onChangeTime(t)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold ${
                      timeOfDay === t ? 'bg-amber-400 text-slate-950' : 'bg-slate-900 text-slate-300'
                    }`}
                  >
                    {t === 'morning' ? 'সকাল' : t === 'noon' ? 'দুপুর' : t === 'evening' ? 'সন্ধ্যা' : 'রাত'}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="mb-1.5 flex items-center gap-1 text-xs font-bold text-sky-300">
                <CloudRain className="h-3.5 w-3.5" /> {lang === 'bn' ? 'আবহাওয়া' : 'Weather'}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['clear', 'rain', 'fog'] as DhakaWeatherKind[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onChangeWeather(w)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold ${
                      weatherKind === w ? 'bg-sky-400 text-slate-950' : 'bg-slate-900 text-slate-300'
                    }`}
                  >
                    {w === 'clear' ? 'পরিষ্কার' : w === 'rain' ? 'বৃষ্টি' : 'কুয়াশা'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3 Offline Showcases */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
              <Flame className="h-3.5 w-3.5" /> {lang === 'bn' ? '২. আজকের শো (অফলাইন/ল্যান চ্যালেঞ্জ)' : '2. Daily Showcases (LAN Playable)'}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SHOWCASE_CHALLENGES.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onStartMode(sc.id, sc.startZone)}
                  className="flex flex-col justify-between rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-left hover:bg-rose-500/20 disabled:opacity-50"
                >
                  <div>
                    <p className="text-sm font-extrabold text-rose-200">{lang === 'bn' ? sc.titleBn : sc.titleEn}</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-amber-300">{lang === 'bn' ? sc.routeBn : sc.routeEn}</p>
                    <p className="mt-1 text-[11px] text-slate-300">{lang === 'bn' ? sc.descBn : sc.descEn}</p>
                  </div>
                  <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-black text-emerald-300">
                    <Play className="h-3 w-3" /> {lang === 'bn' ? `শুরু করুন (+৳${sc.rewardPocket})` : `Play (+৳${sc.rewardPocket})`}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Daily 3 Tasks */}
          <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3">
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <CheckCircle2 className="h-3.5 w-3.5" /> {lang === 'bn' ? 'আজকের ৩টি কাজ (দৈনিক মিশন)' : 'Daily 3 Tasks'}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {dailyTasks.tasks.map((t) => {
                const done = t.progress >= t.target;
                return (
                  <div key={t.id} className="rounded-lg border border-white/10 bg-white/5 p-2.5 text-xs">
                    <p className="font-bold text-slate-100">{lang === 'bn' ? t.titleBn : t.titleEn}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px]">
                      <span className="font-mono text-slate-400">{Math.min(t.progress, t.target)}/{t.target}</span>
                      {t.claimed ? (
                        <span className="font-bold text-emerald-400">সংগৃহীত ✓</span>
                      ) : done ? (
                        <button type="button" onClick={() => onClaimTask(t.id)} className="rounded bg-emerald-500 px-2 py-0.5 font-extrabold text-slate-950">
                          +৳{t.rewardPocket} নিন
                        </button>
                      ) : (
                        <span className="text-amber-300">+৳{t.rewardPocket}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-slate-900 px-4 py-3">
          <span className="text-xs text-slate-400">
            {isHost ? (lang === 'bn' ? 'সব প্লেয়ার এই স্ট্যান্ড থেকে শুরু করবে' : 'All LAN players start from selected stand') : 'Waiting for Host…'}
          </span>
          <button
            type="button"
            disabled={!isHost}
            onClick={() => onStartMode('free_roam', selectedZone)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-300 disabled:opacity-50"
          >
            <Compass className="h-4 w-4" />
            {lang === 'bn' ? 'ফ্রি রোম শুরু করুন!' : 'Start Free Roam!'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface TouchEditorModalProps {
  prefs: TouchHudPrefs;
  lang: DhakaLang;
  onChange: (next: TouchHudPrefs) => void;
  onClose: () => void;
}

export function BaperTouchEditorModal({ prefs, lang, onChange, onClose }: TouchEditorModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-3">
      <div className="w-full max-w-md rounded-2xl border border-amber-400/30 bg-[#0b1322] p-4 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <h3 className="flex items-center gap-1.5 font-display text-base font-extrabold text-amber-300">
            <Sliders className="h-4 w-4" /> {lang === 'bn' ? 'বাটন সাজান (Touch Layout)' : 'Customize Touch HUD'}
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg bg-white/10 p-1 text-slate-300">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold">বাটনের আকার (Scale)</span>
            <div className="flex gap-1.5">
              {(['small', 'large'] as const).map((s) => (
                <button key={s} type="button" onClick={() => onChange({ ...prefs, scale: s })} className={`rounded-lg px-3 py-1 font-bold ${prefs.scale === s ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300'}`}>
                  {s === 'small' ? 'ছোট' : 'বড়'}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between font-bold">
            <span>বাম-ডান উল্টানো (Swap L/R)</span>
            <input type="checkbox" checked={prefs.swapped} onChange={(e) => onChange({ ...prefs, swapped: e.target.checked })} className="h-4 w-4 accent-amber-400" />
          </label>
          <label className="flex items-center justify-between font-bold">
            <span>ফোন কাত করে চালান (Tilt Steer)</span>
            <input type="checkbox" checked={prefs.tiltToSteer} onChange={(e) => onChange({ ...prefs, tiltToSteer: e.target.checked })} className="h-4 w-4 accent-amber-400" />
          </label>
          <div>
            <div className="flex justify-between font-bold"><span>স্বচ্ছতা (Opacity)</span><span>{Math.round(prefs.opacity * 100)}%</span></div>
            <input type="range" min={0.45} max={1} step={0.05} value={prefs.opacity} onChange={(e) => onChange({ ...prefs, opacity: parseFloat(e.target.value) })} className="mt-1 w-full accent-amber-400" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="font-bold">বাম প্যাড X ({prefs.leftPadOffset.x}px)</span>
              <input type="range" min={-24} max={48} step={4} value={prefs.leftPadOffset.x} onChange={(e) => onChange({ ...prefs, leftPadOffset: { ...prefs.leftPadOffset, x: parseInt(e.target.value, 10) } })} className="mt-1 w-full accent-emerald-400" />
            </div>
            <div>
              <span className="font-bold">ডান প্যাড X ({prefs.rightPadOffset.x}px)</span>
              <input type="range" min={-48} max={24} step={4} value={prefs.rightPadOffset.x} onChange={(e) => onChange({ ...prefs, rightPadOffset: { ...prefs.rightPadOffset, x: parseInt(e.target.value, 10) } })} className="mt-1 w-full accent-emerald-400" />
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-between">
          <button type="button" onClick={() => onChange({ ...DEFAULT_TOUCH_HUD })} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold text-slate-300">
            রিসেট
          </button>
          <button type="button" onClick={onClose} className="rounded-lg bg-emerald-400 px-4 py-1.5 text-xs font-black text-slate-950">
            সেভ করুন
          </button>
        </div>
      </div>
    </div>
  );
}
