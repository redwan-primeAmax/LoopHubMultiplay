'use client';

import type * as THREE from 'three';

type PostComposer = {
  render: (deltaTime?: number) => void;
  setSize: (width: number, height: number) => void;
  dispose: () => void;
};

export class AdaptivePostFx {
  private composer: PostComposer | null = null;
  private enabled = false;
  private loading = false;
  private disposed = false;
  private pendingWidth = 0;
  private pendingHeight = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.Camera,
    initialEnabled: boolean
  ) {
    this.setEnabled(initialEnabled);
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next && !this.composer && !this.loading && !this.disposed) {
      void this.initComposer();
    }
  }

  private async initComposer(): Promise<void> {
    if (typeof window === 'undefined' || this.loading || this.disposed) return;
    this.loading = true;
    try {
      const pp = await import('postprocessing');
      if (this.disposed) return;

      const composer = new pp.EffectComposer(this.renderer, {
        multisampling: 0,
      });
      const renderPass = new pp.RenderPass(this.scene, this.camera);
      // High threshold & subtle intensity keeps particles, sparks, and car details crisp
      const bloom = new pp.BloomEffect({
        luminanceThreshold: 1.05,
        luminanceSmoothing: 0.14,
        intensity: 0.28,
        mipmapBlur: true,
      });
      const effectPass = new pp.EffectPass(this.camera, bloom);
      composer.addPass(renderPass);
      composer.addPass(effectPass);

      if (this.pendingWidth > 0 && this.pendingHeight > 0) {
        composer.setSize(this.pendingWidth, this.pendingHeight, false);
      }
      this.composer = composer;
    } catch {
      this.composer = null;
    } finally {
      this.loading = false;
    }
  }

  public setSize(width: number, height: number): void {
    this.pendingWidth = width;
    this.pendingHeight = height;
    if (this.composer && width > 0 && height > 0) {
      this.composer.setSize(width, height);
    }
  }

  public render(dt: number): void {
    if (this.enabled && this.composer) {
      this.composer.render(dt);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.enabled = false;
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
  }
}
