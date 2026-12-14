'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Link2,
  Lock,
  Play,
  QrCode,
  Radio,
  Scale,
  UserCog,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { getGameById } from '@/games/registry';
import SubwayDash3D from '@/games/subway-dash/SubwayDash3D';
import OpenWorld3D from '@/games/open-world/OpenWorld3D';
import BumperRing3D from '@/games/bumper-ring/BumperRing3D';
import BaperRasta3D from '@/games/baper-rasta/BaperRasta3D';
import TurboCircuit3D from '@/games/turbo-circuit/TurboCircuit3D';
import WatchCar3D from '@/games/watch-car/WatchCar3D';
import { useLocalRoomDiscovery, useMultiplayerRoom } from '@/lib/p2p/useMultiplayerRoom';
import type { RoomMode } from '@/lib/p2p/types';
import {
  CharacterProfile,
  DEFAULT_CHARACTER_PROFILE,
  loadCharacterProfile,
  saveCharacterProfile,
} from '@/lib/character/characterProfile';
import HostLobbyPanel from './HostLobbyPanel';
import MultiplayerTestPanel from './MultiplayerTestPanel';
import { PWAInstallButton } from './PWAControls';
import { QrCodeDisplay, QrScannerModal } from './QrPairWidgets';
import GameChatInbox from './GameChatInbox';
import GameActivityLog from './GameActivityLog';
import CharacterEditorModal from './CharacterEditorModal';
import WebGLErrorBoundary from './WebGLErrorBoundary';

