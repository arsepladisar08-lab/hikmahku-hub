/**
 * Single Headless Transport Client for Hikmahku Hub (GASLY v2.1.0)
 * - HTTP POST Content-Type: text/plain;charset=utf-8 (redirect: follow)
 * - Strict envelope check: status === "success" && code === "OK"
 * - Session token stored in JS memory (+ optional sessionStorage only)
 * - clearSession() called ONLY when envelope.meta?.sessionExpired === true
 * - Simulation mode isolated strictly when VITE_GAS_EXEC_URL is empty (Gate W-09)
 */

import type {
  ActivityCommentRecord,
  AllowlistMember,
  DocumentRecord,
  GasAction,
  GasEnvelope,
  ProjectRecord,
  SessionUser,
  TaskRecord
} from '../types/contract';
import { ENUMS } from '../types/contract';
import {
  isSimulationEnv,
  resolveExecUrl,
  resolveGoogleClientId,
  resolveSupabaseAnonKey,
  resolveSupabaseMirrorUrl
} from './envConfig';
import {
  addWorkdaysInclusive,
  computeNotionTaskMetrics,
  extractGoogleDocsUrl,
  getDefaultDurationForJenis,
  normalizeDocUrl
} from './notionFormulas';

const SESSION_TOKEN_KEY = 'hikmahku_session_token_v1';
const SESSION_USER_KEY = 'hikmahku_session_user_v1';
const RUNTIME_EXEC_URL_KEY = 'hikmahku_sim_exec_url_v1';
const SUB_PROJECT_META_KEY = 'hikmahku_subproject_meta_v1';
const REQUEST_TIMEOUT_MS = 20000;
const MIRROR_TIMEOUT_MS = 4000;
const MIRROR_COOLDOWN_MS = 30000;

const MIRROR_READ_ACTIONS: ReadonlySet<GasAction> = new Set([
  'projects.list',
  'projects.get',
  'tasks.list',
  'tasks.get',
  'docs.list',
  'docs.get',
  'activity.list',
  'team.list'
]);

let mirrorCooldownUntil = 0;
let lastReadSource: 'supabase-mirror' | 'gas' | 'simulation' = 'gas';
let lastMirrorSyncedAt: string | null = null;

// Client-side resilience map for sub_projects/sub_project/gdocs_url when a remote GAS Sheet hasn't added those columns yet.
interface LocalMetaMap {
  projects: Record<string, string>;
  tasks: Record<string, string>;
  docs: Record<string, string>;
}

