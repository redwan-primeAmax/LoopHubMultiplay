'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LocalMultiplayerController } from './roomController';
import { DiscoveredLocalRoom, RoomState } from './types';

export function useLocalRoomDiscovery(enabled = true): DiscoveredLocalRoom[] {
  const [rooms, setRooms] = useState<DiscoveredLocalRoom[]>([]);

  useEffect(() => {
    if (!enabled || typeof BroadcastChannel === 'undefined') {
      return;
    }
    const ch = new BroadcastChannel('lanplay_discovery');
    const map = new Map<string, DiscoveredLocalRoom>();
    let lastSig = '';

    const publishIfChanged = () => {
      const list = Array.from(map.values()).sort((a, b) => a.roomCode.localeCompare(b.roomCode));
      const sig = list
        .map((r) => `${r.roomCode}:${r.gameId}:${r.playerCount}:${r.phase}:${r.hostName}`)
        .join('|');
      if (sig !== lastSig) {
        lastSig = sig;
        setRooms(list);
      }
    };

    ch.onmessage = (ev: MessageEvent<DiscoveredLocalRoom>) => {
      const data = ev.data;
      if (!data?.roomCode) return;
      map.set(data.roomCode, { ...data, lastSeen: Date.now() });
      publishIfChanged();
    };

    const prune = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [code, info] of map.entries()) {
        if (now - info.lastSeen > 4500) {
          map.delete(code);
          changed = true;
        }
      }
      if (changed) {
        publishIfChanged();
      }
    }, 2000);

    return () => {
      clearInterval(prune);
      ch.close();
    };
  }, [enabled]);

  return enabled ? rooms : [];
}

const EMPTY_PACKET_STATS = { sentCount: 0, receivedCount: 0 };

export function useMultiplayerRoom() {
  const [controller] = useState(() => new LocalMultiplayerController());

  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inputHandlerRef = useRef<((playerId: string, payload: unknown, seq: number) => void) | null>(null);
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
