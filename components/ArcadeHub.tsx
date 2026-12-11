'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Link2,
  Play,
  QrCode,
  Radio,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { GAME_REGISTRY, getGameById } from '@/games/registry';
import SubwayDash3D from '@/games/subway-dash/SubwayDash3D';
import OpenWorld3D from '@/games/open-world/OpenWorld3D';
import BumperRing3D from '@/games/bumper-ring/BumperRing3D';
import { useLocalRoomDiscovery, useMultiplayerRoom } from '@/lib/p2p/useMultiplayerRoom';
import { GameSquircleIcon } from './GameRoomGate';
import HostLobbyPanel from './HostLobbyPanel';
import MultiplayerTestPanel from './MultiplayerTestPanel';
import { QrCodeDisplay, QrScannerModal } from './QrPairWidgets';

interface ArcadeHubProps {
  initialRoomCode?: string;
  initialGameId?: string;
}

export default function ArcadeHub({
  initialRoomCode = '',
  initialGameId = '',
}: ArcadeHubProps) {
  const {
    controller,
    localPlayerId,
    room,
    isHost,
    error,
    clearError,
    setGameHandlers,
  } = useMultiplayerRoom();
  const discoveredRooms = useLocalRoomDiscovery();

  const [playerName, setPlayerName] = useState(() =>
    initialRoomCode ? 'Player 2' : 'Player 1'
  );
  const [codeInput, setCodeInput] = useState(initialRoomCode);
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [showOfflineQr, setShowOfflineQr] = useState(false);
  const [offerInput, setOfferInput] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [answerReady, setAnswerReady] = useState<{
    answerToken: string;
    hostName: string;
    roomCode: string;
  } | null>(null);

  const [activeSeed, setActiveSeed] = useState<number>(1024);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Room-first flow: 'home' (Create/Join Room) -> 'lobby' (Host picks game, Guests tap Ready) -> 'playing'
  const [activeView, setActiveView] = useState<'home' | 'lobby' | 'playing'>('home');

  useEffect(() => {
    setGameHandlers({
      onGameStart: (_gameId, seed) => {
        setActiveSeed(seed);
        setActiveView('playing');
      },
      onReturnLobby: () => {
        setActiveView('lobby');
      },
    });
  }, [setGameHandlers]);

  const handleCreateRoom = (preferredGameId?: string) => {
    clearError();
    setJoinError(null);
    setShowDiagnostics(false);
    const startGameId = preferredGameId || (initialGameId ? getGameById(initialGameId).id : 'subway-dash');
    controller.createHostRoom(playerName || 'Host', startGameId);
    setActiveView('lobby');
  };

  const handleJoinByCode = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) {
      setJoinError('Enter the 4-digit Room Code shown on the Host device.');
      return;
    }
    clearError();
    setJoinError(null);
    setJoinBusy(true);
    try {
      await controller.joinRoomByCode(clean, playerName || 'Player');
      setShowDiagnostics(false);
      setActiveView('lobby');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleJoinOfflineQr = async (rawToken: string) => {
    if (!rawToken.trim()) return;
    clearError();
    setJoinError(null);
    setJoinBusy(true);
    try {
      const session = await controller.startWebRtcJoinWithOffer(
        rawToken,
        playerName || 'Player',
        { usePublicStun: false }
      );
      setAnswerReady({
        answerToken: session.answerToken,
        hostName: session.hostName,
        roomCode: session.roomCode,
      });
      await session.waitForConnection();
      setAnswerReady(null);
      setOfferInput('');
      setShowOfflineQr(false);
      setActiveView('lobby');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Offline QR pairing failed.');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleHostStartGame = () => {
    const nextSeed = Math.floor(1000 + Math.random() * 900_000);
    setActiveSeed(nextSeed);
    controller.startGame(nextSeed);
    setActiveView('playing');
  };

  const handleLeaveRoom = () => {
    controller.disconnect();
    setAnswerReady(null);
    setActiveView('home');
  };

  const playableGames = GAME_REGISTRY.filter((g) => g.status === 'playable');

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F8FAFC]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B1120]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-5 py-3.5">
          <button
            type="button"
            onClick={() => {
              if (activeView === 'playing') return;
              setShowDiagnostics(false);
              setActiveView(room ? 'lobby' : 'home');
            }}
            className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            LanPlay Arcade
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => {
                if (activeView === 'playing') return;
                setShowDiagnostics(false);
                setActiveView(room ? 'lobby' : 'home');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                !showDiagnostics && activeView !== 'playing'
                  ? 'text-amber-400 underline underline-offset-4'
                  : ''
              }`}
            >
              {room ? 'Room Lobby' : 'Create / Join'}
            </button>
            <a
              href="#games-catalog"
              onClick={() => {
                if (activeView === 'playing') return;
                setShowDiagnostics(false);
                if (!room) setActiveView('home');
              }}
              className="transition-colors whitespace-nowrap shrink-0 hover:text-white"
            >
              Games
            </a>
            <button
              type="button"
              onClick={() => {
                if (activeView === 'playing') return;
                setShowDiagnostics((v) => !v);
              }}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                showDiagnostics ? 'text-amber-400 underline underline-offset-4' : ''
              }`}
            >
              Network Test
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (room) {
                  setShowDiagnostics(false);
                  setActiveView(room.phase === 'PLAYING' ? 'playing' : 'lobby');
                } else {
                  handleCreateRoom();
                }
              }}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              {room ? `Room ${room.roomCode}` : 'Create Room'}
            </button>
          </div>
        </div>
      </header>

      <main
        className={
          activeView === 'playing'
            ? 'mx-auto max-w-[1440px] px-3 py-3'
            : 'mx-auto max-w-6xl px-5 py-7'
        }
      >
        {error && (
          <div className="mb-5 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {room && activeView === 'playing' ? (
            <motion.div
              key={`play-${room.gameId}-${activeSeed}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
            >
              {room.gameId === 'open-world' ? (
                <OpenWorld3D
                  key={activeSeed}
                  controller={controller}
                  room={room}
                  localPlayerId={localPlayerId}
                  isHost={isHost}
                  seed={activeSeed}
                  onExitToLobby={() => setActiveView('lobby')}
                />
              ) : room.gameId === 'bumper-ring' ? (
                <BumperRing3D
                  key={activeSeed}
                  controller={controller}
                  room={room}
                  localPlayerId={localPlayerId}
                  isHost={isHost}
                  onExitToLobby={() => setActiveView('lobby')}
                />
              ) : (
                <SubwayDash3D
                  key={activeSeed}
                  controller={controller}
                  room={room}
                  localPlayerId={localPlayerId}
                  isHost={isHost}
                  seed={activeSeed}
                  onExitToLobby={() => setActiveView('lobby')}
                />
              )}
            </motion.div>
          ) : showDiagnostics ? (
            <motion.div
              key="diagnostics"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              id="test"
            >
              <MultiplayerTestPanel />
            </motion.div>
          ) : room && activeView === 'lobby' ? (
            <motion.div
              key="lobby"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
            >
              <HostLobbyPanel
                controller={controller}
                room={room}
                localPlayerId={localPlayerId}
                isHost={isHost}
                onStartGame={handleHostStartGame}
                onLeaveRoom={handleLeaveRoom}
              />
            </motion.div>
          ) : (
            <motion.div
              key="home"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="space-y-9"
            >
              {/* Room-First Hero Header + Player Name */}
              <section className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
                <div className="space-y-1.5">
                  <h1 className="font-display text-4xl font-bold tracking-tight text-white text-balance">
                    Local WiFi &amp; Hotspot Arcade
                  </h1>
                  <p className="text-sm text-slate-400">
                    1–10 Players · Create or Join a Room First · Host Selects the Game
                  </p>
                </div>

                <div className="w-full md:w-72 space-y-1.5">
                  <label
                    htmlFor="player-name-input"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Your Player Name
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    maxLength={18}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full rounded-xl border border-white/15 bg-[#131C31] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </section>

              {joinError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  {joinError}
                </div>
              )}

              {/* Primary 2-Column Room-First Split: Create Room vs Join Room */}
              <section className="grid grid-cols-1 gap-6 md:grid-cols-2 items-stretch">
                {/* Card 1: Create Room (Host) */}
                <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131C31] p-6">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                      <Wifi className="h-4 w-4" />
                      Host a Local Room
                    </div>
                    <h2 className="font-display text-3xl font-bold text-white">Create Room</h2>
                    <p className="text-sm leading-relaxed text-slate-300">
                      Open a room and get a 4-digit Room Code for up to 10 friends on the same WiFi or mobile hotspot. Inside the lobby, you choose which game to play and start once everyone taps Ready.
                    </p>
                    <div className="space-y-2 border-t border-white/10 pt-4 text-xs text-slate-400">
                      <p>1. Create Room &amp; share your 4-digit Room Code</p>
                      <p>2. Friends join with the code and tap Ready</p>
                      <p>3. You select the game and press Start Game</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCreateRoom()}
                    className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                  >
                    <Play className="h-4 w-4" />
                    Create Room
                  </button>
                </div>

                {/* Card 2: Join Room (Guest — Direct WiFi / Hotspot Room Code) */}
                <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131C31] p-6 space-y-5">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                      <Users className="h-4 w-4" />
                      Join Friend&apos;s Room
                    </div>
                    <h2 className="font-display text-3xl font-bold text-white">Join Room</h2>
                    <p className="text-sm leading-relaxed text-slate-300">
                      Enter the Host&apos;s 4-digit Room Code to connect directly over WiFi or Hotspot. Once inside, tap Ready and wait for the Host to start.
                    </p>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleJoinByCode(codeInput);
                      }}
                      className="space-y-3 pt-1"
                    >
                      <div className="flex gap-2.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={codeInput}
                          onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                          placeholder="4-digit code (e.g. 4821)"
                          aria-label="Room Code"
                          className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-4 py-3 font-mono text-base tracking-widest text-white placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                        />
                        <button
                          type="submit"
                          disabled={joinBusy || !codeInput.trim()}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                        >
                          {joinBusy ? 'Joining...' : 'Join Room'}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </form>

                    {/* Auto-discovered rooms on same device */}
                    {discoveredRooms.length > 0 && (
                      <div className="space-y-2 border-t border-white/10 pt-3">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                          <Radio className="h-3.5 w-3.5 text-amber-400" />
                          Active Local Rooms
                        </div>
                        <div className="space-y-2">
                          {discoveredRooms.map((r) => (
                            <div
                              key={r.roomCode}
                              className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1120] px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-white">
                                  {r.hostName}&apos;s Room ·{' '}
                                  <span className="font-mono text-amber-400">{r.roomCode}</span>
                                </p>
                                <p className="text-[11px] text-slate-400 tabular-nums">
                                  {getGameById(r.gameId).title} · {r.playerCount}/{r.maxPlayers}{' '}
                                  Players
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleJoinByCode(r.roomCode)}
                                disabled={joinBusy}
                                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
                              >
                                Join
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Collapsible Offline QR Fallback (Zero Internet Hotspot) */}
                  <div className="border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => setShowOfflineQr((v) => !v)}
                      className="flex w-full items-center justify-between text-xs font-medium text-slate-400 hover:text-white"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <QrCode className="h-3.5 w-3.5" />
                        Offline Hotspot QR (No Internet)
                      </span>
                      {showOfflineQr ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {showOfflineQr && (
                      <div className="mt-3 space-y-3">
                        {!answerReady ? (
                          <>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={offerInput}
                                onChange={(e) => setOfferInput(e.target.value)}
                                placeholder="Paste LP1:... Host Offer"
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
                            <button
                              type="button"
                              onClick={() => void handleJoinOfflineQr(offerInput)}
                              disabled={joinBusy || !offerInput.trim()}
                              className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-40"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                              {joinBusy ? 'Generating Answer...' : 'Create Offline Answer QR'}
                            </button>
                          </>
                        ) : (
                          <div className="space-y-3">
                            <p className="text-xs text-emerald-300">
                              Show this Answer QR to {answerReady.hostName} to finish joining Room{' '}
                              {answerReady.roomCode}.
                            </p>
                            <QrCodeDisplay
                              value={answerReady.answerToken}
                              label="Guest Answer Token"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                controller.disconnect();
                                setAnswerReady(null);
                              }}
                              className="text-xs text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Games Included in Every Room (Preview Catalog) */}
              <section id="games-catalog" className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      Games Inside Every Room
                    </h2>
                    <p className="text-xs text-slate-400">
                      Create a room above first — then the Host chooses any of these 3D games in the lobby.
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {playableGames.length} 3D Multiplayer Games
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  {playableGames.map((game) => (
                    <div
                      key={game.id}
                      className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131C31] p-5"
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <GameSquircleIcon game={game} size="md" />
                          <button
                            type="button"
                            onClick={() => handleCreateRoom(game.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/50 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
                          >
                            Host Room
                          </button>
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-display text-xl font-bold text-white">
                            {game.title}
                          </h3>
                          <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                            <span>{game.category}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {game.minPlayers}–{game.maxPlayers} Players
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{game.avgDuration}</span>
                          </div>
                          <p className="pt-1 text-xs leading-relaxed text-slate-300">
                            {game.tagline}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 border-t border-white/10 pt-3 text-[11px] text-slate-400">
                        {game.controlsSummary}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {scannerOpen && (
        <QrScannerModal
          title="Scan Host Offline QR"
          onScan={(token) => {
            setScannerOpen(false);
            setOfferInput(token);
            void handleJoinOfflineQr(token);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
