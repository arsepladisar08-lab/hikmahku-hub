import React, { useMemo, useState } from 'react';
import {
  FolderKanban,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Search,
  Download,
  Paperclip,
  MessageSquare,
  ArrowRight,
  Trash2,
  Loader2,
  Send,
  Edit3
} from 'lucide-react';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
import {
  ENUMS,
  TASK_STATUS_LABELS,
  type ActivityCommentRecord,
  type AllowlistMember,
  type ProjectRecord,
  type SessionUser,
  type StepUpAction,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus,
  type ToastItem
} from '../types/contract';
import { SlideOverDrawer } from './SlideOverDrawer';
import { PrivateFileUploader } from './PrivateFileUploader';

interface SharedWorkspaceProps {
  user: SessionUser;
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  activity: ActivityCommentRecord[];
  team: AllowlistMember[];
  loading: boolean;
  onRefreshAll: () => Promise<void>;
  onOpenProjectBoard: (projectId: string) => void;
  onNotify: (toast: Omit<ToastItem, 'id'>) => void;
  onConflict: (entityLabel: string, message: string, latestUpdatedAt?: string) => void;
  onRequestStepUp: (action: StepUpAction, label: string, onConfirmed: (stepUpToken: string) => Promise<void>) => void;
}

export function priorityBadgeStyle(priority: TaskPriority): React.CSSProperties {
  if (priority === 'URGENT') return { backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' };
  if (priority === 'HIGH') return { backgroundColor: 'var(--warning-soft-bg)', color: 'var(--warning-soft-text)' };
  if (priority === 'MEDIUM') return { backgroundColor: 'var(--bg-interactive)', color: 'var(--text-primary)' };
  return { backgroundColor: 'var(--bg-base)', color: 'var(--text-helper)' };
}

export function isTaskOverdue(task: TaskRecord): boolean {
  if (!task.due_date || task.status === 'DONE') return false;
  const today = new Date().toISOString().slice(0, 10);
  return task.due_date < today;
}

/* ============================================================================
 * 1. OVERVIEW VIEW (/) — 4 Live Bento KPI + Projects Table/Cards + My Tasks + Activity
 * ============================================================================ */

export const OverviewView: React.FC<SharedWorkspaceProps> = ({
  user,
  projects,
  tasks,
  activity,
  team,
  loading,
  onRefreshAll,
  onOpenProjectBoard,
  onNotify,
  onConflict,
  onRequestStepUp
}) => {
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formLead, setFormLead] = useState(user.email);
  const [formEnd, setFormEnd] = useState('');
  const [formStatus, setFormStatus] = useState<ProjectRecord['status']>('ACTIVE');

  const canManageProject = user.role === 'LEAD' || user.role === 'ADMIN';
  const canDeleteProject = user.role === 'ADMIN';

  const kpis = useMemo(() => {
    const activeProjects = projects.filter((p) => p.status === 'ACTIVE').length;
    const inProgressTasks = tasks.filter((t) => t.status !== 'DONE').length;
    const overdueTasks = tasks.filter((t) => isTaskOverdue(t)).length;
    const doneTasks = tasks.filter((t) => t.status === 'DONE').length;
    return { activeProjects, inProgressTasks, overdueTasks, doneTasks };
  }, [projects, tasks]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => (p.project_code + ' ' + p.name + ' ' + p.lead_email).toLowerCase().includes(q));
  }, [projects, search]);

  const myTasks = useMemo(
    () => tasks.filter((t) => t.assignee_email.toLowerCase() === user.email.toLowerCase() && t.status !== 'DONE').slice(0, 6),
    [tasks, user.email]
  );

  function openCreateProject() {
    setEditingProject(null);
    setFormCode('');
    setFormName('');
    setFormDesc('');
    setFormLead(user.email);
    setFormEnd('');
    setFormStatus('ACTIVE');
    setDrawerOpen(true);
  }

  function openEditProject(p: ProjectRecord) {
    setEditingProject(p);
    setFormCode(p.project_code);
    setFormName(p.name);
    setFormDesc(p.description);
    setFormLead(p.lead_email);
    setFormEnd(p.target_end_date);
    setFormStatus(p.status);
    setDrawerOpen(true);
  }

  async function handleSaveProject(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = editingProject
      ? await callGas<{ item?: ProjectRecord; latestRecord?: ProjectRecord }>('projects.update', {
          id: editingProject.id,
          expected_updated_at: editingProject.updated_at,
          name: formName,
          description: formDesc,
          lead_email: formLead,
          status: formStatus,
          target_end_date: formEnd
        })
      : await callGas<{ item?: ProjectRecord }>('projects.create', {
          project_code: formCode.toUpperCase(),
          name: formName,
          description: formDesc,
          lead_email: formLead,
          status: formStatus,
          target_end_date: formEnd
        });
    setSaving(false);

    if (isEnvelopeOk(res)) {
      setDrawerOpen(false);
      onNotify({ variant: 'success', title: editingProject ? 'Proyek diperbarui' : 'Proyek baru dibuat' });
      await onRefreshAll();
    } else if (res.code === 'CONFLICT') {
      onConflict('Proyek', res.message, (res.data as { latestRecord?: ProjectRecord })?.latestRecord?.updated_at);
    } else {
      onNotify({ variant: 'error', title: 'Gagal menyimpan proyek', description: res.message });
    }
  }

  function handleArchiveProject(p: ProjectRecord) {
    onRequestStepUp('projects.delete', `Arsipkan proyek ${p.project_code}`, async (stepUpToken) => {
      const res = await callGas('projects.delete', {
        id: p.id,
        expected_updated_at: p.updated_at,
        stepUpToken
      });
      if (isEnvelopeOk(res)) {
        setDrawerOpen(false);
        onNotify({ variant: 'success', title: 'Proyek diarsipkan' });
        await onRefreshAll();
      } else {
        onNotify({ variant: 'error', title: 'Gagal mengarsipkan', description: res.message });
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            Ringkasan Workspace
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
            Metrik dihitung langsung dari data aktual Google Sheets
          </p>
        </div>
        {canManageProject && (
          <button
            type="button"
            onClick={openCreateProject}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3.5 text-sm font-medium"
            style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
          >
            <Plus className="h-4 w-4" />
            Proyek Baru
          </button>
        )}
      </div>

      {/* 4 Live Bento KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Proyek Aktif', value: kpis.activeProjects, icon: FolderKanban, tone: 'accent' },
          { label: 'Tugas Berjalan', value: kpis.inProgressTasks, icon: Clock, tone: 'neutral' },
          { label: 'Lewat Tenggat', value: kpis.overdueTasks, icon: AlertTriangle, tone: kpis.overdueTasks > 0 ? 'danger' : 'neutral' },
          { label: 'Tugas Selesai', value: kpis.doneTasks, icon: CheckCircle2, tone: 'success' }
        ].map((card) => {
          const Icon = card.icon;
          const badgeStyle: React.CSSProperties =
            card.tone === 'danger'
              ? { backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }
              : card.tone === 'success'
              ? { backgroundColor: 'var(--success-soft-bg)', color: 'var(--success-soft-text)' }
              : { backgroundColor: 'var(--bg-interactive)', color: 'var(--text-secondary)' };
          return (
            <div
              key={card.label}
              className="rounded-[8px] border p-3.5 shadow-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium" style={{ color: 'var(--text-helper)' }}>
                  {card.label}
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[6px]" style={badgeStyle}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="tabular-nums mt-2 text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {loading ? '-' : card.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Projects + My Tasks */}
        <div className="space-y-4 xl:col-span-8">
          <div
            className="rounded-[8px] border shadow-sm"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Daftar Proyek
              </h2>
              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4" style={{ color: 'var(--text-helper)' }} />
                <input
                  type="search"
                  aria-label="Cari proyek"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari kode atau nama proyek..."
                  className="min-h-[36px] w-full rounded-[4px] border pl-8 pr-3 text-xs"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            {loading ? (
              <div className="space-y-2 p-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-10 animate-pulse rounded-[4px]" style={{ backgroundColor: 'var(--bg-interactive)' }} />
                ))}
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                <FolderKanban className="mb-2 h-7 w-7" style={{ color: 'var(--text-helper)' }} />
                <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                  Belum ada proyek yang sesuai
                </p>
                {canManageProject && (
                  <button
                    type="button"
                    onClick={openCreateProject}
                    className="mt-3 min-h-[40px] rounded-[6px] border px-3 text-xs font-medium hover:bg-[var(--bg-interactive)]"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-solid)' }}
                  >
                    + Buat Proyek Pertama
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }}>
                        <th className="px-4 py-2.5 font-semibold">Kode</th>
                        <th className="px-4 py-2.5 font-semibold">Nama Proyek</th>
                        <th className="px-4 py-2.5 font-semibold">Progres</th>
                        <th className="px-4 py-2.5 font-semibold">Target</th>
                        <th className="px-4 py-2.5 font-semibold">Status</th>
                        <th className="px-4 py-2.5 text-right font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProjects.map((p) => (
                        <tr
                          key={p.id}
                          className="border-b last:border-b-0 hover:bg-[var(--bg-base)]"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <td className="px-4 py-2.5 font-mono font-semibold" style={{ color: 'var(--accent-solid)' }}>
                            {p.project_code}
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="font-medium" style={{ color: 'var(--text-primary)' }}>
                              {p.name}
                            </p>
                            <p className="text-[11px]" style={{ color: 'var(--text-helper)' }}>
                              Lead: {p.lead_email}
                            </p>
                          </td>
                          <td className="tabular-nums px-4 py-2.5" style={{ color: 'var(--text-secondary)' }}>
                            {p.completed_task_count}/{p.task_count} selesai
                          </td>
                          <td className="tabular-nums px-4 py-2.5 font-mono" style={{ color: 'var(--text-secondary)' }}>
                            {p.target_end_date || '-'}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className="inline-block rounded-[4px] px-2 py-0.5 text-[11px] font-medium"
                              style={
                                p.status === 'ACTIVE'
                                  ? { backgroundColor: 'var(--success-soft-bg)', color: 'var(--success-soft-text)' }
                                  : { backgroundColor: 'var(--bg-interactive)', color: 'var(--text-secondary)' }
                              }
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canManageProject && (
                                <button
                                  type="button"
                                  onClick={() => openEditProject(p)}
                                  aria-label={`Ubah proyek ${p.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border hover:bg-[var(--bg-interactive)]"
                                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenProjectBoard(p.id)}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-[4px] border px-2.5 text-xs font-medium hover:bg-[var(--bg-interactive)]"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-solid)' }}
                              >
                                Papan
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Card View (md:hidden) */}
                <div className="divide-y md:hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                  {filteredProjects.map((p) => (
                    <div key={p.id} className="space-y-2 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold" style={{ color: 'var(--accent-solid)' }}>
                          {p.project_code}
                        </span>
                        <span
                          className="rounded-[4px] px-2 py-0.5 text-[11px] font-medium"
                          style={{ backgroundColor: 'var(--success-soft-bg)', color: 'var(--success-soft-text)' }}
                        >
                          {p.status}
                        </span>
                      </div>
                      <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {p.name}
                      </p>
                      <div className="tabular-nums flex items-center justify-between text-xs" style={{ color: 'var(--text-helper)' }}>
                        <span>
                          {p.completed_task_count}/{p.task_count} tugas selesai
                        </span>
                        <span>Target: {p.target_end_date || '-'}</span>
                      </div>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenProjectBoard(p.id)}
                          className="min-h-[40px] flex-1 rounded-[6px] border text-xs font-medium"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-solid)' }}
                        >
                          Buka Papan Kanban
                        </button>
                        {canManageProject && (
                          <button
                            type="button"
                            onClick={() => openEditProject(p)}
                            className="min-h-[40px] rounded-[6px] border px-3 text-xs font-medium"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                          >
                            Ubah
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* My Assigned Tasks */}
          <div
            className="rounded-[8px] border shadow-sm"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="border-b px-4 py-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Tugas Aktif Saya ({myTasks.length})
              </h2>
            </div>
            {myTasks.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs" style={{ color: 'var(--text-helper)' }}>
                Tidak ada tugas aktif yang ditugaskan ke {user.email}.
              </p>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {myTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onOpenProjectBoard(t.project_id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[var(--bg-base)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold" style={{ color: 'var(--accent-solid)' }}>
                          {t.task_key}
                        </span>
                        <span className="rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold" style={priorityBadgeStyle(t.priority)}>
                          {t.priority}
                        </span>
                      </div>
                      <p className="truncate text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                        {t.title}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {TASK_STATUS_LABELS[t.status]}
                      </span>
                      <span
                        className="tabular-nums font-mono text-[11px]"
                        style={{ color: isTaskOverdue(t) ? 'var(--danger-solid)' : 'var(--text-helper)' }}
                      >
                        {t.due_date || '-'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Recent Team Activity */}
        <div className="xl:col-span-4">
          <div
            className="rounded-[8px] border shadow-sm"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="border-b px-4 py-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Aktivitas Tim Terbaru
              </h2>
            </div>
            <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {activity.slice(0, 8).map((a) => (
                <div key={a.id} className="space-y-1 px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {a.actor_name || a.actor_email}
                    </span>
                    <span className="tabular-nums font-mono" style={{ color: 'var(--text-helper)' }}>
                      {a.created_at.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {a.body}
                  </p>
                </div>
              ))}
              {activity.length === 0 && (
                <p className="px-4 py-6 text-center text-xs" style={{ color: 'var(--text-helper)' }}>
                  Belum ada riwayat aktivitas.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Project Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        title={editingProject ? `Ubah Proyek ${editingProject.project_code}` : 'Buat Proyek Baru'}
        subtitle="Metadata proyek disimpan di Sheet PROJECTS dengan proteksi versi optimis"
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleSaveProject} className="space-y-3.5">
          {!editingProject && (
            <div>
              <label htmlFor="prj-code" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Kode Proyek (2–10 huruf/angka kapital)
              </label>
              <input
                id="prj-code"
                required
                value={formCode}
                onChange={(e) => setFormCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))}
                placeholder="HIKOPS"
                className="min-h-[40px] w-full rounded-[4px] border px-3 font-mono text-sm uppercase"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          )}
          <div>
            <label htmlFor="prj-name" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Nama Proyek
            </label>
            <input
              id="prj-name"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <div>
            <label htmlFor="prj-desc" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Deskripsi
            </label>
            <textarea
              id="prj-desc"
              rows={3}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              className="w-full rounded-[4px] border p-2.5 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="prj-lead" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Project Lead
              </label>
              <select
                id="prj-lead"
                value={formLead}
                onChange={(e) => setFormLead(e.target.value)}
                className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {team.map((m) => (
                  <option key={m.id} value={m.email}>
                    {m.full_name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prj-status" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Status
              </label>
              <select
                id="prj-status"
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as ProjectRecord['status'])}
                className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {ENUMS.PROJECT_STATUS.filter((s) => s !== 'ARCHIVED').map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="prj-end" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Target Selesai
            </label>
            <input
              id="prj-end"
              type="date"
              value={formEnd}
              onChange={(e) => setFormEnd(e.target.value)}
              className="tabular-nums min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
            {editingProject && canDeleteProject ? (
              <button
                type="button"
                onClick={() => handleArchiveProject(editingProject)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3 text-xs font-medium"
                style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Arsipkan
              </button>
            ) : (
              <div />
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-[6px] px-4 text-sm font-medium"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan Proyek
            </button>
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
};

/* ============================================================================
 * 2. KANBAN BOARD VIEW + TASK DETAIL DRAWER
 * ============================================================================ */

interface KanbanBoardViewProps extends SharedWorkspaceProps {
  selectedProjectId: string;
  onSelectProject: (id: string) => void;
}

export const KanbanBoardView: React.FC<KanbanBoardViewProps> = ({
  user,
  projects,
  tasks,
  activity,
  team,
  selectedProjectId,
  onSelectProject,
  onRefreshAll,
  onNotify,
  onConflict,
  onRequestStepUp
}) => {
  const [search, setSearch] = useState('');
  const [filterAssignee, setFilterAssignee] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [compactCards, setCompactCards] = useState(true);
  const [mobileStatusTab, setMobileStatusTab] = useState<TaskStatus>('TODO');

  const [createOpen, setCreateOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Create task form
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('MEDIUM');
  const [newStatus, setNewStatus] = useState<TaskStatus>('TODO');
  const [newAssignee, setNewAssignee] = useState(user.email);
  const [newDueDate, setNewDueDate] = useState('');

  // Task detail edit + comment
  const activeTask = useMemo(() => tasks.find((t) => t.id === activeTaskId) || null, [tasks, activeTaskId]);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('MEDIUM');
  const [editAssignee, setEditAssignee] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editJenisTugas, setEditJenisTugas] = useState('');
  const [editModul, setEditModul] = useState(false);
  const [editStages, setEditStages] = useState<string[]>([]);
  const [editDurasi, setEditDurasi] = useState(0);
  const [editRevisi, setEditRevisi] = useState(0);
  const [editMulaiHold, setEditMulaiHold] = useState('');
  const [editSelesaiHold, setEditSelesaiHold] = useState('');
  const [commentText, setCommentText] = useState('');
  const [commentSaving, setCommentSaving] = useState(false);

  const canDeleteTask = user.role === 'LEAD' || user.role === 'ADMIN';

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0] || null,
    [projects, selectedProjectId]
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (activeProject && t.project_id !== activeProject.id) return false;
      if (filterAssignee && t.assignee_email.toLowerCase() !== filterAssignee.toLowerCase()) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (overdueOnly && !isTaskOverdue(t)) return false;
      if (q && !(t.task_key + ' ' + t.title + ' ' + t.assignee_name).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, activeProject, filterAssignee, filterPriority, overdueOnly, search]);

  const activeTaskEvents = useMemo(
    () => activity.filter((a) => activeTask && a.entity_type === 'TASKS' && a.entity_id === activeTask.id),
    [activity, activeTask]
  );

  function openTaskDetail(t: TaskRecord) {
    setActiveTaskId(t.id);
    setEditTitle(t.title);
    setEditDesc(t.description);
    setEditPriority(t.priority);
    setEditAssignee(t.assignee_email);
    setEditDueDate(t.due_date);
    setEditJenisTugas(String(t.jenis_tugas || ''));
    setEditModul(Boolean(t.modul));
    setEditStages(String(t.status_stages || '').split(',').map((s) => s.trim()).filter(Boolean));
    setEditDurasi(Number(t.durasi_pengerjaan || 0));
    setEditRevisi(Number(t.durasi_revisi || 0));
    setEditMulaiHold(String(t.mulai_hold || ''));
    setEditSelesaiHold(String(t.selesai_hold || ''));
    setCommentText('');
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProject) return;
    setSaving(true);
    const res = await callGas('tasks.create', {
      project_id: activeProject.id,
      title: newTitle,
      description: newDesc,
      priority: newPriority,
      status: newStatus,
      assignee_email: newAssignee,
      due_date: newDueDate || undefined,
      auto_deadline_rule: newDueDate ? 'MANUAL' : 'PRIORITY_SLA'
    });
    setSaving(false);
    if (isEnvelopeOk(res)) {
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNewDueDate('');
      onNotify({ variant: 'success', title: 'Tugas ditambahkan ke papan Kanban' });
      await onRefreshAll();
    } else {
      onNotify({ variant: 'error', title: 'Gagal membuat tugas', description: res.message });
    }
  }

  async function handleMoveStatus(t: TaskRecord, targetStatus: TaskStatus) {
    if (t.status === targetStatus) return;
    const res = await callGas<{ item?: TaskRecord; latestRecord?: TaskRecord }>('tasks.moveStatus', {
      id: t.id,
      expected_updated_at: t.updated_at,
      status: targetStatus
    });
    if (isEnvelopeOk(res)) {
      onNotify({ variant: 'success', title: `${t.task_key} dipindahkan ke ${TASK_STATUS_LABELS[targetStatus]}` });
      await onRefreshAll();
    } else if (res.code === 'CONFLICT') {
      onConflict(`Tugas ${t.task_key}`, res.message, (res.data as { latestRecord?: TaskRecord })?.latestRecord?.updated_at);
    } else {
      onNotify({ variant: 'error', title: 'Gagal memindahkan status', description: res.message });
    }
  }

  async function handleUpdateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTask) return;
    setSaving(true);
    const res = await callGas<{ item?: TaskRecord; latestRecord?: TaskRecord }>('tasks.update', {
      id: activeTask.id,
      expected_updated_at: activeTask.updated_at,
      title: editTitle,
      description: editDesc,
      priority: editPriority,
      assignee_email: editAssignee,
      due_date: editDueDate,
      jenis_tugas: editJenisTugas,
      modul: editModul,
      status_stages: editStages.join(', '),
      durasi_pengerjaan: editDurasi,
      durasi_revisi: editRevisi,
      mulai_hold: editMulaiHold,
      selesai_hold: editSelesaiHold
    });
    setSaving(false);
    if (isEnvelopeOk(res)) {
      onNotify({ variant: 'success', title: `Perubahan ${activeTask.task_key} tersimpan` });
      await onRefreshAll();
    } else if (res.code === 'CONFLICT') {
      onConflict(`Tugas ${activeTask.task_key}`, res.message, (res.data as { latestRecord?: TaskRecord })?.latestRecord?.updated_at);
    } else {
      onNotify({ variant: 'error', title: 'Gagal memperbarui tugas', description: res.message });
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTask || !commentText.trim()) return;
    setCommentSaving(true);
    const res = await callGas('comments.create', {
      entity_type: 'TASKS',
      entity_id: activeTask.id,
      project_id: activeTask.project_id,
      body: commentText.trim()
    });
    setCommentSaving(false);
    if (isEnvelopeOk(res)) {
      setCommentText('');
      onNotify({ variant: 'success', title: 'Komentar terkirim' });
      await onRefreshAll();
    } else {
      onNotify({ variant: 'error', title: 'Gagal mengirim komentar', description: res.message });
    }
  }

  function handleExportCsv() {
    const header = ['task_key', 'title', 'status', 'priority', 'assignee_email', 'due_date', 'file_name'];
    const rows = filteredTasks.map((t) =>
      header.map((k) => `"${String(t[k as keyof TaskRecord] ?? '').replace(/"/g, '""')}"`).join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hikmahku-tasks-${activeProject?.project_code || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderTaskCard(t: TaskRecord) {
    const overdue = isTaskOverdue(t);
    return (
      <div
        key={t.id}
        className="space-y-2 rounded-[8px] border p-3 shadow-sm transition-colors hover:border-[var(--border-focus)]"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => openTaskDetail(t)}
            className="font-mono text-xs font-semibold hover:underline"
            style={{ color: 'var(--accent-solid)' }}
          >
            {t.task_key}
          </button>
          <span className="rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold" style={priorityBadgeStyle(t.priority)}>
            {t.priority}
          </span>
        </div>

        <button
          type="button"
          onClick={() => openTaskDetail(t)}
          className="line-clamp-2 block w-full text-left text-sm font-medium"
          style={{ color: 'var(--text-primary)' }}
        >
          {t.title}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[11px]" style={{ color: 'var(--text-helper)' }}>
          <span className="truncate max-w-[130px]">{t.assignee_name || t.assignee_email || 'Belum ditugaskan'}</span>
          <span className="tabular-nums font-mono font-medium" style={{ color: overdue ? 'var(--danger-solid)' : 'var(--text-helper)' }}>
            {t.due_date || '-'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2.5 text-[11px]" style={{ color: 'var(--text-helper)' }}>
            {t.file_id && (
              <span className="inline-flex items-center gap-0.5" title="Ada lampiran Drive Private">
                <Paperclip className="h-3 w-3" />1
              </span>
            )}
            <span className="tabular-nums inline-flex items-center gap-0.5">
              <MessageSquare className="h-3 w-3" />
              {t.comment_count || 0}
            </span>
          </div>
          <select
            aria-label={`Pindah status ${t.task_key}`}
            value={t.status}
            onChange={(e) => handleMoveStatus(t, e.target.value as TaskStatus)}
            className="min-h-[32px] rounded-[4px] border px-1.5 text-[11px]"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            {ENUMS.TASK_STATUS.map((st) => (
              <option key={st} value={st}>
                {TASK_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            Papan Kanban
          </h1>
          <select
            aria-label="Pilih proyek aktif"
            value={activeProject?.id || ''}
            onChange={(e) => onSelectProject(e.target.value)}
            className="min-h-[36px] rounded-[6px] border px-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_code} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium hover:bg-[var(--bg-interactive)]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            disabled={!activeProject}
            onClick={() => setCreateOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3.5 text-sm font-medium disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
          >
            <Plus className="h-4 w-4" />
            Tambah Tugas
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div
        className="flex flex-wrap items-center gap-2 rounded-[8px] border p-2.5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4" style={{ color: 'var(--text-helper)' }} />
          <input
            type="search"
            aria-label="Cari tugas Kanban"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode atau judul tugas..."
            className="min-h-[36px] w-full rounded-[4px] border pl-8 pr-3 text-xs"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          />
        </div>
        <select
          aria-label="Filter penanggung jawab"
          value={filterAssignee}
          onChange={(e) => setFilterAssignee(e.target.value)}
          className="min-h-[36px] rounded-[4px] border px-2.5 text-xs"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <option value="">Semua Penanggung Jawab</option>
          {team.map((m) => (
            <option key={m.id} value={m.email}>
              {m.full_name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter prioritas"
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
          className="min-h-[36px] rounded-[4px] border px-2.5 text-xs"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <option value="">Semua Prioritas</option>
          {ENUMS.TASK_PRIORITY.map((pr) => (
            <option key={pr} value={pr}>
              {pr}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setOverdueOnly((v) => !v)}
          className="min-h-[36px] rounded-[4px] border px-3 text-xs font-medium"
          style={
            overdueOnly
              ? { backgroundColor: 'var(--danger-soft-bg)', borderColor: 'var(--danger-solid)', color: 'var(--danger-soft-text)' }
              : { backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          Lewat Tenggat
        </button>
        <button
          type="button"
          onClick={() => setCompactCards((v) => !v)}
          className="min-h-[36px] rounded-[4px] border px-3 text-xs font-medium"
          style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          {compactCards ? 'Mode: Ringkas' : 'Mode: Detail'}
        </button>
      </div>

      {/* Mobile Status Tabs + Stacked Cards (md:hidden) */}
      <div className="space-y-3 md:hidden">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {ENUMS.TASK_STATUS.map((st) => {
            const count = filteredTasks.filter((t) => t.status === st).length;
            const active = mobileStatusTab === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setMobileStatusTab(st)}
                className="min-h-[40px] shrink-0 rounded-[6px] border px-3 text-xs font-medium"
                style={
                  active
                    ? { backgroundColor: 'var(--accent-solid)', borderColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }
                    : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                }
              >
                {TASK_STATUS_LABELS[st]} ({count})
              </button>
            );
          })}
        </div>
        <div className="space-y-2.5">
          {filteredTasks.filter((t) => t.status === mobileStatusTab).map(renderTaskCard)}
          {filteredTasks.filter((t) => t.status === mobileStatusTab).length === 0 && (
            <p className="rounded-[8px] border p-6 text-center text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }}>
              Tidak ada tugas di kolom {TASK_STATUS_LABELS[mobileStatusTab]}.
            </p>
          )}
        </div>
      </div>

      {/* Desktop 5-Column Compact Kanban Board (fixed height internal scroll + DONE capped at 8) */}
      <div className="hidden gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-5">
        {ENUMS.TASK_STATUS.map((st) => {
          const colTasks = filteredTasks.filter((t) => t.status === st);
          const visibleTasks = st === 'DONE' ? colTasks.slice(0, 8) : colTasks;
          const hiddenCount = colTasks.length - visibleTasks.length;
          return (
            <div
              key={st}
              className="flex max-h-[calc(100vh-270px)] min-w-[220px] flex-col rounded-[12px] border p-2.5"
              style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="mb-2.5 flex shrink-0 items-center justify-between px-1">
                <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
                  {TASK_STATUS_LABELS[st]}
                </span>
                <span
                  className="tabular-nums rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                  style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
                >
                  {colTasks.length}
                </span>
              </div>
              <div className={`flex-1 overflow-y-auto pr-0.5 ${compactCards ? 'space-y-1.5' : 'space-y-2.5'}`}>
                {visibleTasks.map(renderTaskCard)}
                {hiddenCount > 0 && (
                  <div
                    className="rounded-[8px] border border-dashed p-2 text-center text-[11px] font-semibold"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }}
                  >
                    +{hiddenCount} tugas selesai lainnya tersedia di tab Task Tracker
                  </div>
                )}
                {colTasks.length === 0 && (
                  <p className="py-6 text-center text-[11px]" style={{ color: 'var(--text-helper)' }}>
                    Kosong
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Task Drawer */}
      <SlideOverDrawer
        open={createOpen}
        title="Tambah Tugas Baru"
        subtitle="Kosongkan tanggal tenggat untuk mengisi otomatis berdasarkan SLA prioritas"
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreateTask} className="space-y-3.5">
          <div>
            <label htmlFor="tsk-title" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Judul Tugas
            </label>
            <input
              id="tsk-title"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <div>
            <label htmlFor="tsk-desc" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Deskripsi
            </label>
            <textarea
              id="tsk-desc"
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full rounded-[4px] border p-2.5 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tsk-status" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Kolom Awal
              </label>
              <select
                id="tsk-status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
                className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {ENUMS.TASK_STATUS.map((s) => (
                  <option key={s} value={s}>
                    {TASK_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tsk-prio" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Prioritas (Auto SLA)
              </label>
              <select
                id="tsk-prio"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {ENUMS.TASK_PRIORITY.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr} (+{ENUMS.SLA_DAYS_BY_PRIORITY[pr]} hari kerja)
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="tsk-assignee" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Penanggung Jawab
              </label>
              <select
                id="tsk-assignee"
                value={newAssignee}
                onChange={(e) => setNewAssignee(e.target.value)}
                className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="">Belum ditentukan</option>
                {team.map((m) => (
                  <option key={m.id} value={m.email}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tsk-due" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Tenggat Manual (Opsional)
              </label>
              <input
                id="tsk-due"
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="tabular-nums min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>
          <div className="flex justify-end border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-[6px] px-4 text-sm font-medium"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan Tugas
            </button>
          </div>
        </form>
      </SlideOverDrawer>

      {/* Task Detail Slide-Over Drawer (Wide) */}
      <SlideOverDrawer
        open={Boolean(activeTask)}
        wide
        title={activeTask ? `${activeTask.task_key} — Detail Tugas` : ''}
        subtitle={activeTask ? `Versi terakhir: ${activeTask.updated_at}` : ''}
        onClose={() => setActiveTaskId(null)}
      >
        {activeTask && (
          <div className="space-y-5">
            <form onSubmit={handleUpdateTask} className="space-y-3.5">
              <div>
                <label htmlFor="edit-tsk-title" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Judul Tugas
                </label>
                <input
                  id="edit-tsk-title"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm font-medium"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label htmlFor="edit-tsk-desc" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Deskripsi
                </label>
                <textarea
                  id="edit-tsk-desc"
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-[4px] border p-2.5 text-sm"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="edit-tsk-prio" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Prioritas
                  </label>
                  <select
                    id="edit-tsk-prio"
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                    className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    {ENUMS.TASK_PRIORITY.map((pr) => (
                      <option key={pr} value={pr}>
                        {pr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-tsk-assignee" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Penanggung Jawab
                  </label>
                  <select
                    id="edit-tsk-assignee"
                    value={editAssignee}
                    onChange={(e) => setEditAssignee(e.target.value)}
                    className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <option value="">Belum ditentukan</option>
                    {team.map((m) => (
                      <option key={m.id} value={m.email}>
                        {m.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-tsk-due" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Tenggat Waktu
                  </label>
                  <input
                    id="edit-tsk-due"
                    type="date"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    className="tabular-nums min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>


              {/* Notion Workflow Fields (Jenis Tugas, Tahap Pengerjaan, Durasi & Hold) */}
              <div className="space-y-3 rounded-[10px] border p-3" style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Alur Produksi Notion • Progress: <span className="tabular-nums font-mono">{activeTask.progress_pct ?? 0}%</span>
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--text-helper)' }}>
                    {activeTask.validasi_status || 'Sesuai alur'} • Next: {activeTask.tahap_berikutnya || '-'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="edit-jenis-tugas" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Jenis Tugas
                    </label>
                    <select
                      id="edit-jenis-tugas"
                      value={editJenisTugas}
                      onChange={(e) => setEditJenisTugas(e.target.value)}
                      className="min-h-[38px] w-full rounded-[6px] border px-2.5 text-xs"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      
                      {ENUMS.JENIS_TUGAS.map((j) => (
                        <option key={j} value={j}>{j}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      <input type="checkbox" checked={editModul} onChange={(e) => setEditModul(e.target.checked)} />
                      Termasuk Modul (Ya)
                    </label>
                  </div>
                </div>
                <div>
                  <span className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Tahap Pengerjaan
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ENUMS.ALL_STAGES.map((st) => {
                      const active = editStages.includes(st);
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setEditStages((prev) => (active ? prev.filter((x) => x !== st) : [...prev, st]))}
                          className="min-h-[32px] rounded-full border px-2.5 text-[11px] font-semibold"
                          style={
                            active
                              ? { backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)', borderColor: 'var(--border-subtle)' }
                              : { backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }
                          }
                        >
                          {active ? '✓ ' : '+ '}{st}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div>
                    <label htmlFor="edit-durasi" className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Durasi (h)
                    </label>
                    <input
                      id="edit-durasi"
                      type="number"
                      min={0}
                      value={editDurasi}
                      onChange={(e) => setEditDurasi(Number(e.target.value))}
                      className="tabular-nums min-h-[36px] w-full rounded-[6px] border px-2 font-mono text-xs"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-revisi" className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Revisi (h)
                    </label>
                    <input
                      id="edit-revisi"
                      type="number"
                      min={0}
                      value={editRevisi}
                      onChange={(e) => setEditRevisi(Number(e.target.value))}
                      className="tabular-nums min-h-[36px] w-full rounded-[6px] border px-2 font-mono text-xs"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-mhold" className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Mulai Hold
                    </label>
                    <input
                      id="edit-mhold"
                      type="date"
                      value={editMulaiHold}
                      onChange={(e) => setEditMulaiHold(e.target.value)}
                      className="tabular-nums min-h-[36px] w-full rounded-[6px] border px-1.5 font-mono text-[11px]"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-shold" className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Selesai Hold
                    </label>
                    <input
                      id="edit-shold"
                      type="date"
                      value={editSelesaiHold}
                      onChange={(e) => setEditSelesaiHold(e.target.value)}
                      className="tabular-nums min-h-[36px] w-full rounded-[6px] border px-1.5 font-mono text-[11px]"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {canDeleteTask ? (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestStepUp('tasks.delete', `Arsipkan tugas ${activeTask.task_key}`, async (stepUpToken) => {
                        const res = await callGas('tasks.delete', {
                          id: activeTask.id,
                          expected_updated_at: activeTask.updated_at,
                          stepUpToken
                        });
                        if (isEnvelopeOk(res)) {
                          setActiveTaskId(null);
                          onNotify({ variant: 'success', title: 'Tugas diarsipkan' });
                          await onRefreshAll();
                        } else {
                          onNotify({ variant: 'error', title: 'Gagal mengarsipkan tugas', description: res.message });
                        }
                      })
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3 text-xs font-medium"
                    style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Arsipkan Tugas
                  </button>
                ) : (
                  <div />
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[6px] px-4 text-sm font-medium"
                  style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Perubahan
                </button>
              </div>
            </form>

            <PrivateFileUploader
              entity="tasks"
              entityId={activeTask.id}
              expectedUpdatedAt={activeTask.updated_at}
              fileId={activeTask.file_id}
              fileUrl={activeTask.file_url}
              fileName={activeTask.file_name}
              canDelete={canDeleteTask}
              onUploaded={onRefreshAll}
              onRequestDelete={() =>
                onRequestStepUp('file.delete', `Hapus lampiran ${activeTask.task_key}`, async (stepUpToken) => {
                  const res = await callGas('file.delete', {
                    entity: 'tasks',
                    entityId: activeTask.id,
                    expected_updated_at: activeTask.updated_at,
                    stepUpToken
                  });
                  if (isEnvelopeOk(res)) {
                    onNotify({ variant: 'success', title: 'Lampiran dihapus' });
                    await onRefreshAll();
                  } else {
                    onNotify({ variant: 'error', title: 'Gagal menghapus lampiran', description: res.message });
                  }
                })
              }
            />

            {/* Comments & History (DELTA_LOCK_ONLY) */}
            <div className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
              <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-helper)' }}>
                Komentar & Riwayat Tugas ({activeTaskEvents.length})
              </h3>
              <form onSubmit={handleAddComment} className="flex gap-2">
                <input
                  type="text"
                  aria-label="Tulis komentar tugas"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Tulis komentar tim (aman dari konflik simultan)..."
                  className="min-h-[40px] flex-1 rounded-[6px] border px-3 text-xs"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <button
                  type="submit"
                  disabled={commentSaving || !commentText.trim()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3.5 text-xs font-medium disabled:opacity-50"
                  style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
                >
                  {commentSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Kirim
                </button>
              </form>

              <div className="space-y-2">
                {activeTaskEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-[6px] border p-2.5 text-xs"
                    style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {ev.actor_name || ev.actor_email}
                      </span>
                      <span className="tabular-nums font-mono text-[11px]" style={{ color: 'var(--text-helper)' }}>
                        {ev.created_at.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
                      {ev.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
};
