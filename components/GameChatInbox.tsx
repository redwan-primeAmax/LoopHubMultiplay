'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Crown,
  MessageSquare,
  Mic,
  MoreVertical,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  UserX,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { AntiCheatReport, ChatMessage, RoomState } from '@/lib/p2p/types';

interface GameChatInboxProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
}

const MAX_VOICE_SEC = 35;

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(mime)
    ) {
      return mime;
    }
  }
  return '';
}

function dataUrlToBlobUrl(dataUrl: string, fallbackMime?: string): string | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const b64 = dataUrl.slice(commaIdx + 1);
    const match = /^data:([^;]+)/i.exec(header);
    const mime = match?.[1] || fallbackMime || 'audio/webm';
    const binary = window.atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return window.btoa(binary);
}

export default function GameChatInbox({
  controller,
  room,
  localPlayerId,
}: GameChatInboxProps) {
  const [activePanel, setActivePanel] = useState<'none' | 'chat' | 'menu' | 'status' | 'players'>(
    'none'
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => controller.getChatHistory());
  const [unreadCount, setUnreadCount] = useState(0);
  const [draft, setDraft] = useState('');
  const [autoPlayVoice, setAutoPlayVoice] = useState(true);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [incomingToast, setIncomingToast] = useState<ChatMessage | null>(null);

  // Anti-cheat scan state
  const [scanning, setScanning] = useState(false);
  const [scanReport, setScanReport] = useState<AntiCheatReport | null>(null);

  const isHost = room.hostId === localPlayerId;
  const chatOpen = activePanel === 'chat';
  const activePanelRef = useRef(activePanel);
  const autoPlayRef = useRef(autoPlayVoice);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlCacheRef = useRef<Map<string, string>>(new Map());
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activePanelRef.current = activePanel;
  }, [activePanel]);

  useEffect(() => {
    autoPlayRef.current = autoPlayVoice;
  }, [autoPlayVoice]);

  const humanPlayers = useMemo(
    () => room.players.filter((p) => p.kind !== 'bot'),
    [room.players]
  );

  const getPlayableUrl = useCallback((msg: ChatMessage): string | null => {
    if (!msg.audioDataUrl) return null;
    const cached = blobUrlCacheRef.current.get(msg.id);
    if (cached) return cached;
    const blobUrl = dataUrlToBlobUrl(msg.audioDataUrl, msg.audioMime);
    if (blobUrl) {
      blobUrlCacheRef.current.set(msg.id, blobUrl);
      return blobUrl;
    }
    return msg.audioDataUrl;
  }, []);

  const playVoiceMessage = useCallback(
    (msg: ChatMessage, forcePlay = false) => {
      const src = getPlayableUrl(msg);
      if (!src) return;
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
      if (!forcePlay && playingId === msg.id) {
        setPlayingId(null);
        return;
      }
      try {
        const audio = new Audio();
        audio.preload = 'auto';
        audio.src = src;
        activeAudioRef.current = audio;
        setPlayingId(msg.id);
        audio.onended = () => {
          if (activeAudioRef.current === audio) {
            activeAudioRef.current = null;
            setPlayingId(null);
          }
        };
        audio.onerror = () => {
          if (activeAudioRef.current === audio) {
            activeAudioRef.current = null;
            setPlayingId(null);
          }
        };
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          void p.catch(() => {
            if (activeAudioRef.current === audio) {
              activeAudioRef.current = null;
              setPlayingId(null);
            }
          });
        }
      } catch {
        setPlayingId(null);
      }
    },
    [getPlayableUrl, playingId]
  );

  useEffect(() => {
    const unsubChat = controller.subscribeChat((msg, history) => {
      setMessages(history);
      const isFromOtherHuman = msg.senderId !== localPlayerId;
      if (isFromOtherHuman) {
        if (activePanelRef.current !== 'chat') {
          setUnreadCount((c) => Math.min(99, c + 1));
          setIncomingToast(msg);
          if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(() => setIncomingToast(null), 4000);
        }
        if (msg.kind === 'voice' && msg.audioDataUrl && autoPlayRef.current) {
          playVoiceMessage(msg, true);
        }
      }
    });

    const unsubScan = controller.subscribeAntiCheatReport((report) => {
      setScanReport(report);
      setScanning(false);
    });

    return () => {
      unsubChat();
      unsubScan();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [controller, localPlayerId, playVoiceMessage]);

  useEffect(() => {
    if (chatOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, chatOpen]);

  const stopRecordingStream = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setRecording(false);
    setRecordSec(0);
  }, []);

  useEffect(() => {
    const cache = blobUrlCacheRef.current;
    return () => {
      stopRecordingStream();
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, [stopRecordingStream]);

  const stopAndSendVoice = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.requestData?.();
        rec.stop();
      } catch {
        stopRecordingStream();
      }
    } else {
      stopRecordingStream();
    }
  }, [stopRecordingStream]);

  const startVoiceRecording = async () => {
    setMicError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      mediaStreamRef.current = stream;
      recordChunksRef.current = [];
      const mimeType = pickSupportedAudioMime();
      let recorder: MediaRecorder;
      try {
        const options: MediaRecorderOptions = mimeType
          ? { mimeType, audioBitsPerSecond: 14000 }
          : { audioBitsPerSecond: 14000 };
        recorder = new MediaRecorder(stream, options);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      mediaRecorderRef.current = recorder;
      recordStartRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const elapsedSec = Math.max(
          1,
          Math.min(MAX_VOICE_SEC, Math.round((Date.now() - recordStartRef.current) / 1000))
        );
        const blobType = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
        const chunks = recordChunksRef.current;
        recordChunksRef.current = [];
        stopRecordingStream();

        const blob = new Blob(chunks, { type: blobType });
        if (blob.size < 80) {
          setMicError('Voice clip was empty. Speak closer to the mic and try again.');
          return;
        }
        void blob
          .arrayBuffer()
          .then((buf) => {
            const base64 = arrayBufferToBase64(buf);
            const sent = controller.sendChatMessage({
              kind: 'voice',
              audioBase64: base64,
              audioMime: blobType,
              durationSec: elapsedSec,
            });
            if (!sent) {
              setMicError('Voice clip exceeded limit. Try a slightly shorter message.');
            }
          })
          .catch(() => {
            setMicError('Could not encode voice clip.');
          });
      };

      // Timeslice 250ms guarantees continuous audio flushing on Android/DuckDuckGo/Safari
      recorder.start(250);
      setRecording(true);
      setRecordSec(1);

      recordTimerRef.current = window.setInterval(() => {
        const sec = Math.max(1, Math.ceil((Date.now() - recordStartRef.current) / 1000));
        setRecordSec(Math.min(MAX_VOICE_SEC, sec));
        if (sec >= MAX_VOICE_SEC) {
          stopAndSendVoice();
        }
      }, 250);
    } catch {
      stopRecordingStream();
      setMicError('Microphone permission blocked. Allow mic access in browser settings.');
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    controller.sendChatMessage({ kind: 'text', text: clean });
    setDraft('');
  };

  const triggerStatusScan = () => {
    setActivePanel('status');
    setScanning(true);
    window.setTimeout(() => {
      const immediate = controller.requestAntiCheatScan();
      if (immediate) {
        setScanReport(immediate);
        setScanning(false);
      } else {
        // Fallback timeout if host doesn't respond within 1.5s
        window.setTimeout(() => {
          setScanning((still) => {
            if (still) {
              setScanReport(controller.computeAntiCheatReport());
            }
            return false;
          });
        }, 1400);
      }
    }, 550);
  };

  return (
    <div className="pointer-events-none fixed top-2 left-1/2 z-[65] flex -translate-x-1/2 flex-col items-center gap-1.5">
      {/* Compact Top-Bar Controls: Chat Button + ⋮ More Button */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          data-testid="game-inbox-btn"
          aria-label="Open Player Inbox"
          title="Player Text & Voice Inbox (Humans Only)"
          onClick={() =>
            setActivePanel((p) => {
              const next = p === 'chat' ? 'none' : 'chat';
              if (next === 'chat') {
                setUnreadCount(0);
                setIncomingToast(null);
              }
              return next;
            })
          }
          className={`relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border shadow-xl transition-transform active:scale-95 ${
            chatOpen
              ? 'border-amber-300 bg-amber-500 text-slate-950'
              : 'border-white/20 bg-[#070D19]/92 text-white hover:border-amber-400/70 hover:text-amber-300'
          }`}
        >
          <MessageSquare className="h-4 w-4 sm:h-5 sm:w-5" />
          {unreadCount > 0 && !chatOpen && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-black text-white shadow">
              {unreadCount}
            </span>
          )}
          {playingId && !chatOpen && (
            <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
          )}
        </button>

        {/* Three-Dot (⋮) More Menu Button beside Chat */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="game-more-btn"
          aria-label="More Options: Anti-Cheat Status & Players"
          title="Status Scan & Players"
          onClick={() =>
            setActivePanel((p) =>
              p === 'menu' || p === 'status' || p === 'players' ? 'none' : 'menu'
            )
          }
          className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border shadow-xl transition-transform active:scale-95 ${
            activePanel === 'menu' || activePanel === 'status' || activePanel === 'players'
              ? 'border-amber-300 bg-amber-500 text-slate-950'
              : 'border-white/20 bg-[#070D19]/92 text-white hover:border-amber-400/70 hover:text-amber-300'
          }`}
        >
          <MoreVertical className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>

        {/* Quick Live Incoming Preview Banner (when collapsed) */}
        {incomingToast && activePanel === 'none' && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              if (incomingToast.kind === 'voice') {
                playVoiceMessage(incomingToast, true);
              }
              setUnreadCount(0);
              setIncomingToast(null);
              setActivePanel('chat');
            }}
            className="flex max-w-[180px] sm:max-w-[215px] items-center gap-1.5 rounded-xl border border-amber-400/50 bg-[#070D19]/95 px-2.5 py-1.5 text-left text-[11px] text-white shadow-xl"
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: incomingToast.senderColor }}
            />
            <span className="truncate font-semibold text-amber-300">
              {incomingToast.senderName}:
            </span>
            <span className="truncate text-slate-200">
              {incomingToast.kind === 'voice'
                ? `Voice (${incomingToast.durationSec ?? 1}s)`
                : incomingToast.text}
            </span>
          </button>
        )}
      </div>

      {/* ⋮ Quick Action Dropdown */}
      {activePanel === 'menu' && (
        <div
          data-testid="game-more-menu"
          className="pointer-events-auto w-56 overflow-hidden rounded-2xl border border-white/20 bg-[#0B1120]/96 p-1.5 text-slate-100 shadow-2xl"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            data-testid="menu-show-status-btn"
            onClick={triggerStatusScan}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <div>
              <p>Show Status</p>
              <p className="text-[10px] font-normal text-slate-400">Anti-cheat &amp; activity scan</p>
            </div>
          </button>
          <button
            type="button"
            data-testid="menu-players-btn"
            onClick={() => setActivePanel('players')}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/10"
          >
            <Users className="h-4 w-4 text-amber-400 shrink-0" />
            <div>
              <p>Players ({room.players.length})</p>
              <p className="text-[10px] font-normal text-slate-400">
                {isHost ? 'View lobby & kick players' : 'View players in room'}
              </p>
            </div>
          </button>
        </div>
      )}

      {/* Anti-Cheat Status Scan Panel */}
      {activePanel === 'status' && (
        <div
          data-testid="game-status-panel"
          className="pointer-events-auto flex max-h-[calc(100dvh-56px)] w-[min(350px,94vw)] flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#0B1120]/96 text-slate-100 shadow-2xl"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#131C31] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              {scanReport?.overallStatus === 'SUSPICIOUS' ? (
                <ShieldAlert className="h-4 w-4 text-rose-400" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
              )}
              <span className="text-xs font-bold text-white">Anti-Cheat Security Scan</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={triggerStatusScan}
                aria-label="Re-scan players"
                className="rounded-lg bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                aria-label="Close Status Panel"
                className="rounded-lg bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
            {scanning || !scanReport ? (
              <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-slate-300">
                <RefreshCw className="mb-2 h-5 w-5 animate-spin text-amber-400" />
                <p className="font-semibold">Scanning players for cheats, mods &amp; hacks...</p>
                <p className="mt-1 text-[10px] text-slate-400">
                  Checking speed telemetry, position deltas &amp; packet integrity
                </p>
              </div>
            ) : (
              <>
                <div
                  className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                    scanReport.overallStatus === 'SUSPICIOUS'
                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                      : scanReport.overallStatus === 'WARNING'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  }`}
                >
                  {scanReport.summary}
                </div>

                <div className="space-y-1.5">
                  {scanReport.players.map((p) => {
                    const isMe = p.playerId === localPlayerId;
                    return (
                      <div
                        key={p.playerId}
                        className="rounded-xl border border-white/10 bg-[#131C31]/80 px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            <span className="truncate text-xs font-semibold text-white">
                              {p.name}
                              {isMe ? ' (You)' : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {p.status === 'CLEAN' ? (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                CLEAN
                              </span>
                            ) : p.status === 'WARNING' ? (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                <AlertTriangle className="h-3 w-3" />
                                WARN
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                <ShieldAlert className="h-3 w-3" />
                                FLAGGED
                              </span>
                            )}
                            {isHost && !isMe && (
                              <button
                                type="button"
                                onClick={() => {
                                  controller.removePlayer(p.playerId, true);
                                  setScanReport(controller.computeAntiCheatReport());
                                }}
                                title={`Kick ${p.name}`}
                                className="rounded bg-rose-500/20 p-1 text-rose-300 hover:bg-rose-500 hover:text-white"
                              >
                                <UserX className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] text-slate-400 tabular-nums">
                          <span>Ping: {p.kind === 'host' || p.kind === 'bot' ? '0ms' : `${p.pingMs}ms`}</span>
                          <span>Rate: {p.packetRateHz}Hz</span>
                          {p.maxObservedSpeed > 0 && <span>Peak: {p.maxObservedSpeed}m/s</span>}
                        </div>
                        {p.anomalies.length > 0 && (
                          <p className="mt-1 text-[10px] text-rose-300">
                            {p.anomalies.join(' · ')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Players & Kick Panel */}
      {activePanel === 'players' && (
        <div
          data-testid="game-players-panel"
          className="pointer-events-auto flex max-h-[calc(100dvh-56px)] w-[min(340px,94vw)] flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#0B1120]/96 text-slate-100 shadow-2xl"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#131C31] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-bold text-white">
                Players in Match ({room.players.length}/{room.maxPlayers})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              aria-label="Close Players Panel"
              className="rounded-lg bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
            {room.players.map((p) => {
              const isMe = p.id === localPlayerId;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#131C31]/80 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="inline-flex h-5 min-w-[24px] items-center justify-center rounded px-1 font-mono text-[10px] font-bold text-slate-950 shrink-0"
                      style={{ backgroundColor: p.color }}
                    >
                      P{p.slot}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">
                        {p.name}
                        {isMe ? ' (You)' : ''}
                      </p>
                      <p className="text-[10px] text-slate-400 tabular-nums">
                        {p.kind === 'host'
                          ? 'Host'
                          : p.kind === 'bot'
                          ? 'Bot'
                          : `Player · ${p.pingMs}ms`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {p.kind === 'host' && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                    {p.kind === 'bot' && <Bot className="h-3.5 w-3.5 text-slate-400" />}
                    {isHost && !isMe && (
                      <button
                        type="button"
                        data-testid={`kick-player-${p.slot}`}
                        onClick={() => controller.removePlayer(p.id, true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500 hover:text-white transition-colors"
                      >
                        <UserX className="h-3 w-3" />
                        Kick
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Expandable Human-Only Chat & 35s Voice Inbox Drawer (Viewport-height safe for mobile landscape!) */}
      {chatOpen && (
        <div
          data-testid="game-inbox-panel"
          className="pointer-events-auto flex max-h-[calc(100dvh-54px)] w-[min(340px,94vw)] flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#0B1120]/96 text-slate-100 shadow-2xl"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#131C31] px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="truncate text-xs font-bold text-white">Player Inbox</span>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                <Users className="h-3 w-3" />
                {humanPlayers.length}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setAutoPlayVoice((v) => !v)}
                aria-label={autoPlayVoice ? 'Mute auto voice play' : 'Enable auto voice play'}
                title={
                  autoPlayVoice ? 'Auto-play incoming voice: ON' : 'Auto-play incoming voice: OFF'
                }
                className={`rounded-lg p-1.5 transition-colors ${
                  autoPlayVoice
                    ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                    : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {autoPlayVoice ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setActivePanel('none')}
                aria-label="Close Inbox"
                className="rounded-lg bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Scrollable Messages Feed (shrinks gracefully on landscape mobile!) */}
          <div className="min-h-[76px] flex-1 space-y-2 overflow-y-auto px-3 py-2">
            {messages.length === 0 ? (
              <div className="flex min-h-[72px] flex-col items-center justify-center text-center text-xs text-slate-400">
                <MessageSquare className="mb-1 h-4 w-4 text-slate-500" />
                <p>No messages yet.</p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  Text or record up to {MAX_VOICE_SEC}s voice (humans only).
                </p>
              </div>
            ) : (
              messages.map((m) => {
                const isMine = m.senderId === localPlayerId;
                const isPlaying = playingId === m.id;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: m.senderColor }}
                      />
                      <span className="font-semibold text-slate-300">
                        {isMine ? 'You' : m.senderName}
                      </span>
                    </div>

                    {m.kind === 'voice' ? (
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => playVoiceMessage(m)}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          isMine
                            ? 'border-amber-400/40 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                            : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                        }`}
                      >
                        {isPlaying ? (
                          <Square className="h-3.5 w-3.5 fill-current text-rose-400" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                        <span className="flex items-center gap-0.5">
                          <span
                            className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-3.5 animate-pulse' : 'h-2'}`}
                          />
                          <span
                            className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-4 animate-pulse' : 'h-3'}`}
                          />
                          <span
                            className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-2.5 animate-pulse' : 'h-2'}`}
                          />
                          <span
                            className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-4 animate-pulse' : 'h-3.5'}`}
                          />
                          <span
                            className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-3 animate-pulse' : 'h-1.5'}`}
                          />
                        </span>
                        <span className="font-mono text-[11px] tabular-nums">
                          0:{String(m.durationSec ?? 1).padStart(2, '0')}
                        </span>
                      </button>
                    ) : (
                      <div
                        className={`max-w-[85%] break-words rounded-xl px-3 py-1.5 text-xs ${
                          isMine
                            ? 'bg-amber-500 text-slate-950 font-medium'
                            : 'border border-white/10 bg-[#131C31] text-slate-100'
                        }`}
                      >
                        {m.text}
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          {micError && (
            <div className="shrink-0 border-t border-rose-500/30 bg-rose-500/15 px-3 py-1 text-[11px] text-rose-200">
              {micError}
            </div>
          )}

          {/* Composer Bar (Always visible even on short landscape phones) */}
          <form
            onSubmit={handleSendText}
            className="flex shrink-0 items-center gap-1.5 border-t border-white/10 bg-[#0F172A] p-2"
          >
            {recording ? (
              <div className="flex flex-1 items-center justify-between rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
                  Recording...
                </span>
                <span className="font-mono tabular-nums">
                  0:{String(recordSec).padStart(2, '0')} / 0:{MAX_VOICE_SEC}
                </span>
              </div>
            ) : (
              <input
                type="text"
                maxLength={260}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                onKeyUp={(e) => e.stopPropagation()}
                data-testid="game-inbox-input"
                placeholder="Type message..."
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            )}

            <button
              type="button"
              tabIndex={-1}
              data-testid="game-inbox-voice-btn"
              onClick={() => {
                if (recording) stopAndSendVoice();
                else void startVoiceRecording();
              }}
              aria-label={recording ? 'Stop and Send Voice' : 'Record Voice Message'}
              title={recording ? 'Stop & Send Voice' : `Record Voice (up to ${MAX_VOICE_SEC}s)`}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors active:scale-95 ${
                recording
                  ? 'border-rose-400 bg-rose-500 text-white'
                  : 'border-white/15 bg-[#131C31] text-emerald-400 hover:border-emerald-400/60 hover:bg-emerald-500/15'
              }`}
            >
              {recording ? (
                <Square className="h-4 w-4 fill-current" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            {!recording && (
              <button
                type="submit"
                tabIndex={-1}
                data-testid="game-inbox-send-btn"
                disabled={!draft.trim()}
                aria-label="Send Message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40 active:scale-95"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
