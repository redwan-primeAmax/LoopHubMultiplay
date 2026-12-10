'use client';

import React, { useState } from 'react';
import {
  Bot,
  Camera,
  ExternalLink,
  Play,
  QrCode,
  Trash2,
  UserPlus,
  Wifi,
  LogOut,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { MAX_PLAYERS, RoomState } from '@/lib/p2p/types';
import { inspectSdpCandidates } from '@/lib/p2p/sdpCodec';
import { GAME_REGISTRY, getGameById } from '@/games/registry';
import { QrCodeDisplay, QrScannerModal } from './QrPairWidgets';

interface HostLobbyPanelProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export default function HostLobbyPanel({
  controller,
  room,
  localPlayerId,
  isHost,
  onStartGame,
  onLeaveRoom,
}: HostLobbyPanelProps) {
  const [inviteState, setInviteState] = useState<{
    inviteId: string;
    offerToken: string;
    hostCandidates: number;
  } | null>(null);
  const [answerInput, setAnswerInput] = useState('');
  const [usePublicStun, setUsePublicStun] = useState(false);
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);
  const [pairSuccess, setPairSuccess] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const selectedGame = getGameById(room.gameId);
  const playableGames = GAME_REGISTRY.filter((g) => g.status === 'playable');

  const handleGenerateInvite = async () => {
    setPairError(null);
    setPairSuccess(null);
    setPairingBusy(true);
    try {
      const invite = await controller.createWebRtcInvite({ usePublicStun });
      const summary = inspectSdpCandidates(invite.sdp);
      setInviteState({
        inviteId: invite.inviteId,
        offerToken: invite.offerToken,
        hostCandidates: summary.hostCount,
      });
      setAnswerInput('');
    } catch (err) {
      setPairError(err instanceof Error ? err.message : 'Could not create invite');
    } finally {
      setPairingBusy(false);
    }
  };

  const handleAcceptAnswer = async (token: string) => {
    if (!inviteState) return;
    setPairError(null);
    setPairSuccess(null);
    setPairingBusy(true);
    try {
      const added = await controller.acceptWebRtcAnswer(inviteState.inviteId, token);
      setPairSuccess(`Connected ${added.name} (P${added.slot}) over WiFi / Hotspot P2P.`);
      setInviteState(null);
      setAnswerInput('');
    } catch (err) {
      setPairError(err instanceof Error ? err.message : 'Failed to connect peer');
    } finally {
      setPairingBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Room Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#131C31] p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>{isHost ? 'Hosting Room' : 'Joined Room'}</span>
            <span aria-hidden="true">·</span>
            <span>Game: {selectedGame.title}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {room.players.length}/{MAX_PLAYERS} Players
            </span>
          </div>
          <div className="flex items-center gap-4">
            <h2 className="font-display text-3xl font-bold tracking-wide text-white">
              Room <span className="font-mono text-amber-400 tabular-nums">{room.roomCode}</span>
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isHost && (
            <a
              href={`/?room=${room.roomCode}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open 2nd Tab
            </a>
          )}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave Room
          </button>
          {isHost && (
            <button
              type="button"
              onClick={onStartGame}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              Start Game
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Lobby Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 10-Player Roster & Bot Controls */}
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#131C31] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h3 className="text-base font-semibold text-white">
                Player Lineup (1–10 Slots)
              </h3>
              <p className="text-xs text-slate-400">
                Each racer gets an assigned track lane and jersey color.
              </p>
            </div>
            {isHost && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => controller.addBot()}
                  disabled={room.players.length >= MAX_PLAYERS}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Bot className="h-3.5 w-3.5" />
                  Add Bot
                </button>
                <button
                  type="button"
                  onClick={() => controller.fillWithBots(MAX_PLAYERS)}
                  disabled={room.players.length >= MAX_PLAYERS}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  Fill to 10
                </button>
                {room.players.some((p) => p.kind === 'bot') && (
                  <button
                    type="button"
                    onClick={() => controller.clearBots()}
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-rose-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    Clear Bots
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {Array.from({ length: MAX_PLAYERS }, (_, i) => {
              const slotNum = i + 1;
              const player = room.players.find((p) => p.slot === slotNum);

              if (!player) {
                return (
                  <div
                    key={slotNum}
                    className="flex items-center justify-between rounded-lg border border-dashed border-white/10 bg-[#0B1120]/40 px-3 py-2.5 text-xs text-slate-500"
                  >
                    <span className="font-mono">P{slotNum} · Open Slot</span>
                    <span>Waiting</span>
                  </div>
                );
              }

              const isMe = player.id === localPlayerId;
              const kindLabel =
                player.kind === 'host'
                  ? 'Host'
                  : player.kind === 'webrtc'
                  ? 'WiFi P2P'
                  : player.kind === 'broadcast'
                  ? 'Local Tab'
                  : 'Bot';

              return (
                <div
                  key={player.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${
                    isMe
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : 'border-white/10 bg-[#0B1120]/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="inline-flex h-6 min-w-[28px] items-center justify-center rounded px-1.5 font-mono text-[11px] font-bold text-slate-950 shrink-0"
                      style={{ backgroundColor: player.color }}
                    >
                      P{player.slot}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {player.name}
                        {isMe ? ' (You)' : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {kindLabel}
                        {player.kind !== 'host' && player.kind !== 'bot'
                          ? ` · ${player.pingMs}ms`
                          : ''}
                      </p>
                    </div>
                  </div>

                  {isHost && !isMe && (
                    <button
                      type="button"
                      onClick={() => controller.removePlayer(player.id)}
                      aria-label={`Remove ${player.name}`}
                      className="rounded p-1 text-slate-500 hover:bg-white/10 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Game Switcher inside Room */}
          {isHost && (
            <div className="border-t border-white/10 pt-3">
              <p className="mb-2 text-xs font-medium text-slate-400">Active Game</p>
              <div className="flex flex-wrap gap-2">
                {playableGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => controller.selectGame(g.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      room.gameId === g.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-white/10 bg-[#0B1120] text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {g.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: WiFi / Hotspot Cross-Device Pairing */}
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#131C31] p-5 lg:col-span-5">
          <div className="border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-amber-400" />
              <h3 className="text-base font-semibold text-white">
                WiFi & Hotspot Device Pairing
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {isHost
                ? 'Connect phones or laptops on the same WiFi or mobile hotspot with zero server.'
                : 'Connected to Host. Wait for Host to start the game.'}
            </p>
          </div>

          {isHost ? (
            <div className="space-y-4">
              {pairSuccess && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  {pairSuccess}
                </div>
              )}
              {pairError && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {pairError}
                </div>
              )}

              {!inviteState ? (
                <div className="space-y-3">
                  <div className="rounded-lg border border-white/10 bg-[#0B1120] p-3.5 text-xs leading-relaxed text-slate-300">
                    <p className="font-semibold text-white">How to pair another phone / laptop:</p>
                    <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-slate-400">
                      <li>Connect both devices to the same WiFi or turn on your phone Hotspot.</li>
                      <li>Generate an Invite QR below and scan it from the joining device.</li>
                      <li>Scan or paste their short Answer code back here to link directly.</li>
                    </ol>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={usePublicStun}
                      onChange={(e) => setUsePublicStun(e.target.checked)}
                      className="rounded border-white/20 bg-[#0B1120] text-amber-500"
                    />
                    Include STUN fallback (helpful on strict WiFi routers if internet is active)
                  </label>

                  <button
                    type="button"
                    onClick={handleGenerateInvite}
                    disabled={pairingBusy || room.players.length >= MAX_PLAYERS}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40 transition-colors"
                  >
                    <UserPlus className="h-4 w-4 text-amber-400" />
                    {pairingBusy ? 'Preparing Local Offer...' : 'Generate WiFi / Hotspot Invite QR'}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-amber-400">
                      Step 1 · Guest scans or copies Invite
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {inviteState.hostCandidates} local candidates
                    </span>
                  </div>

                  <QrCodeDisplay
                    value={inviteState.offerToken}
                    label="Host Offer Token"
                  />

                  <div className="space-y-2 border-t border-white/10 pt-3">
                    <p className="text-xs font-medium text-white">
                      Step 2 · Paste or scan Guest&apos;s Answer Code
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={answerInput}
                        onChange={(e) => setAnswerInput(e.target.value)}
                        placeholder="Paste LP1:... answer token"
                        className="w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => setScannerOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Scan
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setInviteState(null)}
                        className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400 hover:text-white transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAcceptAnswer(answerInput)}
                        disabled={!answerInput.trim() || pairingBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {pairingBusy ? 'Linking...' : 'Connect Guest'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 text-xs text-slate-300">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                <p className="font-semibold text-emerald-200">
                  Link Active · {selectedGame.title}
                </p>
                <p className="mt-1 text-emerald-100/80">
                  You are synced directly with {room.hostName}. The race begins automatically when the Host starts.
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#0B1120] p-3.5 text-slate-400">
                <p className="font-medium text-white">Controls</p>
                <p className="mt-1">{selectedGame.controlsSummary}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {scannerOpen && (
        <QrScannerModal
          title="Scan Guest Answer QR"
          onScan={(token) => {
            setScannerOpen(false);
            setAnswerInput(token);
            handleAcceptAnswer(token);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
