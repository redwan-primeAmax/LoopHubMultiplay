'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface JoystickVector {
  x: number; // -1 (left) .. +1 (right)
  y: number; // -1 (down) .. +1 (up)
}

interface VirtualJoystickProps {
  onChange: (vec: JoystickVector) => void;
  label?: string;
  showLabel?: boolean;
}

/**
 * Multi-touch safe 360° virtual thumbstick using Pointer Capture + touch-none.
 * Never scrolls the page or gets stuck on unmount, blur, pointercancel, or leave.
 */
export function VirtualJoystick({
  onChange,
  label = 'Move',
  showLabel = false,
}: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const maxRadius = 38;

  // Always zero-out vector on unmount, blur, or tab switch so vehicle transitions never inherit stale input
  useEffect(() => {
    const clearAll = () => {
      activePointerId.current = null;
      setKnob({ x: 0, y: 0, active: false });
      onChangeRef.current({ x: 0, y: 0 });
    };
    window.addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', clearAll);
    return () => {
      window.removeEventListener('blur', clearAll);
      document.removeEventListener('visibilitychange', clearAll);
      onChangeRef.current({ x: 0, y: 0 });
    };
  }, []);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy, active: true });
    // Normalize: +x = right, +y = up (invert screen Y)
    onChangeRef.current({
      x: Math.abs(dx / maxRadius) < 0.12 ? 0 : dx / maxRadius,
      y: Math.abs(-dy / maxRadius) < 0.12 ? 0 : -dy / maxRadius,
    });
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChangeRef.current({ x: 0, y: 0 });
  };

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={baseRef}
        role="application"
        aria-label={label}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (activePointerId.current !== null) return;
          activePointerId.current = e.pointerId;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Synthetic events in tests may not have an active pointerId
          }
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          e.preventDefault();
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          e.preventDefault();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          resetStick();
        }}
        onLostPointerCapture={() => {
          if (activePointerId.current !== null) resetStick();
        }}
        className={`relative h-28 w-28 touch-none select-none rounded-full border-2 transition-colors ${
          knob.active
            ? 'border-amber-400 bg-[#0B1120]/90'
            : 'border-white/25 bg-[#0B1120]/80'
        }`}
      >
        {/* Subtle crosshair guides */}
        <div className="pointer-events-none absolute inset-x-4 top-1/2 h-px -translate-y-1/2 bg-white/10" />
        <div className="pointer-events-none absolute inset-y-4 left-1/2 w-px -translate-x-1/2 bg-white/10" />

        {/* Movable thumb puck */}
        <div
          style={{
            transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          }}
          className={`pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 rounded-full border-2 shadow-lg transition-colors ${
            knob.active
              ? 'border-white bg-amber-500'
              : 'border-white/40 bg-slate-600'
          }`}
        />
      </div>
      {showLabel && label && (
        <span className="text-[10px] font-medium text-slate-300">{label}</span>
      )}
    </div>
  );
}

interface GameActionButtonProps {
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
  iconOnly?: boolean;
  badge?: string;
  variant?: 'default' | 'primary' | 'success';
  disabled?: boolean;
  onPress?: () => void;
  onHoldChange?: (held: boolean) => void;
  className?: string;
}

/**
 * Multi-touch safe tactile game button that responds instantly on pointerdown/touch
 * without triggering browser scroll, text selection, or focused-button Spacebar hijacking.
 */
export function GameActionButton({
  label,
  sublabel,
  icon,
  iconOnly = false,
  badge,
  variant = 'default',
  disabled = false,
  onPress,
  onHoldChange,
  className = '',
}: GameActionButtonProps) {
  const [pressed, setPressed] = useState(false);
  const pointerIdRef = useRef<number | null>(null);

  const release = () => {
    if (pointerIdRef.current !== null || pressed) {
      pointerIdRef.current = null;
      setPressed(false);
      onHoldChange?.(false);
    }
  };

  const styles =
    variant === 'primary'
      ? pressed
        ? 'bg-amber-400 text-slate-950 border-white scale-95'
        : 'bg-amber-500 text-slate-950 border-amber-300/60 hover:bg-amber-400'
      : variant === 'success'
      ? pressed
        ? 'bg-emerald-400 text-slate-950 border-white scale-95'
        : 'bg-emerald-500 text-slate-950 border-emerald-300/60 hover:bg-emerald-400'
      : pressed
      ? 'bg-slate-600 text-white border-amber-400 scale-95'
      : 'bg-[#1E293B]/95 text-white border-white/20 hover:bg-slate-700';

  return (
    <button
      type="button"
      tabIndex={-1}
      disabled={disabled}
      aria-label={label}
      title={label}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (disabled) return;
        e.preventDefault();
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore for synthetic events
        }
        setPressed(true);
        onPress?.();
        onHoldChange?.(true);
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        release();
      }}
      onPointerCancel={() => release()}
      onLostPointerCapture={() => release()}
      className={`relative touch-none select-none inline-flex flex-col items-center justify-center rounded-xl border px-3 py-2 font-semibold transition-transform disabled:opacity-45 ${styles} ${className}`}
    >
      {iconOnly ? (
        <>
          <span className="inline-flex items-center justify-center">{icon}</span>
          {badge && (
            <span className="mt-0.5 font-mono text-[10px] font-bold leading-none opacity-90 tabular-nums">
              {badge}
            </span>
          )}
        </>
      ) : (
        <>
          <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap">
            {icon}
            {label}
          </span>
          {sublabel && (
            <span className="text-[10px] opacity-75 font-mono whitespace-nowrap">
              {sublabel}
            </span>
          )}
        </>
      )}
    </button>
  );
}
