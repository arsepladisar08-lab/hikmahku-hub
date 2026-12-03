import React, { useEffect, useRef, useState } from 'react';
import {
  Layers,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Link2,
  ShieldCheck,
  Film,
  Clapperboard,
  Image as ImageIcon,
  Code2,
  KeyRound,
  ArrowLeft
} from 'lucide-react';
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

  // Alternate email confirmation (Nama Lengkap + PIN 6 digit)
  const [altStep, setAltStep] = useState(false);
  const [altEmail, setAltEmail] = useState('');
  const [altName, setAltName] = useState('');
  const [altPin, setAltPin] = useState('');

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const onAuthenticatedRef = useRef(onAuthenticated);
  onAuthenticatedRef.current = onAuthenticated;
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
    if (!googleClientId || !googleBtnRef.current || altStep) return;
    const initGis = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      const win = window as Window & { __hikmahkuGisInitClientId?: string };
      if (win.__hikmahkuGisInitClientId !== googleClientId) {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (resp: { credential: string }) => {
            if (!resp.credential) return;
            setLoading(true);
            setError('');
            const res = await callGas<{ token?: string; user?: SessionUser; email?: string }>(
              'auth.google',
              { idToken: resp.credential },
              { skipAuth: true }
            );
            setLoading(false);
            if (isEnvelopeOk(res) && res.data?.token && res.data?.user) {
              setSession(res.data.token, res.data.user);
              onAuthenticatedRef.current(res.data.user);
            } else if (res.meta?.requiresAlternateConfirm) {
              setAltEmail(String(res.data?.email || ''));
              setAltStep(true);
              setError('');
            } else {
              if (res.meta?.retryAfterSeconds) setRetrySeconds(res.meta.retryAfterSeconds);
              setError(res.message || 'Gagal masuk dengan akun Google.');
            }
          }
        });
        win.__hikmahkuGisInitClientId = googleClientId;
      }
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
  }, [googleClientId, altStep]);

  async function handlePassphraseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || passphrase.length < 12) {
      setError('Masukkan email internal dan passphrase minimal 12 karakter.');
      return;
    }
    setLoading(true);
    setError('');
    const res = await callGas<{ token?: string; user?: SessionUser; email?: string }>(
      'auth.login',
      { email: email.trim().toLowerCase(), passphrase },
      { skipAuth: true }
    );
    setLoading(false);
    if (isEnvelopeOk(res) && res.data?.token && res.data?.user) {
      setSession(res.data.token, res.data.user);
      onAuthenticated(res.data.user);
    } else if (res.meta?.requiresAlternateConfirm) {
      setAltEmail(email.trim().toLowerCase());
      setAltStep(true);
      setError('');
    } else {
      if (res.meta?.retryAfterSeconds) setRetrySeconds(res.meta.retryAfterSeconds);
      setError(res.message || 'Email atau passphrase tidak valid.');
    }
  }

  async function handleAltConfirmSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!altEmail.trim() || !altName.trim() || !/^\d{6}$/.test(altPin)) {
      setError('Isi Email Alternatif, Nama Lengkap sesuai ALLOWLIST, dan PIN 6 digit.');
      return;
    }
    setLoading(true);
    setError('');
    const res = await callGas<{ token?: string; user?: SessionUser }>(
      'auth.confirmAlternateEmail',
      { email: altEmail.trim().toLowerCase(), full_name: altName.trim(), pin: altPin.trim() },
      { skipAuth: true }
    );
    setLoading(false);
    if (isEnvelopeOk(res) && res.data?.token && res.data?.user) {
      setSession(res.data.token, res.data.user);
      onAuthenticated(res.data.user);
    } else {
      if (res.meta?.retryAfterSeconds) setRetrySeconds(res.meta.retryAfterSeconds);
      setError(res.message || 'Konfirmasi email alternatif gagal.');
    }
  }

  async function handleGoogleFallbackClick() {
    if (!simMode && !googleClientId) {
      setError('VITE_GOOGLE_CLIENT_ID belum dikonfigurasi pada build produksi.');
      return;
    }
    setLoading(true);
    setError('');
    const res = await callGas<{ token?: string; user?: SessionUser }>(
      'auth.google',
      { idToken: 'sim-google-id-token', email: email || 'arsep@hikmahku.internal' },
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
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12" style={{ backgroundColor: 'var(--bg-base)' }}>
      {/* Left Stylish Visual Graphic Panel (Forest-Ink + Acid-Lime Soft Neo-Brutalist) */}
      <div
        className="relative flex flex-col justify-between overflow-hidden border-b-2 p-6 lg:col-span-6 lg:border-b-0 lg:border-r-2 lg:p-10"
        style={{
          backgroundColor: '#0E2A1E',
          borderColor: '#0E2A1E',
          color: '#F4F7F3',
          backgroundImage: 'radial-gradient(rgba(212,243,61,0.16) 1.5px, transparent 1.5px)',
          backgroundSize: '20px 20px'
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-[12px] border-2"
            style={{ backgroundColor: '#D4F33D', color: '#0E2A1E', borderColor: '#0E2A1E' }}
          >
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-lg font-extrabold tracking-tight text-white">Hikmahku Hub</p>
            <p className="text-[11px] font-semibold text-[#A7C4B5]">Internal Creative &amp; Tech Workspace</p>
          </div>
        </div>

        <div className="my-8 space-y-5 lg:my-0">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider"
            style={{ backgroundColor: 'rgba(212,243,61,0.16)', color: '#D4F33D', border: '1px solid rgba(212,243,61,0.5)' }}
          >
            Multimedia &amp; Teknologi • Akses P4
          </span>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
            Satu ruang kerja untuk{' '}
            <span className="inline-block rounded-[8px] px-2 py-0.5 text-[#0E2A1E]" style={{ backgroundColor: '#D4F33D' }}>
              Animasi, Video &amp; Tech
            </span>
            .
          </h1>
          <p className="max-w-md text-sm text-[#CBD8D1]">
            Pantau alur produksi dari Asetting hingga Finishing, kelola SOP Google Docs, dan simpan aset Drive secara Private dalam satu portal tim.
          </p>

          {/* Stylish Custom SVG Visual Composition (Zero External Images) */}
          <div className="hidden pt-2 sm:block">
            <svg viewBox="0 0 460 155" className="w-full max-w-md" role="img" aria-label="Ilustrasi alur produksi Multimedia dan Teknologi">
              <rect x="6" y="10" width="444" height="134" rx="16" fill="#143829" stroke="#D4F33D" strokeWidth="2" />
              {/* Video Timeline Track */}
              <rect x="24" y="28" width="210" height="36" rx="10" fill="#0B1E16" stroke="#2D5A46" strokeWidth="1.5" />
              <rect x="34" y="38" width="68" height="16" rx="5" fill="#D4F33D" />
              <rect x="108" y="38" width="52" height="16" rx="5" fill="#BAE6FD" />
              <rect x="166" y="38" width="56" height="16" rx="5" fill="#FED7AA" />
              {/* Waveform */}
              <rect x="24" y="76" width="210" height="48" rx="10" fill="#0B1E16" stroke="#2D5A46" strokeWidth="1.5" />
              <g fill="#D4F33D">
                {[
                  { x: 40, y: 96, h: 16, d: '0ms' },
                  { x: 52, y: 88, h: 32, d: '160ms' },
                  { x: 64, y: 92, h: 24, d: '320ms' },
                  { x: 76, y: 84, h: 40, d: '480ms' },
                  { x: 88, y: 94, h: 20, d: '640ms' },
                  { x: 100, y: 86, h: 36, d: '800ms' },
                  { x: 112, y: 95, h: 18, d: '960ms' },
                  { x: 124, y: 89, h: 30, d: '1120ms' },
                  { x: 136, y: 97, h: 14, d: '1280ms' },
                  { x: 148, y: 85, h: 38, d: '1440ms' },
                  { x: 160, y: 92, h: 24, d: '1600ms' },
                  { x: 172, y: 96, h: 16, d: '1760ms' }
                ].map((bar) => (
                  <rect
                    key={bar.x}
                    x={bar.x}
                    y={bar.y}
                    width="5"
                    height={bar.h}
                    rx="2"
                    className="nb-wave-bar"
                    style={{ animationDelay: bar.d }}
                  />
                ))}
              </g>
              {/* Progress Ring Card */}
              <rect x="252" y="28" width="180" height="96" rx="12" fill="#FFFFFF" stroke="#0E2A1E" strokeWidth="2" />
              <circle cx="300" cy="76" r="28" fill="#F2FCD0" stroke="#0E2A1E" strokeWidth="2.5" />
              <text x="300" y="81" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0E2A1E" fontFamily="monospace">100%</text>
              <rect x="340" y="54" width="76" height="10" rx="4" fill="#0E2A1E" />
              <rect x="340" y="72" width="58" height="8" rx="4" fill="#4A6156" />
              <rect x="340" y="88" width="68" height="16" rx="8" fill="#D4F33D" stroke="#0E2A1E" strokeWidth="1.5" />
            </svg>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {[
              { label: 'Animasi', icon: Film, bg: '#D4F33D' },
              { label: 'Footage', icon: Clapperboard, bg: '#BAE6FD' },
              { label: 'Gambar', icon: ImageIcon, bg: '#FED7AA' },
              { label: 'Simulasi Interaktif', icon: Code2, bg: '#E9D5FF' }
            ].map((chip) => {
              const Icon = chip.icon;
              return (
                <span
                  key={chip.label}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold text-[#0E2A1E]"
                  style={{ backgroundColor: chip.bg, border: '1.5px solid #0E2A1E' }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {chip.label}
                </span>
              );
            })}
          </div>
        </div>

        <p className="hidden text-xs text-[#92A89C] lg:block">
          Hanya email terdaftar di ALLOWLIST Spreadsheet yang diizinkan masuk. Email alternatif memerlukan verifikasi Nama &amp; PIN.
        </p>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="flex items-center justify-center p-5 lg:col-span-6 lg:p-10">
        <div className="w-full max-w-[430px]">
          <div
            className="border p-6 shadow-md"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            {altStep ? (
              <form onSubmit={handleAltConfirmSubmit} className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setAltStep(false);
                    setError('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold underline"
                  style={{ color: 'var(--text-helper)' }}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Kembali ke Login Utama
                </button>
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-[10px] border-2"
                    style={{ backgroundColor: 'var(--warning-soft-bg)', color: 'var(--warning-soft-text)', borderColor: 'var(--border-subtle)' }}
                  >
                    <KeyRound className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold">Konfirmasi Email Alternatif</h2>
                    <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
                      Verifikasi Nama Lengkap &amp; PIN untuk menautkan email kedua Anda
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="alt-email" className="mb-1 block text-xs font-bold">Email Alternatif</label>
                  <input
                    id="alt-email"
                    type="email"
                    required
                    value={altEmail}
                    onChange={(e) => setAltEmail(e.target.value)}
                    placeholder="email.kedua@gmail.com"
                    className="min-h-[42px] w-full border px-3 text-sm"
                    style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
                <div>
                  <label htmlFor="alt-name" className="mb-1 block text-xs font-bold">Nama Lengkap (sesuai ALLOWLIST)</label>
                  <input
                    id="alt-name"
                    type="text"
                    required
                    value={altName}
                    onChange={(e) => setAltName(e.target.value)}
                    placeholder="Contoh: Arsep Ladisar"
                    className="min-h-[42px] w-full border px-3 text-sm"
                    style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
                <div>
                  <label htmlFor="alt-pin" className="mb-1 block text-xs font-bold">PIN Verifikasi 6 Digit</label>
                  <input
                    id="alt-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={altPin}
                    onChange={(e) => setAltPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="tabular-nums min-h-[42px] w-full border px-3 font-mono text-sm tracking-[0.3em]"
                    style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>

                {error && (
                  <div role="alert" className="flex items-start gap-2 rounded-[8px] px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}>
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-extrabold disabled:opacity-50"
                  style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Tautkan Email &amp; Masuk
                </button>
              </form>
            ) : (
              <>
                <div className="mb-5">
                  <h2 className="text-xl font-extrabold">Masuk ke Workspace</h2>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--text-helper)' }}>
                    Gunakan akun Google tim atau email internal terdaftar
                  </p>
                </div>

                {googleClientId ? (
                  <div className="flex justify-center">
                    <div ref={googleBtnRef} />
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleFallbackClick}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border-2 px-4 text-sm font-bold hover:bg-[var(--bg-interactive)]"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Masuk dengan Google
                  </button>
                )}

                <div className="my-4 flex items-center gap-3">
                  <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--text-helper)' }}>
                    atau passphrase internal
                  </span>
                  <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                </div>

                <form onSubmit={handlePassphraseSubmit} className="space-y-3.5">
                  <div>
                    <label htmlFor="login-email" className="mb-1 block text-xs font-bold">Email Terdaftar</label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@hikmahku.internal"
                      className="min-h-[42px] w-full border px-3 text-sm"
                      style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </div>

                  <div>
                    <label htmlFor="login-passphrase" className="mb-1 block text-xs font-bold">Passphrase Internal (&gt;= 12 karakter)</label>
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
                        className="min-h-[42px] w-full border pl-3 pr-11 text-sm"
                        style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'Sembunyikan passphrase' : 'Tampilkan passphrase'}
                        className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center"
                        style={{ color: 'var(--text-helper)' }}
                      >
                        {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div role="alert" className="flex items-start gap-2 rounded-[8px] px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}>
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p>{error}</p>
                        {retrySeconds > 0 && <p className="tabular-nums mt-0.5 font-mono">Coba lagi dalam {retrySeconds} detik.</p>}
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || retrySeconds > 0}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-extrabold disabled:opacity-50"
                    style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Masuk ke Workspace
                  </button>
                </form>

                <div className="mt-3 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setAltEmail(email);
                      setAltStep(true);
                      setError('');
                    }}
                    className="text-xs font-bold underline"
                    style={{ color: 'var(--text-helper)' }}
                  >
                    Masuk pakai email lain? Konfirmasi Nama &amp; PIN
                  </button>
                </div>

                {simMode && (
                  <div className="mt-4 space-y-2 rounded-[10px] border border-dashed p-3" style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase" style={{ color: 'var(--text-helper)' }}>Mode Simulasi Lokal</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEmail('arsep@hikmahku.internal');
                          setPassphrase('hikmahku-demo-passphrase');
                        }}
                        className="rounded-full border px-2.5 py-1 text-xs font-bold"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        Isi Demo
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        aria-label="URL /exec opsional"
                        value={simUrl}
                        onChange={(e) => setSimUrl(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className="min-h-[34px] flex-1 border px-2 font-mono text-xs"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                      />
                      <button
                        type="button"
                        onClick={() => setSimulationExecUrl(simUrl)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-[8px] border px-2.5 text-xs font-bold"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <Link2 className="h-3 w-3" />
                        Simpan
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
