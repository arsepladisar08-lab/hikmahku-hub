import {
  ENUMS,
  type JenisTugas,
  type PeringatanDeadline,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus
} from '../types/contract';

export type TrackerSortOption =
  | 'start_desc'
  | 'start_asc'
  | 'assignee_asc'
  | 'assignee_desc'
  | 'personel_asc'
  | 'personel_desc'
  | 'title_asc'
  | 'title_desc'
  | 'jenis_asc'
  | 'jenis_desc'
  | 'progress_asc'
  | 'progress_desc'
  | 'tahap_asc'
  | 'tahap_desc'
  | 'due_asc'
  | 'due_desc'
  | 'priority_asc'
  | 'priority_desc';

export const DEFAULT_DURATION_BY_JENIS: Record<string, number> = {
  Animasi: 4,
  Footage: 4,
  Gambar: 1,
  'Simulasi Interaktif': 4
};

export const STAGE_MODIFIERS = ['Revisi', 'Hold'] as const;

export const VISIBLE_KANBAN_STATUSES: readonly TaskStatus[] = [
  'TODO',
  'IN_PROGRESS',
  'IN_REVIEW',
  'DONE'
] as const;

const ACTIVE_PRODUCTION_STAGES = new Set([
  'Asetting',
  'Asetting & Editing',
  'Editing',
  'Analisis & Desain',
  'Coding',
  'Revisi'
]);

/**
 * Normalizes a document URL pasted by a user (trims whitespace, adds https:// if omitted
 * for common domains, upgrades http:// to https:// for Google Docs/Drive).
 */
