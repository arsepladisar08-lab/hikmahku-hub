import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Home,
  Table2,
  Plus,
  FileText,
  Activity,
  ShieldCheck,
  LogOut,
  SunMoon,
  RefreshCw,
  Sparkles,
  PanelLeft,
  X,
  HelpCircle
} from 'lucide-react';
import {
  callGas,
  clearSession,
  getSessionToken,
  getSessionUser,
  isEnvelopeOk,
  isSimulationMode,
  onSessionChange
} from './lib/gasClient';
import type {
  ActivityCommentRecord,
  AllowlistMember,
  DocumentRecord,
  NavTab,
  ProjectRecord,
  SessionUser,
  StepUpAction,
  TaskRecord,
  TaskStatus,
  ToastItem,
  TrackerViewMode
} from './types/contract';
import { LoginView } from './components/LoginView';
import { NotionHeroOverview, NotionTrackerView } from './components/NotionTrackerView';
import { StepUpPinModal } from './components/StepUpPinModal';
import { ConflictRecoveryModal } from './components/ConflictRecoveryModal';
import { ToastContainer } from './components/ToastContainer';
import { BrandLogo } from './components/BrandLogo';

const KanbanBoardView = lazy(() =>
  import('./components/OverviewAndKanban').then((m) => ({ default: m.KanbanBoardView }))
);
const DocumentsView = lazy(() =>
  import('./components/DocsActivityAdmin').then((m) => ({ default: m.DocumentsView }))
);
const ActivityView = lazy(() =>
  import('./components/DocsActivityAdmin').then((m) => ({ default: m.ActivityView }))
);
const AdminView = lazy(() =>
  import('./components/DocsActivityAdmin').then((m) => ({ default: m.AdminView }))
);
const GuidedTour = lazy(() =>
  import('./components/GuidedTour').then((m) => ({ default: m.GuidedTour }))
);
import { isTourCompleted } from './lib/tourConfig';

const THEME_STORAGE_KEY = 'hikmahku_theme_v1';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage error
  }
  return 'light';
}

function applyThemeToDocument(nextTheme: 'light' | 'dark') {
  const root = document.documentElement;
  root.setAttribute('data-theme', nextTheme);
  root.classList.toggle('dark', nextTheme === 'dark');
  root.classList.toggle('light', nextTheme === 'light');
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    // Ignore storage error
  }
}

