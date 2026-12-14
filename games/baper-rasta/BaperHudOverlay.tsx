'use client';

import React from 'react';
import {
  AlertTriangle, ArrowDown, ArrowLeft, ArrowRight, BatteryCharging, Camera,
  ChevronLeft, ChevronsUp, Coffee, Eye, Flame, MapPin, Megaphone, Music,
  Navigation, Pause, ShieldAlert, Siren, Sliders, Sun, Volume2, VolumeX, Wrench, Zap,
} from 'lucide-react';
import { computeStreetAlerts } from './engineEvents';
import { BAPER_LOOP_LEN } from './engineInit';
import { BaperDailyState, getDriverRank, TouchHudPrefs } from './garageProfile';
import {
  BAPER_VEHICLES, BaperPlayer, BaperSnapshot, CameraViewMode, DhakaLang,
} from './types';

interface BaperHudOverlayProps {
  snap: BaperSnapshot;
  localPlayer: BaperPlayer | undefined;
  zoneInfo: { name: string; bn: string };
  lifetimeLoss: number;
  dailyTasks: BaperDailyState;
  cameraMode: CameraViewMode;
  muted: boolean;
  beatOn: boolean;
  lang: DhakaLang;
  touchPrefs: TouchHudPrefs;
  onExitToLobby: () => void;
  onOpenStandMenu: () => void;
  onOpenGarage: () => void;
  onOpenTouchEditor: () => void;
  onCycleCamera: () => void;
  onCycleWeather: () => void;
  onToggleMute: () => void;
  onToggleBeat: () => void;
  onSwitchVehicle: () => void;
  onHorn: () => void;
  onSoundBomb: () => void;
  onBribeBay: () => void;
  onHaggle: (action: 'accept' | 'haggle' | 'decline') => void;
  onBribeChoice: (choice: 'pay' | 'flee') => void;
  onSetRearGlance: (active: boolean) => void;
  onSetTouchControl: (key: 'gas' | 'brake' | 'left' | 'right' | 'boost' | 'hook', val: boolean) => void;
}

const CAM_LABELS = ['পেছনে', 'কাছে', 'হুড', 'ড্রাইভার', 'টপ-ডাউন', 'ড্রোন'];
const TICKER_ITEMS = [
  'নিরাপদ সড়ক চাই, ব্রেক ছাড়া অটো — যাত্রী সংগঠনের দাবি',
  'উল্টো পথে অটো চালানো মৌলিক অধিকার — অটো মালিক সমিতি',
  'হকার উচ্ছেদে গিয়ে সরিষার তেল পেলেন ম্যাজিস্ট্রেট',
  'চার্জার অটোতে মেট্রোরেলের চেয়েও বেশি স্পিড, আতঙ্কে বাসচালকরা',
];

