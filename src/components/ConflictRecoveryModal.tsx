import React, { useEffect } from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';

interface ConflictRecoveryModalProps {
  open: boolean;
  entityLabel: string;
  message: string;
  latestUpdatedAt?: string;
  onReloadLatest: () => void;
  onDismiss: () => void;
}

export const ConflictRecoveryModal: React.FC<ConflictRecoveryModalProps> = ({
  open,
  entityLabel,
  message,
  latestUpdatedAt,
  onReloadLatest,
  onDismiss
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onDismiss]);

  if (!open) return null;

  return (
    <div
      className="nb-drawer-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-recovery-title"
    >
      <div
        className="nb-modal-panel w-full max-w-md rounded-[10px] border p-5 shadow-md"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-[6px]"
              style={{ backgroundColor: 'var(--warning-soft-bg)', color: 'var(--warning-soft-text)' }}
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="conflict-recovery-title" className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Konflik Versi Data ({entityLabel})
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
                Proteksi konkurensi optimis aktif
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup dialog konflik"
            className="flex h-10 w-10 items-center justify-center rounded-[6px] hover:bg-[var(--bg-interactive)]"
            style={{ color: 'var(--text-helper)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
          {message}
        </p>

        {latestUpdatedAt && (
          <div
            className="mt-3 rounded-[6px] border px-3 py-2 text-xs"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            Versi terbaru di server: <span className="tabular-nums font-mono font-medium">{latestUpdatedAt}</span>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[40px] rounded-[6px] border px-3.5 text-sm font-medium hover:bg-[var(--bg-interactive)]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={onReloadLatest}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[6px] px-4 text-sm font-medium"
            style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
          >
            <RefreshCw className="h-4 w-4" />
            Muat Data Terbaru
          </button>
        </div>
      </div>
    </div>
  );
};
