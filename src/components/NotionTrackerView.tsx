import React, { useMemo, useState } from 'react';
import {
  Download,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Film,
  Clapperboard,
  Image as ImageIcon,
  Code2,
  ArrowRight,
  BellRing,
  SlidersHorizontal,
  AlertTriangle
} from 'lucide-react';
import {
  ENUMS,
  type AllowlistMember,
  type SessionUser,
  type TaskRecord
} from '../types/contract';

export function warnBadgeStyle(w?: string): React.CSSProperties {
  if (w === 'Done') return { backgroundColor: 'var(--success-soft-bg)', color: 'var(--success-soft-text)', border: '1.5px solid var(--border-subtle)' };
  if (w === 'Terlambat') return { backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)', border: '1.5px solid var(--border-subtle)' };
  if (w === 'Hari Ini!') return { backgroundColor: 'var(--warning-soft-bg)', color: 'var(--warning-soft-text)', border: '1.5px solid var(--border-subtle)' };
  return { backgroundColor: 'var(--bg-interactive)', color: 'var(--text-primary)', border: '1.5px solid var(--border-subtle)' };
}

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

interface NotionHeroOverviewProps {
  user: SessionUser;
  tasks: TaskRecord[];
  team: AllowlistMember[];
  loading: boolean;
  syncingMore?: boolean;
  onOpenTracker: (preset?: { jenis?: string; assignee?: string; warn?: string }) => void;
  onOpenKanban: () => void;
  onOpenTask: (task: TaskRecord) => void;
}

