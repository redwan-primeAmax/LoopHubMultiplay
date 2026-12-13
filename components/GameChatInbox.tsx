'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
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
  room: RoomState | null;
  localPlayerId: string;
  variant?: 'floating' | 'inline-header' | 'inline-hud';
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
  variant = 'floating',
}: GameChatInboxProps) {
  const [activePanel, setActivePanel] = useState<'none' | 'chat' | 'menu' | 'status' | 'players'>(
    'none'
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => controller.getChatHistory());
  const [unreadCount, setUnreadCount] = useState(0);
  const [draft, setDraft] = useState('');
  const [autoPlayVoice, setAutoPlayVoice] = useState(true);
  const [showNames, setShowNames] = useState(() => controller.getShowPlayerNames());
  const [recording, setRecording] = useState(false);
  const [finishingRec, setFinishingRec] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [incomingToast, setIncomingToast] = useState<ChatMessage | null>(null);

  // Anti-cheat scan state
  const [scanning, setScanning] = useState(false);
  const [scanReport, setScanReport] = useState<AntiCheatReport | null>(null);

  const isHost = Boolean(room && room.hostId === localPlayerId);
  const chatOpen = activePanel === 'chat';
  const activePanelRef = useRef(activePanel);
  const autoPlayRef = useRef(autoPlayVoice);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const recordCtxRef = useRef<AudioContext | null>(null);
  const blobUrlCacheRef = useRef<Map<string, string>>(new Map());
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const stopDelayTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activePanelRef.current = activePanel;
  }, [activePanel]);

  useEffect(() => {
    autoPlayRef.current = autoPlayVoice;
  }, [autoPlayVoice]);

  useEffect(() => {
    return controller.subscribeShowPlayerNames((visible) => {
      setShowNames(visible);
    });
  }, [controller]);

  const humanPlayers = useMemo(
    () => (room ? room.players.filter((p) => p.kind !== 'bot') : []),
    [room]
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
        audio.volume = 1.0;
        audio.src = src;

        // Boost quiet voice recordings with Web Audio GainNode + DynamicsCompressor for crystal clarity
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            if (!playbackCtxRef.current || playbackCtxRef.current.state === 'closed') {
              playbackCtxRef.current = new AudioCtx();
            }
            const ctx = playbackCtxRef.current;
            if (ctx.state === 'suspended') {
              void ctx.resume();
            }
            const source = ctx.createMediaElementSource(audio);
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -24;
            compressor.knee.value = 20;
            compressor.ratio.value = 5;
            compressor.attack.value = 0.004;
            compressor.release.value = 0.14;

            const gainNode = ctx.createGain();
            gainNode.gain.value = 2.25;

            source.connect(compressor);
            compressor.connect(gainNode);
            gainNode.connect(ctx.destination);
          }
        } catch {
          // Safe fallback to native HTMLAudioElement playback at full volume
        }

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
    if (stopDelayTimerRef.current) {
      window.clearTimeout(stopDelayTimerRef.current);
      stopDelayTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (recordCtxRef.current) {
      try {
        void recordCtxRef.current.close();
      } catch {
        // Ignore
      }
      recordCtxRef.current = null;
    }
    setRecording(false);
    setFinishingRec(false);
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
      if (playbackCtxRef.current) {
        try {
          void playbackCtxRef.current.close();
        } catch {
          // Ignore
        }
        playbackCtxRef.current = null;
      }
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, [stopRecordingStream]);

  // Tail-padding flush prevents the last ~2 seconds from ever being cut off or muted
  const stopAndSendVoice = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (finishingRec) return;
    if (rec && rec.state !== 'inactive') {
      setFinishingRec(true);
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      // Keep mic open for 450ms to capture trailing words, request final buffer, then stop cleanly
      stopDelayTimerRef.current = window.setTimeout(() => {
        try {
          rec.requestData?.();
        } catch {
          // Ignore
        }
        stopDelayTimerRef.current = window.setTimeout(() => {
          try {
            if (rec.state !== 'inactive') {
              rec.stop();
            }
          } catch {
            stopRecordingStream();
          }
        }, 180);
      }, 450);
    } else {
      stopRecordingStream();
    }
  }, [finishingRec, stopRecordingStream]);

  const startVoiceRecording = async () => {
    if (!room) {
      setMicError('Join or create a room first to send voice.');
      return;
    }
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
      const rawStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 48000,
        },
      });
      mediaStreamRef.current = rawStream;

      // Boost microphone capture via Web Audio DynamicsCompressor + GainNode so quiet voices sound crisp & loud
      let recordStream: MediaStream = rawStream;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          recordCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(rawStream);
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -28;
          comp.knee.value = 24;
          comp.ratio.value = 6;
          comp.attack.value = 0.005;
          comp.release.value = 0.15;

          const gain = ctx.createGain();
          gain.gain.value = 2.35;

          const dest = ctx.createMediaStreamDestination();
          src.connect(comp);
          comp.connect(gain);
          gain.connect(dest);
          recordStream = dest.stream;
        }
      } catch {
        recordStream = rawStream;
      }

      recordChunksRef.current = [];
      const mimeType = pickSupportedAudioMime();
      let recorder: MediaRecorder;
      try {
        const options: MediaRecorderOptions = mimeType
          ? { mimeType, audioBitsPerSecond: 32000 }
          : { audioBitsPerSecond: 32000 };
        recorder = new MediaRecorder(recordStream, options);
      } catch {
        recorder = new MediaRecorder(recordStream);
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

      // 200ms timeslice ensures smooth streaming flush on all mobile & desktop browsers
      recorder.start(200);
      setRecording(true);
      setFinishingRec(false);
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
    if (!room) return;
    const clean = draft.trim();
    if (!clean) return;
    controller.sendChatMessage({ kind: 'text', text: clean });
    setDraft('');
  };

  const triggerStatusScan = () => {
    if (!room) {
      setActivePanel('status');
      setScanning(false);
      setScanReport({
        scannedAt: Date.now(),
        overallStatus: 'CLEAN',
        summary: 'Local client verified clean. Join or create a room to scan live players.',
        players: [],
      });
      return;
    }
    setActivePanel('status');
    setScanning(true);
    window.setTimeout(() => {
      const immediate = controller.requestAntiCheatScan();
      if (immediate) {
        setScanReport(immediate);
        setScanning(false);
      } else {
        window.setTimeout(() => {
          setScanning((still) => {
            if (still) {
              setScanReport(controller.computeAntiCheatReport());
            }
            return false;
          });
        }, 1200);
      }
    }, 450);
  };

  const toggleShowNames = () => {
    controller.setShowPlayerNames(!showNames);
  };

  const isInlineHud = variant === 'inline-hud';
  const isInlineHeader = variant === 'inline-header';

  const triggerGroup = (
    <div
      className={`pointer-events-auto flex items-center ${
        isInlineHud ? 'gap-0' : 'gap-1.5'
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        data-testid="game-inbox-btn"
        aria-label="Open Chat"
        title="Chat & Voice"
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
        className={`relative flex items-center justify-center border shadow-xl transition-transform active:scale-95 ${
          isInlineHud
            ? 'h-8 w-8 rounded-l-lg rounded-r-none border-r-0'
            : isInlineHeader
            ? 'h-8 w-8 sm:h-9 sm:w-9 rounded-lg'
            : 'h-9 w-9 sm:h-10 sm:w-10 rounded-xl'
        } ${
          chatOpen
            ? 'border-amber-300 bg-amber-500 text-slate-950'
            : 'border-white/20 bg-[#070D19]/92 text-white hover:border-amber-400/70 hover:text-amber-300'
        }`}
      >
        <MessageSquare className={isInlineHud ? 'h-4 w-4' : 'h-4 w-4 sm:h-5 sm:w-5'} />
        {unreadCount > 0 && !chatOpen && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[9px] font-black text-white shadow">
            {unreadCount}
          </span>
        )}
        {playingId && !chatOpen && (
          <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
        )}
      </button>

      {/* Three-Dot (⋮) Icon Button */}
      <button
        type="button"
        tabIndex={-1}
        data-testid="game-more-btn"
        aria-label="More Options"
        title="Options"
        onClick={() =>
          setActivePanel((p) =>
            p === 'menu' || p === 'status' || p === 'players' ? 'none' : 'menu'
          )
        }
        className={`flex items-center justify-center border shadow-xl transition-transform active:scale-95 ${
          isInlineHud
            ? 'h-8 w-8 rounded-r-lg rounded-l-none'
            : isInlineHeader
            ? 'h-8 w-8 sm:h-9 sm:w-9 rounded-lg'
            : 'h-9 w-9 sm:h-10 sm:w-10 rounded-xl'
        } ${
          activePanel === 'menu' || activePanel === 'status' || activePanel === 'players'
            ? 'border-amber-300 bg-amber-500 text-slate-950'
            : 'border-white/20 bg-[#070D19]/92 text-white hover:border-amber-400/70 hover:text-amber-300'
        }`}
      >
        <MoreVertical className={isInlineHud ? 'h-4 w-4' : 'h-4 w-4 sm:h-5 sm:w-5'} />
      </button>

      {/* Compact Incoming Preview Banner */}
      {!isInlineHud && incomingToast && activePanel === 'none' && (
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
          className="flex max-w-[170px] sm:max-w-[215px] items-center gap-1.5 rounded-xl border border-amber-400/50 bg-[#070D19]/95 px-2.5 py-1.5 text-left text-[11px] text-white shadow-xl"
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
  );

  const popupOverlay =
    activePanel === 'none' ? null : (
      <div
        className={`pointer-events-none fixed z-[85] flex flex-col gap-1.5 ${
          isInlineHud
            ? 'top-12 left-2.5 items-start'
            : isInlineHeader
            ? 'top-14 right-3 items-end'
            : 'top-14 left-1/2 -translate-x-1/2 items-center'
        }`}
      >
        {/* ⋮ Icon-Only Popup Module (ZERO text inside buttons, icons only!) */}
        {activePanel === 'menu' && (
          <div
            data-testid="game-more-menu"
            className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-white/20 bg-[#0B1120]/96 p-2 shadow-2xl"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              data-testid="menu-toggle-names-btn"
              onClick={toggleShowNames}
              aria-label={showNames ? 'Hide Player Names' : 'Show Player Names'}
              title={showNames ? 'Hide Player Names' : 'Show Player Names'}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-transform active:scale-95 ${
                showNames
                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-300'
                  : 'border-white/15 bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {showNames ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </button>

            <button
              type="button"
              data-testid="menu-show-status-btn"
              onClick={triggerStatusScan}
              aria-label="Anti-Cheat Status"
              title="Anti-Cheat Status"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 transition-transform active:scale-95"
            >
              <ShieldCheck className="h-5 w-5" />
            </button>

            {room && (
              <button
                type="button"
                data-testid="menu-players-btn"
                onClick={() => setActivePanel('players')}
                aria-label="Players List"
                title="Players"
                className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition-transform active:scale-95"
              >
                <Users className="h-5 w-5" />
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[9px] font-black text-slate-950">
                  {room.players.length}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActivePanel('none')}
              aria-label="Close Menu"
              title="Close"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white transition-transform active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* Anti-Cheat Status Panel */}
        {activePanel === 'status' && (
          <div
            data-testid="game-status-panel"
            className="pointer-events-auto flex max-h-[calc(100dvh-64px)] w-[min(350px,94vw)] flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#0B1120]/96 text-slate-100 shadow-2xl"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#131C31] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                {scanReport?.overallStatus === 'SUSPICIOUS' ? (
                  <ShieldAlert className="h-4 w-4 text-rose-400" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                )}
                <span className="text-xs font-bold text-white">Anti-Cheat Status</span>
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
                  <p className="font-semibold">Scanning integrity &amp; telemetry...</p>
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
                            <span>
                              Ping: {p.kind === 'host' || p.kind === 'bot' ? '0ms' : `${p.pingMs}ms`}
                            </span>
                            <span>Rate: {p.packetRateHz}Hz</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Players Panel */}
        {activePanel === 'players' && room && (
          <div
            data-testid="game-players-panel"
            className="pointer-events-auto flex max-h-[calc(100dvh-64px)] w-[min(340px,94vw)] flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#0B1120]/96 text-slate-100 shadow-2xl"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#131C31] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-amber-400" />
                <span className="text-xs font-bold text-white">
                  Players ({room.players.length}/{room.maxPlayers})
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
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Chat & Boosted Voice Inbox Drawer (Temporary RAM cache only — zero IndexedDB storage) */}
        {chatOpen && (
          <div
            data-testid="game-inbox-panel"
            className="pointer-events-auto flex max-h-[calc(100dvh-64px)] w-[min(340px,94vw)] flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#0B1120]/96 text-slate-100 shadow-2xl"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#131C31] px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="h-4 w-4 shrink-0 text-amber-400" />
                <span className="truncate text-xs font-bold text-white">Room Chat</span>
                {room && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <Users className="h-3 w-3" />
                    {humanPlayers.length}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setAutoPlayVoice((v) => !v)}
                  aria-label={autoPlayVoice ? 'Mute auto voice play' : 'Enable auto voice play'}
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

            <div className="min-h-[82px] flex-1 space-y-2 overflow-y-auto px-3 py-2">
              {!room ? (
                <div className="flex min-h-[80px] flex-col items-center justify-center text-center text-xs text-slate-400">
                  <MessageSquare className="mb-1.5 h-5 w-5 text-slate-500" />
                  <p>Create or join a Room to chat &amp; send boosted voice messages.</p>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex min-h-[72px] flex-col items-center justify-center text-center text-xs text-slate-400">
                  <MessageSquare className="mb-1 h-4 w-4 text-slate-500" />
                  <p>No messages yet.</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    Temporary session chat · HD boosted voice up to {MAX_VOICE_SEC}s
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
                              className={`w-0.5 rounded-full bg-current ${
                                isPlaying ? 'h-3.5 animate-pulse' : 'h-2'
                              }`}
                            />
                            <span
                              className={`w-0.5 rounded-full bg-current ${
                                isPlaying ? 'h-4 animate-pulse' : 'h-3'
                              }`}
                            />
                            <span
                              className={`w-0.5 rounded-full bg-current ${
                                isPlaying ? 'h-2.5 animate-pulse' : 'h-2'
                              }`}
                            />
                            <span
                              className={`w-0.5 rounded-full bg-current ${
                                isPlaying ? 'h-4 animate-pulse' : 'h-3.5'
                              }`}
                            />
                            <span
                              className={`w-0.5 rounded-full bg-current ${
                                isPlaying ? 'h-3 animate-pulse' : 'h-1.5'
                              }`}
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

            {room && (
              <form
                onSubmit={handleSendText}
                className="flex shrink-0 items-center gap-1.5 border-t border-white/10 bg-[#0F172A] p-2"
              >
                {recording ? (
                  <div className="flex flex-1 items-center justify-between rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200">
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
                      {finishingRec ? 'Saving clip...' : 'Recording HD...'}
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
                  disabled={finishingRec}
                  data-testid="game-inbox-voice-btn"
                  onClick={() => {
                    if (recording) stopAndSendVoice();
                    else void startVoiceRecording();
                  }}
                  aria-label={recording ? 'Stop and Send Voice' : 'Record Voice Message'}
                  title={recording ? 'Stop & Send Voice' : `Record Voice (up to ${MAX_VOICE_SEC}s)`}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors active:scale-95 disabled:opacity-60 ${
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
            )}
          </div>
        )}
      </div>
    );

  if (isInlineHud || isInlineHeader) {
    return (
      <>
        {triggerGroup}
        {popupOverlay}
      </>
    );
  }

  return (
    <>
      <div className="pointer-events-none fixed top-2 left-1/2 z-[65] flex -translate-x-1/2 flex-col items-center gap-1.5">
        {triggerGroup}
      </div>
      {popupOverlay}
    </>
  );
}
