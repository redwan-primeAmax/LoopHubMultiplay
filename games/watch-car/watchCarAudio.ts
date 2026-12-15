import { AudioEventKind } from './types';

class WatchCarAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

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

  public playEvent(ev: AudioEventKind): void {
    switch (ev) {
      case 'laser': this.playLaser(); break;
      case 'pulse': this.playPulse(); break;
      case 'booster': this.playBooster(); break;
      case 'railgun_charge': this.playRailgunCharge(); break;
      case 'railgun_fire': this.playRailgunFire(); break;
      case 'dragon': this.playDragonRush(); break;
      case 'hit': this.playHit(); break;
      case 'shield': this.playTone(620, 980, 0.16, 'triangle', 0.08); break;
      case 'clash': this.playTone(210, 85, 0.22, 'sawtooth', 0.14); break;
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

  public playLaser(): void { this.playTone(920, 240, 0.14, 'sawtooth', 0.08); }
  public playPulse(): void { this.playTone(420, 180, 0.24, 'square', 0.09); }
  public playBooster(): void { this.playTone(180, 640, 0.28, 'triangle', 0.11); }
  public playRailgunCharge(): void { this.playTone(220, 1180, 0.24, 'sine', 0.09); }
  public playHit(): void { this.playTone(155, 52, 0.12, 'square', 0.1); }

  public playRailgunFire(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.4);
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(150, now);
    sub.frequency.exponentialRampToValueAtTime(45, now + 0.4);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(gain);
    sub.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.43);
    sub.stop(now + 0.43);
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
