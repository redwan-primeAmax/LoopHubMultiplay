'use client';

import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  CloudRain,
  Compass,
  Flame,
  Languages,
  MapPin,
  Play,
  ShoppingBag,
  Shuffle,
  Sliders,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { BaperDailyState, BaperGarageProfile, DEFAULT_TOUCH_HUD, TouchHudPrefs } from './garageProfile';
import {
  BAPER_VEHICLE_ORDER,
  BAPER_VEHICLES,
  BaperGameMode,
  BaperZoneId,
  DHAKA_ZONES,
  DhakaLang,
  DhakaTimeOfDay,
  DhakaWeatherKind,
  SHOWCASE_CHALLENGES,
} from './types';

type StartTab = 'map' | 'store' | 'howto' | 'challenges';

interface StartStandModalProps {
  selectedZone: BaperZoneId | 'random';
  timeOfDay: DhakaTimeOfDay;
  weatherKind: DhakaWeatherKind;
  dailyTasks: BaperDailyState;
  profile: BaperGarageProfile;
  lang: DhakaLang;
  isHost: boolean;
  onSelectZone: (z: BaperZoneId | 'random') => void;
  onChangeTime: (t: DhakaTimeOfDay) => void;
  onChangeWeather: (w: DhakaWeatherKind) => void;
  onToggleLang: () => void;
  onClaimTask: (taskId: string) => void;
  onStartMode: (mode: BaperGameMode, zone: BaperZoneId | 'random') => void;
  onOpenGarage: () => void;
  onClose: () => void;
}