function readSubProjectMeta(): LocalMetaMap {
  try {
    const raw = window.localStorage.getItem(SUB_PROJECT_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalMetaMap>;
      return {
        projects: parsed.projects || {},
        tasks: parsed.tasks || {},
        docs: parsed.docs || {}
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { projects: {}, tasks: {}, docs: {} };
}

function writeSubProjectMeta(meta: LocalMetaMap): void {
  try {
    window.localStorage.setItem(SUB_PROJECT_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage errors
  }
}

function syncSubProjectEnvelope<T>(
  action: GasAction,
  payload: Record<string, unknown>,
  envelope: GasEnvelope<T>
): GasEnvelope<T> {
  if (!isEnvelopeOk(envelope) || !envelope.data) return envelope;
  const meta = readSubProjectMeta();
  const data = envelope.data as Record<string, unknown>;

  if (action === 'projects.create' || action === 'projects.update') {
    const item = data.item as ProjectRecord | undefined;
    if (item?.id && typeof payload.sub_projects === 'string') {
      meta.projects[item.id] = payload.sub_projects;
      writeSubProjectMeta(meta);
      if (!item.sub_projects && payload.sub_projects) item.sub_projects = payload.sub_projects;
    }
  } else if (action === 'projects.list' && Array.isArray(data.items)) {
    for (const p of data.items as ProjectRecord[]) {
      if (!p.sub_projects && meta.projects[p.id]) p.sub_projects = meta.projects[p.id];
    }
  } else if (action === 'tasks.create' || action === 'tasks.update') {
    const item = data.item as TaskRecord | undefined;
    if (item?.id) {
      let dirty = false;
      if (typeof payload.sub_project === 'string') {
        meta.tasks[item.id] = payload.sub_project;
        if (!item.sub_project && payload.sub_project) item.sub_project = payload.sub_project;
        dirty = true;
      }
      if (typeof payload.gdocs_url === 'string') {
        const norm = payload.gdocs_url.trim() ? normalizeDocUrl(payload.gdocs_url) : '';
        meta.tasks[`doc:${item.id}`] = norm;
        if (!item.gdocs_url && norm) item.gdocs_url = norm;
        dirty = true;
      }
      if (typeof payload.mulai_hold === 'string') {
        const mh = payload.mulai_hold.trim().slice(0, 10);
        meta.tasks[`mhold:${item.id}`] = mh;
        if (!item.mulai_hold && mh) item.mulai_hold = mh;
        else if (item.mulai_hold) item.mulai_hold = String(item.mulai_hold).trim().slice(0, 10);
        dirty = true;
      }
      if (typeof payload.selesai_hold === 'string') {
        const sh = payload.selesai_hold.trim().slice(0, 10);
        meta.tasks[`shold:${item.id}`] = sh;
        if (!item.selesai_hold && sh) item.selesai_hold = sh;
        else if (item.selesai_hold) item.selesai_hold = String(item.selesai_hold).trim().slice(0, 10);
        dirty = true;
      }
      if (dirty) writeSubProjectMeta(meta);
    }
  } else if (action === 'tasks.get') {
    const item = data.item as TaskRecord | undefined;
    if (item?.id) {
      if (!item.sub_project && meta.tasks[item.id]) item.sub_project = meta.tasks[item.id];
      if (!item.gdocs_url && meta.tasks[`doc:${item.id}`]) item.gdocs_url = meta.tasks[`doc:${item.id}`];
      if (item.mulai_hold) item.mulai_hold = String(item.mulai_hold).trim().slice(0, 10);
      else if (meta.tasks[`mhold:${item.id}`]) item.mulai_hold = meta.tasks[`mhold:${item.id}`];
      if (item.selesai_hold) item.selesai_hold = String(item.selesai_hold).trim().slice(0, 10);
      else if (meta.tasks[`shold:${item.id}`]) item.selesai_hold = meta.tasks[`shold:${item.id}`];
    }
  } else if (action === 'tasks.list' && Array.isArray(data.items)) {
    for (const t of data.items as TaskRecord[]) {
      if (!t.sub_project && meta.tasks[t.id]) t.sub_project = meta.tasks[t.id];
      if (!t.gdocs_url && meta.tasks[`doc:${t.id}`]) t.gdocs_url = meta.tasks[`doc:${t.id}`];
      if (t.mulai_hold) t.mulai_hold = String(t.mulai_hold).trim().slice(0, 10);
      else if (meta.tasks[`mhold:${t.id}`]) t.mulai_hold = meta.tasks[`mhold:${t.id}`];
      if (t.selesai_hold) t.selesai_hold = String(t.selesai_hold).trim().slice(0, 10);
      else if (meta.tasks[`shold:${t.id}`]) t.selesai_hold = meta.tasks[`shold:${t.id}`];
    }
  } else if (action === 'docs.create' || action === 'docs.update') {
    const item = data.item as DocumentRecord | undefined;
    if (item?.id && typeof payload.gdocs_url === 'string') {
      const norm = payload.gdocs_url.trim() ? normalizeDocUrl(payload.gdocs_url) : '';
      meta.docs[item.id] = norm;
      writeSubProjectMeta(meta);
      if (!item.gdocs_url && norm) item.gdocs_url = norm;
    }
  } else if (action === 'docs.list' && Array.isArray(data.items)) {
    for (const d of data.items as DocumentRecord[]) {
      if (!d.gdocs_url && meta.docs[d.id]) d.gdocs_url = meta.docs[d.id];
    }
  }
  return envelope;
}

let memoryToken: string | null = null;
let memoryUser: SessionUser | null = null;
let sessionChangeListeners: Array<() => void> = [];

const MUTATION_ACTIONS: ReadonlySet<GasAction> = new Set([
  'auth.setCredentials',
  'projects.create',
  'projects.update',
  'projects.delete',
  'tasks.create',
  'tasks.update',
  'tasks.moveStatus',
  'tasks.delete',
  'docs.create',
  'docs.update',
  'docs.delete',
  'comments.create',
  'file.upload',
  'file.replace',
  'file.delete',
  'team.upsert',
  'admin.purgeSeed'
]);

export function onSessionChange(listener: () => void): () => void {
  sessionChangeListeners.push(listener);
  return () => {
    sessionChangeListeners = sessionChangeListeners.filter((fn) => fn !== listener);
  };
}

function notifySessionChange(): void {
  for (const fn of sessionChangeListeners) {
    fn();
  }
}

export function getConfiguredExecUrl(): string {
  let runtimeUrl = '';
  try {
    runtimeUrl = String(
      window.sessionStorage.getItem(RUNTIME_EXEC_URL_KEY) ||
      window.localStorage.getItem(RUNTIME_EXEC_URL_KEY) ||
      ''
    ).trim();
  } catch {
    runtimeUrl = '';
  }
  return resolveExecUrl(import.meta.env.VITE_GAS_EXEC_URL, runtimeUrl);
}

export function isSimulationMode(): boolean {
  return isSimulationEnv(import.meta.env.VITE_GAS_EXEC_URL);
}

export function setSimulationExecUrl(url: string): void {
  if (!isSimulationMode()) return;
  try {
    const clean = url.trim();
    if (clean) {
      window.sessionStorage.setItem(RUNTIME_EXEC_URL_KEY, clean);
      window.localStorage.setItem(RUNTIME_EXEC_URL_KEY, clean);
    } else {
      window.sessionStorage.removeItem(RUNTIME_EXEC_URL_KEY);
      window.localStorage.removeItem(RUNTIME_EXEC_URL_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function getGoogleClientId(): string {
  return resolveGoogleClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID);
}

export function getConfiguredSupabaseMirrorUrl(): string {
  return resolveSupabaseMirrorUrl(import.meta.env.VITE_SUPABASE_MIRROR_URL);
}

export function getConfiguredSupabaseAnonKey(): string {
  return resolveSupabaseAnonKey(import.meta.env.VITE_SUPABASE_ANON_KEY);
}

export function getReadMirrorStatus(): {
  configured: boolean;
  lastSource: 'supabase-mirror' | 'gas' | 'simulation';
  lastSyncedAt: string | null;
  inCooldown: boolean;
} {
  return {
    configured: Boolean(getConfiguredSupabaseMirrorUrl()),
    lastSource: lastReadSource,
    lastSyncedAt: lastMirrorSyncedAt,
    inCooldown: Date.now() < mirrorCooldownUntil
  };
}

export async function syncSupabaseMirrorNow(): Promise<GasEnvelope<Record<string, unknown>>> {
  mirrorCooldownUntil = 0;
  return callGas<Record<string, unknown>>('admin.syncSupabase', {});
}

async function tryReadFromSupabaseMirror<T>(
  action: GasAction,
  payload: Record<string, unknown>,
  auth: string | null
): Promise<GasEnvelope<T> | null> {
  if (!auth || !MIRROR_READ_ACTIONS.has(action)) return null;
  const mirrorUrl = getConfiguredSupabaseMirrorUrl();
  if (!mirrorUrl) return null;
  if (Date.now() < mirrorCooldownUntil) return null;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), MIRROR_TIMEOUT_MS);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    const anonKey = getConfiguredSupabaseAnonKey();
    if (anonKey) {
      headers['apikey'] = anonKey;
      headers['Authorization'] = `Bearer ${anonKey}`;
    }

    const res = await fetch(mirrorUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, v: 1, auth, payload }),
      signal: controller.signal
    });
    window.clearTimeout(timer);

    const rawText = await res.text();
    let envelope: GasEnvelope<T>;
    try {
      envelope = JSON.parse(rawText) as GasEnvelope<T>;
    } catch {
      mirrorCooldownUntil = Date.now() + MIRROR_COOLDOWN_MS;
      return null;
    }

    // Jika sesi benar-benar kedaluwarsa, perlakukan sama dengan respons GAS
    if (envelope.code === 'FORBIDDEN' && envelope.meta?.sessionExpired === true) {
      clearSession();
      return envelope;
    }

    if (res.ok && isEnvelopeOk(envelope)) {
      lastReadSource = 'supabase-mirror';
      if (envelope.meta?.syncedAt) {
        lastMirrorSyncedAt = envelope.meta.syncedAt;
      }
      return syncSubProjectEnvelope(action, payload, envelope);
    }

    // Mirror cold / error / 5xx -> aktifkan cooldown singkat & fallback ke GAS
    if (res.status >= 500 || (envelope.code as string) === 'MIRROR_COLD') {
      mirrorCooldownUntil = Date.now() + MIRROR_COOLDOWN_MS;
    }
    return null;
  } catch {
    window.clearTimeout(timer);
    mirrorCooldownUntil = Date.now() + MIRROR_COOLDOWN_MS;
    return null;
  }
}

export const GUEST_PREVIEW_TOKEN = 'guest-preview-session-v1';

export function isGuestPreviewSession(): boolean {
  return getSessionToken() === GUEST_PREVIEW_TOKEN;
}

export function startGuestPreviewSession(): SessionUser {
  const guestUser: SessionUser = {
    email: 'tamu.preview@hikmahku.internal',
    full_name: 'Tamu Preview',
    role: 'LEAD',
    department: 'Pengenalan Workspace'
  };
  setSession(GUEST_PREVIEW_TOKEN, guestUser);
  return guestUser;
}

export function setSession(token: string, user: SessionUser): void {
  memoryToken = token;
  memoryUser = user;
  const serializedUser = JSON.stringify(user);
  try {
    window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    window.sessionStorage.setItem(SESSION_USER_KEY, serializedUser);
    if (token && token !== GUEST_PREVIEW_TOKEN) {
      window.localStorage.setItem(SESSION_TOKEN_KEY, token);
      window.localStorage.setItem(SESSION_USER_KEY, serializedUser);
    }
  } catch {
    // Fallback to memory / available storage
  }
  notifySessionChange();
}

export function getSessionToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    const saved =
      window.sessionStorage.getItem(SESSION_TOKEN_KEY) ||
      window.localStorage.getItem(SESSION_TOKEN_KEY);
    if (saved) {
      memoryToken = saved;
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, saved);
      return saved;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function getSessionUser(): SessionUser | null {
  if (memoryUser) return memoryUser;
  try {
    const raw =
      window.sessionStorage.getItem(SESSION_USER_KEY) ||
      window.localStorage.getItem(SESSION_USER_KEY);
    if (raw) {
      memoryUser = JSON.parse(raw) as SessionUser;
      window.sessionStorage.setItem(SESSION_USER_KEY, raw);
      return memoryUser;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function clearSession(): void {
  memoryToken = null;
  memoryUser = null;
  try {
    window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    window.sessionStorage.removeItem(SESSION_USER_KEY);
    window.localStorage.removeItem(SESSION_TOKEN_KEY);
    window.localStorage.removeItem(SESSION_USER_KEY);
  } catch {
    // Ignore
  }
  notifySessionChange();
}

export function isEnvelopeOk<T>(env: GasEnvelope<T> | null | undefined): boolean {
  return Boolean(env && env.status === 'success' && env.code === 'OK');
}

function generateIdemKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'idem-' + Date.now().toString(36) + '-' + performance.now().toString(36).replace('.', '');
}

export async function callGas<T = Record<string, unknown>>(
  action: GasAction,
  payload: Record<string, unknown> = {},
  options?: { idem?: string; skipAuth?: boolean }
): Promise<GasEnvelope<T>> {
  const execUrl = getConfiguredExecUrl();
  const requireIdem = MUTATION_ACTIONS.has(action);
  const idem = requireIdem ? (options?.idem || generateIdemKey()) : null;
  const auth = options?.skipAuth ? null : getSessionToken();

  // Guest Preview Mode OR Simulation fallback when no /exec URL is configured
  if (auth === GUEST_PREVIEW_TOKEN || isGuestPreviewSession() || (!execUrl && isSimulationMode())) {
    lastReadSource = 'simulation';
    return runSimulationAction<T>(action, payload, auth);
  }

  // Fast Read Path via Supabase Read-Mirror (otomatis fallback diam-diam ke GAS /exec bila gagal/cold)
  if (!requireIdem && MIRROR_READ_ACTIONS.has(action)) {
    const mirrorEnvelope = await tryReadFromSupabaseMirror<T>(action, payload, auth);
    if (mirrorEnvelope) {
      return mirrorEnvelope;
    }
  }

  const bodyString = JSON.stringify({
    action,
    v: 1,
    auth,
    idem,
    payload
  });

  const canRetry = !requireIdem || Boolean(idem);
  const maxRetries = canRetry ? 2 : 0;
  let attempt = 0;

  while (true) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(execUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: bodyString,
        signal: controller.signal
      });
      window.clearTimeout(timer);

      const rawText = await response.text();
      let envelope: GasEnvelope<T>;
      try {
        envelope = JSON.parse(rawText) as GasEnvelope<T>;
      } catch {
        return {
          status: 'error',
          data: null as T,
          message: 'Respons server bukan JSON valid. Periksa deployment Web App /exec.',
          code: 'INTERNAL_ERROR',
          meta: { schemaVersion: '1.0.0', timestamp: new Date().toISOString() }
        };
      }

      // Hanya bersihkan sesi bila server menandai sessionExpired === true
      if (envelope.code === 'FORBIDDEN' && envelope.meta?.sessionExpired === true) {
        clearSession();
      }

      if (envelope.code === 'LOCK_TIMEOUT' && attempt < maxRetries) {
        attempt += 1;
        await new Promise((r) => window.setTimeout(r, 400 * Math.pow(2, attempt)));
        continue;
      }

      if (!requireIdem && MIRROR_READ_ACTIONS.has(action) && isEnvelopeOk(envelope)) {
        lastReadSource = 'gas';
      }
      return syncSubProjectEnvelope(action, payload, envelope);
    } catch (err) {
      window.clearTimeout(timer);
      if (attempt < maxRetries) {
        attempt += 1;
        await new Promise((r) => window.setTimeout(r, 400 * Math.pow(2, attempt)));
        continue;
      }
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      return {
        status: 'error',
        data: null as T,
        message: isAbort
          ? 'Permintaan melebihi batas waktu 20 detik. Silakan coba lagi.'
          : 'Gagal terhubung ke server Apps Script. Periksa koneksi jaringan Anda.',
        code: 'INTERNAL_ERROR',
        meta: { schemaVersion: '1.0.0', timestamp: new Date().toISOString() }
      };
    }
  }
}

