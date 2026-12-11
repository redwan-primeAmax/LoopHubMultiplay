'use client';

import React, { useState } from 'react';
import {
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  LogOut,
  Play,
  QrCode,
  Trash2,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { MAX_PLAYERS, RoomState } from '@/lib/p2p/types';
import { inspectSdpCandidates } from '@/lib/p2p/sdpCodec';
import { GAME_REGISTRY, getGameById } from '@/games/registry';
import { QrCodeDisplay, QrScannerModal } from './QrPairWidgets';
import { GameSquircleIcon } from './GameRoomGate';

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
  const [copiedCode, setCopiedCode] = useState(false);
  const [showOfflineQr, setShowOfflineQr] = useState(false);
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

  const localPlayer = room.players.find((p) => p.id === localPlayerId);
  const humanGuests = room.players.filter((p) => p.kind !== 'host' && p.kind !== 'bot');
  const readyGuestsCount = humanGuests.filter((p) => p.ready).length;
  const allGuestsReady = humanGuests.every((p) => p.ready);
  const myReady = Boolean(localPlayer?.ready);

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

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
      setPairSuccess(`Connected ${added.name} (P${added.slot}) over Offline QR.`);
      setInviteState(null);
      setAnswerInput('');
    } catch (err) {
      setPairError(err instanceof Error ? err.message : 'Failed to connect peer');
    } finally {
      setPairingBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Room Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#131C31] p-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1 font-medium text-amber-400">
              {isHost ? <Crown className="h-3.5 w-3.5" /> : null}
              {isHost ? 'You are Host' : `Host: ${room.hostName}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {room.players.length}/{MAX_PLAYERS} Players
            </span>
            <span aria-hidden="true">·</span>
            {room.wifiStatus === 'ready' ? (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Wifi className="h-3.5 w-3.5" />
                WiFi Room Code Active
              </span>
            ) : room.wifiStatus === 'connecting' ? (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Wifi className="h-3.5 w-3.5" />
                Activating WiFi Code...
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-400">
                <WifiOff className="h-3.5 w-3.5" />
                Local Tab / Offline QR
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-3xl font-bold tracking-wide text-white">
              Room{' '}
              <span className="font-mono text-amber-400 tabular-nums">{room.roomCode}</span>
            </h2>
            <button
              type="button"
              onClick={copyRoomCode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedCode ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedCode ? 'Copied' : 'Copy Code'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isHost && (
            <a
              href={`/?room=${room.roomCode}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open 2nd Tab
            </a>
          )}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave
          </button>

          {isHost ? (
            <button
              type="button"
              onClick={onStartGame}
              disabled={!allGuestsReady}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              {allGuestsReady
                ? 'Start Game'
                : `Waiting Ready (${readyGuestsCount}/${humanGuests.length})`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => controller.setLocalReady(!myReady)}
              className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                myReady
                  ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {myReady ? 'Ready (Tap to Cancel)' : 'Ready'}
            </button>
          )}
        </div>
      </div>

      {/* Step 2 Inside Room: Host Picks Game · Guests See Host Selection + Ready Control */}
      <section className="rounded-2xl border border-white/10 bg-[#131C31] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              {isHost ? 'Select Game' : 'Game Selected by Host'}
            </h3>
            <p className="text-xs text-slate-400">
              {isHost
                ? 'Choose any game below. All joined players see your choice live and start together when you press Start Game.'
                : `Only ${room.hostName} (Host) can choose the game. Tap Ready below when you are set.`}
            </p>
          </div>
          <span className="text-xs font-medium text-amber-400 whitespace-nowrap">
            Active: {selectedGame.title}
          </span>
        </div>

        {isHost ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {playableGames.map((g) => {
              const isSelected = room.gameId === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => controller.selectGame(g.id)}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-white/10 bg-[#0B1120] hover:border-white/25'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <GameSquircleIcon game={g} size="sm" />
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          isSelected ? 'text-amber-400' : 'text-slate-500'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            Selected
                          </>
                        ) : (
                          'Select'
                        )}
                      </span>
                    </div>
                    <div>
                      <p className="font-display text-lg font-bold text-white">{g.title}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {g.category} · {g.minPlayers}–{g.maxPlayers} Players
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {g.tagline}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 border-t border-white/10 pt-2 text-[11px] text-slate-400">
                    {g.controlsSummary}
                  </p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-stretch">
            <div className="flex items-start gap-4 rounded-xl border border-white/10 bg-[#0B1120] p-4 md:col-span-8">
              <GameSquircleIcon game={selectedGame} size="lg" />
              <div className="space-y-1.5">
                <p className="font-display text-2xl font-bold text-white">
                  {selectedGame.title}
                </p>
                <p className="text-xs text-slate-400">
                  {selectedGame.category} · {selectedGame.minPlayers}–{selectedGame.maxPlayers}{' '}
                  Players · {selectedGame.avgDuration}
                </p>
                <p className="text-xs leading-relaxed text-slate-300">{selectedGame.tagline}</p>
                <p className="pt-1 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-200">Controls: </span>
                  {selectedGame.controlsSummary}
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0B1120] p-4 md:col-span-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  {myReady ? 'You are Ready' : 'Are you Ready?'}
                </p>
                <p className="text-xs text-slate-400">
                  {myReady
                    ? `Waiting for ${room.hostName} to click Start Game.`
                    : 'Press Ready so the Host can start the game.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => controller.setLocalReady(!myReady)}
                className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                  myReady
                    ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                {myReady ? 'Ready ✓ (Cancel)' : 'Tap Ready'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Players List & Ready Status */}
      <section className="rounded-2xl border border-white/10 bg-[#131C31] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              Players in Room ({room.players.length}/{MAX_PLAYERS})
            </h3>
            <p className="text-xs text-slate-400">
              {humanGuests.length === 0
                ? 'Share Room Code ' + room.roomCode + ' with friends on WiFi/Hotspot, or start solo.'
                : allGuestsReady
                ? 'All players are Ready — Host can start the game now.'
                : `${readyGuestsCount} of ${humanGuests.length} guests ready.`}
            </p>
          </div>
          {isHost && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => controller.addBot()}
                disabled={room.players.length >= MAX_PLAYERS}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <Bot className="h-3.5 w-3.5" />
                + Add Bot
              </button>
              {room.players.some((p) => p.kind === 'bot') && (
                <button
                  type="button"
                  onClick={() => controller.clearBots()}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-300 transition-colors whitespace-nowrap shrink-0"
                >
                  Clear Bots
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {room.players.map((player) => {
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
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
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

                <div className="flex items-center gap-2 shrink-0">
                  {player.kind === 'host' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">
                      <Crown className="h-3.5 w-3.5" />
                      Host
                    </span>
                  ) : player.ready ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ready
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                      <Clock className="h-3.5 w-3.5" />
                      Not Ready
                    </span>
                  )}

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
              </div>
            );
          })}

          {room.players.length < MAX_PLAYERS && (
            <div className="flex items-center justify-between rounded-xl border border-dashed border-white/10 bg-[#0B1120]/40 px-3.5 py-2.5 text-xs text-slate-500">
              <span>
                +{MAX_PLAYERS - room.players.length} open{' '}
                {MAX_PLAYERS - room.players.length === 1 ? 'slot' : 'slots'}
              </span>
              <span className="font-mono text-slate-400">Code: {room.roomCode}</span>
            </div>
          )}
        </div>
      </section>

      {/* Collapsible Offline Hotspot QR Pairing (Host only — fallback when zero internet) */}
      {isHost && (
        <section className="rounded-2xl border border-white/10 bg-[#131C31] p-5">
          <button
            type="button"
            onClick={() => setShowOfflineQr((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-2.5">
              <QrCode className="h-4 w-4 text-amber-400" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Offline Hotspot QR Pairing (No Internet Fallback)
                </p>
                <p className="text-xs text-slate-400">
                  Friends on WiFi can join directly with Room Code {room.roomCode}. Use QR only if your mobile hotspot has zero internet access.
                </p>
              </div>
            </div>
            {showOfflineQr ? (
              <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
            )}
          </button>

          {showOfflineQr && (
            <div className="mt-4 space-y-4 border-t border-white/10 pt-4">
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
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={usePublicStun}
                      onChange={(e) => setUsePublicStun(e.target.checked)}
                      className="rounded border-white/20 bg-[#0B1120] text-amber-500"
                    />
                    Include STUN fallback
                  </label>

                  <button
                    type="button"
                    onClick={handleGenerateInvite}
                    disabled={pairingBusy || room.players.length >= MAX_PLAYERS}
                    className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40 transition-colors"
                  >
                    <UserPlus className="h-4 w-4 text-amber-400" />
                    {pairingBusy ? 'Preparing Offer...' : 'Generate Offline QR'}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-amber-400">
                        Step 1 · Guest scans Invite QR
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {inviteState.hostCandidates} ICE
                      </span>
                    </div>
                    <QrCodeDisplay value={inviteState.offerToken} label="Host Offer Token" />
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs font-medium text-white">
                      Step 2 · Scan or paste Guest Answer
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
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 whitespace-nowrap shrink-0"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Scan
                      </button>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setInviteState(null)}
                        className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAcceptAnswer(answerInput)}
                        disabled={!answerInput.trim() || pairingBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {pairingBusy ? 'Linking...' : 'Connect Guest'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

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
