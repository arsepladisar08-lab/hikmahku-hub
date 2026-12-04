import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Download,
  Film,
  Filter,
  FolderTree,
  Kanban,
  LayoutGrid,
  List,
  PanelLeftOpen,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  User as UserIcon,
  Users
} from 'lucide-react';
import { InspirationBoard } from './InspirationBoard';
import { HikmahkuMascot } from './HikmahkuMascot';
import {
  ENUMS,
  type AllowlistMember,
  type KanbanColumnId,
  type ProjectRecord,
  type SessionUser,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus,
  type TrackerViewMode
} from '../types/contract';
import {
  computeAutoPriority,
  filterAndSortTrackerTasks,
  formatDateOnly,
  getKanbanColumn,
  getSortedPersonelNames,
  getSubProjectOptions,
  type TrackerSortOption
} from '../lib/notionFormulas';

export function warnBadgeStyle(w?: string): React.CSSProperties {
  if (w === 'Terlambat') {
    return {
      backgroundColor: 'var(--danger-soft-bg)',
      color: 'var(--danger-soft-text)',
      borderColor: 'var(--danger-solid)'
    };
  }
  if (w === 'Hari Ini!') {
    return {
      backgroundColor: 'var(--warning-soft-bg)',
      color: 'var(--warning-soft-text)',
      borderColor: 'var(--warning-solid)'
    };
  }
  if (w === 'Done') {
    return {
      backgroundColor: 'var(--success-soft-bg)',
      color: 'var(--success-soft-text)',
      borderColor: 'var(--success-solid)'
    };
  }
  return {
    backgroundColor: 'var(--bg-interactive)',
    color: 'var(--text-primary)',
    borderColor: 'var(--border-subtle)'
  };
}

export function autoPriorityStyle(priority: TaskPriority): React.CSSProperties {
  if (priority === 'URGENT') {
    return {
      backgroundColor: 'var(--danger-soft-bg)',
      color: 'var(--danger-soft-text)',
      borderColor: 'var(--danger-solid)'
    };
  }
  if (priority === 'HIGH') {
    return {
      backgroundColor: 'var(--warning-soft-bg)',
      color: 'var(--warning-soft-text)',
      borderColor: 'var(--warning-solid)'
    };
  }
  if (priority === 'LOW') {
    return {
      backgroundColor: 'var(--success-soft-bg)',
      color: 'var(--success-soft-text)',
      borderColor: 'var(--success-solid)'
    };
  }
  return {
    backgroundColor: 'var(--bg-interactive)',
    color: 'var(--text-primary)',
    borderColor: 'var(--border-subtle)'
  };
}

