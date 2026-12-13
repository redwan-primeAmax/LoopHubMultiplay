'use client';

// Lightweight Web Audio API synthesizer for arcade sound effects without external audio assets.
class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public volume = 1.0;

  private getContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.01 || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08
  ) {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const scaledPeak = gainPeak * this.volume;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + durationSec);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.002, scaledPeak), now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore AudioContext failure in restricted browsers
    }
  }

  playJump() {
    this.playTone(280, 560, 0.14, 'sine', 0.07);
  }

  playSlide() {
    this.playTone(210, 120, 0.12, 'triangle', 0.06);
  }

  playDash() {
    this.playTone(440, 880, 0.18, 'sawtooth', 0.05);
  }

  playOrb() {
    this.playTone(620, 930, 0.1, 'sine', 0.06);
  }

  playHit() {
    this.playTone(150, 55, 0.2, 'square', 0.07);
  }

  playCountdown(go = false) {
    if (go) {
      this.playTone(784, 1046, 0.28, 'triangle', 0.09);
    } else {
      this.playTone(440, 440, 0.12, 'sine', 0.06);
    }
  }

  playFinish() {
    this.playTone(523.25, 659.25, 0.15, 'triangle', 0.08);
    setTimeout(() => this.playTone(659.25, 783.99, 0.15, 'triangle', 0.08), 110);
    setTimeout(() => this.playTone(783.99, 1046.5, 0.3, 'triangle', 0.09), 220);
  }

  playHorn() {
    // Classic twin-tone bike/SUV horn beep
    this.playTone(420, 420, 0.16, 'sawtooth', 0.055);
    this.playTone(525, 525, 0.16, 'triangle', 0.045);
  }

  playPoliceSiren() {
    this.playTone(620, 920, 0.22, 'sawtooth', 0.055);
    setTimeout(() => this.playTone(920, 580, 0.24, 'sawtooth', 0.05), 210);
  }

  playTrainHorn() {
    this.playTone(185, 180, 0.45, 'sawtooth', 0.07);
    this.playTone(233, 228, 0.45, 'sawtooth', 0.06);
  }

  playKeypadBeep(digitIndex = 0) {
    this.playTone(640 + (digitIndex % 10) * 38, 640 + (digitIndex % 10) * 38, 0.055, 'sine', 0.05);
  }

  playCheatSuccess() {
    this.playTone(587.33, 880, 0.11, 'triangle', 0.075);
    setTimeout(() => this.playTone(880, 1174.66, 0.16, 'triangle', 0.08), 95);
  }

  playStickyBeep() {
    this.playTone(1380, 1380, 0.06, 'square', 0.055);
  }

  playDragonFire() {
    this.playNoiseBurst(0.38, 900, 0.16);
    this.playTone(145, 70, 0.34, 'sawtooth', 0.11);
  }

  private playNoiseBurst(durationSec: number, filterFreq: number, gainPeak: number) {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp((-i / sampleCount) * 4.5);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(120, filterFreq * 0.22),
        ctx.currentTime + durationSec
      );

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0.002, gainPeak * this.volume), ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(ctx.currentTime);
    } catch {
      // Ignore WebAudio buffer errors
    }
  }

  playGunshot(kind: 'pistol' | 'shotgun' | 'ak47' | 'sniper' | 'minigun' | 'rpg' | 'missile' = 'pistol') {
    if (kind === 'pistol') {
      this.playNoiseBurst(0.11, 2400, 0.13);
      this.playTone(320, 95, 0.09, 'triangle', 0.09);
    } else if (kind === 'shotgun') {
      this.playNoiseBurst(0.2, 1900, 0.19);
      this.playTone(190, 55, 0.18, 'sawtooth', 0.13);
    } else if (kind === 'ak47') {
      this.playNoiseBurst(0.075, 3100, 0.12);
      this.playTone(230, 75, 0.065, 'sawtooth', 0.085);
    } else if (kind === 'sniper') {
      this.playNoiseBurst(0.24, 3600, 0.2);
      this.playTone(420, 75, 0.22, 'sawtooth', 0.14);
    } else if (kind === 'minigun') {
      this.playNoiseBurst(0.055, 2900, 0.1);
      this.playTone(260, 95, 0.045, 'square', 0.07);
    } else if (kind === 'rpg' || kind === 'missile') {
      this.playNoiseBurst(0.32, 950, 0.15);
      this.playTone(165, 58, 0.26, 'sawtooth', 0.1);
    }
  }

  playExplosion() {
    this.playNoiseBurst(0.55, 620, 0.22);
    this.playTone(115, 28, 0.48, 'sawtooth', 0.16);
  }

  playHitMarker() {
    this.playTone(1650, 2350, 0.045, 'triangle', 0.08);
  }
}

export const soundFx = new SoundEngine();