export function BaperStartModal({
  selectedZone,
  timeOfDay,
  weatherKind,
  dailyTasks,
  profile,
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
  const [tab, setTab] = useState<StartTab>('map');
  const activeZoneDef = selectedZone === 'random' ? null : DHAKA_ZONES.find((z) => z.id === selectedZone);
  const currentSpec = BAPER_VEHICLES[profile.selectedVehicle] || BAPER_VEHICLES.auto;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#0b1322] text-white shadow-2xl">
        {/* Hero Start Screen Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-gradient-to-r from-emerald-950/90 via-slate-900 to-rose-950/70 px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-xl font-black tracking-tight text-emerald-300">
                {lang === 'bn' ? 'বাপের রাস্তা · সমগ্র বাংলাদেশ' : 'Baper Rasta · Whole Bangladesh'}
              </h2>
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-extrabold text-amber-300">
                ৳{profile.coins.toLocaleString('en-US')}
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              {lang === 'bn'
                ? '১২টি অঞ্চলের অন-ডিমান্ড প্রসিডিউরাল ম্যাপ · স্টোর · গাইড ও চ্যালেঞ্জ'
                : '12 Seeded Bangladesh Regions · Store · How to Play & Challenges'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onToggleLang} className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10">
              <Languages className="h-3.5 w-3.5" /> {lang === 'bn' ? 'English' : 'বাংলা'}
            </button>
            <button type="button" onClick={onOpenGarage} className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300">
              <ShoppingBag className="h-3.5 w-3.5" /> {lang === 'bn' ? 'স্টোর ও গ্যারেজ' : 'Store & Garage'}
            </button>
            <button type="button" onClick={onClose} title="Close" className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 border-b border-white/10 bg-slate-900/90 px-2 pt-2 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setTab('map')}
            className={`flex items-center justify-center gap-1.5 rounded-t-xl px-2 py-2.5 transition-colors ${
              tab === 'map' ? 'border-b-2 border-emerald-400 bg-emerald-500/15 text-emerald-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'ম্যাপ সিলেক্ট' : 'Map Select'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('store')}
            className={`flex items-center justify-center gap-1.5 rounded-t-xl px-2 py-2.5 transition-colors ${
              tab === 'store' ? 'border-b-2 border-amber-400 bg-amber-500/15 text-amber-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'স্টোর' : 'Store'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('howto')}
            className={`flex items-center justify-center gap-1.5 rounded-t-xl px-2 py-2.5 transition-colors ${
              tab === 'howto' ? 'border-b-2 border-sky-400 bg-sky-500/15 text-sky-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'কীভাবে খেলবেন' : 'How to Play'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('challenges')}
            className={`flex items-center justify-center gap-1.5 rounded-t-xl px-2 py-2.5 transition-colors ${
              tab === 'challenges' ? 'border-b-2 border-rose-400 bg-rose-500/15 text-rose-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'চ্যালেঞ্জ' : 'Challenges'}</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {tab === 'map' && (
            <>
              {/* Random Default Option */}
              <button
                type="button"
                onClick={() => onSelectZone('random')}
                className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                  selectedZone === 'random'
                    ? 'border-emerald-400 bg-emerald-500/20 shadow-lg shadow-emerald-950/40'
                    : 'border-white/10 bg-white/5 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300">
                    <Shuffle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-black text-emerald-200">
                      {lang === 'bn' ? 'র‍্যান্ডম বাংলাদেশ (ডিফল্ট স্পন)' : 'Random Bangladesh (Default Spawn)'}
                    </p>
                    <p className="text-[11px] text-slate-300">
                      {lang === 'bn'
                        ? 'কোনো নির্দিষ্ট জায়গা বাছাই না করলে বাংলাদেশের ১২টি অঞ্চলের যেকোনো একটিতে র‍্যান্ডমলি নামবেন'
                        : 'Spawns you randomly across any of Bangladesh’s 12 regions when no location is chosen'}
                    </p>
                  </div>
                </div>
                {selectedZone === 'random' && (
                  <span className="rounded-full bg-emerald-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                    {lang === 'bn' ? 'সিলেক্টেড' : 'ACTIVE'}
                  </span>
                )}
              </button>

              {/* 12 Bangladesh Regions */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                  <MapPin className="h-3.5 w-3.5" />
                  {lang === 'bn' ? 'অথবা নির্দিষ্ট অঞ্চল সিলেক্ট করুন (১২টি এলাকা)' : 'Or Select Specific Region (12 Regions)'}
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
            </>
          )}

          {tab === 'store' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/15 to-slate-900 p-4">
                <div>
                  <p className="text-xs font-bold text-amber-300">{lang === 'bn' ? 'আপনার বর্তমান গাড়ি ও ব্যালেন্স' : 'Equipped Vehicle & Balance'}</p>
                  <p className="mt-0.5 text-lg font-black text-white">
                    {lang === 'bn' ? currentSpec.bnName : currentSpec.name} · <span className="text-amber-300">৳{profile.coins.toLocaleString('en-US')}</span>
                  </p>
                  <p className="mt-1 text-[11px] text-slate-300">
                    {lang === 'bn'
                      ? 'স্টোরে গিয়ে নতুন গাড়ি (সিএনজি, লেগুনা, বাস, সুপারকার), রিকশা-আর্ট বোর্ড, হর্ন, এলইডি লাইট ও ইঞ্জিন আপগ্রেড কিনুন!'
                      : 'Open the full 3D Store to buy new vehicles, custom art boards, airhorns, LEDs & performance upgrades!'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenGarage}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300"
                >
                  <Wrench className="h-4 w-4" />
                  {lang === 'bn' ? 'ফুল ৩ডি স্টোর খুলুন' : 'Open Full 3D Store'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {BAPER_VEHICLE_ORDER.map((vt) => {
                  const spec = BAPER_VEHICLES[vt];
                  const unlocked = profile.unlockedVehicles.includes(vt);
                  const equipped = profile.selectedVehicle === vt;
                  return (
                    <button
                      key={vt}
                      type="button"
                      onClick={onOpenGarage}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        equipped ? 'border-emerald-400 bg-emerald-500/15' : 'border-white/10 bg-white/5 hover:border-amber-400/40'
                      }`}
                    >
                      <p className="text-xs font-black text-white">{lang === 'bn' ? spec.bnName : spec.name}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {lang === 'bn' ? `গতি ${spec.maxSpeed} · চার্জ ${spec.drainRate}` : `Speed ${spec.maxSpeed} · Drain ${spec.drainRate}`}
                      </p>
                      <p className={`mt-2 text-[11px] font-extrabold ${equipped ? 'text-emerald-300' : unlocked ? 'text-sky-300' : 'text-amber-300'}`}>
                        {equipped ? (lang === 'bn' ? 'ব্যবহৃত' : 'Equipped') : unlocked ? (lang === 'bn' ? 'কেনা আছে' : 'Owned') : `৳${spec.unlockCost}`}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'howto' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                <h4 className="mb-2 text-sm font-black text-sky-300">
                  {lang === 'bn' ? 'কন্ট্রোল ও চালানোর নিয়ম' : 'Controls & Driving'}
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-200">
                  <li>• <b>W / ↑</b> বা গ্যাস প্যাড: সামনে চালান</li>
                  <li>• <b>A / D</b> বা <b>← / →</b>: ডানে-বামে কাটান</li>
                  <li>• <b>Space / Boost</b>: নাইট্রো স্পিড বুস্ট</li>
                  <li>• <b>C / Hook</b>: বিদ্যুতের খুঁটির পাশে চার্জ নিন</li>
                  <li>• <b>H</b>: হর্ন বাজান | <b>B</b>: সাউন্ড বোম ডায়ালগ</li>
                  <li>• <b>V</b>: ৬টি ক্যামেরা ভিউ বদলান | <b>R</b>: পেছনে দেখুন</li>
                </ul>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                <h4 className="mb-2 text-sm font-black text-emerald-300">
                  {lang === 'bn' ? 'রিয়েলিস্টিক বাংলাদেশি রাস্তার টিপস' : 'Street Survival & Chaos Tips'}
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-200">
                  <li>• <b>ফুটপাত ও পথচারী</b>: মানুষ নিয়ম না মেনে হুটহাট রাস্তা পার হয়—ধাক্কা দিলে পাবলিক ক্ষেপে স্যান্ডেল নিয়ে তাড়া করবে!</li>
                  <li>• <b>উল্টো পথ (Wrong-Way)</b>: ডিভাইডারের বাম পাশে উল্টো পথে চালালে কম্বো ও ক্যাশ দ্রুত বাড়ে!</li>
                  <li>• <b>সার্জেন্ট মামা</b>: লাল সিগন্যালে ধরলে জরিমানা দিন বা <b>ফ্লি</b> চাপুন।</li>
                  <li>• <b>যাত্রী ভাড়া</b>: সবুজ স্ট্যান্ডে থামিয়ে যাত্রী নিয়ে গন্তব্যে পৌঁছে টাকা কামান ও স্টোর থেকে নতুন গাড়ি কিনুন!</li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'challenges' && (
            <div className="space-y-4">
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                  <Flame className="h-3.5 w-3.5" /> {lang === 'bn' ? 'আজকের শো (অফলাইন/ল্যান চ্যালেঞ্জ)' : 'Daily Showcases (LAN Playable)'}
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
          )}
        </div>

        {/* Footer Play Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900 px-4 py-3">
          <div className="text-xs text-slate-300">
            <span className="text-slate-400">{lang === 'bn' ? 'স্পন এলাকা: ' : 'Spawn: '}</span>
            <strong className="text-emerald-300">
              {activeZoneDef
                ? (lang === 'bn' ? activeZoneDef.bn : activeZoneDef.name)
                : (lang === 'bn' ? 'র‍্যান্ডম বাংলাদেশ' : 'Random Bangladesh')}
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenGarage}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-xs font-extrabold text-amber-300 hover:bg-amber-400/25"
            >
              <ShoppingBag className="h-4 w-4" />
              {lang === 'bn' ? 'স্টোর' : 'Store'}
            </button>
            <button
              type="button"
              disabled={!isHost}
              onClick={() => onStartMode('free_roam', selectedZone)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-300 disabled:opacity-50"
            >
              <Compass className="h-4 w-4" />
              {lang === 'bn' ? 'রাস্তায় নামেন!' : 'Hit the Road!'}
            </button>
          </div>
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
