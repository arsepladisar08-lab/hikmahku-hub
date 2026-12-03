import React from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import type { ToastItem } from '../types/contract';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 lg:bottom-4"
    >
      {toasts.map((t) => {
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
            className="nb-toast-enter flex items-start justify-between gap-3 rounded-[8px] border p-3 shadow-md"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5">{icon}</div>
              <div className="text-xs">
                <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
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
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] hover:bg-[var(--bg-interactive)]"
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
