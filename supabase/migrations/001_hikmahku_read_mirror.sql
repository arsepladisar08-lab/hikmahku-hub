-- ============================================================================
-- HIKMAHKU HUB — SUPABASE READ-MIRROR SCHEMA (001_hikmahku_read_mirror.sql)
-- Arsitektur: CQRS Read-Mirror Cache (Google Sheets = 100% Single Source of Truth)
-- Keamanan: RLS aktif penuh pada semua tabel, ZERO akses anon/publik.
--           Hanya service_role (Edge Function terautentikasi + GAS write-through)
--           yang boleh membaca dan menyinkronkan data.
-- ============================================================================

-- 1. Metadata Sinkronisasi (Memantau kesegaran & status cold/warm mirror)
create table if not exists public.hikmahku_mirror_meta (
  sheet_name text primary key,
  row_count integer not null default 0,
  last_synced_at timestamptz not null default now(),
  last_sync_source text not null default 'gas',
  last_action text not null default ''
);

-- 2. Mirror Sheet: ALLOWLIST
create table if not exists public.hikmahku_allowlist (
  id text primary key,
  email text not null,
  alt_emails text not null default '',
  full_name text not null default '',
  role text not null default 'MEMBER',
  department text not null default '',
  status text not null default 'ACTIVE',
  avatar_url text not null default '',
  avatar_style text not null default 'auto',
  tagline text not null default '',
  created_at text not null default '',
  updated_at text not null default '',
  is_seed boolean not null default false,
  synced_at timestamptz not null default now()
);

create index if not exists idx_hikmahku_allowlist_email on public.hikmahku_allowlist (lower(email));
create index if not exists idx_hikmahku_allowlist_status on public.hikmahku_allowlist (status);

-- 3. Mirror Sheet: PROJECTS
create table if not exists public.hikmahku_projects (
  id text primary key,
  project_code text not null default '',
  name text not null default '',
  description text not null default '',
  lead_email text not null default '',
  status text not null default 'ACTIVE',
  start_date text not null default '',
  target_end_date text not null default '',
  task_count integer not null default 0,
  completed_task_count integer not null default 0,
  is_archived boolean not null default false,
  created_by text not null default '',
  created_at text not null default '',
  updated_at text not null default '',
  is_seed boolean not null default false,
  sub_projects text not null default '',
  synced_at timestamptz not null default now()
);

create index if not exists idx_hikmahku_projects_active on public.hikmahku_projects (is_archived, status);

-- 4. Mirror Sheet: TASKS
create table if not exists public.hikmahku_tasks (
  id text primary key,
  project_id text not null default '',
  task_key text not null default '',
  title text not null default '',
  description text not null default '',
  status text not null default 'TODO',
  priority text not null default 'MEDIUM',
  assignee_email text not null default '',
  assignee_name text not null default '',
  due_date text not null default '',
  auto_deadline_rule text not null default 'PRIORITY_SLA',
  sla_days integer not null default 5,
  board_order integer not null default 0,
  file_id text not null default '',
  file_url text not null default '',
  file_name text not null default '',
  comment_count integer not null default 0,
  is_archived boolean not null default false,
  created_by text not null default '',
  created_at text not null default '',
  updated_at text not null default '',
  is_seed boolean not null default false,
  jenis_tugas text not null default '',
  sub_project text not null default '',
  modul boolean not null default false,
  status_stages text not null default '',
  durasi_pengerjaan integer not null default 0,
  durasi_revisi integer not null default 0,
  mulai_hold text not null default '',
  selesai_hold text not null default '',
  hold_hari_kerja integer not null default 0,
  tanggal_mulai text not null default '',
  tanggal_digunakan text not null default '',
  progress_pct integer not null default 0,
  tahap_berikutnya text not null default '',
  validasi_status text not null default '',
  peringatan_deadline text not null default 'On Progress',
  gdocs_url text not null default '',
  synced_at timestamptz not null default now()
);

create index if not exists idx_hikmahku_tasks_board on public.hikmahku_tasks (is_archived, board_order);
create index if not exists idx_hikmahku_tasks_project_status on public.hikmahku_tasks (project_id, status);
create index if not exists idx_hikmahku_tasks_assignee on public.hikmahku_tasks (lower(assignee_email));
create index if not exists idx_hikmahku_tasks_due on public.hikmahku_tasks (due_date);

