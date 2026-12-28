import { ENUMS, type JenisTugas, type PeringatanDeadline, type TaskStatus } from '../types/contract';

const PLACEHOLDER_PATTERNS = [
  /REPLACE_WITH/i,
  /YOUR_[A-Z0-9_]+/,
  /CHANGEME/i,
  /PLACEHOLDER/i,
  /^<.+>$/
];

/**
 * Returns true if an environment variable value is empty or still contains
 * an unconfigured template placeholder (e.g., REPLACE_WITH_DEPLOYMENT_ID).
 */
export function isPlaceholderValue(value: string | undefined | null): boolean {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return true;
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Resolves a usable Google Apps Script /exec URL from build env or runtime override.
 * Ignores placeholder values so the app falls back cleanly to local simulation mode.
 */
export function resolveExecUrl(envUrl: string | undefined, runtimeUrl?: string | null): string {
  const cleanEnv = String(envUrl ?? '').trim();
  if (!isPlaceholderValue(cleanEnv)) {
    return cleanEnv;
  }
  const cleanRuntime = String(runtimeUrl ?? '').trim();
  if (!isPlaceholderValue(cleanRuntime)) {
    return cleanRuntime;
  }
  return '';
}

/**
 * Returns true when no real production GAS /exec URL is configured in build env.
 */
export function isSimulationEnv(envUrl: string | undefined): boolean {
  return isPlaceholderValue(envUrl);
}

/**
 * Resolves a usable Google OAuth Client ID, returning empty string for placeholders
 * so Google Identity Services does not fire 403 requests with invalid client IDs.
 */
export function resolveGoogleClientId(envClientId: string | undefined): string {
  const clean = String(envClientId ?? '').trim();
  if (isPlaceholderValue(clean)) return '';
  return clean;
}

/**
 * Resolves the optional Supabase Read-Mirror Edge Function URL.
 * Returns empty string if unset or placeholder so reads go directly to GAS /exec.
 */
export function resolveSupabaseMirrorUrl(envMirrorUrl: string | undefined): string {
  const clean = String(envMirrorUrl ?? '').trim().replace(/\/+$/, '');
  if (isPlaceholderValue(clean)) return '';
  if (!/^https?:\/\//i.test(clean)) return '';
  return clean;
}

/**
 * Resolves the optional Supabase anon key (used only as Edge Function gateway apikey header).
 */
export function resolveSupabaseAnonKey(envAnonKey: string | undefined): string {
  const clean = String(envAnonKey ?? '').trim();
  if (isPlaceholderValue(clean)) return '';
  return clean;
}

/**
 * Computes Notion-style progress percentage and next stage from task status and stages.
 */
export function computeTaskProgress(params: {
  status: TaskStatus;
  jenis_tugas?: JenisTugas | string;
  status_stages?: string;
}): { progress_pct: number; tahap_berikutnya: string } {
  if (params.status === 'DONE') {
    return { progress_pct: 100, tahap_berikutnya: 'Selesai' };
  }

  const pipeline = params.jenis_tugas ? ENUMS.STAGE_PIPELINES[params.jenis_tugas] : undefined;
  const completedStages = String(params.status_stages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (pipeline && pipeline.length > 0 && completedStages.length > 0) {
    const matched = pipeline.filter((st) => completedStages.includes(st));
    const pct = Math.min(100, Math.round((matched.length / pipeline.length) * 100));
    const nextStage = pipeline.find((st) => !completedStages.includes(st)) || 'Selesai';
    return { progress_pct: pct, tahap_berikutnya: nextStage };
  }

  const fallbackByStatus: Record<TaskStatus, { progress_pct: number; tahap_berikutnya: string }> = {
    BACKLOG: { progress_pct: 0, tahap_berikutnya: pipeline?.[0] || 'Mulai Pengerjaan' },
    TODO: { progress_pct: 25, tahap_berikutnya: pipeline?.[0] || 'Asetting' },
    IN_PROGRESS: { progress_pct: 50, tahap_berikutnya: pipeline?.[1] || 'Editing' },
    IN_REVIEW: { progress_pct: 75, tahap_berikutnya: pipeline?.[pipeline.length - 1] || 'Finishing' },
    DONE: { progress_pct: 100, tahap_berikutnya: 'Selesai' }
  };

  return fallbackByStatus[params.status] || { progress_pct: 0, tahap_berikutnya: 'Mulai Pengerjaan' };
}

/**
 * Computes deadline warning status relative to a reference YYYY-MM-DD date.
 */
export function computeDeadlineWarning(params: {
  due_date?: string;
  status: TaskStatus;
  progress_pct?: number;
  todayIso?: string;
}): PeringatanDeadline {
  if (params.status === 'DONE' || Number(params.progress_pct ?? 0) >= 100) {
    return 'Done';
  }
  const due = String(params.due_date || '').trim();
  if (!due) return 'On Progress';
  const today = params.todayIso || new Date().toISOString().slice(0, 10);
  if (due < today) return 'Terlambat';
  if (due === today) return 'Hari Ini!';
  return 'On Progress';
}