const STORAGE_PLAYER_NAME = 'lanplay_player_name';
const STORAGE_LAST_ROOM_CODE = 'lanplay_last_room_code';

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
  const [activeView, setActiveView] = useState<'home' | 'lobby' | 'playing'>('home');
  const {
    rooms: discoveredRooms,
    scanning: scanningRooms,
    hasScanned,
    scanNow,
  } = useLocalRoomDiscovery(!room && activeView === 'home');

  const [playerName, setPlayerName] = useState(() =>
    initialRoomCode ? 'Player 2' : 'Player 1'
  );
  const [createRoomMode, setCreateRoomMode] = useState<RoomMode>('democratic');
  const [activeGamePreset, setActiveGamePreset] = useState(initialGameId);
  const [characterProfile, setCharacterProfile] = useState<CharacterProfile>(
    DEFAULT_CHARACTER_PROFILE
  );
  const [characterModalOpen, setCharacterModalOpen] = useState(false);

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

  // Restore saved Player Name, Character Profile & URL/last Room Code across reloads
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const urlRoom = (urlParams.get('room') || '').trim().toUpperCase();
        const urlGame = (urlParams.get('game') || '').trim();
        if (urlGame) {
          setActiveGamePreset(urlGame);
        }

        const savedName = window.localStorage.getItem(STORAGE_PLAYER_NAME);
        if (savedName && savedName.trim()) {
          setPlayerName(savedName);
        } else if (urlRoom || initialRoomCode) {
          setPlayerName('Player 2');
        }

        const effectiveRoom = urlRoom || initialRoomCode;
        if (effectiveRoom) {
          setCodeInput(effectiveRoom.toUpperCase());
        } else {
          const savedCode = window.localStorage.getItem(STORAGE_LAST_ROOM_CODE);
          if (savedCode && savedCode.trim()) {
            setCodeInput(savedCode.toUpperCase());
          }
        }
        const loadedProfile = loadCharacterProfile();
        setCharacterProfile(loadedProfile);
        controller.updateLocalAvatar(loadedProfile);
      } catch {
        // Ignore storage access errors in private browsing
      }
    });
    return () => {
      active = false;
    };
  }, [initialRoomCode, controller]);

  const handlePlayerNameChange = (nextName: string) => {
    setPlayerName(nextName);
    try {
      window.localStorage.setItem(STORAGE_PLAYER_NAME, nextName);
    } catch {
      // Ignore storage error
    }
  };

  const handleSaveCharacter = (nextProfile: CharacterProfile) => {
    const clean = saveCharacterProfile(nextProfile);
    setCharacterProfile(clean);
    controller.updateLocalAvatar(clean);
  };

  const handleCodeInputChange = (nextCode: string) => {
    const clean = nextCode.toUpperCase();
    setCodeInput(clean);
    try {
      window.localStorage.setItem(STORAGE_LAST_ROOM_CODE, clean);
    } catch {
      // Ignore storage error
    }
  };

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
    try {
      if (playerName.trim()) window.localStorage.setItem(STORAGE_PLAYER_NAME, playerName);
    } catch {
      // Ignore
    }
    const startGameId =
      preferredGameId || (activeGamePreset ? getGameById(activeGamePreset).id : 'open-world');
    controller.createHostRoom(playerName || 'Host', startGameId, undefined, {
      avatar: characterProfile,
      roomMode: createRoomMode,
    });
    setActiveView('lobby');
  };

  const handleJoinByCode = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) {
      setJoinError('Enter the 4-digit Room Code shown on the Host device.');
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_LAST_ROOM_CODE, clean);
      if (playerName.trim()) window.localStorage.setItem(STORAGE_PLAYER_NAME, playerName);
    } catch {
      // Ignore
    }
    setCodeInput(clean);
    clearError();
    setJoinError(null);
    setJoinBusy(true);
    try {
      const joined = await controller.joinRoomByCode(clean, playerName || 'Player', characterProfile);
      setShowDiagnostics(false);
      // Mid-game drop-in: if match is already live, jump straight in without pulling anyone back!
      if (joined.phase === 'PLAYING') {
        setActiveSeed(joined.seed);
        setActiveView('playing');
      } else {
        setActiveView('lobby');
      }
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
        { usePublicStun: false, avatar: characterProfile }
      );
      setAnswerReady({
        answerToken: session.answerToken,
        hostName: session.hostName,
        roomCode: session.roomCode,
      });
      const joined = await session.waitForConnection();
      setAnswerReady(null);
      setOfferInput('');
      setShowOfflineQr(false);
      if (joined.phase === 'PLAYING') {
        setActiveSeed(joined.seed);
        setActiveView('playing');
      } else {
        setActiveView('lobby');
      }
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Offline QR pairing failed.');
    } finally {
      setJoinBusy(false);
    }
  };

  const handleHostStartGame = () => {
    const nextSeed = Math.floor(1000 + Math.random() * 900_000);
    setActiveSeed(nextSeed);
    const startedImmediately = controller.proposeStartGame(nextSeed);
    if (startedImmediately) {
      setActiveView('playing');
    }
  };

  const handleLeaveRoom = () => {
    controller.disconnect();
    setAnswerReady(null);
    setActiveView('home');
  };

  const isPlaying = Boolean(room && activeView === 'playing');

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#0B1120] text-[#F8FAFC]">
      {/* Mobile-Safe 3-Zone Top Bar (Hidden during native fullscreen gameplay) */}
      {!isPlaying && (
        <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#0B1120]/95">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 sm:gap-6 px-3 sm:px-5 py-2.5 sm:py-3.5">
            <button
              type="button"
              onClick={() => {
                setShowDiagnostics(false);
                setActiveView(room ? 'lobby' : 'home');
              }}
              className="font-display text-lg sm:text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              LanPlay Arcade
            </button>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
              <button
                type="button"
                onClick={() => {
                  setShowDiagnostics(false);
                  setActiveView(room ? 'lobby' : 'home');
                }}
                className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                  !showDiagnostics ? 'text-amber-400 underline underline-offset-4' : ''
                }`}
              >
                {room ? 'Room Lobby' : 'Create / Join'}
              </button>
              <button
                type="button"
                onClick={() => setShowDiagnostics((v) => !v)}
                className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                  showDiagnostics ? 'text-amber-400 underline underline-offset-4' : ''
                }`}
              >
                Network Test
              </button>
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <GameChatInbox
                controller={controller}
                room={room}
                localPlayerId={localPlayerId}
                variant="inline-header"
              />
              <PWAInstallButton />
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
                className="rounded-lg bg-amber-500 px-2.5 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                {room ? `Room ${room.roomCode}` : 'Create Room'}
              </button>
            </div>
          </div>
        </header>
      )}

      <main className={isPlaying ? '' : 'mx-auto w-full max-w-5xl px-3 sm:px-5 py-5 sm:py-8'}>
        {error && (
          <div className="mb-5 flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-white/10 shrink-0"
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
              <WebGLErrorBoundary
                title="3D Game Renderer Interrupted"
                onExit={() => setActiveView('lobby')}
              >
                {room.gameId === 'watch-car' ? (
                  <WatchCar3D
                    key={activeSeed}
                    controller={controller}
                    room={room}
                    localPlayerId={localPlayerId}
                    isHost={isHost}
                    onExitToLobby={() => setActiveView('lobby')}
                  />
                ) : room.gameId === 'open-world' ? (
                  <OpenWorld3D
                    key={activeSeed}
                    controller={controller}
                    room={room}
                    localPlayerId={localPlayerId}
                    isHost={isHost}
                    seed={activeSeed}
                    onExitToLobby={() => setActiveView('lobby')}
                  />
                ) : room.gameId === 'baper-rasta' ? (
                  <BaperRasta3D
                    key={activeSeed}
                    controller={controller}
                    room={room}
                    localPlayerId={localPlayerId}
                    isHost={isHost}
                    seed={activeSeed}
                    onExitToLobby={() => setActiveView('lobby')}
                  />
                ) : room.gameId === 'turbo-circuit' ? (
                  <TurboCircuit3D
                    key={activeSeed}
                    controller={controller}
                    room={room}
                    localPlayerId={localPlayerId}
                    isHost={isHost}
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
              </WebGLErrorBoundary>
              <GameActivityLog controller={controller} />
              {room.gameId !== 'open-world' && (
                <GameChatInbox
                  controller={controller}
                  room={room}
                  localPlayerId={localPlayerId}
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
                onRejoinMatch={() => {
                  setActiveSeed(room.seed);
                  setActiveView('playing');
                }}
                onEditCharacter={() => setCharacterModalOpen(true)}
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
              className="space-y-6 sm:space-y-8"
            >
              {/* Room-First Hero Header + Player Name + Edit Your Character */}
              <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div className="space-y-1.5 min-w-0">
                  <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white text-balance">
                    Local WiFi &amp; Hotspot Arcade
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-400">
                    1–10 Players · Create or Join a Room · Join Anytime Even Mid-Match
                  </p>
                </div>

                <div className="w-full md:w-80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="player-name-input"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Your Player Name
                    </label>
                    <button
                      type="button"
                      data-testid="home-edit-character-btn"
                      onClick={() => setCharacterModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/30"
                        style={{ backgroundColor: characterProfile.shirtColor }}
                      />
                      <UserCog className="h-3.5 w-3.5" />
                      Edit Your Character
                    </button>
                  </div>
                  <input
                    id="player-name-input"
                    type="text"
                    maxLength={18}
                    value={playerName}
                    onChange={(e) => handlePlayerNameChange(e.target.value)}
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
              <section className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2 items-stretch">
                {/* Card 1: Create Room (Host) */}
                <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131C31] p-5 sm:p-6">
                  <div className="space-y-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                      <Wifi className="h-4 w-4" />
                      Host a Local Room
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                      Create Room
                    </h2>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-300">
                      Open a room for up to 10 friends on the same WiFi or mobile hotspot. Your room appears automatically in nearby players&apos; Join list — and friends can drop in even after the match has started.
                    </p>
                    <div className="space-y-2 border-t border-white/10 pt-3.5">
                      <p className="text-[11px] font-semibold text-slate-300">Room Control Mode</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCreateRoomMode('democratic')}
                          className={`flex flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition-colors ${
                            createRoomMode === 'democratic'
                              ? 'border-emerald-400 bg-emerald-500/15 text-white'
                              : 'border-white/10 bg-[#0B1120] text-slate-400 hover:border-white/20'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 text-xs font-bold">
                            <Scale className="h-3.5 w-3.5 text-emerald-400" />
                            Democratic
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Players confirm Start &amp; send requests
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCreateRoomMode('self')}
                          className={`flex flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition-colors ${
                            createRoomMode === 'self'
                              ? 'border-amber-400 bg-amber-500/15 text-white'
                              : 'border-white/10 bg-[#0B1120] text-slate-400 hover:border-white/20'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 text-xs font-bold">
                            <Lock className="h-3.5 w-3.5 text-amber-400" />
                            Self
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Host decides &amp; starts instantly
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCreateRoom()}
                    className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                  >
                    <Play className="h-4 w-4" />
                    Create Room ({createRoomMode === 'democratic' ? 'Democratic' : 'Self'})
                  </button>
                </div>

                {/* Card 2: Join Room (Guest — Auto Nearby LAN Rooms + 4-Digit Code) */}
                <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131C31] p-5 sm:p-6 space-y-5">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                      <Users className="h-4 w-4" />
                      Join Friend&apos;s Room
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                      Join Room
                    </h2>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-300">
                      Tap a live nearby WiFi room below or enter the Host&apos;s 4-digit Room Code to connect directly — even if a match is already live.
                    </p>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleJoinByCode(codeInput);
                      }}
                      className="space-y-3 pt-1"
                    >
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={codeInput}
                          onChange={(e) => handleCodeInputChange(e.target.value)}
                          placeholder="4-digit code (e.g. 4821)"
                          aria-label="Room Code"
                          className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0B1120] px-3.5 py-2.5 sm:px-4 sm:py-3 font-mono text-sm sm:text-base tracking-widest text-white placeholder:font-sans placeholder:text-xs sm:placeholder:text-sm placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                        />
                        <button
                          type="submit"
                          disabled={joinBusy || !codeInput.trim()}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                        >
                          {joinBusy ? 'Joining...' : 'Join'}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </form>

                    {/* Manual Scan Button for Nearby WiFi / LAN Rooms */}
                    <div
                      data-testid="nearby-lan-rooms"
                      className="space-y-2 border-t border-white/10 pt-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Radio
                            className={`h-3.5 w-3.5 text-amber-400 ${
                              scanningRooms ? 'animate-pulse' : ''
                            }`}
                          />
                          Nearby WiFi / LAN Rooms
                        </span>
                        <button
                          type="button"
                          data-testid="scan-lan-rooms-btn"
                          onClick={scanNow}
                          disabled={scanningRooms}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-60 transition-colors"
                        >
                          <Wifi className="h-3 w-3" />
                          {scanningRooms ? 'Scanning...' : 'Scan'}
                        </button>
                      </div>

                      {discoveredRooms.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/10 bg-[#0B1120]/60 px-3 py-2.5 text-[11px] text-slate-400">
                          {scanningRooms
                            ? 'Scanning local network for active rooms...'
                            : hasScanned
                            ? 'No nearby rooms found. Tap Scan again, enter a 4-digit Room Code, or use Offline Hotspot QR.'
                            : 'Tap Scan to search for active WiFi / LAN rooms nearby, or enter a 4-digit Room Code above.'}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {discoveredRooms.map((r) => (
                            <div
                              key={r.roomCode}
                              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B1120] px-3 py-2.5"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="truncate text-xs sm:text-sm font-medium text-white">
                                    {r.hostName}&apos;s Room ·{' '}
                                    <span className="font-mono text-amber-400">{r.roomCode}</span>
                                  </p>
                                  {r.phase === 'PLAYING' && (
                                    <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                                      LIVE
                                    </span>
                                  )}
                                </div>
                                <p className="truncate text-[11px] text-slate-400 tabular-nums">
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
                                {r.phase === 'PLAYING' ? 'Drop In' : 'Join'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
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
                                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0B1120] px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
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
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <WebGLErrorBoundary
        title="Character Editor 3D Fallback"
        exitLabel="Close Editor"
        onExit={() => setCharacterModalOpen(false)}
      >
        <CharacterEditorModal
          open={characterModalOpen}
          initialProfile={characterProfile}
          playerName={playerName}
          onSave={handleSaveCharacter}
          onClose={() => setCharacterModalOpen(false)}
        />
      </WebGLErrorBoundary>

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
