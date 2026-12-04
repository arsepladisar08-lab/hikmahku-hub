import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileText,
  FolderTree,
  Kanban,
  Keyboard,
  Layers,
  Moon,
  PanelLeftOpen,
  Sun,
  Table2,
  X
} from 'lucide-react';
import { ENUMS, type JenisTugas, type NavTab, type SessionUser, type TrackerViewMode } from '../types/contract';
import { BrandLogo } from './BrandLogo';
import { HikmahkuMascot, type MascotCharacter, type MascotMood } from './HikmahkuMascot';

interface OnboardingModalProps {
  open: boolean;
  user: SessionUser;
  theme: 'light' | 'dark';
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  onComplete: (targetTab?: NavTab, viewMode?: TrackerViewMode) => void;
}

type FocusGoal = 'overview' | 'tracker' | 'tracker_kanban' | 'docs';

const FOCUS_OPTIONS: Array<{
  id: FocusGoal;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'overview',
    title: 'Mulai dari Beranda & Fokus Harian',
    desc: 'Lihat fokus produksi hari ini, progres tim, dan tugas prioritas.',
    icon: Layers
  },
  {
    id: 'tracker',
    title: 'Pantau Task Tracker & Tenggat',
    desc: 'Filter berdasarkan personel, tanggal mulai, dan Sub Project.',
    icon: Table2
  },
  {
    id: 'tracker_kanban',
    title: 'Mode Kanban di Task Tracker',
    desc: 'Pantau 4 kolom (TO DO, IN PROGRESS, IN REVIEW, DONE) dengan detail in-place.',
    icon: Kanban
  },
  {
    id: 'docs',
    title: 'Rapikan SOP & Dokumen Tim',
    desc: 'Buka dokumen Markdown atau pratinjau split Google Docs.',
    icon: FileText
  }
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  user,
  theme,
  onToggleTheme,
  onComplete
}) => {
  const [step, setStep] = useState(0);
  const [selectedGoal, setSelectedGoal] = useState<FocusGoal>('overview');
  const [previewSidebar, setPreviewSidebar] = useState(false);
  const [previewJenis, setPreviewJenis] = useState<JenisTugas>('Animasi');

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setPreviewSidebar(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onComplete();
      } else if (e.key === 'ArrowRight') {
        setStep((s) => Math.min(3, s + 1));
      } else if (e.key === 'ArrowLeft') {
        setStep((s) => Math.max(0, s - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onComplete]);

  if (!open) return null;

  const firstName = user.full_name.trim().split(/\s+/)[0] || user.full_name;
  const subPresets = ENUMS.SUB_PROJECT_DEFAULTS[previewJenis] || [];
  const totalSteps = 4;

  const content = (
    <div
      className="nb-drawer-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div
        className="nb-modal-panel flex w-full max-w-2xl flex-col overflow-hidden border-2 shadow-md"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
      >
        {/* Top Editorial Progress Header */}
        <div
          className="flex items-center justify-between gap-4 border-b-2 px-6 py-4"
          style={{ backgroundColor: 'var(--forest-solid)', borderColor: 'var(--border-subtle)', color: '#F4F7F3' }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-[10px] border-2"
              style={{ backgroundColor: '#FFFFFF', color: '#1D4ED8', borderColor: '#0E2A1E' }}
            >
              <BrandLogo className="h-4 w-4" color="#1D4ED8" />
            </span>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-white">Panduan Cepat Hikmahku Hub</p>
              <p className="tabular-nums text-[11px] text-[#A7C4B5]">
                Langkah {step + 1} dari {totalSteps} · {user.role}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onComplete()}
            aria-label="Lewati panduan onboarding"
            className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/25 px-3 text-xs font-bold text-white transition-colors hover:bg-white/10"
          >
            Lewati
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Thin Segmented Progress Bar */}
        <div className="grid grid-cols-4 gap-1.5 px-6 pt-4">
          {Array.from({ length: totalSteps }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Lompat ke langkah ${idx + 1}`}
              className="h-1.5 rounded-full transition-colors"
              style={{
                backgroundColor: idx <= step ? 'var(--accent-solid)' : 'var(--bg-interactive)',
                border: idx <= step ? '1px solid var(--border-subtle)' : '1px solid transparent'
              }}
            />
          ))}
        </div>

        {/* Interactive Step Canvas with Stitch Animated Mascot Guide */}
        <div key={step} className="nb-view-enter min-h-[310px] px-6 py-5">
          <div className="mb-4 flex items-center gap-3 rounded-[14px] border-2 px-3.5 py-2.5 dot-grid-bg" style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
            <HikmahkuMascot
              character={(['boy', 'girl', 'boy', 'girl'][step] as MascotCharacter) || 'boy'}
              mood={(['happy', 'thinking', 'excited', 'happy'][step] as MascotMood) || 'happy'}
              className="h-16 w-16 shrink-0"
            />
            <div className="min-w-0 text-xs">
              <p className="font-extrabold" style={{ color: 'var(--text-primary)' }}>
                {step === 0
                  ? `Halo ${firstName}! Siap atur fokus produksi hari ini?`
                  : step === 1
                    ? 'Tips cepat: tekan Ctrl+B atau ⌘B untuk membuka navigasi kapan saja!'
                    : step === 2
                      ? 'Semua 4 divisi produksi kini rapi dengan preset Sub Project.'
                      : 'Pilih mode Terang atau Soft Dark — nyaman untuk sesi kerja panjang.'}
              </p>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-helper)' }}>
                Pemandu Interaktif Hikmahku Hub • Langkah {step + 1} dari {totalSteps}
              </p>
            </div>
          </div>
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold" style={{ color: 'var(--accent-text)' }}>
                  01. Fokus Sesi Hari Ini
                </p>
                <h2 id="onboarding-title" className="mt-1 text-2xl font-extrabold tracking-tight" style={{ textWrap: 'balance' }}>
                  Selamat datang kembali, {firstName}. Apa prioritas utama sesi ini?
                </h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-helper)' }}>
                  Pilih titik awal yang paling relevan—ruang kerja akan langsung mengarahkan Anda setelah panduan selesai.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {FOCUS_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedGoal === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedGoal(opt.id)}
                      className="nb-interactive-card flex items-start gap-3 rounded-[14px] border-2 p-3.5 text-left"
                      style={
                        active
                          ? { backgroundColor: 'var(--accent-soft-bg)', borderColor: 'var(--border-subtle)' }
                          : { backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }
                      }
                    >
                      <span
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border"
                        style={
                          active
                            ? { backgroundColor: 'var(--accent-solid)', color: '#0E2A1E', borderColor: '#0E2A1E' }
                            : { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
                        }
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                            {opt.title}
                          </p>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--success-solid)' }} />}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-helper)' }}>
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold" style={{ color: 'var(--accent-text)' }}>
                  02. Kanvas Lega &amp; Shortcut Sidebar
                </p>
                <h2 id="onboarding-title" className="mt-1 text-2xl font-extrabold tracking-tight" style={{ textWrap: 'balance' }}>
                  Sidebar tersembunyi agar fokus lebih maksimal
                </h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-helper)' }}>
                  Buka atau tutup navigasi kapan saja lewat tombol menu di pojok kiri atas atau tekan pintasan keyboard{' '}
                  <kbd className="rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-base)' }}>
                    Ctrl+B
                  </kbd>{' '}
                  /{' '}
                  <kbd className="rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-base)' }}>
                    ⌘B
                  </kbd>
                  .
                </p>
              </div>

              {/* Interactive Mini Workspace Preview */}
              <div
                className="relative overflow-hidden rounded-[14px] border-2 p-4"
                style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewSidebar((v) => !v)}
                    className="nb-chip-toggle inline-flex min-h-[34px] items-center gap-1.5 rounded-full border-2 px-3 text-xs font-extrabold"
                    style={{
                      backgroundColor: previewSidebar ? 'var(--forest-solid)' : 'var(--bg-surface)',
                      color: previewSidebar ? '#D4F33D' : 'var(--text-primary)',
                      borderColor: 'var(--border-subtle)'
                    }}
                  >
                    <PanelLeftOpen className="h-3.5 w-3.5" />
                    {previewSidebar ? 'Tutup Pratinjau Sidebar' : 'Coba Buka Sidebar'}
                  </button>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold" style={{ color: 'var(--text-helper)' }}>
                    <Keyboard className="h-3.5 w-3.5" />
                    Shortcut aktif: Ctrl+B atau [
                  </span>
                </div>

                <div className="relative flex h-32 overflow-hidden rounded-[10px] border-2" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                  <div
                    className="flex h-full w-40 shrink-0 flex-col justify-between border-r-2 p-2.5 transition-transform duration-200"
                    style={{
                      backgroundColor: 'var(--forest-solid)',
                      borderColor: 'var(--border-subtle)',
                      color: '#F4F7F3',
                      transform: previewSidebar ? 'translateX(0)' : 'translateX(-100%)',
                      position: 'absolute',
                      insetBlock: 0,
                      left: 0,
                      zIndex: 2
                    }}
                  >
                    <div className="space-y-1 text-[11px] font-bold">
                      <div className="rounded-md px-2 py-1" style={{ backgroundColor: '#D4F33D', color: '#0E2A1E' }}>Beranda</div>
                      <div className="px-2 py-1 text-white/80">Task Tracker</div>
                      <div className="px-2 py-1 text-white/80">Kanban · Dokumen</div>
                    </div>
                    <span className="font-mono text-[10px] text-[#A7C4B5]">Esc untuk tutup</span>
                  </div>
                  <div className="flex flex-1 flex-col justify-center px-5">
                    <p className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      Area Kerja Penuh (Full-Width)
                    </p>
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--text-helper)' }}>
                      {previewSidebar
                        ? 'Sidebar meluncur masuk sebagai panel apung tanpa menggeser tata letak tabel atau kanban Anda.'
                        : 'Klik tombol "Coba Buka Sidebar" di atas untuk melihat transisi panel navigasi.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold" style={{ color: 'var(--accent-text)' }}>
                  03. Struktur Sub Project &amp; Alur Notion
                </p>
                <h2 id="onboarding-title" className="mt-1 text-2xl font-extrabold tracking-tight" style={{ textWrap: 'balance' }}>
                  Opsi Sub Project tersedia di setiap jenis produksi
                </h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-helper)' }}>
                  Coba klik salah satu jenis proyek di bawah untuk melihat preset Sub Project yang langsung tersedia di formulir tugas, Kanban, dan filter Task Tracker.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {ENUMS.JENIS_TUGAS.map((jenis) => {
                  const active = previewJenis === jenis;
                  return (
                    <button
                      key={jenis}
                      type="button"
                      onClick={() => setPreviewJenis(jenis)}
                      className="nb-chip-toggle min-h-[36px] rounded-full border-2 px-3.5 text-xs font-extrabold"
                      style={
                        active
                          ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D', borderColor: 'var(--forest-solid)' }
                          : { backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
                      }
                    >
                      {jenis}
                    </button>
                  );
                })}
              </div>

              <div
                className="rounded-[14px] border-2 p-4"
                style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  <FolderTree className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
                  Sub Project Bawaan untuk {previewJenis}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {subPresets.map((sp) => (
                    <div
                      key={sp}
                      className="rounded-[10px] border px-3 py-2 text-xs font-semibold"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      {sp}
                    </div>
                  ))}
                </div>
                <p className="mt-2.5 text-[11px]" style={{ color: 'var(--text-helper)' }}>
                  Lead &amp; Admin juga dapat menambahkan opsi Sub Project khusus pada pengaturan setiap proyek, atau mengetik opsi kustom langsung di tugas.
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold" style={{ color: 'var(--accent-text)' }}>
                  04. Kenyamanan Visual &amp; Siap Berkarya
                </p>
                <h2 id="onboarding-title" className="mt-1 text-2xl font-extrabold tracking-tight" style={{ textWrap: 'balance' }}>
                  Pilih suasana ruang kerja yang paling nyaman untuk mata Anda
                </h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-helper)' }}>
                  Transisi tema Terang &amp; Gelap kini dilengkapi animasi halus dan tersimpan otomatis di perangkat Anda.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(['light', 'dark'] as const).map((modeOption) => {
                  const active = theme === modeOption;
                  return (
                    <button
                      key={modeOption}
                      type="button"
                      onClick={(e) => {
                        if (theme !== modeOption) {
                          const rect = e.currentTarget.getBoundingClientRect();
                          onToggleTheme({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
                        }
                      }}
                      className="nb-interactive-card flex items-center justify-between gap-3 rounded-[14px] border-2 p-4 text-left"
                      style={
                        active
                          ? { backgroundColor: 'var(--accent-soft-bg)', borderColor: 'var(--border-subtle)' }
                          : { backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }
                      }
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="flex h-10 w-10 items-center justify-center rounded-[10px] border-2"
                          style={
                            modeOption === 'light'
                              ? { backgroundColor: '#F4F7F3', color: '#0E2A1E', borderColor: '#0E2A1E' }
                              : { backgroundColor: '#1C2A24', color: '#D4F33D', borderColor: '#425E51' }
                          }
                        >
                          {modeOption === 'light' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                        </span>
                        <div>
                          <p className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                            {modeOption === 'light' ? 'Mode Terang' : 'Mode Gelap'}
                          </p>
                          <p className="text-[11px]" style={{ color: 'var(--text-helper)' }}>
                            {modeOption === 'light' ? 'Sage bersih & kontras tegas' : 'Forest malam ramah mata'}
                          </p>
                        </div>
                      </div>
                      {active && (
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-full"
                          style={{ backgroundColor: 'var(--accent-solid)', color: '#0E2A1E' }}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div
                className="rounded-[12px] border p-3.5 text-xs"
                style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Tujuan sesi terpilih:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {FOCUS_OPTIONS.find((f) => f.id === selectedGoal)?.title}
                </strong>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div
          className="flex items-center justify-between gap-3 border-t-2 px-6 py-4"
          style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 px-4 text-xs font-bold disabled:opacity-40"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Sebelumnya
          </button>

          {step < totalSteps - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
              className="inline-flex min-h-[40px] items-center gap-1.5 px-5 text-xs font-extrabold"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              Lanjut
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onComplete(selectedGoal === 'tracker_kanban' ? 'tracker' : selectedGoal, selectedGoal === 'tracker_kanban' ? 'kanban' : 'table')}
              className="inline-flex min-h-[40px] items-center gap-1.5 px-5 text-xs font-extrabold"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              Mulai Bekerja
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};
