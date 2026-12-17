'use client';

import { Howl, Howler } from 'howler';

export class ManagedHowlerBank {
  private readonly tracks = new Map<string, Howl>();

  public register(
    id: string,
    src: string | string[],
    opts?: { loop?: boolean; volume?: number; rate?: number; onLoadError?: () => void }
  ): Howl {
    const existing = this.tracks.get(id);
    if (existing) {
      if (opts?.rate !== undefined) existing.rate(opts.rate);
      return existing;
    }
    const howl = new Howl({
      src: Array.isArray(src) ? src : [src],
      loop: opts?.loop ?? false,
      volume: opts?.volume ?? 0.6,
      rate: opts?.rate ?? 1.0,
      preload: true,
      onloaderror: opts?.onLoadError,
    });
    this.tracks.set(id, howl);
    return howl;
  }

  public has(id: string): boolean {
    return this.tracks.has(id);
  }

  public play(id: string, rate?: number): void {
    const howl = this.tracks.get(id);
    if (!howl) return;
    if (rate !== undefined) howl.rate(rate);
    howl.play();
  }

  public setMuted(muted: boolean): void {
    Howler.mute(muted);
  }

  public disposeAll(): void {
    for (const howl of this.tracks.values()) {
      howl.unload();
    }
    this.tracks.clear();
  }
}