export const NotionHeroOverview: React.FC<NotionHeroOverviewProps> = ({
  user,
  tasks,
  team,
  loading,
  syncingMore = false,
  onOpenTracker,
  onOpenKanban,
  onOpenTask
}) => {
  const stats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0)) === 100).length;
    const active = tasks.filter((t) => Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0)) < 100);
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    const myTasks = tasks.filter(
      (t) =>
        t.assignee_name.toLowerCase() === user.full_name.toLowerCase() ||
        t.assignee_email.toLowerCase() === user.email.toLowerCase()
    );
    const myActive = myTasks.filter((t) => Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0)) < 100);
    const myUrgent = myActive.filter((t) => t.peringatan_deadline === 'Terlambat' || t.peringatan_deadline === 'Hari Ini!');
    const teamLate = active.filter((t) => t.peringatan_deadline === 'Terlambat');
    return { total, done, active, pct, myActive, myUrgent, teamLate };
  }, [tasks, user]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
            style={{ backgroundColor: 'var(--forest-solid)', color: '#D4F33D' }}
          >
            <Clapperboard className="h-3 w-3" />
            Multimedia &amp; Teknologi • {user.role}
            {syncingMore ? ' • Menyinkronkan sisa data...' : ''}
          </span>
          <h1 className="mt-2.5 text-3xl font-extrabold tracking-tight sm:text-4xl" style={{ color: 'var(--text-primary)' }}>
            {getTimeGreeting()},{' '}
            <span
              className="inline-block rounded-[8px] px-2.5 py-0.5"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              {user.full_name}
            </span>
            .
          </h1>
          <p className="mt-1.5 text-sm font-medium" style={{ color: 'var(--text-helper)' }}>
            <span className="tabular-nums font-bold">{loading ? '-' : `${stats.done} dari ${stats.total}`}</span> tugas tim selesai ({stats.pct}%), dengan{' '}
            <span className="tabular-nums font-bold">{stats.myActive.length} tugas aktif</span> atas nama Anda.
          </p>
        </div>
      </div>

      {/* Personal Interactive Reminder Banner */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border p-4 shadow-sm"
        style={{
          backgroundColor: stats.myUrgent.length > 0 ? 'var(--warning-soft-bg)' : 'var(--accent-soft-bg)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border-2"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            {stats.myUrgent.length > 0 ? <AlertTriangle className="h-5 w-5" /> : <BellRing className="h-5 w-5" />}
          </span>
          <div className="text-xs">
            <p className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              {stats.myUrgent.length > 0
                ? `Pengingat untuk ${user.full_name}: ${stats.myUrgent.length} tugas Anda butuh perhatian segera!`
                : stats.myActive.length > 0
                ? `Anda memiliki ${stats.myActive.length} tugas aktif yang sedang berjalan — tahap berikutnya: ${stats.myActive[0]?.tahap_berikutnya || 'Lanjutkan pengerjaan'}.`
                : `Semua tugas Anda saat ini sudah 100% tuntas.`}
            </p>
            {(user.role === 'ADMIN' || user.role === 'LEAD') && stats.teamLate.length > 0 && (
              <p className="mt-0.5 font-medium" style={{ color: 'var(--text-secondary)' }}>
                Info {user.role}: terdapat {stats.teamLate.length} tugas lintas tim berstatus Terlambat.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenTracker({ assignee: user.full_name })}
            className="inline-flex min-h-[38px] items-center gap-1.5 px-4 text-xs font-extrabold"
            style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
          >
            Fokus Tugas Saya
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          {stats.teamLate.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenTracker({ warn: 'Terlambat' })}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border-2 px-3.5 text-xs font-bold"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Cek Terlambat ({stats.teamLate.length})
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8">
          {/* Featured Split Dot-Grid Progress Card */}
          <div
            className="grid grid-cols-1 overflow-hidden border shadow-sm md:grid-cols-12"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="relative flex min-h-[210px] flex-col items-center justify-center border-b-2 p-6 md:col-span-5 md:border-b-0 md:border-r-2"
              style={{
                backgroundColor: 'var(--bg-interactive)',
                backgroundImage: 'radial-gradient(rgba(14,42,30,0.14) 1.5px, transparent 1.5px)',
                backgroundSize: '14px 14px',
                borderColor: 'var(--border-subtle)'
              }}
            >
              <span
                className="absolute left-4 top-4 -rotate-2 rounded-full border-2 px-3 py-0.5 text-[11px] font-extrabold"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Total Selesai
              </span>
              <div
                className="flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 shadow-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <span className="tabular-nums font-mono text-2xl font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  {stats.done}/{stats.total}
                </span>
                <span className="tabular-nums text-xs font-extrabold" style={{ color: 'var(--success-solid)' }}>
                  {stats.pct}%
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between p-5 md:col-span-7">
              <div>
                <p className="text-xs font-bold" style={{ color: 'var(--success-solid)' }}>
                  Perlu Ditindaklanjuti ({stats.active.length} Tugas Aktif)
                </p>
                <h2 className="mt-0.5 text-lg font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Fokus Produksi Saat Ini
                </h2>
                <div className="mt-3 space-y-2">
                  {stats.active.slice(0, 4).map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenTask(item)}
                      className="flex w-full items-center justify-between gap-2 rounded-[12px] border px-3 py-2 text-left text-xs font-bold"
                      style={
                        idx === 0
                          ? { backgroundColor: 'var(--accent-soft-bg)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }
                          : { backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                      }
                    >
                      <div className="min-w-0">
                        <p className="truncate font-extrabold">{item.title}</p>
                        <p className="text-[10px]" style={{ color: 'var(--text-helper)' }}>
                          {item.assignee_name || item.assignee_email} • {item.jenis_tugas || item.task_key} • Next: {item.tahap_berikutnya || item.status}
                        </p>
                      </div>
                      <span
                        className="tabular-nums shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                        style={warnBadgeStyle(item.peringatan_deadline)}
                      >
                        {item.progress_pct ?? 0}%
                      </span>
                    </button>
                  ))}
                  {stats.active.length === 0 && (
                    <p className="py-4 text-xs" style={{ color: 'var(--text-helper)' }}>
                      Seluruh tugas tercatat telah selesai.
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenTracker()}
                  className="inline-flex min-h-[40px] items-center gap-2 px-5 text-xs font-extrabold"
                  style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
                >
                  Buka Task Tracker ({stats.total})
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenKanban}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 px-4 text-xs font-bold"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  Papan Kanban
                </button>
              </div>
            </div>
          </div>

          {/* 4 Official Jenis Tugas Cards */}
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {[
              { type: 'Animasi', icon: Film, bg: '#D4F33D' },
              { type: 'Footage', icon: Clapperboard, bg: '#BAE6FD' },
              { type: 'Gambar', icon: ImageIcon, bg: '#FED7AA' },
              { type: 'Simulasi Interaktif', icon: Code2, bg: '#E9D5FF' }
            ].map((cfg) => {
              const Icon = cfg.icon;
              const count = tasks.filter((x) => x.jenis_tugas === cfg.type).length;
              return (
                <button
                  key={cfg.type}
                  type="button"
                  onClick={() => onOpenTracker({ jenis: cfg.type })}
                  className="border p-4 text-left shadow-sm transition-transform hover:-translate-y-0.5"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-[8px]"
                    style={{ backgroundColor: cfg.bg, color: '#0E2A1E', border: '1.5px solid #0E2A1E' }}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <p className="tabular-nums mt-2.5 font-mono text-2xl font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    {count}
                  </p>
                  <p className="truncate text-xs font-bold" style={{ color: 'var(--text-helper)' }}>
                    {cfg.type}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Rail: Team Workload */}
        <div className="xl:col-span-4">
          <div
            className="border p-5 shadow-sm"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold" style={{ color: 'var(--success-solid)' }}>
                Beban Kerja Tim Hikmahku
              </p>
              <span className="font-mono text-xs font-bold" style={{ color: 'var(--text-helper)' }}>
                {team.length} personel
              </span>
            </div>
            <div className="mt-3 space-y-2.5">
              {team.map((m, idx) => {
                const mTasks = tasks.filter(
                  (t) =>
                    t.assignee_name.toLowerCase() === m.full_name.toLowerCase() ||
                    t.assignee_email.toLowerCase() === m.email.toLowerCase()
                );
                const mDone = mTasks.filter((t) => Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0)) === 100).length;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenTracker({ assignee: m.full_name })}
                    className="flex w-full items-center justify-between gap-2 rounded-[12px] border p-2 text-left"
                    style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-extrabold"
                        style={{
                          backgroundColor: idx < 2 ? 'var(--accent-solid)' : 'var(--bg-interactive)',
                          color: '#0E2A1E',
                          border: '1.5px solid #0E2A1E'
                        }}
                      >
                        0{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                          {m.full_name}
                        </p>
                        <p className="truncate text-[10px]" style={{ color: 'var(--text-helper)' }}>
                          {m.department || m.role}
                        </p>
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0 font-mono text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      {mDone}/{mTasks.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface NotionTrackerViewProps {
  user: SessionUser;
  tasks: TaskRecord[];
  team: AllowlistMember[];
  initialJenis?: string;
  initialAssignee?: string;
  initialWarn?: string;
  onSelectTask: (task: TaskRecord) => void;
  onCreateTaskClick: () => void;
}

export const NotionTrackerView: React.FC<NotionTrackerViewProps> = ({
  user,
  tasks,
  team,
  initialJenis = '',
  initialAssignee = '',
  initialWarn = '',
  onSelectTask,
  onCreateTaskClick
}) => {
  const [search, setSearch] = useState('');
  const [filterJenis, setFilterJenis] = useState(initialJenis);
  const [filterAssignee, setFilterAssignee] = useState(initialAssignee);
  const [filterPriority, setFilterPriority] = useState('');
  const [filterModul, setFilterModul] = useState('');
  const [filterWarn, setFilterWarn] = useState(initialWarn);
  const [onlyActive, setOnlyActive] = useState(false);
  const [showColMenu, setShowColMenu] = useState(false);
  const [cols, setCols] = useState({
    jenis: true,
    personel: true,
    progress: true,
    tahap: true,
    tenggat: true,
    deadline: true
  });
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((x) => {
      if (onlyActive && Number(x.progress_pct ?? (x.status === 'DONE' ? 100 : 0)) === 100) return false;
      if (filterJenis && String(x.jenis_tugas || '') !== filterJenis) return false;
      if (filterAssignee && x.assignee_name.toLowerCase() !== filterAssignee.toLowerCase()) return false;
      if (filterPriority && x.priority !== filterPriority) return false;
      if (filterModul === 'Ya' && !x.modul) return false;
      if (filterModul === 'Tidak' && x.modul) return false;
      if (filterWarn && String(x.peringatan_deadline || '') !== filterWarn) return false;
      if (q && !(x.title + ' ' + x.task_key + ' ' + x.assignee_name + ' ' + (x.jenis_tugas || '')).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, search, onlyActive, filterJenis, filterAssignee, filterPriority, filterModul, filterWarn]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function resetFilters() {
    setSearch('');
    setFilterJenis('');
    setFilterAssignee('');
    setFilterPriority('');
    setFilterModul('');
    setFilterWarn('');
    setOnlyActive(false);
    setPage(1);
  }

  function handleExportCsv() {
    const header = ['id', 'task_key', 'title', 'jenis_tugas', 'priority', 'assignee_name', 'modul', 'progress_pct', 'tahap_berikutnya', 'due_date', 'peringatan_deadline'];
    const rows = filtered.map((x) =>
      [x.id, x.task_key, x.title, x.jenis_tugas || '', x.priority, x.assignee_name, x.modul ? 'Ya' : 'Tidak', `${x.progress_pct ?? 0}%`, x.tahap_berikutnya || '', x.due_date, x.peringatan_deadline || '']
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hikmahku-task-tracker.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: 'var(--text-primary)' }}>
            Task Tracker ({filtered.length} tugas)
          </h1>
          <p className="text-xs font-medium" style={{ color: 'var(--text-helper)' }}>
            Filter presisi, preset cepat 1-klik, dan pemilih kolom tampilan
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowColMenu((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-bold"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Kolom
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-bold"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={onCreateTaskClick}
            className="inline-flex min-h-[40px] items-center gap-1.5 px-4 text-xs font-extrabold"
            style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
          >
            <Plus className="h-4 w-4" />
            Tugas Baru
          </button>
        </div>
      </div>

      {/* Quick Preset Chips */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            resetFilters();
            setFilterAssignee(user.full_name);
          }}
          className="min-h-[34px] rounded-full border-2 px-3.5 text-xs font-bold"
          style={
            filterAssignee.toLowerCase() === user.full_name.toLowerCase()
              ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D', borderColor: 'var(--forest-solid)' }
              : { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
          }
        >
          Tugas Saya
        </button>
        <button
          type="button"
          onClick={() => {
            resetFilters();
            setFilterPriority('URGENT');
          }}
          className="min-h-[34px] rounded-full border-2 px-3.5 text-xs font-bold"
          style={
            filterPriority === 'URGENT'
              ? { backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)', borderColor: 'var(--border-subtle)' }
              : { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
          }
        >
          Urgent
        </button>
        <button
          type="button"
          onClick={() => {
            resetFilters();
            setOnlyActive(true);
          }}
          className="min-h-[34px] rounded-full border-2 px-3.5 text-xs font-bold"
          style={
            onlyActive
              ? { backgroundColor: 'var(--accent-soft-bg)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
              : { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
          }
        >
          Sedang Berjalan
        </button>
        <button
          type="button"
          onClick={resetFilters}
          className="min-h-[34px] rounded-full border-2 px-3.5 text-xs font-bold"
          style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-helper)', borderColor: 'var(--border-subtle)' }}
        >
          Semua ({tasks.length})
        </button>
      </div>

      {/* Column Visibility Picker */}
      {showColMenu && (
        <div
          className="flex flex-wrap items-center gap-3 border p-3 text-xs font-bold shadow-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <span style={{ color: 'var(--text-helper)' }}>Tampilkan Kolom:</span>
          {(
            [
              ['jenis', 'Jenis'],
              ['personel', 'Personel'],
              ['progress', 'Progress'],
              ['tahap', 'Tahap Berikutnya'],
              ['tenggat', 'Tenggat'],
              ['deadline', 'Deadline']
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={cols[key]}
                onChange={() => setCols((prev) => ({ ...prev, [key]: !prev[key] }))}
              />
              {label}
            </label>
          ))}
        </div>
      )}

      {/* Multi-Filter Bar */}
      <div
        className="flex flex-wrap items-center gap-2 border p-3 shadow-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4" style={{ color: 'var(--text-helper)' }} />
          <input
            type="search"
            aria-label="Cari tugas tracker"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama tugas, kode, personel..."
            className="min-h-[38px] w-full border pl-9 pr-3 text-xs"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          />
        </div>
        <select
          aria-label="Filter Jenis Tugas"
          value={filterJenis}
          onChange={(e) => {
            setFilterJenis(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] border px-3 text-xs font-bold"
          style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <option value="">Semua Jenis</option>
          {ENUMS.JENIS_TUGAS.map((j) => (
            <option key={j} value={j}>{j}</option>
          ))}
        </select>
        <select
          aria-label="Filter Personel"
          value={filterAssignee}
          onChange={(e) => {
            setFilterAssignee(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] border px-3 text-xs font-bold"
          style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <option value="">Semua Personel</option>
          {team.map((m) => (
            <option key={m.id} value={m.full_name}>{m.full_name}</option>
          ))}
        </select>
        <select
          aria-label="Filter Prioritas"
          value={filterPriority}
          onChange={(e) => {
            setFilterPriority(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] border px-3 text-xs font-bold"
          style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <option value="">Semua Prioritas</option>
          {ENUMS.TASK_PRIORITY.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <select
          aria-label="Filter Modul"
          value={filterModul}
          onChange={(e) => {
            setFilterModul(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] border px-3 text-xs font-bold"
          style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <option value="">Modul: Semua</option>
          <option value="Ya">Modul: Ya</option>
          <option value="Tidak">Modul: Tidak</option>
        </select>
        <select
          aria-label="Filter Peringatan Deadline"
          value={filterWarn}
          onChange={(e) => {
            setFilterWarn(e.target.value);
            setPage(1);
          }}
          className="min-h-[38px] border px-3 text-xs font-bold"
          style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <option value="">Semua Deadline</option>
          <option value="Terlambat">Terlambat</option>
          <option value="Hari Ini!">Hari Ini!</option>
          <option value="On Progress">On Progress</option>
          <option value="Done">Done</option>
        </select>
      </div>

      <div
        className="overflow-hidden border shadow-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }}>
                <th className="px-3.5 py-2.5 font-extrabold">Nama Tugas</th>
                {cols.jenis && <th className="px-3 py-2.5 font-extrabold">Jenis</th>}
                {cols.personel && <th className="px-3 py-2.5 font-extrabold">Personel</th>}
                {cols.progress && <th className="px-3 py-2.5 font-extrabold">Progress</th>}
                {cols.tahap && <th className="px-3 py-2.5 font-extrabold">Tahap Berikutnya</th>}
                {cols.tenggat && <th className="px-3 py-2.5 font-extrabold">Tenggat</th>}
                {cols.deadline && <th className="px-3 py-2.5 font-extrabold">Deadline</th>}
              </tr>
            </thead>
            <tbody>
              {paged.map((x) => {
                const pct = Number(x.progress_pct ?? (x.status === 'DONE' ? 100 : 0));
                return (
                  <tr
                    key={x.id}
                    onClick={() => onSelectTask(x)}
                    className="cursor-pointer border-b hover:bg-[var(--bg-base)]"
                    style={{ borderColor: 'var(--bg-interactive)' }}
                  >
                    <td className="max-w-[280px] px-3.5 py-2.5">
                      <p className="truncate font-bold" style={{ color: 'var(--text-primary)' }}>{x.title}</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-helper)' }}>
                        {x.task_key} • {x.priority} • Modul: {x.modul ? 'Ya' : 'Tidak'}
                      </p>
                    </td>
                    {cols.jenis && <td className="px-3 py-2.5 font-semibold">{x.jenis_tugas || '-'}</td>}
                    {cols.personel && <td className="px-3 py-2.5">{x.assignee_name || x.assignee_email}</td>}
                    {cols.progress && (
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-16 overflow-hidden rounded-full border" style={{ backgroundColor: 'var(--bg-interactive)', borderColor: 'var(--border-subtle)' }}>
                            <div className="h-full" style={{ width: `${pct}%`, backgroundColor: 'var(--accent-solid)' }} />
                          </div>
                          <span className="tabular-nums font-mono font-bold">{pct}%</span>
                        </div>
                      </td>
                    )}
                    {cols.tahap && <td className="px-3 py-2.5 font-medium">{x.tahap_berikutnya || x.status}</td>}
                    {cols.tenggat && <td className="tabular-nums px-3 py-2.5 font-mono">{x.due_date || '-'}</td>}
                    {cols.deadline && (
                      <td className="px-3 py-2.5">
                        <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold" style={warnBadgeStyle(x.peringatan_deadline)}>
                          {x.peringatan_deadline || 'On Progress'}
                        </span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Cards */}
        <div className="divide-y md:hidden" style={{ borderColor: 'var(--bg-interactive)' }}>
          {paged.map((x) => (
            <button key={x.id} type="button" onClick={() => onSelectTask(x)} className="block w-full space-y-1.5 p-3.5 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--text-helper)' }}>
                  {x.task_key} • {x.jenis_tugas || '-'}
                </span>
                <span className="rounded-full px-2 py-0.5 text-[10px] font-extrabold" style={warnBadgeStyle(x.peringatan_deadline)}>
                  {x.peringatan_deadline || 'On Progress'}
                </span>
              </div>
              <p className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>{x.title}</p>
              <div className="tabular-nums flex items-center justify-between text-xs" style={{ color: 'var(--text-helper)' }}>
                <span>{x.assignee_name || x.assignee_email}</span>
                <span>{x.progress_pct ?? 0}% • {x.due_date || '-'}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between border-t-2 px-4 py-2.5 text-xs font-bold" style={{ borderColor: 'var(--border-subtle)' }}>
          <span className="tabular-nums" style={{ color: 'var(--text-helper)' }}>
            Halaman {page} dari {totalPages} ({filtered.length} tugas)
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Halaman sebelumnya"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Halaman berikutnya"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
