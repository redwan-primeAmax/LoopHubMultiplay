'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LocalMultiplayerController } from './roomController';
import { DiscoveredLocalRoom, RoomState } from './types';

export function useLocalRoomDiscovery(enabled = true): {
  rooms: DiscoveredLocalRoom[];
  scanning: boolean;
  hasScanned: boolean;
  scanNow: () => void;
} {
  const [rooms, setRooms] = useState<DiscoveredLocalRoom[]>([]);
  const [scanning, setScanning] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const scanCleanupRef = useRef<(() => void) | null>(null);

  const stopActiveScan = useCallback(() => {
    scanCleanupRef.current?.();
    scanCleanupRef.current = null;
  }, []);

  const scanNow = useCallback(() => {
    if (!enabled) return;
    stopActiveScan();
    setScanning(true);
    setHasScanned(true);

    let cancelled = false;
    const localMap = new Map<string, DiscoveredLocalRoom>();
    const lanMap = new Map<string, DiscoveredLocalRoom>();

    const publish = () => {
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
      setRooms(list);
    };

    let ch: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel('lanplay_discovery');
      ch.onmessage = (ev: MessageEvent<DiscoveredLocalRoom>) => {
        const data = ev.data;
        if (!data?.roomCode) return;
        localMap.set(data.roomCode, { ...data, lastSeen: Date.now(), sameLan: true });
        publish();
      };
      // Actively ping hosts to respond immediately during scan
      try {
        ch.postMessage({ type: 'DISCOVERY_PROBE' });
      } catch {
        // Ignore
      }
    }

    const roomsApi = process.env.NEXT_PUBLIC_ROOMS_API?.trim();
    if (roomsApi) {
      void fetch(roomsApi, { cache: 'no-store' })
        .then((res) => (res.ok ? (res.json() as Promise<{ rooms?: DiscoveredLocalRoom[] }>) : null))
        .then((json) => {
          if (cancelled || !json?.rooms) return;
          for (const r of json.rooms) {
            if (r?.roomCode) lanMap.set(r.roomCode, r);
          }
          publish();
        })
        .catch(() => {});
    }

    const finishTimer = window.setTimeout(() => {
      if (cancelled) return;
      publish();
      setScanning(false);
      ch?.close();
      ch = null;
      scanCleanupRef.current = null;
    }, 2400);

    scanCleanupRef.current = () => {
      cancelled = true;
      window.clearTimeout(finishTimer);
      ch?.close();
      ch = null;
      setScanning(false);
    };
  }, [enabled, stopActiveScan]);

  useEffect(() => {
    return () => {
      stopActiveScan();
    };
  }, [stopActiveScan]);

  return {
    rooms: enabled ? rooms : [],
    scanning: enabled && scanning,
    hasScanned: enabled && hasScanned,
    scanNow,
  };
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
