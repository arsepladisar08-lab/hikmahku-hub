import React, { useEffect, useRef, useState } from 'react';
import { Layers, Eye, EyeOff, Loader2, AlertCircle, Link2, ShieldCheck } from 'lucide-react';
import {
  callGas,
  getConfiguredExecUrl,
  getGoogleClientId,
  isEnvelopeOk,
  isSimulationMode,
  setSession,
  setSimulationExecUrl
} from '../lib/gasClient';
import type { SessionUser } from '../types/contract';

interface LoginViewProps {
  onAuthenticated: (user: SessionUser) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; callback: (resp: { credential: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export const LoginView: React.FC<LoginViewProps> = ({ onAuthenticated }) => {
  const [email, setEmail] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retrySeconds, setRetrySeconds] = useState(0);
  const [simUrl, setSimUrl] = useState(getConfiguredExecUrl());
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const simMode = isSimulationMode();
  const googleClientId = getGoogleClientId();

  useEffect(() => {
    if (retrySeconds <= 0) return;
    const t = window.setInterval(() => {
      setRetrySeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [retrySeconds]);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;
    const initGis = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (resp: { credential: string }) => {
          if (!resp.credential) return;
          setLoading(true);
          setError('');
          const res = await callGas<{ token: string; user: SessionUser }>(
            'auth.google',
            { idToken: resp.credential },
            { skipAuth: true }
          );
          setLoading(false);
          if (isEnvelopeOk(res) && res.data?.token && res.data?.user) {
            setSession(res.data.token, res.data.user);
            onAuthenticated(res.data.user);
          } else {
            if (res.meta?.retryAfterSeconds) setRetrySeconds(res.meta.retryAfterSeconds);
            setError(res.message || 'Gagal masuk dengan akun Google.');
          }
        }
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 340,
        text: 'signin_with',
        locale: 'id'
      });
    };
    const timer = window.setTimeout(initGis, 300);
    return () => window.clearTimeout(timer);
  }, [googleClientId, onAuthenticated]);

  async function handlePassphraseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || passphrase.length < 12) {
      setError('Masukkan email internal dan passphrase minimal 12 karakter.');
      return;
    }
    setLoading(true);
    setError('');
    const res = await callGas<{ token: string; user: SessionUser }>(
      'auth.login',
      { email: email.trim().toLowerCase(), passphrase },
      { skipAuth: true }
    );
    setLoading(false);
    if (isEnvelopeOk(res) && res.data?.token && res.data?.user) {
      setSession(res.data.token, res.data.user);
      onAuthenticated(res.data.user);
    } else {
      if (res.meta?.retryAfterSeconds) setRetrySeconds(res.meta.retryAfterSeconds);
      setError(res.message || 'Email atau passphrase tidak valid.');
    }
  }

  async function handleGoogleFallbackClick() {
    if (!simMode && !googleClientId) {
      setError('VITE_GOOGLE_CLIENT_ID belum dikonfigurasi pada build produksi.');
      return;
    }
    setLoading(true);
    setError('');
    const res = await callGas<{ token: string; user: SessionUser }>(
      'auth.google',
      { idToken: 'sim-google-id-token', email: email || 'admin.demo@hikmahku.internal' },
      { skipAuth: true }
    );
    setLoading(false);
    if (isEnvelopeOk(res) && res.data?.token && res.data?.user) {
      setSession(res.data.token, res.data.user);
      onAuthenticated(res.data.user);
    } else {
      setError(res.message || 'Gagal masuk dengan Google.');
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4" style={{ backgroundColor: 'var(--bg-base)' }}>
      <div className="w-full max-w-[420px]">
        <div className="mb-5 flex flex-col items-center text-center">
          <div
            className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-[8px]"
            style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
          >
            <Layers className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Hikmahku Hub
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--text-helper)' }}>
            Workspace Kolaborasi Internal • Akses Terproteksi P4
          </p>
        </div>

        <div
          className="rounded-[10px] border p-5 shadow-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {/* Gate U-11: Tombol Google Sign-In nyata terikat auth.google */}
          {googleClientId ? (
            <div className="flex justify-center">
              <div ref={googleBtnRef} />
            </div>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleFallbackClick}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] border px-4 text-sm font-medium transition-colors hover:bg-[var(--bg-interactive)]"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <ShieldCheck className="h-4 w-4" style={{ color: 'var(--accent-solid)' }} />
              Masuk dengan Google
            </button>
          )}

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-helper)' }}>
              atau passphrase internal
            </span>
            <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
          </div>

          <form onSubmit={handlePassphraseSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="login-email" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Email Internal
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@hikmahku.internal"
                className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              />
            </div>

            <div>
              <label htmlFor="login-passphrase" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Passphrase Internal (minimal 12 karakter)
              </label>
              <div className="relative">
                <input
                  id="login-passphrase"
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={12}
                  autoComplete="current-password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Masukkan passphrase tim"
                  className="min-h-[40px] w-full rounded-[4px] border pl-3 pr-11 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Sembunyikan passphrase' : 'Tampilkan passphrase'}
                  className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center rounded-r-[4px]"
                  style={{ color: 'var(--text-helper)' }}
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[6px] px-3 py-2 text-xs font-medium"
                style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p>{error}</p>
                  {retrySeconds > 0 && (
                    <p className="tabular-nums mt-0.5 font-mono">Coba lagi dalam {retrySeconds} detik.</p>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || retrySeconds > 0}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] px-4 text-sm font-semibold transition-opacity disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Masuk ke Workspace
            </button>
          </form>

          {/* Gate W-09: Isolasi Mode Demo — HANYA tampil saat VITE_GAS_EXEC_URL kosong */}
          {simMode && (
            <div
              className="mt-4 space-y-2.5 rounded-[6px] border border-dashed p-3"
              style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase" style={{ color: 'var(--text-helper)' }}>
                  Mode Simulasi Lokal
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('admin.demo@hikmahku.internal');
                    setPassphrase('hikmahku-demo-passphrase');
                  }}
                  className="min-h-[32px] rounded-[4px] border px-2.5 text-xs font-medium hover:bg-[var(--bg-interactive)]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-solid)' }}
                >
                  Isi Demo
                </button>
              </div>
              <div>
                <label htmlFor="sim-exec-url" className="mb-1 flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-helper)' }}>
                  <Link2 className="h-3 w-3" />
                  URL /exec Opsional (uji langsung ke GAS)
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="sim-exec-url"
                    type="url"
                    value={simUrl}
                    onChange={(e) => setSimUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="min-h-[36px] flex-1 rounded-[4px] border px-2 text-xs font-mono"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setSimulationExecUrl(simUrl)}
                    className="min-h-[36px] rounded-[4px] border px-2.5 text-xs font-medium"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
