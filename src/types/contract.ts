/**
 * Canonical Types & Enums synchronized 100% with GASLY_CONTRACT.json & BACKEND_HANDOFF_SUMMARY
 */

export type Role = 'MEMBER' | 'LEAD' | 'ADMIN';
export type ProjectStatus = 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
export type TaskStatus = 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
export type TaskPriority = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
export type AutoDeadlineRule = 'PRIORITY_SLA' | 'CUSTOM_SLA' | 'MANUAL';
export type DocStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ActivityEntityType = 'PROJECTS' | 'TASKS' | 'DOCUMENTS';
export type ActivityEntryType = 'COMMENT' | 'SYSTEM_EVENT';
export type AllowlistStatus = 'ACTIVE' | 'INACTIVE';

export type EnvelopeStatus = 'success' | 'error';
export type EnvelopeCode =
  | 'OK'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'LOCK_TIMEOUT'
  | 'INTERNAL_ERROR';

export type GasAction =
  | 'auth.login'
  | 'auth.google'
  | 'auth.logout'
  | 'auth.me'
  | 'auth.verifyPin'
  | 'auth.setCredentials'
  | 'projects.list'
  | 'projects.get'
  | 'projects.create'
  | 'projects.update'
  | 'projects.delete'
  | 'tasks.list'
  | 'tasks.get'
  | 'tasks.create'
  | 'tasks.update'
  | 'tasks.moveStatus'
  | 'tasks.delete'
  | 'docs.list'
  | 'docs.get'
  | 'docs.create'
  | 'docs.update'
  | 'docs.delete'
  | 'activity.list'
  | 'comments.create'
  | 'file.ticket'
  | 'file.upload'
  | 'file.replace'
  | 'file.delete'
  | 'team.list'
  | 'team.upsert'
  | 'admin.diagnostics'
  | 'admin.purgeSeed';

export type StepUpAction =
  | 'projects.delete'
  | 'tasks.delete'
  | 'docs.delete'
  | 'file.delete'
  | 'admin.purgeSeed'
  | 'auth.setCredentials';

export const ENUMS = {
  ROLES: ['MEMBER', 'LEAD', 'ADMIN'] as const,
  PROJECT_STATUS: ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'] as const,
  TASK_STATUS: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] as const,
  TASK_PRIORITY: ['URGENT', 'HIGH', 'MEDIUM', 'LOW'] as const,
  SLA_DAYS_BY_PRIORITY: { URGENT: 1, HIGH: 3, MEDIUM: 5, LOW: 10 } as Record<TaskPriority, number>,
  AUTO_DEADLINE_RULE: ['PRIORITY_SLA', 'CUSTOM_SLA', 'MANUAL'] as const,
  DOC_STATUS: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const,
  ACTIVITY_ENTITY_TYPE: ['PROJECTS', 'TASKS', 'DOCUMENTS'] as const,
  ACTIVITY_ENTRY_TYPE: ['COMMENT', 'SYSTEM_EVENT'] as const,
  ALLOWLIST_STATUS: ['ACTIVE', 'INACTIVE'] as const,
  ALLOWED_UPLOAD_MIME: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  BACKLOG: 'Backlog',
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  DONE: 'Done'
};

export interface GasEnvelope<T = unknown> {
  status: EnvelopeStatus;
  data: T;
  message: string;
  code: EnvelopeCode;
  meta: {
    schemaVersion: string;
    timestamp: string;
    idempotentReplay?: boolean;
    retryAfterSeconds?: number;
    sessionExpired?: boolean;
  };
}

export interface SessionUser {
  email: string;
  full_name: string;
  role: Role;
  department: string;
}

export interface ProjectRecord {
  id: string;
  project_code: string;
  name: string;
  description: string;
  lead_email: string;
  status: ProjectStatus;
  start_date: string;
  target_end_date: string;
  task_count: number;
  completed_task_count: number;
  is_archived: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  is_seed: boolean;
}

export interface TaskRecord {
  id: string;
  project_id: string;
  task_key: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee_email: string;
  assignee_name: string;
  due_date: string;
  auto_deadline_rule: AutoDeadlineRule;
  sla_days: number;
  board_order: number;
  file_id: string;
  file_url: string;
  file_name: string;
  comment_count: number;
  is_archived: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  is_seed: boolean;
}

export interface DocumentRecord {
  id: string;
  project_id: string;
  parent_doc_id: string;
  title: string;
  category: string;
  content_markdown: string;
  tags: string;
  status: DocStatus;
  file_id: string;
  file_url: string;
  file_name: string;
  author_email: string;
  last_editor_email: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  is_seed: boolean;
}

export interface ActivityCommentRecord {
  id: string;
  entity_type: ActivityEntityType;
  entity_id: string;
  project_id: string;
  entry_type: ActivityEntryType;
  body: string;
  field_changed: string;
  old_value: string;
  new_value: string;
  actor_email: string;
  actor_name: string;
  created_at: string;
  is_seed: boolean;
}

export interface AllowlistMember {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  department: string;
  status: AllowlistStatus;
  created_at: string;
  updated_at: string;
  is_seed: boolean;
}

export interface DiagnosticsReport {
  ok: boolean;
  appName: string;
  kbVersion: string;
  schemaVersion: string;
  accessProfile: string;
  timeZone: string;
  spreadsheetId: string;
  driveRootReady: boolean;
  googleClientIdSet: boolean;
  adminPassphraseReady: boolean;
  adminPinReady: boolean;
  totalSeedRows: number;
  sheets: Record<
    string,
    {
      exists: boolean;
      rows: number;
      seedRows: number;
      classification?: string;
      concurrencyMode?: string;
    }
  >;
}

export type UiState = 'INITIAL' | 'LOADING' | 'EMPTY' | 'ERROR' | 'SAVING' | 'RECOVERY';
export type NavTab = 'overview' | 'kanban' | 'docs' | 'activity' | 'admin';

export interface ToastItem {
  id: string;
  variant: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}
