import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Columns2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  History,
  KeyRound,
  Loader2,
  Maximize2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus
} from 'lucide-react';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
import { formatInspirationActivityLabel } from '../lib/inspirationStore';
import { formatDateOnly } from '../lib/notionFormulas';
import {
  ENUMS,
  type ActivityCommentRecord,
  type AllowlistMember,
  type DiagnosticsReport,
  type DocStatus,
  type DocumentRecord,
  type ProjectRecord,
  type Role,
  type SessionUser,
  type StepUpAction,
  type ToastItem
} from '../types/contract';
import { SlideOverDrawer } from './SlideOverDrawer';
import { PrivateFileUploader } from './PrivateFileUploader';

function docStatusPillClass(status: DocStatus): string {
  if (status === 'PUBLISHED') {
    return 'bg-light-success-soft text-light-on-success-soft dark:bg-dark-success-soft dark:text-dark-on-success-soft';
  }
  if (status === 'DRAFT') {
    return 'bg-light-warning-soft text-light-on-warning-soft dark:bg-dark-warning-soft dark:text-dark-on-warning-soft';
  }
  if (status === 'ARCHIVED') {
    return 'bg-light-danger-soft text-light-on-danger-soft dark:bg-dark-danger-soft dark:text-dark-on-danger-soft';
  }
  return 'bg-light-surface-variant text-light-helper dark:bg-dark-surface-variant dark:text-dark-helper';
}

/* ============================================================================
 * 1. DOCUMENTS VIEW (/docs) — Exact Stitch code_f6ed2b55.html & code_6435d53d.html
 * ============================================================================ */

