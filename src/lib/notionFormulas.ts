import {
  ENUMS,
  type JenisTugas,
  type KanbanColumnId,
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
  | 'due_asc';

export const DEFAULT_DURATION_BY_JENIS: Record<string, number> = {
  Animasi: 4,
  Footage: 4,
  Gambar: 1,
  'Simulasi Interaktif': 4
};

export const STAGE_MODIFIERS = ['Revisi', 'Hold'] as const;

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

function addCalendarDaysIso(isoDateStr: string, days: number): string {
  const dt = parseIsoDate(isoDateStr);
  if (!dt) return '';
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDate(dt);
}

/**
 * Computes automatic task priority from stage & deadline proximity:
 * - LOW: DONE (100%) or Hold
 * - URGENT: Active task overdue or due today (H-0)
 * - HIGH: Active task due within H-1..H-2 or in Revisi
 * - MEDIUM: Active task with due date >= H+3 (or no due date yet)
 */
export function computeAutoPriority(
  task: Pick<
    TaskRecord,
    'status' | 'progress_pct' | 'due_date' | 'status_stages' | 'mulai_hold' | 'selesai_hold' | 'durasi_revisi'
  >,
  todayIso?: string
): TaskPriority {
  const today = todayIso || new Date().toISOString().slice(0, 10);
  const pct = Number(task.progress_pct ?? (task.status === 'DONE' ? 100 : 0));
  const stages = String(task.status_stages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const hasHold =
    stages.includes('Hold') || (Boolean(String(task.mulai_hold || '').trim()) && !String(task.selesai_hold || '').trim());
  const hasRevisi = stages.includes('Revisi') || Number(task.durasi_revisi || 0) > 0;

  if (pct >= 100 || task.status === 'DONE' || hasHold) {
    return 'LOW';
  }

  const due = String(task.due_date || '').trim().slice(0, 10);
  if (due && due <= today) {
    return 'URGENT';
  }
  const plus2 = addCalendarDaysIso(today, 2);
  if ((due && plus2 && due <= plus2) || hasRevisi) {
    return 'HIGH';
  }
  return 'MEDIUM';
}

/**
 * Maps any task into the canonical 4-column Hikmahku Hub Kanban board:
 * - DONE: 100% or status DONE
 * - IN_REVIEW: status IN_REVIEW, or Finishing / Revisi stage
 * - TODO: Hold, or 0% with no active progress (or BACKLOG/TODO)
 * - IN_PROGRESS: Ongoing production (including overdue active tasks)
 */
export function getKanbanColumn(
  task: Pick<
    TaskRecord,
    'status' | 'progress_pct' | 'status_stages' | 'mulai_hold' | 'selesai_hold' | 'durasi_revisi'
  >
): KanbanColumnId {
  const pct = Number(task.progress_pct ?? (task.status === 'DONE' ? 100 : 0));
  const stages = String(task.status_stages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const hasHold =
    stages.includes('Hold') || (Boolean(String(task.mulai_hold || '').trim()) && !String(task.selesai_hold || '').trim());
  const hasRevisi = stages.includes('Revisi') || Number(task.durasi_revisi || 0) > 0;

  if (pct >= 100 || task.status === 'DONE') return 'DONE';
  if (task.status === 'IN_REVIEW' || stages.includes('Finishing') || hasRevisi) return 'IN_REVIEW';
  if (hasHold || task.status === 'BACKLOG' || (task.status === 'TODO' && pct === 0 && stages.length === 0)) {
    return 'TODO';
  }
  if (pct === 0 && stages.length === 0) return 'TODO';
  return 'IN_PROGRESS';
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
  const durasiPengerjaan = Math.max(0, Math.floor(Number(input.durasi_pengerjaan || 0)));
  const durasiRevisi = Math.max(0, Math.floor(Number(input.durasi_revisi || 0)));
  const mulaiHold = String(input.mulai_hold || '').trim();
  const selesaiHold = String(input.selesai_hold || '').trim();

  const holdHariKerja = computeHoldWorkdays(mulaiHold, selesaiHold, today);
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
    if (progressPct >= 100) {
      tahapBerikutnya = 'Selesai';
    } else if (hasHoldStage) {
      tahapBerikutnya = `Hold (${nextUnfinished || pipeline[0]})`;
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

  // Recommended Kanban column based on Notion progress
  let recommendedStatus: TaskStatus = input.status || 'TODO';
  if (progressPct >= 100) {
    recommendedStatus = 'DONE';
  } else if (progressPct >= 75) {
    recommendedStatus = 'IN_REVIEW';
  } else if (progressPct > 0 || hasHoldStage || hasRevisiStage) {
    recommendedStatus = 'IN_PROGRESS';
  } else if (!input.status) {
    recommendedStatus = 'TODO';
  }

  // Deadline warning classification
  let peringatanDeadline: PeringatanDeadline = 'On Progress';
  if (progressPct >= 100 || input.status === 'DONE') {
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
    const pct = Number(x.progress_pct ?? (x.status === 'DONE' ? 100 : 0));
    if (opts.onlyActive && pct === 100) return false;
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
  const getPersonel = (t: TaskRecord) => String(t.assignee_name || t.assignee_email || '').trim();

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'assignee_asc': {
        const cmp = getPersonel(a).localeCompare(getPersonel(b), 'id', { sensitivity: 'base' });
        if (cmp !== 0) return cmp;
        return getStart(b).localeCompare(getStart(a));
      }
      case 'assignee_desc': {
        const cmp = getPersonel(b).localeCompare(getPersonel(a), 'id', { sensitivity: 'base' });
        if (cmp !== 0) return cmp;
        return getStart(b).localeCompare(getStart(a));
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
        const da = String(a.due_date || '');
        const db = String(b.due_date || '');
        if (!da && !db) return 0;
        if (!da) return 1;
        if (!db) return -1;
        return da.localeCompare(db);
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