/* ============================================================================
 * IN-MEMORY SIMULATION STORE (Active ONLY when VITE_GAS_EXEC_URL is empty)
 * ============================================================================ */

const simNowIso = () => new Date().toISOString();
const simDatePlus = (days: number) => {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
};

const simDb: {
  allowlist: AllowlistMember[];
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  documents: DocumentRecord[];
  activity: ActivityCommentRecord[];
} = {
  allowlist: [
    {
      id: 'USR-20261202-0001',
      email: 'admin.demo@hikmahku.internal',
      full_name: 'Admin Hikmahku (Simulasi)',
      role: 'ADMIN',
      department: 'Operasional',
      status: 'ACTIVE',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true
    },
    {
      id: 'USR-20261202-0002',
      email: 'lead.demo@hikmahku.internal',
      full_name: 'Project Lead (Simulasi)',
      role: 'LEAD',
      department: 'Produk',
      status: 'ACTIVE',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true
    },
    {
      id: 'USR-20261202-0003',
      email: 'member.demo@hikmahku.internal',
      full_name: 'Anggota Tim (Simulasi)',
      role: 'MEMBER',
      department: 'Kreatif & Teknis',
      status: 'ACTIVE',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true
    }
  ],
  projects: [
    {
      id: 'PRJ-20261202-0001',
      project_code: 'HIKOPS',
      name: 'Operasional Konten Internal',
      description: 'Koordinasi produksi materi, SOP editorial, dan publikasi rutin tim internal.',
      lead_email: 'lead.demo@hikmahku.internal',
      status: 'ACTIVE',
      start_date: simDatePlus(0),
      target_end_date: simDatePlus(30),
      task_count: 3,
      completed_task_count: 1,
      is_archived: false,
      created_by: 'admin.demo@hikmahku.internal',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true,
      sub_projects: 'Motion 2D, Explainer Modul, Syuting Studio'
    },
    {
      id: 'PRJ-20261202-0002',
      project_code: 'HIKSYS',
      name: 'Digitalisasi SOP & Arsip Drive',
      description: 'Penataan basis data dokumen Markdown dan standar folder lampiran Drive Private.',
      lead_email: 'lead.demo@hikmahku.internal',
      status: 'ACTIVE',
      start_date: simDatePlus(0),
      target_end_date: simDatePlus(45),
      task_count: 2,
      completed_task_count: 0,
      is_archived: false,
      created_by: 'admin.demo@hikmahku.internal',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true,
      sub_projects: 'Infografis, Lab Virtual, UI Prototype'
    }
  ],
  tasks: [
    {
      id: 'TSK-20261202-0001',
      project_id: 'PRJ-20261202-0001',
      task_key: 'HIKOPS-1',
      title: 'Susun daftar periksa publikasi mingguan',
      description: 'Buat panduan standar pemeriksaan konten sebelum jadwal terbit.',
      status: 'DONE',
      priority: 'MEDIUM',
      assignee_email: 'member.demo@hikmahku.internal',
      assignee_name: 'Anggota Tim (Simulasi)',
      due_date: simDatePlus(5),
      auto_deadline_rule: 'PRIORITY_SLA',
      sla_days: 5,
      board_order: 1,
      file_id: '',
      file_url: '',
      file_name: '',
      comment_count: 1,
      is_archived: false,
      created_by: 'lead.demo@hikmahku.internal',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true,
      jenis_tugas: 'Animasi',
      sub_project: 'Explainer Modul',
      modul: true,
      status_stages: 'Asetting, Asetting & Editing, Editing, Finishing',
      tanggal_mulai: simDatePlus(-6),
      tanggal_digunakan: simDatePlus(10),
      durasi_pengerjaan: 4,
      durasi_revisi: 0,
      mulai_hold: '',
      selesai_hold: '',
      hold_hari_kerja: 0,
      progress_pct: 100,
      tahap_berikutnya: 'Selesai',
      validasi_status: 'Sesuai alur',
      peringatan_deadline: 'Done'
    },
    {
      id: 'TSK-20261202-0002',
      project_id: 'PRJ-20261202-0001',
      task_key: 'HIKOPS-2',
      title: 'Review draf panduan onboarding anggota baru',
      description:
        'Periksa kejelasan langkah akses workspace dan konvensi penamaan tugas. Dokumen brief: https://docs.google.com/document/d/1HikmahkuOnboardingDemo/edit',
      status: 'IN_REVIEW',
      priority: 'HIGH',
      assignee_email: 'lead.demo@hikmahku.internal',
      assignee_name: 'Project Lead (Simulasi)',
      due_date: addWorkdaysInclusive(simDatePlus(-3), 4),
      auto_deadline_rule: 'PRIORITY_SLA',
      sla_days: 3,
      board_order: 1,
      file_id: '',
      file_url: '',
      file_name: '',
      comment_count: 1,
      is_archived: false,
      created_by: 'admin.demo@hikmahku.internal',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true,
      jenis_tugas: 'Footage',
      sub_project: 'Syuting Studio',
      modul: true,
      status_stages: 'Asetting, Asetting & Editing, Editing, Finishing',
      tanggal_mulai: simDatePlus(-3),
      tanggal_digunakan: simDatePlus(7),
      durasi_pengerjaan: 4,
      durasi_revisi: 0,
      mulai_hold: '',
      selesai_hold: '',
      hold_hari_kerja: 0,
      progress_pct: 100,
      tahap_berikutnya: 'Menunggu ACC Leader',
      validasi_status: 'Sesuai alur',
      peringatan_deadline: 'On Progress'
    },
    {
      id: 'TSK-20261202-0003',
      project_id: 'PRJ-20261202-0001',
      task_key: 'HIKOPS-3',
      title: 'Finalisasi jadwal kalender konten bulan depan',
      description: 'Kumpulkan usulan topik lintas divisi dan tetapkan penanggung jawab.',
      status: 'TODO',
      priority: 'URGENT',
      assignee_email: 'member.demo@hikmahku.internal',
      assignee_name: 'Anggota Tim (Simulasi)',
      due_date: simDatePlus(-1),
      auto_deadline_rule: 'PRIORITY_SLA',
      sla_days: 1,
      board_order: 1,
      file_id: '',
      file_url: '',
      file_name: '',
      comment_count: 0,
      is_archived: false,
      created_by: 'lead.demo@hikmahku.internal',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true,
      jenis_tugas: 'Animasi',
      sub_project: 'Motion 2D',
      modul: false,
      status_stages: 'Asetting, Asetting & Editing, Hold',
      tanggal_mulai: simDatePlus(-8),
      tanggal_digunakan: simDatePlus(3),
      durasi_pengerjaan: 4,
      durasi_revisi: 1,
      mulai_hold: simDatePlus(-3),
      selesai_hold: simDatePlus(-2),
      hold_hari_kerja: 2,
      progress_pct: 50,
      tahap_berikutnya: 'Hold (Editing)',
      validasi_status: 'Sesuai alur',
      peringatan_deadline: 'Terlambat'
    },
    {
      id: 'TSK-20261202-0004',
      project_id: 'PRJ-20261202-0002',
      task_key: 'HIKSYS-1',
      title: 'Pindahkan SOP operasional ke Basis Data Dokumen',
      description: 'Konversi catatan SOP lama ke format Markdown terstruktur per kategori.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      assignee_email: 'member.demo@hikmahku.internal',
      assignee_name: 'Anggota Tim (Simulasi)',
      due_date: simDatePlus(3),
      auto_deadline_rule: 'PRIORITY_SLA',
      sla_days: 3,
      board_order: 1,
      file_id: '',
      file_url: '',
      file_name: '',
      comment_count: 0,
      is_archived: false,
      created_by: 'lead.demo@hikmahku.internal',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true,
      jenis_tugas: 'Gambar',
      sub_project: 'Infografis',
      modul: true,
      status_stages: 'Asetting',
      tanggal_mulai: simDatePlus(-1),
      tanggal_digunakan: simDatePlus(6),
      durasi_pengerjaan: 1,
      durasi_revisi: 0,
      mulai_hold: '',
      selesai_hold: '',
      hold_hari_kerja: 0,
      progress_pct: 50,
      tahap_berikutnya: 'Finishing',
      validasi_status: 'Sesuai alur',
      peringatan_deadline: 'On Progress'
    },
    {
      id: 'TSK-20261202-0005',
      project_id: 'PRJ-20261202-0002',
      task_key: 'HIKSYS-2',
      title: 'Verifikasi hak akses Private folder root Drive',
      description: 'Pastikan hanya akun tim internal yang memiliki izin pada folder root.',
      status: 'TODO',
      priority: 'MEDIUM',
      assignee_email: 'admin.demo@hikmahku.internal',
      assignee_name: 'Admin Hikmahku (Simulasi)',
      due_date: simDatePlus(5),
      auto_deadline_rule: 'PRIORITY_SLA',
      sla_days: 5,
      board_order: 1,
      file_id: '',
      file_url: '',
      file_name: '',
      comment_count: 0,
      is_archived: false,
      created_by: 'admin.demo@hikmahku.internal',
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true,
      jenis_tugas: 'Simulasi Interaktif',
      sub_project: 'Lab Virtual',
      modul: false,
      status_stages: '',
      tanggal_mulai: simDatePlus(0),
      tanggal_digunakan: simDatePlus(14),
      durasi_pengerjaan: 4,
      durasi_revisi: 0,
      mulai_hold: '',
      selesai_hold: '',
      hold_hari_kerja: 0,
      progress_pct: 0,
      tahap_berikutnya: 'Analisis & Desain',
      validasi_status: 'Sesuai alur',
      peringatan_deadline: 'On Progress'
    }
  ],
  documents: [
    {
      id: 'DOC-20261202-0001',
      project_id: 'PRJ-20261202-0001',
      parent_doc_id: '',
      title: 'Panduan Alur Kerja Kanban Hikmahku Hub',
      category: 'SOP',
      content_markdown:
        '# Panduan Kanban\n\n1. Setiap tugas baru (termasuk yang sedang `Hold`) masuk ke kolom `TO DO`.\n2. Tahap Asetting & Editing otomatis masuk `IN PROGRESS`, tahap Finishing masuk `IN REVIEW`.\n3. ACC Leader memindahkan ke `DONE`, sedangkan Tidak ACC menambahkan detail `Revisi` +1 hari kerja.',
      tags: 'sop,kanban,panduan',
      status: 'PUBLISHED',
      file_id: '',
      file_url: '',
      file_name: '',
      author_email: 'lead.demo@hikmahku.internal',
      last_editor_email: 'lead.demo@hikmahku.internal',
      is_archived: false,
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true
    },
    {
      id: 'DOC-20261202-0002',
      project_id: 'PRJ-20261202-0002',
      parent_doc_id: '',
      title: 'Standar Penamaan & Privasi Lampiran Drive',
      category: 'Kebijakan',
      content_markdown:
        '# Kebijakan Lampiran Drive\n\nSeluruh lampiran pada tugas dan dokumen bersifat **Private** (`DriveApp.Access.PRIVATE`). Jangan membagikan tautan publik untuk dokumen internal.',
      tags: 'keamanan,drive,private',
      status: 'PUBLISHED',
      file_id: '',
      file_url: '',
      file_name: '',
      author_email: 'admin.demo@hikmahku.internal',
      last_editor_email: 'admin.demo@hikmahku.internal',
      is_archived: false,
      created_at: simNowIso(),
      updated_at: simNowIso(),
      is_seed: true
    }
  ],
  activity: [
    {
      id: 'ACT-20261202-0001',
      entity_type: 'TASKS',
      entity_id: 'TSK-20261202-0002',
      project_id: 'PRJ-20261202-0001',
      entry_type: 'COMMENT',
      body: 'Mohon tinjau bagian aturan SLA otomatis sebelum diterbitkan.',
      field_changed: '',
      old_value: '',
      new_value: '',
      actor_email: 'lead.demo@hikmahku.internal',
      actor_name: 'Project Lead (Simulasi)',
      created_at: simNowIso(),
      is_seed: true
    },
    {
      id: 'ACT-20261202-0002',
      entity_type: 'PROJECTS',
      entity_id: 'INSPO_BOARD',
      project_id: 'PRJ-20261202-0001',
      entry_type: 'COMMENT',
      body: '[INSPO_POST]{"id":"inspo-seed-community","category":"Quotes","title":"Saling Bantu, Produksi Jadi Ringan","body":"Kalau lagi mentok di tahap Asetting atau Revisi, kabari saja di komentar tugas—tim siap bantu brainstorming!","subtitle":"Semangat Kolaborasi • Tim Multimedia","badge":"Catatan Rekan","tone":"sky","author_name":"Project Lead (Simulasi)","author_email":"lead.demo@hikmahku.internal","created_at":"2026-04-01T09:00:00.000Z"}',
      field_changed: '',
      old_value: '',
      new_value: '',
      actor_email: 'lead.demo@hikmahku.internal',
      actor_name: 'Project Lead (Simulasi)',
      created_at: '2026-04-01T09:00:00.000Z',
      is_seed: true
    }
  ]
};

