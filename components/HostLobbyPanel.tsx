'use client';

import React, { useEffect, useState } from 'react';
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
  Globe,
  HelpCircle,
  Lock,
  LogOut,
  Play,
  Plus,
  QrCode,
  Ruler,
  Scale,
  Trash2,
  UserCog,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { MAX_PLAYERS, RoomState } from '@/lib/p2p/types';
import { inspectSdpCandidates } from '@/lib/p2p/sdpCodec';
import { GAME_REGISTRY, GameDefinition, getGameById } from '@/games/registry';
import {
  createNewWorld,
  deleteSavedWorld,
  listSavedWorlds,
  SavedOpenWorld,
} from '@/lib/storage/worldDb';
import { QrCodeDisplay, QrScannerModal } from './QrPairWidgets';
import { GameSquircleIcon } from './GameRoomGate';
import { withBasePath } from '@/lib/basePath';

interface HostLobbyPanelProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  onStartGame: () => void;
  onRejoinMatch?: () => void;
  onEditCharacter?: () => void;
  onLeaveRoom: () => void;
}

export default function HostLobbyPanel({
  controller,
  room,
  localPlayerId,
  isHost,
  onStartGame,
  onRejoinMatch,
  onEditCharacter,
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
  const [infoGame, setInfoGame] = useState<GameDefinition | null>(null);
  const [savedWorlds, setSavedWorlds] = useState<SavedOpenWorld[]>([]);
  const [newWorldName, setNewWorldName] = useState('');
  const [newWorldTheme, setNewWorldTheme] = useState<'day' | 'sunset' | 'night'>('day');
  const [requestToast, setRequestToast] = useState<string | null>(null);

  const selectedGame = getGameById(room.gameId);
  const playableGames = GAME_REGISTRY.filter((g) => g.status === 'playable');

  const localPlayer = room.players.find((p) => p.id === localPlayerId);
  const humanGuests = room.players.filter((p) => p.kind !== 'host' && p.kind !== 'bot');
  const readyGuestsCount = humanGuests.filter((p) => p.ready).length;
  const allGuestsReady = humanGuests.every((p) => p.ready);
  const myReady = Boolean(localPlayer?.ready);
  const roomMode = room.roomMode || 'democratic';
  const raceDistance = room.settings?.subwayRaceDistance || 1500;
  const pendingRequests = room.pendingRequests || [];
  const startProposal = room.startProposal || null;

  useEffect(() => {
    if (room.gameId !== 'open-world') return;
    let active = true;
    void listSavedWorlds().then((list) => {
      if (!active) return;
      setSavedWorlds(list);
      if (isHost && list.length > 0 && !room.settings?.openWorldId) {
        controller.updateRoomSettings({
          openWorldId: list[0].id,
          openWorldName: list[0].name,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [room.gameId, isHost, room.settings?.openWorldId, controller]);

  const handleCreateWorld = async () => {
    const created = await createNewWorld(
      newWorldName.trim() || `Dhaka World ${savedWorlds.length + 1}`,
      newWorldTheme
    );
    setNewWorldName('');
    const list = await listSavedWorlds();
    setSavedWorlds(list);
    if (isHost) {
      controller.updateRoomSettings({
        openWorldId: created.id,
        openWorldName: created.name,
      });
    }
  };

  const handleDeleteWorld = async (id: string) => {
    await deleteSavedWorld(id);
    const list = await listSavedWorlds();
    setSavedWorlds(list);
    if (isHost && room.settings?.openWorldId === id) {
      controller.updateRoomSettings({
        openWorldId: list[0]?.id,
        openWorldName: list[0]?.name,
      });
    }
  };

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
    <div className="mx-auto w-full max-w-5xl min-w-0 space-y-5 sm:space-y-6">
      {/* Room Header Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#131C31] p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1 font-medium text-amber-400">
              {isHost ? <Crown className="h-3.5 w-3.5 shrink-0" /> : null}
              <span className="truncate max-w-[160px]">
                {isHost ? 'You are Host' : `Host: ${room.hostName}`}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {room.players.length}/{MAX_PLAYERS} Players
            </span>
            <span aria-hidden="true">·</span>
            {room.wifiStatus === 'ready' ? (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Wifi className="h-3.5 w-3.5 shrink-0" />
                WiFi Code Active
              </span>
            ) : room.wifiStatus === 'connecting' ? (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Wifi className="h-3.5 w-3.5 shrink-0" />
                Activating WiFi...
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-400">
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                Local / Offline QR
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
              Room{' '}
              <span className="font-mono text-amber-400 tabular-nums">{room.roomCode}</span>
            </h2>
            <button
              type="button"
              onClick={copyRoomCode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B1120] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedCode ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedCode ? 'Copied' : 'Copy Code'}
            </button>

            {/* Room Mode Switcher / Indicator (Democratic vs Self) */}
            {isHost ? (
              <div className="inline-flex items-center rounded-lg border border-white/15 bg-[#0B1120] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => controller.setRoomMode('democratic')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition-colors ${
                    roomMode === 'democratic'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Scale className="h-3 w-3" />
                  Democratic
                </button>
                <button
                  type="button"
                  onClick={() => controller.setRoomMode('self')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition-colors ${
                    roomMode === 'self'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Lock className="h-3 w-3" />
                  Self
                </button>
              </div>
            ) : (
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                  roomMode === 'democratic'
                    ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-400/35 bg-amber-500/15 text-amber-300'
                }`}
              >
                {roomMode === 'democratic' ? (
                  <>
                    <Scale className="h-3 w-3" />
                    Democratic
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" />
                    Self (Host Only)
                  </>
                )}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onEditCharacter && (
            <button
              type="button"
              data-testid="lobby-edit-character-btn"
              onClick={onEditCharacter}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
            >
              <UserCog className="h-3.5 w-3.5" />
              Edit Your Character
            </button>
          )}
          {isHost && (
            <a
              href={withBasePath(`/?room=${room.roomCode}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open 2nd Tab
            </a>
          )}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave
          </button>

          {room.phase === 'PLAYING' && onRejoinMatch ? (
            <button
              type="button"
              onClick={onRejoinMatch}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              Rejoin Live Match
            </button>
          ) : isHost ? (
            <button
              type="button"
              onClick={onStartGame}
              disabled={roomMode === 'self' ? false : !allGuestsReady && humanGuests.length > 0 && false}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              {roomMode === 'democratic' && humanGuests.length > 0
                ? 'Propose Start'
                : 'Start Game'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => controller.setLocalReady(!myReady)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                myReady
                  ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {myReady ? 'Ready (Cancel)' : 'Ready'}
            </button>
          )}
        </div>
      </div>

      {/* Host Pending Democratic Requests Queue */}
      {isHost && roomMode === 'democratic' && pendingRequests.length > 0 && (
        <div className="rounded-2xl border border-sky-400/35 bg-sky-500/10 p-3.5 space-y-2">
          <p className="text-xs font-bold text-sky-300">
            Player Requests ({pendingRequests.length})
          </p>
          <div className="space-y-1.5">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B1120]/90 px-3 py-2 text-xs"
              >
                <span className="text-slate-200">
                  <strong className="text-white">{req.fromName}</strong>: {req.label}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => controller.resolveDemocraticRequest(req.id, true)}
                    className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => controller.resolveDemocraticRequest(req.id, false)}
                    className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-rose-500/20 hover:text-rose-200"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {requestToast && (
        <div className="rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-xs text-sky-200">
          {requestToast}
        </div>
      )}

      {/* Step 2 Inside Room: Compact App-Icon Game Picker with Corner ? Details Modal */}
      <section className="rounded-2xl border border-white/10 bg-[#131C31] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg sm:text-xl font-bold text-white">
              {isHost ? 'Choose a Game' : 'Game Selected by Host'}
            </h3>
            <p className="text-xs text-slate-400">
              {isHost
                ? 'Tap a game icon to select it. Tap (?) on any game to view controls & rules.'
                : `Host ${room.hostName} selects the game. Tap (?) to read details, then Tap Ready.`}
            </p>
          </div>
          <span className="text-xs font-medium text-amber-400 break-words">
            Active: {selectedGame.title}
          </span>
        </div>

        {/* Compact Icon Grid — Icon + Short Name + Top-Right (?) Info Button */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {playableGames.map((g) => {
            const isSelected = room.gameId === g.id;
            return (
              <div
                key={g.id}
                className={`relative flex flex-col items-center rounded-2xl border p-3.5 text-center transition-all ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500/12 shadow-lg shadow-amber-500/10'
                    : 'border-white/10 bg-[#0B1120] hover:border-white/25'
                }`}
              >
                {/* Corner (?) Info Trigger */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setInfoGame(g);
                  }}
                  aria-label={`Details for ${g.title}`}
                  title="Game Details"
                  className="absolute top-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 hover:border-amber-400/50 hover:bg-amber-500/15 hover:text-amber-300 transition-colors"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>

                {/* Selectable Tile Body (Host selects; Guest can request in Democratic mode) */}
                <button
                  type="button"
                  disabled={!isHost && roomMode !== 'democratic'}
                  onClick={() => {
                    if (isHost) {
                      controller.selectGame(g.id);
                    } else if (roomMode === 'democratic' && room.gameId !== g.id) {
                      controller.sendDemocraticRequest('game_select', `Switch to ${g.title}`, {
                        gameId: g.id,
                      });
                      setRequestToast(`Requested ${g.title} from Host`);
                      window.setTimeout(() => setRequestToast(null), 2400);
                    }
                  }}
                  className={`flex w-full flex-col items-center gap-2.5 pt-1 focus:outline-none ${
                    isHost || roomMode === 'democratic' ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <GameSquircleIcon game={g} size="md" />
                  <div className="space-y-0.5 px-1">
                    <p className="font-display text-sm font-bold leading-snug text-white line-clamp-2">
                      {g.title}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {isSelected ? (
                        <span className="font-semibold text-amber-400">Selected</span>
                      ) : !isHost && roomMode === 'democratic' ? (
                        <span className="text-sky-300">Tap to Request</span>
                      ) : (
                        g.category
                      )}
                    </p>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* Subway Dash Race Distance Selector */}
        {room.gameId === 'subway-dash' && (
          <div className="rounded-xl border border-amber-400/25 bg-[#0B1120] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Ruler className="h-3.5 w-3.5" />
                Race Mode Distance
              </span>
              <span className="font-mono text-xs font-bold text-white tabular-nums">
                {raceDistance}m
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[500, 1000, 1500, 2000, 3000].map((dist) => (
                <button
                  key={dist}
                  type="button"
                  disabled={!isHost && roomMode !== 'democratic'}
                  onClick={() => {
                    if (isHost) {
                      controller.updateRoomSettings({ subwayRaceDistance: dist });
                    } else if (roomMode === 'democratic') {
                      controller.sendDemocraticRequest('settings', `Race Distance ${dist}m`, {
                        settings: { subwayRaceDistance: dist },
                      });
                      setRequestToast(`Requested ${dist}m race distance`);
                      window.setTimeout(() => setRequestToast(null), 2400);
                    }
                  }}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                    raceDistance === dist
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {dist}m
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              1st, 2nd &amp; 3rd place are ranked by the average of finish speed and collected coins.
            </p>
          </div>
        )}

        {/* Bangladesh Bikes Driving 3D — Individual IndexedDB World Creator & Selector */}
        {room.gameId === 'open-world' && (
          <div className="rounded-xl border border-emerald-400/25 bg-[#0B1120] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <Globe className="h-3.5 w-3.5" />
                Saved Worlds (IndexedDB)
              </span>
              <span className="text-[11px] text-slate-400">
                {room.settings?.openWorldName || 'Default Dhaka City'}
              </span>
            </div>

            {isHost && (
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  maxLength={28}
                  value={newWorldName}
                  onChange={(e) => setNewWorldName(e.target.value)}
                  placeholder="New World name (e.g. Gulshan Stunt)"
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#131C31] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <select
                  value={newWorldTheme}
                  onChange={(e) =>
                    setNewWorldTheme(e.target.value as 'day' | 'sunset' | 'night')
                  }
                  className="rounded-lg border border-white/15 bg-[#131C31] px-2.5 py-1.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
                >
                  <option value="day">Day</option>
                  <option value="sunset">Sunset</option>
                  <option value="night">Night</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleCreateWorld()}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create World
                </button>
              </div>
            )}

            {savedWorlds.length > 0 && (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {savedWorlds.map((w) => {
                  const active = room.settings?.openWorldId === w.id;
                  return (
                    <div
                      key={w.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/15 text-white'
                          : 'border-white/10 bg-[#131C31]/70 text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!isHost}
                        onClick={() =>
                          controller.updateRoomSettings({
                            openWorldId: w.id,
                            openWorldName: w.name,
                          })
                        }
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate font-semibold">{w.name}</p>
                        <p className="text-[10px] text-slate-400 capitalize">
                          {w.timeMode} · {w.props.length + w.dynamicRamps.length} props
                        </p>
                      </button>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteWorld(w.id)}
                          aria-label={`Delete ${w.name}`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Guest Ready Action Strip */}
        {!isHost && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B1120] px-4 py-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-white">
                {myReady ? 'You are Ready' : 'Tap Ready when set'}
              </p>
              <p className="text-xs text-slate-400">
                {myReady
                  ? `Waiting for ${room.hostName} to start ${selectedGame.title}.`
                  : `Host selected ${selectedGame.title}. Press Ready so Host can start.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => controller.setLocalReady(!myReady)}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                myReady
                  ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {myReady ? 'Ready ✓ (Cancel)' : 'Tap Ready'}
            </button>
          </div>
        )}
      </section>

      {/* Game Details Info Modal (Opened via corner ? button) */}
      {infoGame && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setInfoGame(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#131C31] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <GameSquircleIcon game={infoGame} size="md" />
                <div>
                  <h4 className="font-display text-xl font-bold text-white">
                    {infoGame.title}
                  </h4>
                  <p className="text-xs text-slate-400 tabular-nums">
                    {infoGame.category} · {infoGame.minPlayers}–{infoGame.maxPlayers} Players ·{' '}
                    {infoGame.avgDuration}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInfoGame(null)}
                aria-label="Close game details"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">{infoGame.tagline}</p>

            <div className="rounded-xl border border-white/10 bg-[#0B1120] p-3 space-y-1">
              <p className="text-[11px] font-semibold text-amber-400">Controls</p>
              <p className="text-xs leading-relaxed text-slate-300">{infoGame.controlsSummary}</p>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-300">Features &amp; Rules</p>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
                {infoGame.rules.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {isHost && room.gameId !== infoGame.id && (
                <button
                  type="button"
                  onClick={() => {
                    controller.selectGame(infoGame.id);
                    setInfoGame(null);
                  }}
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  Select Game
                </button>
              )}
              <button
                type="button"
                onClick={() => setInfoGame(null)}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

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

      {/* Democratic Start Confirmation Popup (Guests vote Accept / Decline; Host sees live status) */}
      {startProposal && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-emerald-400/40 bg-[#131C31] p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5">
              <Scale className="h-5 w-5 text-emerald-400" />
              <h3 className="font-display text-lg font-bold text-white">
                {isHost ? 'Waiting for Confirmation' : 'Start Game Confirmation'}
              </h3>
            </div>
            <p className="text-xs text-slate-300">
              {isHost
                ? `Democratic mode: waiting for guests to accept starting ${getGameById(startProposal.gameId).title}.`
                : `Host ${room.hostName} wants to start ${getGameById(startProposal.gameId).title}. Do you accept?`}
            </p>
            <div className="space-y-1.5">
              {room.players
                .filter((p) => p.kind !== 'bot')
                .map((p) => {
                  const v = startProposal.votes[p.id] || 'pending';
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1120] px-3 py-1.5 text-xs"
                    >
                      <span className="text-white font-medium">{p.name}</span>
                      <span
                        className={`font-bold ${
                          v === 'accepted'
                            ? 'text-emerald-400'
                            : v === 'declined'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }`}
                      >
                        {v === 'accepted' ? 'Accepted' : v === 'declined' ? 'Declined' : 'Waiting...'}
                      </span>
                    </div>
                  );
                })}
            </div>
            {isHost ? (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => controller.cancelStartProposal()}
                  className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs text-slate-300 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => controller.startGame(startProposal.seed)}
                  className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Start Now
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => controller.voteStartProposal(startProposal.proposalId, false)}
                  className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={() => controller.voteStartProposal(startProposal.proposalId, true)}
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  Accept
                </button>
              </div>
            )}
          </div>
        </div>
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
