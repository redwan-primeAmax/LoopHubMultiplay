'use client';

import React from 'react';
import { AlertTriangle, ArrowLeft, RotateCcw } from 'lucide-react';

interface WebGLErrorBoundaryProps {
  title?: string;
  onExit?: () => void;
  exitLabel?: string;
  children: React.ReactNode;
}

interface WebGLErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  retryKey: number;
}

export default class WebGLErrorBoundary extends React.Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  constructor(props: WebGLErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      retryKey: 0,
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<WebGLErrorBoundaryState> {
    const msg =
      error instanceof Error
        ? error.message
        : 'Unable to initialize 3D WebGL graphics context on this browser.';
    return {
      hasError: true,
      errorMessage: msg,
    };
  }

  override componentDidCatch(error: unknown) {
    console.error('[WebGLErrorBoundary]', error);
  }

  private handleRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      retryKey: prev.retryKey + 1,
    }));
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div
          data-testid="webgl-error-fallback"
          className="flex min-h-[320px] w-full flex-col items-center justify-center rounded-2xl border border-rose-500/30 bg-[#0B1120] p-6 text-center text-slate-100"
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h3 className="font-display text-lg font-bold text-white">
            {this.props.title || '3D View Could Not Start'}
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
            Your device WebGL graphics context was interrupted or unavailable in this browser window.
          </p>
          {this.state.errorMessage && (
            <p className="mt-2 max-w-md rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5 font-mono text-[11px] text-amber-300">
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry 3D View
            </button>
            {this.props.onExit && (
              <button
                type="button"
                onClick={this.props.onExit}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {this.props.exitLabel || 'Back to Lobby'}
              </button>
            )}
          </div>
        </div>
      );
    }

    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}
