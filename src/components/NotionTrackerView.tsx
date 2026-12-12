import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Kanban,
  Layers,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  Video
} from 'lucide-react';
import { InspirationBoard } from './InspirationBoard';
import { useSwipeDrag } from '../hooks/useSwipeGesture';
import {
  ENUMS,
  type AllowlistMember,
  type ProjectRecord,
  type SessionUser,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus,
  type TrackerViewMode
} from '../types/contract';
import {
  computeAutoPriority,
  extractGoogleDocsUrl,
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
      borderColor: 'var(--border-subtle)'
    };
  }
  if (w === 'Hari Ini!') {
    return {
      backgroundColor: 'var(--warning-soft-bg)',
      color: 'var(--warning-soft-text)',
      borderColor: 'var(--border-subtle)'
    };
  }
  if (w === 'Done') {
    return {
      backgroundColor: 'var(--success-soft-bg)',
      color: 'var(--success-soft-text)',
      borderColor: 'var(--border-subtle)'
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
      borderColor: 'var(--border-subtle)'
    };
  }
  if (priority === 'HIGH') {
    return {
      backgroundColor: 'var(--warning-soft-bg)',
      color: 'var(--warning-soft-text)',
      borderColor: 'var(--border-subtle)'
    };
  }
  if (priority === 'LOW') {
    return {
      backgroundColor: 'var(--bg-interactive)',
      color: 'var(--text-helper)',
      borderColor: 'var(--border-subtle)'
    };
  }
  return {
    backgroundColor: 'var(--bg-interactive)',
    color: 'var(--text-primary)',
    borderColor: 'var(--border-subtle)'
  };
}

function getJenisChipClass(jenis?: string): string {
  const j = String(jenis || '').trim().toLowerCase();
  if (j.includes('animasi')) return 'bg-chip-beranda';
  if (j.includes('footage')) return 'bg-chip-kanban';
  if (j.includes('gambar')) return 'bg-chip-dokumen';
  if (j.includes('simulasi')) return 'bg-chip-tracker';
  return 'bg-light-surface-variant';
}

function getPriorityPillClass(priority: TaskPriority): string {
  if (priority === 'URGENT') {
    return 'bg-light-danger-soft text-light-on-danger-soft dark:bg-dark-danger-soft dark:text-dark-on-danger-soft';
  }
  if (priority === 'HIGH') {
    return 'bg-light-warning-soft text-light-on-warning-soft dark:bg-dark-warning-soft dark:text-dark-on-warning-soft';
  }
  if (priority === 'MEDIUM') {
    return 'bg-light-info-soft text-light-on-info-soft dark:bg-dark-info-soft dark:text-dark-on-info-soft';
  }
  return 'bg-light-surface-variant text-light-helper dark:bg-dark-surface-variant dark:text-dark-helper';
}