function syncSimProjectCounts(): void {
  for (const project of simDb.projects) {
    const projectTasks = simDb.tasks.filter((t) => !t.is_archived && t.project_id === project.id);
    project.task_count = projectTasks.length;
    project.completed_task_count = projectTasks.filter((t) => t.status === 'DONE').length;
  }
}

function upsertSimDocumentFromTaskLink(task: TaskRecord, rawUrl: string, actor: SessionUser | null): DocumentRecord | null {
  const cleanUrl = normalizeDocUrl(rawUrl);
  if (!cleanUrl) return null;
  const existing = simDb.documents.find(
    (d) => !d.is_archived && normalizeDocUrl(d.gdocs_url).toLowerCase() === cleanUrl.toLowerCase()
  );
  if (existing) return existing;
  const docRec: DocumentRecord = {
    id: 'DOC-SIM-' + (simDb.documents.length + 1),
    project_id: task.project_id,
    parent_doc_id: '',
    title: task.title || 'Dokumen Tugas',
    category: task.jenis_tugas || 'Tugas',
    content_markdown: `Dokumen terhubung otomatis dari tugas ${task.task_key} — ${task.title}`,
    gdocs_url: cleanUrl,
    tags: [task.task_key, task.jenis_tugas, task.sub_project].filter(Boolean).join(', '),
    status: 'PUBLISHED',
    file_id: '',
    file_url: '',
    file_name: '',
    author_email: actor?.email || '',
    last_editor_email: actor?.email || '',
    is_archived: false,
    created_at: simNowIso(),
    updated_at: simNowIso(),
    is_seed: false
  };
  simDb.documents.unshift(docRec);
  simDb.activity.unshift({
    id: 'ACT-SIM-' + (simDb.activity.length + 1),
    entity_type: 'DOCUMENTS',
    entity_id: docRec.id,
    project_id: docRec.project_id,
    entry_type: 'SYSTEM_EVENT',
    body: `${actor?.full_name || 'Tim'} menautkan dokumen "${docRec.title}" otomatis dari tugas ${task.task_key}.`,
    field_changed: 'gdocs_url',
    old_value: '',
    new_value: cleanUrl,
    actor_email: actor?.email || '',
    actor_name: actor?.full_name || '',
    created_at: simNowIso(),
    is_seed: false
  });
  return docRec;
}

