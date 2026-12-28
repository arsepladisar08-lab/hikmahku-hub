import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Paperclip,
  MessageSquare,
  Trash2,
  Loader2,
  PauseCircle,
  RotateCcw,
  ExternalLink,
  Calendar,
  FileText,
  Link2,
  Maximize2,
  Check,
  ShieldCheck,
  Layers,
  X
} from 'lucide-react';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
import {
  computeAutoKanbanStatus,
  computeAutoPriority,
  computeNotionTaskMetrics,
  extractGoogleDocsUrl,
  normalizeDocUrl,
  formatDateOnly,
  toDocumentPreviewUrl,
  getOfficialProjectIdForJenis,
  getDefaultDurationForJenis,
  getPipelineForJenis,
  getSubProjectOptions,
  parseSubProjectsList,
  STAGE_MODIFIERS,
  VISIBLE_KANBAN_STATUSES,
  type NotionFormulaResult
} from '../lib/notionFormulas';
import {
  ENUMS,
  TASK_STATUS_LABELS,
  type ActivityCommentRecord,
  type DocumentRecord,
  type AllowlistMember,
  type JenisTugas,
  type ProjectRecord,
  type SessionUser,
  type StepUpAction,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus,
  type ToastItem
} from '../types/contract';
import { SlideOverDrawer } from './SlideOverDrawer';
import { MemberAvatar } from './MemberAvatar';
import { TaskCommentsModal } from './TaskCommentsModal';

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

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function deadlineBadgeStyle(warn?: string): React.CSSProperties {
  if (warn === 'Done') return { backgroundColor: 'var(--success-soft-bg)', color: 'var(--success-soft-text)', border: '1.5px solid var(--border-subtle)' };
  if (warn === 'Terlambat') return { backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)', border: '1.5px solid var(--border-subtle)' };
  if (warn === 'Hari Ini!') return { backgroundColor: 'var(--warning-soft-bg)', color: 'var(--warning-soft-text)', border: '1.5px solid var(--border-subtle)' };
  return { backgroundColor: 'var(--bg-interactive)', color: 'var(--text-primary)', border: '1.5px solid var(--border-subtle)' };
}

interface NotionWorkflowPanelProps {
  idPrefix: string;
  jenisTugas: JenisTugas;
  onChangeJenis: (nextJenis: JenisTugas) => void;
  subProject: string;
  onChangeSubProject: (v: string) => void;
  subProjectOptions: string[];
  modul: boolean;
  onChangeModul: (v: boolean) => void;
  stages: string[];
  onToggleStage: (stage: string) => void;
  tanggalMulai: string;
  onChangeTanggalMulai: (v: string) => void;
  tanggalDigunakan: string;
  onChangeTanggalDigunakan: (v: string) => void;
  durasiPengerjaan: number;
  onChangeDurasiPengerjaan: (v: number) => void;
  durasiRevisi: number;
  onChangeDurasiRevisi: (v: number) => void;
  mulaiHold: string;
  onChangeMulaiHold: (v: string) => void;
  selesaiHold: string;
  onChangeSelesaiHold: (v: string) => void;
  leaderApproved: boolean;
  onChangeLeaderApproved: (v: boolean) => void;
  onLeaderRejectRevision?: () => void;
  canLeaderApprove: boolean;
  autoPriority: TaskPriority;
  autoKanbanStatus: TaskStatus;
  metrics: NotionFormulaResult;
  hideStartDate?: boolean;
}

