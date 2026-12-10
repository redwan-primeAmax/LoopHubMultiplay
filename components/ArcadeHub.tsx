'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Search, X } from 'lucide-react';
import {
  GAME_CATEGORIES,
  GAME_REGISTRY,
  GameCategory,
  getGameById,
} from '@/games/registry';
import SubwayDash3D from '@/games/subway-dash/SubwayDash3D';
import OpenWorld3D from '@/games/open-world/OpenWorld3D';
import BumperRing3D from '@/games/bumper-ring/BumperRing3D';
import { useLocalRoomDiscovery, useMultiplayerRoom } from '@/lib/p2p/useMultiplayerRoom';
import GameRoomGate, { GameSquircleIcon } from './GameRoomGate';
import HostLobbyPanel from './HostLobbyPanel';
import MultiplayerTestPanel from './MultiplayerTestPanel';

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
    initialRoomCode ? 'Guest Racer' : 'Player 1'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'All' | GameCategory>('All');
  const [selectedGameId, setSelectedGameId] = useState<string>(() =>
    initialGameId ? getGameById(initialGameId).id : 'subway-dash'
  );
  const [activeSeed, setActiveSeed] = useState<number>(1024);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Views: 'store' (Play Store launcher) -> 'gate' (Create/Join inside chosen game) -> 'lobby' -> 'playing'
  const [activeView, setActiveView] = useState<'store' | 'gate' | 'lobby' | 'playing'>(() =>
    initialRoomCode || initialGameId ? 'gate' : 'store'
  );

  // Wire room start & lobby return events
  useEffect(() => {
    setGameHandlers({
      onGameStart: (gameId, seed) => {
        setSelectedGameId(gameId);
        setActiveSeed(seed);
        setActiveView('playing');
      },
      onReturnLobby: () => {
        setActiveView('lobby');
      },
    });
  }, [setGameHandlers]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GAME_REGISTRY.filter((g) => {
      const catOk = activeCategory === 'All' || g.category === activeCategory;
      const queryOk =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.shortDesc.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [activeCategory, searchQuery]);

  const openGame = (gameId: string) => {
    clearError();
    setShowDiagnostics(false);
    setSelectedGameId(gameId);
    setActiveView('gate');
  };

  // Host creates room with ZERO default bots (as requested in voice feedback!)
  const handleCreateRoom = () => {
    clearError();
    controller.createHostRoom(playerName || 'Host', selectedGameId);
    setActiveView('lobby');
  };

  const handleHostStartGame = () => {
    const nextSeed = Math.floor(1000 + Math.random() * 900_000);
    setActiveSeed(nextSeed);
    controller.startGame(nextSeed);
    setActiveView('playing');
  };

  const handleLeaveRoom = () => {
    controller.disconnect();
    setActiveView('store');
  };

  const selectedGame = getGameById(room?.gameId ?? selectedGameId);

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
              setActiveView(room ? 'lobby' : 'store');
            }}
            className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            LanPlay Arcade
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            {GAME_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  if (activeView === 'playing') return;
                  setShowDiagnostics(false);
                  setActiveCategory(cat);
                  setActiveView('store');
                }}
                className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                  activeView === 'store' && !showDiagnostics && activeCategory === cat
                    ? 'text-amber-400 underline underline-offset-4'
                    : ''
                }`}
              >
                {cat === 'All' ? 'All Games' : cat}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (room) {
                  setActiveView(room.phase === 'PLAYING' ? 'playing' : 'lobby');
                } else {
                  setShowDiagnostics((v) => !v);
                  setActiveView('store');
                }
              }}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              {room ? `Room ${room.roomCode}` : showDiagnostics ? 'Back to Store' : 'Network Test'}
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
          ) : activeView === 'gate' ? (
            <motion.div
              key={`gate-${selectedGame.id}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
            >
              <GameRoomGate
                game={selectedGame}
                controller={controller}
                discoveredRooms={discoveredRooms}
                playerName={playerName}
                onPlayerNameChange={setPlayerName}
                initialRoomCode={initialRoomCode}
                onCreateRoom={handleCreateRoom}
                onJoinedRoom={() => setActiveView('lobby')}
                onBackToStore={() => setActiveView('store')}
              />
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
          ) : (
            <motion.div
              key="store"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="space-y-8"
            >
              {/* Play Store-Style Search & Category Bar */}
              <section className="space-y-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h1 className="font-display text-4xl font-bold tracking-tight text-white text-balance">
                      Local WiFi &amp; Hotspot Games
                    </h1>
                    <p className="mt-1 text-sm text-slate-400">
                      1–10 Players · Zero Server · Tap any game to host or join a room
                    </p>
                  </div>

                  {/* Store Search Input */}
                  <div className="relative w-full md:w-80">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search games (Subway, Open World...)"
                      aria-label="Search games"
                      className="w-full rounded-xl border border-white/15 bg-[#131C31] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#131C31] p-1">
                    {GAME_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCategory(cat)}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          activeCategory === cat
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <span className="ml-2 text-xs text-slate-500 tabular-nums">
                    {filteredGames.length} {filteredGames.length === 1 ? 'game' : 'games'} available
                  </span>
                </div>
              </section>

              {/* Play Store App Icon Grid */}
              {filteredGames.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 bg-[#131C31]/60 p-10 text-center">
                  <p className="text-sm font-medium text-white">
                    No games matched &ldquo;{searchQuery}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveCategory('All');
                    }}
                    className="mt-3 rounded-lg bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"
                  >
                    Clear Search
                  </button>
                </div>
              ) : (
                <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  {filteredGames.map((game) => (
                    <div
                      key={game.id}
                      onClick={() => openGame(game.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openGame(game.id);
                        }
                      }}
                      className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-white/10 bg-[#131C31] p-5 hover:border-amber-500/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-4">
                          <GameSquircleIcon game={game} size="lg" />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openGame(game.id);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Play
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <h2 className="font-display text-2xl font-bold text-white group-hover:text-amber-400 transition-colors">
                            {game.title}
                          </h2>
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

                      <div className="mt-5 border-t border-white/10 pt-3 text-[11px] text-slate-400">
                        {game.controlsSummary}
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Active Local Rooms Strip (appears automatically if another tab is hosting!) */}
              {discoveredRooms.length > 0 && (
                <section className="rounded-2xl border border-white/10 bg-[#131C31] p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-display text-xl font-bold text-white">
                      Active Rooms Nearby
                    </h2>
                    <span className="text-xs text-slate-400">Tap to join directly</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {discoveredRooms.map((r) => {
                      const g = getGameById(r.gameId);
                      return (
                        <div
                          key={r.roomCode}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B1120] p-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <GameSquircleIcon game={g} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-white">
                                {g.title}
                              </p>
                              <p className="text-xs text-slate-400 tabular-nums">
                                Room <span className="font-mono text-amber-400">{r.roomCode}</span> · {r.playerCount}/{r.maxPlayers}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await controller.joinBroadcastRoom(r.roomCode, playerName);
                                setSelectedGameId(r.gameId);
                                setActiveView('lobby');
                              } catch {
                                openGame(r.gameId);
                              }
                            }}
                            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
                          >
                            Join
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
