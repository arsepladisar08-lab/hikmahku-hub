import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Layers,
  LayoutDashboard,
  Table2,
  Plus,
  FileText,
  History,
  Settings,
  LogOut,
  Sun,
  Moon,
  RefreshCw,
  Film,
  PanelLeftOpen,
  PanelLeftClose,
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
import { OverviewView, KanbanBoardView } from './components/OverviewAndKanban';
import { NotionHeroOverview, NotionTrackerView } from './components/NotionTrackerView';
import { DocumentsView, ActivityView, AdminView } from './components/DocsActivityAdmin';
import { StepUpPinModal } from './components/StepUpPinModal';
import { ConflictRecoveryModal } from './components/ConflictRecoveryModal';
import { ToastContainer } from './components/ToastContainer';
import { BrandLogo } from './components/BrandLogo';
import { GuidedTour } from './components/GuidedTour';
import { isTourCompleted } from './lib/tourConfig';

export default function App() {
  const [user, setUser] = useState<SessionUser | null>(() => getSessionUser());
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [trackerViewMode, setTrackerViewMode] = useState<TrackerViewMode>('table');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showTour, setShowTour] = useState(false);

  const handleToggleTheme = useCallback((e?: React.MouseEvent<HTMLButtonElement>) => {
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
      const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

      const transition = docAny.startViewTransition(() => {
        document.documentElement.setAttribute('data-theme', nextTheme);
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
    setTheme(nextTheme);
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
  const [syncingMore, setSyncingMore] = useState(false);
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
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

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
      activityLoadedRef.current ? callGas<{ items: ActivityCommentRecord[] }>('activity.list', { limit: 60 }) : Promise.resolve(null)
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
        setSyncingMore(true);
        let offset = accumulatedTasks.length;
        let more = true;
        while (more && getSessionToken()) {
          const nextPage = await callGas<{ items: TaskRecord[]; hasMore?: boolean }>('tasks.list', { limit: 80, offset });
          if (isEnvelopeOk(nextPage) && nextPage.data.items?.length) {
            accumulatedTasks = [...accumulatedTasks, ...nextPage.data.items];
            setTasks(accumulatedTasks);
            offset += nextPage.data.items.length;
            more = Boolean(nextPage.data.hasMore);
          } else {
            more = false;
          }
        }
        setSyncingMore(false);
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
    if ((activeTab === 'activity' || activeTab === 'overview' || activeTab === 'tracker' || activeTab === 'docs') && !activityLoaded) {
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
      handleConflict(task.title, res.message, (res.data as { latest_updated_at?: string } | null)?.latest_updated_at);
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
          onAuthenticated={(u) => {
            setUser(u);
            if (!isTourCompleted()) {
              window.setTimeout(() => setShowTour(true), 450);
            }
            notify({ variant: 'success', title: `Selamat datang, ${u.full_name}` });
          }}
        />
        <GuidedTour
        open={showTour}
        onClose={() => setShowTour(false)}
        onComplete={() => notify({ variant: 'success', title: 'Panduan selesai — selamat berkarya!' })}
        onEnsureOverview={() => setActiveTab('overview')}
      />

      <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </>
    );
  }

  const allNavItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    chipBg: string;
    adminOnly?: boolean;
  }> = [
    { id: 'overview', label: 'Beranda', icon: LayoutDashboard, chipBg: '#D4F33D' },
    { id: 'tracker', label: 'Task Tracker', icon: Table2, chipBg: '#BAE6FD' },
    { id: 'docs', label: 'Dokumen', icon: FileText, chipBg: '#E9D5FF' },
    { id: 'activity', label: 'Aktivitas', icon: History, chipBg: '#FDE68A' },
    { id: 'admin', label: 'Admin', icon: Settings, chipBg: '#BBF7D0', adminOnly: true }
  ];
  const navItems = allNavItems.filter((item) => !item.adminOnly || user.role === 'ADMIN');

  return (
    <div className="flex min-h-screen flex-col" style={{ backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)' }}>
      {/* Top Slim Deep Forest Status Bar */}
      <div
        className="sticky top-0 z-30 flex min-h-[44px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs"
        style={{ backgroundColor: 'var(--forest-solid)', color: '#F4F7F3' }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            data-tour="sidebar-nav"
            aria-label={sidebarOpen ? 'Sembunyikan sidebar navigasi' : 'Tampilkan sidebar navigasi'}
            aria-expanded={sidebarOpen}
            title="Tampilkan / Sembunyikan Sidebar (Ctrl+B / ⌘B)"
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-2.5 text-[11px] font-bold text-white transition-all hover:bg-white/20 active:scale-95"
          >
            {sidebarOpen ? <PanelLeftClose className="h-3.5 w-3.5 text-[#D4F33D]" /> : <PanelLeftOpen className="h-3.5 w-3.5 text-[#D4F33D]" />}
            <span className="hidden sm:inline">Menu</span>
            <kbd
              className="hidden rounded-[4px] px-1.5 py-0.5 font-mono text-[9px] font-extrabold sm:inline-block"
              style={{ backgroundColor: 'rgba(212,243,61,0.2)', color: '#D4F33D', border: '1px solid rgba(212,243,61,0.45)' }}
            >
              ⌘B
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="inline-flex items-center gap-2 rounded-full px-2 py-0.5 text-xs font-extrabold text-white transition-opacity hover:opacity-90"
          >
            <span
              className="flex h-6 w-6 items-center justify-center rounded-[7px] border"
              style={{ backgroundColor: '#FFFFFF', borderColor: '#0E2A1E', color: '#1D4ED8' }}
            >
              <BrandLogo className="h-4 w-4" color="#1D4ED8" />
            </span>
            <span className="hidden tracking-tight sm:inline">Hikmahku Hub</span>
          </button>
          <span
            className="hidden items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider md:inline-flex"
            style={{ backgroundColor: 'rgba(212,243,61,0.14)', color: '#D4F33D', border: '1px solid rgba(212,243,61,0.45)' }}
          >
            <Film className="h-3 w-3" />
            {tasks.length} Tugas
          </span>
          {isSimulationMode() && (
            <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-slate-900">
              Simulasi Lokal
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-tour="tracker-cta"
            onClick={() => {
              setTrackerPreset({});
              setTrackerViewMode('table');
              setActiveTab('tracker');
            }}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 text-[11px] font-extrabold text-white transition-colors hover:bg-white/20"
            style={activeTab === 'tracker' ? { borderColor: '#D4F33D', color: '#D4F33D' } : undefined}
          >
            <Table2 className="h-3.5 w-3.5 text-[#D4F33D]" />
            Task Tracker
          </button>
          <button
            type="button"
            data-tour="add-task-cta"
            onClick={() => setAutoOpenCreateTask(true)}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-full px-3 text-[11px] font-extrabold"
            style={{ backgroundColor: '#D4F33D', color: '#0E2A1E' }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Tambah Tugas</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTour(true)}
            aria-label="Putar ulang Panduan Fitur interaktif"
            title="Panduan Fitur"
            className="inline-flex h-8 items-center gap-1 rounded-full border border-white/25 px-2.5 text-[11px] font-bold text-[#D4F33D] transition-colors hover:bg-white/10"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Panduan</span>
          </button>
          <button
            type="button"
            onClick={() => void refreshAll()}
            aria-label="Muat ulang data workspace"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 text-white hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => handleToggleTheme(e)}
            data-tour="theme-toggle"
            aria-label="Ubah tema terang atau gelap"
            title={theme === 'light' ? 'Beralih ke Mode Gelap' : 'Beralih ke Mode Terang'}
            className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-white/25 text-white transition-colors hover:bg-white/15 active:scale-95"
          >
            <Sun
              className={`nb-theme-icon absolute h-3.5 w-3.5 text-[#D4F33D] ${
                theme === 'dark' ? 'rotate-0 scale-100 opacity-100' : 'rotate-90 scale-0 opacity-0'
              }`}
            />
            <Moon
              className={`nb-theme-icon absolute h-3.5 w-3.5 text-white ${
                theme === 'light' ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0'
              }`}
            />
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            aria-label="Keluar dari workspace"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 text-white hover:bg-white/10 lg:hidden"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-1">
        {/* Premium Default-Hidden Slide-In Sidebar (Toggle via Menu button or Cmd/Ctrl+B) */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 flex" role="dialog" aria-modal="true" aria-label="Sidebar navigasi Hikmahku Hub">
            <div
              className="nb-drawer-backdrop fixed inset-0 bg-slate-950/35 backdrop-blur-[2px]"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
            <aside
              className="nb-sidebar-panel relative z-10 flex h-full w-64 shrink-0 flex-col border-r-2 shadow-md"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex h-14 items-center justify-between gap-2 border-b px-4" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
                    style={{ backgroundColor: 'var(--forest-solid)', color: '#D4F33D' }}
                  >
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-base font-extrabold leading-tight">Hikmahku Hub</p>
                    <p className="text-[10px]" style={{ color: 'var(--text-helper)' }}>
                      Tekan ⌘B / Ctrl+B
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Tutup sidebar"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] hover:bg-[var(--bg-interactive)]"
                  style={{ color: 'var(--text-helper)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

          <nav className="flex-1 space-y-1.5 p-3" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
                  className="nb-nav-item flex min-h-[42px] w-full items-center gap-2.5 rounded-[12px] px-2.5 text-sm font-bold"
                  style={
                    active
                      ? { backgroundColor: 'var(--forest-solid)', color: '#FFFFFF' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <span
                    className="nb-nav-chip flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px]"
                    style={{ backgroundColor: item.chipBg, color: '#0E2A1E', border: '1.5px solid #0E2A1E' }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="border-t p-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="mb-2.5 min-w-0">
              <p className="truncate text-xs font-extrabold">{user.full_name}</p>
              <p className="truncate font-mono text-[11px]" style={{ color: 'var(--text-helper)' }}>
                {user.role} • {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full border-2 text-xs font-bold hover:bg-[var(--bg-interactive)]"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <main className="min-w-0 flex-1 p-4 pb-24 lg:p-7 lg:pb-8">
          <div key={activeTab} className="nb-view-enter">
            {activeTab === 'overview' && (
              <div className="mx-auto max-w-6xl space-y-8">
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
                <OverviewView
                  user={user}
                  projects={projects}
                  tasks={tasks}
                  activity={activity}
                  team={team}
                  loading={loading}
                  onRefreshAll={refreshAll}
                  onOpenProjectBoard={(pid) => {
                    setSelectedProjectId(pid);
                    const matched = projects.find((p) => p.id === pid);
                    const jenisGuess = matched?.name.includes('Animasi')
                      ? 'Animasi'
                      : matched?.name.includes('Footage')
                        ? 'Footage'
                        : matched?.name.includes('Gambar')
                          ? 'Gambar'
                          : matched?.name.includes('Simulasi')
                            ? 'Simulasi Interaktif'
                            : '';
                    setTrackerPreset(jenisGuess ? { jenis: jenisGuess } : {});
                    setActiveTab('tracker');
                  }}
                  onNotify={notify}
                  onConflict={handleConflict}
                  onRequestStepUp={handleRequestStepUp}
                />
              </div>
            )}

            {activeTab === 'tracker' && (
              <div className="mx-auto max-w-6xl">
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

            {activeTab === 'docs' && (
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
            )}

            {activeTab === 'activity' && (
              <ActivityView projects={projects} activity={activity} onRefreshAll={refreshAll} />
            )}

            {activeTab === 'admin' && (
              <AdminView
                user={user}
                team={team}
                onRefreshAll={refreshAll}
                onNotify={notify}
                onRequestStepUp={handleRequestStepUp}
              />
            )}
          </div>
        </main>
      </div>

      {/* Floating Rounded Pill Mobile Bottom Dock with Elevated Center FAB (lg:hidden) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed bottom-3 left-3 right-3 z-30 mx-auto flex max-w-md items-center justify-around rounded-[24px] border-2 px-2 py-1.5 shadow-md lg:hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {navItems.slice(0, 2).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className="flex min-h-[44px] min-w-[62px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-2.5 text-[10px] font-extrabold transition-colors"
              style={
                active
                  ? { backgroundColor: '#D4F33D', color: '#0E2A1E', border: '1.5px solid #0E2A1E' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label === 'Task Tracker' ? 'Tracker' : item.label}</span>
            </button>
          );
        })}

        {/* Elevated Center Circular Acid-Lime FAB (+ Tambah Tugas) */}
        <button
          type="button"
          onClick={() => setAutoOpenCreateTask(true)}
          aria-label="Tambah tugas baru"
          className="flex -mt-6 flex-col items-center justify-center gap-0.5"
        >
          <span
            className="flex h-12 w-12 items-center justify-center rounded-full border-2 shadow-sm transition-transform active:scale-95"
            style={{
              backgroundColor: '#D4F33D',
              borderColor: '#0E2A1E',
              color: '#0E2A1E'
            }}
          >
            <Plus className="h-6 w-6 stroke-[2.5]" />
          </span>
          <span className="text-[10px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
            Tambah
          </span>
        </button>

        {navItems.slice(2, 4).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className="flex min-h-[44px] min-w-[62px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-2.5 text-[10px] font-extrabold transition-colors"
              style={
                active
                  ? { backgroundColor: '#D4F33D', color: '#0E2A1E', border: '1.5px solid #0E2A1E' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Global In-Place Task Detail & Create Task Drawers (Never Jumps Tabs!) */}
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