function getInitials(name?: string): string {
  const clean = String(name || '?').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

const KANBAN_COLUMNS: Array<{
  id: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
  title: string;
  headerBg: string;
  dotBg: string;
  targetStatus: TaskStatus;
}> = [
  {
    id: 'TODO',
    title: 'TO DO',
    headerBg: 'bg-light-surface-variant dark:bg-dark-surface-variant',
    dotBg: 'bg-light-helper',
    targetStatus: 'TODO'
  },
  {
    id: 'IN_PROGRESS',
    title: 'IN PROGRESS',
    headerBg: 'bg-light-accent-soft dark:bg-dark-accent-soft',
    dotBg: 'bg-accent',
    targetStatus: 'IN_PROGRESS'
  },
  {
    id: 'IN_REVIEW',
    title: 'IN REVIEW',
    headerBg: 'bg-chip-dokumen dark:bg-dark-surface-variant',
    dotBg: 'bg-light-primary dark:bg-chip-dokumen',
    targetStatus: 'IN_REVIEW'
  },
  {
    id: 'DONE',
    title: 'DONE',
    headerBg: 'bg-light-surface-variant dark:bg-dark-surface-variant',
    dotBg: 'bg-emerald-500',
    targetStatus: 'DONE'
  }
];

/* ============================================================================
 * 1. BERANDA HERO OVERVIEW (Exact Stitch code_442de462.html & code_eb5fcf48.html)
 * ============================================================================ */

interface NotionHeroOverviewProps {
  user: SessionUser;
  tasks: TaskRecord[];
  team: AllowlistMember[];
  projects?: ProjectRecord[];
  activity?: import('../types/contract').ActivityCommentRecord[];
  onOpenTrackerFilter: (preset: { jenis?: string; assignee?: string; warn?: string }) => void;
  onSelectTask: (task: TaskRecord) => void;
  onCreateTaskClick: () => void;
  onRefreshActivity?: () => Promise<void>;
  onNotify?: (toast: Omit<import('../types/contract').ToastItem, 'id'>) => void;
  onOpenSidebar?: () => void;
  onStartTour?: () => void;
}

export const NotionHeroOverview: React.FC<NotionHeroOverviewProps> = ({
  user,
  tasks,
  team,
  projects = [],
  activity = [],
  onOpenTrackerFilter,
  onSelectTask,
  onCreateTaskClick,
  onRefreshActivity,
  onNotify
}) => {
  const greetingLabel = useMemo(() => getTimeGreeting(), []);
  const [focusViewMode, setFocusViewMode] = useState<'stack' | 'list'>('stack');
  const [stackIndex, setStackIndex] = useState(0);
  const [stackHovered, setStackHovered] = useState(false);

  const stats = useMemo(() => {
    const total = tasks.length;
    let done = 0;

    const byJenis: Record<string, { total: number; done: number; active: number }> = {};
    for (const j of ENUMS.JENIS_TUGAS) {
      byJenis[j] = { total: 0, done: 0, active: 0 };
    }

    const byPerson = new Map<string, { name: string; total: number; done: number; active: number }>();
    for (const m of team) {
      if (m.status === 'ACTIVE') {
        byPerson.set(m.full_name.toLowerCase(), {
          name: m.full_name,
          total: 0,
          done: 0,
          active: 0
        });
      }
    }

    const activeQueue: TaskRecord[] = [];

    for (const t of tasks) {
      const pct = Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
      const isDone = pct >= 100 || t.status === 'DONE';

      if (isDone) {
        done += 1;
      } else {
        activeQueue.push(t);
      }

      const jKey = String(t.jenis_tugas || '').trim();
      if (byJenis[jKey]) {
        byJenis[jKey].total += 1;
        if (isDone) byJenis[jKey].done += 1;
        else byJenis[jKey].active += 1;
      }

      const pName = String(t.assignee_name || t.assignee_email || 'Belum Ditentukan').trim();
      const pKey = pName.toLowerCase();
      if (!byPerson.has(pKey)) {
        byPerson.set(pKey, { name: pName, total: 0, done: 0, active: 0 });
      }
      const pStat = byPerson.get(pKey)!;
      pStat.total += 1;
      if (isDone) pStat.done += 1;
      else pStat.active += 1;
    }

    const prioWeight: Record<TaskPriority, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
    const sortedQueue = [...activeQueue].sort((a, b) => {
      const pa = prioWeight[computeAutoPriority(a)];
      const pb = prioWeight[computeAutoPriority(b)];
      if (pa !== pb) return pa - pb;
      return String(a.due_date || '9999-12-31').localeCompare(String(b.due_date || '9999-12-31'));
    });

    const pctAll = total > 0 ? Math.round((done / total) * 100) : 0;
    const workloadList = Array.from(byPerson.values()).sort((a, b) => b.total - a.total);

    return {
      total,
      done,
      active: total - done,
      pctAll,
      byJenis,
      workloadList,
      priorityQueue: sortedQueue
    };
  }, [tasks, team]);

  const priorityDeckLen = Math.min(5, Math.max(1, stats.priorityQueue.length));
  const {
    state: prioritySwipe,
    bind: prioritySwipeBind,
    shouldSuppressClick: shouldSuppressPriorityClick
  } = useSwipeDrag({
    axis: 'x',
    threshold: 68,
    velocityThreshold: 0.42,
    maxOffset: 200,
    disabled: focusViewMode !== 'stack' || priorityDeckLen <= 1,
    onSwipeLeft: () => setStackIndex((i) => (i + 1) % priorityDeckLen),
    onSwipeRight: () => setStackIndex((i) => (i - 1 + priorityDeckLen) % priorityDeckLen)
  });

  // SVG Ring metrics (r=50 -> circumference = 314.16)
  const ringRadius = 50;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (stats.pctAll / 100) * ringCircumference;

  const jenisCards = [
    { name: 'Animasi', icon: Film, chipClass: 'bg-chip-beranda' },
    { name: 'Footage', icon: Video, chipClass: 'bg-chip-kanban' },
    { name: 'Gambar', icon: ImageIcon, chipClass: 'bg-chip-dokumen' },
    { name: 'Simulasi Interaktif', icon: Cpu, chipClass: 'bg-chip-tracker' }
  ];

  const myNameLower = user.full_name.trim().toLowerCase();

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Personal Greeting Header (Exact Stitch Desktop & Mobile) */}
      <section aria-label="Sambutan personal workspace" className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2.5">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-light-outline bg-light-primary px-3 py-1 text-xs font-bold text-light-on-primary dark:border-dark-outline dark:bg-dark-forest">
              Multimedia &amp; Teknologi • {user.role}
            </span>
          </div>

          <h1 className="font-display text-[28px] font-bold leading-[34px] tracking-tight text-light-on-background dark:text-dark-on-background sm:text-[36px] sm:leading-[42px]">
            {greetingLabel},{' '}
            <span className="inline-block rounded-[8px] border-2 border-light-outline bg-accent px-3 py-0.5 text-on-accent nb-shadow-sm">
              {user.full_name}.
            </span>
          </h1>

          <p className="text-[15px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="tabular-nums font-mono font-bold text-light-on-background dark:text-dark-on-background">
              {stats.done}
            </span>{' '}
            dari{' '}
            <span className="tabular-nums font-mono font-bold text-light-on-background dark:text-dark-on-background">
              {stats.total}
            </span>{' '}
            tugas selesai •{' '}
            <span className="tabular-nums font-mono font-bold text-light-on-background dark:text-dark-on-background">
              {stats.active}
            </span>{' '}
            tugas aktif.
          </p>
        </div>

        <div data-tour="dashboard-actions" className="flex shrink-0 flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => onOpenTrackerFilter({})}
            className="nb-press inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-full border-2 border-light-outline bg-accent px-5 py-2 text-sm font-bold text-on-accent nb-shadow-sm"
          >
            <span>Buka Task Tracker</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCreateTaskClick}
            className="nb-press inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-full border-2 border-light-outline bg-light-surface px-5 py-2 text-sm font-bold text-light-on-surface nb-shadow-sm hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-accent-soft"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Tugas</span>
          </button>
        </div>
      </section>

      {/* 2. Full-Width (12-col) Featured Card — Fokus Produksi Saat Ini */}
      <article
        data-tour="progress-ring"
        aria-label="Fokus Produksi Saat Ini"
        className="grid grid-cols-1 overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface lg:grid-cols-12"
      >
        {/* Left 4 Cols: Dot-Grid Progress Ring Panel */}
        <div className="dot-grid-bg flex flex-col items-center justify-center gap-4 border-b-2 border-light-outline bg-light-surface-variant p-6 dark:border-dark-outline dark:bg-dark-surface-variant lg:col-span-4 lg:border-b-0 lg:border-r-2">
          <span className="inline-block -rotate-2 rounded-full border-2 border-light-outline bg-light-primary px-3 py-1 text-xs font-bold text-light-on-primary nb-shadow-sm dark:border-dark-outline dark:bg-dark-forest">
            Total Selesai
          </span>

          <div className="relative flex h-40 w-40 items-center justify-center">
            <svg
              viewBox="0 0 120 120"
              className="h-40 w-40 -rotate-90"
              role="img"
              aria-label={`${stats.pctAll} persen tugas tim selesai`}
            >
              <circle cx="60" cy="60" r={ringRadius} fill="none" stroke="var(--bg-surface)" strokeWidth="12" />
              <circle
                cx="60"
                cy="60"
                r={ringRadius}
                fill="none"
                stroke="#0E2A1E"
                strokeWidth="12"
                strokeDasharray={ringCircumference}
                strokeDashoffset="0"
                opacity="0.12"
              />
              <circle
                cx="60"
                cy="60"
                r={ringRadius}
                fill="none"
                stroke="#D4F33D"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="nb-ring-progress"
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="tabular-nums font-mono text-2xl font-bold text-light-on-surface dark:text-dark-on-surface">
                {stats.pctAll}%
              </span>
              <span className="tabular-nums font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                {stats.done}/{stats.total}
              </span>
            </div>
          </div>

          <p className="tabular-nums font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
            {stats.done}/{stats.total} • {stats.pctAll}% selesai
          </p>
        </div>

        {/* Right 8 Cols: Active Priority Tasks (Interactive Peek Stack + List Toggle) */}
        <div className="flex flex-col gap-4 p-5 sm:p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
              Fokus Produksi Saat Ini
            </h2>
            <div className="flex items-center gap-2">
              {stats.priorityQueue.length > 1 && (
                <div className="inline-flex rounded-full border-2 border-light-outline bg-light-surface-variant p-0.5 text-[11px] font-bold dark:border-dark-outline dark:bg-dark-surface-variant">
                  <button
                    type="button"
                    onClick={() => setFocusViewMode('stack')}
                    className={`rounded-full px-2.5 py-0.5 transition-colors ${
                      focusViewMode === 'stack'
                        ? 'bg-light-primary text-accent dark:bg-dark-forest'
                        : 'text-light-helper dark:text-dark-helper'
                    }`}
                  >
                    Tumpukan
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusViewMode('list')}
                    className={`rounded-full px-2.5 py-0.5 transition-colors ${
                      focusViewMode === 'list'
                        ? 'bg-light-primary text-accent dark:bg-dark-forest'
                        : 'text-light-helper dark:text-dark-helper'
                    }`}
                  >
                    Daftar
                  </button>
                </div>
              )}
              <span className="tabular-nums rounded-full border border-light-outline bg-light-surface-variant px-2.5 py-0.5 font-mono text-xs font-semibold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface">
                {stats.active} aktif
              </span>
            </div>
          </div>

          {stats.priorityQueue.length === 0 ? (
            <div className="flex items-center gap-3 rounded-[14px] border-2 border-dashed border-light-outline p-5 text-xs font-semibold text-light-helper dark:border-dark-outline dark:text-dark-helper">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>Semua tugas tim sudah selesai! Klik &ldquo;Tambah Tugas&rdquo; untuk memulai produksi baru.</span>
            </div>
          ) : focusViewMode === 'stack' && stats.priorityQueue.length > 1 ? (
            (() => {
              const deck = stats.priorityQueue.slice(0, 5);
              const safeIdx = stackIndex % deck.length;
              const visibleCount = Math.min(3, deck.length);
              const layers = Array.from({ length: visibleCount }, (_, offset) => ({
                item: deck[(safeIdx + offset) % deck.length],
                offset
              })).reverse();
              return (
                <div className="flex flex-col gap-3">
                  <div
                    onMouseEnter={() => setStackHovered(true)}
                    onMouseLeave={() => setStackHovered(false)}
                    className="relative min-h-[146px] pb-7 pt-1"
                  >
                    {layers.map(({ item, offset }) => {
                      const isFront = offset === 0;
                      const autoPrio = computeAutoPriority(item);
                      const assigneeDisplay = item.assignee_name || item.assignee_email || 'Belum ditentukan';
                      const dragProg = prioritySwipe.isDragging ? prioritySwipe.progress : 0;
                      const baseStep = stackHovered ? 16 : 11;
                      const yShift = isFront
                        ? 0
                        : Math.max(0, offset * baseStep - dragProg * baseStep * 0.65);
                      const scale = isFront
                        ? 1
                        : Math.min(1, 1 - offset * 0.035 + dragProg * 0.025);
                      const frontTx = isFront && prioritySwipe.isDragging ? prioritySwipe.offset : 0;
                      const frontRot = isFront && prioritySwipe.isDragging ? prioritySwipe.offset * 0.032 : 0;
                      const frontTransform = isFront
                        ? `translate3d(${frontTx}px, 0, 0) rotate(${frontRot}deg)`
                        : `translate3d(0, ${yShift}px, 0) scale(${scale})`;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          {...(isFront ? prioritySwipeBind : {})}
                          onClick={() => {
                            if (isFront) {
                              if (shouldSuppressPriorityClick()) return;
                              onSelectTask(item);
                            } else {
                              setStackIndex((safeIdx + offset) % deck.length);
                            }
                          }}
                          style={{
                            touchAction: isFront ? 'pan-y' : undefined,
                            transform: frontTransform,
                            transition: isFront && prioritySwipe.isDragging ? 'none' : undefined,
                            zIndex: visibleCount - offset,
                            opacity: isFront ? Math.max(0.84, 1 - dragProg * 0.14) : offset === 1 ? 0.92 + dragProg * 0.08 : 0.8 + dragProg * 0.12
                          }}
                          className={`nb-peek-card flex w-full select-none flex-col gap-2.5 rounded-[14px] border-2 border-light-outline p-4 text-left dark:border-dark-outline ${
                            isFront
                              ? 'relative cursor-grab bg-light-accent-soft nb-shadow-md active:cursor-grabbing dark:bg-dark-accent-soft'
                              : 'absolute inset-x-0 top-1 bg-light-surface-variant nb-shadow-sm dark:bg-dark-surface-variant'
                          }`}
                        >
                          {isFront && prioritySwipe.isDragging && prioritySwipe.direction && (
                            <span
                              className={`pointer-events-none absolute right-3 top-2.5 z-10 rounded-full border-2 border-light-outline px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wide nb-shadow-sm ${
                                prioritySwipe.direction === 'left'
                                  ? 'bg-light-primary text-accent'
                                  : 'bg-accent text-on-accent'
                              }`}
                            >
                              {prioritySwipe.direction === 'left' ? '← Berikutnya' : 'Sebelumnya →'}
                            </span>
                          )}
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2">
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-light-outline bg-light-primary font-mono text-[11px] font-bold text-accent">
                                {getInitials(assigneeDisplay)}
                              </span>
                              <span className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                                {assigneeDisplay}
                              </span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="tabular-nums font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                                {formatDateOnly(item.due_date || item.tanggal_digunakan)}
                              </span>
                              <span
                                className={`rounded-full border border-light-outline px-2.5 py-0.5 text-[11px] font-bold dark:border-dark-outline ${getPriorityPillClass(
                                  autoPrio
                                )}`}
                              >
                                {autoPrio}
                              </span>
                            </div>
                          </div>
                          <span className="truncate text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                            {item.title}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border border-light-outline px-2 py-0.5 text-[11px] font-bold text-light-on-surface ${getJenisChipClass(
                                item.jenis_tugas
                              )}`}
                            >
                              {item.jenis_tugas || 'Produksi'}
                            </span>
                            {item.sub_project && (
                              <span className="rounded-full border border-light-outline bg-light-surface px-2 py-0.5 text-[11px] font-semibold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
                                {item.sub_project}
                              </span>
                            )}
                            <span className="text-xs font-semibold text-light-helper dark:text-dark-helper">
                              • Tahap: {item.tahap_berikutnya || 'Mulai'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums font-mono text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                        Kartu {safeIdx + 1}/{deck.length} • Geser kartu atau klik untuk edit
                      </span>
                      <div className="flex items-center gap-1" aria-hidden="true">
                        {deck.map((dItem, dIdx) => (
                          <span
                            key={dItem.id}
                            className={`h-1.5 rounded-full transition-all duration-200 ${
                              dIdx === safeIdx
                                ? 'w-4 bg-light-primary dark:bg-accent'
                                : 'w-1.5 bg-light-outline/25 dark:bg-dark-outline'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Kartu prioritas sebelumnya"
                        onClick={() => setStackIndex((safeIdx - 1 + deck.length) % deck.length)}
                        className="nb-press flex h-8 w-8 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface text-light-on-surface nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Kartu prioritas berikutnya"
                        onClick={() => setStackIndex((safeIdx + 1) % deck.length)}
                        className="nb-press flex h-8 w-8 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface text-light-on-surface nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="flex flex-col gap-2.5">
              {stats.priorityQueue.slice(0, 4).map((item, idx) => {
                const isFirst = idx === 0;
                const autoPrio = computeAutoPriority(item);
                const assigneeDisplay = item.assignee_name || item.assignee_email || 'Belum ditentukan';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTask(item)}
                    style={{ '--stagger-index': idx } as React.CSSProperties}
                    className={`nb-card-stack nb-stagger-item flex w-full flex-wrap items-center justify-between gap-3 rounded-[12px] border-2 border-light-outline p-3.5 text-left dark:border-dark-outline ${
                      isFirst
                        ? 'bg-light-accent-soft nb-shadow-sm dark:bg-dark-accent-soft'
                        : 'bg-light-surface-variant hover:bg-light-accent-soft/60 dark:bg-dark-surface-variant dark:hover:bg-dark-accent-soft/60'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="inline-flex shrink-0 items-center gap-2">
                        <span
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-full border border-light-outline font-mono text-xs font-bold ${
                            isFirst
                              ? 'bg-light-primary text-accent'
                              : 'bg-light-surface text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface'
                          }`}
                        >
                          {getInitials(assigneeDisplay)}
                        </span>
                        <span className="hidden whitespace-nowrap text-xs font-bold text-light-on-surface dark:text-dark-on-surface sm:inline">
                          {assigneeDisplay}
                        </span>
                      </span>

                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                          {item.title}
                        </span>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border border-light-outline px-2 py-0.5 text-[11px] font-bold text-light-on-surface ${getJenisChipClass(
                              item.jenis_tugas
                            )}`}
                          >
                            {item.jenis_tugas || 'Produksi'}
                          </span>
                          {item.sub_project && (
                            <span className="rounded-full border border-light-outline bg-light-surface px-2 py-0.5 text-[11px] font-semibold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
                              {item.sub_project}
                            </span>
                          )}
                          <span className="text-xs font-semibold text-light-helper dark:text-dark-helper">
                            • Tahap: {item.tahap_berikutnya || 'Mulai'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                        {formatDateOnly(item.due_date)}
                      </span>
                      <span
                        className={`rounded-full border border-light-outline px-2.5 py-0.5 text-xs font-bold dark:border-dark-outline ${getPriorityPillClass(
                          autoPrio
                        )}`}
                      >
                        {autoPrio}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </article>

      {/* 3. Compact 4-Card Row (Jenis Tugas Shortcuts — 2x2 Mobile, 4-col Desktop) */}
      <section data-tour="jenis-cards" aria-label="Pintasan 4 Jenis Tugas" className="grid grid-cols-2 items-stretch gap-3.5 sm:gap-4 lg:grid-cols-4">
        {jenisCards.map((card, idx) => {
          const Icon = card.icon;
          const st = stats.byJenis[card.name] || { total: 0, done: 0, active: 0 };
          return (
            <button
              key={card.name}
              type="button"
              onClick={() => onOpenTrackerFilter({ jenis: card.name })}
              style={{ '--stagger-index': idx } as React.CSSProperties}
              className="nb-card-stack nb-stagger-item flex h-full flex-col justify-between gap-3 rounded-[16px] border-2 border-light-outline bg-light-surface p-4 text-left nb-shadow-sm hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface dark:hover:bg-dark-accent-soft"
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-[8px] border-[1.5px] border-light-outline text-light-on-surface ${card.chipClass}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="tabular-nums font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                  {st.done}/{st.total}
                </span>
              </div>
              <span className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                {card.name}
              </span>
            </button>
          );
        })}
      </section>

      {/* 4. Media Hiburan & Quotes Motivasi (Real-Time Collaborative Board) */}
      <InspirationBoard
        user={user}
        activity={activity}
        defaultProjectId={projects[0]?.id}
        onRefreshActivity={onRefreshActivity}
        onNotify={onNotify}
      />

      {/* 5. Bottom Secondary Section: Ringkasan Beban Kerja Tim */}
      <section
        data-tour="workload-summary"
        aria-label="Ringkasan Beban Kerja Tim"
        className="flex flex-col gap-4 rounded-[18px] border-2 border-light-outline bg-light-surface p-5 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface"
      >
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
            Ringkasan Beban Kerja Tim
          </h2>
          <span className="tabular-nums rounded-full border border-light-outline bg-light-surface-variant px-2.5 py-0.5 font-mono text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant">
            {stats.workloadList.length} anggota aktif
          </span>
        </header>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {stats.workloadList.map((member) => {
            const isMe = member.name.trim().toLowerCase() === myNameLower;
            const pct = member.total > 0 ? Math.round((member.done / member.total) * 100) : 0;
            return (
              <button
                key={member.name}
                type="button"
                onClick={() => onOpenTrackerFilter({ assignee: member.name })}
                className={`flex flex-col gap-2 rounded-[12px] border border-light-outline p-3 text-left transition-colors hover:bg-light-accent-soft dark:border-dark-outline dark:hover:bg-dark-accent-soft ${
                  isMe
                    ? 'bg-light-accent-soft dark:bg-dark-accent-soft'
                    : 'bg-light-surface-variant dark:bg-dark-surface-variant'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                    {member.name}
                  </span>
                  <span
                    className={`tabular-nums shrink-0 font-mono text-xs font-semibold ${
                      isMe
                        ? 'text-light-on-surface dark:text-dark-on-surface'
                        : 'text-light-helper dark:text-dark-helper'
                    }`}
                  >
                    {member.done}/{member.total}
                  </span>
                </div>
                {/* Thin progress bar visible on mobile cards (Exact Stitch code_eb5fcf48.html) */}
                <div className="h-1.5 w-full overflow-hidden rounded-full border border-light-outline/40 bg-light-surface dark:bg-dark-surface lg:hidden">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

/* ============================================================================
 * 2. UNIFIED TASK TRACKER (Exact Stitch code_ceacdefc.html & code_566f9aac.html)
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
  onOpenTaskComments?: (task: TaskRecord) => void;
  onCreateTaskClick: () => void;
  onMoveTaskStatus?: (task: TaskRecord, targetStatus: TaskStatus) => Promise<void> | void;
  onLeaderRequestRevision?: (task: TaskRecord) => Promise<void> | void;
}

type VisibleColumns = {
  personel: boolean;
  nama: boolean;
  jenis: boolean;
  progress: boolean;
  tahap: boolean;
  tenggat: boolean;
  prioritas: boolean;
};

interface SwipeableMobileTaskRowProps {
  task: TaskRecord;
  onSelect: (task: TaskRecord) => void;
  onComments?: (task: TaskRecord) => void;
  children: React.ReactNode;
}

const SwipeableMobileTaskRow: React.FC<SwipeableMobileTaskRowProps> = ({
  task,
  onSelect,
  onComments,
  children
}) => {
  const { state: drag, bind, shouldSuppressClick } = useSwipeDrag({
    axis: 'x',
    threshold: 70,
    velocityThreshold: 0.45,
    maxOffset: 120,
    allowPositive: true,
    allowNegative: Boolean(onComments),
    onSwipeRight: () => onSelect(task),
    onSwipeLeft: () => onComments?.(task)
  });

  const tx = drag.isDragging ? drag.offset : 0;

  return (
    <div className="relative overflow-hidden bg-light-surface dark:bg-dark-surface">
      {/* Swipe Reveal Underlay */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 flex items-center justify-between px-4 transition-opacity duration-150 ${
          drag.isDragging ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-3 py-1 text-xs font-extrabold text-on-accent nb-shadow-sm transition-transform ${
            drag.direction === 'right' ? 'scale-100' : 'scale-90 opacity-40'
          }`}
        >
          <ArrowRight className="h-3.5 w-3.5" />
          <span>Detail Tugas</span>
        </div>
        {onComments && (
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-light-outline bg-light-primary px-3 py-1 text-xs font-extrabold text-accent nb-shadow-sm transition-transform dark:bg-dark-forest ${
              drag.direction === 'left' ? 'scale-100' : 'scale-90 opacity-40'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Komentar</span>
          </div>
        )}
      </div>

      {/* Foreground Card */}
      <div
        {...bind}
        role="button"
        tabIndex={0}
        onClick={() => {
          if (shouldSuppressClick()) return;
          onSelect(task);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(task);
          }
        }}
        style={{
          touchAction: 'pan-y',
          transform: `translate3d(${tx}px, 0, 0)`,
          transition: drag.isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="relative flex cursor-pointer select-none flex-col gap-2.5 bg-light-surface p-4 text-left hover:bg-light-accent-soft/40 dark:bg-dark-surface dark:hover:bg-dark-accent-soft/30"
      >
        {children}
      </div>
    </div>
  );
};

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
  onOpenTaskComments,
  onCreateTaskClick,
  onMoveTaskStatus,
  onLeaderRequestRevision
}) => {
  const [viewMode, setViewMode] = useState<TrackerViewMode>(initialViewMode);
  const [kanbanDensity, setKanbanDensity] = useState<'compact' | 'detail'>('compact');
  const [mobileKanbanCol, setMobileKanbanCol] = useState<'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'>('IN_PROGRESS');
  const kanbanColOrder: Array<'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'> = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
  const { state: kanbanSwipe, bind: kanbanSwipeBind } = useSwipeDrag({
    axis: 'x',
    threshold: 64,
    velocityThreshold: 0.42,
    maxOffset: 110,
    disabled: viewMode !== 'kanban',
    onSwipeLeft: () => {
      setMobileKanbanCol((curr) => {
        const idx = kanbanColOrder.indexOf(curr);
        return kanbanColOrder[Math.min(kanbanColOrder.length - 1, idx + 1)];
      });
    },
    onSwipeRight: () => {
      setMobileKanbanCol((curr) => {
        const idx = kanbanColOrder.indexOf(curr);
        return kanbanColOrder[Math.max(0, idx - 1)];
      });
    }
  });
  const canLeaderApprove = user.role === 'LEAD' || user.role === 'ADMIN';
  const [movingTaskId, setMovingTaskId] = useState<string | null>(null);
  const [colBarOpen, setColBarOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<VisibleColumns>({
    personel: true,
    nama: true,
    jenis: true,
    progress: true,
    tahap: true,
    tenggat: true,
    prioritas: true
  });

  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(initialWarn !== 'Done' && !initialAssignee && !initialJenis);
  const [filterJenis, setFilterJenis] = useState(initialJenis);
  const [filterSubProject, setFilterSubProject] = useState('');
  const [filterAssignee, setFilterAssignee] = useState(initialAssignee);
  const [filterPriority, setFilterPriority] = useState('');
  const [filterModul, setFilterModul] = useState('');
  const [filterWarn, setFilterWarn] = useState(initialWarn);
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
        sortBy
      }),
    [tasks, search, onlyActive, filterJenis, filterSubProject, filterAssignee, filterPriority, filterModul, filterWarn, sortBy]
  );

  // Determine which preset is active
  const activePreset = useMemo(() => {
    if (
      filterAssignee.toLowerCase() === user.full_name.trim().toLowerCase() &&
      !filterPriority &&
      !onlyActive &&
      !filterWarn
    ) {
      return 'mine';
    }
    if (filterPriority === 'URGENT' && !filterAssignee) return 'urgent';
    if (onlyActive && !filterAssignee && !filterPriority && !filterWarn) return 'active';
    if (!onlyActive && !filterAssignee && !filterPriority && !filterWarn && !filterJenis && !filterSubProject && !filterModul) {
      return 'all';
    }
    return '';
  }, [filterAssignee, user.full_name, filterPriority, onlyActive, filterWarn, filterJenis, filterSubProject, filterModul]);

  const applyPreset = (preset: 'mine' | 'urgent' | 'active' | 'all') => {
    setPage(1);
    setFilterWarn('');
    if (preset === 'mine') {
      setFilterAssignee(user.full_name);
      setFilterPriority('');
      setOnlyActive(false);
    } else if (preset === 'urgent') {
      setFilterAssignee('');
      setFilterPriority('URGENT');
      setOnlyActive(true);
    } else if (preset === 'active') {
      setFilterAssignee('');
      setFilterPriority('');
      setOnlyActive(true);
    } else {
      setFilterAssignee('');
      setFilterPriority('');
      setFilterJenis('');
      setFilterSubProject('');
      setFilterModul('');
      setOnlyActive(false);
    }
  };

  const resetAllFilters = () => {
    setPage(1);
    setSearch('');
    setFilterAssignee('');
    setFilterJenis('');
    setFilterSubProject('');
    setFilterPriority('');
    setFilterModul('');
    setFilterWarn('');
    setOnlyActive(false);
    setSortBy('start_desc');
  };

  type SortableCol = 'personel' | 'title' | 'jenis' | 'progress' | 'tahap' | 'due' | 'priority';
  const handleColumnSort = (col: SortableCol) => {
    setPage(1);
    setSortBy((prev) => {
      const asc = `${col}_asc` as TrackerSortOption;
      const desc = `${col}_desc` as TrackerSortOption;
      if (col === 'personel' && (prev === 'personel_asc' || prev === 'assignee_asc')) return 'personel_desc';
      if (prev === asc) return desc;
      if (prev === desc) return asc;
      return col === 'progress' ? desc : asc;
    });
  };

  const getColumnSortDir = (col: SortableCol): 'asc' | 'desc' | null => {
    if (col === 'personel' && (sortBy === 'personel_asc' || sortBy === 'assignee_asc')) return 'asc';
    if (col === 'personel' && (sortBy === 'personel_desc' || sortBy === 'assignee_desc')) return 'desc';
    if (sortBy === `${col}_asc`) return 'asc';
    if (sortBy === `${col}_desc`) return 'desc';
    return null;
  };

  const renderSortHeader = (col: SortableCol, label: string) => {
    const dir = getColumnSortDir(col);
    return (
      <th
        aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}
        className="px-4 py-3 text-xs font-bold text-light-on-surface dark:text-dark-on-surface"
      >
        <button
          type="button"
          onClick={() => handleColumnSort(col)}
          className={`group inline-flex items-center gap-1.5 rounded-[8px] px-1.5 py-0.5 text-left transition-colors hover:bg-light-accent-soft dark:hover:bg-dark-accent-soft ${
            dir ? 'bg-light-accent-soft text-light-on-surface dark:bg-dark-accent-soft dark:text-accent' : ''
          }`}
        >
          <span>{label}</span>
          {dir === 'asc' ? (
            <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : dir === 'desc' ? (
            <ArrowDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ArrowUpDown className="h-3 w-3 shrink-0 opacity-40 group-hover:opacity-90" aria-hidden="true" />
          )}
        </button>
      </th>
    );
  };

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageTasks = filtered.slice(startIdx, startIdx + PAGE_SIZE);
  const showStart = filtered.length === 0 ? 0 : startIdx + 1;
  const showEnd = Math.min(startIdx + PAGE_SIZE, filtered.length);

  // Kanban Buckets (4 Clean Columns: TO DO [termasuk Hold], IN PROGRESS, IN REVIEW [Finishing / Revisi], DONE)
  const kanbanBuckets = useMemo(() => {
    const buckets: Record<'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE', TaskRecord[]> = {
      TODO: [],
      IN_PROGRESS: [],
      IN_REVIEW: [],
      DONE: []
    };

    // Always include matching DONE items in Kanban DONE column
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
          sortBy
        })
      : filtered;

    for (const t of sourceForKanban) {
      const rawCol = getKanbanColumn(t);
      const col: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' =
        rawCol === 'IN_PROGRESS' || rawCol === 'IN_REVIEW' || rawCol === 'DONE' ? rawCol : 'TODO';
      buckets[col].push(t);
    }

    // Pin overdue / URGENT cards at top of IN_PROGRESS
    buckets.IN_PROGRESS.sort((a, b) => {
      const aOver = a.peringatan_deadline === 'Terlambat' || computeAutoPriority(a) === 'URGENT' ? 0 : 1;
      const bOver = b.peringatan_deadline === 'Terlambat' || computeAutoPriority(b) === 'URGENT' ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      return String(a.due_date || '9999-12-31').localeCompare(String(b.due_date || '9999-12-31'));
    });

    return buckets;
  }, [tasks, filtered, onlyActive, search, filterJenis, filterSubProject, filterAssignee, filterPriority, filterModul, filterWarn, sortBy]);

  const handleCsvExport = () => {
    const headers = ['Personel', 'Nama Tugas', 'Jenis', 'Sub Project', 'Progress %', 'Tahap Berikutnya', 'Tenggat', 'Prioritas'];
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((t) => [
      t.assignee_name || t.assignee_email || '',
      t.title,
      t.jenis_tugas || '',
      t.sub_project || '',
      String(t.progress_pct ?? 0),
      t.tahap_berikutnya || '',
      formatDateOnly(t.due_date),
      computeAutoPriority(t)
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

  const handleQuickMove = async (e: React.MouseEvent, task: TaskRecord, targetStatus: TaskStatus) => {
    e.stopPropagation();
    if (!onMoveTaskStatus) return;
    setMovingTaskId(task.id);
    try {
      await onMoveTaskStatus(task, targetStatus);
    } finally {
      setMovingTaskId(null);
    }
  };

  const handleLeaderRejectRevision = async (e: React.MouseEvent, task: TaskRecord) => {
    e.stopPropagation();
    if (!onLeaderRequestRevision) return;
    setMovingTaskId(task.id);
    try {
      await onLeaderRequestRevision(task);
    } finally {
      setMovingTaskId(null);
    }
  };

  const renderKanbanCard = (task: TaskRecord, colId: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE') => {
    const autoPrio = computeAutoPriority(task);
    const isOverdueInProgress =
      colId === 'IN_PROGRESS' && (task.peringatan_deadline === 'Terlambat' || autoPrio === 'URGENT');
    const assigneeDisplay = task.assignee_name || task.assignee_email || 'Belum ditentukan';
    const pct = Number(task.progress_pct ?? (task.status === 'DONE' ? 100 : 0));
    const docsUrl = String(task.gdocs_url || '').trim() || extractGoogleDocsUrl(task.description);
    const stagesList = String(task.status_stages || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const isHold =
      stagesList.includes('Hold') ||
      (Boolean(String(task.mulai_hold || '').trim()) && !String(task.selesai_hold || '').trim());
    const hasRevisi = stagesList.includes('Revisi') || Number(task.durasi_revisi || 0) > 0;
    const revisiDays = Number(task.durasi_revisi || 0);

    return (
      <div
        key={task.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelectTask(task)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectTask(task);
          }
        }}
        className={`nb-card-stack flex w-full cursor-pointer flex-col gap-2 rounded-[14px] border-2 border-light-outline p-3 text-left nb-shadow-sm dark:border-dark-outline ${
          isOverdueInProgress
            ? 'bg-light-danger-soft dark:bg-dark-danger-soft'
            : 'bg-light-surface-variant dark:bg-dark-surface-variant'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
            {assigneeDisplay}
          </span>
          <span
            className={`shrink-0 rounded-full border border-light-outline px-2 py-0.5 text-[11px] font-bold dark:border-dark-outline ${getPriorityPillClass(
              autoPrio
            )}`}
          >
            {autoPrio}
          </span>
        </div>

        <p className="line-clamp-2 text-[14px] font-bold leading-snug text-light-on-surface dark:text-dark-on-surface">
          {task.title}
        </p>

        {/* Status detail badges: Hold (in TO DO) and Revisi (in IN REVIEW) */}
        {(isHold || hasRevisi) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {isHold && (
              <span className="inline-flex items-center rounded-full border border-light-outline bg-light-warning-soft px-2 py-0.5 text-[10px] font-extrabold text-light-on-warning-soft dark:border-dark-outline dark:bg-dark-warning-soft dark:text-dark-on-warning-soft">
                Hold
              </span>
            )}
            {hasRevisi && (
              <span className="inline-flex items-center rounded-full border border-light-outline bg-light-danger-soft px-2 py-0.5 text-[10px] font-extrabold text-light-on-danger-soft dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft">
                Revisi{revisiDays > 0 ? ` (+${revisiDays}h)` : ''}
              </span>
            )}
          </div>
        )}

        {kanbanDensity === 'detail' && (
          <div className="flex flex-col gap-1.5 text-xs text-light-helper dark:text-dark-helper">
            {task.sub_project && <span className="font-semibold">{task.sub_project}</span>}
            <span>Tahap: {task.tahap_berikutnya || 'Mulai'}</span>
            <div className="flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full border border-light-outline bg-light-surface dark:border-dark-outline dark:bg-dark-surface">
                <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
              </div>
              <span className="tabular-nums font-mono text-[11px] font-bold text-light-on-surface dark:text-dark-on-surface">
                {pct}%
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span
            className={`rounded-[6px] border border-light-outline px-2 py-0.5 text-[11px] font-bold text-light-on-surface ${getJenisChipClass(
              task.jenis_tugas
            )}`}
          >
            {task.jenis_tugas || 'Produksi'}
          </span>
          <span
            title={task.due_date ? `Deadline pengerjaan: ${formatDateOnly(task.due_date)}` : undefined}
            className="tabular-nums font-mono text-[11px] font-semibold text-light-helper dark:text-dark-helper"
          >
            {hasRevisi && task.due_date
              ? `DL: ${formatDateOnly(task.due_date)}`
              : formatDateOnly(task.due_date || task.tanggal_digunakan)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-light-outline/15 pt-1.5 dark:border-dark-outline/40">
          <div className="flex items-center gap-1.5">
            {docsUrl && (
              <a
                href={docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title="Buka Google Docs"
                className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-accent-soft px-2 py-0.5 text-[10px] font-bold text-light-on-surface hover:bg-accent hover:text-on-accent dark:border-dark-outline dark:bg-dark-accent-soft dark:text-accent"
              >
                <FileText className="h-2.5 w-2.5" />
                <span>Docs</span>
              </a>
            )}
            {onOpenTaskComments && (
              <button
                type="button"
                aria-label={`Komentar ${task.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenTaskComments(task);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-surface px-2 py-0.5 text-[10px] font-bold text-light-on-surface hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
              >
                <MessageSquare className="h-2.5 w-2.5" />
                <span className="tabular-nums">{task.comment_count || 0}</span>
              </button>
            )}
          </div>

          {onMoveTaskStatus && colId !== 'DONE' && (
            <div className="flex flex-wrap items-center gap-1">
              {colId === 'TODO' && (
                <button
                  type="button"
                  disabled={movingTaskId === task.id}
                  onClick={(e) => void handleQuickMove(e, task, 'IN_PROGRESS')}
                  className="rounded-full border border-light-outline bg-light-surface px-2 py-0.5 text-[10px] font-bold hover:bg-accent hover:text-on-accent dark:border-dark-outline dark:bg-dark-surface"
                >
                  {isHold ? 'Lanjut →' : 'Mulai →'}
                </button>
              )}
              {colId === 'IN_PROGRESS' && (
                <button
                  type="button"
                  disabled={movingTaskId === task.id}
                  onClick={(e) => void handleQuickMove(e, task, 'IN_REVIEW')}
                  className="rounded-full border border-light-outline bg-light-surface px-2 py-0.5 text-[10px] font-bold hover:bg-accent hover:text-on-accent dark:border-dark-outline dark:bg-dark-surface"
                >
                  Review →
                </button>
              )}
              {colId === 'IN_REVIEW' && canLeaderApprove && (
                <>
                  {onLeaderRequestRevision && (
                    <button
                      type="button"
                      disabled={movingTaskId === task.id}
                      aria-label={`Tidak ACC dan minta revisi +1 hari untuk ${task.title}`}
                      onClick={(e) => void handleLeaderRejectRevision(e, task)}
                      className="rounded-full border border-light-outline bg-light-danger-soft px-2 py-0.5 text-[10px] font-bold text-light-on-danger-soft hover:opacity-90 dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft"
                    >
                      Revisi (+1h)
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={movingTaskId === task.id}
                    aria-label={`ACC Leader selesai untuk ${task.title}`}
                    onClick={(e) => void handleQuickMove(e, task, 'DONE')}
                    className="rounded-full border border-light-outline bg-accent px-2 py-0.5 text-[10px] font-bold text-on-accent"
                  >
                    ACC Done ✓
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Top Page Header & View Mode Switcher */}
      <section className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border-2 border-light-outline bg-chip-tracker text-light-on-surface nb-shadow-sm">
            <Table2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-light-on-background dark:text-dark-on-background sm:text-[28px]">
              Task Tracker
            </h1>
            <span className="tabular-nums rounded-full border-2 border-light-outline bg-light-surface px-3 py-1 font-mono text-xs font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
              {filtered.length} tugas
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented View Mode Toggle */}
          <div
            role="group"
            aria-label="Mode tampilan Task Tracker"
            className="inline-flex rounded-full border-2 border-light-outline bg-light-surface p-1 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'table'}
              onClick={() => setViewMode('table')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 py-1 text-xs font-bold transition-colors ${
                viewMode === 'table'
                  ? 'bg-light-primary text-accent dark:bg-dark-forest'
                  : 'text-light-on-surface hover:bg-light-surface-variant dark:text-dark-on-surface dark:hover:bg-dark-surface-variant'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tabel</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'kanban'}
              onClick={() => setViewMode('kanban')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 py-1 text-xs font-bold transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-light-primary text-accent dark:bg-dark-forest'
                  : 'text-light-on-surface hover:bg-light-surface-variant dark:text-dark-on-surface dark:hover:bg-dark-surface-variant'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kanban</span>
            </button>
          </div>

          {viewMode === 'table' ? (
            <button
              type="button"
              aria-expanded={colBarOpen}
              onClick={() => setColBarOpen((v) => !v)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-light-outline px-4 py-2 text-xs font-bold nb-shadow-sm transition-colors dark:border-dark-outline ${
                colBarOpen
                  ? 'bg-light-accent-soft text-light-on-surface dark:bg-dark-accent-soft dark:text-accent'
                  : 'bg-light-surface text-light-on-surface hover:bg-light-surface-variant dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-variant'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Kolom</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setKanbanDensity((d) => (d === 'compact' ? 'detail' : 'compact'))}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-light-outline bg-light-surface px-4 py-2 text-xs font-bold text-light-on-surface nb-shadow-sm hover:bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-variant"
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              <span>{kanbanDensity === 'compact' ? 'Mode: Ringkas' : 'Mode: Detail'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCsvExport}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-light-outline bg-light-surface px-4 py-2 text-xs font-bold text-light-on-surface nb-shadow-sm hover:bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-variant"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={onCreateTaskClick}
            className="nb-press inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full border-2 border-light-outline bg-accent px-5 py-2 text-sm font-bold text-on-accent nb-shadow-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Tugas</span>
          </button>
        </div>
      </section>

      {/* Column Visibility Bar (Visible in Table Mode when toggled) */}
      {viewMode === 'table' && colBarOpen && (
        <section
          aria-label="Pengaturan visibilitas kolom"
          className="flex flex-wrap items-center gap-4 rounded-[16px] border-2 border-light-outline bg-light-surface p-3.5 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface"
        >
          <span className="text-xs font-bold text-light-helper dark:text-dark-helper">Kolom Tabel:</span>
          {(
            [
              ['personel', 'Personel'],
              ['nama', 'Nama Tugas'],
              ['jenis', 'Jenis'],
              ['progress', 'Progress'],
              ['tahap', 'Tahap Berikutnya'],
              ['tenggat', 'Tenggat'],
              ['prioritas', 'Prioritas']
            ] as Array<[keyof VisibleColumns, string]>
          ).map(([key, label]) => (
            <label key={key} className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
              <input
                type="checkbox"
                checked={visibleCols[key]}
                onChange={(e) => setVisibleCols((prev) => ({ ...prev, [key]: e.target.checked }))}
                className="h-4 w-4 rounded border-2 border-light-outline accent-[#0E2A1E]"
              />
              {label}
            </label>
          ))}
        </section>
      )}

      {/* 2. Shared Quick Presets & Precision Filter Toolbar */}
      <section
        aria-label="Preset dan filter tugas"
        className="flex flex-col gap-3 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            {(
              [
                ['mine', 'Tugas Saya'],
                ['urgent', 'Urgent'],
                ['active', 'Sedang Berjalan'],
                ['all', 'Semua']
              ] as Array<['mine' | 'urgent' | 'active' | 'all', string]>
            ).map(([presetId, label]) => {
              const isAct = activePreset === presetId;
              return (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => applyPreset(presetId)}
                  className={`min-h-[36px] whitespace-nowrap rounded-full border-2 border-light-outline px-3.5 py-1 text-xs font-bold transition-colors dark:border-dark-outline ${
                    isAct
                      ? 'bg-light-primary text-accent dark:bg-dark-forest'
                      : 'bg-light-surface text-light-on-surface hover:bg-light-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-[11px] font-semibold text-light-helper dark:text-dark-helper md:inline">
              Klik judul kolom tabel untuk mengurutkan
            </span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-bold text-light-helper underline underline-offset-4 hover:text-light-on-background dark:text-dark-helper dark:hover:text-dark-on-background"
            >
              Reset Filter
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative flex items-center sm:col-span-2 lg:col-span-3">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-light-helper dark:text-dark-helper"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama tugas atau personel..."
              className="min-h-[40px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface py-1.5 pl-9 pr-3 text-xs font-semibold text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
            />
          </div>

          <select
            aria-label="Filter Personel"
            value={filterAssignee}
            onChange={(e) => {
              setFilterAssignee(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-2.5 py-1.5 text-xs font-semibold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface lg:col-span-2"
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
              setPage(1);
            }}
            className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-2.5 py-1.5 text-xs font-semibold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface lg:col-span-2"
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
            onChange={(e) => {
              setFilterSubProject(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-2.5 py-1.5 text-xs font-semibold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface lg:col-span-2"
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
            onChange={(e) => {
              setFilterPriority(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-2.5 py-1.5 text-xs font-semibold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface lg:col-span-2"
          >
            <option value="">Semua Prioritas</option>
            <option value="URGENT">URGENT</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>

          <select
            aria-label="Filter Modul"
            value={filterModul}
            onChange={(e) => {
              setFilterModul(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-2 py-1.5 text-xs font-semibold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface lg:col-span-1"
          >
            <option value="">Modul</option>
            <option value="Ya">Ya</option>
            <option value="Tidak">Tidak</option>
          </select>
        </div>
      </section>

      {/* 3. VIEW MODE A — TABLE VIEW (DEFAULT) */}
      {viewMode === 'table' && (
        <section
          aria-label="Tabel Task Tracker"
          className="flex flex-col overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface"
        >
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead className="border-b-2 border-light-outline bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant">
                <tr>
                  {visibleCols.personel && renderSortHeader('personel', 'Personel')}
                  {visibleCols.nama && renderSortHeader('title', 'Nama Tugas')}
                  {visibleCols.jenis && renderSortHeader('jenis', 'Jenis')}
                  {visibleCols.progress && renderSortHeader('progress', 'Progress')}
                  {visibleCols.tahap && renderSortHeader('tahap', 'Tahap Berikutnya')}
                  {visibleCols.tenggat && renderSortHeader('due', 'Tenggat')}
                  {visibleCols.prioritas && renderSortHeader('priority', 'Prioritas')}
                  <th className="px-3 py-3 text-right text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                    Komentar
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-surface-variant dark:divide-dark-outline">
                {pageTasks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-6 py-10 text-center text-sm font-semibold text-light-helper dark:text-dark-helper"
                    >
                      Tidak ada tugas yang cocok dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  pageTasks.map((t) => {
                    const assigneeDisplay = t.assignee_name || t.assignee_email || 'Belum ditentukan';
                    const pct = Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
                    const autoPrio = computeAutoPriority(t);
                    const docsUrl = String(t.gdocs_url || '').trim() || extractGoogleDocsUrl(t.description);
                    return (
                      <tr
                        key={t.id}
                        onClick={() => onSelectTask(t)}
                        className="cursor-pointer transition-colors hover:bg-light-accent-soft/60 dark:hover:bg-dark-accent-soft/40"
                      >
                        {visibleCols.personel && (
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-light-outline bg-light-primary font-mono text-xs font-bold text-accent">
                                {getInitials(assigneeDisplay)}
                              </span>
                              <span className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                                {assigneeDisplay}
                              </span>
                            </div>
                          </td>
                        )}
                        {visibleCols.nama && (
                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                                {t.title}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-light-helper dark:text-dark-helper">
                                <span>
                                  {t.sub_project || 'Umum'} • Modul: {t.modul ? 'Ya' : 'Tidak'}
                                </span>
                                {docsUrl && (
                                  <a
                                    href={docsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-accent-soft px-2 py-0.5 text-[10px] font-bold text-light-on-surface hover:bg-accent hover:text-on-accent dark:border-dark-outline dark:bg-dark-accent-soft dark:text-accent"
                                  >
                                    <FileText className="h-2.5 w-2.5" />
                                    <span>Docs</span>
                                    <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </td>
                        )}
                        {visibleCols.jenis && (
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border border-light-outline px-2.5 py-0.5 text-xs font-bold text-light-on-surface ${getJenisChipClass(
                                t.jenis_tugas
                              )}`}
                            >
                              {t.jenis_tugas || 'Produksi'}
                            </span>
                          </td>
                        )}
                        {visibleCols.progress && (
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="flex w-28 items-center gap-2">
                              <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-light-outline bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant">
                                <div className="nb-progress-fill h-full bg-accent" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="tabular-nums font-mono text-xs font-bold">{pct}%</span>
                            </div>
                          </td>
                        )}
                        {visibleCols.tahap && (
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {t.tahap_berikutnya || (pct >= 100 ? 'Tugas selesai' : 'Mulai')}
                          </td>
                        )}
                        {visibleCols.tenggat && (
                          <td
                            className="tabular-nums whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-light-on-surface dark:text-dark-on-surface"
                            title={
                              Number(t.hold_hari_kerja || 0) > 0 || Number(t.durasi_revisi || 0) > 0
                                ? `Tenggat otomatis (Hold +${Number(t.hold_hari_kerja || 0)}h, Revisi +${Number(t.durasi_revisi || 0)}h)`
                                : undefined
                            }
                          >
                            {formatDateOnly(t.due_date || t.tanggal_digunakan)}
                          </td>
                        )}
                        {visibleCols.prioritas && (
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border border-light-outline px-2.5 py-0.5 text-xs font-bold dark:border-dark-outline ${getPriorityPillClass(
                                autoPrio
                              )}`}
                            >
                              {autoPrio}
                            </span>
                          </td>
                        )}
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <button
                            type="button"
                            aria-label={`Buka komentar ${t.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTaskComments?.(t);
                            }}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-full border-2 border-light-outline bg-light-surface-variant px-2.5 text-xs font-bold text-light-on-surface transition-colors hover:bg-accent hover:text-on-accent dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
                          >
                            <MessageSquare className="h-3 w-3" />
                            <span className="tabular-nums font-mono text-[11px]">{t.comment_count || 0}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Task Cards (< md, Exact Stitch code_566f9aac.html) */}
          <div className="flex flex-col divide-y-2 divide-light-surface-variant dark:divide-dark-outline md:hidden">
            {pageTasks.length === 0 ? (
              <div className="p-8 text-center text-xs font-semibold text-light-helper dark:text-dark-helper">
                Tidak ada tugas yang cocok dengan filter saat ini.
              </div>
            ) : (
              pageTasks.map((t) => {
                const assigneeDisplay = t.assignee_name || t.assignee_email || 'Belum ditentukan';
                const pct = Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
                const autoPrio = computeAutoPriority(t);
                const docsUrl = String(t.gdocs_url || '').trim() || extractGoogleDocsUrl(t.description);
                return (
                  <SwipeableMobileTaskRow
                    key={t.id}
                    task={t}
                    onSelect={onSelectTask}
                    onComments={onOpenTaskComments}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-light-outline bg-light-primary font-mono text-[10px] font-bold text-accent">
                          {getInitials(assigneeDisplay)}
                        </span>
                        <span className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                          {assigneeDisplay}
                        </span>
                      </div>
                      <span
                        className={`rounded-full border border-light-outline px-2 py-0.5 text-[11px] font-bold dark:border-dark-outline ${getPriorityPillClass(
                          autoPrio
                        )}`}
                      >
                        {autoPrio}
                      </span>
                    </div>

                    <span className="text-[15px] font-bold leading-snug text-light-on-surface dark:text-dark-on-surface">
                      {t.title}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border border-light-outline px-2 py-0.5 text-[11px] font-bold text-light-on-surface ${getJenisChipClass(
                          t.jenis_tugas
                        )}`}
                      >
                        {t.jenis_tugas || 'Produksi'}
                      </span>
                      {t.sub_project && (
                        <span className="rounded-full border border-light-outline bg-light-surface-variant px-2 py-0.5 text-[11px] font-semibold dark:border-dark-outline dark:bg-dark-surface-variant">
                          {t.sub_project}
                        </span>
                      )}
                      {docsUrl && (
                        <a
                          href={docsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-accent-soft px-2 py-0.5 text-[11px] font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-accent-soft dark:text-accent"
                        >
                          <FileText className="h-3 w-3" />
                          <span>Docs</span>
                        </a>
                      )}
                      {onOpenTaskComments && (
                        <button
                          type="button"
                          aria-label={`Buka komentar ${t.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTaskComments(t);
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-surface-variant px-2 py-0.5 text-[11px] font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>{t.comment_count || 0}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <div className="flex flex-1 items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full border border-light-outline bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant">
                          <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="tabular-nums font-mono text-xs font-bold">{pct}%</span>
                      </div>
                      <span className="tabular-nums font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                        {formatDateOnly(t.due_date || t.tanggal_digunakan)}
                      </span>
                    </div>
                  </SwipeableMobileTaskRow>
                );
              })
            )}
          </div>

          {/* 25-row Pagination Footer */}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-light-outline bg-light-surface-variant px-4 py-3.5 dark:border-dark-outline dark:bg-dark-surface-variant sm:px-5">
            <span className="tabular-nums font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
              Menampilkan {showStart}–{showEnd} dari {filtered.length} tugas (25 baris/halaman)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[36px] rounded-full border-2 border-light-outline bg-light-surface px-3.5 py-1 text-xs font-bold text-light-on-surface hover:bg-light-accent-soft disabled:cursor-not-allowed disabled:opacity-45 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
              >
                Sebelumnya
              </button>
              <span className="tabular-nums inline-flex min-h-[36px] items-center rounded-full border border-light-outline bg-light-primary px-3.5 py-1 font-mono text-xs font-bold text-accent dark:border-dark-outline dark:bg-dark-forest">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[36px] rounded-full border-2 border-light-outline bg-light-surface px-3.5 py-1 text-xs font-bold text-light-on-surface hover:bg-light-accent-soft disabled:cursor-not-allowed disabled:opacity-45 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
              >
                Berikutnya
              </button>
            </div>
          </footer>
        </section>
      )}

      {/* 4. VIEW MODE B — COMPACT KANBAN VIEW (4 COLUMNS ONLY, FIXED HEIGHT) */}
      {viewMode === 'kanban' && (
        <div className="flex flex-col gap-3">
          {/* Mobile Column Selector Pills (< md) */}
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 md:hidden">
            {KANBAN_COLUMNS.map((col) => {
              const count = kanbanBuckets[col.id].length;
              const active = mobileKanbanCol === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setMobileKanbanCol(col.id)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline px-3 py-1 text-xs font-bold dark:border-dark-outline ${
                    active
                      ? 'bg-light-primary text-accent dark:bg-dark-forest'
                      : 'bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface'
                  }`}
                >
                  <span>{col.title}</span>
                  <span className="tabular-nums rounded-full bg-white/20 px-1.5 font-mono text-[11px]">{count}</span>
                </button>
              );
            })}
          </div>

          <section
            {...kanbanSwipeBind}
            aria-label="Papan Kanban Task Tracker"
            style={{
              touchAction: 'pan-y',
              transform: kanbanSwipe.isDragging ? `translate3d(${kanbanSwipe.offset * 0.25}px, 0, 0)` : undefined,
              transition: kanbanSwipe.isDragging ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
            className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-4"
          >
            {KANBAN_COLUMNS.map((col) => {
              const allItems = kanbanBuckets[col.id];
              const isDoneCol = col.id === 'DONE';
              const shownItems = isDoneCol ? allItems.slice(0, 8) : allItems;
              const overflowDone = isDoneCol ? Math.max(0, allItems.length - 8) : 0;

              return (
                <div
                  key={col.id}
                  className={`flex max-h-[calc(100vh-270px)] min-h-[320px] flex-col overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface ${
                    mobileKanbanCol !== col.id ? 'hidden md:flex' : 'flex'
                  }`}
                >
                  <div
                    className={`flex shrink-0 items-center justify-between gap-2 border-b-2 border-light-outline px-3.5 py-3 dark:border-dark-outline ${col.headerBg}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full border border-light-outline ${col.dotBg}`} />
                      <h2 className="font-display text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                        {col.title}
                      </h2>
                    </div>
                    <span className="tabular-nums rounded-full border border-light-outline bg-light-surface px-2 py-0.5 font-mono text-xs font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
                      {allItems.length}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-3">
                    {shownItems.length === 0 ? (
                      <div className="rounded-[12px] border border-dashed border-light-outline/40 p-4 text-center text-xs font-semibold text-light-helper dark:border-dark-outline dark:text-dark-helper">
                        Belum ada tugas di kolom {col.title}
                      </div>
                    ) : (
                      shownItems.map((task) => renderKanbanCard(task, col.id))
                    )}

                    {overflowDone > 0 && (
                      <button
                        type="button"
                        onClick={() => setViewMode('table')}
                        className="rounded-[12px] border-2 border-dashed border-light-outline p-3 text-center text-xs font-bold text-light-helper hover:bg-light-surface-variant dark:border-dark-outline dark:text-dark-helper dark:hover:bg-dark-surface-variant"
                      >
                        +{overflowDone} tugas selesai lainnya tersedia di Mode Tabel
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      )}
    </div>
  );
};