export function normalizeDocUrl(rawUrl?: string | null): string {
  let u = String(rawUrl || '').trim();
  if (!u) return '';
  if (/^(?:docs|drive)\.google\.com\//i.test(u)) {
    u = 'https://' + u;
  } else if (/^http:\/\/(?:docs|drive)\.google\.com\//i.test(u)) {
    u = 'https://' + u.slice(7);
  }
  if (!/^https?:\/\//i.test(u)) return '';
  return u.replace(/[.,;!?]+$/, '');
}

/**
 * Extracts the first Google Docs/Drive document URL from task description or notes.
 */
export function extractGoogleDocsUrl(text?: string | null): string {
  const raw = String(text || '');
  const match = raw.match(/(?:https?:\/\/)?(?:docs|drive)\.google\.com\/[^\s<>"')\]]+/i);
  return match ? normalizeDocUrl(match[0]) : '';
}

/**
 * Converts a Google Docs, Sheets, Slides, or Google Drive file URL into an embeddable /preview URL.
 */
export function toDocumentPreviewUrl(rawUrl?: string | null): string {
  const u = normalizeDocUrl(rawUrl);
  if (!u) return '';
  if (u.startsWith('https://docs.google.com/')) {
    if (/\/preview(?:\?.*)?$/.test(u)) return u;
    if (/\/(edit|view|copy)(?:\?.*)?(?:#.*)?$/.test(u)) {
      return u.replace(/\/(edit|view|copy)(?:\?.*)?(?:#.*)?$/, '/preview');
    }
    const docMatch = u.match(/^(https:\/\/docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/[a-zA-Z0-9_-]+)/);
    if (docMatch) return `${docMatch[1]}/preview`;
    return u;
  }
  if (u.startsWith('https://drive.google.com/')) {
    const fileMatch = u.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
    const openMatch = u.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (openMatch) return `https://drive.google.com/file/d/${openMatch[1]}/preview`;
  }
  return '';
}

function parseIsoDate(dateStr?: string | null): Date | null {
  const clean = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function diffCalendarDays(fromIso: string, toIso: string): number | null {
  const fromDt = parseIsoDate(fromIso);
  const toDt = parseIsoDate(toIso);
  if (!fromDt || !toDt) return null;
  return Math.round((toDt.getTime() - fromDt.getTime()) / 86_400_000);
}

export function isWorkday(date: Date): boolean {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6;
}

/**
 * Counts working days (Mon-Fri) inclusive between startStr and endStr (YYYY-MM-DD).
 * Matches Notion's exact Hold working-day calculation (30/30 reference tasks).
 */
export function countWorkdaysInclusive(startStr?: string | null, endStr?: string | null): number {
  const start = parseIsoDate(startStr);
  const end = parseIsoDate(endStr);
  if (!start || !end || end < start) return 0;

  let count = 0;
  const cursor = new Date(start);
  while (cursor <= end) {
    if (isWorkday(cursor)) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

/**
 * Adds N inclusive working days (Mon-Fri) starting from startStr (YYYY-MM-DD).
 * If startStr falls on a weekend, day 1 begins on the following Monday.
 * Matches 193/193 reference Notion tasks in notion-tasks-reference.json.
 */
export function addWorkdaysInclusive(startStr?: string | null, totalWorkdays?: number): string {
  const start = parseIsoDate(startStr);
  if (!start) return '';

  const days = Math.max(0, Math.floor(Number(totalWorkdays || 0)));
  if (days <= 0) return formatIsoDate(start);

  const cursor = new Date(start);
  // Advance to first workday if start date falls on a weekend
  while (!isWorkday(cursor)) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  let remaining = days - 1;
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (isWorkday(cursor)) remaining -= 1;
  }
  return formatIsoDate(cursor);
}

/**
 * Computes Hold working days per Notion rule:
 * - No mulai_hold -> 0
 * - mulai_hold & selesai_hold -> inclusive weekdays between them (0 if selesai < mulai)
 * - mulai_hold without selesai_hold (ongoing hold) -> inclusive weekdays from mulai_hold to todayIso
 */
export function computeHoldWorkdays(
  mulaiHold?: string | null,
  selesaiHold?: string | null,
  todayIso?: string
): number {
  const start = String(mulaiHold || '').trim();
  if (!start) return 0;
  const end = String(selesaiHold || '').trim() || todayIso || new Date().toISOString().slice(0, 10);
  return countWorkdaysInclusive(start, end);
}

const ID_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

/**
 * Formats YYYY-MM-DD or ISO timestamp into clean date-only Indonesian format (e.g. "04 Des 2026").
 * Strictly removes hours/minutes/seconds per Hikmahku Hub v1.4 team review.
 */
export function formatDateOnly(dateStr?: string | null): string {
  const raw = String(dateStr || '').trim();
  if (!raw) return '—';
  const isoPart = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoPart)) return raw.split('T')[0] || '—';
  const [y, m, d] = isoPart.split('-').map(Number);
  const monthLabel = ID_MONTHS_SHORT[m - 1] || String(m).padStart(2, '0');
  return `${String(d).padStart(2, '0')} ${monthLabel} ${y}`;
}

/**
 * Formats ISO timestamp into Indonesian date + time (e.g. "04 Des 2026 • 14:35") for Activity audit logs.
 */
export function formatDateTimeId(dateStr?: string | null): string {
  const raw = String(dateStr || '').trim();
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return formatDateOnly(raw);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = ID_MONTHS_SHORT[d.getMonth()] || String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  if (!raw.includes('T') && raw.length <= 10) return `${day} ${mon} ${year}`;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${mon} ${year} • ${hh}:${mm}`;
}

/**
 * Maps official Jenis Tugas to its canonical Hikmahku Hub Project ID
 * so task keys and project groupings never mismatch (e.g. Gambar -> PRJ-NOTION-GMBR).
 */
export function getOfficialProjectIdForJenis(jenis?: JenisTugas | string | null): string {
  const map: Record<string, string> = {
    Animasi: 'PRJ-NOTION-ANIM',
    Footage: 'PRJ-NOTION-FOOT',
    Gambar: 'PRJ-NOTION-GMBR',
    'Simulasi Interaktif': 'PRJ-NOTION-SIMUL'
  };
  return map[String(jenis || '').trim()] || '';
}

/**
 * Computes automatic task priority from remaining days until `tanggal_digunakan`
 * (falling back to `due_date` when `tanggal_digunakan` is empty):
 * - < 7 days (kurang dari sepekan, including overdue/today) -> URGENT
 * - < 14 days (kurang dari 2 pekan) -> HIGH
 * - < 21 days (kurang dari 3 pekan) -> MEDIUM
 * - < 30 days or >= 21 days (kurang dari sebulan / lebih lama) -> LOW
 * - Completed tasks (DONE) -> LOW
 */
export function computeAutoPriority(
  task: Partial<
    Pick<
      TaskRecord,
      | 'status'
      | 'progress_pct'
      | 'tanggal_digunakan'
      | 'due_date'
      | 'status_stages'
      | 'mulai_hold'
      | 'selesai_hold'
      | 'durasi_revisi'
    >
  >,
  todayIso?: string
): TaskPriority {
  const today = (todayIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  if (task.status === 'DONE') {
    return 'LOW';
  }

  const targetDate = String(task.tanggal_digunakan || '').trim().slice(0, 10) || String(task.due_date || '').trim().slice(0, 10);
  if (!targetDate) {
    return 'LOW';
  }

  const diffDays = diffCalendarDays(today, targetDate);
  if (diffDays === null) {
    return 'LOW';
  }

  if (diffDays < 7) return 'URGENT';
  if (diffDays < 14) return 'HIGH';
  if (diffDays < 21) return 'MEDIUM';
  return 'LOW';
}

export interface AutoKanbanInput {
  status?: TaskStatus;
  status_stages?: string | string[];
  mulai_hold?: string;
  selesai_hold?: string;
  leader_approved?: boolean;
}

/**
 * Computes canonical 4-column Kanban status automatically from stage details (NO Backlog):
 * - Hold active (stage 'Hold' or open mulai_hold without selesai_hold) -> TODO
 * - Finishing selected -> DONE if Leader ACC, otherwise IN_REVIEW (including Revisi)
 * - Revisi on IN_REVIEW (rejected by Leader) -> IN_REVIEW
 * - Asetting, Asetting & Editing, Editing, Analisis & Desain, Coding -> IN_PROGRESS
 * - Already DONE (and not on Hold) -> DONE
 * - Legacy BACKLOG or empty stages -> TODO
 */
export function computeAutoKanbanStatus(input: AutoKanbanInput): TaskStatus {
  const stages = Array.isArray(input.status_stages)
    ? input.status_stages.map((s) => s.trim()).filter(Boolean)
    : String(input.status_stages || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const hasHold =
    stages.includes('Hold') ||
    (Boolean(String(input.mulai_hold || '').trim()) && !String(input.selesai_hold || '').trim());

  if (hasHold) {
    return 'TODO';
  }

  const isLeaderApproved =
    input.leader_approved !== undefined ? input.leader_approved : input.status === 'DONE';

  if (stages.includes('Finishing')) {
    return isLeaderApproved ? 'DONE' : 'IN_REVIEW';
  }

  if (stages.includes('Revisi') && input.status === 'IN_REVIEW' && !isLeaderApproved) {
    return 'IN_REVIEW';
  }

  if (isLeaderApproved && input.status === 'DONE') {
    return 'DONE';
  }

  if (input.leader_approved === true) {
    return 'DONE';
  }

  if (stages.some((st) => ACTIVE_PRODUCTION_STAGES.has(st))) {
    return 'IN_PROGRESS';
  }

  if (input.status === 'IN_REVIEW') {
    return 'IN_REVIEW';
  }
  if (input.status === 'IN_PROGRESS') {
    return 'IN_PROGRESS';
  }

  return 'TODO';
}

/**
 * Maps any task into the canonical 4-column Hikmahku Hub Kanban board (`TaskStatus`):
 * TODO (termasuk Hold), IN_PROGRESS, IN_REVIEW (Finishing / Revisi), DONE (Leader ACC).
 */
/**
 * Canonical completion check matching real-world team workflow:
 * - Any task NOT in status 'DONE' (e.g. IN_PROGRESS, IN_REVIEW, TODO) is NEVER done, even if progress_pct === 100.
 * - Active Hold or active Revisi stage is NEVER done.
 * - A task with durasi_revisi > 0 whose deadline is still today or in the future (>= today) is still In Progress (unfinished).
 */
export function isTaskEffectivelyDone(
  task: Pick<
    TaskRecord,
    'status' | 'status_stages' | 'mulai_hold' | 'selesai_hold' | 'durasi_revisi' | 'due_date' | 'tanggal_digunakan' | 'peringatan_deadline'
  >,
  todayIso?: string
): boolean {
  const today = (todayIso || new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)).slice(0, 10);
  const stages = String(task.status_stages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const mulaiHold = String(task.mulai_hold || '').trim().slice(0, 10);
  const selesaiHold = String(task.selesai_hold || '').trim().slice(0, 10);
  const hasActiveHold = stages.includes('Hold') || (Boolean(mulaiHold) && !selesaiHold);
  if (hasActiveHold) return false;
  if (stages.includes('Revisi')) return false;
  if (task.status !== 'DONE') return false;

  // Jika sudah resmi di-ACC Leader (status DONE & peringatan_deadline = Done tanpa flag Revisi/Hold),
  // langsung masuk Tugas Sudah Selesai meski pernah punya riwayat durasi_revisi.
  if (String(task.peringatan_deadline || '').toLowerCase() === 'done') {
    return true;
  }

  const due = String(task.due_date || '').trim().slice(0, 10);
  if (Number(task.durasi_revisi || 0) > 0 && due && due >= today) {
    return false;
  }
  return true;
}

/**
 * Returns the task's current progress stage ("Progres Hari Ini") for the Tracker table:
 * prioritizes active Hold / Revisi / Done, then the latest checked production stage,
 * and falls back to Kanban status label when no stage is checked yet.
 */
/**
 * Returns true when a task has finished production work (Finishing / 100% / IN_REVIEW)
 * and is currently waiting for Leader ACC (not yet approved DONE, not Hold, not active Revisi).
 */
export function isTaskWaitingLeaderAcc(
  task: Pick<
    TaskRecord,
    'status' | 'status_stages' | 'mulai_hold' | 'selesai_hold' | 'durasi_revisi' | 'due_date' | 'tanggal_digunakan' | 'progress_pct' | 'peringatan_deadline'
  >,
  todayIso?: string
): boolean {
  if (isTaskEffectivelyDone(task, todayIso)) return false;
  const stages = String(task.status_stages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const mulaiHold = String(task.mulai_hold || '').trim().slice(0, 10);
  const selesaiHold = String(task.selesai_hold || '').trim().slice(0, 10);
  const hasActiveHold = stages.includes('Hold') || (Boolean(mulaiHold) && !selesaiHold);
  if (hasActiveHold) return false;
  if (stages.includes('Revisi')) return false;

  const pct = Number(task.progress_pct ?? 0);
  return task.status === 'IN_REVIEW' || stages.includes('Finishing') || pct >= 100;
}

/**
 * Returns overdue state relative to today (WIB):
 * - NEVER overdue if task is Done OR Waiting Leader ACC.
 * - NEVER overdue on the exact deadline date (due === today -> still in progress / Hari Ini!).
 * - Overdue ONLY when due < today on an active unfinished task.
 */
export function getOverdueInfo(
  task: Pick<
    TaskRecord,
    'status' | 'status_stages' | 'mulai_hold' | 'selesai_hold' | 'durasi_revisi' | 'due_date' | 'tanggal_digunakan' | 'progress_pct' | 'peringatan_deadline'
  >,
  todayIso?: string
): { isOverdue: boolean; overdueDays: number; isDueToday: boolean } {
  if (isTaskEffectivelyDone(task, todayIso) || isTaskWaitingLeaderAcc(task, todayIso)) {
    return { isOverdue: false, overdueDays: 0, isDueToday: false };
  }
  const due = String(task.due_date || task.tanggal_digunakan || '').trim().slice(0, 10);
  if (!due) return { isOverdue: false, overdueDays: 0, isDueToday: false };
  const today = (todayIso || new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)).slice(0, 10);
  if (due === today) {
    return { isOverdue: false, overdueDays: 0, isDueToday: true };
  }
  if (due < today) {
    const dueMs = new Date(`${due}T00:00:00Z`).getTime();
    const todayMs = new Date(`${today}T00:00:00Z`).getTime();
    const diff = Number.isNaN(dueMs) || Number.isNaN(todayMs) ? 1 : Math.max(1, Math.round((todayMs - dueMs) / 86400000));
    return { isOverdue: true, overdueDays: diff, isDueToday: false };
  }
  return { isOverdue: false, overdueDays: 0, isDueToday: false };
}

export function getCurrentProgressLabel(
  task: Pick<
    TaskRecord,
    'status' | 'jenis_tugas' | 'status_stages' | 'mulai_hold' | 'selesai_hold' | 'durasi_revisi' | 'due_date' | 'tanggal_digunakan' | 'progress_pct' | 'peringatan_deadline'
  >,
  todayIso?: string
): string {
  const stages = String(task.status_stages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const mulaiHold = String(task.mulai_hold || '').trim().slice(0, 10);
  const selesaiHold = String(task.selesai_hold || '').trim().slice(0, 10);
  const hasActiveHold = stages.includes('Hold') || (Boolean(mulaiHold) && !selesaiHold);

  if (hasActiveHold) return 'Hold';
  if (isTaskEffectivelyDone(task, todayIso)) return 'Selesai';
  if (isTaskWaitingLeaderAcc(task, todayIso)) return 'Menunggu ACC Leader';
  if (stages.includes('Revisi') || (Number(task.durasi_revisi || 0) > 0 && task.status !== 'DONE')) {
    return 'Revisi';
  }

  const pipeline = getPipelineForJenis(task.jenis_tugas);
  if (pipeline.length > 0) {
    const checkedInOrder = pipeline.filter((st) => stages.includes(st));
    if (checkedInOrder.length > 0) {
      return checkedInOrder[checkedInOrder.length - 1];
    }
  } else {
    const nonMod = stages.filter((st) => !(STAGE_MODIFIERS as readonly string[]).includes(st));
    if (nonMod.length > 0) {
      return nonMod[nonMod.length - 1];
    }
  }

  if (task.status === 'IN_REVIEW') return 'In Review';
  if (task.status === 'IN_PROGRESS') return 'In Progress';
  return 'Belum Mulai';
}

export function getKanbanColumn(
  task: Pick<
    TaskRecord,
    'status' | 'progress_pct' | 'status_stages' | 'mulai_hold' | 'selesai_hold' | 'durasi_revisi' | 'due_date' | 'tanggal_digunakan' | 'peringatan_deadline'
  >
): TaskStatus {
  const effectivelyDone = isTaskEffectivelyDone(task);
  if (task.status === 'DONE' && !effectivelyDone) {
    const stages = String(task.status_stages || '').split(',').map((s) => s.trim()).filter(Boolean);
    const mulaiHold = String(task.mulai_hold || '').trim().slice(0, 10);
    const selesaiHold = String(task.selesai_hold || '').trim().slice(0, 10);
    if (stages.includes('Hold') || (Boolean(mulaiHold) && !selesaiHold)) return 'TODO';
    return 'IN_PROGRESS';
  }
  return computeAutoKanbanStatus({
    status: task.status,
    status_stages: task.status_stages,
    mulai_hold: task.mulai_hold,
    selesai_hold: task.selesai_hold,
    leader_approved: effectivelyDone
  });
}

export interface LeaderRevisionResult {
  status: 'IN_REVIEW';
  status_stages: string;
  durasi_revisi: number;
  due_date: string;
  hold_hari_kerja: number;
  progress_pct: number;
  tahap_berikutnya: string;
  validasi_status: string;
  peringatan_deadline: PeringatanDeadline;
}

/**
 * Applies Leader rejection ("Tidak ACC / Revisi") on a task:
 * - Keeps status in IN_REVIEW
 * - Ensures 'Finishing' & 'Revisi' detail are present in status_stages
 * - Automatically adds +1 working day to durasi_revisi (pushing deadline back by +1 workday)
 */
export function applyLeaderRevisionRejection(
  task: Pick<
    TaskRecord,
    | 'jenis_tugas'
    | 'status'
    | 'status_stages'
    | 'tanggal_mulai'
    | 'durasi_pengerjaan'
    | 'durasi_revisi'
    | 'mulai_hold'
    | 'selesai_hold'
    | 'due_date'
  >,
  todayIso?: string
): LeaderRevisionResult {
  const existingStages = String(task.status_stages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => s !== 'Hold');

  const nextStages = [...existingStages];
  if (!nextStages.includes('Finishing')) nextStages.push('Finishing');
  if (!nextStages.includes('Revisi')) nextStages.push('Revisi');

  const nextDurasiPengerjaan = Math.max(
    0,
    Math.floor(Number(task.durasi_pengerjaan ?? getDefaultDurationForJenis(task.jenis_tugas)))
  );
  const nextDurasiRevisi = Math.max(0, Math.floor(Number(task.durasi_revisi || 0))) + 1;

  const metrics = computeNotionTaskMetrics({
    jenis_tugas: task.jenis_tugas,
    status: 'IN_REVIEW',
    status_stages: nextStages,
    tanggal_mulai: task.tanggal_mulai,
    durasi_pengerjaan: nextDurasiPengerjaan,
    durasi_revisi: nextDurasiRevisi,
    mulai_hold: task.mulai_hold,
    selesai_hold: task.selesai_hold,
    manual_due_date: task.due_date,
    leader_approved: false,
    todayIso
  });

  let nextDueDate = metrics.computed_due_date;
  if (!task.tanggal_mulai && task.due_date) {
    // Fallback when tanggal_mulai is empty: push existing due_date forward by +1 working day
    nextDueDate = addWorkdaysInclusive(task.due_date, 2) || task.due_date;
  } else if (!nextDueDate) {
    nextDueDate = task.due_date || '';
  }

  return {
    status: 'IN_REVIEW',
    status_stages: nextStages.join(', '),
    durasi_revisi: nextDurasiRevisi,
    due_date: nextDueDate,
    hold_hari_kerja: metrics.hold_hari_kerja,
    progress_pct: metrics.progress_pct,
    tahap_berikutnya: 'Revisi (In Review)',
    validasi_status: metrics.validasi_status,
    peringatan_deadline: metrics.peringatan_deadline
  };
}

export function getDefaultDurationForJenis(jenis?: JenisTugas | string): number {
  const key = String(jenis || '').trim();
  return DEFAULT_DURATION_BY_JENIS[key] ?? 4;
}

export function getPipelineForJenis(jenis?: JenisTugas | string): string[] {
  const key = String(jenis || '').trim();
  return ENUMS.STAGE_PIPELINES[key] || [];
}

/** Parses comma-separated or array sub-project strings into unique trimmed names. */
export function parseSubProjectsList(raw?: string | string[] | null): string[] {
  const parts = Array.isArray(raw) ? raw : String(raw || '').split(',');
  const seen = new Map<string, string>();
  for (const item of parts) {
    const clean = String(item || '').trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.set(clean.toLowerCase(), clean);
    }
  }
  return Array.from(seen.values());
}

/**
 * Merges default Sub Project presets for a jenis tugas with project-defined
 * sub projects and any sub projects already used in tasks (case-insensitive dedup).
 */
export function getSubProjectOptions(
  jenis?: JenisTugas | string,
  projectSubProjects?: string | string[] | null,
  tasks?: Pick<TaskRecord, 'jenis_tugas' | 'sub_project'>[]
): string[] {
  const key = String(jenis || '').trim();
  const defaults = key
    ? ENUMS.SUB_PROJECT_DEFAULTS[key] || []
    : Object.values(ENUMS.SUB_PROJECT_DEFAULTS).flat();
  const fromProject = parseSubProjectsList(projectSubProjects);
  const fromTasks = (tasks || [])
    .filter((t) => !key || String(t.jenis_tugas || '').trim() === key)
    .map((t) => String(t.sub_project || '').trim())
    .filter(Boolean);

  return parseSubProjectsList([...fromProject, ...defaults, ...fromTasks]);
}

export interface NotionFormulaInput {
  jenis_tugas?: JenisTugas | string;
  status?: TaskStatus;
  status_stages?: string | string[];
  tanggal_mulai?: string;
  durasi_pengerjaan?: number;
  durasi_revisi?: number;
  mulai_hold?: string;
  selesai_hold?: string;
  manual_due_date?: string;
  leader_approved?: boolean;
  todayIso?: string;
}

export interface NotionFormulaResult {
  hold_hari_kerja: number;
  total_hari_kerja: number;
  computed_due_date: string;
  effective_due_date: string;
  progress_pct: number;
  tahap_berikutnya: string;
  validasi_status: string;
  peringatan_deadline: PeringatanDeadline;
  recommended_status: TaskStatus;
  has_hold: boolean;
  has_revisi: boolean;
}

/**
 * Unified Notion production formula engine (Stage pipeline, Progress %,
 * Hold & Revisi working-day deadline, Validation, and Deadline Warning).
 */
export function computeNotionTaskMetrics(input: NotionFormulaInput): NotionFormulaResult {
  const today = input.todayIso || new Date().toISOString().slice(0, 10);
  const stages = Array.isArray(input.status_stages)
    ? input.status_stages.map((s) => s.trim()).filter(Boolean)
    : String(input.status_stages || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const pipeline = getPipelineForJenis(input.jenis_tugas);
  const mulaiHold = String(input.mulai_hold || '').trim().slice(0, 10);
  const selesaiHold = String(input.selesai_hold || '').trim().slice(0, 10);
  const rawDurasiPengerjaan = Math.max(0, Math.floor(Number(input.durasi_pengerjaan || 0)));
  const rawDurasiRevisi = Math.max(0, Math.floor(Number(input.durasi_revisi || 0)));
  const durasiRevisi = stages.includes('Revisi') && rawDurasiRevisi <= 0 ? 1 : rawDurasiRevisi;
  const holdHariKerja = mulaiHold
    ? computeHoldWorkdays(mulaiHold, selesaiHold, today)
    : stages.includes('Hold')
      ? 1
      : 0;
  const durasiPengerjaan =
    rawDurasiPengerjaan <= 0 && (holdHariKerja > 0 || durasiRevisi > 0) && input.jenis_tugas
      ? getDefaultDurationForJenis(input.jenis_tugas)
      : rawDurasiPengerjaan;
  const totalHariKerja = durasiPengerjaan + durasiRevisi + holdHariKerja;

  const computedDueDate =
    input.tanggal_mulai && totalHariKerja > 0
      ? addWorkdaysInclusive(input.tanggal_mulai, totalHariKerja)
      : String(input.tanggal_mulai || '').trim();

  const effectiveDueDate = computedDueDate || String(input.manual_due_date || '').trim();

  const hasHoldStage = stages.includes('Hold') || (Boolean(mulaiHold) && !selesaiHold);
  const hasRevisiStage = stages.includes('Revisi') || durasiRevisi > 0;

  // Compute progress percentage from official pipeline stages
  let progressPct = 0;
  let tahapBerikutnya = pipeline[0] || 'Mulai Pengerjaan';

  if (pipeline.length > 0) {
    const completedPipeline = pipeline.filter((st) => stages.includes(st));
    progressPct = Math.min(100, Math.round((completedPipeline.length / pipeline.length) * 100));
    const nextUnfinished = pipeline.find((st) => !stages.includes(st));
    if (hasHoldStage) {
      tahapBerikutnya = `Hold (${nextUnfinished || pipeline[0]})`;
    } else if (stages.includes('Finishing') && hasRevisiStage && !input.leader_approved && input.status !== 'DONE') {
      tahapBerikutnya = 'Revisi (In Review)';
    } else if (progressPct >= 100) {
      tahapBerikutnya = input.leader_approved || input.status === 'DONE' ? 'Selesai' : 'Menunggu ACC Leader';
    } else {
      tahapBerikutnya = nextUnfinished || 'Selesai';
    }
  } else if (input.status === 'DONE') {
    progressPct = 100;
    tahapBerikutnya = 'Selesai';
  }

  // Override to 100% if explicitly DONE
  if (input.status === 'DONE' && stages.length === 0) {
    progressPct = 100;
    tahapBerikutnya = 'Selesai';
  }

  // Validate stage selections and Hold / Revisi consistency
  const issues: string[] = [];
  if (pipeline.length > 0) {
    const invalidStages = stages.filter(
      (st) => !pipeline.includes(st) && !(STAGE_MODIFIERS as readonly string[]).includes(st)
    );
    if (invalidStages.length > 0) {
      issues.push(`Tahap tidak sesuai ${input.jenis_tugas}: ${invalidStages.join(', ')}`);
    }
  }
  if (mulaiHold && selesaiHold && selesaiHold < mulaiHold) {
    issues.push('Selesai Hold lebih awal dari Mulai Hold');
  }
  if (stages.includes('Hold') && !mulaiHold) {
    issues.push('Status Hold aktif — isi tanggal Mulai Hold');
  }
  if (stages.includes('Revisi') && durasiRevisi <= 0) {
    issues.push('Tahap Revisi aktif — isi Durasi Revisi (hari)');
  }
  const validasiStatus = issues.length > 0 ? issues.join(' • ') : 'Sesuai alur';

  // Recommended Kanban column automatically derived from production stages, Hold, and Leader ACC
  const recommendedStatus = computeAutoKanbanStatus({
    status: input.status,
    status_stages: stages,
    mulai_hold: mulaiHold,
    selesai_hold: selesaiHold,
    leader_approved: input.leader_approved
  });

  // Deadline warning classification
  let peringatanDeadline: PeringatanDeadline = 'On Progress';
  if (recommendedStatus === 'DONE') {
    peringatanDeadline = 'Done';
  } else if (effectiveDueDate) {
    if (effectiveDueDate < today) {
      peringatanDeadline = 'Terlambat';
    } else if (effectiveDueDate === today) {
      peringatanDeadline = 'Hari Ini!';
    }
  }

  return {
    hold_hari_kerja: holdHariKerja,
    total_hari_kerja: totalHariKerja,
    computed_due_date: computedDueDate,
    effective_due_date: effectiveDueDate,
    progress_pct: progressPct,
    tahap_berikutnya: tahapBerikutnya,
    validasi_status: validasiStatus,
    peringatan_deadline: peringatanDeadline,
    recommended_status: recommendedStatus,
    has_hold: hasHoldStage,
    has_revisi: hasRevisiStage
  };
}

export interface TrackerFilterOptions {
  search?: string;
  onlyActive?: boolean;
  filterJenis?: string;
  filterSubProject?: string;
  filterAssignee?: string;
  filterPriority?: string;
  filterModul?: string;
  filterWarn?: string;
  filterStartDateFrom?: string;
  filterStartDateTo?: string;
  sortBy?: TrackerSortOption;
}

/**
 * Returns sorted unique assignee names (A-Z) combining team allowlist and task assignees.
 */
export function getSortedPersonelNames(
  teamNames: string[],
  tasks: Pick<TaskRecord, 'assignee_name' | 'assignee_email'>[]
): string[] {
  const map = new Map<string, string>();
  for (const name of teamNames) {
    const clean = String(name || '').trim();
    if (clean) map.set(clean.toLowerCase(), clean);
  }
  for (const t of tasks) {
    const clean = String(t.assignee_name || t.assignee_email || '').trim();
    if (clean && !map.has(clean.toLowerCase())) {
      map.set(clean.toLowerCase(), clean);
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.localeCompare(b, 'id', { sensitivity: 'base' })
  );
}

/**
 * Filters and sorts Task Tracker records with deterministic A-Z personel
 * and newest-to-oldest start date ordering.
 */
export function filterAndSortTrackerTasks(
  tasks: TaskRecord[],
  opts: TrackerFilterOptions
): TaskRecord[] {
  const q = String(opts.search || '').trim().toLowerCase();
  const filtered = tasks.filter((x) => {
    if (opts.onlyActive && getKanbanColumn(x) === 'DONE') return false;
    if (opts.filterJenis && String(x.jenis_tugas || '') !== opts.filterJenis) return false;
    if (
      opts.filterSubProject &&
      String(x.sub_project || '').trim().toLowerCase() !==
        opts.filterSubProject.trim().toLowerCase()
    ) {
      return false;
    }
    if (
      opts.filterAssignee &&
      (x.assignee_name || x.assignee_email || '').toLowerCase() !==
        opts.filterAssignee.toLowerCase()
    ) {
      return false;
    }
    if (opts.filterPriority && computeAutoPriority(x) !== opts.filterPriority) return false;
    if (opts.filterModul === 'Ya' && !x.modul) return false;
    if (opts.filterModul === 'Tidak' && x.modul) return false;
    if (opts.filterWarn && String(x.peringatan_deadline || '') !== opts.filterWarn) return false;

    const startDate = String(x.tanggal_mulai || x.created_at?.slice(0, 10) || '');
    if (opts.filterStartDateFrom && (!startDate || startDate < opts.filterStartDateFrom)) {
      return false;
    }
    if (opts.filterStartDateTo && (!startDate || startDate > opts.filterStartDateTo)) {
      return false;
    }

    if (
      q &&
      !(
        x.title +
        ' ' +
        x.task_key +
        ' ' +
        x.assignee_name +
        ' ' +
        (x.jenis_tugas || '') +
        ' ' +
        (x.sub_project || '')
      )
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }
    return true;
  });

  const sortBy = opts.sortBy || 'start_desc';
  const getStart = (t: TaskRecord) => String(t.tanggal_mulai || t.created_at?.slice(0, 10) || '');
  const getDue = (t: TaskRecord) => String(t.due_date || t.tanggal_digunakan || '');
  const getPersonel = (t: TaskRecord) => String(t.assignee_name || t.assignee_email || '').trim();
  const getProgress = (t: TaskRecord) => Number(t.progress_pct ?? (t.status === 'DONE' ? 100 : 0));
  const prioRank: Record<TaskPriority, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'personel_asc':
      case 'assignee_asc': {
        const cmp = getPersonel(a).localeCompare(getPersonel(b), 'id', { sensitivity: 'base' });
        return cmp !== 0 ? cmp : getStart(b).localeCompare(getStart(a));
      }
      case 'personel_desc':
      case 'assignee_desc': {
        const cmp = getPersonel(b).localeCompare(getPersonel(a), 'id', { sensitivity: 'base' });
        return cmp !== 0 ? cmp : getStart(b).localeCompare(getStart(a));
      }
      case 'title_asc':
        return a.title.localeCompare(b.title, 'id', { sensitivity: 'base' });
      case 'title_desc':
        return b.title.localeCompare(a.title, 'id', { sensitivity: 'base' });
      case 'jenis_asc': {
        const cmp = String(a.jenis_tugas || '').localeCompare(String(b.jenis_tugas || ''), 'id', { sensitivity: 'base' });
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'id', { sensitivity: 'base' });
      }
      case 'jenis_desc': {
        const cmp = String(b.jenis_tugas || '').localeCompare(String(a.jenis_tugas || ''), 'id', { sensitivity: 'base' });
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'id', { sensitivity: 'base' });
      }
      case 'progress_asc': {
        const diff = getProgress(a) - getProgress(b);
        return diff !== 0 ? diff : a.title.localeCompare(b.title, 'id', { sensitivity: 'base' });
      }
      case 'progress_desc': {
        const diff = getProgress(b) - getProgress(a);
        return diff !== 0 ? diff : getStart(b).localeCompare(getStart(a));
      }
      case 'tahap_asc': {
        const cmp = String(a.tahap_berikutnya || '').localeCompare(String(b.tahap_berikutnya || ''), 'id', { sensitivity: 'base' });
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'id', { sensitivity: 'base' });
      }
      case 'tahap_desc': {
        const cmp = String(b.tahap_berikutnya || '').localeCompare(String(a.tahap_berikutnya || ''), 'id', { sensitivity: 'base' });
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'id', { sensitivity: 'base' });
      }
      case 'priority_asc': {
        const diff = prioRank[computeAutoPriority(a)] - prioRank[computeAutoPriority(b)];
        return diff !== 0 ? diff : getDue(a).localeCompare(getDue(b));
      }
      case 'priority_desc': {
        const diff = prioRank[computeAutoPriority(b)] - prioRank[computeAutoPriority(a)];
        return diff !== 0 ? diff : getDue(a).localeCompare(getDue(b));
      }
      case 'start_asc': {
        const sa = getStart(a);
        const sb = getStart(b);
        if (!sa && !sb) return a.title.localeCompare(b.title, 'id');
        if (!sa) return 1;
        if (!sb) return -1;
        const cmp = sa.localeCompare(sb);
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'id');
      }
      case 'due_asc': {
        const da = getDue(a);
        const db = getDue(b);
        if (!da && !db) return 0;
        if (!da) return 1;
        if (!db) return -1;
        return da.localeCompare(db);
      }
      case 'due_desc': {
        const da = getDue(a);
        const db = getDue(b);
        if (!da && !db) return 0;
        if (!da) return 1;
        if (!db) return -1;
        return db.localeCompare(da);
      }
      case 'start_desc':
      default: {
        const sa = getStart(a);
        const sb = getStart(b);
        if (!sa && !sb) return a.title.localeCompare(b.title, 'id');
        if (!sa) return 1;
        if (!sb) return -1;
        const cmp = sb.localeCompare(sa);
        return cmp !== 0 ? cmp : a.title.localeCompare(b.title, 'id');
      }
    }
  });
}
