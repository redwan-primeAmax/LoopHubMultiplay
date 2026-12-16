'use client';

import React from 'react';
import LandscapeGameShell from '@/components/LandscapeGameShell';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { RoomState } from '@/lib/p2p/types';

interface WatchCar3DProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
  isHost: boolean;
  onExitToLobby: () => void;
}

export default function WatchCar3D({ onExitToLobby }: WatchCar3DProps) {
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
  const godotUrl = `${basePath}/games/watch-car-godot/index.html`;

  return (
    <LandscapeGameShell gameTitle="Watch Car: Battle League (Godot)">
      <div className="relative h-full w-full overflow-hidden rounded-2xl bg-slate-950">
        <iframe
          src={godotUrl}
          title="Watch Car: Battle League — Godot Engine"
          className="h-full w-full border-0"
          allow="autoplay; fullscreen"
        />
        <button
          type="button"
          onClick={onExitToLobby}
          className="absolute right-3 top-2.5 z-20 rounded-lg border border-white/20 bg-slate-950/80 px-3 py-1 text-xs font-bold text-slate-200 backdrop-blur hover:bg-slate-800"
        >
          লবিতে ফিরুন
        </button>
      </div>
    </LandscapeGameShell>
  );
}