interface DocumentsViewProps {
  user: SessionUser;
  projects: ProjectRecord[];
  documents: DocumentRecord[];
  activity: ActivityCommentRecord[];
  onRefreshAll: () => Promise<void>;
  onNotify: (toast: Omit<ToastItem, 'id'>) => void;
  onConflict: (entityLabel: string, message: string, latestUpdatedAt?: string) => void;
  onRequestStepUp: (action: StepUpAction, label: string, onConfirmed: (stepUpToken: string) => Promise<void>) => void;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  user,
  projects,
  documents,
  activity,
  onRefreshAll,
  onNotify,
  onConflict,
  onRequestStepUp
}) => {
  const [search, setSearch] = useState('');
  const [filterProject, setFilterProject] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string>(documents[0]?.id || '');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create form
  const [newProjId, setNewProjId] = useState(projects[0]?.id || '');
  const [newTitle, setNewTitle] = useState('');
  const [newCat, setNewCat] = useState('Animasi');
  const [newTags, setNewTags] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newGdocsUrl, setNewGdocsUrl] = useState('');

  const selectedDoc = useMemo(
    () => documents.find((d) => d.id === selectedDocId) || documents[0] || null,
    [documents, selectedDocId]
  );

  const [editTitle, setEditTitle] = useState(selectedDoc?.title || '');
  const [editCat, setEditCat] = useState(selectedDoc?.category || '');
  const [editTags, setEditTags] = useState(selectedDoc?.tags || '');
  const [editStatus, setEditStatus] = useState<DocStatus>(selectedDoc?.status || 'DRAFT');
  const [editContent, setEditContent] = useState(selectedDoc?.content_markdown || '');
  const [editGdocsUrl, setEditGdocsUrl] = useState(selectedDoc?.gdocs_url || '');
  const [showGdocsSplit, setShowGdocsSplit] = useState(true);
  const [commentBody, setCommentBody] = useState('');

  const canDeleteDoc = user.role === 'LEAD' || user.role === 'ADMIN';

  function toGoogleDocsPreviewUrl(rawUrl: string): string {
    const u = rawUrl.trim();
    if (!u.startsWith('https://docs.google.com/')) return '';
    return u.replace(/\/(edit|view)(\?.*)?$/, '/preview');
  }

  function selectDoc(doc: DocumentRecord) {
    setSelectedDocId(doc.id);
    setEditTitle(doc.title || '');
    setEditCat(doc.category || '');
    setEditTags(doc.tags || '');
    setEditStatus(doc.status || 'DRAFT');
    setEditContent(doc.content_markdown || '');
    setEditGdocsUrl(doc.gdocs_url || '');
  }

  useEffect(() => {
    if (!selectedDoc) return;
    setEditTitle(selectedDoc.title || '');
    setEditCat(selectedDoc.category || '');
    setEditTags(selectedDoc.tags || '');
    setEditStatus(selectedDoc.status || 'DRAFT');
    setEditContent(selectedDoc.content_markdown || '');
    setEditGdocsUrl(selectedDoc.gdocs_url || '');
  }, [selectedDoc?.id, selectedDoc?.updated_at]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (filterProject && d.project_id !== filterProject) return false;
      if (filterStatus && d.status !== filterStatus) return false;
      if (q && !(d.title + ' ' + d.category + ' ' + d.tags).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [documents, filterProject, filterStatus, search]);

  const docComments = useMemo(
    () => activity.filter((a) => selectedDoc && a.entity_type === 'DOCUMENTS' && a.entity_id === selectedDoc.id),
    [activity, selectedDoc]
  );

  const hasValidGdocs = editGdocsUrl.trim().startsWith('https://docs.google.com/');

  async function handleCreateDoc(e: React.FormEvent) {
    e.preventDefault();
    const targetProject = newProjId || projects[0]?.id;
    if (!targetProject) return;
    setSaving(true);
    const res = await callGas<{ item?: DocumentRecord }>('docs.create', {
      project_id: targetProject,
      title: newTitle,
      category: newCat,
      tags: newTags,
      content_markdown: newContent,
      gdocs_url: newGdocsUrl.trim(),
      status: 'DRAFT'
    });
    setSaving(false);
    if (isEnvelopeOk(res)) {
      setCreateOpen(false);
      setNewTitle('');
      setNewTags('');
      setNewContent('');
      setNewGdocsUrl('');
      onNotify({ variant: 'success', title: 'Dokumen baru dibuat' });
      await onRefreshAll();
      if (res.data?.item) selectDoc(res.data.item);
    } else {
      onNotify({ variant: 'error', title: 'Gagal membuat dokumen', description: res.message });
    }
  }

  async function handleSaveDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDoc) return;
    setSaving(true);
    const res = await callGas<{ item?: DocumentRecord; latestRecord?: DocumentRecord }>('docs.update', {
      id: selectedDoc.id,
      expected_updated_at: selectedDoc.updated_at,
      title: editTitle || selectedDoc.title,
      category: editCat || selectedDoc.category,
      tags: editTags,
      status: editStatus,
      content_markdown: editContent,
      gdocs_url: editGdocsUrl.trim()
    });
    setSaving(false);
    if (isEnvelopeOk(res)) {
      onNotify({ variant: 'success', title: 'Dokumen tersimpan' });
      await onRefreshAll();
    } else if (res.code === 'CONFLICT') {
      onConflict('Dokumen', res.message, (res.data as { latestRecord?: DocumentRecord })?.latestRecord?.updated_at);
    } else {
      onNotify({ variant: 'error', title: 'Gagal menyimpan dokumen', description: res.message });
    }
  }

  async function handleDocComment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDoc || !commentBody.trim()) return;
    const res = await callGas('comments.create', {
      entity_type: 'DOCUMENTS',
      entity_id: selectedDoc.id,
      project_id: selectedDoc.project_id,
      body: commentBody.trim()
    });
    if (isEnvelopeOk(res)) {
      setCommentBody('');
      onNotify({ variant: 'success', title: 'Komentar dokumen terkirim' });
      await onRefreshAll();
    } else {
      onNotify({ variant: 'error', title: 'Gagal mengirim komentar', description: res.message });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Mobile Compact Document Picker (< lg, Exact Stitch code_6435d53d.html) */}
      <section className="flex flex-col gap-3 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border-2 border-light-outline bg-chip-dokumen text-light-on-surface">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <h1 className="font-display text-lg font-bold">Dokumen</h1>
          </div>
          <button
            type="button"
            onClick={() => {
              setNewProjId(projects[0]?.id || '');
              setCreateOpen(true);
            }}
            className="nb-press inline-flex min-h-[36px] items-center gap-1 rounded-full border-2 border-light-outline bg-accent px-3.5 py-1 text-xs font-bold text-on-accent nb-shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Baru</span>
          </button>
        </div>

        <select
          aria-label="Pilih dokumen aktif"
          value={selectedDoc?.id || ''}
          onChange={(e) => {
            const match = documents.find((d) => d.id === e.target.value);
            if (match) selectDoc(match);
          }}
          className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface-variant px-3 py-2 text-sm font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
        >
          {filteredDocs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title} ({d.status})
            </option>
          ))}
        </select>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* 1. Left Explorer Panel (Desktop lg:col-span-3, Exact Stitch code_f6ed2b55.html) */}
        <aside
          aria-label="Penjelajah Dokumen"
          className="hidden flex-col gap-4 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-md dark:border-dark-outline dark:bg-dark-surface lg:col-span-3 lg:flex"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border-2 border-light-outline bg-chip-dokumen text-light-on-surface nb-shadow-sm">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </span>
              <h1 className="font-display text-lg font-bold">Dokumen</h1>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewProjId(projects[0]?.id || '');
                setCreateOpen(true);
              }}
              className="nb-press inline-flex min-h-[36px] items-center gap-1 rounded-full border-2 border-light-outline bg-accent px-3 py-1 text-xs font-bold text-on-accent nb-shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Baru</span>
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4 text-light-helper dark:text-dark-helper"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Cari dokumen"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari SOP atau brief..."
                className="min-h-[38px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface py-1.5 pl-9 pr-3 text-xs font-semibold text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filter Proyek"
                value={filterProject}
                onChange={(e) => setFilterProject(e.target.value)}
                className="min-h-[36px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-2 py-1 text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant"
              >
                <option value="">Semua Proyek</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter Status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="min-h-[36px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-2 py-1 text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant"
              >
                <option value="">Semua Status</option>
                {ENUMS.DOC_STATUS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <ul className="flex flex-col gap-2">
            {filteredDocs.map((d) => {
              const active = selectedDoc?.id === d.id;
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => selectDoc(d)}
                    className={`flex w-full flex-col gap-1 rounded-[14px] border-2 border-light-outline p-3 text-left transition-colors dark:border-dark-outline ${
                      active
                        ? 'bg-light-accent-soft nb-shadow-sm dark:bg-dark-accent-soft'
                        : 'bg-light-surface-variant hover:bg-light-accent-soft/60 dark:bg-dark-surface-variant dark:hover:bg-dark-accent-soft/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="tabular-nums font-mono text-xs text-light-helper dark:text-dark-helper">
                        {formatDateOnly(d.updated_at)}
                      </span>
                      <span
                        className={`rounded-full border border-light-outline px-2 py-0.5 text-[11px] font-bold dark:border-dark-outline ${docStatusPillClass(
                          d.status
                        )}`}
                      >
                        {d.status}
                      </span>
                    </div>
                    <span className="line-clamp-2 text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                      {d.title}
                    </span>
                    <span className="text-xs font-semibold text-light-helper dark:text-dark-helper">
                      {d.category || 'Umum'}
                      {d.gdocs_url ? ' • Split Google Docs aktif' : ''}
                    </span>
                  </button>
                </li>
              );
            })}
            {filteredDocs.length === 0 && (
              <li className="rounded-[12px] border border-dashed border-light-outline/40 py-6 text-center text-xs font-semibold text-light-helper dark:border-dark-outline dark:text-dark-helper">
                Belum ada dokumen ditemukan.
              </li>
            )}
          </ul>
        </aside>

        {/* 2. Right Document Workspace (lg:col-span-9) */}
        <section
          aria-label="Ruang Kerja Editor Dokumen"
          className="col-span-12 flex flex-col gap-5 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-md dark:border-dark-outline dark:bg-dark-surface sm:p-6 lg:col-span-9"
        >
          {selectedDoc ? (
            <>
              <form onSubmit={handleSaveDoc} className="flex flex-col gap-5">
                {/* Top Action Bar */}
                <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-light-surface-variant pb-4 dark:border-dark-outline">
                  <div className="inline-flex rounded-full border-2 border-light-outline bg-light-surface-variant p-1 dark:border-dark-outline dark:bg-dark-surface-variant">
                    <button
                      type="button"
                      onClick={() => setMode('edit')}
                      className={`min-h-[36px] rounded-full px-4 py-1 text-xs font-bold transition-colors ${
                        mode === 'edit'
                          ? 'bg-light-primary text-accent dark:bg-dark-forest'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      Edit Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('preview')}
                      className={`min-h-[36px] rounded-full px-4 py-1 text-xs font-bold transition-colors ${
                        mode === 'preview'
                          ? 'bg-light-primary text-accent dark:bg-dark-forest'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      Pratinjau
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {canDeleteDoc && (
                      <button
                        type="button"
                        onClick={() =>
                          onRequestStepUp(
                            'docs.delete',
                            `Arsipkan dokumen "${selectedDoc.title}"`,
                            async (stepUpToken) => {
                              const res = await callGas('docs.delete', {
                                id: selectedDoc.id,
                                expected_updated_at: selectedDoc.updated_at,
                                stepUpToken
                              });
                              if (isEnvelopeOk(res)) {
                                onNotify({ variant: 'success', title: 'Dokumen diarsipkan' });
                                await onRefreshAll();
                              } else {
                                onNotify({
                                  variant: 'error',
                                  title: 'Gagal mengarsipkan dokumen',
                                  description: res.message
                                });
                              }
                            }
                          )
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-light-warning-soft px-4 py-1.5 text-xs font-bold text-light-on-warning-soft dark:border-dark-outline dark:bg-dark-warning-soft dark:text-dark-on-warning-soft"
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Arsipkan (PIN)</span>
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={saving}
                      className="nb-press inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-accent px-5 py-1.5 text-sm font-bold text-on-accent nb-shadow-sm disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      <span>Simpan</span>
                    </button>
                  </div>
                </header>

                {/* Metadata Row + gdocs_url Input */}
                <div className="grid grid-cols-12 gap-3">
                  <div className="col-span-12 flex flex-col gap-1 lg:col-span-5">
                    <label htmlFor="doc-title" className="text-xs font-bold text-light-helper dark:text-dark-helper">
                      Judul Dokumen
                    </label>
                    <input
                      id="doc-title"
                      type="text"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 text-[15px] font-bold dark:border-dark-outline dark:bg-dark-surface-variant"
                    />
                  </div>
                  <div className="col-span-6 flex flex-col gap-1 sm:col-span-4 lg:col-span-2">
                    <label htmlFor="doc-status" className="text-xs font-bold text-light-helper dark:text-dark-helper">
                      Status
                    </label>
                    <select
                      id="doc-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as DocStatus)}
                      className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-2.5 py-1.5 text-xs font-bold dark:border-dark-outline dark:bg-dark-surface-variant"
                    >
                      {ENUMS.DOC_STATUS.filter((s) => s !== 'ARCHIVED').map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-6 flex flex-col gap-1 sm:col-span-4 lg:col-span-2">
                    <label htmlFor="doc-cat" className="text-xs font-bold text-light-helper dark:text-dark-helper">
                      Kategori
                    </label>
                    <input
                      id="doc-cat"
                      value={editCat}
                      onChange={(e) => setEditCat(e.target.value)}
                      className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 text-xs font-bold dark:border-dark-outline dark:bg-dark-surface-variant"
                    />
                  </div>
                  <div className="col-span-12 flex flex-col gap-1 sm:col-span-4 lg:col-span-3">
                    <label htmlFor="doc-tags" className="text-xs font-bold text-light-helper dark:text-dark-helper">
                      Tags
                    </label>
                    <input
                      id="doc-tags"
                      value={editTags}
                      onChange={(e) => setEditTags(e.target.value)}
                      className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 font-mono text-xs dark:border-dark-outline dark:bg-dark-surface-variant"
                    />
                  </div>

                  {/* Google Docs URL Row */}
                  <div className="col-span-12 flex flex-wrap items-end gap-2.5 pt-1">
                    <div className="flex min-w-[220px] flex-1 flex-col gap-1">
                      <label htmlFor="doc-gdocs" className="text-xs font-bold text-light-helper dark:text-dark-helper">
                        Link Google Docs (gdocs_url)
                      </label>
                      <input
                        id="doc-gdocs"
                        type="url"
                        value={editGdocsUrl}
                        onChange={(e) => setEditGdocsUrl(e.target.value)}
                        placeholder="https://docs.google.com/document/d/.../edit"
                        className="min-h-[40px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 font-mono text-xs dark:border-dark-outline dark:bg-dark-surface-variant"
                      />
                    </div>
                    {hasValidGdocs && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowGdocsSplit((v) => !v)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-light-primary px-4 py-1.5 text-xs font-bold text-accent dark:border-dark-outline dark:bg-dark-forest"
                        >
                          <Columns2 className="h-4 w-4" aria-hidden="true" />
                          <span>{showGdocsSplit ? 'Tutup Split' : 'Buka Split'}</span>
                        </button>
                        <a
                          href={editGdocsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-light-surface px-4 py-1.5 text-xs font-bold hover:bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant"
                        >
                          <span>Tab Baru</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </>
                    )}
                  </div>
                </div>

                {/* Side-by-Side Content Grid (xl:grid-cols-2 when gdocs_url active) */}
                <div
                  className={`grid grid-cols-1 items-stretch gap-4 ${
                    hasValidGdocs && showGdocsSplit ? 'xl:grid-cols-2' : ''
                  }`}
                >
                  {/* Left: Markdown Editor / Preview */}
                  <div className="flex min-h-[420px] flex-col overflow-hidden rounded-[16px] border-2 border-light-outline bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant">
                    <div className="flex items-center justify-between border-b-2 border-light-outline bg-light-surface px-4 py-2.5 dark:border-dark-outline dark:bg-dark-surface">
                      <span className="text-xs font-bold">Catatan &amp; Ringkasan Markdown</span>
                      <span className="font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">MD</span>
                    </div>
                    {mode === 'edit' ? (
                      <textarea
                        id="doc-content"
                        aria-label="Editor Markdown Dokumen"
                        maxLength={45000}
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        className="flex-1 resize-none border-0 bg-transparent p-4 font-mono text-xs leading-relaxed text-light-on-surface focus:outline-none focus:ring-0 dark:text-dark-on-surface"
                      />
                    ) : (
                      <div className="flex-1 whitespace-pre-wrap bg-light-surface p-5 text-sm leading-relaxed text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
                        {editContent || 'Belum ada isi dokumen.'}
                      </div>
                    )}
                  </div>

                  {/* Right: Split Tab Google Docs Panel */}
                  {hasValidGdocs && showGdocsSplit && (
                    <div className="flex min-h-[420px] flex-col overflow-hidden rounded-[16px] border-2 border-light-outline bg-light-surface dark:border-dark-outline dark:bg-dark-surface">
                      <div className="flex items-center justify-between border-b-2 border-light-outline bg-light-accent-soft px-4 py-2.5 dark:border-dark-outline dark:bg-dark-accent-soft">
                        <div className="flex items-center gap-2">
                          <FileSpreadsheet className="h-4 w-4 text-light-on-accent-soft dark:text-accent" />
                          <span className="text-xs font-bold text-light-on-accent-soft dark:text-accent">
                            Split Tab Google Docs
                          </span>
                        </div>
                        <a
                          href={editGdocsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-light-on-accent-soft underline underline-offset-4 dark:text-accent"
                        >
                          <span>Buka Penuh</span>
                          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                      <iframe
                        title="Pratinjau Google Docs"
                        src={toGoogleDocsPreviewUrl(editGdocsUrl)}
                        className="min-h-[420px] w-full flex-1 bg-white"
                        loading="lazy"
                      />
                    </div>
                  )}
                </div>
              </form>

              {/* Bottom Strips: Drive Attachment & Document Comments */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className="rounded-[16px] border-2 border-light-outline bg-light-accent-soft p-4 dark:border-dark-outline dark:bg-dark-accent-soft">
                  <PrivateFileUploader
                    entity="documents"
                    entityId={selectedDoc.id}
                    expectedUpdatedAt={selectedDoc.updated_at}
                    fileId={selectedDoc.file_id}
                    fileUrl={selectedDoc.file_url}
                    fileName={selectedDoc.file_name}
                    canDelete={canDeleteDoc}
                    onUploaded={onRefreshAll}
                    onRequestDelete={() =>
                      onRequestStepUp(
                        'file.delete',
                        `Hapus lampiran dokumen "${selectedDoc.title}"`,
                        async (stepUpToken) => {
                          const res = await callGas('file.delete', {
                            entity: 'documents',
                            entityId: selectedDoc.id,
                            expected_updated_at: selectedDoc.updated_at,
                            stepUpToken
                          });
                          if (isEnvelopeOk(res)) {
                            onNotify({ variant: 'success', title: 'Lampiran dokumen dihapus' });
                            await onRefreshAll();
                          }
                        }
                      )
                    }
                  />
                </div>

                <div className="flex flex-col gap-3 rounded-[16px] border-2 border-light-outline bg-light-surface-variant p-4 dark:border-dark-outline dark:bg-dark-surface-variant">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Komentar Dokumen ({docComments.length})</span>
                  </div>
                  <form onSubmit={handleDocComment} className="flex gap-2">
                    <input
                      type="text"
                      aria-label="Komentar dokumen"
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      placeholder="Tambahkan catatan atau komentar..."
                      className="min-h-[38px] flex-1 rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-xs font-medium dark:border-dark-outline dark:bg-dark-surface"
                    />
                    <button
                      type="submit"
                      disabled={!commentBody.trim()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-3.5 text-xs font-bold text-on-accent disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Kirim</span>
                    </button>
                  </form>
                  <div className="flex max-h-40 flex-col gap-2 overflow-y-auto">
                    {docComments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-[12px] border border-light-outline bg-light-surface p-2.5 text-xs dark:border-dark-outline dark:bg-dark-surface"
                      >
                        <div className="flex justify-between gap-2">
                          <span className="font-bold">{c.actor_name}</span>
                          <span className="tabular-nums font-mono text-[11px] text-light-helper dark:text-dark-helper">
                            {formatDateOnly(c.created_at)}
                          </span>
                        </div>
                        <p className="mt-1 text-light-on-surface-variant dark:text-dark-on-surface-variant">{c.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm font-semibold text-light-helper dark:text-dark-helper">
              Pilih dokumen di panel kiri atau klik &ldquo;Baru&rdquo; untuk membuat dokumen.
            </div>
          )}
        </section>
      </div>

      {/* Create Document Slide-Over Drawer */}
      <SlideOverDrawer open={createOpen} title="Buat Dokumen Baru" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateDoc} className="space-y-3.5">
          <div>
            <label htmlFor="new-doc-proj" className="mb-1 block text-xs font-bold">
              Proyek
            </label>
            <select
              id="new-doc-proj"
              value={newProjId}
              onChange={(e) => setNewProjId(e.target.value)}
              className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-sm font-medium dark:border-dark-outline dark:bg-dark-surface-variant"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="new-doc-title" className="mb-1 block text-xs font-bold">
              Judul Dokumen
            </label>
            <input
              id="new-doc-title"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Contoh: SOP Render Animasi 1080p"
              className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-sm font-medium dark:border-dark-outline dark:bg-dark-surface-variant"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-doc-cat" className="mb-1 block text-xs font-bold">
                Kategori
              </label>
              <input
                id="new-doc-cat"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-sm font-medium dark:border-dark-outline dark:bg-dark-surface-variant"
              />
            </div>
            <div>
              <label htmlFor="new-doc-tags" className="mb-1 block text-xs font-bold">
                Tags
              </label>
              <input
                id="new-doc-tags"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="sop, panduan"
                className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-sm font-medium dark:border-dark-outline dark:bg-dark-surface-variant"
              />
            </div>
          </div>
          <div>
            <label htmlFor="new-doc-gdocs" className="mb-1 block text-xs font-bold">
              Link Google Docs (Opsional)
            </label>
            <input
              id="new-doc-gdocs"
              type="url"
              value={newGdocsUrl}
              onChange={(e) => setNewGdocsUrl(e.target.value)}
              placeholder="https://docs.google.com/document/d/.../edit"
              className="mb-3 min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 font-mono text-xs dark:border-dark-outline dark:bg-dark-surface-variant"
            />
            <label htmlFor="new-doc-body" className="mb-1 block text-xs font-bold">
              Konten Markdown
            </label>
            <textarea
              id="new-doc-body"
              rows={6}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              className="w-full rounded-[12px] border-2 border-light-outline bg-light-surface p-3 font-mono text-xs dark:border-dark-outline dark:bg-dark-surface-variant"
            />
          </div>
          <div className="flex justify-end gap-2.5 border-t-2 border-light-surface-variant pt-4 dark:border-dark-outline">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-[40px] rounded-full border-2 border-light-outline bg-light-surface px-4 text-xs font-bold dark:border-dark-outline dark:bg-dark-surface"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="nb-press inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-light-outline bg-accent px-5 text-sm font-bold text-on-accent nb-shadow-sm"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Simpan Dokumen</span>
            </button>
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
};

/* ============================================================================
 * 2. ACTIVITY TIMELINE VIEW (/activity) — Exact Stitch code_64a7db01.html & code_75ac570a.html
 * ============================================================================ */

interface ActivityViewProps {
  projects: ProjectRecord[];
  activity: ActivityCommentRecord[];
  onRefreshAll: () => Promise<void>;
}

export const ActivityView: React.FC<ActivityViewProps> = ({ projects, activity, onRefreshAll }) => {
  const [projFilter, setProjFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [entryFilter, setEntryFilter] = useState('');
  const [visibleCount, setVisibleCount] = useState(15);

  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [projects]);

  const filtered = useMemo(() => {
    return activity.filter((a) => {
      if (projFilter && a.project_id !== projFilter) return false;
      if (entityFilter && a.entity_type !== entityFilter) return false;
      if (entryFilter && a.entry_type !== entryFilter) return false;
      return true;
    });
  }, [activity, projFilter, entityFilter, entryFilter]);

  const visibleItems = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Header */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border-2 border-light-outline bg-chip-aktivitas text-light-on-surface nb-shadow-sm">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[28px]">Aktivitas Tim</h1>
            <p className="text-xs font-semibold text-light-helper dark:text-dark-helper">
              Jejak audit sistem dan komentar lintas proyek secara kronologis.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void onRefreshAll()}
          className="nb-press inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-light-outline bg-light-surface px-4 py-1.5 text-xs font-bold nb-shadow-sm hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Muat Ulang</span>
        </button>
      </section>

      {/* 2. Filter Bar */}
      <section
        aria-label="Filter linimasa aktivitas"
        className="grid grid-cols-1 gap-3 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface sm:grid-cols-3"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="act-project" className="text-xs font-bold text-light-helper dark:text-dark-helper">
            Proyek
          </label>
          <select
            id="act-project"
            value={projFilter}
            onChange={(e) => setProjFilter(e.target.value)}
            className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant"
          >
            <option value="">Semua {projects.length || 4} Proyek</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="act-entity" className="text-xs font-bold text-light-helper dark:text-dark-helper">
            Tipe Entitas
          </label>
          <select
            id="act-entity"
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant"
          >
            <option value="">Semua Entitas</option>
            {ENUMS.ACTIVITY_ENTITY_TYPE.map((et) => (
              <option key={et} value={et}>
                {et}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="act-entry" className="text-xs font-bold text-light-helper dark:text-dark-helper">
            Jenis Entri
          </label>
          <select
            id="act-entry"
            value={entryFilter}
            onChange={(e) => setEntryFilter(e.target.value)}
            className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant"
          >
            <option value="">Semua Jenis</option>
            {ENUMS.ACTIVITY_ENTRY_TYPE.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* 3. Chronological Feed Cards */}
      <section aria-label="Daftar aktivitas terbaru" className="flex flex-col gap-4">
        {visibleItems.map((a) => {
          const isComment = a.entry_type === 'COMMENT';
          const projName = (a.project_id && projectMap.get(a.project_id)) || a.entity_type;
          return (
            <article
              key={a.id}
              className="flex flex-col gap-3 rounded-[18px] border-2 border-light-outline bg-light-surface p-5 nb-shadow-md dark:border-dark-outline dark:bg-dark-surface"
            >
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                    {a.actor_name || a.actor_email}
                  </span>
                  <span
                    className={`rounded-full border border-light-outline px-2.5 py-0.5 font-mono text-xs font-semibold dark:border-dark-outline ${
                      isComment
                        ? 'bg-light-accent-soft text-light-on-accent-soft dark:bg-dark-accent-soft dark:text-accent'
                        : 'bg-light-warning-soft text-light-on-warning-soft dark:bg-dark-warning-soft dark:text-dark-on-warning-soft'
                    }`}
                  >
                    {a.entry_type || 'SYSTEM_EVENT'}
                  </span>
                  <span className="rounded-[8px] border border-light-outline bg-light-surface-variant px-2 py-0.5 font-mono text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant">
                    {projName}
                  </span>
                </div>
                <time className="tabular-nums font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                  {formatDateOnly(a.created_at)}
                </time>
              </header>

              <p className="text-sm font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {formatInspirationActivityLabel(a.body) ?? (isComment ? `“${a.body}”` : a.body)}
              </p>

              {a.field_changed && (
                <div className="flex flex-wrap items-center gap-2 rounded-[14px] border border-light-outline bg-light-surface-variant p-3 dark:border-dark-outline dark:bg-dark-surface-variant">
                  <span className="font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                    {a.field_changed}:
                  </span>
                  <span className="rounded-[6px] border border-light-outline bg-light-danger-soft px-2 py-0.5 font-mono text-xs font-semibold text-light-on-danger-soft line-through dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft">
                    {a.old_value || '(kosong)'}
                  </span>
                  <ArrowRight className="h-4 w-4 text-light-on-surface dark:text-dark-on-surface" aria-hidden="true" />
                  <span className="rounded-[6px] border border-light-outline bg-light-success-soft px-2 py-0.5 font-mono text-xs font-semibold text-light-on-success-soft dark:border-dark-outline dark:bg-dark-success-soft dark:text-dark-on-success-soft">
                    {a.new_value}
                  </span>
                </div>
              )}
            </article>
          );
        })}

        {filtered.length === 0 && (
          <div className="flex flex-col items-center rounded-[18px] border-2 border-dashed border-light-outline bg-light-surface py-12 text-center dark:border-dark-outline dark:bg-dark-surface">
            <History className="mb-2 h-7 w-7 text-light-helper dark:text-dark-helper" />
            <p className="text-sm font-semibold text-light-helper dark:text-dark-helper">
              Belum ada aktivitas pada filter terpilih.
            </p>
          </div>
        )}
      </section>

      {/* Lazy-Load Trigger */}
      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + 15)}
            className="nb-press min-h-[42px] rounded-full border-2 border-light-outline bg-accent px-6 py-2 text-sm font-bold text-on-accent nb-shadow-sm"
          >
            Muat Aktivitas Sebelumnya
          </button>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. ADMIN SETTINGS VIEW (/admin) — Exact Stitch code_29c2b5b4.html & code_d8753634.html
 * ============================================================================ */

interface AdminViewProps {
  user: SessionUser;
  team: AllowlistMember[];
  tasksCount?: number;
  docsCount?: number;
  onRefreshAll: () => Promise<void>;
  onNotify: (toast: Omit<ToastItem, 'id'>) => void;
  onRequestStepUp: (action: StepUpAction, label: string, onConfirmed: (stepUpToken: string) => Promise<void>) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  user,
  team,
  tasksCount = 0,
  onRefreshAll,
  onNotify,
  onRequestStepUp
}) => {
  const [tab, setTab] = useState<'team' | 'security' | 'diagnostics'>('team');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<AllowlistMember | null>(null);
  const [mEmail, setMEmail] = useState('');
  const [mName, setMName] = useState('');
  const [mRole, setMRole] = useState<Role>('MEMBER');
  const [mDept, setMDept] = useState('');
  const [mStatus, setMStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');

  const [newPass, setNewPass] = useState('');
  const [newPin, setNewPin] = useState('');
  const [diag, setDiag] = useState<DiagnosticsReport | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(false);

  if (user.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-md rounded-[18px] border-2 border-light-outline bg-light-surface p-6 text-center nb-shadow-md dark:border-dark-outline dark:bg-dark-surface">
        <Shield className="mx-auto mb-2 h-8 w-8 text-rose-600" />
        <h1 className="font-display text-lg font-bold">403 — Akses Khusus Admin</h1>
        <p className="mt-1 text-xs font-semibold text-light-helper dark:text-dark-helper">
          Halaman Pengaturan Tim &amp; Sistem hanya dapat diakses oleh peran ADMIN.
        </p>
      </div>
    );
  }

  async function loadDiagnostics() {
    setLoadingDiag(true);
    const res = await callGas<DiagnosticsReport>('admin.diagnostics', {});
    setLoadingDiag(false);
    if (isEnvelopeOk(res)) {
      setDiag(res.data);
    } else {
      onNotify({ variant: 'error', title: 'Gagal memuat diagnostik', description: res.message });
    }
  }

  function openMemberDrawer(member?: AllowlistMember) {
    if (member) {
      setEditingMember(member);
      setMEmail(member.email);
      setMName(member.full_name);
      setMRole(member.role);
      setMDept(member.department);
      setMStatus(member.status);
    } else {
      setEditingMember(null);
      setMEmail('');
      setMName('');
      setMRole('MEMBER');
      setMDept('');
      setMStatus('ACTIVE');
    }
    setDrawerOpen(true);
  }

  async function handleSaveMember(e: React.FormEvent) {
    e.preventDefault();
    const res = await callGas('team.upsert', {
      id: editingMember?.id,
      expected_updated_at: editingMember?.updated_at,
      email: mEmail,
      full_name: mName,
      role: mRole,
      department: mDept,
      status: mStatus
    });
    if (isEnvelopeOk(res)) {
      setDrawerOpen(false);
      onNotify({ variant: 'success', title: 'ALLOWLIST anggota diperbarui' });
      await onRefreshAll();
    } else {
      onNotify({ variant: 'error', title: 'Gagal menyimpan anggota', description: res.message });
    }
  }

  function handleRotateCredentials(e: React.FormEvent) {
    e.preventDefault();
    if (!newPass && !newPin) {
      onNotify({ variant: 'warning', title: 'Isi minimal passphrase baru atau PIN baru' });
      return;
    }
    onRequestStepUp('auth.setCredentials', 'Perbarui Passphrase / PIN Server', async (stepUpToken) => {
      const res = await callGas('auth.setCredentials', {
        stepUpToken,
        newPassphrase: newPass || undefined,
        newPin: newPin || undefined
      });
      if (isEnvelopeOk(res)) {
        setNewPass('');
        setNewPin('');
        onNotify({ variant: 'success', title: 'Kredensial keamanan diperbarui di ScriptProperties' });
      } else {
        onNotify({ variant: 'error', title: 'Gagal memperbarui kredensial', description: res.message });
      }
    });
  }

  function roleBadgeClass(role: Role): string {
    if (role === 'ADMIN') return 'bg-light-primary text-accent dark:bg-dark-forest';
    if (role === 'LEAD') {
      return 'bg-light-accent-soft text-light-on-accent-soft border border-light-outline dark:bg-dark-accent-soft dark:text-accent';
    }
    return 'bg-light-surface-variant text-light-on-surface border border-light-outline dark:bg-dark-surface-variant dark:text-dark-on-surface';
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border-2 border-light-outline bg-chip-admin text-light-on-surface nb-shadow-sm">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[28px]">
              Admin &amp; Pengaturan Sistem
            </h1>
            <span className="rounded-full border border-light-outline bg-chip-admin px-2.5 py-0.5 font-mono text-xs font-bold text-light-on-surface">
              ADMIN ONLY
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openMemberDrawer()}
          className="nb-press inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full border-2 border-light-outline bg-accent px-5 py-2 text-sm font-bold text-on-accent nb-shadow-sm"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah Anggota</span>
        </button>
      </section>

      {/* 3 Pill Tabs */}
      <nav aria-label="Tab Pengaturan Admin" className="no-scrollbar flex items-center gap-2.5 overflow-x-auto pb-1" role="tablist">
        {(
          [
            ['team', 'Anggota Tim (ALLOWLIST)'],
            ['security', 'Keamanan & Kredensial'],
            ['diagnostics', 'Diagnostik & Seed']
          ] as Array<['team' | 'security' | 'diagnostics', string]>
        ).map(([id, label]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(id);
                if (id === 'diagnostics') void loadDiagnostics();
              }}
              className={`min-h-[40px] whitespace-nowrap rounded-full border-2 border-light-outline px-4 py-2 text-xs font-bold transition-colors dark:border-dark-outline ${
                active
                  ? 'bg-light-primary text-accent nb-shadow-sm dark:bg-dark-forest'
                  : 'bg-light-surface text-light-on-surface hover:bg-light-surface-variant dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-variant'
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: Anggota Tim (ALLOWLIST) */}
      {tab === 'team' && (
        <section className="overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface">
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead className="border-b-2 border-light-outline bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant">
                <tr>
                  <th className="px-5 py-3 text-xs font-bold text-light-helper dark:text-dark-helper">Nama</th>
                  <th className="px-4 py-3 text-xs font-bold text-light-helper dark:text-dark-helper">Email Utama</th>
                  <th className="px-4 py-3 text-xs font-bold text-light-helper dark:text-dark-helper">Peran</th>
                  <th className="px-4 py-3 text-xs font-bold text-light-helper dark:text-dark-helper">Departemen</th>
                  <th className="px-4 py-3 text-xs font-bold text-light-helper dark:text-dark-helper">Status</th>
                  <th className="px-5 py-3 text-right text-xs font-bold text-light-helper dark:text-dark-helper">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-light-surface-variant dark:divide-dark-outline">
                {team.map((m) => (
                  <tr key={m.id} className="hover:bg-light-accent-soft/50 dark:hover:bg-dark-accent-soft/30">
                    <td className="px-5 py-3.5 text-[15px] font-bold">{m.full_name}</td>
                    <td className="px-4 py-3.5 font-mono text-xs">{m.email}</td>
                    <td className="px-4 py-3.5">
                      <span className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${roleBadgeClass(m.role)}`}>
                        {m.role}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold">{m.department || 'Multimedia & Teknologi'}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full border border-light-outline px-2.5 py-0.5 text-xs font-bold dark:border-dark-outline ${
                          (m.status || 'ACTIVE') === 'ACTIVE'
                            ? 'bg-light-success-soft text-light-on-success-soft dark:bg-dark-success-soft dark:text-dark-on-success-soft'
                            : 'bg-light-surface-variant text-light-helper dark:bg-dark-surface-variant dark:text-dark-helper'
                        }`}
                      >
                        {m.status || 'ACTIVE'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openMemberDrawer(m)}
                        className="min-h-[36px] rounded-full border-2 border-light-outline bg-light-surface px-3.5 py-1 text-xs font-bold hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface-variant"
                      >
                        Ubah
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards (md:hidden) */}
          <div className="divide-y-2 divide-light-surface-variant dark:divide-dark-outline md:hidden">
            {team.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-bold">{m.full_name}</p>
                    <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${roleBadgeClass(m.role)}`}>
                      {m.role}
                    </span>
                  </div>
                  <p className="truncate font-mono text-xs text-light-helper dark:text-dark-helper">{m.email}</p>
                  <p className="text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                    {m.department || 'Multimedia & Teknologi'} • {m.status || 'ACTIVE'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openMemberDrawer(m)}
                  className="min-h-[38px] shrink-0 rounded-full border-2 border-light-outline bg-light-surface px-3.5 text-xs font-bold dark:border-dark-outline dark:bg-dark-surface-variant"
                >
                  Ubah
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 2: Keamanan & Kredensial */}
      {tab === 'security' && (
        <section className="flex max-w-2xl flex-col gap-5 rounded-[18px] border-2 border-light-outline bg-light-surface p-6 nb-shadow-md dark:border-dark-outline dark:bg-dark-surface">
          <div>
            <h2 className="font-display text-lg font-bold">Rotasi Passphrase &amp; PIN Internal</h2>
            <p className="text-xs font-semibold text-light-helper dark:text-dark-helper">
              Perubahan kredensial tim memerlukan verifikasi Step-Up PIN Admin.
            </p>
          </div>

          <form onSubmit={handleRotateCredentials} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="sec-pass" className="text-xs font-bold">
                Passphrase Workspace Baru (min. 12 karakter)
              </label>
              <input
                id="sec-pass"
                type="password"
                minLength={12}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Masukkan passphrase baru..."
                className="min-h-[44px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3.5 py-2 text-sm font-medium dark:border-dark-outline dark:bg-dark-surface-variant"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sec-pin" className="text-xs font-bold">
                PIN Step-Up Baru (6 Digit)
              </label>
              <input
                id="sec-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 digit angka"
                className="tabular-nums min-h-[44px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3.5 py-2 font-mono text-sm dark:border-dark-outline dark:bg-dark-surface-variant"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="nb-press inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-light-outline bg-accent px-5 py-2 text-sm font-bold text-on-accent nb-shadow-sm"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Simpan &amp; Verifikasi PIN</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 3: Diagnostik & Seed */}
      {tab === 'diagnostics' && (
        <section className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Kesehatan Sistem Backend</h2>
            <button
              type="button"
              onClick={() => void loadDiagnostics()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-light-surface px-4 text-xs font-bold nb-shadow-sm hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface"
            >
              {loadingDiag ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>Periksa Ulang</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article className="flex flex-col gap-2 rounded-[18px] border-2 border-light-outline bg-light-surface p-5 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface">
              <span className="text-xs font-bold text-light-helper dark:text-dark-helper">Versi Skema</span>
              <span className="tabular-nums font-mono text-2xl font-bold">{diag?.schemaVersion || '1.3.0'}</span>
              <span className="w-fit rounded-full border border-light-outline bg-light-success-soft px-2.5 py-0.5 text-xs font-bold text-light-on-success-soft dark:border-dark-outline dark:bg-dark-success-soft dark:text-dark-on-success-soft">
                Tersinkron
              </span>
            </article>

            <article className="flex flex-col gap-2 rounded-[18px] border-2 border-light-outline bg-light-surface p-5 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface">
              <span className="text-xs font-bold text-light-helper dark:text-dark-helper">Drive Private</span>
              <span className="font-display text-lg font-bold">
                {diag ? (diag.driveRootReady ? 'Terhubung' : 'Belum Siap') : 'Terhubung'}
              </span>
              <span className="w-fit rounded-full border border-light-outline bg-light-success-soft px-2.5 py-0.5 text-xs font-bold text-light-on-success-soft dark:border-dark-outline dark:bg-dark-success-soft dark:text-dark-on-success-soft">
                Khusus Tim
              </span>
            </article>

            <article className="flex flex-col gap-2 rounded-[18px] border-2 border-light-outline bg-light-surface p-5 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface">
              <span className="text-xs font-bold text-light-helper dark:text-dark-helper">Google OAuth</span>
              <span className="font-display text-lg font-bold">
                {diag ? (diag.googleClientIdSet ? 'Aktif (P4)' : 'Mode Lokal') : 'Aktif (P4)'}
              </span>
              <span className="w-fit rounded-full border border-light-outline bg-light-success-soft px-2.5 py-0.5 text-xs font-bold text-light-on-success-soft dark:border-dark-outline dark:bg-dark-success-soft dark:text-dark-on-success-soft">
                ALLOWLIST
              </span>
            </article>

            <article className="flex flex-col gap-2 rounded-[18px] border-2 border-light-outline bg-light-surface p-5 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface">
              <span className="text-xs font-bold text-light-helper dark:text-dark-helper">Total Data Seed</span>
              <span className="tabular-nums font-mono text-2xl font-bold">
                {diag ? `${diag.totalSeedRows} baris` : `${tasksCount} tugas`}
              </span>
              <span className="text-xs font-semibold text-light-helper dark:text-dark-helper">
                4 Proyek • {team.length} Anggota
              </span>
            </article>
          </div>

          {/* Danger Zone */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] border-2 border-light-outline bg-light-danger-soft p-6 text-light-on-danger-soft nb-shadow-md dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft">
            <div className="flex flex-col gap-1">
              <h3 className="font-display text-lg font-bold">Zona Berbahaya — Bersihkan Data Seed</h3>
              <p className="text-xs font-semibold">
                Menghapus seluruh data contoh awal dari database operasional (akun Admin aktif dipertahankan). Memerlukan konfirmasi Step-Up PIN.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onRequestStepUp('admin.purgeSeed', 'Bersihkan seluruh data sampel (seed)', async (stepUpToken) => {
                  const res = await callGas('admin.purgeSeed', { stepUpToken });
                  if (isEnvelopeOk(res)) {
                    onNotify({ variant: 'success', title: 'Data sampel berhasil dibersihkan' });
                    await onRefreshAll();
                    await loadDiagnostics();
                  } else {
                    onNotify({ variant: 'error', title: 'Gagal membersihkan seed', description: res.message });
                  }
                })
              }
              className="nb-press inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-full border-2 border-light-outline bg-light-surface px-5 py-2 text-sm font-bold text-light-on-danger-soft nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-danger-soft"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Bersihkan Seed</span>
            </button>
          </div>
        </section>
      )}

      {/* Member Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        title={editingMember ? 'Kelola Anggota ALLOWLIST' : 'Tambah Anggota ALLOWLIST'}
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleSaveMember} className="space-y-4">
          <div>
            <label htmlFor="m-name" className="mb-1 block text-xs font-bold">
              Nama Lengkap
            </label>
            <input
              id="m-name"
              required
              value={mName}
              onChange={(e) => setMName(e.target.value)}
              className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-sm font-medium dark:border-dark-outline dark:bg-dark-surface-variant"
            />
          </div>
          <div>
            <label htmlFor="m-email" className="mb-1 block text-xs font-bold">
              Email Utama (Internal / Google)
            </label>
            <input
              id="m-email"
              type="email"
              required
              value={mEmail}
              onChange={(e) => setMEmail(e.target.value)}
              className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 font-mono text-sm dark:border-dark-outline dark:bg-dark-surface-variant"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="m-role" className="mb-1 block text-xs font-bold">
                Peran
              </label>
              <select
                id="m-role"
                value={mRole}
                onChange={(e) => setMRole(e.target.value as Role)}
                className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 font-mono text-sm dark:border-dark-outline dark:bg-dark-surface-variant"
              >
                {ENUMS.ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="m-status" className="mb-1 block text-xs font-bold">
                Status
              </label>
              <select
                id="m-status"
                value={mStatus}
                onChange={(e) => setMStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-sm font-bold dark:border-dark-outline dark:bg-dark-surface-variant"
              >
                {ENUMS.ALLOWLIST_STATUS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="m-dept" className="mb-1 block text-xs font-bold">
              Departemen
            </label>
            <input
              id="m-dept"
              value={mDept}
              onChange={(e) => setMDept(e.target.value)}
              placeholder="Multimedia & Teknologi"
              className="min-h-[42px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-sm font-medium dark:border-dark-outline dark:bg-dark-surface-variant"
            />
          </div>
          <div className="flex justify-end gap-2.5 border-t-2 border-light-surface-variant pt-4 dark:border-dark-outline">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="min-h-[40px] rounded-full border-2 border-light-outline bg-light-surface px-4 text-xs font-bold dark:border-dark-outline dark:bg-dark-surface"
            >
              Batal
            </button>
            <button
              type="submit"
              className="nb-press min-h-[40px] rounded-full border-2 border-light-outline bg-accent px-5 text-sm font-bold text-on-accent nb-shadow-sm"
            >
              Simpan Anggota
            </button>
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
};