function getInitials(name?: string): string {
  const clean = String(name || '?').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function getTimeGreeting(): { label: string; quote: string } {
  const hour = new Date().getHours();
  if (hour < 11) {
    return {
      label: 'Selamat pagi',
      quote: 'Mulai dari satu tugas prioritas tinggi — ritme kecil yang konsisten menggerakkan seluruh produksi.'
    };
  }
  if (hour < 15) {
    return {
      label: 'Selamat siang',
      quote: 'Jaga fokus pada tahap aktif hari ini agar tenggat produksi tetap terkendali tanpa menumpuk.'
    };
  }
  if (hour < 18) {
    return {
      label: 'Selamat sore',
      quote: 'Selesaikan sentuhan akhir dan perbarui status tahap sebelum menutup sesi kerja hari ini.'
    };
  }
  return {
    label: 'Selamat malam',
    quote: 'Kerja bagus hari ini — pastikan status tugas sudah tercatat rapi untuk memudahkan koordinasi esok hari.'
  };
}

const KANBAN_COLUMNS: Array<{
  id: KanbanColumnId;
  title: string;
  subtitle: string;
  accentColor: string;
}> = [
  {
    id: 'TODO',
    title: 'TO DO',
    subtitle: 'Belum dimulai & tugas Hold',
    accentColor: 'var(--text-helper)'
  },
  {
    id: 'IN_PROGRESS',
    title: 'IN PROGRESS',
    subtitle: 'Sedang dikerjakan (aktif)',
    accentColor: 'var(--accent-text)'
  },
  {
    id: 'IN_REVIEW',
    title: 'IN REVIEW',
    subtitle: 'Tahap Finishing & Revisi',
    accentColor: 'var(--warning-solid)'
  },
  {
    id: 'DONE',
    title: 'DONE',
    subtitle: 'Selesai review & revisi',
    accentColor: 'var(--success-solid)'
  }
];

/* ============================================================================
 * 1. BERANDA HERO OVERVIEW (v1.4 — Focused Production First, No Mood Check-in,
 *    No "+ Proyek Baru", Workload Moved to Secondary Bottom Section)
 * ============================================================================ */

interface NotionHeroOverviewProps {
  user: SessionUser;
  tasks: TaskRecord[];
  team: AllowlistMember[];
  projects?: ProjectRecord[];
  onOpenTrackerFilter: (preset: { jenis?: string; assignee?: string; warn?: string }) => void;
  onSelectTask: (task: TaskRecord) => void;
  onCreateTaskClick: () => void;
  onOpenSidebar?: () => void;
  onStartTour?: () => void;
}

export const NotionHeroOverview: React.FC<NotionHeroOverviewProps> = ({
  user,
  tasks,
  team,
  projects = [],
  onOpenTrackerFilter,
  onSelectTask,
  onCreateTaskClick,
  onOpenSidebar,
  onStartTour
}) => {
  const [focusScope, setFocusScope] = useState<'mine' | 'team'>('mine');

  const greeting = useMemo(() => getTimeGreeting(), []);
  const firstName = user.full_name.trim().split(/\s+/)[0] || user.full_name;
  const todayLabel = useMemo(() => formatDateOnly(new Date().toISOString().slice(0, 10)), []);

  const stats = useMemo(() => {
    const total = tasks.length;
    let done = 0;
    let overdue = 0;
    let dueToday = 0;
    let inReview = 0;
    let myActiveCount = 0;
    let myUrgentCount = 0;

    const myNameLower = user.full_name.trim().toLowerCase();
    const myEmailLower = user.email.trim().toLowerCase();

    const byJenis: Record<string, { total: number; done: number; active: number; urgent: number }> = {};
    for (const j of ENUMS.JENIS_TUGAS) {
      byJenis[j] = { total: 0, done: 0, active: 0, urgent: 0 };
    }

    const byPerson = new Map<
      string,
      { name: string; total: number; done: number; active: number; urgent: number }
    >();
    for (const m of team) {
      if (m.status === 'ACTIVE') {
        byPerson.set(m.full_name.toLowerCase(), {
          name: m.full_name,
          total: 0,
          done: 0,
          active: 0,
          urgent: 0
        });
      }
    }

    const activeQueue: TaskRecord[] = [];
    const myQueue: TaskRecord[] = [];

    for (const t of tasks) {
      const pct = Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
      const isDone = pct >= 100 || t.status === 'DONE';
      const autoPrio = computeAutoPriority(t);
      const col = getKanbanColumn(t);

      if (isDone) {
        done += 1;
      } else {
        activeQueue.push(t);
        if (t.peringatan_deadline === 'Terlambat') overdue += 1;
        if (t.peringatan_deadline === 'Hari Ini!') dueToday += 1;
        if (col === 'IN_REVIEW') inReview += 1;
      }

      const isMine =
        String(t.assignee_email || '').trim().toLowerCase() === myEmailLower ||
        String(t.assignee_name || '').trim().toLowerCase() === myNameLower;

      if (isMine && !isDone) {
        myActiveCount += 1;
        if (autoPrio === 'URGENT') myUrgentCount += 1;
        myQueue.push(t);
      }

      const jKey = String(t.jenis_tugas || '').trim();
      if (byJenis[jKey]) {
        byJenis[jKey].total += 1;
        if (isDone) byJenis[jKey].done += 1;
        else {
          byJenis[jKey].active += 1;
          if (autoPrio === 'URGENT') byJenis[jKey].urgent += 1;
        }
      }

      const pName = String(t.assignee_name || t.assignee_email || 'Belum Ditentukan').trim();
      const pKey = pName.toLowerCase();
      if (!byPerson.has(pKey)) {
        byPerson.set(pKey, { name: pName, total: 0, done: 0, active: 0, urgent: 0 });
      }
      const pStat = byPerson.get(pKey)!;
      pStat.total += 1;
      if (isDone) pStat.done += 1;
      else {
        pStat.active += 1;
        if (autoPrio === 'URGENT') pStat.urgent += 1;
      }
    }

    const prioWeight: Record<TaskPriority, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
    const sortQueue = (list: TaskRecord[]) =>
      [...list].sort((a, b) => {
        const pa = prioWeight[computeAutoPriority(a)];
        const pb = prioWeight[computeAutoPriority(b)];
        if (pa !== pb) return pa - pb;
        return String(a.due_date || '9999-12-31').localeCompare(String(b.due_date || '9999-12-31'));
      });

    const pctAll = total > 0 ? Math.round((done / total) * 100) : 0;
    const workloadList = Array.from(byPerson.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'id', { sensitivity: 'base' })
    );

    return {
      total,
      done,
      active: total - done,
      overdue,
      dueToday,
      inReview,
      myActiveCount,
      myUrgentCount,
      pctAll,
      byJenis,
      workloadList,
      myQueue: sortQueue(myQueue),
      teamQueue: sortQueue(activeQueue)
    };
  }, [tasks, team, user.email, user.full_name]);

  const activeList = focusScope === 'mine' && stats.myQueue.length > 0 ? stats.myQueue : stats.teamQueue;
  const showingPersonal = focusScope === 'mine' && stats.myQueue.length > 0;

  // SVG Ring metrics
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (stats.pctAll / 100) * ringCircumference;

  return (
    <div className="space-y-6">
      {/* ====================================================================
       * MOBILE HERO LAYOUT (< 768px — Ailene Soft Neo-Brutalist Style)
       * ==================================================================== */}
      <div className="space-y-4 md:hidden">
        {/* 1. Acid-Lime Highlighter Greeting + Circular Sidebar Trigger */}
        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="min-w-0 space-y-1">
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight" style={{ color: 'var(--text-primary)' }}>
              <span className="mr-1 rounded-[6px] bg-[#D4F33D] px-1.5 py-0.5 text-[#0E2A1E]">Halo,</span>
              <span className="inline-block rounded-[6px] bg-[#D4F33D] px-1.5 py-0.5 text-[#0E2A1E]">
                {firstName}
              </span>
              <span>.</span>
            </h1>
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              {stats.myActiveCount > 0
                ? `Tinggal ${stats.myActiveCount} tugas aktif lagi buat dituntasin.`
                : 'Semua tugas Anda sudah tuntas — siap ambil prioritas berikutnya.'}
            </p>
          </div>
          {onOpenSidebar && (
            <button
              type="button"
              onClick={onOpenSidebar}
              aria-label="Buka sidebar navigasi"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 shadow-sm transition-transform active:scale-95"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            >
              <PanelLeftOpen className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* 2. Peeking Mascot + Speech Bubble Teaser above Main Card */}
        <div className="relative pt-2">
          {onStartTour && (
            <div className="relative z-10 -mb-3 flex items-end justify-end gap-1.5 px-2">
              <button
                type="button"
                onClick={onStartTour}
                className="mb-3 rounded-[16px] border-2 px-3.5 py-2 text-left shadow-sm transition-transform active:scale-95"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              >
                <p className="text-[11px] font-bold leading-snug">Bingung mulai dari mana?</p>
                <p className="text-[11px] font-extrabold underline decoration-2 underline-offset-2" style={{ color: 'var(--text-primary)' }}>
                  Ikut tur 30 detik
                </p>
              </button>
              <button
                type="button"
                onClick={onStartTour}
                aria-label="Mulai tur interaktif 30 detik"
                className="relative -mb-2 shrink-0 focus:outline-none"
              >
                <HikmahkuMascot character="boy" mood="happy" className="h-[74px] w-[74px]" />
              </button>
            </div>
          )}

          {/* 3. Main Tactile Focus Card (Dot-Grid Header + Tilted Pill + Progress Ring + Top-3 Checklist) */}
          <div
            data-tour="progress-ring"
            className="relative z-20 overflow-hidden rounded-[24px] border-2 shadow-md"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)'
            }}
          >
            {/* Top Dot-Grid Panel */}
            <div
              className="dot-grid-bg relative flex flex-col items-center justify-center border-b-2 px-5 py-6"
              style={{
                backgroundColor: 'var(--bg-base)',
                borderColor: 'var(--border-subtle)'
              }}
            >
              <span
                className="absolute left-4 top-3.5 -rotate-2 rounded-full border-2 px-3 py-0.5 text-[11px] font-extrabold shadow-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              >
                Fokus Hari Ini
              </span>

              {/* Circular Progress Ring Badge */}
              <div
                className="relative mt-2 flex h-24 w-24 items-center justify-center rounded-full border-2 shadow-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)'
                }}
              >
                <svg className="h-20 w-20 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
                  <circle cx="56" cy="56" r={ringRadius} fill="none" stroke="var(--bg-interactive)" strokeWidth="10" />
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--accent-solid)"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="nb-ring-progress"
                  />
                </svg>
                <span className="tabular-nums absolute text-lg font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  {stats.pctAll}%
                </span>
              </div>
            </div>

            {/* Bottom Content Body */}
            <div className="space-y-4 p-5">
              <div className="space-y-1">
                <p className="text-xs font-extrabold" style={{ color: 'var(--accent-text)' }}>
                  Lanjut Produksi
                </p>
                <h2 className="text-xl font-extrabold leading-snug tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  {activeList[0] ? activeList[0].title : 'Semua Tugas Rampung'}
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
                  {activeList[0]
                    ? `${activeList[0].jenis_tugas || 'Produksi'}${activeList[0].sub_project ? ' · ' + activeList[0].sub_project : ''} • Tenggat ${formatDateOnly(activeList[0].due_date)}`
                    : `${stats.done} dari ${stats.total} tugas tim telah selesai.`}
                </p>
              </div>

              {/* Full-Width Acid-Lime Pill CTA */}
              <button
                type="button"
                onClick={() => (activeList[0] ? onSelectTask(activeList[0]) : onOpenTrackerFilter({}))}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border-2 px-5 text-sm font-extrabold"
                style={{
                  backgroundColor: 'var(--accent-solid)',
                  color: 'var(--accent-text-on-solid)',
                  borderColor: '#0E2A1E'
                }}
              >
                {activeList[0] ? 'Lanjutkan Tugas Prioritas' : 'Buka Task Tracker'}
                <ArrowRight className="h-4 w-4" />
              </button>

              {/* Top-3 Tactile Numbered Task Queue */}
              {activeList.length > 0 && (
                <div className="space-y-2 pt-1">
                  {activeList.slice(0, 3).map((item, idx) => {
                    const isFirst = idx === 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectTask(item)}
                        className="flex w-full items-center justify-between gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors"
                        style={
                          isFirst
                            ? {
                                backgroundColor: 'var(--accent-soft-bg)',
                                border: '2px solid var(--border-subtle)',
                                color: 'var(--accent-soft-text)'
                              }
                            : {
                                backgroundColor: 'transparent',
                                border: '1px solid transparent',
                                color: 'var(--text-primary)'
                              }
                        }
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`tabular-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border text-xs font-extrabold ${
                              isFirst ? 'border-2 shadow-sm' : ''
                            }`}
                            style={
                              isFirst
                                ? { backgroundColor: '#D4F33D', borderColor: '#0E2A1E', color: '#0E2A1E' }
                                : { backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }
                            }
                          >
                            {idx + 1}
                          </span>
                          <span className="truncate text-xs font-extrabold">{item.title}</span>
                        </div>
                        <span
                          className="tabular-nums shrink-0 text-[11px] font-bold"
                          style={{ color: isFirst ? 'var(--text-primary)' : 'var(--text-helper)' }}
                        >
                          {isFirst ? 'Berikutnya' : formatDateOnly(item.due_date)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4. Quick Action Pill Bar (mirrors "Mulai streak hari ini >" strip) */}
        <button
          type="button"
          onClick={() => onOpenTrackerFilter({})}
          className="flex min-h-[48px] w-full items-center justify-between rounded-[18px] border-2 px-4 text-xs font-extrabold shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)'
          }}
        >
          <span className="inline-flex items-center gap-2">
            <Table2 className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            Lihat semua {stats.active} tugas aktif di Task Tracker
          </span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Top Personal Greeting & Primary Actions Banner (Desktop >= 768px) */}
      <section
        className="nb-stagger-item forest-dot-grid hidden overflow-hidden rounded-[20px] border-2 p-5 shadow-md sm:p-6 md:block"
        style={{
          backgroundColor: 'var(--forest-solid)',
          borderColor: 'var(--border-subtle)',
          color: '#F4F7F3'
        }}
      >
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#D4F33D]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4F33D]/40 bg-[#D4F33D]/15 px-3 py-0.5">
                <Calendar className="h-3.5 w-3.5" />
                {todayLabel}
              </span>
              <span className="text-[#A3B8AE]">•</span>
              <span className="text-[#D6E2DC]">
                {user.department || 'Tim Multimedia & Teknologi'} ({user.role})
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {greeting.label}, {firstName}!
            </h1>
            <p className="text-xs leading-relaxed text-[#D6E2DC] sm:text-sm">
              {greeting.quote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenTrackerFilter({})}
              className="nb-chip-toggle inline-flex min-h-[42px] items-center gap-2 rounded-full border-2 border-[#D4F33D]/60 bg-white/10 px-4 text-xs font-extrabold text-white hover:bg-white/15"
            >
              <Table2 className="h-4 w-4 text-[#D4F33D]" />
              Buka Task Tracker
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onCreateTaskClick}
              className="inline-flex min-h-[42px] items-center gap-1.5 px-5 text-xs font-extrabold"
              style={{
                backgroundColor: 'var(--accent-solid)',
                color: 'var(--accent-text-on-solid)'
              }}
            >
              <Plus className="h-4 w-4" />
              Tambah Tugas
            </button>
          </div>
        </div>

        {/* 4 Clean KPI Micro-Pills */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onOpenTrackerFilter({ assignee: user.full_name })}
            className="rounded-[14px] border border-white/15 bg-white/5 p-3 text-left transition-colors hover:bg-white/10"
          >
            <p className="text-[11px] font-semibold text-[#A3B8AE]">Tugas Aktif Saya</p>
            <p className="tabular-nums mt-1 text-xl font-extrabold text-white">
              {stats.myActiveCount}
              {stats.myUrgentCount > 0 && (
                <span className="ml-2 rounded-full bg-rose-500/25 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                  {stats.myUrgentCount} Urgent
                </span>
              )}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenTrackerFilter({ warn: 'Terlambat' })}
            className="rounded-[14px] border border-white/15 bg-white/5 p-3 text-left transition-colors hover:bg-white/10"
          >
            <p className="text-[11px] font-semibold text-[#A3B8AE]">Perlu Perhatian (Terlambat)</p>
            <p className="tabular-nums mt-1 text-xl font-extrabold text-[#FDA4AF]">
              {stats.overdue}
              {stats.dueToday > 0 && (
                <span className="ml-2 text-[11px] font-semibold text-[#FDE68A]">
                  +{stats.dueToday} hari ini
                </span>
              )}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenTrackerFilter({})}
            className="rounded-[14px] border border-white/15 bg-white/5 p-3 text-left transition-colors hover:bg-white/10"
          >
            <p className="text-[11px] font-semibold text-[#A3B8AE]">Tahap In Review</p>
            <p className="tabular-nums mt-1 text-xl font-extrabold text-[#FDE68A]">
              {stats.inReview}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenTrackerFilter({ warn: 'Done' })}
            className="rounded-[14px] border border-white/15 bg-white/5 p-3 text-left transition-colors hover:bg-white/10"
          >
            <p className="text-[11px] font-semibold text-[#A3B8AE]">Total Selesai</p>
            <p className="tabular-nums mt-1 text-xl font-extrabold text-[#D4F33D]">
              {stats.done}{' '}
              <span className="text-xs font-semibold text-[#A3B8AE]">/ {stats.total}</span>
            </p>
          </button>
        </div>
      </section>

      {/* FULL-WIDTH 12-COL: Fokus Produksi Saat Ini + Animated SVG Progress Ring */}
      <section
        data-tour="progress-ring"
        className="nb-stagger-item dot-grid-bg hidden rounded-[20px] border-2 p-5 shadow-md sm:p-6 md:block"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          {/* Left: Progress Ring Summary */}
          <div className="flex items-center gap-4 lg:w-72 lg:shrink-0">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--bg-interactive)"
                  strokeWidth="10"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--accent-solid)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="nb-ring-progress"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="tabular-nums text-2xl font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  {stats.pctAll}%
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-helper)' }}>
                  Selesai
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent-text)' }}>
                Fokus Produksi Saat Ini
              </p>
              <h2 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {stats.active} Tugas Aktif
              </h2>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-helper)' }}>
                Klik salah satu tugas di samping untuk membuka Detail Tugas langsung tanpa berpindah halaman.
              </p>
            </div>
          </div>

          {/* Right: Actionable Priority Queue */}
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex rounded-full border-2 p-0.5"
                style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setFocusScope('mine')}
                  className="rounded-full px-3.5 py-1 text-xs font-extrabold transition-colors"
                  style={
                    focusScope === 'mine'
                      ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  Tugas Saya ({stats.myQueue.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFocusScope('team')}
                  className="rounded-full px-3.5 py-1 text-xs font-extrabold transition-colors"
                  style={
                    focusScope === 'team'
                      ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  Semua Tim ({stats.teamQueue.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => onOpenTrackerFilter(showingPersonal ? { assignee: user.full_name } : {})}
                className="inline-flex items-center gap-1 text-xs font-extrabold hover:underline"
                style={{ color: 'var(--accent-text)' }}
              >
                Lihat seluruh daftar di Task Tracker
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {activeList.length === 0 ? (
              <div
                className="flex items-center gap-3 rounded-[14px] border-2 border-dashed p-5 text-xs"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }}
              >
                <CheckCircle2 className="h-5 w-5 shrink-0" style={{ color: 'var(--success-solid)' }} />
                <span>Semua tugas pada tampilan ini sudah selesai. Klik &ldquo;Tambah Tugas&rdquo; untuk memulai produksi baru.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {activeList.slice(0, 6).map((item) => {
                  const autoPrio = computeAutoPriority(item);
                  const pct = Number(item.progress_pct ?? 0);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectTask(item)}
                      className="nb-interactive-card flex flex-col justify-between gap-2.5 rounded-[14px] border-2 p-3.5 text-left"
                      style={{
                        backgroundColor: 'var(--bg-base)',
                        borderColor: 'var(--border-subtle)'
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-extrabold"
                            style={{
                              backgroundColor: 'var(--forest-solid)',
                              color: '#D4F33D',
                              borderColor: 'var(--border-subtle)'
                            }}
                          >
                            {getInitials(item.assignee_name || item.assignee_email)}
                          </span>
                          <span className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                            {item.assignee_name || item.assignee_email || 'Belum ditentukan'}
                          </span>
                        </div>
                        <span
                          className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                          style={autoPriorityStyle(autoPrio)}
                        >
                          {autoPrio}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <p className="line-clamp-2 text-sm font-extrabold leading-snug" style={{ color: 'var(--text-primary)' }}>
                          {item.title}
                        </p>
                        <p className="text-[11px] font-medium" style={{ color: 'var(--text-helper)' }}>
                          {item.jenis_tugas || 'Produksi'}
                          {item.sub_project ? ` · ${item.sub_project}` : ''} • Berikutnya:{' '}
                          <strong style={{ color: 'var(--text-secondary)' }}>
                            {item.tahap_berikutnya || 'Mulai'}
                          </strong>
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <div
                            className="h-1.5 w-20 overflow-hidden rounded-full"
                            style={{ backgroundColor: 'var(--bg-interactive)' }}
                          >
                            <div
                              className="nb-progress-fill h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: pct >= 75 ? 'var(--success-solid)' : 'var(--accent-solid)'
                              }}
                            />
                          </div>
                          <span className="tabular-nums text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                            {pct}%
                          </span>
                        </div>

                        <span
                          className="tabular-nums inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                          style={warnBadgeStyle(item.peringatan_deadline)}
                        >
                          <Calendar className="h-3 w-3" />
                          {formatDateOnly(item.due_date)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4 Official Production Pillars */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            4 Pilar Produksi Hikmahku
          </h2>
          <span className="text-xs font-medium" style={{ color: 'var(--text-helper)' }}>
            Klik pilar untuk memfilter Task Tracker
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ENUMS.JENIS_TUGAS.map((jenis) => {
            const st = stats.byJenis[jenis] || { total: 0, done: 0, active: 0, urgent: 0 };
            const pct = st.total > 0 ? Math.round((st.done / st.total) * 100) : 0;
            const projMatch = projects.find((p) =>
              p.name.toLowerCase().includes(jenis.split(' ')[0].toLowerCase())
            );
            const subCount = getSubProjectOptions(jenis, projMatch?.sub_projects, tasks).length;

            return (
              <button
                key={jenis}
                type="button"
                onClick={() => onOpenTrackerFilter({ jenis })}
                className="nb-interactive-card flex flex-col justify-between gap-3 rounded-[16px] border-2 p-4 text-left shadow-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)'
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-[10px] border-2"
                    style={{
                      backgroundColor: 'var(--accent-soft-bg)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    <Film className="h-4 w-4" />
                  </span>
                  {st.urgent > 0 && (
                    <span
                      className="rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                      style={autoPriorityStyle('URGENT')}
                    >
                      {st.urgent} Urgent
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    {jenis}
                  </p>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-helper)' }}>
                    {st.active} aktif · {st.done} selesai · {subCount} sub project
                  </p>
                </div>

                <div className="space-y-1">
                  <div
                    className="h-2 w-full overflow-hidden rounded-full border"
                    style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div
                      className="nb-progress-fill h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: 'var(--accent-solid)' }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                    <span className="tabular-nums">{pct}% rampung</span>
                    <span className="tabular-nums">{st.total} tugas</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* PAPAN INSPIRASI & QUOTES (Moodboard Tim — Stitch v1.4) */}
      <InspirationBoard />

      {/* SECONDARY BOTTOM SECTION: Beban Kerja Tim Hikmahku (dipindah ke bawah sesuai review) */}
      <section
        className="rounded-[18px] border-2 p-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Ringkasan Beban Kerja Tim Hikmahku
            </h2>
          </div>
          <span className="text-[11px] font-medium" style={{ color: 'var(--text-helper)' }}>
            Informasi pendukung • Klik nama personel untuk melihat daftar tugasnya
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {stats.workloadList.map((member) => {
            const pct = member.total > 0 ? Math.round((member.done / member.total) * 100) : 0;
            return (
              <button
                key={member.name}
                type="button"
                onClick={() => onOpenTrackerFilter({ assignee: member.name })}
                className="flex items-center justify-between gap-3 rounded-[12px] border px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-base)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold"
                    style={{
                      backgroundColor: 'var(--bg-interactive)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    {getInitials(member.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      {member.name}
                    </p>
                    <p className="tabular-nums text-[11px]" style={{ color: 'var(--text-helper)' }}>
                      {member.active} aktif · {member.done}/{member.total} selesai ({pct}%)
                    </p>
                  </div>
                </div>
                {member.urgent > 0 && (
                  <span
                    className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                    style={autoPriorityStyle('URGENT')}
                  >
                    {member.urgent} Urgent
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

/* ============================================================================
 * 2. UNIFIED TASK TRACKER (v1.4 — Tabel [default] | Kanban View Mode,
 *    Personel FIRST, Auto-Priority, Date-Only, Hidden Ticket Codes, In-Place Drawer)
 * ============================================================================ */

interface NotionTrackerViewProps {
  user: SessionUser;
  tasks: TaskRecord[];
  team: AllowlistMember[];
  projects?: ProjectRecord[];
  initialJenis?: string;
  initialAssignee?: string;
  initialWarn?: string;
  initialViewMode?: TrackerViewMode;
  onSelectTask: (task: TaskRecord) => void;
  onCreateTaskClick: () => void;
  onMoveTaskStatus?: (task: TaskRecord, targetStatus: TaskStatus) => Promise<void> | void;
}

export const NotionTrackerView: React.FC<NotionTrackerViewProps> = ({
  user,
  tasks,
  team,
  projects = [],
  initialJenis = '',
  initialAssignee = '',
  initialWarn = '',
  initialViewMode = 'table',
  onSelectTask,
  onCreateTaskClick,
  onMoveTaskStatus
}) => {
  const [viewMode, setViewMode] = useState<TrackerViewMode>(initialViewMode);
  const [kanbanDensity, setKanbanDensity] = useState<'compact' | 'detail'>('compact');
  const [movingTaskId, setMovingTaskId] = useState<string | null>(null);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [showSubProjectCol, setShowSubProjectCol] = useState(true);
  const [showStartDateCol, setShowStartDateCol] = useState(false);
  const [showModulCol, setShowModulCol] = useState(false);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(initialWarn !== 'Done');
  const [filterJenis, setFilterJenis] = useState(initialJenis);
  const [filterSubProject, setFilterSubProject] = useState('');
  const [filterAssignee, setFilterAssignee] = useState(initialAssignee);
  const [filterPriority, setFilterPriority] = useState('');
  const [filterModul, setFilterModul] = useState('');
  const [filterWarn, setFilterWarn] = useState(initialWarn);
  const [filterStartFrom, setFilterStartFrom] = useState('');
  const [filterStartTo, setFilterStartTo] = useState('');
  const [sortBy, setSortBy] = useState<TrackerSortOption>('start_desc');

  const personelOptions = useMemo(
    () => getSortedPersonelNames(team.map((m) => m.full_name), tasks),
    [team, tasks]
  );

  const subProjectOptions = useMemo(() => {
    const projectSubs = projects.flatMap((p) => (p.sub_projects ? [p.sub_projects] : [])).join(',');
    return getSubProjectOptions(filterJenis, projectSubs, tasks);
  }, [filterJenis, projects, tasks]);

  const filtered = useMemo(
    () =>
      filterAndSortTrackerTasks(tasks, {
        search,
        onlyActive,
        filterJenis,
        filterSubProject,
        filterAssignee,
        filterPriority,
        filterModul,
        filterWarn,
        filterStartDateFrom: filterStartFrom,
        filterStartDateTo: filterStartTo,
        sortBy
      }),
    [
      tasks,
      search,
      onlyActive,
      filterJenis,
      filterSubProject,
      filterAssignee,
      filterPriority,
      filterModul,
      filterWarn,
      filterStartFrom,
      filterStartTo,
      sortBy
    ]
  );

  // Group filtered tasks into 4 canonical Kanban columns
  const kanbanBuckets = useMemo(() => {
    const buckets: Record<KanbanColumnId, TaskRecord[]> = {
      TODO: [],
      IN_PROGRESS: [],
      IN_REVIEW: [],
      DONE: []
    };

    // For Kanban view, if user wants DONE column populated even when onlyActive is on,
    // we also gather matching DONE tasks respecting all other filters!
    const sourceForKanban = onlyActive
      ? filterAndSortTrackerTasks(tasks, {
          search,
          onlyActive: false,
          filterJenis,
          filterSubProject,
          filterAssignee,
          filterPriority,
          filterModul,
          filterWarn,
          filterStartDateFrom: filterStartFrom,
          filterStartDateTo: filterStartTo,
          sortBy
        })
      : filtered;

    for (const t of sourceForKanban) {
      const col = getKanbanColumn(t);
      buckets[col].push(t);
    }

    // Pin overdue / URGENT tasks at the top of IN_PROGRESS
    buckets.IN_PROGRESS.sort((a, b) => {
      const aOver = a.peringatan_deadline === 'Terlambat' || computeAutoPriority(a) === 'URGENT' ? 0 : 1;
      const bOver = b.peringatan_deadline === 'Terlambat' || computeAutoPriority(b) === 'URGENT' ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      return String(a.due_date || '9999-12-31').localeCompare(String(b.due_date || '9999-12-31'));
    });

    return buckets;
  }, [
    filtered,
    onlyActive,
    tasks,
    search,
    filterJenis,
    filterSubProject,
    filterAssignee,
    filterPriority,
    filterModul,
    filterWarn,
    filterStartFrom,
    filterStartTo,
    sortBy
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedTasks = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const activeFilterCount = [
    search,
    filterJenis,
    filterSubProject,
    filterAssignee,
    filterPriority,
    filterModul,
    filterWarn,
    filterStartFrom,
    filterStartTo
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearch('');
    setFilterJenis('');
    setFilterSubProject('');
    setFilterAssignee('');
    setFilterPriority('');
    setFilterModul('');
    setFilterWarn('');
    setFilterStartFrom('');
    setFilterStartTo('');
    setOnlyActive(true);
    setSortBy('start_desc');
    setPage(1);
  };

  const handleExportCsv = () => {
    const headers = [
      'Personel',
      'Nama Tugas',
      'Jenis Tugas',
      'Sub Project',
      'Progress (%)',
      'Tahap Berikutnya',
      'Tanggal Mulai',
      'Tenggat',
      'Prioritas Otomatis',
      'Status Deadline',
      'Modul'
    ];
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((x) => [
      x.assignee_name || x.assignee_email,
      x.title,
      x.jenis_tugas || '',
      x.sub_project || '',
      Number(x.progress_pct ?? (x.status === 'DONE' ? 100 : 0)),
      x.tahap_berikutnya || '',
      formatDateOnly(x.tanggal_mulai || x.created_at),
      formatDateOnly(x.due_date),
      computeAutoPriority(x),
      x.peringatan_deadline || '',
      x.modul ? 'Ya' : 'Tidak'
    ]);
    const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hikmahku-task-tracker-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleQuickMove = async (task: TaskRecord, target: TaskStatus) => {
    if (!onMoveTaskStatus) return;
    setMovingTaskId(task.id);
    try {
      await onMoveTaskStatus(task, target);
    } finally {
      setMovingTaskId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Bar with Unified View Mode Toggle (Tabel [default] | Kanban) */}
      <div
        className="flex flex-col justify-between gap-3 rounded-[18px] border-2 p-4 shadow-sm sm:flex-row sm:items-center"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Task Tracker
            </h1>
            <span
              className="tabular-nums rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
              style={{
                backgroundColor: 'var(--accent-soft-bg)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent-soft-text)'
              }}
            >
              {filtered.length} tugas
            </span>
          </div>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--text-helper)' }}>
            Prioritas dihitung otomatis dari tenggat &amp; tahap pengerjaan • Klik tugas untuk membuka detail langsung di sini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented View Mode Switcher */}
          <div
            role="tablist"
            aria-label="Mode tampilan Task Tracker"
            className="inline-flex rounded-full border-2 p-0.5"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'table'}
              onClick={() => setViewMode('table')}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold transition-colors"
              style={
                viewMode === 'table'
                  ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Table2 className="h-3.5 w-3.5" />
              Tabel
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'kanban'}
              onClick={() => setViewMode('kanban')}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold transition-colors"
              style={
                viewMode === 'kanban'
                  ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Kanban className="h-3.5 w-3.5" />
              Kanban
            </button>
          </div>

          {viewMode === 'kanban' && (
            <div
              className="inline-flex rounded-full border-2 p-0.5"
              style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setKanbanDensity('compact')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 text-[11px] font-bold"
                style={
                  kanbanDensity === 'compact'
                    ? { backgroundColor: 'var(--accent-soft-bg)', color: 'var(--accent-soft-text)' }
                    : { color: 'var(--text-helper)' }
                }
              >
                <List className="h-3.5 w-3.5" />
                Ringkas
              </button>
              <button
                type="button"
                onClick={() => setKanbanDensity('detail')}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 text-[11px] font-bold"
                style={
                  kanbanDensity === 'detail'
                    ? { backgroundColor: 'var(--accent-soft-bg)', color: 'var(--accent-soft-text)' }
                    : { color: 'var(--text-helper)' }
                }
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Detail
              </button>
            </div>
          )}

          {viewMode === 'table' && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setColMenuOpen((v) => !v)}
                aria-expanded={colMenuOpen}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-bold"
                style={{
                  backgroundColor: colMenuOpen ? 'var(--accent-soft-bg)' : 'var(--bg-base)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Kolom
              </button>
              {colMenuOpen && (
                <div
                  className="absolute right-0 z-20 mt-2 w-48 space-y-2 rounded-[14px] border-2 p-3 shadow-md"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <p className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-helper)' }}>
                    Kolom Opsional
                  </p>
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={showSubProjectCol} onChange={(e) => setShowSubProjectCol(e.target.checked)} className="accent-[#0E2A1E]" />
                    Sub Project
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={showStartDateCol} onChange={(e) => setShowStartDateCol(e.target.checked)} className="accent-[#0E2A1E]" />
                    Tanggal Mulai
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                    <input type="checkbox" checked={showModulCol} onChange={(e) => setShowModulCol(e.target.checked)} className="accent-[#0E2A1E]" />
                    Kolom Modul
                  </label>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-bold"
            style={{
              backgroundColor: 'var(--bg-base)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)'
            }}
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={onCreateTaskClick}
            className="inline-flex min-h-[38px] items-center gap-1.5 px-4 text-xs font-extrabold"
            style={{
              backgroundColor: 'var(--accent-solid)',
              color: 'var(--accent-text-on-solid)'
            }}
          >
            <Plus className="h-4 w-4" />
            Tambah Tugas
          </button>
        </div>
      </div>

      {/* Shared Filter Bar */}
      <div
        className="space-y-3 rounded-[16px] border-2 p-4 shadow-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--text-helper)' }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama tugas, personel, atau sub project..."
              className="min-h-[38px] w-full border pl-9 pr-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-base)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => setFilterAssignee(filterAssignee === user.full_name ? '' : user.full_name)}
            className="nb-chip-toggle inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-extrabold"
            style={
              filterAssignee === user.full_name
                ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D', borderColor: 'var(--forest-solid)' }
                : { backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
            }
          >
            <UserIcon className="h-3.5 w-3.5" />
            Tugas Saya
          </button>

          <button
            type="button"
            onClick={() => setFilterPriority(filterPriority === 'URGENT' ? '' : 'URGENT')}
            className="nb-chip-toggle inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-extrabold"
            style={
              filterPriority === 'URGENT'
                ? autoPriorityStyle('URGENT')
                : { backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
            }
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Urgent
          </button>

          {viewMode === 'table' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setOnlyActive(true);
                  setFilterWarn('');
                  setPage(1);
                }}
                className="nb-chip-toggle inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-extrabold"
                style={
                  onlyActive && !filterWarn
                    ? { backgroundColor: 'var(--accent-soft-bg)', color: 'var(--accent-soft-text)', borderColor: 'var(--border-subtle)' }
                    : { backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
                }
              >
                Sedang Berjalan
              </button>
              <button
                type="button"
                onClick={() => {
                  setOnlyActive(false);
                  setFilterWarn('');
                  setPage(1);
                }}
                className="nb-chip-toggle inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-extrabold"
                style={
                  !onlyActive && !filterWarn
                    ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D', borderColor: 'var(--forest-solid)' }
                    : { backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
                }
              >
                Semua
              </button>
            </>
          )}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border-2 px-3 text-xs font-bold"
              style={{
                borderColor: 'var(--danger-solid)',
                color: 'var(--danger-soft-text)',
                backgroundColor: 'var(--danger-soft-bg)'
              }}
            >
              Reset ({activeFilterCount})
            </button>
          )}
        </div>

        {/* Secondary Structured Filter Row */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <select
            aria-label="Filter Personel"
            value={filterAssignee}
            onChange={(e) => setFilterAssignee(e.target.value)}
            className="min-h-[36px] border px-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <option value="">Semua Personel (A–Z)</option>
            {personelOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Jenis Tugas"
            value={filterJenis}
            onChange={(e) => {
              setFilterJenis(e.target.value);
              setFilterSubProject('');
            }}
            className="min-h-[36px] border px-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <option value="">Semua Jenis</option>
            {ENUMS.JENIS_TUGAS.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Sub Project"
            value={filterSubProject}
            onChange={(e) => setFilterSubProject(e.target.value)}
            className="min-h-[36px] border px-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <option value="">Semua Sub Project</option>
            {subProjectOptions.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Prioritas Otomatis"
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="min-h-[36px] border px-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <option value="">Semua Prioritas</option>
            {ENUMS.TASK_PRIORITY.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Deadline"
            value={filterWarn}
            onChange={(e) => {
              setFilterWarn(e.target.value);
              if (e.target.value === 'Done') setOnlyActive(false);
            }}
            className="min-h-[36px] border px-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <option value="">Semua Tenggat</option>
            <option value="Terlambat">Terlambat</option>
            <option value="Hari Ini!">Hari Ini!</option>
            <option value="On Progress">On Progress</option>
            <option value="Done">Done</option>
          </select>

          <select
            aria-label="Urutkan Daftar"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as TrackerSortOption)}
            className="min-h-[36px] border px-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <option value="start_desc">Terbaru</option>
            <option value="due_asc">Tenggat Terdekat</option>
            <option value="assignee_asc">Personel (A–Z)</option>
            <option value="assignee_desc">Personel (Z–A)</option>
            <option value="start_asc">Terlama</option>
          </select>
        </div>

        {/* Optional Date Range + Modul row */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--text-helper)' }}>
          <span className="inline-flex items-center gap-1 font-bold">
            <Filter className="h-3 w-3" />
            Tanggal Mulai:
          </span>
          <input
            type="date"
            aria-label="Tanggal mulai dari"
            value={filterStartFrom}
            onChange={(e) => setFilterStartFrom(e.target.value)}
            className="min-h-[30px] border px-2 text-xs"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          />
          <span>s/d</span>
          <input
            type="date"
            aria-label="Tanggal mulai sampai"
            value={filterStartTo}
            onChange={(e) => setFilterStartTo(e.target.value)}
            className="min-h-[30px] border px-2 text-xs"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          />
          <select
            aria-label="Filter Modul"
            value={filterModul}
            onChange={(e) => setFilterModul(e.target.value)}
            className="ml-auto min-h-[30px] border px-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <option value="">Modul: Semua</option>
            <option value="Ya">Modul: Ya</option>
            <option value="Tidak">Modul: Tidak</option>
          </select>
        </div>
      </div>

      {/* ====================================================================
       * MODE A: TABEL VIEW (Default) — PERSONEL FIRST, NO TICKET CODE, DATE-ONLY
       * ==================================================================== */}
      {viewMode === 'table' && (
        <div
          className="overflow-hidden rounded-[18px] border-2 shadow-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {filtered.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Tidak ada tugas yang cocok dengan filter saat ini
              </p>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-helper)' }}>
                Coba ubah filter atau nonaktifkan &ldquo;Aktif saja&rdquo; untuk melihat tugas selesai.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-full border-2 px-4 py-2 text-xs font-extrabold"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr
                      className="border-b-2 text-[11px] font-extrabold uppercase tracking-wider"
                      style={{
                        backgroundColor: 'var(--bg-base)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      <th className="px-4 py-3">Personel</th>
                      <th className="px-4 py-3">Nama Tugas</th>
                      <th className="px-3 py-3">Jenis</th>
                      <th className="px-3 py-3">Progress</th>
                      <th className="px-3 py-3">Tahap Berikutnya</th>
                      {showStartDateCol && <th className="px-3 py-3">Tgl Mulai</th>}
                      <th className="px-3 py-3">Tenggat</th>
                      {showModulCol && <th className="px-3 py-3">Modul</th>}
                      <th className="px-4 py-3 text-right">Prioritas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {pagedTasks.map((x) => {
                      const pct = Number(x.progress_pct ?? (x.status === 'DONE' ? 100 : 0));
                      const autoPrio = computeAutoPriority(x);
                      return (
                        <tr
                          key={x.id}
                          onClick={() => onSelectTask(x)}
                          className="nb-row-hover cursor-pointer hover:bg-[var(--bg-base)]"
                        >
                          {/* 1. PERSONEL FIRST */}
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-extrabold"
                                style={{
                                  backgroundColor: 'var(--forest-solid)',
                                  color: '#D4F33D',
                                  borderColor: 'var(--border-subtle)'
                                }}
                              >
                                {getInitials(x.assignee_name || x.assignee_email)}
                              </span>
                              <span className="font-extrabold" style={{ color: 'var(--text-primary)' }}>
                                {x.assignee_name || x.assignee_email || 'Belum ditentukan'}
                              </span>
                            </div>
                          </td>

                          {/* 2. NAMA TUGAS (No ticket code!) */}
                          <td className="max-w-xs px-4 py-3">
                            <p className="font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                              {x.title}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-helper)' }}>
                              {showSubProjectCol && x.sub_project && (
                                <span className="inline-flex items-center gap-1 font-semibold">
                                  <FolderTree className="h-3 w-3" />
                                  {x.sub_project}
                                </span>
                              )}
                              {x.modul && (
                                <span
                                  className="rounded-full border px-1.5 py-0.2 text-[10px] font-bold"
                                  style={{
                                    backgroundColor: 'var(--accent-soft-bg)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--accent-soft-text)'
                                  }}
                                >
                                  Modul
                                </span>
                              )}
                            </div>
                          </td>

                          {/* 3. JENIS */}
                          <td className="whitespace-nowrap px-3 py-3 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                            {x.jenis_tugas || '—'}
                          </td>

                          {/* 4. PROGRESS */}
                          <td className="whitespace-nowrap px-3 py-3">
                            <div className="flex items-center gap-2">
                              <div
                                className="h-2 w-16 overflow-hidden rounded-full border"
                                style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                              >
                                <div
                                  className="nb-progress-fill h-full rounded-full"
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor: pct >= 100 ? 'var(--success-solid)' : 'var(--accent-solid)'
                                  }}
                                />
                              </div>
                              <span className="tabular-nums font-extrabold" style={{ color: 'var(--text-primary)' }}>
                                {pct}%
                              </span>
                            </div>
                          </td>

                          {/* 5. TAHAP BERIKUTNYA */}
                          <td className="whitespace-nowrap px-3 py-3 font-medium" style={{ color: 'var(--text-secondary)' }}>
                            {x.tahap_berikutnya || (pct >= 100 ? 'Selesai' : '—')}
                          </td>

                          {showStartDateCol && (
                            <td className="tabular-nums whitespace-nowrap px-3 py-3 font-medium" style={{ color: 'var(--text-helper)' }}>
                              {formatDateOnly(x.tanggal_mulai || x.created_at)}
                            </td>
                          )}

                          {/* 6. TENGGAT (DATE-ONLY!) */}
                          <td className="whitespace-nowrap px-3 py-3">
                            <span
                              className="tabular-nums inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                              style={warnBadgeStyle(x.peringatan_deadline)}
                            >
                              <Calendar className="h-3 w-3" />
                              {formatDateOnly(x.due_date)}
                            </span>
                          </td>

                          {showModulCol && (
                            <td className="whitespace-nowrap px-3 py-3 font-bold" style={{ color: 'var(--text-secondary)' }}>
                              {x.modul ? 'Ya' : 'Tidak'}
                            </td>
                          )}

                          {/* 7. PRIORITAS OTOMATIS */}
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <span
                              title="Prioritas dihitung otomatis: URGENT (terlambat/hari ini), HIGH (H-1..H-2/Revisi), MEDIUM (aktif >= H+3), LOW (Selesai/Hold)"
                              className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
                              style={autoPriorityStyle(autoPrio)}
                            >
                              {autoPrio}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List (Personel first, no ticket code, date-only) */}
              <div className="divide-y md:hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                {pagedTasks.map((x) => {
                  const pct = Number(x.progress_pct ?? (x.status === 'DONE' ? 100 : 0));
                  const autoPrio = computeAutoPriority(x);
                  return (
                    <button
                      key={x.id}
                      type="button"
                      onClick={() => onSelectTask(x)}
                      className="block w-full space-y-2 p-4 text-left transition-colors active:bg-[var(--bg-base)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-extrabold"
                            style={{ backgroundColor: 'var(--forest-solid)', color: '#D4F33D', borderColor: 'var(--border-subtle)' }}
                          >
                            {getInitials(x.assignee_name || x.assignee_email)}
                          </span>
                          <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                            {x.assignee_name || x.assignee_email || 'Belum ditentukan'}
                          </span>
                        </div>
                        <span
                          className="rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                          style={autoPriorityStyle(autoPrio)}
                        >
                          {autoPrio}
                        </span>
                      </div>

                      <p className="text-sm font-extrabold leading-snug" style={{ color: 'var(--text-primary)' }}>
                        {x.title}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: 'var(--text-helper)' }}>
                          {x.jenis_tugas || 'Produksi'}
                          {x.sub_project ? ` · ${x.sub_project}` : ''} • {pct}%
                        </span>
                        <span
                          className="tabular-nums inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold"
                          style={warnBadgeStyle(x.peringatan_deadline)}
                        >
                          {formatDateOnly(x.due_date)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Pagination Footer (25 baris/halaman — Stitch v1.4) */}
              {filtered.length > PAGE_SIZE && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t-2 px-4 py-3 text-xs"
                  style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                >
                  <span className="tabular-nums font-semibold" style={{ color: 'var(--text-helper)' }}>
                    Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} dari {filtered.length} tugas (Halaman {safePage}/{totalPages})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border-2 px-3 font-bold disabled:opacity-40"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Sebelumnya
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border-2 px-3 font-bold disabled:opacity-40"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      Berikutnya
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ====================================================================
       * MODE B: KANBAN VIEW (4 Columns, Fixed Height Scroll, In-Place Detail Drawer)
       * ==================================================================== */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {KANBAN_COLUMNS.map((col) => {
            const colTasks = kanbanBuckets[col.id];
            const isDoneCol = col.id === 'DONE';
            const visibleCards = isDoneCol ? colTasks.slice(0, 8) : colTasks;
            const hiddenDoneCount = isDoneCol ? Math.max(0, colTasks.length - 8) : 0;

            return (
              <div
                key={col.id}
                className="flex flex-col overflow-hidden rounded-[18px] border-2 shadow-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                {/* Column Header */}
                <div
                  className="flex items-center justify-between gap-2 border-b-2 px-3.5 py-3"
                  style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: col.accentColor }}
                      />
                      <h2 className="text-xs font-extrabold tracking-wider" style={{ color: 'var(--text-primary)' }}>
                        {col.title}
                      </h2>
                    </div>
                    <p className="mt-0.5 text-[10px] font-medium" style={{ color: 'var(--text-helper)' }}>
                      {col.subtitle}
                    </p>
                  </div>
                  <span
                    className="tabular-nums rounded-full border px-2.5 py-0.5 text-xs font-extrabold"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    {colTasks.length}
                  </span>
                </div>

                {/* Fixed-Height Internal Scroll List */}
                <div className="max-h-[560px] flex-1 space-y-2.5 overflow-y-auto p-3">
                  {visibleCards.length === 0 ? (
                    <div
                      className="rounded-[12px] border-2 border-dashed p-5 text-center text-[11px]"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }}
                    >
                      Belum ada tugas di kolom {col.title}.
                    </div>
                  ) : (
                    visibleCards.map((t) => {
                      const autoPrio = computeAutoPriority(t);
                      const pct = Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
                      const isOverdueActive =
                        col.id === 'IN_PROGRESS' && t.peringatan_deadline === 'Terlambat';

                      return (
                        <div
                          key={t.id}
                          onClick={() => onSelectTask(t)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectTask(t);
                            }
                          }}
                          className="nb-interactive-card cursor-pointer space-y-2 rounded-[14px] border-2 p-3"
                          style={{
                            backgroundColor: 'var(--bg-base)',
                            borderColor: isOverdueActive ? 'var(--danger-solid)' : 'var(--border-subtle)'
                          }}
                        >
                          {/* Top Row: Personel + Auto-Priority */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] font-extrabold"
                                style={{
                                  backgroundColor: 'var(--forest-solid)',
                                  color: '#D4F33D',
                                  borderColor: 'var(--border-subtle)'
                                }}
                              >
                                {getInitials(t.assignee_name || t.assignee_email)}
                              </span>
                              <span className="truncate text-[11px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                                {t.assignee_name || t.assignee_email || 'Belum ditentukan'}
                              </span>
                            </div>

                            <span
                              className="shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-extrabold"
                              style={autoPriorityStyle(autoPrio)}
                            >
                              {isOverdueActive ? 'URGENT • Terlambat' : autoPrio}
                            </span>
                          </div>

                          {/* Title */}
                          <p
                            className={`text-xs font-extrabold leading-snug ${
                              kanbanDensity === 'compact' ? 'line-clamp-2' : ''
                            }`}
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {t.title}
                          </p>

                          {/* Jenis + Sub Project (NO ticket code!) */}
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold" style={{ color: 'var(--text-helper)' }}>
                            <span>{t.jenis_tugas || 'Produksi'}</span>
                            {t.sub_project && (
                              <>
                                <span>•</span>
                                <span className="truncate">{t.sub_project}</span>
                              </>
                            )}
                          </div>

                          {/* Extra detail row when density === 'detail' */}
                          {kanbanDensity === 'detail' && (
                            <div className="space-y-1.5 pt-1">
                              <div className="flex items-center gap-2">
                                <div
                                  className="h-1.5 flex-1 overflow-hidden rounded-full"
                                  style={{ backgroundColor: 'var(--bg-interactive)' }}
                                >
                                  <div
                                    className="nb-progress-fill h-full rounded-full"
                                    style={{
                                      width: `${pct}%`,
                                      backgroundColor: pct >= 100 ? 'var(--success-solid)' : 'var(--accent-solid)'
                                    }}
                                  />
                                </div>
                                <span className="tabular-nums text-[10px] font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                                  {pct}%
                                </span>
                              </div>
                              <p className="text-[10px]" style={{ color: 'var(--text-helper)' }}>
                                Berikutnya: <strong style={{ color: 'var(--text-secondary)' }}>{t.tahap_berikutnya || '—'}</strong>
                              </p>
                            </div>
                          )}

                          {/* Bottom Row: Date-Only Due + Quick Move */}
                          <div
                            className="flex items-center justify-between gap-2 border-t pt-2"
                            style={{ borderColor: 'var(--border-subtle)' }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span
                              className="tabular-nums inline-flex items-center gap-1 text-[10px] font-bold"
                              style={{ color: isOverdueActive ? 'var(--danger-soft-text)' : 'var(--text-helper)' }}
                            >
                              <Clock className="h-3 w-3" />
                              {formatDateOnly(t.due_date)}
                            </span>

                            {onMoveTaskStatus && (
                              <select
                                aria-label={`Pindahkan kolom untuk ${t.title}`}
                                disabled={movingTaskId === t.id}
                                value={col.id}
                                onChange={(e) => handleQuickMove(t, e.target.value as TaskStatus)}
                                className="max-w-[115px] rounded-md border px-1.5 py-0.5 text-[10px] font-bold"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-primary)'
                                }}
                              >
                                <option value="TODO">TO DO</option>
                                <option value="IN_PROGRESS">IN PROGRESS</option>
                                <option value="IN_REVIEW">IN REVIEW</option>
                                <option value="DONE">DONE</option>
                              </select>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}

                  {hiddenDoneCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyActive(false);
                        setFilterWarn('Done');
                        setViewMode('table');
                      }}
                      className="w-full rounded-[10px] border-2 border-dashed py-2 text-center text-[11px] font-extrabold transition-colors hover:bg-[var(--bg-base)]"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-text)' }}
                    >
                      +{hiddenDoneCount} tugas selesai lainnya — lihat di mode Tabel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Subtle Priority Legend Footer */}
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-[12px] border px-4 py-2.5 text-[11px]"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }}
      >
        <span className="inline-flex items-center gap-1 font-extrabold" style={{ color: 'var(--text-primary)' }}>
          <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} />
          Aturan Prioritas Otomatis:
        </span>
        <span>
          <strong style={{ color: 'var(--danger-soft-text)' }}>URGENT</strong> = Terlambat / Hari Ini (H-0)
        </span>
        <span>
          <strong style={{ color: 'var(--warning-soft-text)' }}>HIGH</strong> = H-1..H-2 / Tahap Revisi
        </span>
        <span>
          <strong style={{ color: 'var(--text-primary)' }}>MEDIUM</strong> = Aktif &ge; H+3
        </span>
        <span>
          <strong style={{ color: 'var(--success-soft-text)' }}>LOW</strong> = Selesai (100%) / Hold
        </span>
      </div>
    </div>
  );
};
