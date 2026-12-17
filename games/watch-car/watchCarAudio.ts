import { ManagedHowlerBank } from '@/lib/audio/howlerAudio';
import { AudioEventKind, WatchCarId } from './types';

// Optional per-car aggressive voice-callout filenames under /audio/watch-car/<carId>/
const VOICE_CALLOUT_FILES: Partial<Record<AudioEventKind, string>> = {
  laser: 'laser.mp3',
  pulse: 'pulse.mp3',
  booster: 'booster.mp3',
  railgun_charge: 'railgun_charge.mp3',
  railgun_fire: 'railgun_fire.mp3',
  dragon: 'dragon.mp3',
  shield: 'shield.mp3',
};

function getVoiceBaseUrl(): string {
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
  return `${basePath}/audio/watch-car`;
}

class WatchCarAudio {
  private ctx: AudioContext | null = null;
  private readonly voiceBank = new ManagedHowlerBank();
  private readonly checkedClips = new Map<string, boolean>();
  private readonly pendingChecks = new Set<string>();
  public muted = false;
  public voiceMuted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tryPlayVoiceClip(cacheKey: string, url: string, fallbackUrl?: string): void {
    const cached = this.checkedClips.get(cacheKey);
    if (cached === true) {
      this.voiceBank.play(cacheKey);
      return;
    }
    if (cached === false) {
      if (fallbackUrl) {
        const fbKey = `fb:${fallbackUrl}`;
        this.tryPlayVoiceClip(fbKey, fallbackUrl);
      }
      return;
    }
    if (this.pendingChecks.has(cacheKey)) return;

    this.pendingChecks.add(cacheKey);
    fetch(url, { method: 'HEAD' })
      .then((res) => {
        if (res.ok) {
          this.checkedClips.set(cacheKey, true);
          this.voiceBank.register(cacheKey, url, { volume: 0.94 });
          if (!this.muted && !this.voiceMuted) {
            this.voiceBank.play(cacheKey);
          }
        } else {
          this.checkedClips.set(cacheKey, false);
          if (fallbackUrl) {
            this.tryPlayVoiceClip(`fb:${fallbackUrl}`, fallbackUrl);
          }
        }
      })
      .catch(() => {
        this.checkedClips.set(cacheKey, false);
        if (fallbackUrl) {
          this.tryPlayVoiceClip(`fb:${fallbackUrl}`, fallbackUrl);
        }
      })
      .finally(() => {
        this.pendingChecks.delete(cacheKey);
      });
  }

  private tryPlayVoiceCallout(ev: AudioEventKind, carId?: WatchCarId): void {
    if (this.muted || this.voiceMuted || typeof window === 'undefined') return;
    const file = VOICE_CALLOUT_FILES[ev];
    if (!file) return;

    const base = getVoiceBaseUrl();
    const fallbackUrl = `${base}/${file}`;
    if (carId) {
      const carUrl = `${base}/${carId}/${file}`;
      this.tryPlayVoiceClip(`${carId}:${ev}`, carUrl, fallbackUrl);
    } else {
      this.tryPlayVoiceClip(`fb:${fallbackUrl}`, fallbackUrl);
    }
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    this.voiceBank.setMuted(next || this.voiceMuted);
  }

  public playEvent(ev: AudioEventKind, carId?: WatchCarId): void {
    this.tryPlayVoiceCallout(ev, carId);
    switch (ev) {
      case 'laser': this.playLaser(); break;
      case 'pulse': this.playPulse(); break;
      case 'booster': this.playBooster(); break;
      case 'railgun_charge': this.playRailgunCharge(); break;
      case 'railgun_fire': this.playRailgunFire(); break;
      case 'dragon': this.playDragonRush(); break;
      case 'hit': this.playHit(); break;
      case 'blast': this.playBlast(); break;
      case 'electric_crackle': this.playElectricCrackle(); break;
      case 'shield': this.playTone(620, 980, 0.16, 'triangle', 0.08); break;
      case 'clash': this.playBlast(); break;
      case 'overheat': this.playTone(340, 110, 0.35, 'sawtooth', 0.09); break;
      case 'dodge': this.playTone(460, 880, 0.12, 'sine', 0.08); break;
      case 'coin_drop': this.playTone(880, 1320, 0.24, 'sine', 0.11); break;
      case 'coin_grab': this.playDragonRush(); break;
    }
  }

  private playTone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  public playElectricCrackle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.18);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (Math.random() > 0.72 ? 1 : 0.15);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2800, now);
    filter.Q.setValueAtTime(3.2, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public playBlast(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(135, 34, 0.32, 'sine', 0.18);
    const bufferSize = Math.floor(ctx.sampleRate * 0.28);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.28);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public playLaser(): void { this.playTone(980, 260, 0.14, 'sawtooth', 0.08); this.playElectricCrackle(); }
  public playPulse(): void { this.playTone(460, 190, 0.24, 'square', 0.09); this.playElectricCrackle(); }
  public playBooster(): void { this.playTone(180, 640, 0.28, 'triangle', 0.11); }
  public playRailgunCharge(): void { this.playTone(180, 1480, 0.72, 'sine', 0.11); this.playElectricCrackle(); }
  public playHit(): void { this.playTone(155, 52, 0.12, 'square', 0.1); }

  public playRailgunFire(): void {
    this.playBlast();
    this.playElectricCrackle();
    this.playTone(860, 110, 0.42, 'sawtooth', 0.14);
  }

  public playDragonRush(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [330, 440, 554, 660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }
}

export const watchCarAudio = new WatchCarAudio();
