'use client';

import { Howl, Howler } from 'howler';

export class ManagedHowlerBank {
  private readonly tracks = new Map<string, Howl>();

  public register(id: string, src: string | string[], opts?: { loop?: boolean; volume?: number }): Howl {
    const existing = this.tracks.get(id);
    if (existing) return existing;
    const howl = new Howl({
      src: Array.isArray(src) ? src : [src],
      loop: opts?.loop ?? false,
      volume: opts?.volume ?? 0.6,
      preload: true,
    });
    this.tracks.set(id, howl);
    return howl;
  }

  public play(id: string): void {
    this.tracks.get(id)?.play();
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