function simOk<T>(data: T, message: string): GasEnvelope<T> {
  return {
    status: 'success',
    data,
    message,
    code: 'OK',
    meta: { schemaVersion: '1.0.0', timestamp: simNowIso() }
  };
}

function simErr<T>(message: string, code: GasEnvelope['code'], data: T = null as T): GasEnvelope<T> {
  return {
    status: 'error',
    data,
    message,
    code,
    meta: { schemaVersion: '1.0.0', timestamp: simNowIso() }
  };
}

async function runSimulationAction<T>(
  action: GasAction,
  payload: Record<string, unknown>,
  auth: string | null
): Promise<GasEnvelope<T>> {
  await new Promise((r) => window.setTimeout(r, 180));
  const actor = getSessionUser();

  if (action === 'auth.login' || action === 'auth.google' || action === 'auth.confirmAlternateEmail') {
    const email = String(payload.email || 'admin.demo@hikmahku.internal').toLowerCase();
    const member = simDb.allowlist.find((u) => u.email === email && u.status === 'ACTIVE') || simDb.allowlist[0];
    return simOk(
      {
        token: 'sim-token-' + member.id,
        user: {
          email: member.email,
          full_name: member.full_name,
          role: member.role,
          department: member.department
        },
        expiresAt: new Date(Date.now() + 7200000).toISOString()
      } as T,
      'Mode Simulasi: berhasil masuk ke Hikmahku Hub.'
    );
  }

  if (!auth) {
    return simErr('Sesi tidak aktif.', 'FORBIDDEN');
  }

  switch (action) {
    case 'auth.logout':
      return simOk({ loggedOut: true } as T, 'Sesi berakhir.');
    case 'auth.me':
      return simOk({ user: actor, expiresAt: new Date(Date.now() + 7200000).toISOString() } as T, 'Sesi aktif.');
    case 'auth.verifyPin':
      if (!/^\d{6}$/.test(String(payload.pin || ''))) {
        return simErr('PIN wajib 6 digit angka.', 'VALIDATION_ERROR');
      }
      return simOk({ stepUpToken: 'sim-stepup-' + Date.now(), expiresInSeconds: 300 } as T, 'PIN terverifikasi.');
    case 'auth.setCredentials':
      return simOk({ updated: ['passphrase'] } as T, 'Kredensial diperbarui (simulasi).');
    case 'projects.list': {
      const items = simDb.projects.filter((p) => !p.is_archived).map((p) => ({ ...p }));
      return simOk({ items, total: items.length } as T, 'Daftar proyek dimuat.');
    }
    case 'projects.get': {
      const item = simDb.projects.find((p) => p.id === payload.id);
      return item ? simOk({ item } as T, 'Detail proyek dimuat.') : simErr('Proyek tidak ditemukan.', 'NOT_FOUND');
    }
    case 'projects.create': {
      const rec: ProjectRecord = {
        id: 'PRJ-SIM-' + (simDb.projects.length + 1),
        project_code: String(payload.project_code || 'NEW').toUpperCase(),
        name: String(payload.name || 'Proyek Baru'),
        description: String(payload.description || ''),
        lead_email: String(payload.lead_email || actor?.email || ''),
        status: 'ACTIVE',
        start_date: simDatePlus(0),
        target_end_date: String(payload.target_end_date || simDatePlus(30)),
        task_count: 0,
        completed_task_count: 0,
        is_archived: false,
        created_by: actor?.email || '',
        created_at: simNowIso(),
        updated_at: simNowIso(),
        is_seed: false,
        sub_projects: String(payload.sub_projects || '')
      };
      simDb.projects.unshift(rec);
      return simOk({ item: rec } as T, 'Proyek berhasil dibuat.');
    }
    case 'projects.update': {
      const found = simDb.projects.find((p) => p.id === payload.id);
      if (!found) return simErr('Proyek tidak ditemukan.', 'NOT_FOUND');
      Object.assign(found, payload, { updated_at: simNowIso() });
      return simOk({ item: found } as T, 'Proyek diperbarui.');
    }
    case 'projects.delete': {
      const found = simDb.projects.find((p) => p.id === payload.id);
      if (!found) return simErr('Proyek tidak ditemukan.', 'NOT_FOUND');
      found.is_archived = true;
      found.status = 'ARCHIVED';
      return simOk({ item: found } as T, 'Proyek diarsipkan.');
    }
    case 'tasks.list': {
      const list = simDb.tasks
        .filter((t) => {
          if (t.is_archived) return false;
          if (payload.project_id && t.project_id !== payload.project_id) return false;
          return true;
        })
        .map((t) => ({ ...t }));
      return simOk({ items: list, total: list.length } as T, 'Daftar tugas dimuat.');
    }
    case 'tasks.get': {
      const item = simDb.tasks.find((t) => t.id === payload.id);
      return item ? simOk({ item } as T, 'Detail tugas dimuat.') : simErr('Tugas tidak ditemukan.', 'NOT_FOUND');
    }
    case 'tasks.create': {
      const proj = simDb.projects.find((p) => p.id === payload.project_id);
      const priority = String(payload.priority || 'MEDIUM') as TaskRecord['priority'];
      const status = String(payload.status || 'TODO') as TaskRecord['status'];
      const jenisTugas = String(payload.jenis_tugas || 'Animasi') as TaskRecord['jenis_tugas'];
      const statusStages = String(payload.status_stages || '');
      const tanggalMulai = String(payload.tanggal_mulai || simDatePlus(0));
      const tanggalDigunakan = String(payload.tanggal_digunakan || '');
      const durasiPengerjaan =
        payload.durasi_pengerjaan !== undefined && payload.durasi_pengerjaan !== ''
          ? Math.max(0, Number(payload.durasi_pengerjaan))
          : getDefaultDurationForJenis(jenisTugas);
      const durasiRevisi = Math.max(0, Number(payload.durasi_revisi || 0));
      const mulaiHold = String(payload.mulai_hold || '');
      const selesaiHold = String(payload.selesai_hold || '');
      const slaDays = Number(payload.sla_days || ENUMS.SLA_DAYS_BY_PRIORITY[priority] || 5);
      const autoRule = String(payload.auto_deadline_rule || (payload.due_date ? 'MANUAL' : 'CUSTOM_SLA')) as TaskRecord['auto_deadline_rule'];

      const metrics = computeNotionTaskMetrics({
        jenis_tugas: jenisTugas,
        status,
        status_stages: statusStages,
        tanggal_mulai: tanggalMulai,
        durasi_pengerjaan: durasiPengerjaan,
        durasi_revisi: durasiRevisi,
        mulai_hold: mulaiHold,
        selesai_hold: selesaiHold,
        manual_due_date: String(payload.due_date || '')
      });

      const dueDate =
        autoRule === 'MANUAL' && payload.due_date
          ? String(payload.due_date)
          : metrics.computed_due_date || String(payload.due_date || simDatePlus(slaDays));

      const rec: TaskRecord = {
        id: 'TSK-SIM-' + (simDb.tasks.length + 1),
        project_id: String(payload.project_id),
        task_key: (proj?.project_code || 'HIK') + '-' + (simDb.tasks.length + 1),
        title: String(payload.title || ''),
        description: String(payload.description || ''),
        status,
        priority,
        assignee_email: String(payload.assignee_email || ''),
        assignee_name:
          simDb.allowlist.find((u) => u.email === payload.assignee_email)?.full_name ||
          String(payload.assignee_email || ''),
        due_date: dueDate,
        auto_deadline_rule: autoRule,
        sla_days: slaDays,
        board_order: simDb.tasks.length + 1,
        file_id: '',
        file_url: '',
        file_name: '',
        comment_count: 0,
        is_archived: false,
        created_by: actor?.email || '',
        created_at: simNowIso(),
        updated_at: simNowIso(),
        is_seed: false,
        jenis_tugas: jenisTugas,
        sub_project: String(payload.sub_project || '').trim(),
        modul: Boolean(payload.modul),
        status_stages: statusStages,
        tanggal_mulai: tanggalMulai,
        tanggal_digunakan: tanggalDigunakan,
        durasi_pengerjaan: durasiPengerjaan,
        durasi_revisi: durasiRevisi,
        mulai_hold: mulaiHold,
        selesai_hold: selesaiHold,
        hold_hari_kerja: metrics.hold_hari_kerja,
        progress_pct: metrics.progress_pct,
        tahap_berikutnya: metrics.tahap_berikutnya,
        validasi_status: metrics.validasi_status,
        peringatan_deadline: metrics.peringatan_deadline,
        gdocs_url: normalizeDocUrl(String(payload.gdocs_url || '')) || extractGoogleDocsUrl(String(payload.description || ''))
      };
      simDb.tasks.push(rec);
      const syncedDoc = rec.gdocs_url ? upsertSimDocumentFromTaskLink(rec, rec.gdocs_url, actor) : null;
      simDb.activity.unshift({
        id: 'ACT-SIM-' + (simDb.activity.length + 1),
        entity_type: 'TASKS',
        entity_id: rec.id,
        project_id: rec.project_id,
        entry_type: 'SYSTEM_EVENT',
        body: `${actor?.full_name || 'Tim'} membuat tugas baru "${rec.title}" (${rec.task_key}).`,
        field_changed: 'status',
        old_value: '',
        new_value: rec.status,
        actor_email: actor?.email || '',
        actor_name: actor?.full_name || '',
        created_at: simNowIso(),
        is_seed: false
      });
      syncSimProjectCounts();
      return simOk({ item: { ...rec }, syncedDoc } as T, 'Tugas berhasil dibuat.');
    }
    case 'tasks.update':
    case 'tasks.moveStatus': {
      const found = simDb.tasks.find((t) => t.id === payload.id);
      if (!found) return simErr('Tugas tidak ditemukan.', 'NOT_FOUND');
      const prev = { ...found };
      Object.assign(found, payload, { updated_at: simNowIso() });
      if (typeof payload.assignee_email === 'string') {
        found.assignee_name =
          simDb.allowlist.find((u) => u.email === payload.assignee_email)?.full_name ||
          payload.assignee_email;
      }
      const metrics = computeNotionTaskMetrics({
        jenis_tugas: found.jenis_tugas,
        status: found.status,
        status_stages: found.status_stages,
        tanggal_mulai: found.tanggal_mulai,
        durasi_pengerjaan: found.durasi_pengerjaan,
        durasi_revisi: found.durasi_revisi,
        mulai_hold: found.mulai_hold,
        selesai_hold: found.selesai_hold,
        manual_due_date: found.due_date
      });
      const holdOrRevisiChanged =
        String(prev.mulai_hold || '') !== String(found.mulai_hold || '') ||
        String(prev.selesai_hold || '') !== String(found.selesai_hold || '') ||
        Number(prev.hold_hari_kerja || 0) !== Number(metrics.hold_hari_kerja || 0) ||
        Number(prev.durasi_revisi || 0) !== Number(found.durasi_revisi || 0) ||
        String(prev.tanggal_mulai || '') !== String(found.tanggal_mulai || '') ||
        String(prev.status_stages || '').includes('Hold') !== String(found.status_stages || '').includes('Hold') ||
        String(prev.status_stages || '').includes('Revisi') !== String(found.status_stages || '').includes('Revisi');
      if (holdOrRevisiChanged && String(payload.auto_deadline_rule || '').toUpperCase() !== 'MANUAL') {
        found.auto_deadline_rule = 'CUSTOM_SLA';
      }
      found.hold_hari_kerja = metrics.hold_hari_kerja;
      if (found.auto_deadline_rule !== 'MANUAL' && metrics.computed_due_date) {
        found.due_date = metrics.computed_due_date;
      }
      found.progress_pct = metrics.progress_pct;
      found.tahap_berikutnya = metrics.tahap_berikutnya;
      found.validasi_status = metrics.validasi_status;
      found.peringatan_deadline = metrics.peringatan_deadline;
      const linkedDoc = normalizeDocUrl(found.gdocs_url) || extractGoogleDocsUrl(found.description);
      if (linkedDoc) found.gdocs_url = linkedDoc;
      const syncedDoc = linkedDoc ? upsertSimDocumentFromTaskLink(found, linkedDoc, actor) : null;

      const tracked: Array<[string, string, string, string]> = [
        ['title', 'Nama Tugas', prev.title, found.title],
        ['tanggal_mulai', 'Tanggal Mulai', String(prev.tanggal_mulai || ''), String(found.tanggal_mulai || '')],
        ['due_date', 'Tanggal Tenggat', String(prev.due_date || ''), String(found.due_date || '')],
        ['durasi_pengerjaan', 'Durasi Pengerjaan', `${prev.durasi_pengerjaan || 0} hari`, `${found.durasi_pengerjaan || 0} hari`],
        ['hold_hari_kerja', 'Durasi Hold', `${prev.hold_hari_kerja || 0} hari`, `${found.hold_hari_kerja || 0} hari`],
        ['durasi_revisi', 'Durasi Revisi', `${prev.durasi_revisi || 0} hari`, `${found.durasi_revisi || 0} hari`],
        ['status', 'Status Kanban', prev.status, found.status],
        ['status_stages', 'Tahap Pengerjaan', String(prev.status_stages || ''), String(found.status_stages || '')],
        ['gdocs_url', 'Link Dokumen', String(prev.gdocs_url || ''), String(found.gdocs_url || '')],
        ['assignee_email', 'Personel', prev.assignee_name || prev.assignee_email, found.assignee_name || found.assignee_email]
      ];
      for (const [field, label, oldV, newV] of tracked) {
        if (oldV !== newV) {
          simDb.activity.unshift({
            id: 'ACT-SIM-' + (simDb.activity.length + 1),
            entity_type: 'TASKS',
            entity_id: found.id,
            project_id: found.project_id,
            entry_type: 'SYSTEM_EVENT',
            body: `${actor?.full_name || 'Tim'} mengubah ${label} pada tugas "${found.title}" (${found.task_key}).`,
            field_changed: field,
            old_value: oldV,
            new_value: newV,
            actor_email: actor?.email || '',
            actor_name: actor?.full_name || '',
            created_at: simNowIso(),
            is_seed: false
          });
        }
      }
      syncSimProjectCounts();
      return simOk({ item: { ...found } } as T, 'Tugas berhasil diperbarui.');
    }
    case 'tasks.delete': {
      const found = simDb.tasks.find((t) => t.id === payload.id);
      if (!found) return simErr('Tugas tidak ditemukan.', 'NOT_FOUND');
      found.is_archived = true;
      syncSimProjectCounts();
      return simOk({ item: found } as T, 'Tugas diarsipkan.');
    }
    case 'docs.list': {
      const list = simDb.documents.filter((d) => !d.is_archived).map((d) => ({ ...d }));
      return simOk({ items: list, total: list.length } as T, 'Daftar dokumen dimuat.');
    }
    case 'docs.get': {
      const item = simDb.documents.find((d) => d.id === payload.id);
      return item ? simOk({ item: { ...item } } as T, 'Detail dokumen dimuat.') : simErr('Dokumen tidak ditemukan.', 'NOT_FOUND');
    }
    case 'docs.create': {
      const rec: DocumentRecord = {
        id: 'DOC-SIM-' + (simDb.documents.length + 1),
        project_id: String(payload.project_id),
        parent_doc_id: String(payload.parent_doc_id || ''),
        title: String(payload.title || ''),
        category: String(payload.category || 'Umum'),
        content_markdown: String(payload.content_markdown || ''),
        gdocs_url: String(payload.gdocs_url || ''),
        tags: String(payload.tags || ''),
        status: (String(payload.status || 'DRAFT') as DocumentRecord['status']),
        file_id: '',
        file_url: '',
        file_name: '',
        author_email: actor?.email || '',
        last_editor_email: actor?.email || '',
        is_archived: false,
        created_at: simNowIso(),
        updated_at: simNowIso(),
        is_seed: false
      };
      simDb.documents.unshift(rec);
      return simOk({ item: { ...rec } } as T, 'Dokumen berhasil dibuat.');
    }
    case 'docs.update': {
      const found = simDb.documents.find((d) => d.id === payload.id);
      if (!found) return simErr('Dokumen tidak ditemukan.', 'NOT_FOUND');
      Object.assign(found, payload, { last_editor_email: actor?.email || '', updated_at: simNowIso() });
      return simOk({ item: { ...found } } as T, 'Dokumen diperbarui.');
    }
    case 'docs.delete': {
      const found = simDb.documents.find((d) => d.id === payload.id);
      if (!found) return simErr('Dokumen tidak ditemukan.', 'NOT_FOUND');
      found.is_archived = true;
      return simOk({ item: { ...found } } as T, 'Dokumen diarsipkan.');
    }
    case 'activity.list': {
      const items = simDb.activity.map((a) => ({ ...a }));
      return simOk({ items, total: items.length } as T, 'Riwayat aktivitas dimuat.');
    }
    case 'comments.create': {
      const rec: ActivityCommentRecord = {
        id: 'ACT-SIM-' + (simDb.activity.length + 1),
        entity_type: String(payload.entity_type || 'TASKS') as ActivityCommentRecord['entity_type'],
        entity_id: String(payload.entity_id || ''),
        project_id: String(payload.project_id || ''),
        entry_type: 'COMMENT',
        body: String(payload.body || ''),
        field_changed: '',
        old_value: '',
        new_value: '',
        actor_email: actor?.email || '',
        actor_name: actor?.full_name || '',
        created_at: simNowIso(),
        is_seed: false
      };
      simDb.activity.unshift(rec);
      if (rec.entity_type === 'TASKS') {
        const task = simDb.tasks.find((t) => t.id === rec.entity_id);
        if (task) task.comment_count = (task.comment_count || 0) + 1;
      }
      return simOk({ item: rec } as T, 'Komentar berhasil ditambahkan.');
    }
    case 'file.ticket':
      return simOk({ ticket: 'sim-ticket-' + Date.now(), expiresInSeconds: 300, visibility: 'private' } as T, 'Tiket diterbitkan.');
    case 'file.upload':
    case 'file.replace': {
      const fakeId = 'sim-drive-' + Date.now();
      const fakeUrl = 'https://drive.google.com/file/d/' + fakeId + '/view';
      const fileName = String(payload.fileName || 'lampiran.pdf');
      if (payload.entity === 'tasks') {
        const t = simDb.tasks.find((x) => x.id === payload.entityId);
        if (t) Object.assign(t, { file_id: fakeId, file_url: fakeUrl, file_name: fileName, updated_at: simNowIso() });
      } else {
        const d = simDb.documents.find((x) => x.id === payload.entityId);
        if (d) Object.assign(d, { file_id: fakeId, file_url: fakeUrl, file_name: fileName, updated_at: simNowIso() });
      }
      return simOk({ file_id: fakeId, file_url: fakeUrl, file_name: fileName, visibility: 'private' } as T, 'Lampiran tersimpan Private (simulasi).');
    }
    case 'file.delete': {
      if (payload.entity === 'tasks') {
        const t = simDb.tasks.find((x) => x.id === payload.entityId);
        if (t) Object.assign(t, { file_id: '', file_url: '', file_name: '', updated_at: simNowIso() });
      } else {
        const d = simDb.documents.find((x) => x.id === payload.entityId);
        if (d) Object.assign(d, { file_id: '', file_url: '', file_name: '', updated_at: simNowIso() });
      }
      return simOk({ deleted: true } as T, 'Lampiran dihapus (simulasi).');
    }
    case 'profile.update': {
      const email = String(getSessionUser()?.email || '').trim().toLowerCase();
      const member = simDb.allowlist.find((m) => String(m.email || '').trim().toLowerCase() === email);
      if (member) {
        member.avatar_url = String(payload.avatar_url || '').trim();
        member.avatar_style = String(payload.avatar_style || 'auto').trim();
        member.tagline = String(payload.tagline || '').trim();
        member.updated_at = simNowIso();
      }
      return simOk({ item: member || null } as T, 'Profil & avatar berhasil disimpan (mode simulasi).');
    }

    case 'team.list': {
      const items = simDb.allowlist.map((u) => ({ ...u }));
      return simOk({ items, total: items.length } as T, 'Daftar tim dimuat.');
    }
    case 'team.upsert': {
      const existing = simDb.allowlist.find((u) => u.id === payload.id);
      if (existing) {
        Object.assign(existing, payload, { updated_at: simNowIso() });
        return simOk({ item: existing } as T, 'Anggota diperbarui.');
      }
      const created: AllowlistMember = {
        id: 'USR-SIM-' + (simDb.allowlist.length + 1),
        email: String(payload.email || ''),
        full_name: String(payload.full_name || ''),
        role: (String(payload.role || 'MEMBER') as AllowlistMember['role']),
        department: String(payload.department || ''),
        status: (String(payload.status || 'ACTIVE') as AllowlistMember['status']),
        created_at: simNowIso(),
        updated_at: simNowIso(),
        is_seed: false
      };
      simDb.allowlist.push(created);
      return simOk({ item: created } as T, 'Anggota ditambahkan.');
    }
    case 'admin.diagnostics':
      return simOk(
        {
          ok: true,
          appName: 'Hikmahku Hub',
          kbVersion: '2.1.0',
          schemaVersion: '1.0.0',
          accessProfile: 'P4',
          timeZone: 'Asia/Jakarta',
          spreadsheetId: 'SIMULATION_MODE',
          driveRootReady: true,
          googleClientIdSet: Boolean(getGoogleClientId()),
          adminPassphraseReady: true,
          adminPinReady: true,
          totalSeedRows: 11,
          sheets: {
            PROJECTS: { exists: true, rows: simDb.projects.length, seedRows: 2, classification: 'INTERNAL', concurrencyMode: 'OPTIMISTIC_VERSION' },
            TASKS: { exists: true, rows: simDb.tasks.length, seedRows: 5, classification: 'CONFIDENTIAL', concurrencyMode: 'OPTIMISTIC_VERSION' },
            DOCUMENTS: { exists: true, rows: simDb.documents.length, seedRows: 2, classification: 'CONFIDENTIAL', concurrencyMode: 'OPTIMISTIC_VERSION' },
            ACTIVITY_COMMENTS: { exists: true, rows: simDb.activity.length, seedRows: 1, classification: 'INTERNAL', concurrencyMode: 'DELTA_LOCK_ONLY' },
            ALLOWLIST: { exists: true, rows: simDb.allowlist.length, seedRows: 3, classification: 'CONFIDENTIAL', concurrencyMode: 'OPTIMISTIC_VERSION' }
          }
        } as T,
        'Diagnostik simulasi dimuat.'
      );
    case 'admin.purgeSeed':
      simDb.projects = simDb.projects.filter((p) => !p.is_seed);
      simDb.tasks = simDb.tasks.filter((t) => !t.is_seed);
      simDb.documents = simDb.documents.filter((d) => !d.is_seed);
      simDb.activity = simDb.activity.filter((a) => !a.is_seed);
      return simOk({ removed: { PROJECTS: 2, TASKS: 5, DOCUMENTS: 2, ACTIVITY_COMMENTS: 1 } } as T, 'Data seed dibersihkan.');
    case 'admin.syncSupabase':
      return simOk(
        {
          ok: true,
          syncedAt: simNowIso(),
          results: {
            ALLOWLIST: { ok: true, rowCount: simDb.allowlist.length },
            PROJECTS: { ok: true, rowCount: simDb.projects.length },
            TASKS: { ok: true, rowCount: simDb.tasks.length },
            DOCUMENTS: { ok: true, rowCount: simDb.documents.length },
            ACTIVITY_COMMENTS: { ok: true, rowCount: simDb.activity.length }
          }
        } as T,
        'Sinkronisasi Supabase Read-Mirror (mode simulasi) berhasil.'
      );
    default:
      return simErr('Action tidak dikenal.', 'NOT_FOUND');
  }
}
