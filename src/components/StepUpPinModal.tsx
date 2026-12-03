import React, { useEffect, useState } from 'react';
import { ShieldAlert, X, Loader2 } from 'lucide-react';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
import type { StepUpAction } from '../types/contract';

interface StepUpPinModalProps {
  open: boolean;
  targetAction: StepUpAction | null;
  actionLabel: string;
  onCancel: () => void;
  onVerified: (stepUpToken: string) => void;
}

export const StepUpPinModal: React.FC<StepUpPinModalProps> = ({
  open,
  targetAction,
  actionLabel,
  onCancel,
  onVerified
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setPin('');
      setError('');
      setSubmitting(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onCancel]);

  if (!open || !targetAction) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = pin.trim();
    if (!/^\d{6}$/.test(clean)) {
      setError('PIN keamanan wajib tepat 6 digit angka.');
      return;
    }
    setSubmitting(true);
    setError('');
    const res = await callGas<{ stepUpToken: string }>('auth.verifyPin', {
      pin: clean,
      targetAction
    });
    setSubmitting(false);
    if (isEnvelopeOk(res) && res.data?.stepUpToken) {
      const token = res.data.stepUpToken;
      setPin('');
      onVerified(token);
    } else {
      setError(res.message || 'Verifikasi PIN gagal.');
    }
  }

  return (
    <div
      className="nb-drawer-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stepup-pin-title"
    >
      <div
        className="nb-modal-panel w-full max-w-md rounded-[10px] border p-5 shadow-md"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-[6px]"
              style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}
            >
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="stepup-pin-title" className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Verifikasi PIN Keamanan
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
                Aksi sensitif: {actionLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            aria-label="Tutup modal verifikasi PIN"
            className="flex h-10 w-10 items-center justify-center rounded-[6px] transition-colors hover:bg-[var(--bg-interactive)]"
            style={{ color: 'var(--text-helper)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="stepup-pin-input" className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Masukkan PIN 6 Digit
            </label>
            <input
              id="stepup-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="tabular-nums h-11 w-full rounded-[4px] border px-3 font-mono text-base tracking-[0.35em]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[6px] px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="min-h-[40px] rounded-[6px] border px-3.5 text-sm font-medium transition-colors hover:bg-[var(--bg-interactive)]"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || pin.length !== 6}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-[6px] px-4 text-sm font-medium transition-opacity disabled:opacity-50"
              style={{ backgroundColor: 'var(--danger-solid)', color: 'var(--danger-text-on-solid)' }}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Konfirmasi & Lanjutkan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
