'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, RotateCcw, ArrowLeft, Trophy, Zap, ArrowUp, ArrowDown } from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { soundFx } from '@/lib/audio/soundFx';
import {
  createInitialDashWorld,
  generateTrackObstacles,
  stepDashWorld,
} from './engine';
import { DashInputAction, DashWorldSnapshot, RacerState, TRACK_LENGTH_M } from './types';

interface TurboDashCanvasProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  seed: number;
  onExitToLobby: () => void;
}

export default function TurboDashCanvas({
  controller,
  room,
  localPlayerId,
  isHost,
  seed,
  onExitToLobby,
}: TurboDashCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [muted, setMuted] = useState(false);
  const [snapshot, setSnapshot] = useState<DashWorldSnapshot>(() =>
    createInitialDashWorld(room.players, seed)
  );

  // Authoritative host state & input buffer
  const worldRef = useRef<DashWorldSnapshot>(createInitialDashWorld(room.players, seed));
  const pendingInputsRef = useRef<Map<string, DashInputAction>>(new Map());
  const obstacles = useMemo(() => generateTrackObstacles(seed), [seed]);

  // Remote interpolation buffer for guest views
  const remoteTargetRef = useRef<DashWorldSnapshot>(createInitialDashWorld(room.players, seed));
  const lastJumpRef = useRef(0);
  const lastSlideRef = useRef(0);
  const lastDashRef = useRef(0);

  const toggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  const dispatchAction = useCallback(
    (action: DashInputAction) => {
      const now = performance.now();
      const me = worldRef.current.racers.find((r) => r.id === localPlayerId);

      if (action.jump && now - lastJumpRef.current > 120) {
        lastJumpRef.current = now;
        if (!me || me.y <= 3) soundFx.playJump();
      }
      if (action.slide && now - lastSlideRef.current > 120) {
        lastSlideRef.current = now;
        soundFx.playSlide();
      }
      if (action.dash && now - lastDashRef.current > 180) {
        lastDashRef.current = now;
        if (!me || me.energy >= 40) soundFx.playDash();
      }

      controller.sendGameInput(action);
    },
    [controller, localPlayerId]
  );

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        dispatchAction({ jump: true });
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        dispatchAction({ slide: true });
      } else if (
        e.code === 'Space' ||
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
        dispatchAction({ dash: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatchAction]);

  // Wire P2P input/state handlers without overwriting room lifecycle handlers
  useEffect(() => {
    controller.setGamePlayCallbacks({
      onGameInput: (playerId, payload) => {
        if (!isHost) return;
        const incoming = payload as DashInputAction;
        const prev = pendingInputsRef.current.get(playerId) || {};
        pendingInputsRef.current.set(playerId, {
          jump: prev.jump || incoming.jump,
          slide: prev.slide || incoming.slide,
          dash: prev.dash || incoming.dash,
        });
      },
      onGameState: (_tick, payload) => {
        if (isHost) return;
        const remote = payload as DashWorldSnapshot;
        if (remote && Array.isArray(remote.racers)) {
          remoteTargetRef.current = remote;
          if (remote.phase === 'FINISHED' && worldRef.current.phase !== 'FINISHED') {
            soundFx.playFinish();
          }
        }
      },
    });
  }, [controller, isHost]);

  // Host 30Hz authoritative physics + network broadcast (independent of rAF tab throttling)
  useEffect(() => {
    if (!isHost) return;
    let lastStep = performance.now();
    let tick = 0;

    const timer = setInterval(() => {
      const now = performance.now();
      const dtSec = Math.min(0.05, Math.max(0.005, (now - lastStep) / 1000));
      lastStep = now;

      const { next, events } = stepDashWorld(
        worldRef.current,
        obstacles,
        pendingInputsRef.current,
        dtSec
      );
      pendingInputsRef.current.clear();
      worldRef.current = next;

      for (const ev of events) {
        if (ev.type === 'countdown') soundFx.playCountdown(false);
        if (ev.type === 'go') soundFx.playCountdown(true);
        if (ev.type === 'finish' && ev.slot === 1) soundFx.playFinish();
      }
      if (next.phase === 'FINISHED' && events.some((e) => e.type === 'finish')) {
        soundFx.playFinish();
      }

      tick++;
      controller.broadcastGameState(tick, next);
    }, 33);

    return () => clearInterval(timer);
  }, [controller, isHost, obstacles]);

  // 60fps Canvas Render + Guest Interpolation Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSyncAt = 0;

    const renderFrame = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!isHost) {
        const target = remoteTargetRef.current;
        const current = worldRef.current;
        const lerp = Math.min(1, dtSec * 18);

        const blendedRacers: RacerState[] = target.racers.map((tr) => {
          const cr = current.racers.find((r) => r.id === tr.id);
          if (!cr) return tr;
          return {
            ...tr,
            x: cr.x + (tr.x - cr.x) * lerp,
            y: cr.y + (tr.y - cr.y) * lerp,
          };
        });

        worldRef.current = {
          ...target,
          racers: blendedRacers,
        };
      }

      if (now - lastUiSyncAt >= 90) {
        lastUiSyncAt = now;
        setSnapshot(worldRef.current);
      }

      drawCanvas(canvasRef.current, worldRef.current, obstacles, localPlayerId, now);
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [isHost, localPlayerId, obstacles]);

  const localRacer =
    snapshot.racers.find((r) => r.id === localPlayerId) || snapshot.racers[0];

  const handlePlayAgain = () => {
    if (!isHost) return;
    controller.startGame(Math.floor(Math.random() * 1_000_000));
  };

  const handleBackToLobby = () => {
    if (isHost) {
      controller.returnToLobby();
    } else {
      onExitToLobby();
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Unobtrusive Race HUD */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#131C31] px-4 py-3">
        <div className="flex items-center gap-4">
          <button
            onClick={handleBackToLobby}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Lobby
          </button>
          <div className="flex items-center gap-2 text-sm">
            <span className="font-display text-lg font-bold tracking-wide text-white">
              Turbo Dash
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-xs text-slate-400 tabular-nums">
              {snapshot.racers.length} {snapshot.racers.length === 1 ? 'Racer' : 'Racers'}
            </span>
          </div>
        </div>

        {/* Live telemetry metrics */}
        <div className="flex items-center gap-6 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Rank</span>
            <span className="font-mono text-sm font-semibold text-amber-400 tabular-nums">
              {localRacer ? `#${localRacer.rank}/${snapshot.racers.length}` : '—'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Distance</span>
            <span className="font-mono text-sm font-semibold text-white tabular-nums">
              {localRacer ? `${Math.round(localRacer.x)}m` : '0m'} / {TRACK_LENGTH_M}m
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <span className="text-slate-400">Time</span>
            <span className="font-mono text-sm font-semibold text-slate-200 tabular-nums">
              {(snapshot.elapsedMs / 1000).toFixed(1)}s
            </span>
          </div>
          <button
            onClick={toggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 transition-colors"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Live 1-10 Player Track Progress Strip */}
      <div className="rounded-xl border border-white/10 bg-[#131C31] px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
          <span>Start · 0m</span>
          <span>Live Positions (P1–P{snapshot.racers.length})</span>
          <span>Finish · {TRACK_LENGTH_M}m</span>
        </div>
        <div className="relative h-6 w-full rounded-md bg-[#0B1120] border border-white/5 overflow-hidden">
          {/* Finish checker accent */}
          <div className="absolute right-0 top-0 bottom-0 w-2 bg-amber-500/40" />
          {snapshot.racers.map((r) => {
            const pct = Math.min(98, Math.max(1, (r.x / TRACK_LENGTH_M) * 97));
            const isMe = r.id === localPlayerId;
            return (
              <div
                key={r.id}
                style={{
                  left: `${pct}%`,
                  backgroundColor: r.color,
                  zIndex: isMe ? 20 : 10,
                }}
                title={`P${r.slot} ${r.name}`}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-4 min-w-[20px] items-center justify-center rounded px-1 font-mono text-[9px] font-bold text-slate-950 transition-transform ${
                  isMe ? 'ring-2 ring-white scale-110' : 'opacity-90'
                }`}
              >
                P{r.slot}
              </div>
            );
          })}
        </div>
      </div>

      {/* Game Viewport Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#090E1A]">
        <canvas
          ref={canvasRef}
          width={1120}
          height={520}
          className="block w-full aspect-[1120/520] touch-none select-none"
        />

        {/* Countdown Overlay */}
        {snapshot.phase === 'COUNTDOWN' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/40">
            <div className="text-center">
              <p className="text-xs font-medium tracking-widest text-amber-400 uppercase">
                Get Ready
              </p>
              <p className="font-display text-7xl font-bold text-white tabular-nums">
                {Math.max(1, Math.ceil(snapshot.countdownSec))}
              </p>
            </div>
          </div>
        )}

        {/* Race Finished Podium Modal */}
        {snapshot.phase === 'FINISHED' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-xl border border-white/15 bg-[#131C31] p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2.5">
                  <Trophy className="h-5 w-5 text-amber-400" />
                  <h3 className="font-display text-2xl font-bold text-white">
                    Race Standings
                  </h3>
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  {snapshot.racers.length} Racers Finished
                </span>
              </div>

              <div className="my-4 max-h-60 space-y-1.5 overflow-y-auto pr-1">
                {[...snapshot.racers]
                  .sort((a, b) => a.rank - b.rank)
                  .map((r) => {
                    const isMe = r.id === localPlayerId;
                    return (
                      <div
                        key={r.id}
                        className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${
                          isMe
                            ? 'bg-amber-500/15 border border-amber-500/30 text-white'
                            : 'bg-[#0B1120]/70 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-6 font-mono text-xs font-bold text-amber-400 tabular-nums">
                            #{r.rank}
                          </span>
                          <span
                            className="inline-flex h-5 items-center rounded px-1.5 font-mono text-[11px] font-bold text-slate-950"
                            style={{ backgroundColor: r.color }}
                          >
                            P{r.slot}
                          </span>
                          <span className="font-medium truncate max-w-[160px]">
                            {r.name}
                            {isMe ? ' (You)' : ''}
                          </span>
                        </div>
                        <span className="font-mono text-xs text-slate-300 tabular-nums">
                          {r.finishTimeMs !== null
                            ? `${(r.finishTimeMs / 1000).toFixed(2)}s`
                            : `${Math.round(r.x)}m`}
                        </span>
                      </div>
                    );
                  })}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={handleBackToLobby}
                  className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                >
                  Back to Lobby
                </button>
                {isHost ? (
                  <button
                    onClick={handlePlayAgain}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Play Again
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">
                    Waiting for Host to restart
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tactile Action Bar (Touch + Keyboard Reference + Dash Energy Meter) */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/10 bg-[#131C31] p-4 md:grid-cols-12 md:items-center">
        <div className="md:col-span-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">Dash Energy</span>
            <span className="font-mono text-amber-400 tabular-nums">
              {localRacer ? Math.round(localRacer.energy) : 0}% ·{' '}
              {localRacer && localRacer.energy >= 40 ? 'READY' : 'CHARGING'}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0B1120] border border-white/5">
            <div
              className="h-full bg-amber-500 transition-all duration-75"
              style={{ width: `${localRacer ? Math.min(100, localRacer.energy) : 0}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-400">
            Keys: W/Up Jump · S/Down Slide · Space/Shift Dash
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 md:col-span-8">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              dispatchAction({ jump: true });
            }}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1E293B] px-4 py-3 text-sm font-semibold text-white active:scale-[0.98] hover:bg-slate-700 transition-all whitespace-nowrap"
          >
            <ArrowUp className="h-4 w-4 text-sky-400" />
            Jump
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              dispatchAction({ slide: true });
            }}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1E293B] px-4 py-3 text-sm font-semibold text-white active:scale-[0.98] hover:bg-slate-700 transition-all whitespace-nowrap"
          >
            <ArrowDown className="h-4 w-4 text-emerald-400" />
            Slide
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              dispatchAction({ dash: true });
            }}
            className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold active:scale-[0.98] transition-all whitespace-nowrap ${
              localRacer && localRacer.energy >= 40
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'border border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            <Zap className="h-4 w-4" />
            Dash
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------- CANVAS RENDERER ----------------

function drawCanvas(
  canvas: HTMLCanvasElement | null,
  world: DashWorldSnapshot,
  obstacles: ReturnType<typeof generateTrackObstacles>,
  localPlayerId: string,
  nowMs: number
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;

  const localRacer =
    world.racers.find((r) => r.id === localPlayerId) || world.racers[0];
  const cameraX = localRacer ? localRacer.x - 160 : 0;
  const pixelsPerMeter = 4.2;

  // 1. Background stadium sky + asphalt
  ctx.fillStyle = '#090E1A';
  ctx.fillRect(0, 0, W, H);

  // Subtle stadium horizon grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  const gridOffset = -((cameraX * 0.5) % 80);
  for (let gx = gridOffset; gx < W; gx += 80) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }

  // 2. Top Rival Lanes (for all racers except local player, or all 10 lanes cleanly)
  const rivals = world.racers.filter((r) => !localRacer || r.id !== localRacer.id);
  const rivalZoneTop = 18;
  const rivalZoneHeight = 200;
  const laneCount = Math.max(1, rivals.length);
  const laneH = Math.min(24, Math.floor(rivalZoneHeight / laneCount));

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 11px sans-serif';
  ctx.fillText('RIVAL LANES', 16, 14);

  rivals.forEach((r, idx) => {
    const ly = rivalZoneTop + idx * laneH;
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(30,41,59,0.5)' : 'rgba(15,23,42,0.5)';
    ctx.fillRect(16, ly, W - 32, laneH - 2);

    const screenX = 180 + (r.x - (localRacer?.x ?? 0)) * 2.2;
    const clampedX = Math.max(28, Math.min(W - 44, screenX));
    const isOffscreen = screenX < 28 || screenX > W - 44;

    // Rival marker dot + label
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.roundRect(clampedX - 12, ly + 2, 24, laneH - 6, 4);
    ctx.fill();

    ctx.fillStyle = '#090E1A';
    ctx.font = '700 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`P${r.slot}`, clampedX, ly + laneH - 6);

    if (isOffscreen) {
      ctx.fillStyle = 'rgba(248,250,252,0.75)';
      ctx.font = '500 10px monospace';
      const delta = Math.round(r.x - (localRacer?.x ?? 0));
      ctx.textAlign = delta > 0 ? 'right' : 'left';
      ctx.fillText(
        delta > 0 ? `+${delta}m` : `${delta}m`,
        delta > 0 ? clampedX - 16 : clampedX + 16,
        ly + laneH - 6
      );
    }
  });
  ctx.textAlign = 'left';

  // 3. Main Hero Sprint Track (Local Player View)
  const groundY = H - 78;
  const trackTop = 240;

  ctx.fillStyle = '#111A2E';
  ctx.fillRect(0, trackTop, W, groundY - trackTop);

  // Track surface & chalk line
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, groundY, W, H - groundY);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(W, groundY);
  ctx.stroke();

  // Distance tick markers every 100m
  const firstMeter = Math.max(0, Math.floor(cameraX / 100) * 100);
  const lastMeter = Math.min(TRACK_LENGTH_M, cameraX + W / pixelsPerMeter + 100);
  ctx.font = '600 12px monospace';
  for (let m = firstMeter; m <= lastMeter; m += 100) {
    const sx = (m - cameraX) * pixelsPerMeter;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx, groundY);
    ctx.lineTo(sx, groundY + 14);
    ctx.stroke();

    ctx.fillStyle = 'rgba(148,163,184,0.8)';
    ctx.fillText(`${m}m`, sx + 4, groundY + 28);
  }

  // Finish Line Gate
  const finishSx = (TRACK_LENGTH_M - cameraX) * pixelsPerMeter;
  if (finishSx > -40 && finishSx < W + 40) {
    for (let row = 0; row < 12; row++) {
      ctx.fillStyle = row % 2 === 0 ? '#F8FAFC' : '#0F172A';
      ctx.fillRect(finishSx, trackTop + row * 18, 12, 18);
      ctx.fillStyle = row % 2 === 1 ? '#F8FAFC' : '#0F172A';
      ctx.fillRect(finishSx + 12, trackTop + row * 18, 12, 18);
    }
    ctx.fillStyle = '#F59E0B';
    ctx.font = '700 14px sans-serif';
    ctx.fillText('FINISH', finishSx - 12, trackTop - 10);
  }

  // 4. Obstacles & Pickups on Main Track
  for (const obs of obstacles) {
    const sx = (obs.x - cameraX) * pixelsPerMeter;
    if (sx < -60 || sx > W + 60) continue;

    if (obs.kind === 'hurdle') {
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(sx, groundY - 46, 16, 46);
      ctx.fillStyle = '#FDA4AF';
      ctx.fillRect(sx - 2, groundY - 46, 20, 8);
    } else if (obs.kind === 'overhead') {
      // Overhead beam hanging down; safe only when sliding!
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(sx, trackTop, 26, groundY - trackTop - 32);
      ctx.fillStyle = '#FCA5A5';
      ctx.fillRect(sx - 2, groundY - 38, 30, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '700 10px monospace';
      ctx.fillText('SLIDE', sx - 2, groundY - 46);
    } else if (obs.kind === 'boost_pad') {
      ctx.fillStyle = '#10B981';
      ctx.fillRect(sx, groundY - 6, 44, 6);
      ctx.fillStyle = '#6EE7B7';
      ctx.font = '700 11px monospace';
      ctx.fillText('>> BOOST', sx - 4, groundY - 12);
    } else if (obs.kind === 'orb') {
      const consumed = localRacer?.hitObstacleIds.includes(obs.id);
      if (!consumed) {
        const bob = Math.sin(nowMs / 180 + obs.id) * 5;
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(sx + 8, groundY - 36 + bob, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF3C7';
        ctx.beginPath();
        ctx.arc(sx + 8, groundY - 36 + bob, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 5. Render Nearby Ghosts of Rivals on Main Track (subtle translucent silhouettes)
  if (localRacer) {
    for (const r of rivals) {
      const sx = (r.x - cameraX) * pixelsPerMeter;
      if (sx < -40 || sx > W + 40) continue;
      const ry = groundY - r.y * 0.85;
      const rh = r.slidingTimer > 0 ? 24 : 44;

      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.roundRect(sx - 12, ry - rh, 24, rh, 6);
      ctx.fill();
      ctx.restore();
    }

    // 6. Render Local Hero Racer
    const heroX = (localRacer.x - cameraX) * pixelsPerMeter;
    const heroY = groundY - localRacer.y * 0.85;
    const isSliding = localRacer.slidingTimer > 0;
    const isDashing = localRacer.dashTimer > 0;
    const isStunned = localRacer.stunTimer > 0;
    const heroH = isSliding ? 26 : 50;
    const heroW = isSliding ? 40 : 28;

    // Ground shadow
    const shadowScale = Math.max(0.35, 1 - localRacer.y / 140);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(heroX, groundY + 4, 18 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dash trail
    if (isDashing) {
      ctx.fillStyle = 'rgba(245,158,11,0.35)';
      ctx.beginPath();
      ctx.roundRect(heroX - 48, heroY - heroH + 4, 44, heroH - 8, 6);
      ctx.fill();
    }

    // Runner body
    ctx.fillStyle = isStunned
      ? '#94A3B8'
      : isDashing
      ? '#FBBF24'
      : localRacer.color;
    ctx.beginPath();
    ctx.roundRect(heroX - heroW / 2, heroY - heroH, heroW, heroH, 8);
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Player slot badge on hero
    ctx.fillStyle = '#090E1A';
    ctx.font = '700 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`P${localRacer.slot}`, heroX, heroY - heroH / 2 + 4);
    ctx.textAlign = 'left';
  }
}
