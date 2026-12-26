import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clapperboard,
  Cpu,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  ShieldCheck,
  Sparkles,
  SunMoon,
  Video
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
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  onAuthenticated: (user: SessionUser) => void;
  onEnterGuestPreview?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: (e?: React.MouseEvent<HTMLButtonElement>) => void;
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

export const LoginView: React.FC<LoginViewProps> = ({
  onAuthenticated,
  onEnterGuestPreview,
  onToggleTheme
}) => {
  const [email, setEmail] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retrySeconds, setRetrySeconds] = useState(0);
  const [simUrl, setSimUrl] = useState(getConfiguredExecUrl());

  const [altStep, setAltStep] = useState(false);
  const [altEmail, setAltEmail] = useState('');
  const [altName, setAltName] = useState('');
  const [altPin, setAltPin] = useState('');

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
    if (!googleClientId || !googleBtnRef.current || altStep) return;
    const initGis = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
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
            onAuthenticated(res.data.user);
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
  }, [googleClientId, onAuthenticated, altStep]);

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

  const jenisChips = [
    { label: 'Animasi', icon: Film, chipClass: 'bg-chip-beranda' },
    { label: 'Footage', icon: Video, chipClass: 'bg-chip-kanban' },
    { label: 'Gambar', icon: ImageIcon, chipClass: 'bg-chip-dokumen' },
    { label: 'Simulasi Interaktif', icon: Cpu, chipClass: 'bg-chip-tracker' }
  ];

  return (
    <div className="min-h-screen bg-light-background text-light-on-background dark:bg-dark-background dark:text-dark-on-background">
      {/* Mobile Centered Brand Bar (< lg, Exact Stitch code_ed075326.html) */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b-2 border-light-outline bg-light-surface px-4 dark:border-dark-outline dark:bg-dark-surface lg:hidden">
        <div className="flex items-center">
          <PWAInstallButton variant="header-light" />
        </div>
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[8px] border-2 border-light-outline bg-white text-blue-700 nb-shadow-sm dark:border-dark-outline">
            <BrandLogo className="h-5 w-5" color="#1D4ED8" />
          </span>
          <span className="font-display text-base font-bold tracking-tight">Hikmahku Hub</span>
        </div>
        <div className="flex justify-end">
          {onToggleTheme && (
            <button
              type="button"
              onClick={(e) => onToggleTheme(e)}
              aria-label="Ubah tema terang atau gelap"
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface-variant text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
            >
              <SunMoon className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      <main className="grid min-h-[calc(100vh-56px)] grid-cols-1 lg:min-h-screen lg:grid-cols-2">
        {/* Left Editorial Brand Panel (50% Desktop / Compact Hero Mobile) */}
        <section
          aria-label="Identitas Workspace Hikmahku Hub"
          className="forest-dot-grid flex flex-col justify-between gap-6 border-b-2 border-light-outline bg-light-primary p-6 text-light-on-primary dark:border-dark-outline dark:bg-dark-forest lg:gap-8 lg:border-b-0 lg:border-r-2 lg:p-12"
        >
          {/* Desktop Top Wordmark */}
          <header className="hidden items-center justify-between gap-3.5 lg:flex">
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border-2 border-light-outline bg-white text-blue-700 nb-shadow-sm">
                <BrandLogo className="h-6 w-6" color="#1D4ED8" />
              </div>
              <div className="flex flex-col">
                <span className="font-display text-lg font-bold leading-tight text-white">Hikmahku Hub</span>
                <span className="text-xs font-semibold text-[#D6E2DC]">Creative &amp; Technology Workspace</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <PWAInstallButton variant="header-dark" />
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={(e) => onToggleTheme(e)}
                  aria-label="Ubah tema terang atau gelap"
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-accent transition-colors hover:bg-white/20"
                >
                  <SunMoon className="h-4 w-4" />
                </button>
              )}
            </div>
          </header>

          {/* Editorial Headline + Minimalist SVG Pipeline Card */}
          <div className="flex max-w-xl flex-col gap-6 lg:gap-8">
            <h1 className="font-display text-[28px] font-bold leading-[1.18] tracking-tight text-white sm:text-[36px] sm:leading-[42px]">
              Fokus berkarya,{' '}
              <span className="mt-1 inline-block rounded-[8px] border-2 border-light-outline bg-accent px-3 py-0.5 text-on-accent nb-shadow-sm">
                alur rapi terjaga.
              </span>
            </h1>

            {/* Editorial Morning Studio Photo Frame */}
            <div className="relative overflow-hidden rounded-[18px] border-2 border-dark-outline bg-dark-surface nb-shadow-sm">
              <img
                src="/assets/visuals/hero-morning-studio.webp"
                alt="Ruang kerja kreatif pagi Hikmahku Hub"
                className="h-36 w-full object-cover object-center sm:h-44"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E2A1E]/90 via-[#0E2A1E]/25 to-transparent"
              />
              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">
                  Morning Starter Kit • Tim Multimedia &amp; Teknologi
                </span>
                <div className="flex items-center gap-1" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#D4F33D]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#38BDF8]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FBBF24]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#E9D5FF]" />
                </div>
              </div>
            </div>

            {/* Pipeline Produksi Card (Desktop & Tablet) */}
            <div className="hidden flex-col gap-5 rounded-[18px] border-2 border-dark-outline bg-dark-surface p-6 nb-shadow-accent sm:flex">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-light-outline bg-accent text-on-accent">
                    <Clapperboard className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-bold text-dark-on-surface">Pipeline Produksi</span>
                </div>
                <span className="tabular-nums shrink-0 rounded-full border border-dark-outline bg-dark-surface-variant px-2.5 py-0.5 font-mono text-xs font-semibold text-accent">
                  P4 INTERNAL
                </span>
              </div>

              <div className="grid grid-cols-12 items-center gap-4">
                {/* Video Timeline Bars & Animated Audio Waveform */}
                <div className="col-span-8 flex flex-col gap-3">
                  <svg
                    viewBox="0 0 260 54"
                    className="h-auto w-full"
                    role="img"
                    aria-label="Ilustrasi timeline video produksi"
                  >
                    <rect x="0" y="4" width="260" height="12" rx="6" fill="#1B3529" />
                    <rect x="6" y="6" width="112" height="8" rx="4" fill="#D4F33D" />
                    <rect x="124" y="6" width="84" height="8" rx="4" fill="#BAE6FD" />

                    <rect x="0" y="22" width="260" height="12" rx="6" fill="#1B3529" />
                    <rect x="34" y="24" width="146" height="8" rx="4" fill="#FED7AA" />
                    <rect x="186" y="24" width="58" height="8" rx="4" fill="#E9D5FF" />

                    <rect x="0" y="40" width="260" height="12" rx="6" fill="#1B3529" />
                    <rect x="14" y="42" width="194" height="8" rx="4" fill="#BBF7D0" />
                  </svg>

                  <div className="flex items-center justify-between gap-3 rounded-[12px] border border-dark-outline bg-dark-forest px-3 py-2">
                    <span className="tabular-nums font-mono text-xs font-semibold text-dark-helper">AUDIO SYNC</span>
                    <svg
                      viewBox="0 0 120 28"
                      className="h-7 w-28"
                      role="img"
                      aria-label="Gelombang audio tersinkron"
                    >
                      {[
                        { x: 4, y: 8, h: 12, fill: '#D4F33D', delay: '0s' },
                        { x: 15, y: 4, h: 20, fill: '#D4F33D', delay: '0.2s' },
                        { x: 26, y: 6, h: 16, fill: '#BAE6FD', delay: '0.4s' },
                        { x: 37, y: 2, h: 24, fill: '#D4F33D', delay: '0.6s' },
                        { x: 48, y: 7, h: 14, fill: '#FED7AA', delay: '0.8s' },
                        { x: 59, y: 3, h: 22, fill: '#D4F33D', delay: '0.2s' },
                        { x: 70, y: 6, h: 16, fill: '#E9D5FF', delay: '0.6s' },
                        { x: 81, y: 4, h: 20, fill: '#D4F33D', delay: '0s' },
                        { x: 92, y: 8, h: 12, fill: '#BBF7D0', delay: '0.4s' },
                        { x: 103, y: 5, h: 18, fill: '#D4F33D', delay: '0.8s' }
                      ].map((bar) => (
                        <rect
                          key={bar.x}
                          className="nb-wave-bar"
                          x={bar.x}
                          y={bar.y}
                          width="5"
                          height={bar.h}
                          rx="2.5"
                          fill={bar.fill}
                          style={{ animationDelay: bar.delay }}
                        />
                      ))}
                    </svg>
                  </div>
                </div>

                {/* 100% Progress Ring Card */}
                <div className="col-span-4 flex flex-col items-center justify-center gap-1.5 rounded-[16px] border border-dark-outline bg-dark-surface-variant p-3">
                  <div className="relative flex h-16 w-16 items-center justify-center">
                    <svg
                      viewBox="0 0 64 64"
                      className="h-16 w-16 -rotate-90"
                      role="img"
                      aria-label="Progres sinkronisasi 100 persen"
                    >
                      <circle cx="32" cy="32" r="26" fill="none" stroke="#12241C" strokeWidth="6" />
                      <circle
                        cx="32"
                        cy="32"
                        r="26"
                        fill="none"
                        stroke="#D4F33D"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray="163.36"
                        strokeDashoffset="0"
                      />
                    </svg>
                    <span className="tabular-nums absolute font-mono text-xs font-bold text-accent">100%</span>
                  </div>
                  <span className="whitespace-nowrap text-xs font-bold text-dark-on-surface-variant">Siap Rilis</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Strip: 4 Official Task Type Pastel Chips */}
          <footer className="flex flex-wrap items-center gap-2">
            {jenisChips.map((chip) => {
              const Icon = chip.icon;
              return (
                <span
                  key={chip.label}
                  className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-light-outline px-3 py-1.5 text-xs font-bold text-light-on-surface ${chip.chipClass}`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {chip.label}
                </span>
              );
            })}
          </footer>
        </section>

        {/* Right Auth Card Panel (50% Desktop / Stacked Mobile) */}
        <section
          aria-label="Autentikasi Internal Workspace"
          className="flex items-center justify-center bg-light-background px-4 py-8 dark:bg-dark-background lg:p-12"
        >
          <div className="flex w-full max-w-[400px] flex-col gap-6 rounded-[18px] border-2 border-light-outline bg-light-surface p-6 text-light-on-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface sm:p-8">
            {altStep ? (
              <div className="flex flex-col gap-5">
                <header className="flex flex-col gap-1">
                  <h2 className="font-display text-[22px] font-bold leading-7">Konfirmasi Email Lain</h2>
                  <p className="text-xs font-semibold text-light-helper dark:text-dark-helper">
                    Verifikasi identitas Anda sesuai daftar ALLOWLIST internal.
                  </p>
                </header>

                <form onSubmit={handleAltConfirmSubmit} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="alt-email" className="text-xs font-bold">
                      Email Alternatif
                    </label>
                    <input
                      id="alt-email"
                      type="email"
                      required
                      value={altEmail}
                      onChange={(e) => setAltEmail(e.target.value)}
                      placeholder="email.alternatif@domain.id"
                      className="min-h-[44px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3.5 py-2 text-sm font-medium text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="alt-name" className="text-xs font-bold">
                      Nama Lengkap sesuai ALLOWLIST
                    </label>
                    <input
                      id="alt-name"
                      type="text"
                      required
                      value={altName}
                      onChange={(e) => setAltName(e.target.value)}
                      placeholder="Nama lengkap terdaftar"
                      className="min-h-[44px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3.5 py-2 text-sm font-medium text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="alt-pin" className="text-xs font-bold">
                      PIN 6 Digit
                    </label>
                    <input
                      id="alt-pin"
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      value={altPin}
                      onChange={(e) => setAltPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6 digit PIN internal"
                      className="tabular-nums min-h-[44px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3.5 py-2 font-mono text-sm tracking-widest text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-[12px] border border-light-outline bg-light-danger-soft px-3 py-2 text-xs font-semibold text-light-on-danger-soft dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="nb-press mt-1 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border-2 border-light-outline bg-accent px-5 py-2.5 text-sm font-bold text-on-accent nb-shadow-sm disabled:opacity-50"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Konfirmasi &amp; Masuk</span>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>

                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setAltStep(false);
                      setError('');
                    }}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[8px] px-2 text-xs font-bold underline decoration-2 underline-offset-4 hover:bg-light-accent-soft dark:hover:bg-dark-accent-soft"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Kembali ke Masuk Utama
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                <header className="flex flex-col gap-1">
                  <h2 className="font-display text-[22px] font-bold leading-7">Masuk Workspace</h2>
                  <p className="text-xs font-semibold text-light-helper dark:text-dark-helper">
                    Akses khusus tim internal Multimedia &amp; Teknologi.
                  </p>
                </header>

                {/* Primary Google Sign-In Button */}
                {googleClientId ? (
                  <div className="flex justify-center">
                    <div ref={googleBtnRef} />
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleFallbackClick}
                    className="nb-press inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-full border-2 border-light-outline bg-light-surface px-4 py-2 text-sm font-bold text-light-on-surface nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
                  >
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-1 2.3-2 3v2.5h3.3c1.9-1.8 3-4.4 3-7.3z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.8"
                        d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.5c-.9.6-2.1 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H2.9v2.6C4.6 19.8 8 22 12 22z"
                      />
                      <path
                        fill="currentColor"
                        opacity="0.6"
                        d="M6.3 13.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.5H2.9C2.3 8.8 2 10.4 2 12s.3 3.2.9 4.5l3.4-2.6z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 5.9c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8 2 4.6 4.2 2.9 7.5l3.4 2.6c.8-2.4 3.1-4.2 5.7-4.2z"
                      />
                    </svg>
                    <span>Masuk dengan Google</span>
                  </button>
                )}

                {/* Subtle Divider */}
                <div className="flex items-center gap-3">
                  <span className="h-px flex-1 bg-light-surface-variant dark:bg-dark-outline" />
                  <span className="text-xs font-semibold text-light-helper dark:text-dark-helper">
                    atau passphrase
                  </span>
                  <span className="h-px flex-1 bg-light-surface-variant dark:bg-dark-outline" />
                </div>

                {/* Passphrase Form */}
                <form onSubmit={handlePassphraseSubmit} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="login-email" className="text-xs font-bold">
                      Email Terdaftar
                    </label>
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@hikmahku.internal"
                      className="min-h-[44px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3.5 py-2 text-sm font-medium text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="login-passphrase" className="text-xs font-bold">
                      Passphrase Internal
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="login-passphrase"
                        name="passphrase"
                        type={showPass ? 'text' : 'password'}
                        minLength={12}
                        autoComplete="current-password"
                        required
                        value={passphrase}
                        onChange={(e) => setPassphrase(e.target.value)}
                        placeholder="Minimal 12 karakter"
                        className="min-h-[44px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface py-2 pl-3.5 pr-12 text-sm font-medium text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'Sembunyikan passphrase' : 'Tampilkan passphrase'}
                        aria-pressed={showPass}
                        className="absolute right-1 inline-flex h-10 w-10 items-center justify-center rounded-[8px] text-light-on-surface hover:bg-light-surface-variant dark:text-dark-on-surface dark:hover:bg-dark-surface"
                      >
                        {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-[12px] border border-light-outline bg-light-danger-soft px-3 py-2 text-xs font-semibold text-light-on-danger-soft dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft"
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
                    className="nb-press mt-1 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border-2 border-light-outline bg-accent px-5 py-2.5 text-sm font-bold text-on-accent nb-shadow-sm disabled:opacity-50"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Masuk ke Workspace</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>

                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setAltEmail(email);
                      setAltStep(true);
                      setError('');
                    }}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-[8px] px-2 text-xs font-bold underline decoration-2 underline-offset-4 hover:bg-light-accent-soft dark:hover:bg-dark-accent-soft"
                  >
                    Pakai email lain? Konfirmasi Nama &amp; PIN
                  </button>
                </div>

                {onEnterGuestPreview && (
                  <div className="flex flex-col gap-2.5 rounded-[14px] border-2 border-light-outline bg-light-accent-soft/70 p-3.5 dark:border-dark-outline dark:bg-dark-accent-soft/60">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-light-outline bg-light-primary text-accent dark:bg-dark-forest">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                          Ingin mengenal aplikasi terlebih dahulu?
                        </div>
                        <p className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Masuk sebagai tamu dengan data contoh sederhana untuk mencoba seluruh alur kerja.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onEnterGuestPreview}
                      className="nb-press inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full border-2 border-light-outline bg-light-surface px-4 py-2 text-xs font-bold text-light-on-surface nb-shadow-sm hover:bg-white dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-variant"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-emerald-700 dark:text-accent" aria-hidden="true" />
                      <span>Coba Mode Preview Tamu</span>
                    </button>
                  </div>
                )}

                {simMode && (
                  <div className="space-y-2 rounded-[12px] border-2 border-dashed border-light-outline bg-light-surface-variant p-3 dark:border-dark-outline dark:bg-dark-surface-variant">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold uppercase text-light-helper dark:text-dark-helper">
                        Mode Simulasi Lokal
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEmail('arsep@hikmahku.internal');
                          setPassphrase('hikmahku-demo-passphrase');
                        }}
                        className="rounded-full border border-light-outline bg-light-surface px-2.5 py-1 text-xs font-bold text-light-on-surface hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
                      >
                        Isi Demo
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        aria-label="URL /exec GAS opsional"
                        value={simUrl}
                        onChange={(e) => setSimUrl(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className="min-h-[34px] flex-1 rounded-[8px] border border-light-outline bg-light-surface px-2 font-mono text-xs dark:border-dark-outline dark:bg-dark-surface"
                      />
                      <button
                        type="button"
                        onClick={() => setSimulationExecUrl(simUrl)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-[8px] border border-light-outline bg-light-surface px-2.5 text-xs font-bold hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface"
                      >
                        <Link2 className="h-3 w-3" />
                        Simpan
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
