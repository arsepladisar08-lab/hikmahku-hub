import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import type { ToastItem } from '../types/contract';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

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
      {visibleToasts.map((t, idx) => {
        const depthFromFront = total - 1 - idx;
        const isStacked = !expanded && total > 1 && depthFromFront > 0;
        const scale = isStacked ? Math.max(0.9, 1 - depthFromFront * 0.04) : 1;
        const opacity = isStacked ? Math.max(0.68, 1 - depthFromFront * 0.14) : 1;

        const icon =
          t.variant === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--success-solid)' }} />
          ) : t.variant === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--danger-solid)' }} />
          ) : t.variant === 'warning' ? (
            <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: 'var(--warning-solid)' }} />
          ) : (
            <Info className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
          );

        return (
          <div
            key={t.id}
            role="status"
            className="nb-toast-enter nb-toast-stack-item flex items-start justify-between gap-3 rounded-[10px] border-2 p-3 nb-shadow-sm"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              marginTop: idx === 0 ? 0 : expanded ? 8 : -44,
              transform: `scale(${scale}) translateY(${isStacked ? -depthFromFront * 2 : 0}px)`,
              opacity,
              zIndex: idx + 1
            }}
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5">{icon}</div>
              <div className="text-xs">
                <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  {t.title}
                </p>
                {t.description && (
                  <p className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {t.description}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Tutup notifikasi"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] hover:bg-[var(--bg-interactive)]"
              style={{ color: 'var(--text-helper)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