const NotionWorkflowPanel: React.FC<NotionWorkflowPanelProps> = ({
  idPrefix,
  jenisTugas,
  onChangeJenis,
  subProject,
  onChangeSubProject,
  subProjectOptions,
  modul,
  onChangeModul,
  stages,
  onToggleStage,
  tanggalMulai,
  onChangeTanggalMulai,
  tanggalDigunakan,
  onChangeTanggalDigunakan,
  durasiPengerjaan,
  onChangeDurasiPengerjaan,
  durasiRevisi,
  onChangeDurasiRevisi,
  mulaiHold,
  onChangeMulaiHold,
  selesaiHold,
  onChangeSelesaiHold,
  leaderApproved,
  onChangeLeaderApproved,
  onLeaderRejectRevision,
  canLeaderApprove,
  autoPriority,
  autoKanbanStatus,
  metrics,
  hideStartDate = false
}) => {
  const [customSubMode, setCustomSubMode] = useState(false);
  const pipeline = getPipelineForJenis(jenisTugas);
  const mergedSubOptions = useMemo(
    () => parseSubProjectsList(subProject ? [...subProjectOptions, subProject] : subProjectOptions),
    [subProjectOptions, subProject]
  );
  const extraLegacyStages = stages.filter(
    (s) => !pipeline.includes(s) && !(STAGE_MODIFIERS as readonly string[]).includes(s)
  );
  const isValidFlow = metrics.validasi_status === 'Sesuai alur';
  const showHoldFields = stages.includes('Hold') || Boolean(mulaiHold) || Boolean(selesaiHold);
  const showRevisiField = stages.includes('Revisi') || durasiRevisi > 0;
  const showLeaderAccControl =
    !metrics.has_hold &&
    (stages.includes('Finishing') || autoKanbanStatus === 'IN_REVIEW' || metrics.progress_pct >= 100 || leaderApproved);

  return (
    <div
      className="space-y-3.5 rounded-[14px] border-2 p-3.5"
      style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
    >
      {/* Header + Live Progress Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex h-6 w-6 items-center justify-center rounded-[7px] border"
            style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)', borderColor: 'var(--border-subtle)' }}
          >
            <Layers className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
            Alur Produksi Media
          </span>
        </div>
        <span
          className="tabular-nums inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
          style={deadlineBadgeStyle(metrics.peringatan_deadline)}
        >
          {metrics.peringatan_deadline} • {metrics.progress_pct}%
        </span>
      </div>

      {/* Animated Progress Bar */}
      <div className="space-y-1">
        <div
          className="h-2.5 w-full overflow-hidden rounded-full border"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="nb-progress-fill h-full"
            style={{
              width: `${metrics.progress_pct}%`,
              backgroundColor: metrics.progress_pct === 100 ? 'var(--success-solid)' : 'var(--accent-solid)'
            }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span style={{ color: isValidFlow ? 'var(--success-solid)' : 'var(--warning-solid)' }} className="font-bold">
            {isValidFlow ? '✓ Sesuai alur' : `⚠ ${metrics.validasi_status}`}
          </span>
          <span className="font-semibold" style={{ color: 'var(--text-helper)' }}>
            Tahap Berikutnya: <strong style={{ color: 'var(--text-primary)' }}>{metrics.tahap_berikutnya}</strong>
          </span>
        </div>
      </div>

      {/* Jenis Tugas + Sub Project + Modul */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div>
          <label htmlFor={`${idPrefix}-jenis`} className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Jenis Tugas
          </label>
          <select
            id={`${idPrefix}-jenis`}
            value={jenisTugas}
            onChange={(e) => onChangeJenis(e.target.value as JenisTugas)}
            className="min-h-[38px] w-full border px-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            {ENUMS.JENIS_TUGAS.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between gap-1">
            <label htmlFor={`${idPrefix}-subproject`} className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Sub Project
            </label>
            <button
              type="button"
              onClick={() => setCustomSubMode((v) => !v)}
              className="text-[11px] font-bold underline"
              style={{ color: 'var(--accent-text)' }}
            >
              {customSubMode ? 'Pilih Daftar' : '+ Kustom'}
            </button>
          </div>
          {customSubMode ? (
            <input
              id={`${idPrefix}-subproject`}
              type="text"
              value={subProject}
              onChange={(e) => onChangeSubProject(e.target.value)}
              placeholder={`Tulis sub project ${jenisTugas || ''}...`}
              className="min-h-[38px] w-full border px-2.5 text-xs font-semibold"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          ) : (
            <select
              id={`${idPrefix}-subproject`}
              value={subProject}
              onChange={(e) => onChangeSubProject(e.target.value)}
              className="min-h-[38px] w-full border px-2.5 text-xs font-semibold"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <option value="">Tanpa Sub Project</option>
              {mergedSubOptions.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-end">
          <label
            className="inline-flex min-h-[38px] w-full cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <input type="checkbox" checked={modul} onChange={(e) => onChangeModul(e.target.checked)} />
            Termasuk Modul (Ya)
          </label>
        </div>
      </div>

      {/* Official Stage Pipeline Chips */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Update Tahap Pengerjaan — {jenisTugas || 'Produksi'}
          </span>
          <span className="tabular-nums text-[10px] font-mono" style={{ color: 'var(--text-helper)' }}>
            {pipeline.filter((st) => stages.includes(st)).length}/{pipeline.length} tahap
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {pipeline.map((st, idx) => {
            const active = stages.includes(st);
            return (
              <button
                key={st}
                type="button"
                onClick={() => onToggleStage(st)}
                className="nb-chip-toggle min-h-[32px] rounded-full border-2 px-3 text-[11px] font-bold"
                style={
                  active
                    ? { backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)', borderColor: 'var(--border-subtle)' }
                    : { backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }
                }
              >
                {active ? '✓ ' : `${idx + 1}. `}
                {st}
              </button>
            );
          })}
          {extraLegacyStages.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onToggleStage(st)}
              className="nb-chip-toggle min-h-[32px] rounded-full border-2 px-3 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)', borderColor: 'var(--border-subtle)' }}
              title="Tahap ini di luar pipeline jenis tugas saat ini — klik untuk menghapus"
            >
              ✕ {st}
            </button>
          ))}
        </div>

        {/* Status Khusus: Revisi & Hold Modifiers */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-helper)' }}>
            Status Khusus:
          </span>
          {STAGE_MODIFIERS.map((mod) => {
            const active = stages.includes(mod);
            const isHold = mod === 'Hold';
            return (
              <button
                key={mod}
                type="button"
                onClick={() => onToggleStage(mod)}
                className="nb-chip-toggle inline-flex min-h-[30px] items-center gap-1 rounded-full border-2 px-2.5 text-[11px] font-extrabold"
                style={
                  active
                    ? isHold
                      ? { backgroundColor: 'var(--warning-soft-bg)', color: 'var(--warning-soft-text)', borderColor: 'var(--border-subtle)' }
                      : { backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)', borderColor: 'var(--border-subtle)' }
                    : { backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }
                }
              >
                {isHold ? <PauseCircle className="h-3 w-3" /> : <RotateCcw className="h-3 w-3" />}
                {active ? `✓ ${mod}` : `+ ${mod}`}
              </button>
            );
          })}
        </div>

        {/* Leader ACC / Reject-Revision Control when Finishing / In Review */}
        {showLeaderAccControl && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border-2 px-3 py-2 text-xs"
            style={{
              backgroundColor: leaderApproved
                ? 'var(--success-soft-bg)'
                : showRevisiField
                  ? 'var(--danger-soft-bg)'
                  : 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)'
            }}
          >
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 shrink-0"
                style={{ color: leaderApproved ? 'var(--success-solid)' : 'var(--text-secondary)' }}
              />
              <div className="flex flex-col">
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  {leaderApproved
                    ? 'Sudah di-ACC Leader (Done)'
                    : showRevisiField
                      ? `In Review — Revisi (+${durasiRevisi || 1} hari kerja)`
                      : 'Tahap Finishing — Menunggu ACC Leader'}
                </span>
                {showRevisiField && !leaderApproved && metrics.effective_due_date && (
                  <span className="font-mono text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Deadline otomatis mundur: {formatDateOnly(metrics.effective_due_date)}
                  </span>
                )}
              </div>
            </div>
            {canLeaderApprove ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {onLeaderRejectRevision && !leaderApproved && (
                  <button
                    type="button"
                    onClick={onLeaderRejectRevision}
                    className="min-h-[30px] rounded-full border-2 border-light-outline bg-light-danger-soft px-3 text-[11px] font-bold text-light-on-danger-soft transition-colors hover:opacity-90 dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft"
                  >
                    Tidak ACC • Revisi (+1h)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onChangeLeaderApproved(!leaderApproved)}
                  className="min-h-[30px] rounded-full border-2 border-light-outline px-3 text-[11px] font-bold transition-colors dark:border-dark-outline"
                  style={
                    leaderApproved
                      ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                      : { backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }
                  }
                >
                  {leaderApproved ? 'Batalkan ACC' : 'ACC Leader → Done'}
                </button>
              </div>
            ) : (
              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-helper)' }}>
                Otorisasi Leader/Admin
              </span>
            )}
          </div>
        )}
      </div>

      {/* Tanggal Mulai Pengerjaan, Durasi Pengerjaan Mandiri & Tanggal Digunakan */}
      <div className={`grid grid-cols-1 gap-2.5 ${hideStartDate ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {!hideStartDate && (
          <div>
            <label htmlFor={`${idPrefix}-tgl-mulai`} className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Tanggal Mulai Pengerjaan
            </label>
            <input
              id={`${idPrefix}-tgl-mulai`}
              type="date"
              value={tanggalMulai}
              onChange={(e) => onChangeTanggalMulai(e.target.value)}
              className="tabular-nums min-h-[38px] w-full border px-2.5 font-mono text-xs"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
        )}
        <div>
          <div className="mb-1 flex items-center justify-between gap-1">
            <label htmlFor={`${idPrefix}-durasi-kerja`} className="block text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Durasi Pengerjaan (hari kerja)
            </label>
            <span className="text-[10px] font-mono" style={{ color: 'var(--text-helper)' }}>
              Std: {getDefaultDurationForJenis(jenisTugas)}h
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Kurangi 1 hari kerja"
              onClick={() => onChangeDurasiPengerjaan(Math.max(1, (durasiPengerjaan || 1) - 1))}
              className="inline-flex h-[38px] w-9 shrink-0 items-center justify-center rounded-[8px] border-2 font-mono text-sm font-extrabold hover:bg-[var(--bg-interactive)]"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              -
            </button>
            <input
              id={`${idPrefix}-durasi-kerja`}
              type="number"
              min={1}
              max={120}
              value={durasiPengerjaan || 1}
              onChange={(e) => onChangeDurasiPengerjaan(Math.max(1, Math.min(120, Math.floor(Number(e.target.value) || 1))))}
              className="tabular-nums min-h-[38px] w-full rounded-[8px] border px-2 text-center font-mono text-xs font-bold"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
            <button
              type="button"
              aria-label="Tambah 1 hari kerja"
              onClick={() => onChangeDurasiPengerjaan(Math.min(120, (durasiPengerjaan || 0) + 1))}
              className="inline-flex h-[38px] w-9 shrink-0 items-center justify-center rounded-[8px] border-2 font-mono text-sm font-extrabold hover:bg-[var(--bg-interactive)]"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              +
            </button>
          </div>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-tgl-digunakan`} className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Tanggal Digunakan
          </label>
          <input
            id={`${idPrefix}-tgl-digunakan`}
            type="date"
            value={tanggalDigunakan}
            onChange={(e) => onChangeTanggalDigunakan(e.target.value)}
            className="tabular-nums min-h-[38px] w-full border px-2.5 font-mono text-xs"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          />
        </div>
      </div>

      {/* Conditional Compact Revisi / Hold Inputs (only shown when active or filled) */}
      {(showRevisiField || showHoldFields) && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {showRevisiField && (
            <div>
              <label htmlFor={`${idPrefix}-revisi`} className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Durasi Revisi (hari)
              </label>
              <input
                id={`${idPrefix}-revisi`}
                type="number"
                min={0}
                value={durasiRevisi}
                onChange={(e) => onChangeDurasiRevisi(Math.max(0, Number(e.target.value) || 0))}
                className="tabular-nums min-h-[36px] w-full border px-2 font-mono text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          )}
          {showHoldFields && (
            <>
              <div>
                <label htmlFor={`${idPrefix}-mhold`} className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Mulai Hold
                </label>
                <input
                  id={`${idPrefix}-mhold`}
                  type="date"
                  value={mulaiHold}
                  onChange={(e) => onChangeMulaiHold(e.target.value)}
                  className="tabular-nums min-h-[36px] w-full border px-2 font-mono text-[11px]"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label htmlFor={`${idPrefix}-shold`} className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Selesai Hold
                </label>
                <input
                  id={`${idPrefix}-shold`}
                  type="date"
                  value={selesaiHold}
                  onChange={(e) => onChangeSelesaiHold(e.target.value)}
                  className="tabular-nums min-h-[36px] w-full border px-2 font-mono text-[11px]"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* Riwayat Tanggal Hold (selalu tampil jelas bila tanggal hold sudah terisi) */}
      {(mulaiHold || selesaiHold) && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-2.5 py-1.5 text-[11px]"
          style={{
            backgroundColor: 'var(--warning-soft-bg)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--warning-soft-text)'
          }}
        >
          <span className="inline-flex items-center gap-1.5 font-bold">
            <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Riwayat Hold:{' '}
              <strong className="font-mono">{mulaiHold ? formatDateOnly(mulaiHold) : '—'}</strong>
              {' → '}
              <strong className="font-mono">{selesaiHold ? formatDateOnly(selesaiHold) : 'Masih berjalan'}</strong>
            </span>
          </span>
          {metrics.hold_hari_kerja > 0 && (
            <span className="tabular-nums rounded-full border border-current/25 px-2 py-0.5 font-mono text-[10px] font-extrabold">
              +{metrics.hold_hari_kerja} hari kerja
            </span>
          )}
        </div>
      )}

      {/* Live Formula Summary for Create Task modal */}
      {!hideStartDate && tanggalMulai && metrics.total_hari_kerja > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-2.5 py-1.5 text-[11px]"
          style={{
            backgroundColor: metrics.hold_hari_kerja > 0 || durasiRevisi > 0 ? 'var(--accent-soft-bg)' : 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)'
          }}
        >
          <span className="font-semibold">
            Tenggat Otomatis ({metrics.total_hari_kerja} hari kerja
            {metrics.hold_hari_kerja > 0 ? ` • +${metrics.hold_hari_kerja}h hold` : ''}
            {durasiRevisi > 0 ? ` • +${durasiRevisi}h revisi` : ''})
          </span>
          <span className="tabular-nums font-mono font-bold" style={{ color: 'var(--text-primary)' }}>
            → {formatDateOnly(metrics.computed_due_date)}
          </span>
        </div>
      )}

      {/* Auto-Computed Priority & Kanban Status Strip (Read-Only) */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border-2 px-3 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-helper)' }}>
            Prioritas Otomatis:
          </span>
          <span
            data-testid={`${idPrefix}-auto-priority`}
            className="rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
            style={{ ...priorityBadgeStyle(autoPriority), borderColor: 'var(--border-subtle)' }}
          >
            {autoPriority}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-helper)' }}>
            Kolom Kanban:
          </span>
          <span
            data-testid={`${idPrefix}-auto-kanban`}
            className="rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
            style={{ backgroundColor: 'var(--accent-soft-bg)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            {TASK_STATUS_LABELS[autoKanbanStatus]}
          </span>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 1. OVERVIEW VIEW (/) — 4 Live Bento KPI + Projects Table/Cards + My Tasks + Activity
 * ============================================================================ */

/* ============================================================================
 * 2. KANBAN BOARD VIEW + TASK DETAIL DRAWER
 * ============================================================================ */

interface KanbanBoardViewProps extends SharedWorkspaceProps {
  documents?: DocumentRecord[];
  onForceRefreshDocs?: () => Promise<void>;
  selectedProjectId: string;
  onSelectProject: (id: string) => void;
  autoOpenCreate?: boolean;
  onConsumeAutoOpenCreate?: () => void;
  initialActiveTaskId?: string | null;
  onConsumeInitialActiveTask?: () => void;
  initialCommentTaskId?: string | null;
  onConsumeInitialCommentTask?: () => void;
  drawersOnly?: boolean;
}

export const KanbanBoardView: React.FC<KanbanBoardViewProps> = ({
  user,
  projects,
  tasks,
  documents = [],
  onForceRefreshDocs,
  activity,
  team,
  selectedProjectId,
  onSelectProject,
  autoOpenCreate = false,
  onConsumeAutoOpenCreate,
  initialActiveTaskId = null,
  onConsumeInitialActiveTask,
  initialCommentTaskId = null,
  onConsumeInitialCommentTask,
  drawersOnly = false,
  onRefreshAll,
  onNotify,
  onConflict,
  onRequestStepUp
}) => {
  const [search, setSearch] = useState('');
  const [filterAssignee, setFilterAssignee] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterSubProject, setFilterSubProject] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [compactCards, setCompactCards] = useState(true);
  const [mobileStatusTab, setMobileStatusTab] = useState<TaskStatus>('TODO');

  const [createOpen, setCreateOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [commentTaskId, setCommentTaskId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingDocLink, setSavingDocLink] = useState(false);

  // Create task form (Synchronized with Production Flow)
  const [newAssignee, setNewAssignee] = useState(user.email);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newJenisTugas, setNewJenisTugas] = useState<JenisTugas>('Animasi');
  const [newSubProject, setNewSubProject] = useState('');
  const [newModul, setNewModul] = useState(false);
  const [newStages, setNewStages] = useState<string[]>([]);
  const [newTanggalMulai, setNewTanggalMulai] = useState(() => getTodayIso());
  const [newTanggalDigunakan, setNewTanggalDigunakan] = useState('');
  const [newDurasi, setNewDurasi] = useState(() => getDefaultDurationForJenis('Animasi'));
  const [newRevisi, setNewRevisi] = useState(0);
  const [newMulaiHold, setNewMulaiHold] = useState('');
  const [newSelesaiHold, setNewSelesaiHold] = useState('');
  const [newLeaderApproved, setNewLeaderApproved] = useState(false);
  const [newGdocsUrl, setNewGdocsUrl] = useState('');

  // Edit task state (Full editable Name, Start Date, Due Date, Document Link + Live Preview, Production Flow)
  const activeTask = useMemo(() => tasks.find((t) => t.id === activeTaskId) || null, [tasks, activeTaskId]);
  const commentTask = useMemo(() => tasks.find((t) => t.id === commentTaskId) || null, [tasks, commentTaskId]);
  const [editTitle, setEditTitle] = useState('');
  const [editAssignee, setEditAssignee] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editGdocsUrl, setEditGdocsUrl] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editDueManual, setEditDueManual] = useState(false);
  const [editJenisTugas, setEditJenisTugas] = useState<JenisTugas>('Animasi');
  const [editSubProject, setEditSubProject] = useState('');
  const [editModul, setEditModul] = useState(false);
  const [editStages, setEditStages] = useState<string[]>([]);
  const [editTanggalMulai, setEditTanggalMulai] = useState('');
  const [editTanggalDigunakan, setEditTanggalDigunakan] = useState('');
  const [editDurasi, setEditDurasi] = useState(0);
  const [editRevisi, setEditRevisi] = useState(0);
  const [editMulaiHold, setEditMulaiHold] = useState('');
  const [editSelesaiHold, setEditSelesaiHold] = useState('');
  const [editLeaderApproved, setEditLeaderApproved] = useState(false);
  const [taskPreviewFullscreen, setTaskPreviewFullscreen] = useState(false);

  const canDeleteTask = user.role === 'LEAD' || user.role === 'ADMIN';
  const canLeaderApprove = user.role === 'LEAD' || user.role === 'ADMIN';

  const sortedTeam = useMemo(
    () => [...team].sort((a, b) => a.full_name.localeCompare(b.full_name, 'id', { sensitivity: 'base' })),
    [team]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0] || null,
    [projects, selectedProjectId]
  );

  const boardSubProjectOptions = useMemo(
    () => getSubProjectOptions('', activeProject?.sub_projects, tasks),
    [activeProject?.sub_projects, tasks]
  );

  const newSubProjectOptions = useMemo(
    () => getSubProjectOptions(newJenisTugas, activeProject?.sub_projects, tasks),
    [newJenisTugas, activeProject?.sub_projects, tasks]
  );

  const editSubProjectOptions = useMemo(
    () => getSubProjectOptions(editJenisTugas, activeProject?.sub_projects, tasks),
    [editJenisTugas, activeProject?.sub_projects, tasks]
  );

  const newAutoStatus = useMemo(
    () =>
      computeAutoKanbanStatus({
        status_stages: newStages,
        mulai_hold: newMulaiHold,
        selesai_hold: newSelesaiHold,
        leader_approved: newLeaderApproved
      }),
    [newStages, newMulaiHold, newSelesaiHold, newLeaderApproved]
  );

  const newTaskMetrics = useMemo(
    () =>
      computeNotionTaskMetrics({
        jenis_tugas: newJenisTugas,
        status: newAutoStatus,
        status_stages: newStages,
        tanggal_mulai: newTanggalMulai,
        durasi_pengerjaan: newDurasi,
        durasi_revisi: newRevisi,
        mulai_hold: newMulaiHold,
        selesai_hold: newSelesaiHold,
        leader_approved: newLeaderApproved
      }),
    [newJenisTugas, newAutoStatus, newStages, newTanggalMulai, newDurasi, newRevisi, newMulaiHold, newSelesaiHold, newLeaderApproved]
  );

  const newAutoPriority = useMemo(
    () =>
      computeAutoPriority({
        status: newAutoStatus,
        tanggal_digunakan: newTanggalDigunakan,
        due_date: newTaskMetrics.computed_due_date
      }),
    [newAutoStatus, newTanggalDigunakan, newTaskMetrics.computed_due_date]
  );

  const newDetectedDocsUrl = useMemo(
    () => newGdocsUrl.trim() || extractGoogleDocsUrl(newDesc),
    [newGdocsUrl, newDesc]
  );

  const editAutoStatus = useMemo(
    () =>
      computeAutoKanbanStatus({
        status: activeTask?.status,
        status_stages: editStages,
        mulai_hold: editMulaiHold,
        selesai_hold: editSelesaiHold,
        leader_approved: editLeaderApproved
      }),
    [activeTask?.status, editStages, editMulaiHold, editSelesaiHold, editLeaderApproved]
  );

  const editTaskMetrics = useMemo(
    () =>
      computeNotionTaskMetrics({
        jenis_tugas: editJenisTugas,
        status: editAutoStatus,
        status_stages: editStages,
        tanggal_mulai: editTanggalMulai,
        durasi_pengerjaan: editDurasi,
        durasi_revisi: editRevisi,
        mulai_hold: editMulaiHold,
        selesai_hold: editSelesaiHold,
        manual_due_date: editDueDate,
        leader_approved: editLeaderApproved
      }),
    [editJenisTugas, editAutoStatus, editStages, editTanggalMulai, editDurasi, editRevisi, editMulaiHold, editSelesaiHold, editDueDate, editLeaderApproved]
  );

  const editAutoPriority = useMemo(
    () =>
      computeAutoPriority({
        status: editAutoStatus,
        tanggal_digunakan: editTanggalDigunakan,
        due_date: editTaskMetrics.effective_due_date
      }),
    [editAutoStatus, editTanggalDigunakan, editTaskMetrics.effective_due_date]
  );

  const activeTaskDocsUrl = useMemo(
    () =>
      normalizeDocUrl(editGdocsUrl) ||
      normalizeDocUrl(activeTask?.gdocs_url) ||
      extractGoogleDocsUrl(editDesc || activeTask?.description),
    [editGdocsUrl, activeTask?.gdocs_url, editDesc, activeTask?.description]
  );
  const savedTaskDocsUrl = useMemo(
    () => normalizeDocUrl(activeTask?.gdocs_url) || extractGoogleDocsUrl(activeTask?.description),
    [activeTask?.gdocs_url, activeTask?.description]
  );
  const isDocLinkSyncedInDocs = useMemo(() => {
    if (!activeTaskDocsUrl) return false;
    const norm = activeTaskDocsUrl.toLowerCase();
    return documents.some((d) => !d.is_archived && normalizeDocUrl(d.gdocs_url).toLowerCase() === norm);
  }, [activeTaskDocsUrl, documents]);
  const isDocLinkDirty = useMemo(
    () => normalizeDocUrl(editGdocsUrl) !== savedTaskDocsUrl,
    [editGdocsUrl, savedTaskDocsUrl]
  );
  const activeTaskPreviewUrl = useMemo(() => toDocumentPreviewUrl(activeTaskDocsUrl), [activeTaskDocsUrl]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (activeProject && t.project_id !== activeProject.id) return false;
      if (filterAssignee && t.assignee_email.toLowerCase() !== filterAssignee.toLowerCase()) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (filterSubProject && String(t.sub_project || '').trim().toLowerCase() !== filterSubProject.toLowerCase()) return false;
      if (overdueOnly && !isTaskOverdue(t)) return false;
      if (q && !(t.task_key + ' ' + t.title + ' ' + t.assignee_name + ' ' + (t.sub_project || '')).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, activeProject, filterAssignee, filterPriority, filterSubProject, overdueOnly, search]);

  const activeTaskEventCount = useMemo(
    () =>
      activeTask
        ? Math.max(
            Number(activeTask.comment_count || 0),
            activity.filter((a) => a.entity_type === 'TASKS' && a.entity_id === activeTask.id).length
          )
        : 0,
    [activity, activeTask]
  );

  const commentTaskEvents = useMemo(
    () => activity.filter((a) => commentTask && a.entity_type === 'TASKS' && a.entity_id === commentTask.id),
    [activity, commentTask]
  );

  function resetCreateForm() {
    setNewAssignee(user.email);
    setNewTitle('');
    setNewDesc('');
    setNewJenisTugas('Animasi');
    setNewSubProject('');
    setNewModul(false);
    setNewStages([]);
    setNewTanggalMulai(getTodayIso());
    setNewTanggalDigunakan('');
    setNewDurasi(getDefaultDurationForJenis('Animasi'));
    setNewRevisi(0);
    setNewMulaiHold('');
    setNewSelesaiHold('');
    setNewLeaderApproved(false);
    setNewGdocsUrl('');
  }

  function openTaskDetail(t: TaskRecord) {
    setActiveTaskId(t.id);
    setEditTitle(t.title || '');
    setEditAssignee(String(t.assignee_email || '').trim().toLowerCase());
    setEditDesc(t.description || '');
    setEditGdocsUrl(String(t.gdocs_url || '').trim() || extractGoogleDocsUrl(t.description));
    setEditDueDate(String(t.due_date || '').slice(0, 10));
    setEditDueManual(t.auto_deadline_rule === 'MANUAL');
    const jenis = (t.jenis_tugas || 'Animasi') as JenisTugas;
    setEditJenisTugas(jenis);
    setEditSubProject(String(t.sub_project || ''));
    setEditModul(Boolean(t.modul));
    setEditStages(String(t.status_stages || '').split(',').map((s) => s.trim()).filter(Boolean));
    setEditTanggalMulai(String(t.tanggal_mulai || t.created_at?.slice(0, 10) || getTodayIso()).slice(0, 10));
    setEditTanggalDigunakan(String(t.tanggal_digunakan || '').slice(0, 10));
    setEditDurasi(Number(t.durasi_pengerjaan ?? getDefaultDurationForJenis(jenis)));
    setEditRevisi(Number(t.durasi_revisi || 0));
    setEditMulaiHold(String(t.mulai_hold || '').trim().slice(0, 10));
    setEditSelesaiHold(String(t.selesai_hold || '').trim().slice(0, 10));
    const taskStagesList = String(t.status_stages || '').split(',').map((s) => s.trim()).filter(Boolean);
    const taskDueIso = String(t.due_date || '').trim().slice(0, 10);
    const hasOngoingRevision = taskStagesList.includes('Revisi') || (Number(t.durasi_revisi || 0) > 0 && Boolean(taskDueIso) && taskDueIso >= getTodayIso());
    const hasOngoingHold = taskStagesList.includes('Hold') || (Boolean(String(t.mulai_hold || '').trim()) && !String(t.selesai_hold || '').trim());
    setEditLeaderApproved(t.status === 'DONE' && !hasOngoingRevision && !hasOngoingHold);
    setTaskPreviewFullscreen(false);
  }

  useEffect(() => {
    if (autoOpenCreate) {
      resetCreateForm();
      setCreateOpen(true);
      onConsumeAutoOpenCreate?.();
    }
  }, [autoOpenCreate, onConsumeAutoOpenCreate]);

  useEffect(() => {
    if (!initialActiveTaskId) return;
    const match = tasks.find((t) => t.id === initialActiveTaskId);
    if (match) {
      openTaskDetail(match);
      onConsumeInitialActiveTask?.();
    }
  }, [initialActiveTaskId, tasks, onConsumeInitialActiveTask]);

  useEffect(() => {
    if (!initialCommentTaskId) return;
    const match = tasks.find((t) => t.id === initialCommentTaskId);
    if (match) {
      setCommentTaskId(match.id);
      onConsumeInitialCommentTask?.();
    }
  }, [initialCommentTaskId, tasks, onConsumeInitialCommentTask]);

  function handleToggleNewStage(stage: string) {
    const active = newStages.includes(stage);
    const nextStages = active ? newStages.filter((x) => x !== stage) : [...newStages, stage];
    setNewStages(nextStages);
    if (!active && stage === 'Revisi' && newRevisi === 0) {
      setNewRevisi(1);
    }
    if (active && stage === 'Revisi') {
      setNewRevisi(0);
    }
    if (!active && stage === 'Hold' && !newMulaiHold) {
      setNewMulaiHold(getTodayIso());
      setNewLeaderApproved(false);
    }
    if (active && stage === 'Hold' && newMulaiHold && !newSelesaiHold) {
      setNewSelesaiHold(getTodayIso());
    }
    if (active && stage === 'Finishing') {
      setNewLeaderApproved(false);
    }
  }

  function enableAutoDeadlineForEdit() {
    setEditDueManual(false);
    if (editDurasi <= 0) {
      setEditDurasi(getDefaultDurationForJenis(editJenisTugas));
    }
  }

  function handleToggleEditStage(stage: string) {
    const active = editStages.includes(stage);
    const nextStages = active ? editStages.filter((x) => x !== stage) : [...editStages, stage];
    setEditStages(nextStages);
    if (stage === 'Revisi' || stage === 'Hold') {
      enableAutoDeadlineForEdit();
      if (!active) {
        setEditLeaderApproved(false);
      }
    }
    if (!active && stage === 'Revisi' && editRevisi === 0) {
      setEditRevisi(1);
    }
    if (active && stage === 'Revisi') {
      setEditRevisi(0);
    }
    if (!active && stage === 'Hold' && !editMulaiHold) {
      setEditMulaiHold(getTodayIso());
      setEditLeaderApproved(false);
    }
    if (active && stage === 'Hold' && editMulaiHold && !editSelesaiHold) {
      setEditSelesaiHold(getTodayIso());
    }
    if (active && stage === 'Finishing') {
      setEditLeaderApproved(false);
    }
  }

  function handleLeaderRejectNewRevision() {
    setNewLeaderApproved(false);
    setNewStages((prev) => {
      const cleaned = prev.filter((x) => x !== 'Hold');
      if (!cleaned.includes('Finishing')) cleaned.push('Finishing');
      if (!cleaned.includes('Revisi')) cleaned.push('Revisi');
      return cleaned;
    });
    setNewRevisi((prev) => Math.max(0, Number(prev || 0)) + 1);
  }

  function handleLeaderRejectEditRevision() {
    enableAutoDeadlineForEdit();
    setEditLeaderApproved(false);
    setEditStages((prev) => {
      const cleaned = prev.filter((x) => x !== 'Hold');
      if (!cleaned.includes('Finishing')) cleaned.push('Finishing');
      if (!cleaned.includes('Revisi')) cleaned.push('Revisi');
      return cleaned;
    });
    setEditRevisi((prev) => Math.max(0, Number(prev || 0)) + 1);
  }

  async function ensureTaskDocSyncedToDocuments(
    taskInfo: {
      project_id: string;
      task_key?: string;
      title: string;
      jenis_tugas?: string;
      sub_project?: string;
    },
    rawDocUrl: string,
    backendSyncedDoc?: DocumentRecord | null
  ): Promise<boolean> {
    const cleanUrl = normalizeDocUrl(rawDocUrl);
    if (!cleanUrl) return false;
    if (backendSyncedDoc?.id) {
      await onForceRefreshDocs?.();
      return true;
    }
    const normTarget = cleanUrl.toLowerCase();
    let pool = documents;
    if (pool.length === 0) {
      const listRes = await callGas<{ items?: DocumentRecord[] }>('docs.list', {});
      if (isEnvelopeOk(listRes) && Array.isArray(listRes.data?.items)) {
        pool = listRes.data.items;
      }
    }
    const alreadyExists = pool.some(
      (d) => !d.is_archived && normalizeDocUrl(d.gdocs_url).toLowerCase() === normTarget
    );
    if (alreadyExists) {
      await onForceRefreshDocs?.();
      return true;
    }
    const targetProject = taskInfo.project_id || projects[0]?.id || 'PRJ-NOTION-ANIM';
    const tags = [taskInfo.task_key, taskInfo.jenis_tugas, taskInfo.sub_project].filter(Boolean).join(', ');
    const createDocRes = await callGas<{ item?: DocumentRecord }>('docs.create', {
      project_id: targetProject,
      title: taskInfo.title || 'Dokumen Tugas',
      category: taskInfo.jenis_tugas || 'Tugas',
      gdocs_url: cleanUrl,
      tags,
      status: 'PUBLISHED',
      content_markdown: `Dokumen terhubung otomatis dari tugas ${taskInfo.task_key || ''} — ${taskInfo.title}`.trim()
    });
    if (isEnvelopeOk(createDocRes)) {
      await onForceRefreshDocs?.();
      return true;
    }
    return false;
  }

  async function handleQuickSaveDocLink() {
    if (!activeTask || savingDocLink || saving) return;
    const rawInput = editGdocsUrl.trim();
    const cleanDocUrl = rawInput ? normalizeDocUrl(rawInput) : '';
    if (rawInput && !cleanDocUrl) {
      onNotify({
        variant: 'warning',
        title: 'Format link belum valid',
        description: 'Pastikan link diawali https:// (mis. https://docs.google.com/...)'
      });
      return;
    }
    setSavingDocLink(true);
    try {
      const res = await callGas<{ item?: TaskRecord; syncedDoc?: DocumentRecord | null; latestRecord?: TaskRecord }>(
        'tasks.update',
        {
          id: activeTask.id,
          expected_updated_at: activeTask.updated_at,
          gdocs_url: cleanDocUrl
        }
      );
      if (isEnvelopeOk(res)) {
        setEditGdocsUrl(cleanDocUrl);
        let synced = false;
        if (cleanDocUrl) {
          synced = await ensureTaskDocSyncedToDocuments(
            {
              project_id: activeTask.project_id,
              task_key: activeTask.task_key,
              title: editTitle.trim() || activeTask.title,
              jenis_tugas: editJenisTugas || activeTask.jenis_tugas,
              sub_project: editSubProject.trim() || activeTask.sub_project
            },
            cleanDocUrl,
            res.data?.syncedDoc
          );
        }
        await onRefreshAll();
        onNotify({
          variant: 'success',
          title: cleanDocUrl ? 'Link dokumen tersimpan permanen' : 'Link dokumen dihapus',
          description: synced ? 'Otomatis masuk ke halaman Dokumen & siap dipratinjau.' : undefined
        });
      } else if (res.code === 'CONFLICT') {
        onConflict(`Tugas ${activeTask.task_key}`, res.message, (res.data as { latestRecord?: TaskRecord })?.latestRecord?.updated_at);
      } else {
        onNotify({ variant: 'error', title: 'Gagal menyimpan link dokumen', description: res.message });
      }
    } finally {
      setSavingDocLink(false);
    }
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !newTitle.trim()) return;
    setSaving(true);
    try {
      const effectiveDue = newTaskMetrics.computed_due_date || undefined;
      const officialProjectId = getOfficialProjectIdForJenis(newJenisTugas);
      const targetProjectId = projects.some((p) => p.id === officialProjectId)
        ? officialProjectId
        : activeProject?.id || officialProjectId;

      const cleanNewDocUrl = normalizeDocUrl(newGdocsUrl) || extractGoogleDocsUrl(newDesc);
      const res = await callGas<{ item?: TaskRecord; syncedDoc?: DocumentRecord | null }>('tasks.create', {
        project_id: targetProjectId,
        title: newTitle.trim(),
        description: newDesc.trim(),
        priority: newAutoPriority,
        status: newAutoStatus,
        assignee_email: newAssignee,
        due_date: effectiveDue,
        auto_deadline_rule: 'CUSTOM_SLA',
        jenis_tugas: newJenisTugas,
        sub_project: newSubProject.trim(),
        modul: newModul,
        status_stages: newStages.join(', '),
        tanggal_mulai: newTanggalMulai,
        tanggal_digunakan: newTanggalDigunakan,
        durasi_pengerjaan: newDurasi,
        durasi_revisi: newRevisi,
        mulai_hold: newMulaiHold,
        selesai_hold: newSelesaiHold,
        hold_hari_kerja: newTaskMetrics.hold_hari_kerja,
        progress_pct: newTaskMetrics.progress_pct,
        tahap_berikutnya: newTaskMetrics.tahap_berikutnya,
        validasi_status: newTaskMetrics.validasi_status,
        peringatan_deadline: newTaskMetrics.peringatan_deadline,
        gdocs_url: cleanNewDocUrl
      });
      if (isEnvelopeOk(res)) {
        if (cleanNewDocUrl) {
          await ensureTaskDocSyncedToDocuments(
            {
              project_id: res.data?.item?.project_id || targetProjectId,
              task_key: res.data?.item?.task_key,
              title: newTitle.trim(),
              jenis_tugas: newJenisTugas,
              sub_project: newSubProject.trim()
            },
            cleanNewDocUrl,
            res.data?.syncedDoc
          );
        }
        setCreateOpen(false);
        onConsumeAutoOpenCreate?.();
        resetCreateForm();
        onNotify({
          variant: 'success',
          title: 'Tugas baru berhasil disimpan',
          description: cleanNewDocUrl
            ? `Prioritas ${newAutoPriority} • Link dokumen otomatis masuk ke halaman Dokumen`
            : `Prioritas ${newAutoPriority} • Kanban ${TASK_STATUS_LABELS[newAutoStatus]}`
        });
        await onRefreshAll();
      } else {
        onNotify({ variant: 'error', title: 'Gagal membuat tugas', description: res.message });
      }
    } finally {
      setSaving(false);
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
    if (!activeTask || saving || !editTitle.trim()) return;
    setSaving(true);
    try {
      const effectiveDue = editDueManual && editDueDate
        ? editDueDate
        : (editTaskMetrics.computed_due_date || editDueDate);
      const effectiveRule = editDueManual && editDueDate ? 'MANUAL' : 'CUSTOM_SLA';
      const rawDocInput = editGdocsUrl.trim();
      const cleanDocUrl = rawDocInput ? normalizeDocUrl(rawDocInput) : extractGoogleDocsUrl(editDesc);
      if (rawDocInput && !cleanDocUrl) {
        onNotify({
          variant: 'warning',
          title: 'Format link dokumen belum valid',
          description: 'Awali link dengan https:// (mis. https://docs.google.com/...)'
        });
        return;
      }

      const res = await callGas<{ item?: TaskRecord; syncedDoc?: DocumentRecord | null; latestRecord?: TaskRecord }>('tasks.update', {
        id: activeTask.id,
        expected_updated_at: activeTask.updated_at,
        title: editTitle.trim(),
        description: editDesc.trim(),
        gdocs_url: cleanDocUrl,
        priority: editAutoPriority,
        status: editAutoStatus,
        assignee_email: editAssignee,
        due_date: effectiveDue,
        auto_deadline_rule: effectiveRule,
        jenis_tugas: editJenisTugas,
        sub_project: editSubProject.trim(),
        modul: editModul,
        status_stages: (editLeaderApproved ? editStages.filter((s) => s !== 'Revisi' && s !== 'Hold') : editStages).join(', '),
        tanggal_mulai: editTanggalMulai,
        tanggal_digunakan: editTanggalDigunakan,
        durasi_pengerjaan: editDurasi,
        durasi_revisi: editRevisi,
        mulai_hold: editMulaiHold,
        selesai_hold: editSelesaiHold,
        hold_hari_kerja: editTaskMetrics.hold_hari_kerja,
        progress_pct: editTaskMetrics.progress_pct,
        tahap_berikutnya: editTaskMetrics.tahap_berikutnya,
        validasi_status: editTaskMetrics.validasi_status,
        peringatan_deadline: editTaskMetrics.peringatan_deadline
      });

      if (isEnvelopeOk(res)) {
        const updatedItem = res.data?.item;
        if (updatedItem && updatedItem.status !== editAutoStatus) {
          await callGas('tasks.moveStatus', {
            id: activeTask.id,
            expected_updated_at: updatedItem.updated_at || activeTask.updated_at,
            status: editAutoStatus
          });
        }
        let docSynced = false;
        if (cleanDocUrl) {
          docSynced = await ensureTaskDocSyncedToDocuments(
            {
              project_id: activeTask.project_id,
              task_key: activeTask.task_key,
              title: editTitle.trim(),
              jenis_tugas: editJenisTugas,
              sub_project: editSubProject.trim()
            },
            cleanDocUrl,
            res.data?.syncedDoc
          );
        }
        setActiveTaskId(null);
        onConsumeInitialActiveTask?.();
        onNotify({
          variant: 'success',
          title: `Alur produksi ${activeTask.task_key} diperbarui`,
          description: docSynced
            ? `Tersimpan & link dokumen otomatis masuk ke halaman Dokumen`
            : `Prioritas ${editAutoPriority} • Kanban ${TASK_STATUS_LABELS[editAutoStatus]}`
        });
        await onRefreshAll();
      } else if (res.code === 'CONFLICT') {
        onConflict(`Tugas ${activeTask.task_key}`, res.message, (res.data as { latestRecord?: TaskRecord })?.latestRecord?.updated_at);
      } else {
        onNotify({ variant: 'error', title: 'Gagal memperbarui tugas', description: res.message });
      }
    } finally {
      setSaving(false);
    }
  }

  function handleExportCsv() {
    const header = [
      'task_key',
      'title',
      'jenis_tugas',
      'sub_project',
      'status',
      'priority',
      'assignee_name',
      'tanggal_mulai',
      'durasi_pengerjaan',
      'durasi_revisi',
      'hold_hari_kerja',
      'due_date',
      'progress_pct'
    ];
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
    const pct = Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
    const hasHold = Number(t.hold_hari_kerja || 0) > 0 || String(t.status_stages || '').includes('Hold');
    const hasRevisi = Number(t.durasi_revisi || 0) > 0 || String(t.status_stages || '').includes('Revisi');
    return (
      <div
        key={t.id}
        className="nb-interactive-card space-y-2 rounded-[8px] border p-3 shadow-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => openTaskDetail(t)}
            className="font-mono text-xs font-semibold hover:underline"
            style={{ color: 'var(--accent-text)' }}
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

        {/* Compact Notion Pipeline Progress + Hold/Revisi Badges */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[10px]" style={{ color: 'var(--text-helper)' }}>
            <span className="truncate font-semibold">
              {t.jenis_tugas || 'Tugas'}
              {t.sub_project ? ` · ${t.sub_project}` : ''}
            </span>
            <span className="tabular-nums font-mono font-bold">{pct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full border" style={{ backgroundColor: 'var(--bg-interactive)', borderColor: 'var(--border-subtle)' }}>
            <div className="nb-progress-fill h-full" style={{ width: `${pct}%`, backgroundColor: pct === 100 ? 'var(--success-solid)' : 'var(--accent-solid)' }} />
          </div>
          {(hasHold || hasRevisi) && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {hasHold && (
                <span
                  className="tabular-nums rounded-full px-1.5 py-0.5 text-[9px] font-extrabold"
                  style={{ backgroundColor: 'var(--warning-soft-bg)', color: 'var(--warning-soft-text)' }}
                >
                  Hold {t.hold_hari_kerja ? `${t.hold_hari_kerja}h` : 'Aktif'}
                </span>
              )}
              {hasRevisi && (
                <span
                  className="tabular-nums rounded-full px-1.5 py-0.5 text-[9px] font-extrabold"
                  style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}
                >
                  Revisi {t.durasi_revisi ? `+${t.durasi_revisi}h` : ''}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[11px]" style={{ color: 'var(--text-helper)' }}>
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
            value={t.status === 'BACKLOG' ? 'TODO' : t.status}
            onChange={(e) => handleMoveStatus(t, e.target.value as TaskStatus)}
            className="min-h-[32px] rounded-[4px] border px-1.5 text-[11px]"
            style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            {VISIBLE_KANBAN_STATUSES.map((st) => (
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
    <div className={drawersOnly ? '' : 'space-y-4'}>
      {!drawersOnly && (
        <>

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
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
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
          <option value="">Semua Penanggung Jawab (A–Z)</option>
          {sortedTeam.map((m) => (
            <option key={m.id} value={m.email}>
              {m.full_name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter sub project"
          value={filterSubProject}
          onChange={(e) => setFilterSubProject(e.target.value)}
          className="min-h-[36px] rounded-[4px] border px-2.5 text-xs"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <option value="">Semua Sub Project</option>
          {boardSubProjectOptions.map((sp) => (
            <option key={sp} value={sp}>
              {sp}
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
          {VISIBLE_KANBAN_STATUSES.map((st) => {
            const count = filteredTasks.filter((t) => (t.status === 'BACKLOG' ? 'TODO' : t.status) === st).length;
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
          {filteredTasks.filter((t) => (t.status === 'BACKLOG' ? 'TODO' : t.status) === mobileStatusTab).map(renderTaskCard)}
          {filteredTasks.filter((t) => (t.status === 'BACKLOG' ? 'TODO' : t.status) === mobileStatusTab).length === 0 && (
            <p className="rounded-[8px] border p-6 text-center text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }}>
              Tidak ada tugas di kolom {TASK_STATUS_LABELS[mobileStatusTab]}.
            </p>
          )}
        </div>
      </div>

      {/* Desktop 4-Column Compact Kanban Board (fixed height internal scroll + DONE capped at 8, NO Backlog) */}
      <div className="hidden gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-4">
        {VISIBLE_KANBAN_STATUSES.map((st) => {
          const colTasks = filteredTasks.filter((t) => (t.status === 'BACKLOG' ? 'TODO' : t.status) === st);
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

        </>
      )}
      {/* Create Task Drawer (Wide — Synced with Notion Production Flow) */}
      <SlideOverDrawer
        open={createOpen}
        wide
        title="Tambah Tugas Baru"
        subtitle="Isi data tugas dan alur produksi — prioritas & kolom Kanban terisi otomatis"
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreateTask} className="space-y-4">
          {/* 1. Penanggung Jawab */}
          <div>
            <label htmlFor="tsk-assignee" className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Penanggung Jawab (A–Z)
            </label>
            <select
              id="tsk-assignee"
              value={newAssignee}
              onChange={(e) => setNewAssignee(e.target.value)}
              className="min-h-[40px] w-full rounded-[8px] border-2 px-2.5 text-sm font-semibold"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <option value="">Belum ditentukan</option>
              {sortedTeam.map((m) => (
                <option key={m.id} value={m.email}>
                  {m.full_name}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Nama / Judul Tugas */}
          <div>
            <label htmlFor="tsk-title" className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Nama / Judul Tugas
            </label>
            <input
              id="tsk-title"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Contoh: Animasi Modul Cahaya & Optik Bab 3"
              className="min-h-[40px] w-full rounded-[8px] border-2 px-3 text-sm font-medium"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>

          {/* 3. Deskripsi / Catatan (bisa diisi link dokumen Google Docs) */}
          <div className="space-y-2">
            <label htmlFor="tsk-desc" className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Deskripsi / Catatan (Tempel link Google Docs di sini)
            </label>
            <textarea
              id="tsk-desc"
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Catatan brief atau tempel tautan https://docs.google.com/document/d/... agar terhubung langsung ke dokumen"
              className="w-full rounded-[8px] border-2 p-2.5 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>

          {/* 3b. Link Dokumen (Otomatis masuk ke halaman Dokumen) */}
          <div className="space-y-1.5">
            <label htmlFor="tsk-gdocs" className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Link Dokumen Google Docs / Drive (Opsional — otomatis ditambahkan ke halaman Dokumen)
            </label>
            <input
              id="tsk-gdocs"
              type="url"
              value={newGdocsUrl}
              onChange={(e) => setNewGdocsUrl(e.target.value)}
              placeholder="https://docs.google.com/document/d/.../edit atau link Google Drive"
              className="min-h-[38px] w-full rounded-[8px] border-2 px-3 font-mono text-xs"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
            {newDetectedDocsUrl && (
              <div
                className="flex items-center justify-between gap-2 rounded-[10px] border px-3 py-1.5 text-xs"
                style={{ backgroundColor: 'var(--accent-soft-bg)', borderColor: 'var(--border-subtle)' }}
              >
                <span className="inline-flex min-w-0 items-center gap-1.5 font-bold" style={{ color: 'var(--text-primary)' }}>
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Akan disinkronkan otomatis ke halaman Dokumen</span>
                </span>
                <a
                  href={newDetectedDocsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-light-outline bg-light-surface px-2.5 py-0.5 text-[11px] font-bold text-light-on-surface hover:bg-accent hover:text-on-accent dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
                >
                  <span>Buka</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>

          {/* 4. Alur Produksi Media */}
          <NotionWorkflowPanel
            idPrefix="new"
            jenisTugas={newJenisTugas}
            onChangeJenis={(nextJenis) => {
              setNewJenisTugas(nextJenis);
              setNewDurasi(getDefaultDurationForJenis(nextJenis));
              const nextPipeline = getPipelineForJenis(nextJenis);
              setNewStages((prev) =>
                prev.filter(
                  (st) => nextPipeline.includes(st) || (STAGE_MODIFIERS as readonly string[]).includes(st)
                )
              );
            }}
            subProject={newSubProject}
            onChangeSubProject={setNewSubProject}
            subProjectOptions={newSubProjectOptions}
            modul={newModul}
            onChangeModul={setNewModul}
            stages={newStages}
            onToggleStage={handleToggleNewStage}
            tanggalMulai={newTanggalMulai}
            onChangeTanggalMulai={setNewTanggalMulai}
            tanggalDigunakan={newTanggalDigunakan}
            onChangeTanggalDigunakan={setNewTanggalDigunakan}
            durasiPengerjaan={newDurasi}
            onChangeDurasiPengerjaan={setNewDurasi}
            durasiRevisi={newRevisi}
            onChangeDurasiRevisi={setNewRevisi}
            mulaiHold={newMulaiHold}
            onChangeMulaiHold={setNewMulaiHold}
            selesaiHold={newSelesaiHold}
            onChangeSelesaiHold={setNewSelesaiHold}
            leaderApproved={newLeaderApproved}
            onChangeLeaderApproved={setNewLeaderApproved}
            onLeaderRejectRevision={handleLeaderRejectNewRevision}
            canLeaderApprove={canLeaderApprove}
            autoPriority={newAutoPriority}
            autoKanbanStatus={newAutoStatus}
            metrics={newTaskMetrics}
          />

          <div className="flex items-center justify-between gap-2 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-[40px] rounded-full border-2 px-4 text-xs font-bold hover:bg-[var(--bg-interactive)]"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-light-outline bg-accent px-5 text-xs font-bold text-on-accent nb-shadow-sm nb-press disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan Tugas
            </button>
          </div>
        </form>
      </SlideOverDrawer>

      {/* Improved Task Edit Slide-Over Drawer (Editable Name, Start & Due Date, Document Link + Live Preview) */}
      <SlideOverDrawer
        open={Boolean(activeTask)}
        wide
        receded={Boolean(commentTask || taskPreviewFullscreen)}
        title={activeTask ? `Edit Tugas • ${activeTask.task_key}` : ''}
        subtitle={
          activeTask
            ? `${activeTask.assignee_name || activeTask.assignee_email || 'Belum ditugaskan'} • Diperbarui ${formatDateOnly(activeTask.updated_at)}`
            : ''
        }
        onClose={() => {
          setTaskPreviewFullscreen(false);
          setActiveTaskId(null);
        }}
      >
        {activeTask && (
          <form onSubmit={handleUpdateTask} className="space-y-4">
            {/* Top Utility Strip: Quick Comments Trigger */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold"
                style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                {activeTask.task_key} • {TASK_STATUS_LABELS[editAutoStatus]}
              </span>
              <button
                type="button"
                onClick={() => setCommentTaskId(activeTask.id)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-light-surface-variant px-3.5 text-xs font-bold text-light-on-surface nb-shadow-sm transition-transform hover:-translate-y-0.5 dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Komentar ({activeTaskEventCount})</span>
              </button>
            </div>

            {/* Section 1: Nama Tugas & Jadwal (Start Date + Due Date) */}
            <div
              className="space-y-3 rounded-[14px] border-2 p-3.5"
              style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <label htmlFor="edit-task-title" className="mb-1 block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                  Nama Tugas
                </label>
                <input
                  id="edit-task-title"
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Tulis nama tugas..."
                  className="min-h-[42px] w-full rounded-[10px] border-2 px-3 text-[15px] font-bold"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                    Penanggung Jawab (Personel)
                  </span>
                  <span className="text-[10px] font-semibold" style={{ color: 'var(--text-helper)' }}>
                    Seluruh tim dapat mengoreksi jika salah pilih
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {team
                    .filter((m) => m.status === 'ACTIVE')
                    .map((member) => {
                      const mEmail = member.email.trim().toLowerCase();
                      const selected = editAssignee.trim().toLowerCase() === mEmail;
                      return (
                        <button
                          key={member.id || mEmail}
                          type="button"
                          onClick={() => setEditAssignee(mEmail)}
                          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border-2 py-0.5 pl-1 pr-2.5 text-xs font-bold transition-all ${
                            selected
                              ? 'border-light-outline bg-light-primary text-accent nb-shadow-sm dark:border-dark-outline dark:bg-dark-forest'
                              : 'border-light-outline/30 bg-light-surface text-light-on-surface hover:border-light-outline dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface'
                          }`}
                        >
                          <MemberAvatar name={member.full_name} email={member.email} size="xs" />
                          <span>{member.full_name}</span>
                        </button>
                      );
                    })}
                  <button
                    type="button"
                    onClick={() => setEditAssignee('')}
                    className={`inline-flex min-h-[34px] items-center rounded-full border-2 px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                      !editAssignee
                        ? 'border-light-outline bg-light-primary text-accent dark:border-dark-outline dark:bg-dark-forest'
                        : 'border-dashed border-light-outline/40 bg-transparent text-light-helper hover:border-light-outline dark:border-dark-outline dark:text-dark-helper'
                    }`}
                  >
                    Belum ditugaskan
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-start-date" className="mb-1 flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tanggal Mulai (Start Date)</span>
                  </label>
                  <input
                    id="edit-start-date"
                    type="date"
                    value={editTanggalMulai}
                    onChange={(e) => {
                      setEditTanggalMulai(e.target.value);
                      enableAutoDeadlineForEdit();
                    }}
                    className="tabular-nums min-h-[40px] w-full rounded-[10px] border-2 px-2.5 font-mono text-xs font-semibold"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label htmlFor="edit-due-date" className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tanggal Tenggat (Due Date)</span>
                    </label>
                    {editDueManual && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditDueManual(false);
                          if (editTaskMetrics.computed_due_date) setEditDueDate(editTaskMetrics.computed_due_date);
                        }}
                        className="text-[10px] font-bold underline"
                        style={{ color: 'var(--accent-text)' }}
                      >
                        Reset Otomatis
                      </button>
                    )}
                  </div>
                  <input
                    id="edit-due-date"
                    type="date"
                    value={editDueManual ? editDueDate : (editTaskMetrics.computed_due_date || editDueDate)}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setEditDueDate(nextVal);
                      setEditDueManual(Boolean(nextVal));
                      if (nextVal && nextVal >= getTodayIso() && editRevisi > 0) {
                        setEditLeaderApproved(false);
                      }
                    }}
                    className="tabular-nums min-h-[40px] w-full rounded-[10px] border-2 px-2.5 font-mono text-xs font-semibold"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              {editTanggalMulai && editTaskMetrics.total_hari_kerja > 0 && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-2.5 py-1.5 text-[11px]"
                  style={{
                    backgroundColor: editTaskMetrics.hold_hari_kerja > 0 || editRevisi > 0 ? 'var(--accent-soft-bg)' : 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)'
                  }}
                >
                  <span className="font-semibold">
                    Rumus Tenggat:{' '}
                    <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
                      {editTaskMetrics.total_hari_kerja - editTaskMetrics.hold_hari_kerja - (editStages.includes('Revisi') && editRevisi <= 0 ? 1 : editRevisi)}h kerja
                    </strong>
                    {editTaskMetrics.hold_hari_kerja > 0 && (
                      <>
                        {' + '}
                        <strong className="font-mono" style={{ color: 'var(--warning-solid)' }}>
                          {editTaskMetrics.hold_hari_kerja}h hold
                        </strong>
                      </>
                    )}
                    {(editRevisi > 0 || editStages.includes('Revisi')) && (
                      <>
                        {' + '}
                        <strong className="font-mono" style={{ color: 'var(--danger-solid)' }}>
                          {editStages.includes('Revisi') && editRevisi <= 0 ? 1 : editRevisi}h revisi
                        </strong>
                      </>
                    )}
                    {' = '}
                    <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
                      {editTaskMetrics.total_hari_kerja} hari kerja
                    </strong>
                  </span>
                  <span className="tabular-nums font-mono font-bold" style={{ color: 'var(--text-primary)' }}>
                    {editDueManual ? 'Manual' : `→ ${formatDateOnly(editTaskMetrics.computed_due_date)}`}
                  </span>
                </div>
              )}

              {(editMulaiHold || editSelesaiHold) && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-2.5 py-1.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--warning-soft-bg)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--warning-soft-text)'
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Hold: <strong className="font-mono">{editMulaiHold ? formatDateOnly(editMulaiHold) : '—'}</strong>
                      {' → '}
                      <strong className="font-mono">{editSelesaiHold ? formatDateOnly(editSelesaiHold) : 'Belum selesai'}</strong>
                    </span>
                  </span>
                  {editTaskMetrics.hold_hari_kerja > 0 && (
                    <span className="tabular-nums font-mono font-extrabold">
                      {editTaskMetrics.hold_hari_kerja} hari kerja
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Section 2: Link Dokumen Terkait + Pratinjau Langsung (Auto-sync ke halaman Dokumen) */}
            <div
              className="space-y-2.5 rounded-[14px] border-2 p-3.5"
              style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="edit-task-gdocs" className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Link Dokumen Tugas</span>
                </label>
                {isDocLinkDirty ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-warning-soft px-2 py-0.5 text-[10px] font-bold text-light-on-warning-soft dark:border-dark-outline dark:bg-dark-warning-soft dark:text-dark-on-warning-soft">
                    Belum disimpan
                  </span>
                ) : activeTaskDocsUrl ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-success-soft px-2 py-0.5 text-[10px] font-bold text-light-on-success-soft dark:border-dark-outline dark:bg-dark-success-soft dark:text-dark-on-success-soft">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>{isDocLinkSyncedInDocs ? 'Tersimpan & di Dokumen' : 'Tersimpan permanen'}</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold" style={{ color: 'var(--text-helper)' }}>
                    Otomatis masuk ke halaman Dokumen
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="edit-task-gdocs"
                  type="text"
                  inputMode="url"
                  value={editGdocsUrl}
                  onChange={(e) => setEditGdocsUrl(e.target.value)}
                  placeholder="https://docs.google.com/document/d/.../edit atau link Google Drive"
                  className="min-h-[38px] min-w-[200px] flex-1 rounded-[10px] border-2 px-3 font-mono text-xs"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  disabled={savingDocLink || saving || (!isDocLinkDirty && isDocLinkSyncedInDocs)}
                  onClick={() => void handleQuickSaveDocLink()}
                  className="nb-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-3.5 text-xs font-bold text-on-accent nb-shadow-sm disabled:opacity-50 dark:border-dark-outline"
                >
                  {savingDocLink ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  <span>{isDocLinkDirty ? 'Simpan Link' : 'Sinkronkan'}</span>
                </button>
                {activeTaskPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => setTaskPreviewFullscreen(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-light-primary px-3 text-xs font-bold text-accent dark:border-dark-outline dark:bg-dark-forest"
                  >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Layar Penuh</span>
                  </button>
                )}
              </div>

              {activeTaskPreviewUrl ? (
                <div className="overflow-hidden rounded-[12px] border-2 border-light-outline bg-white dark:border-dark-outline">
                  <div className="flex items-center justify-between border-b border-light-outline/20 bg-light-accent-soft px-3 py-1.5 dark:bg-dark-accent-soft">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-light-on-accent-soft dark:text-accent">
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pratinjau Dokumen Langsung</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setTaskPreviewFullscreen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-light-on-accent-soft underline underline-offset-2 dark:text-accent"
                    >
                      <span>Perbesar</span>
                      <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                  <iframe
                    title={`Pratinjau dokumen ${editTitle || activeTask.title}`}
                    src={activeTaskPreviewUrl}
                    className="h-[300px] w-full bg-white"
                    loading="lazy"
                  />
                </div>
              ) : editGdocsUrl.trim() ? (
                <p className="text-[11px] font-semibold" style={{ color: 'var(--warning-solid)' }}>
                  Gunakan tautan Google Docs, Sheets, Slides, atau Google Drive agar pratinjau dapat ditampilkan langsung.
                </p>
              ) : null}
            </div>

            {/* Section 3: Alur Produksi Media */}
            <NotionWorkflowPanel
              idPrefix="edit"
              hideStartDate
              jenisTugas={editJenisTugas}
              onChangeJenis={(nextJenis) => {
                const prevDefault = getDefaultDurationForJenis(editJenisTugas);
                setEditJenisTugas(nextJenis);
                if (editDurasi === 0 || editDurasi === prevDefault) {
                  setEditDurasi(getDefaultDurationForJenis(nextJenis));
                }
              }}
              subProject={editSubProject}
              onChangeSubProject={setEditSubProject}
              subProjectOptions={editSubProjectOptions}
              modul={editModul}
              onChangeModul={setEditModul}
              stages={editStages}
              onToggleStage={handleToggleEditStage}
              tanggalMulai={editTanggalMulai}
              onChangeTanggalMulai={(val) => {
                setEditTanggalMulai(val);
                enableAutoDeadlineForEdit();
              }}
              tanggalDigunakan={editTanggalDigunakan}
              onChangeTanggalDigunakan={setEditTanggalDigunakan}
              durasiPengerjaan={editDurasi}
              onChangeDurasiPengerjaan={(val) => {
                setEditDurasi(val);
                setEditDueManual(false);
              }}
              durasiRevisi={editRevisi}
              onChangeDurasiRevisi={(val) => {
                setEditRevisi(val);
                enableAutoDeadlineForEdit();
                if (val > 0) setEditLeaderApproved(false);
              }}
              mulaiHold={editMulaiHold}
              onChangeMulaiHold={(val) => {
                setEditMulaiHold(val);
                enableAutoDeadlineForEdit();
              }}
              selesaiHold={editSelesaiHold}
              onChangeSelesaiHold={(val) => {
                setEditSelesaiHold(val);
                enableAutoDeadlineForEdit();
              }}
              leaderApproved={editLeaderApproved}
              onChangeLeaderApproved={setEditLeaderApproved}
              onLeaderRejectRevision={handleLeaderRejectEditRevision}
              canLeaderApprove={canLeaderApprove}
              autoPriority={editAutoPriority}
              autoKanbanStatus={editAutoStatus}
              metrics={editTaskMetrics}
            />

            {/* Section 4: Catatan / Deskripsi Tugas */}
            <div>
              <label htmlFor="edit-task-desc" className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Catatan Tugas
              </label>
              <textarea
                id="edit-task-desc"
                rows={2}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="Tambahkan catatan singkat atau brief pengerjaan..."
                className="w-full rounded-[10px] border-2 p-2.5 text-xs leading-relaxed"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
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
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-light-danger-soft px-3.5 text-xs font-bold text-light-on-danger-soft dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft"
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
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-light-outline bg-accent px-5 text-xs font-bold text-on-accent nb-shadow-sm nb-press disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Perubahan
                </button>
              </div>
            </form>
        )}
      </SlideOverDrawer>

      {/* Full-Screen Document Preview Overlay from Task Edit */}
      {taskPreviewFullscreen && activeTaskPreviewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau dokumen layar penuh"
          className="fixed inset-0 z-[70] flex flex-col bg-[#0E2A1E]/90 p-3 sm:p-5"
        >
          <div className="mb-2.5 flex items-center justify-between gap-3 rounded-[14px] border-2 border-light-outline bg-light-surface px-4 py-2.5 text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate text-sm font-bold">{editTitle || activeTask?.title || 'Pratinjau Dokumen'}</span>
            </div>
            <button
              type="button"
              onClick={() => setTaskPreviewFullscreen(false)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-3.5 text-xs font-bold text-on-accent"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Tutup Layar Penuh</span>
            </button>
          </div>
          <iframe
            title="Pratinjau dokumen layar penuh"
            src={activeTaskPreviewUrl}
            className="h-full w-full flex-1 rounded-[14px] border-2 border-light-outline bg-white"
          />
        </div>
      )}

      {/* Standalone Task Comments Modal */}
      <TaskCommentsModal
        task={commentTask}
        events={commentTaskEvents}
        onClose={() => setCommentTaskId(null)}
        onRefreshAll={onRefreshAll}
        onNotify={onNotify}
      />
    </div>
  );
};
