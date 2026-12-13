'use client';

import React, { useEffect, useState } from 'react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { ActivityLogEntry } from '@/lib/p2p/types';

interface GameActivityLogProps {
  controller: LocalMultiplayerController;
}

const LOG_VISIBLE_MS = 8000;

/**
 * Left-side plain-text activity feed during gameplay.
 * Strictly plain text only — NO background and NO border, with crisp dark text-shadow for readability.
 */
export default function GameActivityLog({ controller }: GameActivityLogProps) {
  const [entries, setEntries] = useState<ActivityLogEntry[]>(() => controller.getActivityLogs());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setEntries(controller.getActivityLogs());
    const unsub = controller.subscribeActivityLog((next) => {
      setEntries(next);
      setNow(Date.now());
    });
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [controller]);

  const visible = entries.filter((e) => now - e.createdAt < LOG_VISIBLE_MS).slice(-5);
  if (visible.length === 0) return null;

  return (
    <div
      data-testid="game-activity-log"
      className="pointer-events-none fixed left-3 top-20 z-[55] flex max-w-[240px] sm:max-w-[300px] flex-col gap-1 select-none"
    >
      {visible.map((entry) => (
        <p
          key={entry.id}
          className="text-left text-[11px] sm:text-xs font-semibold leading-snug tracking-tight"
          style={{
            color: entry.color || '#F8FAFC',
            textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.85)',
          }}
        >
          {entry.text}
        </p>
      ))}
    </div>
  );
}
