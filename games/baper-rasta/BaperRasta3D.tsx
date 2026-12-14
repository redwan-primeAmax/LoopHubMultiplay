'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';
import { baperAudio } from './baperAudio';
import BaperGarageModal from './BaperGarageModal';
import BaperHudOverlay from './BaperHudOverlay';
import { BaperStartModal, BaperTouchEditorModal } from './BaperMenusModal';
import { BaperSceneRuntime, createBaperSceneRuntime } from './baperScene';
import DainikJanjotModal from './DainikJanjotModal';
import {
  buildBaperFastDelta,
  createBaperSeqTracker,
  createInitialBaperWorld,
  getDhakaZoneForZ,
  mergeBaperFastDelta,
  stepBaperWorld,
  stepLocalBaperPlayer,
} from './engine';
import {
  BaperDailyState,
  BaperGarageProfile,
  computeCoinsFromNationalLoss,
  getBaperPerformanceMods,
  loadBaperGarageProfile,
  loadDailyTasks,
  loadSavedLang,
  loadTouchHudPrefs,
  saveBaperGarageProfile,
  saveDailyTasks,
  saveSavedLang,
  saveTouchHudPrefs,
  TouchHudPrefs,
} from './garageProfile';
import {
  BaperFastDelta,
  BaperGameMode,
  BaperInput,
  BaperSnapshot,
  BaperZoneId,
  CameraViewMode,
  DhakaLang,
  DhakaTimeOfDay,
  DhakaWeatherKind,
} from './types';

interface BaperRasta3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  seed: number;
  onExitToLobby: () => void;
}

