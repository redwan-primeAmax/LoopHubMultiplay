'use client';

import React, { useState } from 'react';
import { Camera, Link2, Radio, Wifi, ArrowRight } from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { DiscoveredLocalRoom } from '@/lib/p2p/types';
import { QrCodeDisplay, QrScannerModal } from './QrPairWidgets';

interface JoinRoomPanelProps {
  controller: LocalMultiplayerController;
  discoveredRooms: DiscoveredLocalRoom[];
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  initialRoomCode?: string;
  onJoined: () => void;
}

export default function JoinRoomPanel({
  controller,
  discoveredRooms,
  playerName,
  onPlayerNameChange,
  initialRoomCode = '',
  onJoined,
}: JoinRoomPanelProps) {
  const [mode, setMode] = useState<'wifi' | 'local'>(initialRoomCode ? 'local' : 'wifi');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);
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

  const handleJoinLocalCode = async (codeToJoin: string) => {
    setError(null);
    setBusy(true);
    try {
      await controller.joinBroadcastRoom(codeToJoin, playerName);
      onJoined();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join local room.');
    } finally {
      setBusy(false);
    }
  };

  const handleProcessOffer = async (rawToken: string) => {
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

      // Automatically resolve & enter lobby once Host scans/pastes our Answer
      await session.waitForConnection();
      onJoined();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse Host invite.');
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-white/10 bg-[#131C31] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Join a Local Room
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Pair directly with a Host over WiFi / Hotspot QR code, or join an open browser tab via Room Code.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1 rounded-lg bg-[#0B1120] p-1 border border-white/10">
          <button
            type="button"
            onClick={() => setMode('wifi')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'wifi'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            WiFi / Hotspot P2P
          </button>
          <button
            type="button"
            onClick={() => setMode('local')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'local'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Same-Device Tab
          </button>
        </div>
      </div>

      {/* Player Callsign Input */}
      <div className="mt-5 max-w-sm space-y-1.5">
        <label htmlFor="join-player-name" className="block text-xs font-medium text-slate-300">
          Your Racer Name
        </label>
        <input
          id="join-player-name"
          type="text"
          maxLength={18}
          value={playerName}
          onChange={(e) => onPlayerNameChange(e.target.value)}
          placeholder="Enter your name"
          className="w-full rounded-lg border border-white/10 bg-[#0B1120] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
        />
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {mode === 'wifi' ? (
        <div className="mt-5">
          {!answerReady ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-3">
                <p className="text-sm font-semibold text-white">
                  1. Scan or Paste Host Invite
                </p>
                <p className="text-xs leading-relaxed text-slate-400">
                  Ask the Host to click &ldquo;Generate WiFi / Hotspot Invite QR&rdquo; on their screen, then scan it or paste the <span className="font-mono text-slate-300">LP1:...</span> token here.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={offerInput}
                    onChange={(e) => setOfferInput(e.target.value)}
                    placeholder="Paste LP1:... host invite code"
                    className="w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Scan QR
                  </button>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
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
                  onClick={() => handleProcessOffer(offerInput)}
                  disabled={!offerInput.trim() || busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {busy ? 'Generating Answer...' : 'Create Return Answer'}
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B1120] p-4 text-xs leading-relaxed text-slate-300">
                <p className="font-semibold text-white">Zero-Server Guarantee</p>
                <p className="mt-1.5 text-slate-400">
                  No cloud relay or game server is used. Once you exchange the QR codes, your device connects directly to the Host over your local WiFi or mobile hotspot IP via WebRTC DataChannel.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
              <div className="space-y-3">
                <p className="text-sm font-semibold text-emerald-300">
                  2. Show this Answer QR to {answerReady.hostName} (Room {answerReady.roomCode})
                </p>
                <p className="text-xs leading-relaxed text-slate-400">
                  Have the Host scan this QR code (or copy & paste the token) on their screen. You will enter the lobby automatically once linked.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    controller.disconnect();
                    setAnswerReady(null);
                  }}
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5 transition-colors"
                >
                  Cancel Pairing
                </button>
              </div>

              <QrCodeDisplay
                value={answerReady.answerToken}
                label="Your Guest Answer Token"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-white">
              Enter Room Code
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value)}
                placeholder="4-digit code (e.g. 4829)"
                className="w-full rounded-lg border border-white/10 bg-[#0B1120] px-3.5 py-2 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              <button
                type="button"
                onClick={() => handleJoinLocalCode(roomCodeInput)}
                disabled={!roomCodeInput.trim() || busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                {busy ? 'Joining...' : 'Join Room'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold text-white">
              Discovered Rooms on This Browser
            </p>
            {discoveredRooms.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/10 bg-[#0B1120]/50 p-4 text-xs text-slate-400">
                No active rooms detected yet. Host a room in another tab to see it appear here automatically.
              </div>
            ) : (
              <div className="space-y-2">
                {discoveredRooms.map((r) => (
                  <div
                    key={r.roomCode}
                    className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1120] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        Room <span className="font-mono text-amber-400">{r.roomCode}</span>
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        Host: {r.hostName} · {r.playerCount}/{r.maxPlayers} Players
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinLocalCode(r.roomCode)}
                      disabled={busy}
                      className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
                    >
                      Join
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {scannerOpen && (
        <QrScannerModal
          title="Scan Host Invite QR"
          onScan={(token) => {
            setScannerOpen(false);
            setOfferInput(token);
            handleProcessOffer(token);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </section>
  );
}
