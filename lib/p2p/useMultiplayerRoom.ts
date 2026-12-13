'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LocalMultiplayerController } from './roomController';
import { DiscoveredLocalRoom, RoomState } from './types';

export function useLocalRoomDiscovery(enabled = true): {
  rooms: DiscoveredLocalRoom[];
  scanning: boolean;
} {
  const [rooms, setRooms] = useState<DiscoveredLocalRoom[]>([]);
  const [scanning, setScanning] = useState(enabled);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setScanning(true);
    });

    const localMap = new Map<string, DiscoveredLocalRoom>();
    const lanMap = new Map<string, DiscoveredLocalRoom>();
    let lastSig = '';

    const publishIfChanged = () => {
      if (cancelled) return;
      const merged = new Map<string, DiscoveredLocalRoom>();
      for (const [code, info] of lanMap.entries()) {
        merged.set(code, info);
      }
      for (const [code, info] of localMap.entries()) {
        merged.set(code, { ...info, sameLan: true });
      }
      const list = Array.from(merged.values()).sort((a, b) => {
        if (Boolean(a.sameLan) !== Boolean(b.sameLan)) return a.sameLan ? -1 : 1;
        return b.lastSeen - a.lastSeen;
      });
      const sig = list
        .map(
          (r) =>
            `${r.roomCode}:${r.gameId}:${r.playerCount}:${r.phase}:${r.hostName}:${r.sameLan ? 1 : 0}`
        )
        .join('|');
      if (sig !== lastSig) {
        lastSig = sig;
        setRooms(list);
      }
    };

    // 1) Same-device instant discovery via BroadcastChannel
    let ch: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel('lanplay_discovery');
      ch.onmessage = (ev: MessageEvent<DiscoveredLocalRoom>) => {
        const data = ev.data;
        if (!data?.roomCode) return;
        localMap.set(data.roomCode, { ...data, lastSeen: Date.now(), sameLan: true });
        publishIfChanged();
      };
    }

    // 2) Optional external LAN/WiFi discovery endpoint if configured
    const roomsApi = process.env.NEXT_PUBLIC_ROOMS_API?.trim();
    const pollLanRooms = async () => {
      if (cancelled || !roomsApi) return;
      try {
        const res = await fetch(roomsApi, { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { rooms?: DiscoveredLocalRoom[] };
        lanMap.clear();
        if (Array.isArray(json.rooms)) {
          for (const r of json.rooms) {
            if (r?.roomCode) {
              lanMap.set(r.roomCode, r);
            }
          }
        }
        publishIfChanged();
      } catch {
        // Offline or unreachable — BroadcastChannel still works seamlessly
      }
    };

    if (roomsApi) {
      void pollLanRooms();
    }
    const pollTimer = roomsApi
      ? setInterval(() => {
          void pollLanRooms();
        }, 2500)
      : null;

    const prune = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [code, info] of localMap.entries()) {
        if (now - info.lastSeen > 5000) {
          localMap.delete(code);
          changed = true;
        }
      }
      if (changed) {
        publishIfChanged();
      }
    }, 2000);

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      clearInterval(prune);
      ch?.close();
    };
  }, [enabled]);

  return { rooms: enabled ? rooms : [], scanning: enabled && scanning };
}

const EMPTY_PACKET_STATS = { sentCount: 0, receivedCount: 0 };

export function useMultiplayerRoom() {
  const [controller] = useState(() => new LocalMultiplayerController());

  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inputHandlerRef = useRef<
    ((playerId: string, payload: unknown, seq: number) => void) | null
  >(null);
  const stateHandlerRef = useRef<((tick: number, payload: unknown) => void) | null>(null);
  const startHandlerRef = useRef<((gameId: string, seed: number) => void) | null>(null);
  const returnLobbyHandlerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    controller.setCallbacks({
      onRoomChange: (next) => setRoom(next),
      onError: (msg) => setError(msg),
      onGameInput: (playerId, payload, seq) => inputHandlerRef.current?.(playerId, payload, seq),
      onGameState: (tick, payload) => stateHandlerRef.current?.(tick, payload),
      onGameStart: (gameId, seed) => startHandlerRef.current?.(gameId, seed),
      onReturnLobby: () => returnLobbyHandlerRef.current?.(),
    });

    return () => {
      controller.disconnect();
    };
  }, [controller]);

  const setGameHandlers = useCallback(
    (handlers: {
      onGameInput?: (playerId: string, payload: unknown, seq: number) => void;
      onGameState?: (tick: number, payload: unknown) => void;
      onGameStart?: (gameId: string, seed: number) => void;
      onReturnLobby?: () => void;
    }) => {
      inputHandlerRef.current = handlers.onGameInput ?? null;
      stateHandlerRef.current = handlers.onGameState ?? null;
      startHandlerRef.current = handlers.onGameStart ?? null;
      returnLobbyHandlerRef.current = handlers.onReturnLobby ?? null;
    },
    []
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    controller,
    localPlayerId: controller.localId,
    room,
    isHost: room?.hostId === controller.localId,
    error,
    clearError,
    packetStats: EMPTY_PACKET_STATS,
    setGameHandlers,
  };
}
