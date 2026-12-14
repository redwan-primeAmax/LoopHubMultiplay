'use client';

import React from 'react';
import { Award, Newspaper, RotateCcw, Users, Wrench } from 'lucide-react';
import { getDriverRank } from './garageProfile';
import { BaperPlayer, BaperSnapshot, DhakaLang, SHOWCASE_CHALLENGES } from './types';

interface DainikJanjotModalProps {
  snap: BaperSnapshot;
  localPlayer: BaperPlayer | undefined;
  lifetimeLoss: number;
  crashSnapshotUrl: string | null;
  lang: DhakaLang;
  isHost: boolean;
  onRestart: () => void;
  onOpenGarage: () => void;
  onExitToLobby: () => void;
}

export default function DainikJanjotModal({
  snap,
  localPlayer,
  lifetimeLoss,
  crashSnapshotUrl,
  lang,
  isHost,
  onRestart,
  onOpenGarage,
  onExitToLobby,
}: DainikJanjotModalProps) {
  const rank = getDriverRank(lifetimeLoss);
  const loss = localPlayer?.nationalLoss || 0;
  const kacchiPlates = Math.floor(loss / 350);
  const metroTickets = Math.floor(loss / 60);
  const tongTeas = Math.floor(loss / 15);
  const padmaBridgeMm = Math.floor(loss / 490);
  const challenge = SHOWCASE_CHALLENGES.find((c) => c.id === snap.mode);
  const sortedPlayers = [...snap.players].sort((a, b) => b.nationalLoss - a.nationalLoss);

  const headline =
    localPlayer?.wreckReason === 'showcase_win'
      ? `বিশেষ প্রতিবেদন: ${localPlayer.name} জিতল "${challenge?.titleBn || 'আজকের শো'}"!`
      : localPlayer?.wreckReason === 'mob_beating'
        ? `পাবলিক ধোলাইয়ে ${localPlayer.name}-এর অটো আটক! জাতীয় ক্ষতি ৳${loss.toLocaleString()}`
      : localPlayer?.wreckReason === 'bus_truck'
        ? `${localPlayer.name}-এর অটো বাসের নিচে চ্যাপ্টা! জাতীয় ক্ষতি ৳${loss.toLocaleString()}`
        : `ঢাকার রাস্তায় ৳${loss.toLocaleString()} ক্ষয়ক্ষতি, টং দোকানদাররা আতঙ্কে!`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2 sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-4 border-stone-800 bg-[#f6efe2] text-stone-900 shadow-2xl">
        {/* Broadsheet Masthead */}
        <div className="border-b-4 border-double border-stone-900 bg-[#ede2cc] px-4 py-3 text-center">
          <div className="flex items-center justify-between text-[11px] font-bold text-stone-700">
            <span>ঢাকা সংস্করণ · ফ্রি লোকাল ল্যান</span>
            <span className="inline-flex items-center gap-1 rounded bg-rose-700 px-2 py-0.5 text-[10px] font-extrabold text-white">
              <Newspaper className="h-3 w-3" /> ব্রেকিং নিউজ
            </span>
            <span>আজকের ক্ষতি: ৳{loss.toLocaleString()}</span>
          </div>
          <h2 className="mt-1 font-display text-3xl font-black tracking-tight text-stone-950 sm:text-4xl">
            দৈনিক যানজট
          </h2>
          <p className="text-xs font-bold text-stone-700">
            “রাস্তা আপনার বাপের না হলেও, অটো চালানো আপনার অধিকার”
          </p>
        </div>

        {/* Content Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="rounded-lg border-2 border-stone-800 bg-white/80 p-3">
            <h3 className="text-lg font-black leading-snug text-rose-900 sm:text-2xl">{headline}</h3>
            <p className="mt-1 text-xs font-semibold text-stone-700">
              যাত্রী নামানো: {localPlayer?.passengersDelivered || 0} জন · টং দোকান ভাঙা: {localPlayer?.tongSmashed || 0}টি · উল্টো পথে: {Math.round(localPlayer?.wrongSideMeters || 0)}মি · চা-পানি: {localPlayer?.bribesPaid || 0} বার
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-6">
              <div className="relative overflow-hidden rounded-lg border-2 border-stone-800 bg-stone-900">
                <div className="absolute bottom-7 right-2 z-10 rounded border-2 border-white bg-rose-700 px-2.5 py-0.5 font-mono text-sm font-black text-white shadow-lg">
                  ৳{loss.toLocaleString()}
                </div>
                {crashSnapshotUrl ? (
                  /* eslint-disable @next/next/no-img-element */
                  <img
                    src={crashSnapshotUrl}
                    alt="Dhaka incident front page capture"
                    className="aspect-video w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-video items-center justify-center text-xs text-stone-400">
                    ঘটনাস্থলের ছবি সংরক্ষিত হয়নি
                  </div>
                )}
                <p className="bg-stone-900 px-2.5 py-1 text-[10px] font-semibold text-amber-300">
                  চিত্র: ঘটনাস্থল থেকে সরাসরি ক্যামেরাবন্দি দৃশ্য
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-2.5 md:col-span-6">
              <div className="rounded-lg border-2 border-stone-800 bg-amber-100/70 p-3">
                <p className="flex items-center gap-1.5 text-xs font-black uppercase text-stone-900">
                  <Award className="h-4 w-4 text-amber-700" />
                  {lang === 'bn' ? 'এই টাকায় হতো…' : 'What This Loss Could Buy…'}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                  <div className="rounded border border-stone-400 bg-white p-2">
                    <p className="font-mono text-base font-black text-rose-700">{kacchiPlates.toLocaleString()}</p>
                    <p className="text-[10px] font-bold text-stone-700">প্লেট কাচ্চি</p>
                  </div>
                  <div className="rounded border border-stone-400 bg-white p-2">
                    <p className="font-mono text-base font-black text-emerald-700">{metroTickets.toLocaleString()}</p>
                    <p className="text-[10px] font-bold text-stone-700">মেট্রো টিকিট</p>
                  </div>
                  <div className="rounded border border-stone-400 bg-white p-2">
                    <p className="font-mono text-base font-black text-amber-700">{tongTeas.toLocaleString()}</p>
                    <p className="text-[10px] font-bold text-stone-700">কাপ টং চা</p>
                  </div>
                  <div className="rounded border border-stone-400 bg-white p-2">
                    <p className="font-mono text-base font-black text-sky-700">{padmaBridgeMm.toLocaleString()} মিমি</p>
                    <p className="text-[10px] font-bold text-stone-700">পদ্মা সেতু</p>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border-2 border-stone-800 bg-white p-3 text-xs">
                <div className="flex items-center justify-between font-black">
                  <span>র‍্যাংক: {rank.bn}</span>
                  <span className="text-emerald-700">পকেট আয়: +৳{(localPlayer?.pocketCash || 0).toLocaleString()}</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone-200">
                  <div
                    className="h-full bg-emerald-600"
                    style={{ width: `${Math.min(100, Math.round((lifetimeLoss / Math.max(1, rank.nextAt)) * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Local LAN / Hotspot 1-10 Player Shift Table */}
          <div className="rounded-lg border-2 border-stone-800 bg-white/90 p-3">
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-black uppercase text-stone-800">
              <Users className="h-3.5 w-3.5" /> লোকাল রুমের চালক তালিকা (১–১০ প্লেয়ার)
            </h4>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {sortedPlayers.map((pl, idx) => (
                <div
                  key={pl.id}
                  className={`flex items-center justify-between rounded border px-2.5 py-1.5 text-xs ${
                    pl.id === localPlayer?.id ? 'border-rose-700 bg-rose-50 font-bold' : 'border-stone-300 bg-stone-50'
                  }`}
                >
                  <span className="truncate">
                    #{idx + 1} {pl.name}
                  </span>
                  <span className="font-mono text-rose-800">৳{pl.nationalLoss.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-stone-800 bg-[#ede2cc] px-4 py-3">
          <button
            type="button"
            onClick={onExitToLobby}
            className="rounded-lg border-2 border-stone-700 bg-white px-3 py-2 text-xs font-bold text-stone-800 hover:bg-stone-100"
          >
            {lang === 'bn' ? 'রুম লবিতে ফিরুন' : 'Exit to Lobby'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenGarage}
              className="inline-flex items-center gap-1.5 rounded-lg border-2 border-amber-700 bg-amber-300 px-3 py-2 text-xs font-black text-stone-950 hover:bg-amber-400"
            >
              <Wrench className="h-3.5 w-3.5" /> {lang === 'bn' ? 'গ্যারেজ' : 'Garage'}
            </button>
            <button
              type="button"
              onClick={onRestart}
              disabled={!isHost}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-black text-white hover:bg-rose-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isHost ? (lang === 'bn' ? 'আবার চালান' : 'Drive Again') : 'Host Restarting…'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
