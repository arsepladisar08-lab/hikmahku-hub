import { useCallback, useRef, useState } from 'react';
import type React from 'react';

export interface SwipeDragOptions {
  axis?: 'x' | 'y';
  /** Minimum travel (px) to commit a swipe action. Default 72 */
  threshold?: number;
  /** Velocity (px/ms) to commit a fast flick even below threshold. Default 0.45 */
  velocityThreshold?: number;
  /** Clamp maximum drag offset in px (e.g. 160). */
  maxOffset?: number;
  /** Allow negative direction (left / up). Default true */
  allowNegative?: boolean;
  /** Allow positive direction (right / down). Default true */
  allowPositive?: boolean;
  /** Rubber-band factor when pulling into a disallowed direction (0 = hard stop, 0.22 = iOS rubber). */
  rubberBand?: number;
  disabled?: boolean;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onSwipeUp?: () => void;
  onSwipeDown?: () => void;
}

export interface SwipeDragState {
  offset: number;
  isDragging: boolean;
  direction: 'left' | 'right' | 'up' | 'down' | null;
  progress: number;
}

/**
 * Premium pointer-event swipe & drag physics hook:
 * - Strict directional intent lock (never hijacks vertical scrolling during horizontal swipes)
 * - Velocity-aware flick detection + rubber-band resistance
 * - Automatic click-suppression immediately after a real drag so tap-to-open never misfires
 * - Works seamlessly with touch, trackpad, and mouse drag
 */
export function useSwipeDrag(options: SwipeDragOptions = {}) {
  const {
    axis = 'x',
    threshold = 72,
    velocityThreshold = 0.45,
    maxOffset = 220,
    allowNegative = true,
    allowPositive = true,
    rubberBand = 0.22,
    disabled = false,
    onSwipeLeft,
    onSwipeRight,
    onSwipeUp,
    onSwipeDown
  } = options;

  const [state, setState] = useState<SwipeDragState>({
    offset: 0,
    isDragging: false,
    direction: null,
    progress: 0
  });

  const activeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    lastPos: number;
    lastTime: number;
    locked: 'match' | 'other' | null;
    moved: boolean;
  } | null>(null);

  const suppressClickUntilRef = useRef<number>(0);

  const shouldSuppressClick = useCallback(() => {
    return performance.now() < suppressClickUntilRef.current;
  }, []);

  const reset = useCallback(() => {
    activeRef.current = null;
    setState({ offset: 0, isDragging: false, direction: null, progress: 0 });
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [data-no-swipe="true"]')) return;
      const now = performance.now();
      activeRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: now,
        lastPos: axis === 'x' ? e.clientX : e.clientY,
        lastTime: now,
        locked: null,
        moved: false
      };
    },
    [axis, disabled]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const g = activeRef.current;
      if (!g || g.pointerId !== e.pointerId) return;

      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      const primary = axis === 'x' ? dx : dy;
      const secondary = axis === 'x' ? dy : dx;

      if (!g.locked) {
        if (Math.abs(primary) < 8 && Math.abs(secondary) < 8) return;
        if (Math.abs(primary) >= Math.abs(secondary) * 1.25) {
          g.locked = 'match';
          try {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors on synthetic events
          }
        } else {
          g.locked = 'other';
          return;
        }
      }

      if (g.locked !== 'match') return;

      let raw = primary;
      if (raw < 0 && !allowNegative) raw = raw * rubberBand;
      if (raw > 0 && !allowPositive) raw = raw * rubberBand;

      // Soft asymptotic resistance beyond maxOffset
      const clamped =
        Math.abs(raw) > maxOffset
          ? Math.sign(raw) * (maxOffset + (Math.abs(raw) - maxOffset) * 0.25)
          : raw;

      if (Math.abs(clamped) > 6) {
        g.moved = true;
      }

      const now = performance.now();
      g.lastPos = axis === 'x' ? e.clientX : e.clientY;
      g.lastTime = now;

      const dir =
        axis === 'x'
          ? clamped < -6
            ? 'left'
            : clamped > 6
              ? 'right'
              : null
          : clamped < -6
            ? 'up'
            : clamped > 6
              ? 'down'
              : null;

      setState({
        offset: clamped,
        isDragging: true,
        direction: dir,
        progress: Math.min(1, Math.abs(clamped) / threshold)
      });
    },
    [allowNegative, allowPositive, axis, maxOffset, rubberBand, threshold]
  );

  const finishGesture = useCallback(
    (e: React.PointerEvent, cancelled = false) => {
      const g = activeRef.current;
      if (!g || g.pointerId !== e.pointerId) return;

      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      const primary = axis === 'x' ? dx : dy;
      const elapsed = Math.max(16, performance.now() - g.startTime);
      const velocity = Math.abs(primary) / elapsed;

      if (g.moved) {
        suppressClickUntilRef.current = performance.now() + 260;
      }

      try {
        if ((e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }

      const committed =
        !cancelled &&
        g.locked === 'match' &&
        (Math.abs(primary) >= threshold || (Math.abs(primary) >= 28 && velocity >= velocityThreshold));

      activeRef.current = null;
      setState({ offset: 0, isDragging: false, direction: null, progress: 0 });

      if (!committed) return;

      if (axis === 'x') {
        if (primary < 0 && allowNegative) onSwipeLeft?.();
        else if (primary > 0 && allowPositive) onSwipeRight?.();
      } else {
        if (primary < 0 && allowNegative) onSwipeUp?.();
        else if (primary > 0 && allowPositive) onSwipeDown?.();
      }
    },
    [allowNegative, allowPositive, axis, onSwipeDown, onSwipeLeft, onSwipeRight, onSwipeUp, threshold, velocityThreshold]
  );

  const bind = {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: React.PointerEvent) => finishGesture(e, false),
    onPointerCancel: (e: React.PointerEvent) => finishGesture(e, true)
  };

  return { state, bind, shouldSuppressClick, reset };
}
