import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Home,
  Table2,
  FileText,
  Activity,
  ShieldCheck,
  LogOut,
  SunMoon,
  Plus,
  RefreshCw,
  Sparkles,
  Pin,
  PinOff,
  HelpCircle
} from 'lucide-react';
import {
  callGas,
  clearSession,
  getSessionToken,
  getSessionUser,
  isEnvelopeOk,
  isGuestPreviewSession,
  isSimulationMode,
  onSessionChange,
  setSession,
  startGuestPreviewSession
} from './lib/gasClient';
import {
  clearVaultSession,
  loadVaultSession,
  loadVaultWorkspaceCache,
  saveVaultSession,
  saveVaultWorkspaceCache
} from './lib/pwaSessionVault';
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
import { InspirationBoard } from './components/InspirationBoard';
import { MemberAvatar } from './components/MemberAvatar';
import { ProfileSettingsModal } from './components/ProfileSettingsModal';
import { getMemberProfileCustomization, hydrateTeamProfilesFromServer, useProfileAvatarVersion } from './lib/profileAvatarStore';
import { ConflictRecoveryModal } from './components/ConflictRecoveryModal';
import { ToastContainer } from './components/ToastContainer';
import { BrandLogo } from './components/BrandLogo';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { applyLeaderRevisionRejection, formatDateOnly } from './lib/notionFormulas';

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
  const [vaultReady, setVaultReady] = useState<boolean>(() => Boolean(getSessionToken() && getSessionUser()));
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [trackerViewMode, setTrackerViewMode] = useState<TrackerViewMode>('table');
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('hikmahku_sidebar_pinned_v1') === '1';
    } catch {
      return false;
    }
  });
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const sidebarOpenTimerRef = useRef<number | null>(null);
  const sidebarCloseTimerRef = useRef<number | null>(null);

  const toggleSidebarPin = useCallback(() => {
    setSidebarPinned((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('hikmahku_sidebar_pinned_v1', next ? '1' : '0');
      } catch {
        // Ignore storage error
      }
      if (!next) {
        setSidebarOpen(false);
        setSidebarHovered(false);
      }
      return next;
    });
  }, []);

  const handleSidebarMouseEnter = useCallback(() => {
    if (typeof window !== 'undefined' && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return;
    }
    if (sidebarCloseTimerRef.current) {
      window.clearTimeout(sidebarCloseTimerRef.current);
      sidebarCloseTimerRef.current = null;
    }
    if (sidebarHovered || sidebarPinned) return;
    sidebarOpenTimerRef.current = window.setTimeout(() => {
      setSidebarHovered(true);
    }, 150);
  }, [sidebarHovered, sidebarPinned]);

  const handleSidebarMouseLeave = useCallback(() => {
    if (sidebarOpenTimerRef.current) {
      window.clearTimeout(sidebarOpenTimerRef.current);
      sidebarOpenTimerRef.current = null;
    }
    if (sidebarPinned) return;
    sidebarCloseTimerRef.current = window.setTimeout(() => {
      setSidebarHovered(false);
      setSidebarOpen(false);
    }, 220);
  }, [sidebarPinned]);

  useEffect(() => {
    return () => {
      if (sidebarOpenTimerRef.current) window.clearTimeout(sidebarOpenTimerRef.current);
      if (sidebarCloseTimerRef.current) window.clearTimeout(sidebarCloseTimerRef.current);
    };
  }, []);

  const sidebarExpanded = sidebarPinned || sidebarHovered || sidebarOpen;
  const [showTour, setShowTour] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  useProfileAvatarVersion();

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

  // Global keyboard shortcut (desktop only): Cmd/Ctrl + B toggles sidebar, Escape closes it
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        if (window.innerWidth < 1024) return;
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

  useEffect(() => {
    if (team.length > 0) {
      hydrateTeamProfilesFromServer(team);
    }
  }, [team]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [trackerPreset, setTrackerPreset] = useState<{ jenis?: string; assignee?: string; warn?: string }>({});
  const [autoOpenCreateTask, setAutoOpenCreateTask] = useState(false);
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null);
  const [pendingCommentTaskId, setPendingCommentTaskId] = useState<string | null>(null);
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
      const nextUser = getSessionUser();
      setUser(nextUser);
      if (!getSessionToken()) {
        void clearVaultSession();
      }
    });
  }, []);

  // PWA Device Session Hydration (IndexedDB — zero localStorage for session token)
  useEffect(() => {
    let active = true;
    if (getSessionToken() && getSessionUser()) {
      setVaultReady(true);
      return;
    }
    void (async () => {
      try {
        const [savedSession, savedCache] = await Promise.all([
          loadVaultSession(),
          loadVaultWorkspaceCache()
        ]);
        if (!active) return;
        if (savedCache) {
          if (savedCache.projects?.length) {
            setProjects(savedCache.projects);
            setSelectedProjectId((prev) => prev || savedCache.projects[0]?.id || '');
          }
          if (savedCache.tasks?.length) setTasks(savedCache.tasks);
          if (savedCache.team?.length) setTeam(savedCache.team);
        }
        if (savedSession?.token && savedSession?.user) {
          setSession(savedSession.token, savedSession.user);
          setUser(savedSession.user);
        }
      } finally {
        if (active) setVaultReady(true);
      }
    })();
    return () => {
      active = false;
    };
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
      const finalProjects = nextProjects ?? existing.projects ?? [];
      const finalTasks = accumulatedTasks.length ? accumulatedTasks : existing.tasks ?? [];
      const finalTeam = nextTeam ?? existing.team ?? [];
      window.sessionStorage.setItem(
        'hikmahku_data_cache_v1',
        JSON.stringify({
          projects: finalProjects,
          tasks: finalTasks,
          team: finalTeam
        })
      );
      if (!isGuestPreviewSession()) {
        void saveVaultWorkspaceCache({
          projects: finalProjects,
          tasks: finalTasks,
          team: finalTeam
        });
      }
    } catch {
      // Ignore storage quota
    }
  }, []);

  const refreshActivityOnly = useCallback(async () => {
    if (!getSessionToken()) return;
    const res = await callGas<{ items: ActivityCommentRecord[] }>('activity.list', { limit: 80 });
    if (isEnvelopeOk(res)) {
      setActivity(res.data.items || []);
      activityLoadedRef.current = true;
      setActivityLoaded(true);
    }
  }, []);

  const refreshDocsOnly = useCallback(async () => {
    if (!getSessionToken()) return;
    const res = await callGas<{ items: DocumentRecord[] }>('docs.list', {});
    if (isEnvelopeOk(res)) {
      setDocuments(res.data.items || []);
      docsLoadedRef.current = true;
      setDocsLoaded(true);
    }
  }, []);

  // Lazy load Docs & Activity only when user opens those tabs
  useEffect(() => {
    if (!user || !getSessionToken()) return;
    if (activeTab === 'docs') {
      void refreshDocsOnly();
    }
    if (
      (activeTab === 'activity' || activeTab === 'overview' || activeTab === 'tracker' || activeTab === 'docs' || activeTab === 'inspiration') &&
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
  }, [activeTab, user, docsLoaded, activityLoaded, refreshDocsOnly]);

  useEffect(() => {
    if (!user || !getSessionToken()) return;
    void (async () => {
      const meRes = await callGas<{ user: SessionUser; token?: string; expiresAt?: string }>('auth.me', {});
      if (isEnvelopeOk(meRes) && meRes.data?.user) {
        const nextTok = meRes.data.token || getSessionToken();
        if (nextTok && !isGuestPreviewSession()) {
          setSession(nextTok, meRes.data.user);
          void saveVaultSession(nextTok, meRes.data.user);
        } else {
          setUser(meRes.data.user);
        }
        await refreshAll();
      } else if (meRes.code === 'INTERNAL_ERROR' && getSessionToken()) {
        // Gangguan jaringan sementara / cold start Apps Script: jangan logout, coba muat data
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
    if (!isGuestPreviewSession()) {
      await callGas('auth.logout', {});
    }
    await clearVaultSession();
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
      notify({
        variant: 'success',
        title: targetStatus === 'DONE'
          ? `ACC Leader berhasil — "${task.title}" pindah ke Tugas Sudah Selesai`
          : `Status diperbarui ke ${targetStatus.replace('_', ' ')}`
      });
      await refreshAll();
    } else if (res.code === 'CONFLICT') {
      handleConflict(
        task.title,
        res.message,
        (res.data as { latestRecord?: TaskRecord; latest_updated_at?: string } | null)?.latestRecord?.updated_at || (res.data as { latest_updated_at?: string } | null)?.latest_updated_at
      );
    } else {
      notify({ variant: 'error', title: 'Gagal memindahkan tugas', description: res.message });
    }
  }

  async function handleLeaderRequestRevision(task: TaskRecord) {
    const rev = applyLeaderRevisionRejection(task);
    const res = await callGas<{ item?: TaskRecord; latestRecord?: TaskRecord }>('tasks.update', {
      id: task.id,
      expected_updated_at: task.updated_at,
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: rev.status,
      assignee_email: task.assignee_email,
      due_date: rev.due_date,
      auto_deadline_rule: 'CUSTOM_SLA',
      jenis_tugas: task.jenis_tugas,
      sub_project: task.sub_project || '',
      modul: Boolean(task.modul),
      status_stages: rev.status_stages,
      tanggal_mulai: task.tanggal_mulai || '',
      tanggal_digunakan: task.tanggal_digunakan || '',
      durasi_pengerjaan: task.durasi_pengerjaan,
      durasi_revisi: rev.durasi_revisi,
      mulai_hold: task.mulai_hold || '',
      selesai_hold: task.selesai_hold || '',
      hold_hari_kerja: rev.hold_hari_kerja,
      progress_pct: rev.progress_pct,
      tahap_berikutnya: rev.tahap_berikutnya,
      validasi_status: rev.validasi_status,
      peringatan_deadline: rev.peringatan_deadline,
      gdocs_url: task.gdocs_url || ''
    });
    if (isEnvelopeOk(res)) {
      const updated = res.data?.item;
      if (updated && updated.status !== 'IN_REVIEW') {
        await callGas('tasks.moveStatus', {
          id: task.id,
          status: 'IN_REVIEW',
          expected_updated_at: updated.updated_at || task.updated_at
        });
      }
      notify({
        variant: 'info',
        title: `Revisi diminta (+1 hari kerja) — tetap di In Review`,
        description: rev.due_date ? `Deadline mundur ke ${formatDateOnly(rev.due_date)}` : undefined
      });
      await refreshAll();
    } else if (res.code === 'CONFLICT') {
      handleConflict(
        task.title,
        res.message,
        (res.data as { latestRecord?: TaskRecord } | null)?.latestRecord?.updated_at
      );
    } else {
      notify({ variant: 'error', title: 'Gagal memproses revisi Leader', description: res.message });
    }
  }

  function handleRequestStepUp(action: StepUpAction, label: string, callback: (token: string) => Promise<void>) {
    setStepUpState({ open: true, action, label, callback });
  }

  function handleConflict(entityLabel: string, message: string, latestUpdatedAt?: string) {
    setConflictState({ open: true, entityLabel, message, latestUpdatedAt });
  }

  if (!vaultReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-light-background text-light-on-background dark:bg-dark-background dark:text-dark-on-background">
        <span className="flex h-12 w-12 items-center justify-center rounded-[14px] border-2 border-light-outline bg-white text-blue-700 nb-shadow-sm dark:border-dark-outline">
          <BrandLogo className="h-7 w-7" color="#1D4ED8" />
        </span>
        <div className="text-center">
          <p className="font-display text-sm font-bold">Hikmahku Hub</p>
          <p className="text-xs font-medium text-light-helper dark:text-dark-helper">
            Memulihkan sesi perangkat...
          </p>
        </div>
      </div>
    );
  }

  if (!user || !getSessionToken()) {
    return (
      <>
        <LoginView
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onAuthenticated={(u) => {
            const tok = getSessionToken();
            if (tok) void saveVaultSession(tok, u);
            setUser(u);
            if (!isTourCompleted()) {
              window.setTimeout(() => setShowTour(true), 550);
            }
            notify({
              variant: 'success',
              title: `Selamat datang, ${u.full_name}`,
              description: 'Sesi disimpan di perangkat agar Anda langsung masuk ke dashboard.'
            });
          }}
          onEnterGuestPreview={() => {
            const guest = startGuestPreviewSession();
            setUser(guest);
            setActiveTab('overview');
            notify({
              variant: 'info',
              title: 'Mode Preview Tamu aktif',
              description: 'Menjelajahi fitur Hikmahku Hub dengan data contoh sederhana.'
            });
          }}
        />
        <OfflineIndicator />
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </>
    );
  }

  const isGuestMode = isGuestPreviewSession();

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
      id: 'inspiration',
      label: 'Papan Inspirasi',
      mobileLabel: 'Inspirasi',
      sidebarLabel: 'Papan Inspirasi & Ide',
      icon: Sparkles,
      chipClass: 'bg-[#FDE68A]'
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

  return (
    <div className="flex min-h-screen flex-col bg-light-background text-light-on-background transition-colors duration-300 dark:bg-dark-background dark:text-dark-on-background">
      {/* ==================== DESKTOP SLIM INTEGRATED TOP BAR (Aligned to right of full-height Sidebar) ==================== */}
      <header
        className={`sticky top-0 z-30 hidden h-12 w-full items-center justify-between border-b-2 border-light-outline bg-light-primary pr-4 text-light-on-primary transition-[padding] duration-200 dark:border-dark-outline dark:bg-dark-forest lg:flex ${
          sidebarPinned ? 'lg:pl-[272px]' : 'lg:pl-[84px]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span className="font-display text-sm font-bold tracking-tight text-white">
            {navItems.find((n) => n.id === activeTab)?.label || 'Beranda'}
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarExpanded ? 'Sembunyikan menu navigasi' : 'Buka menu navigasi (⌘B)'}
            aria-expanded={sidebarExpanded}
            title="Buka / Tutup Sidebar (Ctrl+B / ⌘B)"
            className="inline-flex h-6 items-center gap-1 rounded-md border border-white/20 bg-white/10 px-1.5 font-mono text-[10px] font-bold text-accent transition-colors hover:border-accent/80 hover:bg-white/20"
          >
            ⌘B
          </button>

          {isGuestMode ? (
            <span className="inline-flex h-6 items-center gap-1 rounded-full border border-light-outline bg-accent px-2.5 text-[10px] font-bold text-on-accent">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Preview Tamu
            </span>
          ) : (
            isSimulationMode() && (
              <span className="inline-flex h-6 items-center rounded-full border border-light-outline bg-chip-aktivitas px-2 text-[10px] font-bold text-light-on-surface">
                Simulasi Lokal
              </span>
            )
          )}
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton
            variant="header-dark"
            onInstalledToast={(msg) => notify({ variant: 'success', title: msg })}
          />

          {activeTab === 'overview' && (
            <button
              type="button"
              onClick={() => setShowTour(true)}
              aria-label="Panduan Fitur Interaktif"
              title="Putar Ulang Panduan Dashboard"
              className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-white/20 bg-white/10 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <HelpCircle className="h-3.5 w-3.5 text-accent" />
              <span>Panduan</span>
            </button>
          )}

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
            aria-label="Ubah tema terang atau gelap"
            title={theme === 'light' ? 'Beralih ke Mode Gelap' : 'Beralih ke Mode Terang'}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-white/20 bg-white/10 text-accent transition-colors hover:bg-white/20"
          >
            <SunMoon className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ==================== UNIFIED MOBILE & TABLET TOP BAR (lg:hidden, Exact Dokumen & Aktivitas Style) ==================== */}
      <header className="sticky top-0 z-30 grid h-14 w-full grid-cols-[1fr_auto_1fr] items-center border-b-2 border-light-outline bg-light-surface px-4 dark:border-dark-outline dark:bg-dark-surface lg:hidden">
        <div className="flex items-center">
          <PWAInstallButton
            variant="header-light"
            onInstalledToast={(msg) => notify({ variant: 'success', title: msg })}
          />
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className="flex items-center gap-2 justify-self-center"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[8px] border-2 border-light-outline bg-white text-blue-700 nb-shadow-sm dark:border-dark-outline">
            <BrandLogo className="h-5 w-5" color="#1D4ED8" />
          </span>
          <span className="font-display text-base font-bold tracking-tight">Hikmahku Hub</span>
        </button>

        <div className="flex items-center justify-end gap-1.5">
          {activeTab === 'overview' && (
            <button
              type="button"
              onClick={() => setShowTour(true)}
              aria-label="Panduan Fitur Interaktif"
              title="Panduan Dashboard"
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface-variant text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => handleToggleTheme(e)}
            aria-label="Ubah tema terang atau gelap"
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface-variant text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
          >
            <SunMoon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            aria-label="Kustomisasi profil dan foto"
            title="Kustomisasi profil & foto"
            className="rounded-full transition-transform active:scale-95"
          >
            <MemberAvatar name={user.full_name} email={user.email} size="md" className="h-9 w-9 border-2" />
          </button>
        </div>
      </header>

      {/* ==================== GUEST PREVIEW MODE BANNER ==================== */}
      {isGuestMode && (
        <div
          role="status"
          className="border-b-2 border-light-outline bg-light-accent-soft px-4 py-2 text-light-on-surface dark:border-dark-outline dark:bg-dark-accent-soft dark:text-dark-on-surface"
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-light-outline bg-light-primary px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent dark:bg-dark-forest">
                <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                Mode Preview Tamu
              </span>
              <span className="leading-snug">
                Menjelajahi aplikasi dengan data contoh sederhana (khusus sesi preview).
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="nb-press inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-light-surface px-3 py-1 text-xs font-bold text-light-on-surface nb-shadow-sm hover:bg-white dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keluar ke Login</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== DESKTOP FULL-HEIGHT INTEGRATED SIDEBAR (Logo Terintegrasi di Dalam Sidebar) ==================== */}
      <aside
        onMouseEnter={handleSidebarMouseEnter}
        onMouseLeave={handleSidebarMouseLeave}
        aria-label="Sidebar navigasi Hikmahku Hub"
        className={`nb-sidebar-rail fixed bottom-0 left-0 top-0 z-40 hidden flex-col overflow-hidden border-r-2 border-light-outline bg-light-surface text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface lg:flex ${
          sidebarExpanded ? 'w-64' : 'w-[68px]'
        } ${sidebarExpanded && !sidebarPinned ? 'nb-shadow-md' : ''}`}
      >
        <div
          className={`flex h-12 shrink-0 items-center border-b-2 border-light-outline bg-light-primary px-3 text-light-on-primary dark:border-dark-outline dark:bg-dark-forest ${
            sidebarExpanded ? 'justify-between' : 'justify-center'
          }`}
        >
          {sidebarExpanded ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="group flex min-w-0 items-center gap-2.5 text-left"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-light-outline bg-white text-blue-700 transition-transform group-hover:scale-105">
                  <BrandLogo className="h-4 w-4" color="#1D4ED8" />
                </span>
                <span className="nb-sidebar-label truncate font-display text-sm font-bold tracking-tight text-white">
                  Hikmahku Hub
                </span>
              </button>
              <button
                type="button"
                onClick={toggleSidebarPin}
                aria-label={sidebarPinned ? 'Lepas kunci sidebar (auto-minimize)' : 'Kunci sidebar agar tetap terbuka'}
                title={sidebarPinned ? 'Lepas Pin (Auto-minimize saat kursor keluar)' : 'Pin Sidebar (Tetap terbuka)'}
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 transition-colors ${
                  sidebarPinned
                    ? 'bg-accent text-on-accent'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {sidebarPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              title="Hikmahku Hub — Arahkan kursor atau tekan ⌘B"
              aria-label="Hikmahku Hub — Buka menu navigasi"
              className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-light-outline bg-white text-blue-700 transition-transform hover:scale-105"
            >
              <BrandLogo className="h-5 w-5" color="#1D4ED8" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto p-2.5" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={!sidebarExpanded ? item.sidebarLabel : undefined}
                aria-label={item.sidebarLabel}
                onClick={() => {
                  setActiveTab(item.id);
                  if (!sidebarPinned) {
                    setSidebarOpen(false);
                    setSidebarHovered(false);
                  }
                }}
                className={`nb-nav-item flex w-full items-center rounded-[12px] py-2 text-left text-sm font-bold transition-colors ${
                  sidebarExpanded ? 'gap-3 px-2.5' : 'justify-center px-0'
                } ${
                  active
                    ? 'border-2 border-light-outline bg-light-primary text-light-on-primary nb-shadow-sm dark:border-dark-outline dark:bg-dark-forest dark:text-white'
                    : 'border-2 border-transparent hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant'
                }`}
              >
                <span
                  className={`nb-nav-chip flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-light-outline text-light-on-surface ${item.chipClass}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                {sidebarExpanded && (
                  <span className="nb-sidebar-label truncate whitespace-nowrap">{item.sidebarLabel}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t-2 border-light-outline p-2.5 dark:border-dark-outline">
          {sidebarExpanded ? (
            <>
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                title="Klik untuk kustomisasi foto & profil"
                className="mb-2.5 flex w-full items-center gap-2.5 rounded-[12px] border-2 border-light-outline bg-light-surface-variant p-2 text-left transition-colors hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface-variant dark:hover:bg-dark-accent-soft"
              >
                <MemberAvatar name={user.full_name} email={user.email} size="lg" className="h-9 w-9 border-2" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold">{user.full_name}</div>
                  <div className="truncate font-mono text-[10px] text-light-helper dark:text-dark-helper">
                    {getMemberProfileCustomization(user.full_name, user.email)?.tagline ||
                      (isGuestMode ? 'PREVIEW TAMU • Ubah Profil' : `${user.role} • Ubah Profil`)}
                  </div>
                </div>
              </button>
              <PWAInstallButton
                variant="sidebar"
                onInstalledToast={(msg) => notify({ variant: 'success', title: msg })}
              />
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="nb-press flex w-full items-center justify-center gap-2 rounded-full border-2 border-light-outline bg-light-danger-soft py-2 text-xs font-bold text-light-on-danger-soft nb-shadow-sm dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{isGuestMode ? 'Keluar Preview' : 'Keluar'}</span>
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                title={`${user.full_name} — Klik untuk ubah foto & profil`}
                aria-label="Ubah profil dan foto"
                className="rounded-full transition-transform hover:scale-105"
              >
                <MemberAvatar name={user.full_name} email={user.email} size="md" className="h-9 w-9 border-2" />
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                title={isGuestMode ? 'Keluar Preview' : 'Keluar'}
                aria-label={isGuestMode ? 'Keluar Preview' : 'Keluar'}
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-light-outline bg-light-danger-soft text-light-on-danger-soft hover:opacity-90 dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ==================== MAIN CONTENT AREA ==================== */}
      <main className={`min-w-0 flex-1 pb-24 transition-[padding] duration-200 lg:pb-12 ${sidebarPinned ? 'lg:pl-64' : 'lg:pl-[68px]'}`}>
        <div key={activeTab} className="nb-view-enter">
          {activeTab === 'overview' && (
            <div className="mx-auto max-w-[1440px] px-3.5 py-5 sm:px-6 lg:px-8 lg:py-7">
              <NotionHeroOverview
                user={user}
                tasks={tasks}
                team={team}
                projects={projects}
                activity={activity}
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
                onRefreshActivity={refreshActivityOnly}
                onNotify={notify}
                onMoveTaskStatus={handleMoveTaskStatus}
                onLeaderRequestRevision={handleLeaderRequestRevision}
                onOpenSidebar={() => setSidebarOpen(true)}
                onOpenInspiration={() => setActiveTab('inspiration')}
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
                onOpenTaskComments={(t) => {
                  setSelectedProjectId(t.project_id);
                  setPendingCommentTaskId(t.id);
                }}
                onCreateTaskClick={() => setAutoOpenCreateTask(true)}
                onMoveTaskStatus={handleMoveTaskStatus}
                onLeaderRequestRevision={handleLeaderRequestRevision}
              />
            </div>
          )}

          {activeTab === 'inspiration' && (
            <div className="mx-auto max-w-[1320px] px-3.5 py-4 sm:px-6 lg:px-8 lg:py-6">
              <InspirationBoard
                user={user}
                activity={activity}
                defaultProjectId={projects[0]?.id}
                onRefreshActivity={refreshActivityOnly}
                onNotify={notify}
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
              <ActivityView projects={projects} tasks={tasks} documents={documents} activity={activity} onRefreshAll={refreshAll} />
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

      {/* ==================== MOBILE THUMB-ZONE QUICK ADD FAB (lg:hidden) ==================== */}
      {(activeTab === 'overview' || activeTab === 'tracker') && (
        <button
          type="button"
          onClick={() => setAutoOpenCreateTask(true)}
          aria-label="Tambah tugas baru"
          title="Tambah tugas baru"
          className="nb-press fixed bottom-[86px] right-4 z-30 inline-flex h-13 w-13 items-center justify-center rounded-full border-2 border-light-outline bg-accent p-3.5 text-on-accent nb-shadow-md dark:border-dark-outline lg:hidden"
        >
          <Plus className="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
        </button>
      )}

      {/* ==================== FLOATING PILL MOBILE BOTTOM NAV (Exact Stitch — All 5 Tabs Visible!) ==================== */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-3 bottom-3 z-40 grid h-16 grid-cols-5 items-center rounded-[18px] border-2 border-light-outline bg-light-surface px-1.5 nb-shadow-md dark:border-dark-outline dark:bg-dark-surface lg:hidden"
      >
        {(navItems.length > 5 ? navItems.filter((i) => i.id !== 'inspiration') : navItems).map((item) => {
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
        documents={documents}
        onForceRefreshDocs={refreshDocsOnly}
        activity={activity}
        team={team}
        loading={loading}
        selectedProjectId={selectedProjectId}
        onSelectProject={setSelectedProjectId}
        autoOpenCreate={autoOpenCreateTask}
        onConsumeAutoOpenCreate={() => setAutoOpenCreateTask(false)}
        initialActiveTaskId={pendingTaskId}
        onConsumeInitialActiveTask={() => setPendingTaskId(null)}
        initialCommentTaskId={pendingCommentTaskId}
        onConsumeInitialCommentTask={() => setPendingCommentTaskId(null)}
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

      <ProfileSettingsModal
        open={profileModalOpen}
        user={user}
        onClose={() => setProfileModalOpen(false)}
        onSaved={(msg) => notify({ variant: 'success', title: msg })}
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

      <OfflineIndicator />
      <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
    </div>
  );
}
