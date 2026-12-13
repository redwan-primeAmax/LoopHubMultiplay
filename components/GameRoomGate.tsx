'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Camera,
  Car,
  Flame,
  Gem,
  Link2,
  Play,
  Radio,
  Shield,
  TrainFront,
  Wifi,
} from 'lucide-react';
import { GameDefinition } from '@/games/registry';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { DiscoveredLocalRoom } from '@/lib/p2p/types';
import { QrCodeDisplay, QrScannerModal } from './QrPairWidgets';

export function GameSquircleIcon({
  game,
  size = 'md',
}: {
  game: GameDefinition;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'lg'
      ? 'h-20 w-20 rounded-2xl'
      : size === 'sm'
      ? 'h-12 w-12 rounded-xl'
      : 'h-16 w-16 rounded-2xl';
  const iconDims =
    size === 'lg' ? 'h-9 w-9' : size === 'sm' ? 'h-5 w-5' : 'h-7 w-7';

  return (
    <div
      className={`${dims} bg-gradient-to-br ${game.iconBg} flex shrink-0 items-center justify-center shadow-lg ring-1 ring-white/25`}
    >
      {game.id === 'subway-dash' ? (
        <TrainFront className={`${iconDims} text-white`} />
      ) : game.id === 'open-world' ? (
        <Bike className={`${iconDims} text-white`} />
      ) : game.id === 'baper-rasta' ? (
        <Flame className={`${iconDims} text-white`} />
      ) : game.id === 'turbo-circuit' ? (
        <Car className={`${iconDims} text-white`} />
      ) : game.id === 'vault-bluff' ? (
        <Gem className={`${iconDims} text-white`} />
      ) : (
        <Shield className={`${iconDims} text-white`} />
      )}
    </div>
  );
}

interface GameRoomGateProps {
  game: GameDefinition;
  controller: LocalMultiplayerController;
  discoveredRooms: DiscoveredLocalRoom[];
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  initialRoomCode?: string;
  onCreateRoom: () => void;
  onJoinedRoom: () => void;
  onBackToStore: () => void;
}

export default function GameRoomGate({
  game,
  controller,
  discoveredRooms,
  playerName,
  onPlayerNameChange,
  initialRoomCode = '',
  onCreateRoom,
  onJoinedRoom,
  onBackToStore,
}: GameRoomGateProps) {
  const [joinTab, setJoinTab] = useState<'code' | 'wifi'>(
    initialRoomCode ? 'code' : 'code'
  );
  const [codeInput, setCodeInput] = useState(initialRoomCode);

  useEffect(() => {
    if (initialRoomCode) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem('lanplay_last_room_code');
        if (saved && saved.trim()) setCodeInput(saved.toUpperCase());
      } catch {
        // Ignore storage error
      }
    });
    return () => {
      active = false;
    };
  }, [initialRoomCode]);

  const updateCodeInput = (val: string) => {
    const clean = val.toUpperCase();
    setCodeInput(clean);
    try {
      window.localStorage.setItem('lanplay_last_room_code', clean);
    } catch {
      // Ignore
    }
  };
  const [offerInput, setOfferInput] = useState('');
  const [usePublicStun, setUsePublicStun] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [answerReady, setAnswerReady] = useState<{
    answerToken: string;
    hostName: string;
    roomCode: string;
  } | null>(null);

  const matchingRooms = discoveredRooms.filter((r) => r.gameId === game.id);

  const handleJoinCode = async (roomCode: string) => {
    const clean = roomCode.trim().toUpperCase();
    if (!clean) return;
    try {
      window.localStorage.setItem('lanplay_last_room_code', clean);
    } catch {
      // Ignore
    }
    setError(null);
    setBusy(true);
    try {
      await controller.joinBroadcastRoom(clean, playerName);
      onJoinedRoom();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Room not found.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinWifiOffer = async (rawToken: string) => {
    if (!rawToken.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const session = await controller.startWebRtcJoinWithOffer(
        rawToken,
        playerName,
        { usePublicStun }
      );
      setAnswerReady({
        answerToken: session.answerToken,
        hostName: session.hostName,
        roomCode: session.roomCode,
      });
      setBusy(false);
      await session.waitForConnection();
      onJoinedRoom();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid WiFi / Hotspot invite.');
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Top Game Banner Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#131C31] p-5">
        <div className="flex items-center gap-4">
          <GameSquircleIcon game={game} size="lg" />
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{game.category}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {game.minPlayers}–{game.maxPlayers} Players
              </span>
              <span aria-hidden="true">·</span>
              <span>{game.avgDuration}</span>
            </div>
            <h1 className="font-display text-3xl font-bold text-white">
              {game.title}
            </h1>
            <p className="max-w-xl text-xs leading-relaxed text-slate-300">
              {game.tagline}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToStore}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Games
        </button>
      </div>

      {/* Player Name Input */}
      <div className="rounded-xl border border-white/10 bg-[#131C31] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <label htmlFor="gate-player-name" className="block text-sm font-semibold text-white">
            Player Name
          </label>
          <p className="text-xs text-slate-400">
            Shown above your 3D character in the lobby and game.
          </p>
        </div>
        <input
          id="gate-player-name"
          type="text"
          maxLength={18}
          value={playerName}
          onChange={(e) => onPlayerNameChange(e.target.value)}
          placeholder="Enter your name"
          className="w-full sm:w-64 rounded-lg border border-white/15 bg-[#0B1120] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
        />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Primary Split: Create Room vs Join Room */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Card 1: Create Room (Host) */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131C31] p-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
              <Play className="h-4 w-4" />
              Host Local Room
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              Create Room
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              Start a new {game.title} room with zero servers. You enter alone by default—invite up to 9 friends over WiFi or Hotspot, or start solo immediately.
            </p>
            <div className="rounded-lg border border-white/10 bg-[#0B1120] p-3 text-xs text-slate-400">
              <span className="font-semibold text-slate-200">Controls: </span>
              {game.controlsSummary}
            </div>
          </div>

          <button
            type="button"
            onClick={onCreateRoom}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            <Play className="h-4 w-4" />
            Create {game.title} Room
          </button>
        </div>

        {/* Card 2: Join Room (Code or WiFi/Hotspot QR) */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131C31] p-6 space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold text-white">
                Join Room
              </h2>
              <div className="flex items-center gap-1 rounded-lg bg-[#0B1120] p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setJoinTab('code')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    joinTab === 'code'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Radio className="h-3 w-3" />
                  Room Code
                </button>
                <button
                  type="button"
                  onClick={() => setJoinTab('wifi')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    joinTab === 'wifi'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Wifi className="h-3 w-3" />
                  WiFi / QR
                </button>
              </div>
            </div>

            {joinTab === 'code' ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-400">
                  Enter the 4-digit Room Code to join immediately (for tabs on this device or auto-discovered rooms).
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => updateCodeInput(e.target.value)}
                    placeholder="4-digit code (e.g. 4829)"
                    className="w-full rounded-lg border border-white/10 bg-[#0B1120] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleJoinCode(codeInput)}
                    disabled={!codeInput.trim() || busy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 hover:text-slate-950 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                  >
                    {busy ? 'Joining...' : 'Join'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {matchingRooms.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-medium text-slate-400">
                      Open Rooms Detected
                    </p>
                    {matchingRooms.map((r) => (
                      <div
                        key={r.roomCode}
                        className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1120] px-3 py-2"
                      >
                        <div className="text-xs">
                          <span className="font-mono font-bold text-amber-400">
                            {r.roomCode}
                          </span>
                          <span className="text-slate-400">
                            {' '}· {r.hostName} · {r.playerCount}/{r.maxPlayers}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleJoinCode(r.roomCode)}
                          className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
                        >
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : !answerReady ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Scan or paste the Host&apos;s WiFi / Hotspot QR Invite to pair two phones or laptops directly without a server.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={offerInput}
                    onChange={(e) => setOfferInput(e.target.value)}
                    placeholder="Paste LP1:... host invite"
                    className="w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Scan
                  </button>
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePublicStun}
                    onChange={(e) => setUsePublicStun(e.target.checked)}
                    className="rounded border-white/20 bg-[#0B1120] text-amber-500"
                  />
                  Use STUN fallback (match Host setting)
                </label>
                <button
                  type="button"
                  onClick={() => handleJoinWifiOffer(offerInput)}
                  disabled={!offerInput.trim() || busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-500 hover:text-slate-950 disabled:opacity-40 transition-colors"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {busy ? 'Generating Answer...' : 'Create Return Answer'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-emerald-300">
                  Show this Answer QR to {answerReady.hostName} (Room {answerReady.roomCode})
                </p>
                <QrCodeDisplay
                  value={answerReady.answerToken}
                  label="Your Guest Answer"
                />
                <button
                  type="button"
                  onClick={() => {
                    controller.disconnect();
                    setAnswerReady(null);
                  }}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Cancel Pairing
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {scannerOpen && (
        <QrScannerModal
          title="Scan Host Invite QR"
          onScan={(token) => {
            setScannerOpen(false);
            setOfferInput(token);
            handleJoinWifiOffer(token);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
