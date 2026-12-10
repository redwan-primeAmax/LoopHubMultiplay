'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Play, Users, Wifi, X, Check } from 'lucide-react';
import heroImage from '@/src/assets/images/lanplay_arcade_hero_1796913621247.jpg';
import turboDashBanner from '@/src/assets/images/turbo_dash_banner_1796913548756.jpg';
import { GAME_REGISTRY, GameDefinition } from '@/games/registry';
import TurboDashCanvas from '@/games/turbo-dash/TurboDashCanvas';
import { useLocalRoomDiscovery, useMultiplayerRoom } from '@/lib/p2p/useMultiplayerRoom';
import HostLobbyPanel from './HostLobbyPanel';
import JoinRoomPanel from './JoinRoomPanel';
import MultiplayerTestPanel from './MultiplayerTestPanel';

export default function ArcadeHub({ initialRoomCode = '' }: { initialRoomCode?: string }) {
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
  const [selectedGameId, setSelectedGameId] = useState('turbo-dash');
  const [activeSeed, setActiveSeed] = useState<number>(1024);
  const [activeView, setActiveView] = useState<'hub' | 'lobby' | 'playing'>('hub');
  const [blueprintGame, setBlueprintGame] = useState<GameDefinition | null>(null);

  // Scroll to join panel when opened via 2nd-tab room link
  useEffect(() => {
    if (!initialRoomCode) return;
    const el = document.getElementById('join');
    el?.scrollIntoView({ behavior: 'smooth' });
  }, [initialRoomCode]);

  // Wire room start & return-to-lobby lifecycle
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

  const handleCreateHostRoom = (gameId = selectedGameId, withBots = false) => {
    clearError();
    controller.createHostRoom(playerName || 'Host', gameId);
    if (withBots) {
      controller.fillWithBots(10);
    }
    setActiveView('lobby');
  };

  const handleQuickPlay = () => {
    handleCreateHostRoom('turbo-dash', true);
  };

  const handleHostStartGame = () => {
    const nextSeed = Math.floor(1000 + Math.random() * 900_000);
    setActiveSeed(nextSeed);
    controller.startGame(nextSeed);
    setActiveView('playing');
  };

  const handleLeaveRoom = () => {
    controller.disconnect();
    setActiveView('hub');
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F8FAFC]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B1120]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            onClick={() => {
              if (room && activeView === 'playing') return;
              setActiveView(room ? 'lobby' : 'hub');
            }}
            className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            LanPlay Arcade
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a
              href="#games"
              onClick={() => {
                if (activeView !== 'playing') setActiveView('hub');
              }}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Games
            </a>
            <a
              href="#host"
              onClick={() => {
                if (activeView !== 'playing') setActiveView('hub');
              }}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Host Room
            </a>
            <a
              href="#join"
              onClick={() => {
                if (activeView !== 'playing') setActiveView('hub');
              }}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Join Room
            </a>
            <a
              href="#test"
              onClick={() => {
                if (activeView !== 'playing') setActiveView('hub');
              }}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Network Test
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={room ? () => setActiveView(room.phase === 'PLAYING' ? 'playing' : 'lobby') : handleQuickPlay}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              {room ? 'Return to Room' : 'Quick Play'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-6xl px-6 py-8">
        {error && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              className="rounded p-1 hover:bg-white/10"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {room && activeView === 'playing' ? (
            <motion.div
              key="playing"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              <TurboDashCanvas
                key={activeSeed}
                controller={controller}
                room={room}
                localPlayerId={localPlayerId}
                isHost={isHost}
                seed={activeSeed}
                onExitToLobby={() => setActiveView('lobby')}
              />
            </motion.div>
          ) : room && activeView === 'lobby' ? (
            <motion.div
              key="lobby"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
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
              key="hub"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-16"
            >
              {/* Hero Split Section */}
              <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
                <div className="flex flex-col justify-center space-y-6 lg:col-span-6">
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-amber-400">
                      1–10 Players · Local WiFi &amp; Hotspot · Zero Server
                    </p>
                    <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl text-balance">
                      Local multiplayer arcade over your own WiFi or Hotspot.
                    </h1>
                    <p className="max-w-xl text-base leading-relaxed text-slate-300">
                      Host a room right from your phone or laptop and connect up to 10 players directly peer-to-peer. No game server, no account signup, and no cloud lag.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleCreateHostRoom('turbo-dash', false)}
                      className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Play className="h-4 w-4" />
                      Host 10-Player Room
                    </button>
                    <a
                      href="#join"
                      className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                    >
                      Join Room via QR / Code
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#131C31] to-[#0B1120] lg:col-span-6 min-h-[260px]">
                  <Image
                    src={heroImage}
                    alt="Phones and laptop linked wirelessly over a local hotspot ring"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    referrerPolicy="no-referrer"
                    className="object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1120]/70 via-transparent to-transparent" />
                </div>
              </section>

              {/* Modular Games Library */}
              <section id="games" className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <h2 className="font-display text-3xl font-bold text-white">
                      Arcade Library
                    </h2>
                    <p className="mt-1 text-sm text-slate-400">
                      Modular 1–10 player games powered by one unified local peer-to-peer room engine.
                    </p>
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums">
                    1 Playable · {GAME_REGISTRY.length - 1} Upcoming Modules
                  </span>
                </div>

                {/* Featured Playable Game: Turbo Dash */}
                {GAME_REGISTRY.filter((g) => g.status === 'playable').map((game) => (
                  <div
                    key={game.id}
                    className="grid grid-cols-1 overflow-hidden rounded-xl border border-white/10 bg-[#131C31] lg:grid-cols-12 lg:items-stretch"
                  >
                    <div className="relative min-h-[220px] bg-gradient-to-br from-slate-800 to-slate-950 lg:col-span-6">
                      <Image
                        src={turboDashBanner}
                        alt="Turbo Dash 10-lane sprint track with hurdles and boost pads"
                        fill
                        sizes="(max-width: 1024px) 100vw, 50vw"
                        referrerPolicy="no-referrer"
                        className="object-cover"
                      />
                    </div>
                    <div className="flex flex-col justify-between space-y-5 p-6 lg:col-span-6">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-amber-400">
                          <span>Playable Now</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="text-slate-400 tabular-nums">
                            {game.minPlayers}–{game.maxPlayers} Players
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="text-slate-400 tabular-nums">{game.avgDuration}</span>
                        </div>
                        <h3 className="font-display text-3xl font-bold text-white">
                          {game.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-slate-300">
                          {game.tagline}
                        </p>
                        <ul className="space-y-1.5 pt-1 text-xs text-slate-400">
                          {game.rules.map((rule, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                              <span>{rule}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => handleCreateHostRoom(game.id, false)}
                          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Users className="h-3.5 w-3.5" />
                          Host Multiplayer Room
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCreateHostRoom(game.id, true)}
                          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Solo + 9 Bots Sprint
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {/* Upcoming Modular Game Slots */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {GAME_REGISTRY.filter((g) => g.status === 'roadmap').map((game) => (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => setBlueprintGame(game)}
                      className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#131C31] p-5 text-left hover:border-amber-500/40 transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                          <span>Upcoming Module</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {game.minPlayers}–{game.maxPlayers} Players
                          </span>
                        </div>
                        <h3 className="font-display text-2xl font-bold text-white group-hover:text-amber-400 transition-colors">
                          {game.title}
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-400">
                          {game.tagline}
                        </p>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                        View Game Rules
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Host a Room Section */}
              <section id="host" className="rounded-xl border border-white/10 bg-[#131C31] p-6">
                <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-end">
                  <div className="space-y-2 md:col-span-5">
                    <h2 className="font-display text-2xl font-bold text-white">
                      Host a WiFi / Hotspot Room
                    </h2>
                    <p className="text-sm text-slate-400">
                      Turn on your mobile hotspot or join the same WiFi, create a room, and pair up to 9 other players.
                    </p>
                  </div>

                  <div className="space-y-1.5 md:col-span-3">
                    <label htmlFor="host-name-input" className="block text-xs font-medium text-slate-300">
                      Host Name
                    </label>
                    <input
                      id="host-name-input"
                      type="text"
                      maxLength={18}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0B1120] px-3.5 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <label htmlFor="host-game-select" className="block text-xs font-medium text-slate-300">
                      Game
                    </label>
                    <select
                      id="host-game-select"
                      value={selectedGameId}
                      onChange={(e) => setSelectedGameId(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0B1120] px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                    >
                      {GAME_REGISTRY.filter((g) => g.status === 'playable').map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <button
                      type="button"
                      onClick={() => handleCreateHostRoom(selectedGameId, false)}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                    >
                      <Wifi className="h-3.5 w-3.5" />
                      Create Room
                    </button>
                  </div>
                </div>
              </section>

              {/* Join a Room Section */}
              <div id="join">
                <JoinRoomPanel
                  controller={controller}
                  discoveredRooms={discoveredRooms}
                  playerName={playerName}
                  onPlayerNameChange={setPlayerName}
                  initialRoomCode={initialRoomCode}
                  onJoined={() => setActiveView('lobby')}
                />
              </div>

              {/* Automated In-Browser 10-Player & WebRTC Test Suite */}
              <div id="test">
                <MultiplayerTestPanel />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Upcoming Game Blueprint Modal */}
      {blueprintGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#131C31] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
              <div>
                <p className="text-xs text-amber-400">
                  Upcoming Module · {blueprintGame.minPlayers}–{blueprintGame.maxPlayers} Players
                </p>
                <h3 className="font-display text-2xl font-bold text-white">
                  {blueprintGame.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBlueprintGame(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="my-4 space-y-3 text-xs text-slate-300">
              <p className="leading-relaxed">{blueprintGame.tagline}</p>
              <div className="rounded-lg border border-white/10 bg-[#0B1120] p-3">
                <p className="font-semibold text-white">Planned Rules</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-400">
                  {blueprintGame.rules.map((rule, idx) => (
                    <li key={idx}>{rule}</li>
                  ))}
                </ul>
              </div>
              <p className="text-slate-400">
                Controls: <span className="text-slate-200">{blueprintGame.controlsSummary}</span>
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setBlueprintGame(null)}
                className="rounded-lg border border-white/10 px-4 py-2 text-xs text-slate-300 hover:bg-white/5"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setBlueprintGame(null);
                  handleCreateHostRoom('turbo-dash', true);
                }}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
              >
                Play Turbo Dash Now
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="mt-16 border-t border-white/10 py-6 text-center text-xs text-slate-500">
        LanPlay Arcade · Serverless Peer-to-Peer Local WiFi &amp; Hotspot Gaming
      </footer>
    </div>
  );
}