-- 5. Mirror Sheet: DOCUMENTS
create table if not exists public.hikmahku_documents (
  id text primary key,
  project_id text not null default '',
  parent_doc_id text not null default '',
  title text not null default '',
  category text not null default 'Umum',
  content_markdown text not null default '',
  gdocs_url text not null default '',
  tags text not null default '',
  status text not null default 'DRAFT',
  file_id text not null default '',
  file_url text not null default '',
  file_name text not null default '',
  author_email text not null default '',
  last_editor_email text not null default '',
  is_archived boolean not null default false,
  created_at text not null default '',
  updated_at text not null default '',
  is_seed boolean not null default false,
  synced_at timestamptz not null default now()
);

create index if not exists idx_hikmahku_documents_active on public.hikmahku_documents (is_archived, project_id);
create index if not exists idx_hikmahku_documents_cat on public.hikmahku_documents (lower(category), status);

-- 6. Mirror Sheet: ACTIVITY_COMMENTS
create table if not exists public.hikmahku_activity_comments (
  id text primary key,
  entity_type text not null default 'TASKS',
  entity_id text not null default '',
  project_id text not null default '',
  entry_type text not null default 'SYSTEM_EVENT',
  body text not null default '',
  field_changed text not null default '',
  old_value text not null default '',
  new_value text not null default '',
  actor_email text not null default '',
  actor_name text not null default '',
  created_at text not null default '',
  is_seed boolean not null default false,
  synced_at timestamptz not null default now()
);

create index if not exists idx_hikmahku_activity_created on public.hikmahku_activity_comments (created_at desc);
create index if not exists idx_hikmahku_activity_entity on public.hikmahku_activity_comments (entity_type, entity_id);
create index if not exists idx_hikmahku_activity_project on public.hikmahku_activity_comments (project_id);

-- ============================================================================
-- ROW LEVEL SECURITY (P4 Internal-Only: Zero Public/Anon Read or Write)
-- ============================================================================
alter table public.hikmahku_mirror_meta enable row level security;
alter table public.hikmahku_allowlist enable row level security;
alter table public.hikmahku_projects enable row level security;
alter table public.hikmahku_tasks enable row level security;
alter table public.hikmahku_documents enable row level security;
alter table public.hikmahku_activity_comments enable row level security;

revoke all on public.hikmahku_mirror_meta from anon, authenticated;
revoke all on public.hikmahku_allowlist from anon, authenticated;
revoke all on public.hikmahku_projects from anon, authenticated;
revoke all on public.hikmahku_tasks from anon, authenticated;
revoke all on public.hikmahku_documents from anon, authenticated;
revoke all on public.hikmahku_activity_comments from anon, authenticated;

