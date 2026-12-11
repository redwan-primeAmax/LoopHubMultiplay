'use client';

import React, { useState } from 'react';
import { CheckCircle2, Play, ShieldCheck, XCircle } from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { MAX_PLAYERS, PLAYER_PALETTE, PlayerInfo } from '@/lib/p2p/types';
import {
  acceptOfferCreateAnswer,
  createHostOffer,
  finalizeHostWithAnswer,
} from '@/lib/p2p/webrtcPeer';
import { decodeSignalToken, inspectSdpCandidates } from '@/lib/p2p/sdpCodec';
import {
  createInitialSubwayWorld,
  generateSubwayTrack,
  stepSubwayWorld,
} from '@/games/subway-dash/engine';
import {
  createInitialOpenWorld,
  generateCityLayout,
  stepOpenWorld,
} from '@/games/open-world/engine';
import { createInitialBumperWorld, stepBumperWorld } from '@/games/bumper-ring/engine';
import {
  createBaperSeqTracker,
  createInitialBaperWorld,
  stepBaperWorld,
} from '@/games/baper-rasta/engine';

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
  durationMs: number;
}

export default function MultiplayerTestPanel() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<TestResult[]>([]);

  const runDiagnostics = async () => {
    setRunning(true);
    const out: TestResult[] = [];

    // 1. 10-Player Room Sync + Subway Dash 3D Staggered Anti-Overlap Check
    const t1Start = performance.now();
    const controllers: LocalMultiplayerController[] = [];
    try {
      const testCode = `T${Math.floor(100 + Math.random() * 899)}`;
      const host = new LocalMultiplayerController();
      controllers.push(host);
      host.createHostRoom('Host-P1', 'subway-dash', testCode, { skipPeerJs: true });

      const guestReceivesState = new Set<string>();
      const guestStarts = new Set<string>();
      const receivedInputs = new Map<string, number>();

      host.setCallbacks({
        onGameInput: (playerId) => {
          receivedInputs.set(playerId, (receivedInputs.get(playerId) || 0) + 1);
        },
      });

      for (let i = 2; i <= MAX_PLAYERS; i++) {
        const guest = new LocalMultiplayerController({
          onGameStart: () => guestStarts.add(guest.localId),
          onGameState: (_tick, payload) => {
            const snap = payload as { runners?: unknown[] };
            if (snap?.runners?.length === MAX_PLAYERS) {
              guestReceivesState.add(guest.localId);
            }
          },
        });
        controllers.push(guest);
        await guest.joinBroadcastRoom(testCode, `Player-${i}`);
        guest.setLocalReady(true);
      }

      if (host.room?.players.length !== MAX_PLAYERS) {
        throw new Error(`Expected 10 players, got ${host.room?.players.length}`);
      }

      host.startGame(4242);
      const track = generateSubwayTrack(4242);
      let world = createInitialSubwayWorld(host.room.players, 4242);
      world = { ...world, phase: 'RACING', countdownSec: 0 };

      for (let i = 1; i < controllers.length; i++) {
        controllers[i].sendGameInput({ jump: true, right: i % 2 === 0 });
      }
      await new Promise((r) => setTimeout(r, 80));

      for (let tick = 1; tick <= 5; tick++) {
        world = stepSubwayWorld(world, track, new Map(), 0.033).next;
        host.broadcastGameState(tick, world);
      }
      await new Promise((r) => setTimeout(r, 120));

      // Verify zero body overlap on the same track!
      for (let i = 0; i < world.runners.length; i++) {
        for (let j = i + 1; j < world.runners.length; j++) {
          const a = world.runners[i];
          const b = world.runners[j];
          if (Math.abs(a.laneX - b.laneX) < 0.8 && Math.abs(a.z - b.z) < 1.2) {
            throw new Error('Detected runner body overlap on same track');
          }
        }
      }

      if (guestStarts.size !== 9 || receivedInputs.size !== 9 || guestReceivesState.size !== 9) {
        throw new Error(`Sync mismatch: starts=${guestStarts.size}, inputs=${receivedInputs.size}, states=${guestReceivesState.size}`);
      }

      out.push({
        id: 'subway-10p',
        name: 'Subway Dash 3D · 10-Player Sync & Anti-Overlap',
        passed: true,
        detail: '10/10 players joined · 3-track staggered spacing verified · 9/9 guests synced live',
        durationMs: Math.round(performance.now() - t1Start),
      });
    } catch (err) {
      out.push({
        id: 'subway-10p',
        name: 'Subway Dash 3D · 10-Player Sync & Anti-Overlap',
        passed: false,
        detail: err instanceof Error ? err.message : 'Test failed',
        durationMs: Math.round(performance.now() - t1Start),
      });
    } finally {
      controllers.forEach((c) => c.disconnect());
    }

    // 2. Metro Open World & Bumper Ring 3D 10-Player Engine Verification
    const t2Start = performance.now();
    try {
      const players: PlayerInfo[] = Array.from({ length: MAX_PLAYERS }, (_, i) => ({
        id: `p_${i + 1}`,
        slot: i + 1,
        name: `P${i + 1}`,
        color: PLAYER_PALETTE[i].hex,
        kind: i === 0 ? 'host' : 'bot',
        ready: true,
        connected: true,
        pingMs: 0,
      }));

      // Indian Bikes 3D vehicle riding + cheat code spawn check
      const city = generateCityLayout(555);
      const cmdSeq = new Map<string, number>();
      let ow = createInitialOpenWorld(players, 555);
      ow.players[0].x = ow.vehicles[0].x + 1.5;
      ow.players[0].z = ow.vehicles[0].z;
      ow = stepOpenWorld(
        ow,
        city,
        new Map([
          [
            'p_1',
            {
              forward: 0,
              turn: 0,
              toggleVehicle: true,
              command: { kind: 'cheat', value: '8000', seq: 1 },
            },
          ],
        ]),
        0.033,
        cmdSeq
      ).next;
      if (ow.players[0].vehicleId !== ow.vehicles[0].id) {
        throw new Error('Bangladesh Bikes Driving 3D player failed to mount bike');
      }
      if (!ow.vehicles.some((v) => v.category === 'helicopter' && v.spawnedByCheat)) {
        throw new Error('Cheat code 8000 failed to spawn Helicopter');
      }
      const startX = ow.vehicles[0].x;
      const startZ = ow.vehicles[0].z;
      for (let s = 0; s < 15; s++) {
        ow = stepOpenWorld(
          ow,
          city,
          new Map([['p_1', { forward: 1, turn: 0, boost: true, wheelie: true }]]),
          0.033,
          cmdSeq
        ).next;
      }
      if (Math.hypot(ow.vehicles[0].x - startX, ow.vehicles[0].z - startZ) < 1) {
        throw new Error('Bangladesh Bikes Driving 3D motorcycle did not move');
      }

      // Bumper Ring 3D 10-kart simulation
      let br = createInitialBumperWorld(players);
      br = { ...br, phase: 'PLAYING', countdownSec: 0 };
      for (let s = 0; s < 25; s++) {
        br = stepBumperWorld(br, new Map([['p_1', { moveX: 0.3, moveZ: -1, ram: s === 2 }]]), 0.033).next;
      }
      if (br.karts.length !== 10 || br.arenaRadius >= 24) {
        throw new Error('Bumper Ring 3D shrinking arena check failed');
      }

      // Baper Rasta 3D 10-player Dhaka chaos simulation
      let bp = createInitialBaperWorld(players, 777);
      const bpTracker = createBaperSeqTracker();
      bp.players[0].x = -5.5; // Drive Wrong Side (2x)
      for (let s = 0; s < 20; s++) {
        bp = stepBaperWorld(
          bp,
          new Map([
            [
              'p_1',
              {
                forward: 1,
                turn: 0,
                boost: true,
                soundBombSeq: s === 2 ? 1 : 0,
                switchVehicleSeq: s === 10 ? 1 : 0,
              },
            ],
          ]),
          0.033,
          bpTracker
        ).next;
      }
      if (bp.players[0].nationalLoss <= 0 || bp.players[0].vehicleType !== 'cng') {
        throw new Error('Baper Rasta 3D chaos/vehicle switch check failed');
      }

      out.push({
        id: 'worlds-check',
        name: 'BD Bikes 3D, Baper Rasta 3D & Bumper Ring Physics',
        passed: true,
        detail: 'BD3D phone/bike, Baper Rasta 10P chaos & Bumper Ring arena verified',
        durationMs: Math.round(performance.now() - t2Start),
      });
    } catch (err) {
      out.push({
        id: 'worlds-check',
        name: 'BD Bikes 3D, Baper Rasta 3D & Bumper Ring Physics',
        passed: false,
        detail: err instanceof Error ? err.message : 'Engine verification failed',
        durationMs: Math.round(performance.now() - t2Start),
      });
    }

    // 3. Zero-Server WebRTC Offer/Answer Handshake
    const t3Start = performance.now();
    let hostPc: RTCPeerConnection | null = null;
    let guestPc: RTCPeerConnection | null = null;
    try {
      const invite = await createHostOffer(
        {
          inviteId: 'diag_1',
          roomCode: '9999',
          hostName: 'DiagHost',
          gameId: 'subway-dash',
        },
        { usePublicStun: false, gatherTimeoutMs: 550 }
      );
      hostPc = invite.pc;
      const decodedOffer = decodeSignalToken(invite.offerToken);
      const summary = inspectSdpCandidates(invite.sdp);

      const guestSession = await acceptOfferCreateAnswer(
        invite.offerToken,
        'DiagGuest',
        { usePublicStun: false, gatherTimeoutMs: 550 }
      );
      guestPc = guestSession.pc;
      const decodedAnswer = decodeSignalToken(guestSession.answerToken);
      if (decodedOffer.t !== 'o' || decodedAnswer.t !== 'a') {
        throw new Error('SDP token codec mismatch');
      }

      if (summary.hostCount > 0 || summary.srflxCount > 0) {
        const [hostPair, guestChannel] = await Promise.all([
          finalizeHostWithAnswer(invite, guestSession.answerToken),
          guestSession.waitForChannel(),
        ]);
        const echoed = await new Promise<string>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('DataChannel ping timeout')), 3000);
          guestChannel.onmessage = (ev) => {
            if (ev.data === 'PING_TEST') guestChannel.send('PONG_TEST');
          };
          hostPair.channel.onmessage = (ev) => {
            if (ev.data === 'PONG_TEST') {
              clearTimeout(timer);
              resolve(ev.data);
            }
          };
          hostPair.channel.send('PING_TEST');
        });
        if (echoed !== 'PONG_TEST') throw new Error('Echo mismatch');
        out.push({
          id: 'webrtc-p2p',
          name: 'Zero-Server WebRTC WiFi/Hotspot P2P',
          passed: true,
          detail: `Direct DataChannel open · ${summary.hostCount} local ICE candidates · Offer ${invite.offerToken.length} chars`,
          durationMs: Math.round(performance.now() - t3Start),
        });
      } else {
        await invite.pc.setRemoteDescription({ type: 'answer', sdp: decodedAnswer.s });
        out.push({
          id: 'webrtc-p2p',
          name: 'Zero-Server WebRTC Offer/Answer Codec',
          passed: true,
          detail: `Offer (${invite.offerToken.length}c) & Answer (${guestSession.answerToken.length}c) negotiated cleanly`,
          durationMs: Math.round(performance.now() - t3Start),
        });
      }
    } catch (err) {
      out.push({
        id: 'webrtc-p2p',
        name: 'Zero-Server WebRTC WiFi/Hotspot P2P',
        passed: false,
        detail: err instanceof Error ? err.message : 'WebRTC test failed',
        durationMs: Math.round(performance.now() - t3Start),
      });
    } finally {
      hostPc?.close();
      guestPc?.close();
    }

    setResults(out);
    setRunning(false);
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-[#131C31] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            10-Player Multiplayer Diagnostics
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Tests 10-player sync, Subway Dash anti-overlap, Open World car physics, Bumper Ring arena, and zero-server WebRTC pairing.
          </p>
        </div>
        <button
          type="button"
          onClick={runDiagnostics}
          disabled={running}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="h-3.5 w-3.5" />
          {running ? 'Running Tests...' : 'Run 10-Player Test'}
        </button>
      </div>

      {results.length > 0 ? (
        <div className="mt-4 space-y-2.5">
          {results.map((r) => (
            <div
              key={r.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                r.passed
                  ? 'border-emerald-500/30 bg-emerald-500/10'
                  : 'border-rose-500/30 bg-rose-500/10'
              }`}
            >
              <div className="flex items-start gap-3">
                {r.passed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                )}
                <div>
                  <p className="text-sm font-semibold text-white">{r.name}</p>
                  <p className="mt-0.5 text-xs text-slate-300">{r.detail}</p>
                </div>
              </div>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                {r.passed ? 'PASS' : 'FAIL'} · {r.durationMs}ms
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-slate-500" />
          Run the live diagnostics suite to verify all 4 games and 10-player local P2P sync.
        </div>
      )}
    </section>
  );
}
