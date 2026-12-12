'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare,
  Mic,
  Play,
  Send,
  Square,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LocalMultiplayerController } from '@/lib/p2p/roomController';
import { ChatMessage, RoomState } from '@/lib/p2p/types';

interface GameChatInboxProps {
  controller: LocalMultiplayerController;
  room: RoomState;
  localPlayerId: string;
}

const MAX_VOICE_SEC = 10;

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export default function GameChatInbox({
  controller,
  room,
  localPlayerId,
}: GameChatInboxProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => controller.getChatHistory());
  const [unreadCount, setUnreadCount] = useState(0);
  const [draft, setDraft] = useState('');
  const [autoPlayVoice, setAutoPlayVoice] = useState(true);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [incomingToast, setIncomingToast] = useState<ChatMessage | null>(null);

  const openRef = useRef(open);
  const autoPlayRef = useRef(autoPlayVoice);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    openRef.current = open;
    if (open) {
      setUnreadCount(0);
      setIncomingToast(null);
    }
  }, [open]);

  useEffect(() => {
    autoPlayRef.current = autoPlayVoice;
  }, [autoPlayVoice]);

  const humanPlayers = useMemo(
    () => room.players.filter((p) => p.kind !== 'bot'),
    [room.players]
  );

  const playVoiceMessage = useCallback((msg: ChatMessage) => {
    if (!msg.audioDataUrl) return;
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (playingId === msg.id) {
      setPlayingId(null);
      return;
    }
    try {
      const audio = new Audio(msg.audioDataUrl);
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
      void audio.play().catch(() => {
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
          setPlayingId(null);
        }
      });
    } catch {
      setPlayingId(null);
    }
  }, [playingId]);

  useEffect(() => {
    setMessages(controller.getChatHistory());
    const unsub = controller.subscribeChat((msg, history) => {
      setMessages(history);
      const isFromOtherHuman = msg.senderId !== localPlayerId;
      if (isFromOtherHuman) {
        if (!openRef.current) {
          setUnreadCount((c) => Math.min(99, c + 1));
          setIncomingToast(msg);
          if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(() => setIncomingToast(null), 3600);
        }
        if (msg.kind === 'voice' && msg.audioDataUrl && autoPlayRef.current) {
          try {
            if (activeAudioRef.current) {
              activeAudioRef.current.pause();
            }
            const audio = new Audio(msg.audioDataUrl);
            activeAudioRef.current = audio;
            setPlayingId(msg.id);
            audio.onended = () => {
              if (activeAudioRef.current === audio) {
                activeAudioRef.current = null;
                setPlayingId(null);
              }
            };
            void audio.play().catch(() => {
              // Browser autoplay may require tapping the voice bubble
              setPlayingId(null);
            });
          } catch {
            // Ignore autoplay restriction
          }
        }
      }
    });
    return () => {
      unsub();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [controller, localPlayerId]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, open]);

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
    return () => {
      stopRecordingStream();
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
    };
  }, [stopRecordingStream]);

  const stopAndSendVoice = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordChunksRef.current = [];
      const mimeType = pickSupportedAudioMime();
      const options: MediaRecorderOptions = mimeType
        ? { mimeType, audioBitsPerSecond: 16000 }
        : { audioBitsPerSecond: 16000 };
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;
      recordStartRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const elapsedSec = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const blobType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(recordChunksRef.current, { type: blobType });
        recordChunksRef.current = [];
        stopRecordingStream();

        if (blob.size < 120) return;
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (dataUrl.startsWith('data:audio/')) {
            const sent = controller.sendChatMessage({
              kind: 'voice',
              audioDataUrl: dataUrl,
              durationSec: elapsedSec,
            });
            if (!sent) {
              setMicError('Voice clip was too large. Try a shorter clip.');
            }
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      setRecording(true);
      setRecordSec(1);

      recordTimerRef.current = window.setInterval(() => {
        const sec = Math.max(1, Math.ceil((Date.now() - recordStartRef.current) / 1000));
        setRecordSec(sec);
        if (sec >= MAX_VOICE_SEC) {
          stopAndSendVoice();
        }
      }, 250);
    } catch {
      stopRecordingStream();
      setMicError('Microphone access blocked. Allow mic permission to send voice.');
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    controller.sendChatMessage({ kind: 'text', text: clean });
    setDraft('');
  };

  return (
    <div className="pointer-events-none fixed top-2.5 left-1/2 z-[65] flex -translate-x-1/2 flex-col items-center gap-1.5">
      {/* Compact Top-Bar Inbox Icon Button */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          data-testid="game-inbox-btn"
          aria-label="Open Player Inbox"
          title="Player Text & Voice Inbox (Humans Only)"
          onClick={() => setOpen((v) => !v)}
          className={`relative flex h-10 w-10 items-center justify-center rounded-xl border shadow-xl transition-transform active:scale-95 ${
            open
              ? 'border-amber-300 bg-amber-500 text-slate-950'
              : 'border-white/20 bg-[#070D19]/92 text-white hover:border-amber-400/70 hover:text-amber-300'
          }`}
        >
          <MessageSquare className="h-5 w-5" />
          {unreadCount > 0 && !open && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-black text-white shadow">
              {unreadCount}
            </span>
          )}
          {playingId && !open && (
            <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
          )}
        </button>

        {/* Quick Live Incoming Preview Banner (when inbox is collapsed) */}
        {incomingToast && !open && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              if (incomingToast.kind === 'voice') {
                playVoiceMessage(incomingToast);
              }
              setOpen(true);
            }}
            className="flex max-w-[210px] items-center gap-1.5 rounded-xl border border-amber-400/50 bg-[#070D19]/95 px-2.5 py-1.5 text-left text-[11px] text-white shadow-xl"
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

      {/* Expandable Human-Only Chat & Voice Inbox Drawer */}
      {open && (
        <div
          data-testid="game-inbox-panel"
          className="pointer-events-auto w-[min(340px,92vw)] overflow-hidden rounded-2xl border border-white/20 bg-[#0B1120]/96 text-slate-100 shadow-2xl"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 bg-[#131C31] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-bold text-white">Player Inbox</span>
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                <Users className="h-3 w-3" />
                {humanPlayers.length} {humanPlayers.length === 1 ? 'Human' : 'Humans'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setAutoPlayVoice((v) => !v)}
                aria-label={autoPlayVoice ? 'Mute auto voice play' : 'Enable auto voice play'}
                title={autoPlayVoice ? 'Auto-play incoming voice: ON' : 'Auto-play incoming voice: OFF'}
                className={`rounded-lg p-1.5 transition-colors ${
                  autoPlayVoice
                    ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                    : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {autoPlayVoice ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setOpen(false)}
                aria-label="Close Inbox"
                className="rounded-lg bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Messages Feed */}
          <div className="max-h-56 min-h-[140px] space-y-2 overflow-y-auto px-3 py-2.5">
            {messages.length === 0 ? (
              <div className="flex h-28 flex-col items-center justify-center text-center text-xs text-slate-400">
                <MessageSquare className="mb-1.5 h-5 w-5 text-slate-500" />
                <p>No messages yet.</p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  Text or record voice — delivered only to human players (bots excluded).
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
                          <span className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-3.5 animate-pulse' : 'h-2'}`} />
                          <span className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-4 animate-pulse' : 'h-3'}`} />
                          <span className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-2.5 animate-pulse' : 'h-2'}`} />
                          <span className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-4 animate-pulse' : 'h-3.5'}`} />
                          <span className={`w-0.5 rounded-full bg-current ${isPlaying ? 'h-3 animate-pulse' : 'h-1.5'}`} />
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
            <div className="border-t border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-[11px] text-rose-200">
              {micError}
            </div>
          )}

          {/* Composer Bar (Text + Voice Record Button) */}
          <form
            onSubmit={handleSendText}
            className="flex items-center gap-1.5 border-t border-white/10 bg-[#0F172A] p-2"
          >
            {recording ? (
              <div className="flex flex-1 items-center justify-between rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
                  Recording voice...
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
              title={recording ? 'Stop & Send Voice' : 'Record Voice (max 10s)'}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors active:scale-95 ${
                recording
                  ? 'border-rose-400 bg-rose-500 text-white'
                  : 'border-white/15 bg-[#131C31] text-emerald-400 hover:border-emerald-400/60 hover:bg-emerald-500/15'
              }`}
            >
              {recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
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