export default function App() {
  const [user, setUser] = useState<SessionUser | null>(() => getSessionUser());
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [trackerViewMode, setTrackerViewMode] = useState<TrackerViewMode>('table');
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showTour, setShowTour] = useState(false);

  const handleToggleTheme = useCallback(
    (e?: React.MouseEvent<HTMLButtonElement>) => {
      const nextTheme: 'light' | 'dark' = theme === 'light' ? 'dark' : 'light';
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const docAny = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };

      if (!prefersReduced && typeof docAny.startViewTransition === 'function') {
        const rect = e?.currentTarget?.getBoundingClientRect();
        const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 36;
        const y = rect ? rect.top + rect.height / 2 : 22;
        const endRadius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        );

        const transition = docAny.startViewTransition(() => {
          applyThemeToDocument(nextTheme);
          setTheme(nextTheme);
        });

        void transition.ready.then(() => {
          document.documentElement.animate(
            {
              clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`]
            },
            {
              duration: 460,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)'
            }
          );
        });
        return;
      }

      if (!prefersReduced) {
        document.documentElement.classList.add('theme-transitioning');
        window.setTimeout(() => document.documentElement.classList.remove('theme-transitioning'), 320);
      }
      applyThemeToDocument(nextTheme);
      setTheme(nextTheme);
    },
    [theme]
  );

  // Sync theme on mount and updates
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Global keyboard shortcut: Cmd/Ctrl + B toggles sidebar, Escape closes it
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        e.preventDefault();
        setSidebarOpen((prev) => !prev);
      } else if (e.key === 'Escape' && sidebarOpen) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [activity, setActivity] = useState<ActivityCommentRecord[]>([]);
  const [team, setTeam] = useState<AllowlistMember[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [trackerPreset, setTrackerPreset] = useState<{ jenis?: string; assignee?: string; warn?: string }>({});
  const [autoOpenCreateTask, setAutoOpenCreateTask] = useState(false);
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null);
  const [docsLoaded, setDocsLoaded] = useState(false);
  const [activityLoaded, setActivityLoaded] = useState(false);
  const docsLoadedRef = useRef(false);
  const activityLoadedRef = useRef(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    action: StepUpAction | null;
    label: string;
    callback: ((token: string) => Promise<void>) | null;
  }>({ open: false, action: null, label: '', callback: null });

  const [conflictState, setConflictState] = useState<{
    open: boolean;
    entityLabel: string;
    message: string;
    latestUpdatedAt?: string;
  }>({ open: false, entityLabel: '', message: '' });

  const notify = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = String(Date.now()) + '-' + String(Math.floor(performance.now()));
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    return onSessionChange(() => {
      setUser(getSessionUser());
    });
  }, []);

  // Layer 1: Restore instant cache from sessionStorage on mount
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem('hikmahku_data_cache_v1');
      if (raw) {
        const c = JSON.parse(raw) as { projects?: ProjectRecord[]; tasks?: TaskRecord[]; team?: AllowlistMember[] };
        if (c.projects?.length) {
          setProjects(c.projects);
          setSelectedProjectId((prev) => prev || c.projects?.[0]?.id || '');
        }
        if (c.tasks?.length) setTasks(c.tasks);
        if (c.team?.length) setTeam(c.team);
      }
    } catch {
      // Ignore cache error
    }
  }, []);

  // Layer 2 & 3: Progressive chunked loading (50 tasks first -> background remaining pages) + On-demand Docs/Activity
  const refreshAll = useCallback(async () => {
    if (!getSessionToken()) return;
    setLoading(true);
    const [pRes, tFirst, uRes, dRes, aRes] = await Promise.all([
      callGas<{ items: ProjectRecord[] }>('projects.list', {}),
      callGas<{ items: TaskRecord[]; total?: number; hasMore?: boolean }>('tasks.list', { limit: 50, offset: 0 }),
      callGas<{ items: AllowlistMember[] }>('team.list', {}),
      docsLoadedRef.current ? callGas<{ items: DocumentRecord[] }>('docs.list', {}) : Promise.resolve(null),
      activityLoadedRef.current
        ? callGas<{ items: ActivityCommentRecord[] }>('activity.list', { limit: 60 })
        : Promise.resolve(null)
    ]);
    setLoading(false);

    let nextProjects: ProjectRecord[] | null = null;
    let nextTeam: AllowlistMember[] | null = null;
    let accumulatedTasks: TaskRecord[] = [];

    if (isEnvelopeOk(pRes)) {
      nextProjects = pRes.data.items || [];
      setProjects(nextProjects);
      setSelectedProjectId((prev) => prev || nextProjects?.[0]?.id || '');
    }
    if (isEnvelopeOk(uRes)) {
      nextTeam = uRes.data.items || [];
      setTeam(nextTeam);
    }
    if (dRes && isEnvelopeOk(dRes)) {
      setDocuments(dRes.data.items || []);
    }
    if (aRes && isEnvelopeOk(aRes)) {
      setActivity(aRes.data.items || []);
    }
    if (isEnvelopeOk(tFirst)) {
      accumulatedTasks = tFirst.data.items || [];
      setTasks(accumulatedTasks);

      // Progressive background fetch for remaining pages without blocking UI
      if (tFirst.data.hasMore) {
        let offset = accumulatedTasks.length;
        let more = true;
        while (more && getSessionToken()) {
          const nextPage = await callGas<{ items: TaskRecord[]; hasMore?: boolean }>('tasks.list', {
            limit: 80,
            offset
          });
          if (isEnvelopeOk(nextPage) && nextPage.data.items?.length) {
            accumulatedTasks = [...accumulatedTasks, ...nextPage.data.items];
            setTasks(accumulatedTasks);
            offset += nextPage.data.items.length;
            more = Boolean(nextPage.data.hasMore);
          } else {
            more = false;
          }
        }
      }
    }

    try {
      const existingRaw = window.sessionStorage.getItem('hikmahku_data_cache_v1');
      const existing = existingRaw
        ? (JSON.parse(existingRaw) as { projects?: ProjectRecord[]; tasks?: TaskRecord[]; team?: AllowlistMember[] })
        : {};
      window.sessionStorage.setItem(
        'hikmahku_data_cache_v1',
        JSON.stringify({
          projects: nextProjects ?? existing.projects ?? [],
          tasks: accumulatedTasks.length ? accumulatedTasks : existing.tasks ?? [],
          team: nextTeam ?? existing.team ?? []
        })
      );
    } catch {
      // Ignore storage quota
    }
  }, []);

  // Lazy load Docs & Activity only when user opens those tabs
  useEffect(() => {
    if (!user || !getSessionToken()) return;
    if (activeTab === 'docs' && !docsLoaded) {
      void callGas<{ items: DocumentRecord[] }>('docs.list', {}).then((res) => {
        if (isEnvelopeOk(res)) {
          setDocuments(res.data.items || []);
          docsLoadedRef.current = true;
          setDocsLoaded(true);
        }
      });
    }
    if (
      (activeTab === 'activity' || activeTab === 'overview' || activeTab === 'tracker' || activeTab === 'docs') &&
      !activityLoaded
    ) {
      void callGas<{ items: ActivityCommentRecord[] }>('activity.list', { limit: 60 }).then((res) => {
        if (isEnvelopeOk(res)) {
          setActivity(res.data.items || []);
          activityLoadedRef.current = true;
          setActivityLoaded(true);
        }
      });
    }
  }, [activeTab, user, docsLoaded, activityLoaded]);

  useEffect(() => {
    if (!user || !getSessionToken()) return;
    void (async () => {
      const meRes = await callGas<{ user: SessionUser }>('auth.me', {});
      if (isEnvelopeOk(meRes) && meRes.data?.user) {
        setUser(meRes.data.user);
        await refreshAll();
      }
    })();
  }, [user?.email, refreshAll]);

  // Auto-start Guided Product Tour once for new users (persisted in localStorage)
  useEffect(() => {
    if (!user || !getSessionToken()) return;
    if (!isTourCompleted()) {
      const t = window.setTimeout(() => setShowTour(true), 500);
      return () => window.clearTimeout(t);
    }
  }, [user]);

  async function handleLogout() {
    await callGas('auth.logout', {});
    clearSession();
    try {
      window.sessionStorage.removeItem('hikmahku_data_cache_v1');
    } catch {
      // Ignore storage error
    }
    docsLoadedRef.current = false;
    activityLoadedRef.current = false;
    setDocsLoaded(false);
    setActivityLoaded(false);
    setSidebarOpen(false);
    setShowTour(false);
    setUser(null);
    setProjects([]);
    setTasks([]);
    setDocuments([]);
    setActivity([]);
  }

  async function handleMoveTaskStatus(task: TaskRecord, targetStatus: TaskStatus) {
    const res = await callGas<{ task: TaskRecord }>('tasks.moveStatus', {
      id: task.id,
      status: targetStatus,
      expected_updated_at: task.updated_at
    });
    if (isEnvelopeOk(res)) {
      notify({ variant: 'success', title: `Status diperbarui ke ${targetStatus.replace('_', ' ')}` });
      await refreshAll();
    } else if (res.code === 'CONFLICT') {
      handleConflict(
        task.title,
        res.message,
        (res.data as { latest_updated_at?: string } | null)?.latest_updated_at
      );
    } else {
      notify({ variant: 'error', title: 'Gagal memindahkan tugas', description: res.message });
    }
  }

  function handleRequestStepUp(action: StepUpAction, label: string, callback: (token: string) => Promise<void>) {
    setStepUpState({ open: true, action, label, callback });
  }

  function handleConflict(entityLabel: string, message: string, latestUpdatedAt?: string) {
    setConflictState({ open: true, entityLabel, message, latestUpdatedAt });
  }

  if (!user || !getSessionToken()) {
    return (
      <>
        <LoginView
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onAuthenticated={(u) => {
            setUser(u);
            if (!isTourCompleted()) {
              window.setTimeout(() => setShowTour(true), 550);
            }
            notify({ variant: 'success', title: `Selamat datang, ${u.full_name}` });
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </>
    );
  }

  const allNavItems: Array<{
    id: NavTab;
    label: string;
    mobileLabel: string;
    sidebarLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    chipClass: string;
    hasDot?: boolean;
    adminOnly?: boolean;
  }> = [
    {
      id: 'overview',
      label: 'Beranda',
      mobileLabel: 'Beranda',
      sidebarLabel: 'Beranda',
      icon: Home,
      chipClass: 'bg-chip-beranda'
    },
    {
      id: 'tracker',
      label: 'Task Tracker',
      mobileLabel: 'Tracker',
      sidebarLabel: 'Task Tracker (Tabel & Kanban)',
      icon: Table2,
      chipClass: 'bg-chip-tracker'
    },
    {
      id: 'docs',
      label: 'Dokumen',
      mobileLabel: 'Dokumen',
      sidebarLabel: 'Dokumen',
      icon: FileText,
      chipClass: 'bg-chip-dokumen'
    },
    {
      id: 'activity',
      label: 'Aktivitas',
      mobileLabel: 'Aktivitas',
      sidebarLabel: 'Aktivitas',
      icon: Activity,
      chipClass: 'bg-chip-aktivitas',
      hasDot: true
    },
    {
      id: 'admin',
      label: 'Admin',
      mobileLabel: 'Admin',
      sidebarLabel: 'Admin',
      icon: ShieldCheck,
      chipClass: 'bg-chip-admin',
      adminOnly: true
    }
  ];
  const navItems = allNavItems.filter((item) => !item.adminOnly || user.role === 'ADMIN');
  const useLightMobileHeader = activeTab === 'docs' || activeTab === 'activity' || activeTab === 'admin';

  return (
    <div className="flex min-h-screen flex-col bg-light-background text-light-on-background transition-colors duration-300 dark:bg-dark-background dark:text-dark-on-background">
      {/* ==================== DESKTOP SLIM TOP BAR (h-11, Exact Stitch) ==================== */}
      <header className="sticky top-0 z-30 hidden h-11 w-full items-center justify-between border-b-2 border-light-outline bg-light-primary px-4 text-light-on-primary dark:border-dark-outline dark:bg-dark-forest lg:flex">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            aria-label="Kembali ke Beranda Hikmahku Hub"
            className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-light-outline bg-white text-blue-700 transition-transform hover:scale-105"
          >
            <BrandLogo className="h-4 w-4" color="#1D4ED8" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            data-tour="sidebar-nav"
            aria-label={sidebarOpen ? 'Sembunyikan sidebar navigasi' : 'Tampilkan sidebar navigasi'}
            aria-expanded={sidebarOpen}
            title="Tampilkan / Sembunyikan Sidebar (Ctrl+B / ⌘B)"
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-white/20 bg-[#2E433A] px-2.5 text-xs font-bold text-white transition-colors hover:bg-[#3A5449]"
          >
            <PanelLeft className="h-3.5 w-3.5 text-accent" />
            <span>Menu</span>
            <kbd className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-accent">⌘B</kbd>
          </button>

          <button
            type="button"
            data-tour="tracker-quick"
            onClick={() => {
              setTrackerPreset({});
              setTrackerViewMode('table');
              setActiveTab('tracker');
            }}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors ${
              activeTab === 'tracker'
                ? 'border-light-outline bg-accent text-on-accent'
                : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Table2 className={`h-3.5 w-3.5 ${activeTab === 'tracker' ? 'text-on-accent' : 'text-accent'}`} />
            <span>Task Tracker</span>
          </button>

          <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 text-[11px] font-medium text-[#D6E2DC]">
            <Sparkles className="h-3 w-3 text-accent" />
            Multimedia &amp; Teknologi
          </span>

          {isSimulationMode() && (
            <span className="inline-flex h-6 items-center rounded-full border border-light-outline bg-chip-aktivitas px-2 text-[10px] font-bold text-light-on-surface">
              Simulasi Lokal
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-tour="add-task-cta"
            onClick={() => setAutoOpenCreateTask(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-3.5 text-xs font-bold text-on-accent transition-transform hover:-translate-y-0.5 active:translate-y-0"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Tambah Tugas</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTour(true)}
            aria-label="Panduan Fitur Interaktif"
            title="Putar Ulang Panduan Interaktif"
            className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-white/20 bg-white/10 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            <HelpCircle className="h-3.5 w-3.5 text-accent" />
            <span>Panduan</span>
          </button>

          <button
            type="button"
            onClick={() => void refreshAll()}
            aria-label="Muat ulang data workspace"
            title="Muat ulang data"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={(e) => handleToggleTheme(e)}
            data-tour="theme-toggle"
            aria-label="Ubah tema terang atau gelap"
            title={theme === 'light' ? 'Beralih ke Mode Gelap' : 'Beralih ke Mode Terang'}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-accent transition-colors hover:bg-white/20"
          >
            <SunMoon className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ==================== MOBILE TOP BAR (lg:hidden, Exact Stitch) ==================== */}
      {useLightMobileHeader ? (
        <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between border-b-2 border-light-outline bg-light-surface px-4 dark:border-dark-outline dark:bg-dark-surface lg:hidden">
          <div className="flex w-16 items-center">
            {activeTab === 'admin' ? (
              <span className="rounded-full border border-light-outline bg-chip-admin px-2 py-0.5 text-[10px] font-bold text-light-on-surface">
                ADMIN
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Buka menu navigasi"
                className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface-variant text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="flex items-center gap-2"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-[8px] border-2 border-light-outline bg-white text-blue-700 nb-shadow-sm dark:border-dark-outline">
              <BrandLogo className="h-5 w-5" color="#1D4ED8" />
            </span>
            <span className="font-display text-base font-bold tracking-tight">Hikmahku Hub</span>
          </button>

          <div className="flex w-16 items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={(e) => handleToggleTheme(e)}
              aria-label="Ubah tema terang atau gelap"
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface-variant text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
            >
              <SunMoon className="h-4 w-4" />
            </button>
          </div>
        </header>
      ) : (
        <header className="sticky top-0 z-30 flex h-12 w-full items-center justify-between border-b-2 border-light-outline bg-light-primary px-3.5 text-light-on-primary dark:border-dark-outline dark:bg-dark-forest lg:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-tour="sidebar-nav"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka menu navigasi"
              className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-accent"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="flex items-center gap-2"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-light-outline bg-white text-blue-700">
                <BrandLogo className="h-4 w-4" color="#1D4ED8" />
              </span>
              <span className="font-display text-sm font-bold tracking-tight text-white">Hikmahku Hub</span>
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {activeTab === 'overview' && (
              <button
                type="button"
                data-tour="tracker-quick"
                onClick={() => {
                  setTrackerPreset({});
                  setTrackerViewMode('table');
                  setActiveTab('tracker');
                }}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 text-[11px] font-bold text-white"
              >
                <Table2 className="h-3.5 w-3.5 text-accent" />
                <span>Tracker</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTour(true)}
              aria-label="Panduan Fitur"
              className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-accent"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-tour="theme-toggle"
              onClick={(e) => handleToggleTheme(e)}
              aria-label="Ubah tema terang atau gelap"
              className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-accent"
            >
              <SunMoon className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* ==================== DEFAULT-HIDDEN SLIDE-IN SIDEBAR (Exact Stitch) ==================== */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Sidebar navigasi Hikmahku Hub"
        >
          <div
            className="nb-drawer-backdrop fixed inset-0 bg-[#0E2A1E]/45 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="nb-sidebar-panel relative z-10 flex h-full w-64 shrink-0 flex-col border-r-2 border-light-outline bg-light-surface text-light-on-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
            <div className="flex items-center justify-between border-b-2 border-light-outline p-4 dark:border-dark-outline">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border-2 border-light-outline bg-white text-blue-700 dark:border-dark-outline">
                  <BrandLogo className="h-5 w-5" color="#1D4ED8" />
                </span>
                <div>
                  <div className="font-display text-sm font-bold leading-tight">Hikmahku Hub</div>
                  <div className="font-mono text-[10px] text-light-helper dark:text-dark-helper">
                    Tekan ⌘B / Ctrl+B
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Tutup sidebar"
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-light-outline hover:bg-light-surface-variant dark:border-dark-outline dark:hover:bg-dark-surface-variant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 space-y-1.5 overflow-y-auto p-3" aria-label="Navigasi utama">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`nb-nav-item flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left text-sm font-bold transition-colors ${
                      active
                        ? 'border-2 border-light-outline bg-light-primary text-light-on-primary nb-shadow-sm dark:border-dark-outline dark:bg-dark-forest dark:text-white'
                        : 'border-2 border-transparent hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
                    }`}
                  >
                    <span
                      className={`nb-nav-chip flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-light-outline text-light-on-surface ${item.chipClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="truncate">{item.sidebarLabel}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t-2 border-light-outline p-3 dark:border-dark-outline">
              <div className="mb-2.5 rounded-[12px] border-2 border-light-outline bg-light-surface-variant p-2.5 dark:border-dark-outline dark:bg-dark-surface-variant">
                <div className="truncate text-xs font-bold">{user.full_name}</div>
                <div className="truncate font-mono text-[11px] text-light-helper dark:text-dark-helper">
                  {user.role} • P4
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-light-outline bg-light-danger-soft py-2 text-xs font-bold text-light-on-danger-soft nb-shadow-sm transition-transform hover:-translate-y-0.5 dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== MAIN CONTENT AREA ==================== */}
      <main className="min-w-0 flex-1 pb-24 lg:pb-12">
        <div key={activeTab} className="nb-view-enter">
          {activeTab === 'overview' && (
            <div className="mx-auto max-w-[1440px] px-3.5 py-5 sm:px-6 lg:px-8 lg:py-7">
              <NotionHeroOverview
                user={user}
                tasks={tasks}
                team={team}
                projects={projects}
                onOpenTrackerFilter={(preset) => {
                  setTrackerPreset(preset || {});
                  setTrackerViewMode('table');
                  setActiveTab('tracker');
                }}
                onSelectTask={(t) => {
                  setSelectedProjectId(t.project_id);
                  setPendingTaskId(t.id);
                }}
                onCreateTaskClick={() => setAutoOpenCreateTask(true)}
                onOpenSidebar={() => setSidebarOpen(true)}
                onStartTour={() => setShowTour(true)}
              />
            </div>
          )}

          {activeTab === 'tracker' && (
            <div className="mx-auto max-w-[1440px] px-3.5 py-4 sm:px-6 lg:px-8 lg:py-6">
              <NotionTrackerView
                key={`${trackerPreset.jenis || ''}-${trackerPreset.assignee || ''}-${trackerPreset.warn || ''}-${trackerViewMode}`}
                user={user}
                tasks={tasks}
                team={team}
                projects={projects}
                initialJenis={trackerPreset.jenis}
                initialAssignee={trackerPreset.assignee}
                initialWarn={trackerPreset.warn}
                initialViewMode={trackerViewMode}
                onSelectTask={(t) => {
                  setSelectedProjectId(t.project_id);
                  setPendingTaskId(t.id);
                }}
                onCreateTaskClick={() => setAutoOpenCreateTask(true)}
                onMoveTaskStatus={handleMoveTaskStatus}
              />
            </div>
          )}

          <Suspense fallback={<div className="py-12 text-center text-xs font-bold text-light-helper dark:text-dark-helper">Memuat modul...</div>}>
          {activeTab === 'docs' && (
            <div className="mx-auto max-w-[1440px] px-3.5 py-4 sm:px-6 lg:px-6 lg:py-6">
              <DocumentsView
                user={user}
                projects={projects}
                documents={documents}
                activity={activity}
                onRefreshAll={refreshAll}
                onNotify={notify}
                onConflict={handleConflict}
                onRequestStepUp={handleRequestStepUp}
              />
            </div>
          )}

          {activeTab === 'activity' && (
            <div className="mx-auto max-w-[960px] px-3.5 py-4 sm:px-6 lg:py-6">
              <ActivityView projects={projects} activity={activity} onRefreshAll={refreshAll} />
            </div>
          )}

          {activeTab === 'admin' && (
            <div className="mx-auto max-w-[1200px] px-3.5 py-4 sm:px-6 lg:py-6">
              <AdminView
                user={user}
                team={team}
                tasksCount={tasks.length}
                docsCount={documents.length}
                onRefreshAll={refreshAll}
                onNotify={notify}
                onRequestStepUp={handleRequestStepUp}
              />
            </div>
          )}
          </Suspense>
        </div>
      </main>

      {/* ==================== FLOATING PILL MOBILE BOTTOM NAV (Exact Stitch — All 5 Tabs Visible!) ==================== */}
      <nav
        aria-label="Navigasi bawah mobile"
        className={`fixed inset-x-3 bottom-3 z-40 grid h-16 items-center rounded-[18px] border-2 border-light-outline bg-light-surface px-2 nb-shadow-md dark:border-dark-outline dark:bg-dark-surface lg:hidden ${
          navItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[12px] py-1.5 transition-colors ${
                active
                  ? 'border border-light-outline bg-light-primary text-accent dark:border-dark-outline dark:bg-dark-forest'
                  : 'text-light-helper dark:text-dark-helper'
              }`}
            >
              <span className="relative">
                <Icon className="h-4 w-4" />
                {item.hasDot && !active && (
                  <span
                    className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full border border-light-outline bg-accent"
                    aria-hidden="true"
                  />
                )}
              </span>
              <span className={`text-[10px] ${active ? 'font-bold text-white' : 'font-semibold'}`}>
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Global In-Place Task Detail & Create Task Drawers (Lazy Loaded) */}
      <Suspense fallback={null}>
        <KanbanBoardView
        drawersOnly
        user={user}
        projects={projects}
        tasks={tasks}
        activity={activity}
        team={team}
        loading={loading}
        selectedProjectId={selectedProjectId}
        onSelectProject={setSelectedProjectId}
        autoOpenCreate={autoOpenCreateTask}
        onConsumeAutoOpenCreate={() => setAutoOpenCreateTask(false)}
        initialActiveTaskId={pendingTaskId}
        onConsumeInitialActiveTask={() => setPendingTaskId(null)}
        onRefreshAll={refreshAll}
        onOpenProjectBoard={setSelectedProjectId}
        onNotify={notify}
        onConflict={handleConflict}
        onRequestStepUp={handleRequestStepUp}
      />
      </Suspense>

      {/* Interactive Guided Product Tour (Mounted in Authenticated Shell!) */}
      {showTour && (
        <Suspense fallback={null}>
          <GuidedTour
            open={showTour}
        onClose={() => setShowTour(false)}
        onComplete={() => notify({ variant: 'success', title: 'Panduan selesai — selamat berkarya!' })}
            onEnsureOverview={() => setActiveTab('overview')}
          />
        </Suspense>
      )}

      <StepUpPinModal
        open={stepUpState.open}
        targetAction={stepUpState.action}
        actionLabel={stepUpState.label}
        onCancel={() => setStepUpState({ open: false, action: null, label: '', callback: null })}
        onVerified={async (token) => {
          const cb = stepUpState.callback;
          setStepUpState({ open: false, action: null, label: '', callback: null });
          if (cb) await cb(token);
        }}
      />

      <ConflictRecoveryModal
        open={conflictState.open}
        entityLabel={conflictState.entityLabel}
        message={conflictState.message}
        latestUpdatedAt={conflictState.latestUpdatedAt}
        onDismiss={() => setConflictState({ open: false, entityLabel: '', message: '' })}
        onReloadLatest={async () => {
          setConflictState({ open: false, entityLabel: '', message: '' });
          await refreshAll();
          notify({ variant: 'info', title: 'Data terbaru berhasil dimuat ulang' });
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
    </div>
  );
}