export default function BaperRasta3D({
  controller,
  room,
  localPlayerId,
  isHost,
  seed,
  onExitToLobby,
}: BaperRasta3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BaperSceneRuntime | null>(null);
  const worldRef = useRef<BaperSnapshot>(createInitialBaperWorld(room.players, seed));
  const [snap, setSnap] = useState<BaperSnapshot>(worldRef.current);

  const [profile, setProfile] = useState<BaperGarageProfile>(() => loadBaperGarageProfile());
  const [dailyTasks, setDailyTasks] = useState<BaperDailyState>(() => loadDailyTasks());
  const [touchPrefs, setTouchPrefs] = useState<TouchHudPrefs>(() => loadTouchHudPrefs());
  const [lang, setLang] = useState<DhakaLang>(() => loadSavedLang());

  const [cameraMode, setCameraMode] = useState<CameraViewMode>(0);
  const [rearGlance, setRearGlance] = useState(false);
  const [muted, setMuted] = useState(false);
  const [beatOn, setBeatOn] = useState(false);
  const [showGarage, setShowGarage] = useState(false);
  const [showStandMenu, setShowStandMenu] = useState(true);
  const [showTouchEditor, setShowTouchEditor] = useState(false);
  const [selectedZone, setSelectedZone] = useState<BaperZoneId | 'random'>('random');
  const [returnToStartAfterGarage, setReturnToStartAfterGarage] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<DhakaTimeOfDay>('noon');
  const [weatherKind, setWeatherKind] = useState<DhakaWeatherKind>('clear');
  const [crashSnapshotUrl, setCrashSnapshotUrl] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  const profileRef = useRef(profile);
  const cameraModeRef = useRef(cameraMode);
  const rearGlanceRef = useRef(rearGlance);
  const showNamesRef = useRef(true);
  const orbitRef = useRef({ active: false, lastX: 0, lastY: 0, yaw: 0, pitch: 0 });
  const touchRef = useRef({ gas: false, brake: false, left: false, right: false, boost: false, hook: false });
  const keysRef = useRef<Record<string, boolean>>({});
  const tiltSteerRef = useRef(0);
  const seqRef = useRef({ horn: 0, bomb: 0, swVeh: 0, bribeNow: 0, haggle: 0, bribe: 0, startMode: 0, weather: 0 });
  const pendingInputRef = useRef<Partial<BaperInput>>({});
  const remoteInputsRef = useRef<Map<string, BaperInput>>(new Map());
  const trackerRef = useRef(createBaperSeqTracker());
  const coinsCommittedRef = useRef(false);

  useEffect(() => { profileRef.current = profile; }, [profile]);
  useEffect(() => { cameraModeRef.current = cameraMode; }, [cameraMode]);
  useEffect(() => { rearGlanceRef.current = rearGlance; }, [rearGlance]);

  const buildCurrentInput = useCallback((): BaperInput => {
    const k = keysRef.current;
    const t = touchRef.current;
    const mods = getBaperPerformanceMods(profileRef.current.loadout);
    const gas = k['KeyW'] || k['ArrowUp'] || t.gas ? 1 : 0;
    const brake = k['KeyS'] || k['ArrowDown'] || t.brake ? 1 : 0;
    const keyLeft = k['KeyA'] || k['ArrowLeft'] || t.left ? 1 : 0;
    const keyRight = k['KeyD'] || k['ArrowRight'] || t.right ? 1 : 0;
    const turn = Math.max(-1, Math.min(1, keyLeft - keyRight + tiltSteerRef.current));
    const pending = pendingInputRef.current;
    pendingInputRef.current = {};
    return {
      forward: gas - brake,
      turn,
      boost: !!(k['Space'] || t.boost),
      hookCharge: !!(k['KeyC'] || t.hook),
      speedMul: mods.speedMul,
      turnMul: mods.turnMul,
      drainMul: mods.drainMul,
      chargeMul: mods.chargeMul,
      selectVehicle: profileRef.current.selectedVehicle,
      boardText: profileRef.current.loadout.board === 'custom' ? profileRef.current.loadout.customBoardText : undefined,
      hoodArt: profileRef.current.loadout.hoodArt,
      ledStyle: profileRef.current.loadout.lights,
      stickerStyle: profileRef.current.loadout.sticker,
      ...pending,
    };
  }, []);

  // P2P controller callbacks
  useEffect(() => {
    const unsubNames = controller.subscribeShowPlayerNames((val) => { showNamesRef.current = val; });
    const unsubHorn = controller.subscribeHorn(() => baperAudio.playSfx('horn'));
    controller.setCallbacks({
      onGameInput: (pid, payload) => {
        if (isHost) remoteInputsRef.current.set(pid, payload as BaperInput);
      },
      onGameState: (_tick, payload) => {
        if (isHost) return;
        const incoming = payload as BaperSnapshot | BaperFastDelta;
        worldRef.current = incoming.__full === false ? mergeBaperFastDelta(worldRef.current, incoming) : (incoming as BaperSnapshot);
      },
    });
    return () => {
      unsubNames();
      unsubHorn();
      baperAudio.stopBeatLoop();
    };
  }, [controller, isHost]);

  // Tilt steer listener
  useEffect(() => {
    if (!touchPrefs.tiltToSteer) { tiltSteerRef.current = 0; return; }
    const onOrient = (ev: DeviceOrientationEvent) => {
      const g = typeof ev.gamma === 'number' ? ev.gamma : 0;
      tiltSteerRef.current = Math.max(-1, Math.min(1, -g / 28));
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, [touchPrefs.tiltToSteer]);

  // Keyboard shortcuts
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      keysRef.current[e.code] = true;
      if (e.code === 'KeyH') { seqRef.current.horn += 1; pendingInputRef.current.hornSeq = seqRef.current.horn; const lp = worldRef.current.players.find((pl) => pl.id === localPlayerId); controller.broadcastHorn(lp?.x ?? 0, lp?.z ?? 0, 'car'); }
      if (e.code === 'KeyB') { seqRef.current.bomb += 1; pendingInputRef.current.soundBombSeq = seqRef.current.bomb; }
      if (e.code === 'KeyE') { seqRef.current.swVeh += 1; pendingInputRef.current.switchVehicleSeq = seqRef.current.swVeh; }
      if (e.code === 'KeyV') { orbitRef.current.yaw = 0; orbitRef.current.pitch = 0; setCameraMode((c) => ((c + 1) % 6) as CameraViewMode); }
      if (e.code === 'KeyR') setRearGlance(true);
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      if (e.code === 'KeyR') setRearGlance(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [controller, localPlayerId]);

  // Main 3D + simulation loop
  useEffect(() => {
    const hostEl = hostRef.current;
    if (!hostEl) return;
    let runtime: BaperSceneRuntime | null = null;
    try {
      runtime = createBaperSceneRuntime(hostEl, worldRef.current);
      sceneRef.current = runtime;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WebGL initialization failed';
      queueMicrotask(() => setWebglError(msg));
      return;
    }

    let raf = 0;
    let lastMs = performance.now();
    let tickCount = 0;
    let hudTimer = 0;
    const startMs = lastMs;

    const frame = (now: number) => {
      if (!runtime) return;
      const dt = Math.min(0.05, Math.max(0.008, (now - lastMs) / 1000));
      lastMs = now;
      const inp = buildCurrentInput();

      if (isHost) {
        const inputsMap = new Map(remoteInputsRef.current);
        inputsMap.set(localPlayerId, inp);
        const step = stepBaperWorld(worldRef.current, inputsMap, dt, trackerRef.current);
        worldRef.current = step.next;
        step.events.forEach((ev) => {
          if (ev.playerId !== localPlayerId && ev.type !== 'horn') return;
          if (ev.type === 'horn') {
            const hKind = profileRef.current.loadout.extraHorn === 'bus_airhorn' ? 'airhorn' : profileRef.current.loadout.extraHorn === 'musical_dhaka' ? 'musical' : 'horn';
            baperAudio.playSfx(hKind);
          } else if (ev.type === 'soundbomb') baperAudio.playSfx('soundbomb', ev.text);
          else if (ev.type === 'smash' || ev.type === 'charge' || ev.type === 'sergeant' || ev.type === 'wreck' || ev.type === 'fare' || ev.type === 'pothole' || ev.type === 'vip' || ev.type === 'sandal') {
            baperAudio.playSfx(ev.type);
          }
        });
        tickCount += 1;
        if (tickCount % 2 === 0) {
          controller.broadcastGameState(tickCount, tickCount % 20 === 0 ? step.next : buildBaperFastDelta(step.next));
        }
      } else {
        const pred = stepLocalBaperPlayer(worldRef.current, localPlayerId, inp, dt);
        if (pred) {
          inp.clientPose = { x: pred.x, z: pred.z, rotY: pred.rotY, speed: pred.speed };
          worldRef.current = { ...worldRef.current, players: worldRef.current.players.map((pl) => (pl.id === localPlayerId ? pred : pl)) };
        }
        controller.sendGameInput(inp);
      }

      try {
        runtime.update(worldRef.current, localPlayerId, profileRef.current.loadout, cameraModeRef.current, rearGlanceRef.current, showNamesRef.current, orbitRef.current.yaw, orbitRef.current.pitch, now - startMs);
      } catch (err) {
        setWebglError(err instanceof Error ? err.message : 'WebGL frame error');
        return;
      }

      const lp = worldRef.current.players.find((pl) => pl.id === localPlayerId);
      if ((worldRef.current.phase === 'FINISHED' || lp?.wrecked) && !coinsCommittedRef.current) {
        coinsCommittedRef.current = true;
        const shot = runtime.captureScreenshot();
        queueMicrotask(() => {
          if (shot) setCrashSnapshotUrl(shot);
          if (lp) {
            const reward = computeCoinsFromNationalLoss(lp.nationalLoss) + Math.max(0, lp.pocketCash - 400);
            const cur = profileRef.current;
            const updated: BaperGarageProfile = {
              ...cur,
              coins: cur.coins + reward,
              totalLifetimeLoss: cur.totalLifetimeLoss + lp.nationalLoss,
              bestRunLoss: Math.max(cur.bestRunLoss, lp.nationalLoss),
            };
            saveBaperGarageProfile(updated);
            setProfile(updated);
            setDailyTasks((prevD) => {
              const nextTasks = prevD.tasks.map((t) => {
                let add = 0;
                if (t.id === 'wrong_500') add = Math.round(lp.wrongSideMeters);
                else if (t.id === 'bomb_5') add = lp.soundBombsNearTraffic;
                else if (t.id === 'pax_2') add = lp.passengersDelivered;
                else if (t.id === 'tong_3') add = lp.tongSmashed;
                else if (t.id === 'bribe_2') add = lp.bribesPaid;
                else if (t.id === 'smash_5') add = lp.carsBikesSmashed;
                return { ...t, progress: Math.max(t.progress, Math.min(t.target, t.progress + add)) };
              });
              const nd = { ...prevD, tasks: nextTasks };
              saveDailyTasks(nd);
              return nd;
            });
          }
        });
      }

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        setSnap(worldRef.current);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      runtime?.dispose();
      sceneRef.current = null;
    };
  }, [buildCurrentInput, controller, isHost, localPlayerId, retrySeq]);

  const localPlayer = snap.players.find((pl) => pl.id === localPlayerId) || snap.players[0];
  const zoneInfo = getDhakaZoneForZ(localPlayer?.z ?? 1640);

  const handleStartMode = (mode: BaperGameMode, zone: BaperZoneId | 'random') => {
    coinsCommittedRef.current = false;
    setCrashSnapshotUrl(null);
    setSelectedZone(zone);
    setShowStandMenu(false);
    seqRef.current.startMode += 1;
    pendingInputRef.current.startMode = { mode, zone, seq: seqRef.current.startMode };
    pendingInputRef.current.setTimeOfDay = timeOfDay;
    pendingInputRef.current.setWeatherKind = weatherKind;
  };

  return (
    <LandscapeGameShell gameTitle="Baper Rasta 3D">
      <div
        className="relative h-full w-full overflow-hidden bg-slate-950 select-none"
        onPointerDown={(e) => {
          if (!(e.target instanceof HTMLCanvasElement)) return;
          orbitRef.current.active = true;
          orbitRef.current.lastX = e.clientX;
          orbitRef.current.lastY = e.clientY;
        }}
        onPointerMove={(e) => {
          if (!orbitRef.current.active) return;
          orbitRef.current.yaw = Math.max(-1.2, Math.min(1.2, orbitRef.current.yaw - (e.clientX - orbitRef.current.lastX) * 0.004));
          orbitRef.current.pitch = Math.max(-0.35, Math.min(0.45, orbitRef.current.pitch + (e.clientY - orbitRef.current.lastY) * 0.003));
          orbitRef.current.lastX = e.clientX;
          orbitRef.current.lastY = e.clientY;
        }}
        onPointerUp={() => { orbitRef.current.active = false; }}
        onPointerCancel={() => { orbitRef.current.active = false; }}
        onPointerLeave={() => { orbitRef.current.active = false; }}
      >
        <div ref={hostRef} className="h-full w-full" />
        {webglError && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center text-white">
            <h3 className="font-display text-lg font-bold text-amber-300">3D Graphics Context Unavailable</h3>
            <p className="mt-1.5 max-w-md text-xs text-slate-300">{webglError}</p>
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => { setWebglError(null); setRetrySeq((n) => n + 1); }}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Retry 3D View
              </button>
              <button
                type="button"
                onClick={onExitToLobby}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Back to Lobby
              </button>
            </div>
          </div>
        )}

        <BaperHudOverlay
          snap={snap}
          localPlayer={localPlayer}
          zoneInfo={zoneInfo}
          lifetimeLoss={profile.totalLifetimeLoss + (localPlayer?.nationalLoss || 0)}
          dailyTasks={dailyTasks}
          cameraMode={cameraMode}
          muted={muted}
          beatOn={beatOn}
          lang={lang}
          touchPrefs={touchPrefs}
          onExitToLobby={onExitToLobby}
          onOpenStandMenu={() => setShowStandMenu(true)}
          onOpenGarage={() => setShowGarage(true)}
          onOpenTouchEditor={() => setShowTouchEditor(true)}
          onCycleCamera={() => { orbitRef.current.yaw = 0; orbitRef.current.pitch = 0; setCameraMode((c) => ((c + 1) % 6) as CameraViewMode); }}
          onCycleWeather={() => {
            seqRef.current.weather += 1;
            pendingInputRef.current.weatherSeq = seqRef.current.weather;
          }}
          onToggleMute={() => { const next = !muted; setMuted(next); baperAudio.setMuted(next); if (next) setBeatOn(false); }}
          onToggleBeat={() => setBeatOn(baperAudio.toggleBeatLoop())}
          onSwitchVehicle={() => { seqRef.current.swVeh += 1; pendingInputRef.current.switchVehicleSeq = seqRef.current.swVeh; }}
          onHorn={() => { seqRef.current.horn += 1; pendingInputRef.current.hornSeq = seqRef.current.horn; controller.broadcastHorn(localPlayer?.x ?? 0, localPlayer?.z ?? 0, 'car'); }}
          onSoundBomb={() => { seqRef.current.bomb += 1; pendingInputRef.current.soundBombSeq = seqRef.current.bomb; }}
          onBribeBay={() => { seqRef.current.bribeNow += 1; pendingInputRef.current.bribeNowSeq = seqRef.current.bribeNow; }}
          onHaggle={(action) => { seqRef.current.haggle += 1; pendingInputRef.current.haggleChoice = { action, seq: seqRef.current.haggle }; }}
          onBribeChoice={(choice) => { seqRef.current.bribe += 1; pendingInputRef.current.bribeChoice = { choice, seq: seqRef.current.bribe }; }}
          onSetRearGlance={setRearGlance}
          onSetTouchControl={(k, v) => { touchRef.current[k] = v; }}
        />

        {showGarage && (
          <BaperGarageModal
            profile={profile}
            accentHex={localPlayer?.color || '#22c55e'}
            lang={lang}
            onUpdateProfile={setProfile}
            onClose={() => { setShowGarage(false); if (returnToStartAfterGarage) { setReturnToStartAfterGarage(false); setShowStandMenu(true); } }}
          />
        )}

        {showStandMenu && (
          <BaperStartModal
            selectedZone={selectedZone}
            timeOfDay={timeOfDay}
            weatherKind={weatherKind}
            dailyTasks={dailyTasks}
            profile={profile}
            lang={lang}
            isHost={isHost}
            onSelectZone={setSelectedZone}
            onChangeTime={(t) => { setTimeOfDay(t); pendingInputRef.current.setTimeOfDay = t; }}
            onChangeWeather={(w) => { setWeatherKind(w); pendingInputRef.current.setWeatherKind = w; }}
            onToggleLang={() => { const n: DhakaLang = lang === 'bn' ? 'en' : 'bn'; setLang(n); saveSavedLang(n); }}
            onClaimTask={(tid) => {
              const target = dailyTasks.tasks.find((t) => t.id === tid);
              if (!target || target.claimed || target.progress < target.target) return;
              const nextProfile = { ...profile, coins: profile.coins + target.rewardPocket };
              saveBaperGarageProfile(nextProfile);
              setProfile(nextProfile);
              const nd = { ...dailyTasks, tasks: dailyTasks.tasks.map((t) => (t.id === tid ? { ...t, claimed: true } : t)) };
              saveDailyTasks(nd);
              setDailyTasks(nd);
            }}
            onStartMode={handleStartMode}
            onOpenGarage={() => { setShowStandMenu(false); setReturnToStartAfterGarage(true); setShowGarage(true); }}
            onClose={() => setShowStandMenu(false)}
          />
        )}

        {showTouchEditor && (
          <BaperTouchEditorModal
            prefs={touchPrefs}
            lang={lang}
            onChange={(np) => { setTouchPrefs(np); saveTouchHudPrefs(np); }}
            onClose={() => setShowTouchEditor(false)}
          />
        )}

        {snap.phase === 'FINISHED' && (
          <DainikJanjotModal
            snap={snap}
            localPlayer={localPlayer}
            lifetimeLoss={profile.totalLifetimeLoss}
            crashSnapshotUrl={crashSnapshotUrl}
            lang={lang}
            isHost={isHost}
            onRestart={() => handleStartMode(snap.mode, selectedZone)}
            onOpenGarage={() => setShowGarage(true)}
            onExitToLobby={onExitToLobby}
          />
        )}
      </div>
    </LandscapeGameShell>
  );
}