export default function BaperHudOverlay({
  snap,
  localPlayer,
  zoneInfo,
  lifetimeLoss,
  dailyTasks,
  cameraMode,
  muted,
  beatOn,
  lang,
  touchPrefs,
  onExitToLobby,
  onOpenStandMenu,
  onOpenGarage,
  onOpenTouchEditor,
  onCycleCamera,
  onCycleWeather,
  onToggleMute,
  onToggleBeat,
  onSwitchVehicle,
  onHorn,
  onSoundBomb,
  onBribeBay,
  onHaggle,
  onBribeChoice,
  onSetRearGlance,
  onSetTouchControl,
}: BaperHudOverlayProps) {
  const rank = getDriverRank(lifetimeLoss);
  const battery = Math.round(localPlayer?.battery ?? 100);
  const speedKmh = Math.round(Math.abs(localPlayer?.speed ?? 0) * 3.1);
  const alert = localPlayer ? computeStreetAlerts(snap, localPlayer) : null;
  const rearHeavyDanger = localPlayer
    ? snap.traffic.some((tf) => {
        if (tf.smashedTimer > 0 || (tf.kind !== 'bus' && tf.kind !== 'truck')) return false;
        const relZ = ((tf.z - localPlayer.z + BAPER_LOOP_LEN * 1.5) % BAPER_LOOP_LEN) - BAPER_LOOP_LEN * 0.5;
        return relZ > 0 && relZ < 24 && Math.abs(tf.x - localPlayer.x) < 6.5;
      })
    : false;
  const grabCount = Math.floor(localPlayer?.mobGrabbers ?? 0);
  const doneDaily = dailyTasks.tasks.filter((t) => t.progress >= t.target).length;
  const btnSize = touchPrefs.scale === 'small' ? 'h-12 w-12' : 'h-14 w-14';
  const pedalW = touchPrefs.scale === 'small' ? 'h-14 w-16' : 'h-16 w-20';

  const holdProps = (k: 'gas' | 'brake' | 'left' | 'right' | 'boost' | 'hook') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      onSetTouchControl(k, true);
    },
    onPointerUp: () => onSetTouchControl(k, false),
    onPointerCancel: () => onSetTouchControl(k, false),
  });

  const leftSteerBlock = (
    <div style={{ opacity: touchPrefs.opacity, transform: `translateX(${touchPrefs.leftPadOffset.x}px)` }} className="pointer-events-auto flex flex-col items-start gap-2 md:hidden">
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={onHorn} className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-slate-900/90 px-2.5 py-2 text-xs font-extrabold text-amber-300 touch-none">
          <Volume2 className="h-3.5 w-3.5" /> হর্ন
        </button>
        <button type="button" onClick={onSoundBomb} className="inline-flex items-center gap-1 rounded-xl border border-rose-400/50 bg-rose-950/90 px-2.5 py-2 text-xs font-extrabold text-rose-200 touch-none">
          <Megaphone className="h-3.5 w-3.5" /> শব্দবোমা
        </button>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" {...holdProps('left')} className={`flex ${btnSize} items-center justify-center rounded-2xl border-2 border-white/25 bg-slate-900/90 text-white active:scale-95 touch-none`}>
          <ArrowLeft className="h-6 w-6" />
        </button>
        <button type="button" {...holdProps('right')} className={`flex ${btnSize} items-center justify-center rounded-2xl border-2 border-white/25 bg-slate-900/90 text-white active:scale-95 touch-none`}>
          <ArrowRight className="h-6 w-6" />
        </button>
      </div>
    </div>
  );

  const rightDriveBlock = (
    <div style={{ opacity: touchPrefs.opacity, transform: `translateX(${touchPrefs.rightPadOffset.x}px)` }} className="pointer-events-auto flex flex-col items-end gap-2 md:hidden">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onPointerDown={() => onSetRearGlance(true)}
          onPointerUp={() => onSetRearGlance(false)}
          onPointerLeave={() => onSetRearGlance(false)}
          className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-slate-900/90 px-2 py-2 text-[11px] font-bold text-slate-200 touch-none"
        >
          <Eye className="h-3.5 w-3.5" /> পেছন
        </button>
        <button type="button" onClick={onSwitchVehicle} className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-slate-900/90 px-2.5 py-2 text-[11px] font-extrabold text-emerald-300 touch-none">
          {localPlayer ? BAPER_VEHICLES[localPlayer.vehicleType].bnName : 'অটো'} (E)
        </button>
        {localPlayer?.nearBribeBayId && !localPlayer.sergeantStop && (
          <button type="button" onClick={onBribeBay} className="inline-flex items-center gap-1 rounded-xl border border-pink-400 bg-pink-700/90 px-2.5 py-2 text-[11px] font-extrabold text-white touch-none">
            <Coffee className="h-3.5 w-3.5" /> চা-পানি
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" {...holdProps('hook')} className={`flex ${btnSize} flex-col items-center justify-center rounded-2xl border-2 ${localPlayer?.nearPoleId || localPlayer?.isCharging ? 'border-yellow-300 bg-yellow-500/85 text-slate-950' : 'border-white/20 bg-slate-900/85 text-yellow-300'} touch-none`}>
          <Zap className="h-5 w-5" />
          <span className="text-[9px] font-black">চার্জ</span>
        </button>
        <button type="button" {...holdProps('boost')} className={`flex ${btnSize} flex-col items-center justify-center rounded-2xl border-2 border-cyan-400/60 bg-cyan-950/90 text-cyan-200 active:scale-95 touch-none`}>
          <ChevronsUp className="h-5 w-5" />
          <span className="text-[9px] font-black">নাইট্রো</span>
        </button>
        <button type="button" {...holdProps('brake')} className={`flex ${pedalW} flex-col items-center justify-center rounded-2xl border-2 border-rose-400/70 bg-rose-950/90 text-rose-200 active:scale-95 touch-none`}>
          <ArrowDown className="h-5 w-5" />
          <span className="text-[10px] font-black">ব্রেক</span>
        </button>
        <button type="button" {...holdProps('gas')} className={`flex ${pedalW} flex-col items-center justify-center rounded-2xl border-2 border-emerald-400 bg-emerald-600/95 text-slate-950 active:scale-95 touch-none`}>
          <Flame className="h-5 w-5" />
          <span className="text-[10px] font-black">গ্যাস</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2 sm:p-3">
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={onExitToLobby} className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/90 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-800">
            <ChevronLeft className="h-4 w-4" /> লবি
          </button>
          <div className="rounded-xl border border-rose-500/40 bg-slate-950/90 px-3 py-1">
            <p className="text-[9px] font-bold text-rose-300">{lang === 'bn' ? 'জাতীয় ক্ষতি' : 'NATIONAL LOSS'}</p>
            <p className="font-mono text-sm font-black text-white">৳{(localPlayer?.nationalLoss || 0).toLocaleString()}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/40 bg-slate-950/90 px-3 py-1">
            <p className="text-[9px] font-bold text-emerald-300">{lang === 'bn' ? 'পকেটের টাকা' : 'POCKET CASH'}</p>
            <p className="font-mono text-sm font-black text-emerald-200">৳{(localPlayer?.pocketCash || 0).toLocaleString()}</p>
          </div>
          {localPlayer?.wrongSideActive && (
            <span className="rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-black text-white">
              উল্টো পথ ২×
            </span>
          )}
          <div className="hidden rounded-xl border border-white/15 bg-slate-950/90 px-2.5 py-1 sm:block">
            <p className="flex items-center gap-1 text-[10px] font-bold text-amber-300">
              <MapPin className="h-3 w-3" /> {lang === 'bn' ? zoneInfo.bn : zoneInfo.name} · {rank.bn}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-mono text-slate-300">
              <BatteryCharging className="h-3 w-3 text-emerald-400" />
              <span>{battery}%</span>
              <span>· {speedKmh} km/h</span>
              <span>· মিশন {doneDaily}/3</span>
            </div>
          </div>
        </div>

        {/* Right Top Tools */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div className="rounded-xl border border-amber-400/30 bg-slate-950/90 px-2.5 py-1.5 font-mono text-xs font-black text-amber-300">
            {Math.ceil(snap.timeLeft)}s
          </div>
          <button type="button" onClick={onCycleCamera} className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/90 px-2.5 py-1.5 text-xs font-bold text-cyan-300">
            <Camera className="h-3.5 w-3.5" /> {CAM_LABELS[cameraMode]}
          </button>
          <button type="button" onClick={onCycleWeather} className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/90 px-2 py-1.5 text-xs font-bold text-amber-200">
            <Sun className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={onToggleBeat} className={`inline-flex items-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-bold ${beatOn ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300' : 'border-white/15 bg-slate-950/90 text-slate-300'}`}>
            <Music className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={onToggleMute} className="inline-flex items-center rounded-xl border border-white/15 bg-slate-950/90 px-2 py-1.5 text-slate-300">
            {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button type="button" onClick={onOpenTouchEditor} className="inline-flex items-center rounded-xl border border-white/15 bg-slate-950/90 px-2 py-1.5 text-slate-200">
            <Sliders className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={onOpenGarage} className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-1.5 text-xs font-black text-slate-950">
            <Wrench className="h-3.5 w-3.5" /> গ্যারেজ
          </button>
          <button type="button" onClick={onOpenStandMenu} className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/90 px-2.5 py-1.5 text-xs font-bold text-white">
            <Pause className="h-3.5 w-3.5" /> স্ট্যান্ড
          </button>
        </div>
      </div>

      {/* Center Alerts, Nav Prompt, Radar & Modals */}
      <div className="flex flex-1 items-start justify-between gap-2 pt-2">
        <div className="hidden w-32 sm:block" />


        {/* Center Top Stack: Street Alerts, Passenger Nav, Sandals */}
        <div className="flex max-w-md flex-col items-center gap-1.5 text-center">
          {alert && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-rose-950/95 px-3 py-1.5 text-xs font-black text-amber-200 shadow-lg">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <span>{lang === 'bn' ? alert.textBn : alert.textEn}</span>
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] text-slate-950">
                {alert.dirArrow === 'left' ? '←' : alert.dirArrow === 'right' ? '→' : '↑'}
              </span>
            </div>
          )}
          {grabCount > 0 && (
            <div className="rounded-xl border border-rose-300 bg-rose-700/95 px-3 py-1 text-xs font-black text-white animate-pulse">
              পাবলিক ধরেছে ({grabCount}/৩)! বুস্ট বা স্টিয়ার করে ঝেড়ে ফেলুন!
            </div>
          )}
          {localPlayer && localPlayer.sandalAlertTimer > 0 && (
            <div className="rounded-xl border border-rose-400 bg-rose-600/95 px-3 py-1 text-xs font-black text-white">
              স্যান্ডেল ছুড়ল ক্ষুব্ধ জনতা! স্পিড বাড়ান!
            </div>
          )}
          {localPlayer?.carryingPassenger && (
            <div className="w-full rounded-xl border border-emerald-400 bg-slate-950/95 px-3 py-2 text-xs shadow-lg">
              <div className="flex items-center justify-between gap-3 font-bold text-emerald-300">
                <span className="flex items-center gap-1">
                  <Navigation className="h-3.5 w-3.5" />
                  {lang === 'bn' ? localPlayer.carryingPassenger.navPromptBn : localPlayer.carryingPassenger.navPromptEn}
                </span>
                <span className="font-mono text-amber-300">৳{localPlayer.carryingPassenger.baseFare}</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-400"
                  style={{ width: `${Math.round((localPlayer.carryingPassenger.patienceSec / localPlayer.carryingPassenger.maxPatienceSec) * 100)}%` }}
                />
              </div>
            </div>
          )}
          {localPlayer && localPlayer.speechTimer > 0 && localPlayer.speechText && (
            <div className="rounded-xl border border-amber-300 bg-slate-950/95 px-3 py-1 text-xs font-extrabold text-amber-200">
              “{localPlayer.speechText}”
            </div>
          )}
        </div>

        {/* Top-Right Circular Radar + Battery/Speed */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="relative h-24 w-24 overflow-hidden rounded-full border-2 border-amber-400/70 bg-slate-950/90 shadow-xl sm:h-28 sm:w-28">
            <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-amber-400/45" />
            <div className="absolute inset-x-0 top-1/2 h-px bg-white/15" />
            {snap.traffic.slice(0, 14).map((tf) => {
              if (!localPlayer || tf.smashedTimer > 0) return null;
              const relZ = ((tf.z - localPlayer.z + BAPER_LOOP_LEN * 1.5) % BAPER_LOOP_LEN) - BAPER_LOOP_LEN * 0.5;
              if (Math.abs(relZ) > 95) return null;
              const px = 50 + (tf.x / 16) * 44;
              const py = 50 + (relZ / 95) * 46;
              return (
                <span
                  key={tf.id}
                  style={{ left: `${px}%`, top: `${py}%` }}
                  className={`absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                    tf.kind === 'vip' ? 'bg-pink-400' : tf.kind === 'bus' || tf.kind === 'truck' ? 'bg-rose-500' : 'bg-slate-400'
                  }`}
                />
              );
            })}
            {snap.players.map((pl) => {
              if (!localPlayer) return null;
              const relZ = ((pl.z - localPlayer.z + BAPER_LOOP_LEN * 1.5) % BAPER_LOOP_LEN) - BAPER_LOOP_LEN * 0.5;
              if (Math.abs(relZ) > 95) return null;
              return (
                <span
                  key={pl.id}
                  style={{ left: `${50 + (pl.x / 16) * 44}%`, top: `${50 + (relZ / 95) * 46}%` }}
                  className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                    pl.id === localPlayer.id ? 'bg-emerald-400 ring-2 ring-white' : 'bg-sky-400'
                  }`}
                />
              );
            })}
            <span className="absolute bottom-1.5 inset-x-0 text-center font-mono text-[9px] font-black text-amber-300">
              {speedKmh} km/h
            </span>
          </div>
          <span className="rounded-full border border-emerald-400/50 bg-slate-950/90 px-2.5 py-0.5 font-mono text-[10px] font-black text-emerald-300">
            🔋 {battery}% · জনতা {Math.round(localPlayer?.mobDistance || 18)}মি
          </span>
        </div>
      </div>

      {/* Passenger Haggle Offer Modal */}
      {localPlayer?.activeOffer && !localPlayer.carryingPassenger && (
        <div className="pointer-events-auto mx-auto mb-2 w-full max-w-sm rounded-2xl border-2 border-emerald-400 bg-slate-950/95 p-3 text-white shadow-2xl">
          <p className="text-xs font-black text-emerald-300">
            {localPlayer.activeOffer.archetypeLabel || 'যাত্রী উঠেছে!'} · গন্তব্য: {localPlayer.activeOffer.zoneBn}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-300">ভাড়া প্রস্তাব: ৳{localPlayer.activeOffer.baseFare} · ধৈর্য {Math.ceil(localPlayer.activeOffer.patienceSec)}সে.</p>
          <div className="mt-2 grid grid-cols-3 gap-1.5 text-xs font-bold">
            <button type="button" onClick={() => onHaggle('accept')} className="rounded-lg bg-emerald-500 py-1.5 text-slate-950">ঠিক আছে</button>
            <button type="button" onClick={() => onHaggle('haggle')} disabled={localPlayer.activeOffer.haggled} className="rounded-lg bg-amber-400 py-1.5 text-slate-950 disabled:opacity-40">+২৫% দামাদামি</button>
            <button type="button" onClick={() => onHaggle('decline')} className="rounded-lg bg-white/10 py-1.5 text-slate-200">যাব না</button>
          </div>
        </div>
      )}

      {/* Traffic Sergeant Cha-Pani Modal */}
      {localPlayer?.sergeantStop && (
        <div className="pointer-events-auto mx-auto mb-2 w-full max-w-sm rounded-2xl border-2 border-pink-500 bg-slate-950/95 p-3 text-white shadow-2xl">
          <p className="flex items-center gap-1.5 text-sm font-black text-pink-300">
            <ShieldAlert className="h-4 w-4" /> ট্রাফিক সার্জেন্ট মামা ধরেছে!
          </p>
          <p className="mt-0.5 text-xs text-slate-300">লাল সিগন্যাল ভাঙার জরিমানা: ৳{localPlayer.bribeCost} চা-পানি দিন নইলে পালান!</p>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs font-black">
            <button type="button" onClick={() => onBribeChoice('pay')} disabled={localPlayer.pocketCash < localPlayer.bribeCost} className="inline-flex items-center justify-center gap-1 rounded-lg bg-pink-600 py-2 text-white disabled:opacity-40">
              <Coffee className="h-3.5 w-3.5" /> ৳{localPlayer.bribeCost} চা-পানি দিন
            </button>
            <button type="button" onClick={() => onBribeChoice('flee')} className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-400 py-2 text-slate-950">
              <Siren className="h-3.5 w-3.5" /> পালাও!
            </button>
          </div>
        </div>
      )}

      {rearHeavyDanger && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 h-14 bg-gradient-to-t from-rose-600/70 to-transparent" />
      )}
      {/* Bottom Breaking News Ticker */}
      <div className="mb-1 hidden items-center gap-2 self-center rounded-lg border border-amber-400/30 bg-slate-950/85 px-3 py-1 text-[11px] font-bold text-amber-200 sm:flex">
        <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white">ব্রেকিং</span>
        <span>{TICKER_ITEMS[Math.floor((snap.timeLeft || 0) / 8) % TICKER_ITEMS.length]}</span>
      </div>

      {/* Bottom Touch Controls */}
      <div className="flex items-end justify-between gap-2">
        {touchPrefs.swapped ? rightDriveBlock : leftSteerBlock}
        {touchPrefs.swapped ? leftSteerBlock : rightDriveBlock}
      </div>
    </div>
  );
}
