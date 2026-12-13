'use client';

export type BaperSfxKind =
  | 'horn'
  | 'airhorn'
  | 'musical'
  | 'smash'
  | 'charge'
  | 'sergeant'
  | 'wreck'
  | 'fare'
  | 'soundbomb'
  | 'pothole'
  | 'vip'
  | 'sandal';

class BaperAudioEngine {
  private ctx: AudioContext | null = null;
  private beatTimer: number | null = null;
  private beatStep = 0;
  public muted = false;
  public radioOn = false;

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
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

  public setMuted(m: boolean) {
    this.muted = m;
    if (m) this.stopBeatLoop();
  }

  public speakBanglaLine(text: string) {
    if (this.muted || typeof window === 'undefined') return;
    try {
      if ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = 'bn-BD';
        utt.rate = 1.08;
        utt.pitch = 1.05;
        utt.volume = 0.85;
        window.speechSynthesis.speak(utt);
      }
    } catch {
      // Ignore speech synth fallback issues
    }
  }

  public playSfx(kind: BaperSfxKind, speechLine?: string) {
    if (this.muted) return;
    try {
      const ctx = this.getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

    if (kind === 'horn' || kind === 'airhorn' || kind === 'musical') {
      const freqs =
        kind === 'airhorn' ? [220, 277, 330] : kind === 'musical' ? [523, 659, 784, 880] : [420, 530];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === 'musical' ? 'triangle' : 'sawtooth';
        const startAt = kind === 'musical' ? now + idx * 0.075 : now;
        const dur = kind === 'airhorn' ? 0.42 : kind === 'musical' ? 0.14 : 0.28;
        osc.frequency.setValueAtTime(freq, startAt);
        if (kind === 'horn') osc.frequency.setValueAtTime(freq * 1.12, startAt + 0.12);
        gain.gain.setValueAtTime(0.085, startAt);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + dur + 0.02);
      });
    } else if (kind === 'soundbomb') {
      [293, 370, 440, 587].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + idx * 0.055);
        g.gain.setValueAtTime(0.09, now + idx * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.16);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.18);
      });
      if (speechLine) this.speakBanglaLine(speechLine);
    } else if (kind === 'fare') {
      [523, 659, 784, 1046].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.055);
        gain.gain.setValueAtTime(0.07, now + i * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.15);
      });
    } else if (kind === 'smash' || kind === 'pothole') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'pothole' ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(kind === 'pothole' ? 130 : 185, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.24);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (kind === 'charge') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(1020, now + 0.1);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === 'sergeant' || kind === 'vip') {
      const freqs = kind === 'vip' ? [740, 960, 740] : [780, 520];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === 'vip' ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.14);
        gain.gain.setValueAtTime(0.075, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.16);
      });
    } else if (kind === 'sandal') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.12);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else {
      [880, 620, 880].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + idx * 0.16);
        gain.gain.setValueAtTime(0.14, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.16);
      });
    }
    } catch {
      // Ignore WebAudio playback failure in restricted environments
    }
  }

  public toggleBeatLoop(): boolean {
    if (this.radioOn) {
      this.stopBeatLoop();
      return false;
    }
    this.startBeatLoop();
    return true;
  }

  public startBeatLoop() {
    if (this.muted || this.beatTimer !== null) return;
    this.radioOn = true;
    const bassPattern = [110, 0, 146.8, 110, 130.8, 0, 164.8, 146.8];
    this.beatTimer = window.setInterval(() => {
      if (this.muted || !this.radioOn) return;
      const ctx = this.getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const step = this.beatStep % 8;
      this.beatStep += 1;
      if (step === 0 || step === 3 || step === 4) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(step === 0 ? 155 : 120, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
        g.gain.setValueAtTime(0.06, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.13);
      }
      const note = bassPattern[step];
      if (note > 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note * 2, now);
        g.gain.setValueAtTime(0.025, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      }
    }, 175);
  }

  public stopBeatLoop() {
    this.radioOn = false;
    if (this.beatTimer !== null) {
      window.clearInterval(this.beatTimer);
      this.beatTimer = null;
    }
  }
}

export const baperAudio = new BaperAudioEngine();