-- ============================================================================
-- ATOMIC RECONCILIATION RPC (Google Sheets Selalu Menang)
-- Dipanggil oleh code.gs via POST /rest/v1/rpc/hikmahku_replace_sheet_mirror
-- ============================================================================
create or replace function public.hikmahku_replace_sheet_mirror(
  p_sheet_name text,
  p_rows jsonb,
  p_source text default 'gas-write-through',
  p_action text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sheet text := upper(trim(coalesce(p_sheet_name, '')));
  v_rows jsonb := coalesce(p_rows, '[]'::jsonb);
  v_count integer := 0;
  v_ids text[];
begin
  if jsonb_typeof(v_rows) <> 'array' then
    raise exception 'p_rows harus berupa JSON array';
  end if;

  select coalesce(array_agg(r->>'id'), array[]::text[])
    into v_ids
  from jsonb_array_elements(v_rows) as r
  where coalesce(r->>'id', '') <> '';

  if v_sheet = 'ALLOWLIST' then
    insert into public.hikmahku_allowlist (
      id, email, alt_emails, full_name, role, department, status,
      avatar_url, avatar_style, tagline, created_at, updated_at, is_seed, synced_at
    )
    select
      r->>'id',
      coalesce(r->>'email', ''),
      coalesce(r->>'alt_emails', ''),
      coalesce(r->>'full_name', ''),
      coalesce(nullif(r->>'role', ''), 'MEMBER'),
      coalesce(r->>'department', ''),
      coalesce(nullif(r->>'status', ''), 'ACTIVE'),
      coalesce(r->>'avatar_url', ''),
      coalesce(nullif(r->>'avatar_style', ''), 'auto'),
      coalesce(r->>'tagline', ''),
      coalesce(r->>'created_at', ''),
      coalesce(r->>'updated_at', ''),
      coalesce((r->>'is_seed')::boolean, false),
      now()
    from jsonb_array_elements(v_rows) as r
    where coalesce(r->>'id', '') <> ''
    on conflict (id) do update set
      email = excluded.email,
      alt_emails = excluded.alt_emails,
      full_name = excluded.full_name,
      role = excluded.role,
      department = excluded.department,
      status = excluded.status,
      avatar_url = excluded.avatar_url,
      avatar_style = excluded.avatar_style,
      tagline = excluded.tagline,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      is_seed = excluded.is_seed,
      synced_at = now();

    delete from public.hikmahku_allowlist where not (id = any(v_ids));
    select count(*) into v_count from public.hikmahku_allowlist;

  elsif v_sheet = 'PROJECTS' then
    insert into public.hikmahku_projects (
      id, project_code, name, description, lead_email, status,
      start_date, target_end_date, task_count, completed_task_count,
      is_archived, created_by, created_at, updated_at, is_seed, sub_projects, synced_at
    )
    select
      r->>'id',
      coalesce(r->>'project_code', ''),
      coalesce(r->>'name', ''),
      coalesce(r->>'description', ''),
      coalesce(r->>'lead_email', ''),
      coalesce(nullif(r->>'status', ''), 'ACTIVE'),
      coalesce(r->>'start_date', ''),
      coalesce(r->>'target_end_date', ''),
      coalesce((r->>'task_count')::integer, 0),
      coalesce((r->>'completed_task_count')::integer, 0),
      coalesce((r->>'is_archived')::boolean, false),
      coalesce(r->>'created_by', ''),
      coalesce(r->>'created_at', ''),
      coalesce(r->>'updated_at', ''),
      coalesce((r->>'is_seed')::boolean, false),
      coalesce(r->>'sub_projects', ''),
      now()
    from jsonb_array_elements(v_rows) as r
    where coalesce(r->>'id', '') <> ''
    on conflict (id) do update set
      project_code = excluded.project_code,
      name = excluded.name,
      description = excluded.description,
      lead_email = excluded.lead_email,
      status = excluded.status,
      start_date = excluded.start_date,
      target_end_date = excluded.target_end_date,
      task_count = excluded.task_count,
      completed_task_count = excluded.completed_task_count,
      is_archived = excluded.is_archived,
      created_by = excluded.created_by,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      is_seed = excluded.is_seed,
      sub_projects = excluded.sub_projects,
      synced_at = now();

    delete from public.hikmahku_projects where not (id = any(v_ids));
    select count(*) into v_count from public.hikmahku_projects;

  elsif v_sheet = 'TASKS' then
    insert into public.hikmahku_tasks (
      id, project_id, task_key, title, description, status, priority,
      assignee_email, assignee_name, due_date, auto_deadline_rule, sla_days,
      board_order, file_id, file_url, file_name, comment_count, is_archived,
      created_by, created_at, updated_at, is_seed, jenis_tugas, sub_project,
      modul, status_stages, durasi_pengerjaan, durasi_revisi, mulai_hold,
      selesai_hold, hold_hari_kerja, tanggal_mulai, tanggal_digunakan,
      progress_pct, tahap_berikutnya, validasi_status, peringatan_deadline,
      gdocs_url, synced_at
    )
    select
      r->>'id',
      coalesce(r->>'project_id', ''),
      coalesce(r->>'task_key', ''),
      coalesce(r->>'title', ''),
      coalesce(r->>'description', ''),
      coalesce(nullif(r->>'status', ''), 'TODO'),
      coalesce(nullif(r->>'priority', ''), 'MEDIUM'),
      coalesce(r->>'assignee_email', ''),
      coalesce(r->>'assignee_name', ''),
      coalesce(r->>'due_date', ''),
      coalesce(nullif(r->>'auto_deadline_rule', ''), 'PRIORITY_SLA'),
      coalesce((r->>'sla_days')::integer, 5),
      coalesce((r->>'board_order')::integer, 0),
      coalesce(r->>'file_id', ''),
      coalesce(r->>'file_url', ''),
      coalesce(r->>'file_name', ''),
      coalesce((r->>'comment_count')::integer, 0),
      coalesce((r->>'is_archived')::boolean, false),
      coalesce(r->>'created_by', ''),
      coalesce(r->>'created_at', ''),
      coalesce(r->>'updated_at', ''),
      coalesce((r->>'is_seed')::boolean, false),
      coalesce(r->>'jenis_tugas', ''),
      coalesce(r->>'sub_project', ''),
      coalesce((r->>'modul')::boolean, false),
      coalesce(r->>'status_stages', ''),
      coalesce((r->>'durasi_pengerjaan')::integer, 0),
      coalesce((r->>'durasi_revisi')::integer, 0),
      coalesce(r->>'mulai_hold', ''),
      coalesce(r->>'selesai_hold', ''),
      coalesce((r->>'hold_hari_kerja')::integer, 0),
      coalesce(r->>'tanggal_mulai', ''),
      coalesce(r->>'tanggal_digunakan', ''),
      coalesce((r->>'progress_pct')::integer, 0),
      coalesce(r->>'tahap_berikutnya', ''),
      coalesce(r->>'validasi_status', ''),
      coalesce(nullif(r->>'peringatan_deadline', ''), 'On Progress'),
      coalesce(r->>'gdocs_url', ''),
      now()
    from jsonb_array_elements(v_rows) as r
    where coalesce(r->>'id', '') <> ''
    on conflict (id) do update set
      project_id = excluded.project_id,
      task_key = excluded.task_key,
      title = excluded.title,
      description = excluded.description,
      status = excluded.status,
      priority = excluded.priority,
      assignee_email = excluded.assignee_email,
      assignee_name = excluded.assignee_name,
      due_date = excluded.due_date,
      auto_deadline_rule = excluded.auto_deadline_rule,
      sla_days = excluded.sla_days,
      board_order = excluded.board_order,
      file_id = excluded.file_id,
      file_url = excluded.file_url,
      file_name = excluded.file_name,
      comment_count = excluded.comment_count,
      is_archived = excluded.is_archived,
      created_by = excluded.created_by,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      is_seed = excluded.is_seed,
      jenis_tugas = excluded.jenis_tugas,
      sub_project = excluded.sub_project,
      modul = excluded.modul,
      status_stages = excluded.status_stages,
      durasi_pengerjaan = excluded.durasi_pengerjaan,
      durasi_revisi = excluded.durasi_revisi,
      mulai_hold = excluded.mulai_hold,
      selesai_hold = excluded.selesai_hold,
      hold_hari_kerja = excluded.hold_hari_kerja,
      tanggal_mulai = excluded.tanggal_mulai,
      tanggal_digunakan = excluded.tanggal_digunakan,
      progress_pct = excluded.progress_pct,
      tahap_berikutnya = excluded.tahap_berikutnya,
      validasi_status = excluded.validasi_status,
      peringatan_deadline = excluded.peringatan_deadline,
      gdocs_url = excluded.gdocs_url,
      synced_at = now();

    delete from public.hikmahku_tasks where not (id = any(v_ids));
    select count(*) into v_count from public.hikmahku_tasks;

  elsif v_sheet = 'DOCUMENTS' then
    insert into public.hikmahku_documents (
      id, project_id, parent_doc_id, title, category, content_markdown,
      gdocs_url, tags, status, file_id, file_url, file_name,
      author_email, last_editor_email, is_archived, created_at, updated_at, is_seed, synced_at
    )
    select
      r->>'id',
      coalesce(r->>'project_id', ''),
      coalesce(r->>'parent_doc_id', ''),
      coalesce(r->>'title', ''),
      coalesce(nullif(r->>'category', ''), 'Umum'),
      coalesce(r->>'content_markdown', ''),
      coalesce(r->>'gdocs_url', ''),
      coalesce(r->>'tags', ''),
      coalesce(nullif(r->>'status', ''), 'DRAFT'),
      coalesce(r->>'file_id', ''),
      coalesce(r->>'file_url', ''),
      coalesce(r->>'file_name', ''),
      coalesce(r->>'author_email', ''),
      coalesce(r->>'last_editor_email', ''),
      coalesce((r->>'is_archived')::boolean, false),
      coalesce(r->>'created_at', ''),
      coalesce(r->>'updated_at', ''),
      coalesce((r->>'is_seed')::boolean, false),
      now()
    from jsonb_array_elements(v_rows) as r
    where coalesce(r->>'id', '') <> ''
    on conflict (id) do update set
      project_id = excluded.project_id,
      parent_doc_id = excluded.parent_doc_id,
      title = excluded.title,
      category = excluded.category,
      content_markdown = excluded.content_markdown,
      gdocs_url = excluded.gdocs_url,
      tags = excluded.tags,
      status = excluded.status,
      file_id = excluded.file_id,
      file_url = excluded.file_url,
      file_name = excluded.file_name,
      author_email = excluded.author_email,
      last_editor_email = excluded.last_editor_email,
      is_archived = excluded.is_archived,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      is_seed = excluded.is_seed,
      synced_at = now();

    delete from public.hikmahku_documents where not (id = any(v_ids));
    select count(*) into v_count from public.hikmahku_documents;

  elsif v_sheet = 'ACTIVITY_COMMENTS' then
    insert into public.hikmahku_activity_comments (
      id, entity_type, entity_id, project_id, entry_type, body,
      field_changed, old_value, new_value, actor_email, actor_name,
      created_at, is_seed, synced_at
    )
    select
      r->>'id',
      coalesce(nullif(r->>'entity_type', ''), 'TASKS'),
      coalesce(r->>'entity_id', ''),
      coalesce(r->>'project_id', ''),
      coalesce(nullif(r->>'entry_type', ''), 'SYSTEM_EVENT'),
      coalesce(r->>'body', ''),
      coalesce(r->>'field_changed', ''),
      coalesce(r->>'old_value', ''),
      coalesce(r->>'new_value', ''),
      coalesce(r->>'actor_email', ''),
      coalesce(r->>'actor_name', ''),
      coalesce(r->>'created_at', ''),
      coalesce((r->>'is_seed')::boolean, false),
      now()
    from jsonb_array_elements(v_rows) as r
    where coalesce(r->>'id', '') <> ''
    on conflict (id) do update set
      entity_type = excluded.entity_type,
      entity_id = excluded.entity_id,
      project_id = excluded.project_id,
      entry_type = excluded.entry_type,
      body = excluded.body,
      field_changed = excluded.field_changed,
      old_value = excluded.old_value,
      new_value = excluded.new_value,
      actor_email = excluded.actor_email,
      actor_name = excluded.actor_name,
      created_at = excluded.created_at,
      is_seed = excluded.is_seed,
      synced_at = now();

    delete from public.hikmahku_activity_comments where not (id = any(v_ids));
    select count(*) into v_count from public.hikmahku_activity_comments;

  else
    raise exception 'Sheet mirror tidak dikenal: %', p_sheet_name;
  end if;

  insert into public.hikmahku_mirror_meta (
    sheet_name, row_count, last_synced_at, last_sync_source, last_action
  ) values (
    v_sheet, v_count, now(), coalesce(p_source, 'gas'), coalesce(p_action, '')
  )
  on conflict (sheet_name) do update set
    row_count = excluded.row_count,
    last_synced_at = now(),
    last_sync_source = excluded.last_sync_source,
    last_action = excluded.last_action;

  return jsonb_build_object(
    'ok', true,
    'sheet', v_sheet,
    'rowCount', v_count,
    'syncedAt', now()
  );
end;
$$;

revoke all on function public.hikmahku_replace_sheet_mirror(text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.hikmahku_replace_sheet_mirror(text, jsonb, text, text) to service_role;
