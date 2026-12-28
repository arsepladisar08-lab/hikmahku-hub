/**
 * ============================================================================
 * HIKMAHKU HUB — SUPABASE EDGE FUNCTION READ-MIRROR (hikmahku-read-mirror)
 * ============================================================================
 * - Melayani baca cepat (~100-250ms) untuk aksi read-only Hikmahku Hub:
 *   projects.list, projects.get, tasks.list, tasks.get, docs.list, docs.get,
 *   activity.list, team.list, mirror.health
 * - Memverifikasi token sesi P4 Hikmahku (HMAC-SHA256) identik dengan code.gs
 * - Menggunakan SUPABASE_SERVICE_ROLE_KEY hanya di server Edge (tidak pernah ke browser)
 * - Jika tabel mirror belum pernah disinkronkan (cold), mengembalikan HTTP 503
 *   code="MIRROR_COLD" agar gasClient.ts otomatis fallback ke GAS /exec.
 * ============================================================================
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const SCHEMA_VERSION = '1.0.0';
const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey, x-client-info',
  'Content-Type': 'application/json; charset=utf-8'
};

interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: 'MEMBER' | 'LEAD' | 'ADMIN';
  iat: number;
  exp: number;
  jti?: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: CORS_HEADERS
  });
}

function createEnvelope(
  status: 'success' | 'error',
  data: unknown,
  message: string,
  code: string,
  extraMeta?: Record<string, unknown>
) {
  return {
    status,
    data,
    message,
    code,
    meta: {
      schemaVersion: SCHEMA_VERSION,
      timestamp: new Date().toISOString(),
      source: 'supabase-mirror',
      ...(extraMeta || {})
    }
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64Url: string): string {
  let padded = b64Url.replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4 !== 0) {
    padded += '=';
  }
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function constantTimeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const cA = i < a.length ? a.charCodeAt(i) : 0;
    const cB = i < b.length ? b.charCodeAt(i) : 0;
    diff |= cA ^ cB;
  }
  return diff === 0;
}

async function verifySessionToken(
  tokenStr: string | null | undefined,
  secret: string
): Promise<{ valid: boolean; expired?: boolean; message?: string; session?: SessionPayload }> {
  if (!tokenStr || typeof tokenStr !== 'string') {
    return { valid: false, message: 'Token sesi wajib disertakan.' };
  }
  const parts = tokenStr.split('.');
  if (parts.length !== 2) {
    return { valid: false, message: 'Format token sesi tidak valid.' };
  }

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(parts[0]));
  const expectedSig = bytesToBase64Url(new Uint8Array(sigBuf));

  if (!constantTimeEqual(parts[1], expectedSig)) {
    return { valid: false, message: 'Tanda tangan token sesi tidak valid.' };
  }

  let payload: SessionPayload;
  try {
    payload = JSON.parse(base64UrlToUtf8(parts[0])) as SessionPayload;
  } catch {
    return { valid: false, message: 'Payload token sesi rusak.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || nowSec >= Number(payload.exp)) {
    return { valid: false, expired: true, message: 'Sesi Anda telah kedaluwarsa. Silakan masuk kembali.' };
  }

  return { valid: true, session: payload };
}

function isTruthyBool(val: unknown): boolean {
  if (val === true || val === 1) return true;
  const s = String(val ?? '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function stripSyncedAt<T extends Record<string, unknown>>(row: T): Omit<T, 'synced_at'> {
  const { synced_at: _omit, ...rest } = row;
  return rest;
}

function getTodayJakartaIso(): string {
  // Asia/Jakarta UTC+7
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      createEnvelope('error', null, 'Gunakan HTTP POST untuk mengakses Read-Mirror.', 'VALIDATION_ERROR'),
      405
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const hmacSecret = Deno.env.get('AUTH_HMAC_SECRET') || '';

  if (!supabaseUrl || !serviceRoleKey || !hmacSecret) {
    return jsonResponse(
      createEnvelope(
        'error',
        null,
        'Konfigurasi secrets Edge Function (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AUTH_HMAC_SECRET) belum lengkap.',
        'MIRROR_COLD'
      ),
      503
    );
  }

  let body: { action?: string; auth?: string | null; payload?: Record<string, unknown> };
  try {
    const raw = await req.text();
    body = JSON.parse(raw);
  } catch {
    return jsonResponse(
      createEnvelope('error', null, 'Body JSON tidak valid.', 'VALIDATION_ERROR'),
      400
    );
  }

  const action = String(body.action || '').trim();
  const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};

  const verified = await verifySessionToken(body.auth, hmacSecret);
  if (!verified.valid) {
    return jsonResponse(
      createEnvelope('error', null, verified.message || 'Sesi tidak valid.', 'FORBIDDEN', {
        sessionExpired: Boolean(verified.expired)
      }),
      401
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  // Helper: cek apakah sheet sudah pernah tersinkronisasi minimal sekali
  async function requireWarmSheet(sheetName: string): Promise<{ warm: boolean; syncedAt?: string }> {
    const { data, error } = await supabase
      .from('hikmahku_mirror_meta')
      .select('last_synced_at, row_count')
      .eq('sheet_name', sheetName)
      .maybeSingle();

    if (error || !data) {
      return { warm: false };
    }
    return { warm: true, syncedAt: String(data.last_synced_at || '') };
  }

  try {
    if (action === 'mirror.health') {
      const { data, error } = await supabase
        .from('hikmahku_mirror_meta')
        .select('*')
        .order('sheet_name', { ascending: true });
      if (error) throw error;
      return jsonResponse(
        createEnvelope('success', { sheets: data || [] }, 'Status mirror Supabase aktif.', 'OK')
      );
    }

    if (action === 'projects.list') {
      const meta = await requireWarmSheet('PROJECTS');
      if (!meta.warm) {
        return jsonResponse(createEnvelope('error', null, 'Mirror PROJECTS belum disinkronkan.', 'MIRROR_COLD'), 503);
      }
      const { data, error } = await supabase.from('hikmahku_projects').select('*');
      if (error) throw error;

      const includeArchived = isTruthyBool(payload.includeArchived);
      const statusFilter = String(payload.status || '').trim().toUpperCase();
      const q = String(payload.q || '').trim().toLowerCase();

      const filtered = (data || [])
        .map(stripSyncedAt)
        .filter((item) => {
          if (!includeArchived && isTruthyBool(item.is_archived)) return false;
          if (statusFilter && String(item.status || '').toUpperCase() !== statusFilter) return false;
          if (q) {
            const hay = `${item.project_code} ${item.name} ${item.description} ${item.lead_email}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

      return jsonResponse(
        createEnvelope('success', { items: filtered, total: filtered.length }, 'Daftar proyek dimuat.', 'OK', {
          syncedAt: meta.syncedAt
        })
      );
    }

    if (action === 'projects.get') {
      const meta = await requireWarmSheet('PROJECTS');
      if (!meta.warm) {
        return jsonResponse(createEnvelope('error', null, 'Mirror PROJECTS belum disinkronkan.', 'MIRROR_COLD'), 503);
      }
      const id = String(payload.id || '').trim();
      if (!id) {
        return jsonResponse(createEnvelope('error', null, 'Parameter id proyek wajib diisi.', 'VALIDATION_ERROR'), 400);
      }
      const { data, error } = await supabase.from('hikmahku_projects').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!data) {
        return jsonResponse(createEnvelope('error', null, 'Proyek tidak ditemukan.', 'NOT_FOUND'), 404);
      }
      return jsonResponse(
        createEnvelope('success', { item: stripSyncedAt(data) }, 'Detail proyek dimuat.', 'OK', {
          syncedAt: meta.syncedAt
        })
      );
    }

    if (action === 'tasks.list') {
      const meta = await requireWarmSheet('TASKS');
      if (!meta.warm) {
        return jsonResponse(createEnvelope('error', null, 'Mirror TASKS belum disinkronkan.', 'MIRROR_COLD'), 503);
      }
      const { data, error } = await supabase
        .from('hikmahku_tasks')
        .select('*')
        .order('board_order', { ascending: true });
      if (error) throw error;

      const includeArchived = isTruthyBool(payload.includeArchived);
      const projectId = String(payload.project_id || '').trim();
      const status = String(payload.status || '').trim().toUpperCase();
      const priority = String(payload.priority || '').trim().toUpperCase();
      const assignee = String(payload.assignee_email || '').trim().toLowerCase();
      const overdueOnly = isTruthyBool(payload.overdueOnly);
      const q = String(payload.q || '').trim().toLowerCase();
      const todayStr = getTodayJakartaIso();

      const filtered = (data || [])
        .map(stripSyncedAt)
        .filter((t) => {
          if (!includeArchived && isTruthyBool(t.is_archived)) return false;
          if (projectId && String(t.project_id) !== projectId) return false;
          if (status && String(t.status || '').toUpperCase() !== status) return false;
          if (priority && String(t.priority || '').toUpperCase() !== priority) return false;
          if (assignee && String(t.assignee_email || '').toLowerCase() !== assignee) return false;
          if (overdueOnly) {
            if (!t.due_date || String(t.status) === 'DONE' || String(t.due_date) >= todayStr) return false;
          }
          if (q) {
            const hay = `${t.task_key} ${t.title} ${t.description} ${t.assignee_name}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

      const total = filtered.length;
      const offset = Math.max(0, Number(payload.offset || 0));
      const limit = Number(payload.limit || 0);
      const sliced = limit > 0 ? filtered.slice(offset, offset + limit) : filtered;
      const hasMore = limit > 0 ? offset + sliced.length < total : false;

      return jsonResponse(
        createEnvelope(
          'success',
          { items: sliced, total, offset, hasMore },
          'Daftar tugas dimuat.',
          'OK',
          { syncedAt: meta.syncedAt }
        )
      );
    }

    if (action === 'tasks.get') {
      const meta = await requireWarmSheet('TASKS');
      if (!meta.warm) {
        return jsonResponse(createEnvelope('error', null, 'Mirror TASKS belum disinkronkan.', 'MIRROR_COLD'), 503);
      }
      const id = String(payload.id || '').trim();
      if (!id) {
        return jsonResponse(createEnvelope('error', null, 'Parameter id tugas wajib diisi.', 'VALIDATION_ERROR'), 400);
      }
      const { data, error } = await supabase.from('hikmahku_tasks').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!data) {
        return jsonResponse(createEnvelope('error', null, 'Tugas tidak ditemukan.', 'NOT_FOUND'), 404);
      }
      return jsonResponse(
        createEnvelope('success', { item: stripSyncedAt(data) }, 'Detail tugas dimuat.', 'OK', {
          syncedAt: meta.syncedAt
        })
      );
    }

    if (action === 'docs.list') {
      const meta = await requireWarmSheet('DOCUMENTS');
      if (!meta.warm) {
        return jsonResponse(createEnvelope('error', null, 'Mirror DOCUMENTS belum disinkronkan.', 'MIRROR_COLD'), 503);
      }
      const { data, error } = await supabase.from('hikmahku_documents').select('*');
      if (error) throw error;

      const includeArchived = isTruthyBool(payload.includeArchived);
      const projectId = String(payload.project_id || '').trim();
      const category = String(payload.category || '').trim().toLowerCase();
      const status = String(payload.status || '').trim().toUpperCase();
      const tag = String(payload.tag || '').trim().toLowerCase();
      const q = String(payload.q || '').trim().toLowerCase();

      const filtered = (data || [])
        .map(stripSyncedAt)
        .filter((d) => {
          if (!includeArchived && isTruthyBool(d.is_archived)) return false;
          if (projectId && String(d.project_id) !== projectId) return false;
          if (category && String(d.category || '').toLowerCase() !== category) return false;
          if (status && String(d.status || '').toUpperCase() !== status) return false;
          if (tag && !String(d.tags || '').toLowerCase().includes(tag)) return false;
          if (q) {
            const hay = `${d.title} ${d.category} ${d.tags} ${d.content_markdown}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

      return jsonResponse(
        createEnvelope('success', { items: filtered, total: filtered.length }, 'Daftar dokumen dimuat.', 'OK', {
          syncedAt: meta.syncedAt
        })
      );
    }

    if (action === 'docs.get') {
      const meta = await requireWarmSheet('DOCUMENTS');
      if (!meta.warm) {
        return jsonResponse(createEnvelope('error', null, 'Mirror DOCUMENTS belum disinkronkan.', 'MIRROR_COLD'), 503);
      }
      const id = String(payload.id || '').trim();
      if (!id) {
        return jsonResponse(createEnvelope('error', null, 'Parameter id dokumen wajib diisi.', 'VALIDATION_ERROR'), 400);
      }
      const { data, error } = await supabase.from('hikmahku_documents').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      if (!data) {
        return jsonResponse(createEnvelope('error', null, 'Dokumen tidak ditemukan.', 'NOT_FOUND'), 404);
      }
      return jsonResponse(
        createEnvelope('success', { item: stripSyncedAt(data) }, 'Detail dokumen dimuat.', 'OK', {
          syncedAt: meta.syncedAt
        })
      );
    }

    if (action === 'activity.list') {
      const meta = await requireWarmSheet('ACTIVITY_COMMENTS');
      if (!meta.warm) {
        return jsonResponse(createEnvelope('error', null, 'Mirror ACTIVITY_COMMENTS belum disinkronkan.', 'MIRROR_COLD'), 503);
      }
      const { data, error } = await supabase
        .from('hikmahku_activity_comments')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;

      const projectId = String(payload.project_id || '').trim();
      const entityType = String(payload.entity_type || '').trim().toUpperCase();
      const entityId = String(payload.entity_id || '').trim();
      const entryType = String(payload.entry_type || '').trim().toUpperCase();
      const limit = Math.min(200, Math.max(1, Number(payload.limit || 100)));

      const filtered = (data || [])
        .map(stripSyncedAt)
        .filter((a) => {
          if (projectId && String(a.project_id) !== projectId) return false;
          if (entityType && String(a.entity_type || '').toUpperCase() !== entityType) return false;
          if (entityId && String(a.entity_id) !== entityId) return false;
          if (entryType && String(a.entry_type || '').toUpperCase() !== entryType) return false;
          return true;
        });

      const sliced = filtered.slice(0, limit);
      return jsonResponse(
        createEnvelope('success', { items: sliced, total: filtered.length }, 'Riwayat aktivitas dimuat.', 'OK', {
          syncedAt: meta.syncedAt
        })
      );
    }

    if (action === 'team.list') {
      const meta = await requireWarmSheet('ALLOWLIST');
      if (!meta.warm) {
        return jsonResponse(createEnvelope('error', null, 'Mirror ALLOWLIST belum disinkronkan.', 'MIRROR_COLD'), 503);
      }
      const { data, error } = await supabase.from('hikmahku_allowlist').select('*');
      if (error) throw error;

      const statusFilter = String(payload.status || '').trim().toUpperCase();
      const filtered = (data || [])
        .map(stripSyncedAt)
        .filter((u) => {
          if (statusFilter && String(u.status || '').toUpperCase() !== statusFilter) return false;
          return true;
        });

      return jsonResponse(
        createEnvelope('success', { items: filtered, total: filtered.length }, 'Daftar anggota tim dimuat.', 'OK', {
          syncedAt: meta.syncedAt
        })
      );
    }

    return jsonResponse(
      createEnvelope('error', null, `Action ${action} bukan aksi baca mirror.`, 'NOT_FOUND'),
      404
    );
  } catch (err) {
    console.error('hikmahku-read-mirror error:', err);
    return jsonResponse(
      createEnvelope('error', null, 'Gagal membaca mirror Supabase; beralih ke GAS.', 'INTERNAL_ERROR'),
      500
    );
  }
});
