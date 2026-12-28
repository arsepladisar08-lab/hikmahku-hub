import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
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
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Video
} from 'lucide-react';
import { useSwipeDrag } from '../hooks/useSwipeGesture';
import { PageVisualBanner } from './PageVisualBanner';
import { MemberAvatar } from './MemberAvatar';
import {
  getDeadlinePillMeta,
  getMemberAvatarStyle,
  getProgressBarClass,
  isTaskAssignedToUser,
  KANBAN_LANE_THEMES
} from '../lib/visualPalette';
import { deriveInspirationBoard } from '../lib/inspirationStore';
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
  getCurrentProgressLabel,
  getKanbanColumn,
  getOverdueInfo,
  isTaskEffectivelyDone,
  isTaskWaitingLeaderAcc,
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
  onMoveTaskStatus?: (task: TaskRecord, targetStatus: TaskStatus) => Promise<void> | void;
  onLeaderRequestRevision?: (task: TaskRecord) => Promise<void> | void;
  onOpenInspiration?: () => void;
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
  onMoveTaskStatus,
  onLeaderRequestRevision,
  onOpenInspiration
}) => {
  const [approvingHeroTaskId, setApprovingHeroTaskId] = useState<string | null>(null);
  const greetingLabel = useMemo(() => getTimeGreeting(), []);
  const isLeaderOrAdmin = user.role === 'LEAD' || user.role === 'ADMIN';
  const waitingLeaderAccTasks = useMemo(
    () => tasks.filter((t) => isTaskWaitingLeaderAcc(t)),
    [tasks]
  );
  const [focusScope, setFocusScope] = useState<'mine' | 'team'>('mine');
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
      const isDone = isTaskEffectivelyDone(t);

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

  const myNameLower = user.full_name.trim().toLowerCase();

  const myFocusStats = useMemo(() => {
    const mineAll = tasks.filter((t) => isTaskAssignedToUser(t, user.full_name, user.email));
    const mineActive = stats.priorityQueue.filter((t) => isTaskAssignedToUser(t, user.full_name, user.email));
    const mineDone = mineAll.length - mineActive.length;
    return { total: mineAll.length, active: mineActive, done: mineDone };
  }, [tasks, stats.priorityQueue, user.full_name, user.email]);

  const inspirationTeaser = useMemo(() => {
    const snap = deriveInspirationBoard({
      activityRecords: activity,
      currentUserEmail: user.email,
      currentUserRole: user.role
    });
    const sorted = [...snap.items].sort((a, b) => b.likesCount - a.likesCount);
    return {
      topItem: sorted[0] || null,
      totalItems: snap.items.length,
      participantsCount: snap.participants.length
    };
  }, [activity, user.email, user.role]);

  const activeFocusQueue = focusScope === 'mine' ? myFocusStats.active : stats.priorityQueue;
  const priorityDeckLen = Math.min(5, Math.max(1, activeFocusQueue.length));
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

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Editorial Morning Studio Hero Banner */}
      <PageVisualBanner
        imageSrc="/assets/visuals/hero-morning-studio.webp"
        imageAlt="Suasana ruang kerja kreatif pagi Hikmahku Hub"
        tone="pine"
        badge={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              Multimedia &amp; Teknologi • {user.role}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BAE6FD]/40 bg-[#075985]/45 px-2.5 py-1 font-mono text-[11px] font-bold text-[#BAE6FD] backdrop-blur-sm">
              Tugas Saya: {myFocusStats.active.length} aktif
            </span>
          </>
        }
        title={
          <>
            {greetingLabel},{' '}
            <span className="inline-block rounded-[8px] border-2 border-light-outline bg-accent px-3 py-0.5 text-on-accent nb-shadow-sm">
              {user.full_name}.
            </span>
          </>
        }
        subtitle={
          <span>
            <strong className="tabular-nums font-mono text-white">{stats.done}</strong> dari{' '}
            <strong className="tabular-nums font-mono text-white">{stats.total}</strong> tugas tim selesai •{' '}
            <strong className="tabular-nums font-mono text-accent">{stats.active}</strong> tugas sedang berjalan.
          </span>
        }
        actions={
          <div data-tour="dashboard-actions" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenTrackerFilter({ assignee: user.full_name })}
              className="nb-press inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-full border-2 border-light-outline bg-accent px-4 py-2 text-xs font-bold text-on-accent nb-shadow-sm sm:text-sm"
            >
              <span>Fokus Tugas Saya ({myFocusStats.active.length})</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onOpenTrackerFilter({})}
              className="nb-press hidden min-h-[42px] items-center gap-2 whitespace-nowrap rounded-full border-2 border-white/30 bg-white/12 px-4 py-2 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20 sm:inline-flex sm:text-sm"
            >
              <span>Semua Tracker</span>
            </button>
            <button
              type="button"
              onClick={onCreateTaskClick}
              className="nb-press inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-white px-3.5 py-1.5 text-xs font-bold text-[#0E2A1E] nb-shadow-sm hover:bg-light-accent-soft sm:min-h-[42px] sm:px-4 sm:py-2 sm:text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="sm:hidden">Tugas</span>
              <span className="hidden sm:inline">Tambah Tugas</span>
            </button>
          </div>
        }
      />

      {/* 2. Full-Width (12-col) Featured Card — Fokus Produksi Saat Ini */}
      {/* Pengingat Khusus Tim Leader/Admin: Tugas Selesai Menunggu ACC Leader */}
      {isLeaderOrAdmin && waitingLeaderAccTasks.length > 0 && (
        <section
          aria-label="Pengingat Tugas Menunggu ACC Leader"
          className="overflow-hidden rounded-[18px] border-2 border-[#7C3AED] bg-gradient-to-r from-[#F3E8FF] via-[#FAF5FF] to-[#EDE9FE] nb-shadow-sm dark:border-[#C084FC]/70 dark:from-[#2E1065]/80 dark:via-[#231436]/90 dark:to-[#1E1B4B]/80"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#7C3AED]/25 px-4 py-3 dark:border-[#C084FC]/25">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#7C3AED] bg-[#7C3AED] text-white dark:border-[#C084FC] dark:bg-[#9333EA]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm font-extrabold text-[#4C1D95] dark:text-[#F3E8FF]">
                    Pengingat ACC Leader
                  </h2>
                  <span className="tabular-nums rounded-full border border-[#7C3AED]/40 bg-white px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-[#6D28D9] dark:border-[#C084FC]/40 dark:bg-[#1E1033] dark:text-[#E9D5FF]">
                    {waitingLeaderAccTasks.length} tugas menunggu persetujuan
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#6D28D9]/85 dark:text-[#DDD6FE]/80">
                  Tugas berikut sudah selesai dikerjakan tim dan menunggu peninjauan atau ACC Anda agar resmi Done.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenTrackerFilter({})}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border-2 border-[#7C3AED] bg-white px-3 text-xs font-extrabold text-[#5B21B6] transition-colors hover:bg-[#7C3AED] hover:text-white dark:border-[#C084FC] dark:bg-[#1E1033] dark:text-[#E9D5FF] dark:hover:bg-[#7C3AED]"
            >
              <span>Buka Task Tracker</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
            {waitingLeaderAccTasks.slice(0, 4).map((wt) => {
              const wName = wt.assignee_name || wt.assignee_email || 'Tim';
              const isBusy = approvingHeroTaskId === wt.id;
              return (
                <div
                  key={wt.id}
                  onClick={() => onSelectTask(wt)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-[12px] border border-[#7C3AED]/30 bg-white/95 px-3 py-2 text-left transition-all hover:border-[#7C3AED] hover:shadow-sm dark:border-[#C084FC]/30 dark:bg-[#160D26]/85 dark:hover:border-[#C084FC]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <MemberAvatar name={wName} email={wt.assignee_email} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-light-on-surface dark:text-dark-on-surface">
                        {wt.title}
                      </p>
                      <p className="truncate text-[11px] font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                        {wName} • {wt.jenis_tugas || 'Produksi'} • {formatDateOnly(wt.due_date || wt.tanggal_digunakan)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {onMoveTaskStatus && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async (e) => {
                          e.stopPropagation();
                          setApprovingHeroTaskId(wt.id);
                          try {
                            await onMoveTaskStatus(wt, 'DONE');
                          } finally {
                            setApprovingHeroTaskId(null);
                          }
                        }}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#059669] bg-[#059669] px-2.5 text-[11px] font-extrabold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>{isBusy ? '...' : 'ACC → Done'}</span>
                      </button>
                    )}
                    {onLeaderRequestRevision && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async (e) => {
                          e.stopPropagation();
                          setApprovingHeroTaskId(wt.id);
                          try {
                            await onLeaderRequestRevision(wt);
                          } finally {
                            setApprovingHeroTaskId(null);
                          }
                        }}
                        title="Tolak ACC & minta revisi (+1 hari kerja)"
                        className="inline-flex min-h-[30px] items-center rounded-full border border-[#E11D48]/40 bg-[#FFF1F2] px-2 text-[10px] font-extrabold text-[#9F1239] hover:bg-[#FFE4E6] disabled:opacity-50 dark:border-[#FB7185]/40 dark:bg-[#4C0519]/60 dark:text-[#FECDD3]"
                      >
                        Revisi
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {waitingLeaderAccTasks.length > 4 && (
            <div className="border-t border-[#7C3AED]/15 px-4 py-2 text-right dark:border-[#C084FC]/15">
              <button
                type="button"
                onClick={() => onOpenTrackerFilter({})}
                className="text-[11px] font-extrabold text-[#6D28D9] underline dark:text-[#DDD6FE]"
              >
                +{waitingLeaderAccTasks.length - 4} tugas lainnya menunggu ACC Leader →
              </button>
            </div>
          )}
        </section>
      )}

      <article
        data-tour="progress-ring"
        aria-label="Fokus Produksi Saat Ini"
        className="grid grid-cols-1 overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface lg:grid-cols-12"
      >
        {/* Mobile Compact Horizontal Progress Strip (< lg) so first task card stays above the fold */}
        <div className="flex flex-col gap-2 border-b-2 border-light-outline bg-light-surface-variant px-4 py-3 dark:border-dark-outline dark:bg-dark-surface-variant lg:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="tabular-nums font-mono text-base font-extrabold text-light-on-surface dark:text-dark-on-surface">
                {stats.pctAll}%
              </span>
              <span className="text-xs font-bold text-light-helper dark:text-dark-helper">
                progres tim ({stats.done}/{stats.total})
              </span>
            </div>
            <span className="tabular-nums rounded-full border border-light-outline bg-accent px-2.5 py-0.5 font-mono text-[11px] font-bold text-on-accent">
              Saya: {myFocusStats.active.length} aktif
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full border border-light-outline/40 bg-light-surface dark:border-dark-outline dark:bg-dark-surface">
            <div
              className={`h-full rounded-full transition-all ${getProgressBarClass(stats.pctAll)}`}
              style={{ width: `${stats.pctAll}%` }}
            />
          </div>
        </div>

        {/* Desktop Left 4 Cols: Full Dot-Grid Progress Ring Panel (lg+) */}
        <div className="dot-grid-bg hidden flex-col items-center justify-center gap-4 border-b-2 border-light-outline bg-light-surface-variant p-6 dark:border-dark-outline dark:bg-dark-surface-variant lg:col-span-4 lg:flex lg:border-b-0 lg:border-r-2">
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

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span className="tabular-nums rounded-full border border-light-outline/30 bg-light-surface px-2.5 py-0.5 font-mono text-[11px] font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
              Tim: {stats.done}/{stats.total}
            </span>
            <span className="tabular-nums rounded-full border border-light-outline bg-accent px-2.5 py-0.5 font-mono text-[11px] font-bold text-on-accent">
              Saya: {myFocusStats.active.length} aktif
            </span>
          </div>
        </div>

        {/* Right 8 Cols: Unified Focus Card — Tugas Saya vs Prioritas Tim */}
        <div className="flex flex-col gap-4 p-5 sm:p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Cakupan fokus tugas"
                className="inline-flex rounded-full border-2 border-light-outline bg-light-surface-variant p-0.5 text-xs font-bold dark:border-dark-outline dark:bg-dark-surface-variant"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={focusScope === 'mine'}
                  onClick={() => {
                    setFocusScope('mine');
                    setStackIndex(0);
                  }}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    focusScope === 'mine'
                      ? 'bg-light-primary text-accent dark:bg-dark-forest'
                      : 'text-light-on-surface-variant hover:text-light-on-surface dark:text-dark-on-surface-variant'
                  }`}
                >
                  Tugas Saya ({myFocusStats.active.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={focusScope === 'team'}
                  onClick={() => {
                    setFocusScope('team');
                    setStackIndex(0);
                  }}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    focusScope === 'team'
                      ? 'bg-light-primary text-accent dark:bg-dark-forest'
                      : 'text-light-on-surface-variant hover:text-light-on-surface dark:text-dark-on-surface-variant'
                  }`}
                >
                  Prioritas Tim ({stats.priorityQueue.length})
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeFocusQueue.length > 1 && (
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
              <button
                type="button"
                onClick={() =>
                  onOpenTrackerFilter(focusScope === 'mine' ? { assignee: user.full_name } : {})
                }
                className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-surface-variant px-2.5 py-1 text-[11px] font-bold text-light-on-surface hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
              >
                <span>Semua</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>

          {activeFocusQueue.length === 0 ? (
            <div className="flex flex-col items-center gap-4 rounded-[14px] border-2 border-dashed border-light-outline/35 bg-light-surface-variant/50 p-4 dark:border-dark-outline dark:bg-dark-surface-variant/50 sm:flex-row">
              <img
                src="/assets/visuals/calm-focus-done.webp"
                alt="Ilustrasi meja tenang tanda semua tugas selesai"
                className="h-24 w-32 shrink-0 rounded-[12px] border-2 border-light-outline object-cover nb-shadow-sm dark:border-dark-outline"
              />
              <div className="flex flex-col gap-1.5 text-center sm:text-left">
                <span className="font-display text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                  {focusScope === 'mine'
                    ? 'Semua tugas milikmu sedang beres!'
                    : 'Semua tugas tim sudah selesai!'}
                </span>
                <p className="text-xs font-medium text-light-helper dark:text-dark-helper">
                  {focusScope === 'mine'
                    ? `Kamu sudah menuntaskan ${myFocusStats.done} tugas. Cek prioritas tim jika siap membantu rekan lain.`
                    : 'Klik "Tambah Tugas" untuk memulai produksi baru.'}
                </p>
                {focusScope === 'mine' && stats.priorityQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFocusScope('team')}
                    className="mt-1 inline-flex w-fit items-center gap-1 self-center rounded-full border border-light-outline bg-accent px-3 py-1 text-xs font-bold text-on-accent sm:self-start"
                  >
                    <span>Lihat Prioritas Tim ({stats.priorityQueue.length})</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ) : focusViewMode === 'stack' && activeFocusQueue.length > 1 ? (
            (() => {
              const deck = activeFocusQueue.slice(0, 5);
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

      {/* ZONA 2: Calm 2-Column Bento — Beban Kerja Tim (7 cols) + Pintasan Jenis Produksi (5 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 7 Cols: Ringkasan Beban Kerja Tim dengan Identitas Warna per Anggota */}
        <section
          data-tour="workload-summary"
          aria-label="Ringkasan Beban Kerja Tim"
          className="flex flex-col gap-3.5 rounded-[18px] border-2 border-light-outline bg-light-surface p-5 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface lg:col-span-7"
        >
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                Beban Kerja Tim
              </h2>
              <p className="text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                Klik anggota untuk memfilter Task Tracker ke tugas miliknya.
              </p>
            </div>
            <span className="tabular-nums rounded-full border border-light-outline bg-light-surface-variant px-2.5 py-0.5 font-mono text-[11px] font-bold dark:border-dark-outline dark:bg-dark-surface-variant">
              {stats.workloadList.length} aktif
            </span>
          </header>

          <div className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0">
            {stats.workloadList.map((member) => {
              const isMe = member.name.trim().toLowerCase() === myNameLower;
              const pct = member.total > 0 ? Math.round((member.done / member.total) * 100) : 0;
              const av = getMemberAvatarStyle(member.name);
              return (
                <button
                  key={member.name}
                  type="button"
                  onClick={() => onOpenTrackerFilter({ assignee: member.name })}
                  className={`flex min-w-[210px] shrink-0 snap-start flex-col gap-2 rounded-[12px] border border-light-outline/40 border-l-[4px] p-3 text-left transition-colors hover:bg-light-accent-soft/60 dark:border-dark-outline dark:hover:bg-dark-accent-soft/40 sm:min-w-0 ${av.borderLeftClass} ${
                    isMe
                      ? 'bg-light-accent-soft/50 dark:bg-dark-accent-soft/35'
                      : 'bg-light-surface-variant/65 dark:bg-dark-surface-variant/75'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
<MemberAvatar name={member.name} size="sm" />
                      <span className="truncate text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                        {member.name}
                      </span>
                      {isMe && (
                        <span className="shrink-0 rounded-full border border-light-outline bg-accent px-1.5 py-0.2 text-[9px] font-extrabold text-on-accent">
                          Saya
                        </span>
                      )}
                    </div>
                    <span className="tabular-nums shrink-0 font-mono text-[11px] font-bold text-light-helper dark:text-dark-helper">
                      {member.active} aktif • {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-light-surface dark:bg-dark-surface">
                    <div
                      className={`h-full rounded-full transition-all ${getProgressBarClass(pct)}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right 5 Cols: Compact 2x2 Jenis Produksi Micro-Tiles */}
        <section
          data-tour="jenis-cards"
          aria-label="Pintasan 4 Jenis Tugas"
          className="flex flex-col gap-3.5 rounded-[18px] border-2 border-light-outline bg-light-surface p-5 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface lg:col-span-5"
        >
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                Jenis Produksi
              </h2>
              <p className="text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                Lompat cepat ke kategori tugas tertentu.
              </p>
            </div>
          </header>

          <div className="grid flex-1 grid-cols-2 gap-3">
            {jenisCards.map((card, idx) => {
              const Icon = card.icon;
              const st = stats.byJenis[card.name] || { total: 0, done: 0, active: 0 };
              return (
                <button
                  key={card.name}
                  type="button"
                  onClick={() => onOpenTrackerFilter({ jenis: card.name })}
                  style={{ '--stagger-index': idx } as React.CSSProperties}
                  className="nb-card-stack nb-stagger-item flex flex-col justify-between gap-2.5 rounded-[14px] border-2 border-light-outline bg-light-surface-variant/65 p-3.5 text-left nb-shadow-sm hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface-variant dark:hover:bg-dark-accent-soft"
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-[8px] border-[1.5px] border-light-outline text-light-on-surface ${card.chipClass}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="tabular-nums font-mono text-xs font-bold text-light-helper dark:text-dark-helper">
                      {st.done}/{st.total}
                    </span>
                  </div>
                  <div>
                    <span className="block text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                      {card.name}
                    </span>
                    <span className="text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                      {st.active} berjalan
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* ZONA 3: Compact 1-Row Inspiration Teaser (Membuka Tab Papan Inspirasi Khusus) */}
      <section
        aria-label="Cuplikan Papan Inspirasi"
        className="flex flex-col items-stretch justify-between gap-4 overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface sm:flex-row sm:items-center sm:p-5"
      >
        <div className="flex items-center gap-4">
          <img
            src="/assets/visuals/moodboard-creative.webp"
            alt="Cuplikan moodboard inspirasi Hikmahku Hub"
            className="hidden h-16 w-24 shrink-0 rounded-[12px] border-2 border-light-outline object-cover nb-shadow-sm dark:border-dark-outline sm:block"
          />
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-[#FDE68A] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[#78350F]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Papan Inspirasi
              </span>
              <span className="text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                {inspirationTeaser.totalItems} kartu • {inspirationTeaser.participantsCount} rekan berkontribusi
              </span>
            </div>
            <p className="line-clamp-1 font-display text-sm font-bold text-light-on-surface dark:text-dark-on-surface sm:text-base">
              {inspirationTeaser.topItem
                ? `“${inspirationTeaser.topItem.title}” — ${inspirationTeaser.topItem.author_name}`
                : 'Kumpulkan referensi visual, quotes, dan ide segar tim hari ini.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenInspiration?.()}
          className="nb-press inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-full border-2 border-light-outline bg-accent px-4 py-2 text-xs font-bold text-on-accent nb-shadow-sm sm:text-sm"
        >
          <span>Buka Papan Inspirasi</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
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
  const [groupBy, setGroupBy] = useState<'none' | 'personel' | 'jenis'>('none');
  const [showWaitingAccRows, setShowWaitingAccRows] = useState(true);
  const [showCompletedRows, setShowCompletedRows] = useState(false);


  const teamAvatarStrip = useMemo(() => {
    const counts = new Map<string, { name: string; active: number }>();
    for (const m of team) {
      if (m.status === 'ACTIVE') {
        counts.set(m.full_name.trim().toLowerCase(), { name: m.full_name.trim(), active: 0 });
      }
    }
    for (const t of tasks) {
      const name = String(t.assignee_name || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!counts.has(key)) counts.set(key, { name, active: 0 });
      const pct = Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
      if (pct < 100 && t.status !== 'DONE') {
        counts.get(key)!.active += 1;
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.active - a.active || a.name.localeCompare(b.name, 'id'));
  }, [team, tasks]);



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

  // Separate tasks into 3 clear Tracker sections:
  // 1) Tugas Belum Selesai (active), 2) Menunggu ACC Leader, 3) Tugas Sudah Selesai (approved DONE)
  const { unfinishedTasks, waitingAccTasks, completedTasks } = useMemo(() => {
    const active: TaskRecord[] = [];
    const waitingAcc: TaskRecord[] = [];
    const done: TaskRecord[] = [];
    for (const t of filtered) {
      if (isTaskEffectivelyDone(t)) {
        done.push(t);
      } else if (isTaskWaitingLeaderAcc(t)) {
        waitingAcc.push(t);
      } else {
        active.push(t);
      }
    }
    return { unfinishedTasks: active, waitingAccTasks: waitingAcc, completedTasks: done };
  }, [filtered]);

  // Pagination calculations (applied to unfinished tasks; completed tasks rendered in their own separated section below)
  const totalPages = Math.max(1, Math.ceil(unfinishedTasks.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageTasks = unfinishedTasks.slice(startIdx, startIdx + PAGE_SIZE);
  const showStart = unfinishedTasks.length === 0 ? 0 : startIdx + 1;
  const showEnd = Math.min(startIdx + PAGE_SIZE, unfinishedTasks.length);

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
    const headers = ['Personel', 'Nama Tugas', 'Jenis', 'Sub Project', 'Progress %', 'Progres Hari Ini', 'Tenggat', 'Prioritas'];
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((t) => [
      t.assignee_name || t.assignee_email || '',
      t.title,
      t.jenis_tugas || '',
      t.sub_project || '',
      String(t.progress_pct ?? 0),
      getCurrentProgressLabel(t),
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
        className={`nb-card-stack flex w-full cursor-pointer flex-col gap-2 rounded-[14px] border-2 border-light-outline border-l-[5px] p-3 text-left nb-shadow-sm transition-all hover:-translate-y-0.5 dark:border-dark-outline ${
          getMemberAvatarStyle(assigneeDisplay).borderLeftClass
        } ${
          isOverdueInProgress
            ? 'bg-light-danger-soft dark:bg-dark-danger-soft'
            : isTaskAssignedToUser(task, user.full_name, user.email)
            ? 'bg-light-surface ring-2 ring-accent/70 dark:bg-dark-surface'
            : 'bg-light-surface dark:bg-dark-surface'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
<MemberAvatar name={assigneeDisplay} email={task.assignee_email} size="xs" />
            <span className="truncate text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
              {assigneeDisplay}
            </span>
            {isTaskAssignedToUser(task, user.full_name, user.email) && (
              <span className="shrink-0 rounded-full border border-light-outline bg-accent px-1.5 py-0.2 text-[9px] font-extrabold text-on-accent">
                Saya
              </span>
            )}
          </div>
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
            <span>Progres: {getCurrentProgressLabel(task)}</span>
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
          {(() => {
            const waitingAcc = isTaskWaitingLeaderAcc(task);
            const dlMeta = getDeadlinePillMeta(
              task.due_date || task.tanggal_digunakan,
              colId === 'DONE' && isTaskEffectivelyDone(task),
              task.peringatan_deadline,
              waitingAcc
            );
            return (
              <span
                title={task.due_date ? `Deadline pengerjaan: ${formatDateOnly(task.due_date)}` : undefined}
                className={`tabular-nums inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${dlMeta.className}`}
              >
                <span>
                  {hasRevisi && task.due_date
                    ? `DL ${formatDateOnly(task.due_date)}`
                    : formatDateOnly(task.due_date || task.tanggal_digunakan)}
                </span>
                {dlMeta.tag && <span className="opacity-85">• {dlMeta.tag}</span>}
              </span>
            );
          })()}
        </div>

        {/* Always-visible 3px semantic micro progress bar for instant momentum read */}
        {kanbanDensity === 'compact' && (
          <div className="flex items-center gap-2 pt-0.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-light-surface-variant dark:bg-dark-surface-variant">
              <div className={`h-full rounded-full ${getProgressBarClass(pct)}`} style={{ width: `${pct}%` }} />
            </div>
            <span className="tabular-nums font-mono text-[10px] font-bold text-light-helper dark:text-dark-helper">
              {pct}%
            </span>
          </div>
        )}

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
      {/* 1. Unified Tracker Editorial Banner with 4-Color Workflow Palette & Focus Switch */}
      <PageVisualBanner
        imageSrc="/assets/visuals/tracker-workflow.webp"
        imageAlt="Visual alur kerja teratur Task Tracker Hikmahku Hub"
        tone="sky"
        badge={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
              <Table2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Task Tracker • {filtered.length} tugas tampil
            </span>
            <span className="hidden items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[10px] font-bold text-white/90 backdrop-blur-sm sm:inline-flex">
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#38BDF8]" />To Do</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#FBBF24]" />Progress</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#C084FC]" />Review</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#34D399]" />Done</span>
            </span>
          </>
        }
        title="Task Tracker & Papan Kanban"
        subtitle="Pilih mode Tugas Saya untuk fokus penuh pada tanggung jawabmu, atau Semua Tim untuk pantauan kolaborasi."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented View Mode Toggle */}
            <div
              role="group"
              aria-label="Mode tampilan Task Tracker"
              className="inline-flex rounded-full border-2 border-light-outline bg-white/95 p-1 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold transition-colors ${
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
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold transition-colors ${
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
                className="hidden min-h-[38px] items-center gap-1.5 rounded-full border-2 border-white/30 bg-white/12 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20 md:inline-flex"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kolom</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setKanbanDensity((d) => (d === 'compact' ? 'detail' : 'compact'))}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 border-white/30 bg-white/12 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{kanbanDensity === 'compact' ? 'Ringkas' : 'Detail'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCsvExport}
              className="hidden min-h-[38px] items-center gap-1.5 rounded-full border-2 border-white/30 bg-white/12 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20 sm:inline-flex"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={onCreateTaskClick}
              className="nb-press inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-accent px-4 py-1.5 text-xs font-bold text-on-accent nb-shadow-sm sm:text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tambah Tugas</span>
            </button>
          </div>
        }
      />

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
              ['tahap', 'Progres Hari Ini'],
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

      {/* 2. Clean Zero-Dropdown Focus & Filter Bar (Desktop & Mobile) */}
      <section
        aria-label="Pencarian dan filter cepat tugas"
        className="flex flex-col gap-3 rounded-[18px] border-2 border-light-outline bg-light-surface p-3.5 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface sm:p-4"
      >
        {/* Row 1: Search + Quick Presets + Jenis Pills (Zero Dropdowns!) */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex w-full items-center lg:max-w-xs">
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
              className="min-h-[38px] w-full rounded-full border-2 border-light-outline bg-light-surface-variant/60 py-1.5 pl-9 pr-3 text-xs font-semibold text-light-on-surface placeholder:text-light-helper focus:bg-light-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
            />
          </div>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                ['mine', 'Tugas Saya'],
                ['urgent', 'Urgent'],
                ['active', 'Berjalan'],
                ['all', 'Semua']
              ] as Array<['mine' | 'urgent' | 'active' | 'all', string]>
            ).map(([presetId, label]) => {
              const isAct = activePreset === presetId;
              return (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => applyPreset(presetId)}
                  className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-full border-2 border-light-outline px-3 py-1 text-xs font-bold transition-colors dark:border-dark-outline ${
                    isAct
                      ? 'bg-light-primary text-accent dark:bg-dark-forest'
                      : 'bg-light-surface text-light-on-surface hover:bg-light-surface-variant dark:bg-dark-surface-variant dark:text-dark-on-surface'
                  }`}
                >
                  {label}
                </button>
              );
            })}

            <span className="mx-0.5 h-5 w-px shrink-0 bg-light-outline/20 dark:bg-dark-outline" aria-hidden="true" />

            {ENUMS.JENIS_TUGAS.map((jenis) => {
              const active = filterJenis === jenis;
              return (
                <button
                  key={jenis}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setFilterJenis((prev) => (prev === jenis ? '' : jenis));
                  }}
                  className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-full border-2 px-3 py-1 text-xs font-bold transition-all ${
                    active
                      ? `border-light-outline text-light-on-surface nb-shadow-sm ${getJenisChipClass(jenis)}`
                      : 'border-light-outline/25 bg-light-surface-variant/70 text-light-on-surface-variant hover:border-light-outline dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {jenis}
                </button>
              );
            })}

            {(search || filterAssignee || filterJenis || filterPriority || filterWarn || filterSubProject || filterModul) && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="ml-1 shrink-0 rounded-full px-2.5 py-1 text-xs font-bold text-rose-600 underline underline-offset-4 hover:text-rose-700 dark:text-rose-300"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Colored Team Avatar Filter Strip + Optional Desktop Group-By */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-light-outline/15 pt-2.5 dark:border-dark-outline/60">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto py-0.5">
            <span className="mr-0.5 shrink-0 text-[11px] font-extrabold uppercase tracking-wider text-light-helper dark:text-dark-helper">
              Tim:
            </span>
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setFilterAssignee('');
              }}
              className={`inline-flex min-h-[32px] shrink-0 items-center rounded-full border-2 px-3 text-xs font-bold transition-colors ${
                !filterAssignee
                  ? 'border-light-outline bg-light-primary text-accent dark:border-dark-outline dark:bg-dark-forest'
                  : 'border-light-outline/30 bg-light-surface-variant text-light-on-surface hover:border-light-outline dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface'
              }`}
            >
              Semua Tim
            </button>
            {teamAvatarStrip.map((member) => {
              const av = getMemberAvatarStyle(member.name);
              const isSelected = filterAssignee.trim().toLowerCase() === member.name.toLowerCase();
              const isMe = member.name.toLowerCase() === user.full_name.trim().toLowerCase();
              return (
                <button
                  key={member.name}
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setFilterAssignee((prev) =>
                      prev.trim().toLowerCase() === member.name.toLowerCase() ? '' : member.name
                    );
                  }}
                  className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border-2 py-0.5 pl-1 pr-2.5 text-xs font-bold transition-all ${
                    isSelected
                      ? `border-light-outline bg-light-primary text-accent ring-2 ${av.ringClass} dark:border-dark-outline dark:bg-dark-forest`
                      : 'border-light-outline/25 bg-light-surface text-light-on-surface hover:border-light-outline dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface'
                  }`}
                >
                  <MemberAvatar name={member.name} size="xs" />
                  <span className="max-w-[96px] truncate">
                    {isMe ? 'Saya' : member.name.split(' ')[0]}
                  </span>
                  <span
                    className={`tabular-nums rounded-full px-1.5 font-mono text-[10px] ${
                      isSelected
                        ? 'bg-white/15 text-accent'
                        : 'bg-light-surface-variant text-light-helper dark:bg-dark-surface dark:text-dark-helper'
                    }`}
                  >
                    {member.active}
                  </span>
                </button>
              );
            })}
          </div>

          {viewMode === 'table' && (
            <div className="hidden shrink-0 items-center gap-1.5 md:flex">
              <span className="text-[11px] font-bold text-light-helper dark:text-dark-helper">Grup:</span>
              <div className="inline-flex rounded-full border border-light-outline/40 bg-light-surface-variant p-0.5 text-[11px] font-bold dark:border-dark-outline dark:bg-dark-surface-variant">
                {(
                  [
                    ['none', 'Datar'],
                    ['personel', 'Personel'],
                    ['jenis', 'Jenis']
                  ] as const
                ).map(([gId, gLabel]) => (
                  <button
                    key={gId}
                    type="button"
                    onClick={() => setGroupBy(gId)}
                    className={`rounded-full px-2.5 py-0.5 transition-colors ${
                      groupBy === gId
                        ? 'bg-light-primary text-accent dark:bg-dark-forest'
                        : 'text-light-helper hover:text-light-on-surface dark:text-dark-helper'
                    }`}
                  >
                    {gLabel}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. VIEW MODE A — TABLE VIEW (TERPISAH: BELUM SELESAI vs SUDAH SELESAI) */}
      {viewMode === 'table' && (
        <div className="flex flex-col gap-5">
        <section
          aria-label="Tabel Tugas Belum Selesai"
          className="flex flex-col overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface"
        >
          <div className="flex items-center justify-between gap-2 border-b-2 border-light-outline bg-[#FEF3C7]/70 px-4 py-2.5 dark:border-dark-outline dark:bg-[#4A2B11]/45">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                Tugas Belum Selesai
              </h2>
            </div>
            <span className="tabular-nums rounded-full border border-light-outline bg-light-surface px-2.5 py-0.5 font-mono text-xs font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
              {unfinishedTasks.length} aktif
            </span>
          </div>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead className="border-b-2 border-light-outline bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant">
                <tr>
                  {visibleCols.personel && renderSortHeader('personel', 'Personel')}
                  {visibleCols.nama && renderSortHeader('title', 'Nama Tugas')}
                  {visibleCols.jenis && renderSortHeader('jenis', 'Jenis')}
                  {visibleCols.progress && renderSortHeader('progress', 'Progress')}
                  {visibleCols.tahap && renderSortHeader('tahap', 'Progres Hari Ini')}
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
                  (() => {
                    const orderedRows =
                      groupBy === 'personel'
                        ? [...pageTasks].sort((a, b) =>
                            String(a.assignee_name || 'ZZZ').localeCompare(String(b.assignee_name || 'ZZZ'), 'id')
                          )
                        : groupBy === 'jenis'
                        ? [...pageTasks].sort((a, b) =>
                            String(a.jenis_tugas || 'ZZZ').localeCompare(String(b.jenis_tugas || 'ZZZ'), 'id')
                          )
                        : pageTasks;

                    let lastGroupKey = '';
                    return orderedRows.map((t) => {
                      const assigneeDisplay = t.assignee_name || t.assignee_email || 'Belum ditentukan';
                      const av = getMemberAvatarStyle(assigneeDisplay);
                      const isMine = isTaskAssignedToUser(t, user.full_name, user.email);
                      const pct = Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
                      const autoPrio = computeAutoPriority(t);
                      const docsUrl = String(t.gdocs_url || '').trim() || extractGoogleDocsUrl(t.description);
                      const overdueInfo = getOverdueInfo(t);
                      const dlMeta = getDeadlinePillMeta(
                        t.due_date || t.tanggal_digunakan,
                        false,
                        t.peringatan_deadline,
                        false
                      );
                      const groupKey =
                        groupBy === 'personel'
                          ? assigneeDisplay
                          : groupBy === 'jenis'
                          ? t.jenis_tugas || 'Produksi'
                          : '';
                      const showGroupHeader = Boolean(groupKey && groupKey !== lastGroupKey);
                      if (groupKey) lastGroupKey = groupKey;

                      return (
                        <React.Fragment key={t.id}>
                          {showGroupHeader && (
                            <tr className="bg-light-surface-variant/90 dark:bg-dark-surface-variant/90">
                              <td colSpan={8} className="px-4 py-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`h-2.5 w-2.5 rounded-full border border-light-outline/60 ${
                                      groupBy === 'personel' ? av.dotClass : 'bg-accent'
                                    }`}
                                  />
                                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-light-on-surface dark:text-dark-on-surface">
                                    {groupKey}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          )}
                          <tr
                            onClick={() => onSelectTask(t)}
                            className={`cursor-pointer border-l-[4px] transition-colors hover:bg-light-accent-soft/60 dark:hover:bg-dark-accent-soft/40 ${
                              overdueInfo.isOverdue ? 'border-l-[#E11D48] bg-[#FFF1F2]/80 dark:border-l-[#FB7185] dark:bg-[#4C0519]/25' : av.borderLeftClass
                            } ${
                              !overdueInfo.isOverdue && isMine ? 'bg-light-accent-soft/35 dark:bg-dark-accent-soft/20' : ''
                            }`}
                          >
                            {visibleCols.personel && (
                              <td className="whitespace-nowrap px-4 py-3">
                                <div className="flex items-center gap-2">
<MemberAvatar name={assigneeDisplay} email={t.assignee_email} size="md" />
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                                      {assigneeDisplay}
                                    </span>
                                    {isMine && (
                                      <span className="rounded-full border border-light-outline bg-accent px-1.5 py-0.2 text-[9px] font-extrabold text-on-accent">
                                        Saya
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                            )}
                            {visibleCols.nama && (
                              <td className="px-4 py-3">
                                <div className="flex flex-col gap-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                                      {t.title}
                                    </span>
                                    {overdueInfo.isOverdue && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-[#BE123C] bg-[#E11D48] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm dark:border-[#FB7185] dark:bg-[#BE123C]">
                                        <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                                        Melewati Tenggat +{overdueInfo.overdueDays}h
                                      </span>
                                    )}
                                  </div>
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
                                  <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-light-outline/60 bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant">
                                    <div
                                      className={`nb-progress-fill h-full ${getProgressBarClass(pct)}`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <span className="tabular-nums font-mono text-xs font-bold">{pct}%</span>
                                </div>
                              </td>
                            )}
                            {visibleCols.tahap && (
                              <td className="whitespace-nowrap px-4 py-3">
                                <span className="inline-flex rounded-full border border-light-outline/25 bg-light-surface-variant px-2.5 py-0.5 text-[11px] font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface">
                                  {getCurrentProgressLabel(t)}
                                </span>
                              </td>
                            )}
                            {visibleCols.tenggat && (
                              <td
                                className="whitespace-nowrap px-4 py-3"
                                title={
                                  Number(t.hold_hari_kerja || 0) > 0 || Number(t.durasi_revisi || 0) > 0
                                    ? `Tenggat otomatis (Hold +${Number(t.hold_hari_kerja || 0)}h, Revisi +${Number(t.durasi_revisi || 0)}h)`
                                    : undefined
                                }
                              >
                                <span
                                  className={`tabular-nums inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${dlMeta.className}`}
                                >
                                  <span>{formatDateOnly(t.due_date || t.tanggal_digunakan)}</span>
                                  {dlMeta.tag && <span className="opacity-85">• {dlMeta.tag}</span>}
                                </span>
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
                        </React.Fragment>
                      );
                    });
                  })()
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Task Cards (< md, Exact Stitch code_566f9aac.html) */}
          <div className="flex flex-col divide-y-2 divide-light-surface-variant dark:divide-dark-outline md:hidden">
            {pageTasks.length > 0 && (
              <div className="flex items-center justify-between bg-light-surface-variant/75 px-4 py-1.5 text-[10px] font-bold text-light-helper dark:bg-dark-surface-variant/70 dark:text-dark-helper">
                <span>← Geser kiri: Komentar</span>
                <span>Geser kanan: Detail →</span>
              </div>
            )}
            {pageTasks.length === 0 ? (
              <div className="flex flex-col items-center gap-3 p-6 text-center">
                <img
                  src="/assets/visuals/calm-focus-done.webp"
                  alt="Tidak ada tugas aktif pada filter ini"
                  className="h-24 w-32 rounded-[12px] border-2 border-light-outline object-cover nb-shadow-sm dark:border-dark-outline"
                />
                <p className="text-xs font-bold text-light-helper dark:text-dark-helper">
                  Tidak ada tugas yang cocok dengan filter saat ini.
                </p>
              </div>
            ) : (
              pageTasks.map((t) => {
                const assigneeDisplay = t.assignee_name || t.assignee_email || 'Belum ditentukan';
                const av = getMemberAvatarStyle(assigneeDisplay);
                const isMine = isTaskAssignedToUser(t, user.full_name, user.email);
                const pct = Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
                const autoPrio = computeAutoPriority(t);
                const docsUrl = String(t.gdocs_url || '').trim() || extractGoogleDocsUrl(t.description);
                const dlMeta = getDeadlinePillMeta(
                  t.due_date || t.tanggal_digunakan,
                  false,
                  t.peringatan_deadline,
                  false
                );
                return (
                  <SwipeableMobileTaskRow
                    key={t.id}
                    task={t}
                    onSelect={onSelectTask}
                    onComments={onOpenTaskComments}
                  >
                    <div
                      className={`-mx-4 -my-3.5 flex flex-col gap-2.5 border-l-[5px] px-4 py-3.5 ${av.borderLeftClass} ${
                        isMine ? 'bg-light-accent-soft/30 dark:bg-dark-accent-soft/20' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
<MemberAvatar name={assigneeDisplay} email={t.assignee_email} size="sm" />
                          <span className="truncate text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                            {assigneeDisplay}
                          </span>
                          {isMine && (
                            <span className="shrink-0 rounded-full border border-light-outline bg-accent px-1.5 py-0.2 text-[9px] font-extrabold text-on-accent">
                              Saya
                            </span>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded-full border border-light-outline px-2 py-0.5 text-[11px] font-bold dark:border-dark-outline ${getPriorityPillClass(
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
                          <span className="rounded-full border border-light-outline/40 bg-light-surface-variant px-2 py-0.5 text-[11px] font-semibold dark:border-dark-outline dark:bg-dark-surface-variant">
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
                            className="inline-flex items-center gap-1 rounded-full border border-light-outline/40 bg-light-surface-variant px-2 py-0.5 text-[11px] font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
                          >
                            <MessageSquare className="h-3 w-3" />
                            <span>{t.comment_count || 0}</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2.5 pt-0.5">
                        <div className="flex flex-1 items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full border border-light-outline/50 bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant">
                            <div className={`h-full ${getProgressBarClass(pct)}`} style={{ width: `${pct}%` }} />
                          </div>
                          <span className="tabular-nums font-mono text-xs font-bold">{pct}%</span>
                        </div>
                        <span
                          className={`tabular-nums inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${dlMeta.className}`}
                        >
                          <span>{formatDateOnly(t.due_date || t.tanggal_digunakan)}</span>
                          {dlMeta.tag && <span className="opacity-85">• {dlMeta.tag}</span>}
                        </span>
                      </div>
                    </div>
                  </SwipeableMobileTaskRow>
                );
              })
            )}
          </div>

          {/* 25-row Pagination Footer */}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-light-outline bg-light-surface-variant px-4 py-3.5 dark:border-dark-outline dark:bg-dark-surface-variant sm:px-5">
            <span className="tabular-nums font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
              Menampilkan {showStart}–{showEnd} dari {unfinishedTasks.length} tugas aktif (25 baris/halaman)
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

        {/* Dedicated Section: Tugas Selesai Menunggu ACC Leader */}
        {waitingAccTasks.length > 0 && (
          <section
            aria-label="Tabel Tugas Menunggu ACC Leader"
            className="flex flex-col overflow-hidden rounded-[18px] border-2 border-[#7C3AED] bg-light-surface nb-shadow-sm dark:border-[#C084FC]/70 dark:bg-dark-surface"
          >
            <button
              type="button"
              onClick={() => setShowWaitingAccRows((v) => !v)}
              aria-expanded={showWaitingAccRows}
              className="flex w-full items-center justify-between gap-2 border-b-2 border-[#7C3AED]/30 bg-[#F3E8FF] px-4 py-3 text-left transition-colors hover:bg-[#EDE9FE] dark:border-[#C084FC]/30 dark:bg-[#3B1F5C]/75 dark:hover:bg-[#3B1F5C]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#7C3AED] dark:text-[#D8B4FE]" aria-hidden="true" />
                <h2 className="font-display text-sm font-extrabold text-[#4C1D95] dark:text-[#F3E8FF]">
                  Menunggu ACC Leader
                </h2>
                <span className="tabular-nums rounded-full border border-[#7C3AED]/40 bg-white/95 px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#5B21B6] dark:border-[#C084FC]/40 dark:bg-[#1E1033] dark:text-[#E9D5FF]">
                  {waitingAccTasks.length} siap ditinjau
                </span>
                <span className="hidden text-[11px] font-semibold text-[#6D28D9]/85 dark:text-[#DDD6FE]/80 sm:inline">
                  • Selesai dikerjakan tim, menunggu persetujuan Leader (tidak dihitung terlambat)
                </span>
              </div>
              <span className="text-xs font-bold text-[#5B21B6] dark:text-[#E9D5FF]">
                {showWaitingAccRows ? 'Sembunyikan' : 'Tampilkan'}
              </span>
            </button>

            {showWaitingAccRows && (
              <>
                {/* Desktop Table: Menunggu ACC Leader */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left">
                    <tbody className="divide-y divide-[#7C3AED]/15 dark:divide-[#C084FC]/15">
                      {waitingAccTasks.map((t) => {
                        const assigneeDisplay = t.assignee_name || t.assignee_email || 'Belum ditentukan';
                        const isMine = isTaskAssignedToUser(t, user.full_name, user.email);
                        const docsUrl = String(t.gdocs_url || '').trim() || extractGoogleDocsUrl(t.description);
                        const pct = Math.max(90, Number(t.progress_pct ?? 100));
                        return (
                          <tr
                            key={t.id}
                            onClick={() => onSelectTask(t)}
                            className="cursor-pointer border-l-[4px] border-l-[#7C3AED] bg-[#FAF5FF]/85 transition-colors hover:bg-[#F3E8FF] dark:border-l-[#C084FC] dark:bg-[#231436]/60 dark:hover:bg-[#3B1F5C]/50"
                          >
                            {visibleCols.personel && (
                              <td className="whitespace-nowrap px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <MemberAvatar name={assigneeDisplay} email={t.assignee_email} size="sm" />
                                  <span className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                                    {assigneeDisplay}
                                  </span>
                                  {isMine && (
                                    <span className="rounded-full border border-light-outline bg-accent px-1.5 py-0.2 text-[9px] font-extrabold text-on-accent">
                                      Saya
                                    </span>
                                  )}
                                </div>
                              </td>
                            )}
                            {visibleCols.nama && (
                              <td className="px-4 py-3">
                                <div className="flex flex-col gap-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[15px] font-bold text-[#3B0764] dark:text-[#F5F3FF]">
                                      {t.title}
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[#7C3AED]/45 bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-extrabold text-[#5B21B6] dark:border-[#C084FC]/45 dark:bg-[#4C1D95]/70 dark:text-[#F3E8FF]">
                                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                      Selesai • Menunggu ACC
                                    </span>
                                    {docsUrl && (
                                      <a
                                        href={docsUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-accent-soft px-2 py-0.5 text-[10px] font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-accent-soft dark:text-accent"
                                      >
                                        <FileText className="h-2.5 w-2.5" />
                                        <span>Docs</span>
                                      </a>
                                    )}
                                  </div>
                                  <span className="text-xs font-semibold text-light-helper dark:text-dark-helper">
                                    {t.sub_project || 'Umum'} • Modul: {t.modul ? 'Ya' : 'Tidak'}
                                  </span>
                                </div>
                              </td>
                            )}
                            {visibleCols.jenis && (
                              <td className="whitespace-nowrap px-4 py-3">
                                <span
                                  className={`inline-flex rounded-full border border-light-outline px-2.5 py-0.5 text-[11px] font-bold text-light-on-surface ${getJenisChipClass(
                                    t.jenis_tugas
                                  )}`}
                                >
                                  {t.jenis_tugas || 'Produksi'}
                                </span>
                              </td>
                            )}
                            {visibleCols.progress && (
                              <td className="whitespace-nowrap px-4 py-3">
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#7C3AED]/40 bg-[#F3E8FF] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#5B21B6] dark:border-[#C084FC]/40 dark:bg-[#3B1F5C] dark:text-[#E9D5FF]">
                                  {pct}%
                                </span>
                              </td>
                            )}
                            {visibleCols.tahap && (
                              <td className="whitespace-nowrap px-4 py-3">
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#7C3AED]/40 bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#5B21B6] dark:border-[#C084FC]/40 dark:bg-[#1E1033] dark:text-[#E9D5FF]">
                                  Menunggu ACC Leader
                                </span>
                              </td>
                            )}
                            {visibleCols.tenggat && (
                              <td className="whitespace-nowrap px-4 py-3">
                                <span className="tabular-nums inline-flex items-center gap-1 rounded-full border border-[#7C3AED]/40 bg-[#F3E8FF] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#5B21B6] dark:border-[#C084FC]/40 dark:bg-[#3B1F5C] dark:text-[#E9D5FF]">
                                  {formatDateOnly(t.due_date || t.tanggal_digunakan)} • Menunggu ACC
                                </span>
                              </td>
                            )}
                            <td className="whitespace-nowrap px-4 py-3 text-right" colSpan={visibleCols.prioritas ? 2 : 1}>
                              {canLeaderApprove && onMoveTaskStatus ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={movingTaskId === t.id}
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      setMovingTaskId(t.id);
                                      try {
                                        await onMoveTaskStatus(t, 'DONE');
                                      } finally {
                                        setMovingTaskId(null);
                                      }
                                    }}
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full border-2 border-[#059669] bg-[#059669] px-3 text-[11px] font-extrabold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    {movingTaskId === t.id ? 'Menyimpan...' : 'ACC → Done'}
                                  </button>
                                  {onLeaderRequestRevision && (
                                    <button
                                      type="button"
                                      disabled={movingTaskId === t.id}
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        setMovingTaskId(t.id);
                                        try {
                                          await onLeaderRequestRevision(t);
                                        } finally {
                                          setMovingTaskId(null);
                                        }
                                      }}
                                      title="Minta revisi (+1 hari kerja)"
                                      className="inline-flex min-h-[32px] items-center rounded-full border border-[#E11D48]/45 bg-[#FFF1F2] px-2.5 text-[11px] font-extrabold text-[#9F1239] hover:bg-[#FFE4E6] disabled:opacity-50 dark:border-[#FB7185]/45 dark:bg-[#4C0519]/60 dark:text-[#FECDD3]"
                                    >
                                      Revisi
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] font-bold text-[#6D28D9] dark:text-[#C4B5FD]">
                                  Menunggu Leader
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards: Menunggu ACC Leader */}
                <div className="flex flex-col divide-y divide-[#7C3AED]/20 md:hidden dark:divide-[#C084FC]/20">
                  {waitingAccTasks.map((t) => {
                    const assigneeDisplay = t.assignee_name || t.assignee_email || 'Belum ditentukan';
                    return (
                      <div
                        key={t.id}
                        onClick={() => onSelectTask(t)}
                        className="flex cursor-pointer flex-col gap-2 border-l-[4px] border-l-[#7C3AED] bg-[#FAF5FF]/85 p-3.5 dark:border-l-[#C084FC] dark:bg-[#231436]/60"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-[#7C3AED]/40 bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-extrabold text-[#5B21B6] dark:border-[#C084FC]/40 dark:bg-[#4C1D95]/70 dark:text-[#F3E8FF]">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              Selesai • Menunggu ACC Leader
                            </span>
                            <h3 className="text-sm font-extrabold text-[#3B0764] dark:text-[#F5F3FF]">
                              {t.title}
                            </h3>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <MemberAvatar name={assigneeDisplay} email={t.assignee_email} size="sm" />
                            <span className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                              {assigneeDisplay}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                              • {formatDateOnly(t.due_date || t.tanggal_digunakan)}
                            </span>
                          </div>
                          {canLeaderApprove && onMoveTaskStatus && (
                            <button
                              type="button"
                              disabled={movingTaskId === t.id}
                              onClick={async (e) => {
                                e.stopPropagation();
                                setMovingTaskId(t.id);
                                try {
                                  await onMoveTaskStatus(t, 'DONE');
                                } finally {
                                  setMovingTaskId(null);
                                }
                              }}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#059669] bg-[#059669] px-3 text-[11px] font-extrabold text-white disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              {movingTaskId === t.id ? '...' : 'ACC → Done'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {/* Separated Completed Tasks Section (Tugas Sudah Selesai) */}
        {completedTasks.length > 0 && (
          <section
            aria-label="Tabel Tugas Sudah Selesai"
            className="flex flex-col overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface"
          >
            <button
              type="button"
              onClick={() => setShowCompletedRows((v) => !v)}
              aria-expanded={showCompletedRows}
              className="flex w-full items-center justify-between gap-2 border-b-2 border-light-outline bg-[#D1FAE5]/80 px-4 py-3 text-left transition-colors hover:bg-[#D1FAE5] dark:border-dark-outline dark:bg-[#164639]/70 dark:hover:bg-[#164639]"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#059669] dark:text-[#34D399]" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold text-[#064E3B] dark:text-[#A7F3D0]">
                  Tugas Sudah Selesai
                </h2>
                <span className="tabular-nums rounded-full border border-[#059669]/40 bg-white/90 px-2.5 py-0.5 font-mono text-xs font-bold text-[#064E3B] dark:border-[#34D399]/40 dark:bg-[#0C2921] dark:text-[#A7F3D0]">
                  {completedTasks.length} selesai
                </span>
              </div>
              <span className="text-xs font-bold text-[#064E3B] dark:text-[#A7F3D0]">
                {showCompletedRows ? 'Sembunyikan' : 'Tampilkan'}
              </span>
            </button>

            {showCompletedRows && (
              <>
                {/* Desktop Completed Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left">
                    <tbody className="divide-y divide-light-surface-variant dark:divide-dark-outline">
                      {completedTasks.map((t) => {
                        const assigneeDisplay = t.assignee_name || t.assignee_email || 'Belum ditentukan';
                        const av = getMemberAvatarStyle(assigneeDisplay);
                        const isMine = isTaskAssignedToUser(t, user.full_name, user.email);
                        const docsUrl = String(t.gdocs_url || '').trim() || extractGoogleDocsUrl(t.description);
                        return (
                          <tr
                            key={t.id}
                            onClick={() => onSelectTask(t)}
                            className={`cursor-pointer border-l-[4px] bg-[#ECFDF5]/40 transition-colors hover:bg-[#D1FAE5]/50 dark:bg-[#102B24]/35 dark:hover:bg-[#164639]/45 ${av.borderLeftClass}`}
                          >
                            {visibleCols.personel && (
                              <td className="whitespace-nowrap px-4 py-2.5">
                                <div className="flex items-center gap-2">
                                  <MemberAvatar name={assigneeDisplay} email={t.assignee_email} size="sm" />
                                  <span className="text-xs font-bold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    {assigneeDisplay}
                                  </span>
                                  {isMine && (
                                    <span className="rounded-full border border-light-outline bg-accent px-1.5 py-0.2 text-[9px] font-extrabold text-on-accent">
                                      Saya
                                    </span>
                                  )}
                                </div>
                              </td>
                            )}
                            {visibleCols.nama && (
                              <td className="px-4 py-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-light-on-surface-variant line-through decoration-emerald-600/60 dark:text-dark-on-surface-variant">
                                    {t.title}
                                  </span>
                                  {docsUrl && (
                                    <a
                                      href={docsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-accent-soft px-2 py-0.5 text-[10px] font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-accent-soft dark:text-accent"
                                    >
                                      <FileText className="h-2.5 w-2.5" />
                                      <span>Docs</span>
                                    </a>
                                  )}
                                </div>
                              </td>
                            )}
                            {visibleCols.jenis && (
                              <td className="whitespace-nowrap px-4 py-2.5">
                                <span
                                  className={`inline-flex rounded-full border border-light-outline px-2.5 py-0.5 text-[11px] font-bold text-light-on-surface opacity-85 ${getJenisChipClass(
                                    t.jenis_tugas
                                  )}`}
                                >
                                  {t.jenis_tugas || 'Produksi'}
                                </span>
                              </td>
                            )}
                            {visibleCols.progress && (
                              <td className="whitespace-nowrap px-4 py-2.5">
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#059669]/40 bg-[#D1FAE5] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#064E3B] dark:border-[#34D399]/40 dark:bg-[#164639] dark:text-[#A7F3D0]">
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  100%
                                </span>
                              </td>
                            )}
                            {visibleCols.tenggat && (
                              <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                                {formatDateOnly(t.due_date || t.tanggal_digunakan)}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Completed Cards */}
                <div className="flex flex-col divide-y divide-light-surface-variant dark:divide-dark-outline md:hidden">
                  {completedTasks.map((t) => {
                    const assigneeDisplay = t.assignee_name || t.assignee_email || 'Belum ditentukan';
                    const av = getMemberAvatarStyle(assigneeDisplay);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTask(t)}
                        className={`flex flex-col gap-1.5 border-l-[5px] bg-[#ECFDF5]/40 px-4 py-3 text-left dark:bg-[#102B24]/35 ${av.borderLeftClass}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <MemberAvatar name={assigneeDisplay} email={t.assignee_email} size="xs" />
                            <span className="truncate text-xs font-bold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {assigneeDisplay}
                            </span>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#059669]/40 bg-[#D1FAE5] px-2 py-0.5 font-mono text-[10px] font-bold text-[#064E3B] dark:border-[#34D399]/40 dark:bg-[#164639] dark:text-[#A7F3D0]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Selesai
                          </span>
                        </div>
                        <span className="text-sm font-bold text-light-on-surface-variant line-through decoration-emerald-600/60 dark:text-dark-on-surface-variant">
                          {t.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}
        </div>
      )}

      {/* 4. VIEW MODE B — COMPACT KANBAN VIEW (4 COLUMNS ONLY, FIXED HEIGHT) */}
      {viewMode === 'kanban' && (
        <div className="flex flex-col gap-3">
          {/* Sticky Colored Mobile Column Switcher (< md) */}
          <div className="sticky top-14 z-20 -mx-3.5 border-b border-light-outline/20 bg-light-background/95 px-3.5 py-2 backdrop-blur-md dark:border-dark-outline/60 dark:bg-dark-background/95 md:hidden">
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
              {KANBAN_COLUMNS.map((col) => {
                const count = kanbanBuckets[col.id].length;
                const active = mobileKanbanCol === col.id;
                const theme = KANBAN_LANE_THEMES[col.id];
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setMobileKanbanCol(col.id)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline px-3 py-1 text-xs font-bold transition-all dark:border-dark-outline ${
                      active
                        ? 'bg-light-primary text-accent nb-shadow-sm dark:bg-dark-forest'
                        : 'bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${theme.dotColor}`} aria-hidden="true" />
                    <span>{col.title}</span>
                    <span
                      className={`tabular-nums rounded-full px-1.5 font-mono text-[11px] ${
                        active ? 'bg-white/15 text-accent' : 'bg-light-surface-variant text-light-helper dark:bg-dark-surface-variant dark:text-dark-helper'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-center text-[10px] font-bold text-light-helper dark:text-dark-helper">
              ← Geser papan kiri / kanan untuk pindah fase →
            </p>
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
                  className={`flex min-h-[260px] flex-col overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface md:max-h-[calc(100vh-270px)] md:min-h-[320px] ${
                    mobileKanbanCol !== col.id ? 'hidden md:flex' : 'flex'
                  }`}
                >
                  <div
                    className={`flex shrink-0 items-center justify-between gap-2 border-b-2 border-light-outline px-3.5 py-3 dark:border-dark-outline ${KANBAN_LANE_THEMES[col.id].headerBg}`}
                  >
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full border border-light-outline ${KANBAN_LANE_THEMES[col.id].dotColor}`} />
                        <h2 className="font-display text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                          {col.title}
                        </h2>
                      </div>
                      <span className="pl-4 text-[10px] font-semibold text-light-on-surface-variant/80 dark:text-dark-on-surface-variant/80">
                        {KANBAN_LANE_THEMES[col.id].subtitle}
                      </span>
                    </div>
                    <span className={`tabular-nums rounded-full border border-light-outline px-2.5 py-0.5 font-mono text-xs font-bold dark:border-dark-outline ${KANBAN_LANE_THEMES[col.id].badgeBg}`}>
                      {allItems.length}
                    </span>
                  </div>

                  <div className={`flex flex-1 flex-col gap-2.5 p-3 md:overflow-y-auto ${KANBAN_LANE_THEMES[col.id].bodyBg}`}>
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
