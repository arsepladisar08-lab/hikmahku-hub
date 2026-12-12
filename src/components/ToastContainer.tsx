import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import type { ToastItem } from '../types/contract';
import { useSwipeDrag } from '../hooks/useSwipeGesture';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

interface SwipeableToastRowProps {
  toast: ToastItem;
  idx: number;
  depthFromFront: number;
  expanded: boolean;
  total: number;
  onDismiss: (id: string) => void;
}

const SwipeableToastRow: React.FC<SwipeableToastRowProps> = ({
  toast,
  idx,
  depthFromFront,
  expanded,
  total,
  onDismiss
}) => {
  const isStacked = !expanded && total > 1 && depthFromFront > 0;
  const scale = isStacked ? Math.max(0.9, 1 - depthFromFront * 0.04) : 1;
  const baseOpacity = isStacked ? Math.max(0.68, 1 - depthFromFront * 0.14) : 1;

  const { state: drag, bind } = useSwipeDrag({
    axis: 'x',
    threshold: 64,
    velocityThreshold: 0.4,
    maxOffset: 240,
    allowNegative: true,
    allowPositive: true,
    onSwipeRight: () => onDismiss(toast.id),
    onSwipeLeft: () => onDismiss(toast.id)
  });

  const icon =
    toast.variant === 'success' ? (
      <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--success-solid)' }} />
    ) : toast.variant === 'error' ? (
      <AlertCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--danger-solid)' }} />
    ) : toast.variant === 'warning' ? (
      <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: 'var(--warning-solid)' }} />
    ) : (
      <Info className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
    );

  const tx = drag.isDragging ? drag.offset : 0;
  const rot = drag.isDragging ? drag.offset * 0.025 : 0;
  const liveOpacity = drag.isDragging ? Math.max(0.2, baseOpacity * (1 - drag.progress * 0.65)) : baseOpacity;

  return (
    <div
      {...bind}
      role="status"
      className="nb-toast-enter nb-toast-stack-item flex cursor-grab select-none items-start justify-between gap-3 rounded-[10px] border-2 p-3 nb-shadow-sm active:cursor-grabbing"
      style={{
        touchAction: 'pan-y',
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        marginTop: idx === 0 ? 0 : expanded ? 8 : -44,
        transform: drag.isDragging
          ? `translate3d(${tx}px, 0, 0) rotate(${rot}deg) scale(${scale})`
          : `scale(${scale}) translateY(${isStacked ? -depthFromFront * 2 : 0}px)`,
        transition: drag.isDragging ? 'none' : undefined,
        opacity: liveOpacity,
        zIndex: drag.isDragging ? 20 : idx + 1
      }}
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5">{icon}</div>
        <div className="text-xs">
          <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
            {toast.title}
          </p>
          {toast.description && (
            <p className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {toast.description}
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        data-no-swipe="true"
        onClick={() => onDismiss(toast.id)}
        aria-label="Tutup notifikasi"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] hover:bg-[var(--bg-interactive)]"
        style={{ color: 'var(--text-helper)' }}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  const [expanded, setExpanded] = useState(false);

  if (toasts.length === 0) return null;

  const visibleToasts = toasts.slice(-4);
  const total = visibleToasts.length;

  return (
    <div
      aria-live="polite"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocus={() => setExpanded(true)}
      onBlur={() => setExpanded(false)}
      className="fixed bottom-20 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col lg:bottom-4"
    >
      {visibleToasts.map((t, idx) => (
        <SwipeableToastRow
          key={t.id}
          toast={t}
          idx={idx}
          depthFromFront={total - 1 - idx}
          expanded={expanded}
          total={total}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
};
