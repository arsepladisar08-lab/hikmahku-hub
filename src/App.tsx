import React, { useCallback, useEffect, useState } from 'react';
import {
  Layers,
  LayoutDashboard,
  Kanban,
  FileText,
  History,
  Settings,
  LogOut,
  Sun,
  Moon,
  RefreshCw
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
  ToastItem
} from './types/contract';
import { LoginView } from './components/LoginView';
import { OverviewView, KanbanBoardView } from './components/OverviewAndKanban';
import { DocumentsView, ActivityView, AdminView } from './components/DocsActivityAdmin';
import { StepUpPinModal } from './components/StepUpPinModal';
import { ConflictRecoveryModal } from './components/ConflictRecoveryModal';
import { ToastContainer } from './components/ToastContainer';

export default function App() {
  const allNavItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }> = [
  { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'kanban', label: 'Kanban', icon: Kanban },
  { id: 'docs', label: 'Dokumen', icon: FileText },
  { id: 'activity', label: 'Aktivitas', icon: History },
  { id: 'admin', label: 'Admin', icon: Settings, adminOnly: true }
  ];
  const navItems = allNavItems.filter((item) => !item.adminOnly || user.role === 'ADMIN');
  const [user, setUser] = useState<SessionUser | null>(() => getSessionUser());
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [activity, setActivity] = useState<ActivityCommentRecord[]>([]);
  const [team, setTeam] = useState<AllowlistMember[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');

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

  const refreshAll = useCallback(async () => {
    if (!getSessionToken()) return;
    setLoading(true);
    const [pRes, tRes, dRes, aRes, uRes] = await Promise.all([
      callGas<{ items: ProjectRecord[] }>('projects.list', {}),
      callGas<{ items: TaskRecord[] }>('tasks.list', {}),
      callGas<{ items: DocumentRecord[] }>('docs.list', {}),
      callGas<{ items: ActivityCommentRecord[] }>('activity.list', { limit: 100 }),
      callGas<{ items: AllowlistMember[] }>('team.list', {})
    ]);
    setLoading(false);

    if (isEnvelopeOk(pRes)) {
      setProjects(pRes.data.items || []);
      setSelectedProjectId((prev) => prev || pRes.data.items?.[0]?.id || '');
    }
    if (isEnvelopeOk(tRes)) setTasks(tRes.data.items || []);
    if (isEnvelopeOk(dRes)) setDocuments(dRes.data.items || []);
    if (isEnvelopeOk(aRes)) setActivity(aRes.data.items || []);
    if (isEnvelopeOk(uRes)) setTeam(uRes.data.items || []);
  }, []);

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

  async function handleLogout() {
    await callGas('auth.logout', {});
    clearSession();
    setUser(null);
    setProjects([]);
    setTasks([]);
    setDocuments([]);
    setActivity([]);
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
            notify({ variant: 'success', title: `Selamat datang, ${u.full_name}` });
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </>
    );
  }

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }> = [
    { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'kanban', label: 'Kanban', icon: Kanban },
    { id: 'docs', label: 'Dokumen', icon: FileText },
    { id: 'activity', label: 'Aktivitas', icon: History },
    { id: 'admin', label: 'Admin', icon: Settings, adminOnly: true }
  ].filter((item) => !item.adminOnly || user.role === 'ADMIN');

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)' }}>
      {/* Desktop Fixed Sidebar */}
      <aside
        className="hidden w-60 shrink-0 flex-col border-r lg:flex"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex h-[52px] items-center gap-2.5 border-b px-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div
            className="flex h-7 w-7 items-center justify-center rounded-[6px]"
            style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight">Hikmahku Hub</p>
            <p className="text-[10px]" style={{ color: 'var(--text-helper)' }}>
              Internal Workspace P4
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-2.5" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex min-h-[40px] w-full items-center gap-2.5 rounded-[6px] px-3 text-sm font-medium transition-colors"
                style={
                  active
                    ? { backgroundColor: 'var(--bg-interactive)', color: 'var(--accent-solid)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t p-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="mb-2.5 min-w-0">
            <p className="truncate text-xs font-semibold">{user.full_name}</p>
            <p className="truncate font-mono text-[11px]" style={{ color: 'var(--text-helper)' }}>
              {user.role} • {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[6px] border text-xs font-medium hover:bg-[var(--bg-interactive)]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-20 flex h-[52px] items-center justify-between gap-3 border-b px-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <span className="font-bold lg:hidden">Hikmahku Hub</span>
            {isSimulationMode() && (
              <span
                className="rounded-[4px] px-2 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: 'var(--warning-soft-bg)', color: 'var(--warning-soft-text)' }}
              >
                Simulasi Lokal
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void refreshAll()}
              aria-label="Muat ulang data workspace"
              className="flex h-10 w-10 items-center justify-center rounded-[6px] hover:bg-[var(--bg-interactive)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label="Ubah tema terang atau gelap"
              className="flex h-10 w-10 items-center justify-center rounded-[6px] hover:bg-[var(--bg-interactive)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Keluar dari workspace"
              className="flex h-10 w-10 items-center justify-center rounded-[6px] hover:bg-[var(--bg-interactive)] lg:hidden"
              style={{ color: 'var(--text-secondary)' }}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 lg:p-6 lg:pb-6">
          {activeTab === 'overview' && (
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
                setActiveTab('kanban');
              }}
              onNotify={notify}
              onConflict={handleConflict}
              onRequestStepUp={handleRequestStepUp}
            />
          )}

          {activeTab === 'kanban' && (
            <KanbanBoardView
              user={user}
              projects={projects}
              tasks={tasks}
              activity={activity}
              team={team}
              loading={loading}
              selectedProjectId={selectedProjectId}
              onSelectProject={setSelectedProjectId}
              onRefreshAll={refreshAll}
              onOpenProjectBoard={setSelectedProjectId}
              onNotify={notify}
              onConflict={handleConflict}
              onRequestStepUp={handleRequestStepUp}
            />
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
        </main>
      </div>

      {/* Mobile Bottom Navigation (lg:hidden, Gate W-11) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t px-1 py-1 lg:hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className="flex min-h-[44px] min-w-[52px] flex-col items-center justify-center gap-0.5 rounded-[6px] px-2 text-[10px] font-medium"
              style={{ color: active ? 'var(--accent-solid)' : 'var(--text-helper)' }}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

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
