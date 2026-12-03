import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Trash2,
  Loader2,
  Send,
  History,
  Shield,
  Users,
  Activity,
  RefreshCw,
  Edit3,
  KeyRound,
  ExternalLink,
  PanelRightClose,
  PanelRightOpen
} from 'lucide-react';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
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

/* ============================================================================
 * 1. DOCUMENTS VIEW (/docs) — Notion-like Internal Knowledge Base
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
  const [newCat, setNewCat] = useState('SOP');
  const [newTags, setNewTags] = useState('');
  const [newContent, setNewContent] = useState('');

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
  const [newGdocsUrl, setNewGdocsUrl] = useState('');
  const [showGdocsSplit, setShowGdocsSplit] = useState(true);

  function toGoogleDocsPreviewUrl(rawUrl: string): string {
    const u = rawUrl.trim();
    if (!u.startsWith('https://docs.google.com/')) return '';
    return u.replace(/\/(edit|view)(\?.*)?$/, '/preview');
  }
  const [commentBody, setCommentBody] = useState('');

  const canDeleteDoc = user.role === 'LEAD' || user.role === 'ADMIN';

  function selectDoc(doc: DocumentRecord) {
    setSelectedDocId(doc.id);
    setEditTitle(doc.title);
    setEditCat(doc.category);
    setEditTags(doc.tags);
    setEditStatus(doc.status);
    setEditContent(doc.content_markdown);
    setEditGdocsUrl(doc.gdocs_url || '');
  }

  useEffect(() => {
    if (!selectedDoc) return;
    setEditTitle(selectedDoc.title);
    setEditCat(selectedDoc.category);
    setEditTags(selectedDoc.tags);
    setEditStatus(selectedDoc.status);
    setEditContent(selectedDoc.content_markdown);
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            Basis Data Dokumen
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
            Dokumentasi Markdown internal terhubung proyek dengan proteksi versi optimis
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setNewProjId(projects[0]?.id || '');
            setCreateOpen(true);
          }}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3.5 text-sm font-medium"
          style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
        >
          <Plus className="h-4 w-4" />
          Dokumen Baru
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Explorer Pane */}
        <div
          className="border p-3.5 shadow-sm lg:col-span-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-2 pb-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4" style={{ color: 'var(--text-helper)' }} />
              <input
                type="search"
                aria-label="Cari dokumen"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari judul, kategori, tag..."
                className="min-h-[36px] w-full rounded-[4px] border pl-8 pr-3 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="Filter proyek dokumen"
                value={filterProject}
                onChange={(e) => setFilterProject(e.target.value)}
                className="min-h-[34px] rounded-[4px] border px-2 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <option value="">Semua Proyek</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_code}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter status dokumen"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="min-h-[34px] rounded-[4px] border px-2 text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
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

          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {filteredDocs.map((d) => {
              const active = selectedDoc?.id === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => selectDoc(d)}
                  className="flex w-full items-start justify-between gap-2 px-2.5 py-2.5 text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-interactive)' : 'transparent',
                    paddingLeft: d.parent_doc_id ? '1.5rem' : '0.625rem'
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {d.title}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--text-helper)' }}>
                      {d.category} • {d.status}
                    </p>
                  </div>
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-helper)' }} />
                </button>
              );
            })}
            {filteredDocs.length === 0 && (
              <p className="py-6 text-center text-xs" style={{ color: 'var(--text-helper)' }}>
                Belum ada dokumen ditemukan.
              </p>
            )}
          </div>
        </div>

        {/* Editor & Preview Pane */}
        <div
          className="border p-5 shadow-sm lg:col-span-9"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {selectedDoc ? (
            <div className="space-y-4">
              <form onSubmit={handleSaveDoc} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex rounded-[6px] border p-0.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    {(['edit', 'preview'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className="min-h-[32px] rounded-[4px] px-3 text-xs font-medium capitalize"
                        style={
                          mode === m
                            ? { backgroundColor: 'var(--bg-interactive)', color: 'var(--text-primary)' }
                            : { color: 'var(--text-helper)' }
                        }
                      >
                        {m === 'edit' ? 'Edit Markdown' : 'Pratinjau'}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    {canDeleteDoc && (
                      <button
                        type="button"
                        onClick={() =>
                          onRequestStepUp('docs.delete', `Arsipkan dokumen "${selectedDoc.title}"`, async (stepUpToken) => {
                            const res = await callGas('docs.delete', {
                              id: selectedDoc.id,
                              expected_updated_at: selectedDoc.updated_at,
                              stepUpToken
                            });
                            if (isEnvelopeOk(res)) {
                              onNotify({ variant: 'success', title: 'Dokumen diarsipkan' });
                              await onRefreshAll();
                            } else {
                              onNotify({ variant: 'error', title: 'Gagal mengarsipkan dokumen', description: res.message });
                            }
                          })
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] px-2.5 text-xs font-medium"
                        style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Arsipkan
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] px-3.5 text-xs font-medium"
                      style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
                    >
                      {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Simpan
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="doc-title" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Judul Dokumen
                    </label>
                    <input
                      id="doc-title"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm font-semibold"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="doc-status" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Status
                    </label>
                    <select
                      id="doc-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as DocStatus)}
                      className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      {ENUMS.DOC_STATUS.filter((s) => s !== 'ARCHIVED').map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="doc-cat" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Kategori
                    </label>
                    <input
                      id="doc-cat"
                      value={editCat}
                      onChange={(e) => setEditCat(e.target.value)}
                      className="min-h-[36px] w-full rounded-[4px] border px-3 text-xs"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="doc-tags" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Tags (pisahkan koma)
                    </label>
                    <input
                      id="doc-tags"
                      value={editTags}
                      onChange={(e) => setEditTags(e.target.value)}
                      className="min-h-[36px] w-full rounded-[4px] border px-3 text-xs"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>


                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label htmlFor="doc-gdocs" className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Link Google Docs (otomatis membuka Split Tab di sisi kanan)
                    </label>
                    {editGdocsUrl.startsWith('https://docs.google.com/') && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowGdocsSplit((v) => !v)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold underline"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {showGdocsSplit ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
                          {showGdocsSplit ? 'Tutup Split' : 'Buka Split'}
                        </button>
                        <a
                          href={editGdocsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold underline"
                          style={{ color: 'var(--success-solid)' }}
                        >
                          <ExternalLink className="h-3 w-3" />
                          Tab Baru
                        </a>
                      </div>
                    )}
                  </div>
                  <input
                    id="doc-gdocs"
                    type="url"
                    value={editGdocsUrl}
                    onChange={(e) => setEditGdocsUrl(e.target.value)}
                    placeholder="https://docs.google.com/document/d/.../edit"
                    className="min-h-[38px] w-full rounded-[6px] border px-3 font-mono text-xs"
                    style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className={editGdocsUrl.startsWith('https://docs.google.com/') && showGdocsSplit ? 'grid grid-cols-1 gap-4 xl:grid-cols-2' : 'space-y-3'}>
                  <div>
                    {mode === 'edit' ? (
                      <div>
                        <label htmlFor="doc-content" className="mb-1.5 block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                          Ringkasan &amp; Catatan Markdown
                        </label>
                        <textarea
                          id="doc-content"
                          rows={14}
                          maxLength={45000}
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          className="w-full rounded-[10px] border p-3.5 font-mono text-xs leading-relaxed"
                          style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                        />
                      </div>
                    ) : (
                      <div
                        className="min-h-[360px] whitespace-pre-wrap rounded-[10px] border p-4 text-sm leading-relaxed"
                        style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        {editContent || 'Belum ada isi dokumen.'}
                      </div>
                    )}
                  </div>

                  {editGdocsUrl.startsWith('https://docs.google.com/') && showGdocsSplit && (
                    <div className="flex flex-col overflow-hidden rounded-[12px] border-2" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="flex items-center justify-between border-b px-3.5 py-2 text-xs font-extrabold" style={{ backgroundColor: 'var(--bg-interactive)', borderColor: 'var(--border-subtle)' }}>
                        <span>Split Tab Google Docs</span>
                        <a href={editGdocsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Buka Penuh
                        </a>
                      </div>
                      <iframe
                        title="Pratinjau Google Docs"
                        src={toGoogleDocsPreviewUrl(editGdocsUrl)}
                        className="min-h-[460px] w-full flex-1 bg-white"
                        loading="lazy"
                      />
                    </div>
                  )}
                </div>
              </form>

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
                  onRequestStepUp('file.delete', `Hapus lampiran dokumen "${selectedDoc.title}"`, async (stepUpToken) => {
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
                  })
                }
              />

              <div className="space-y-2.5 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-helper)' }}>
                  Komentar Dokumen ({docComments.length})
                </h3>
                <form onSubmit={handleDocComment} className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Komentar dokumen"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Tambahkan catatan atau komentar..."
                    className="min-h-[40px] flex-1 rounded-[6px] border px-3 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="submit"
                    disabled={!commentBody.trim()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] px-3.5 text-xs font-medium disabled:opacity-50"
                    style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Kirim
                  </button>
                </form>
                {docComments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-[6px] border p-2.5 text-xs"
                    style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex justify-between">
                      <span className="font-semibold">{c.actor_name}</span>
                      <span className="tabular-nums font-mono text-[11px]" style={{ color: 'var(--text-helper)' }}>
                        {c.created_at.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
                      {c.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="py-12 text-center text-xs" style={{ color: 'var(--text-helper)' }}>
              Pilih dokumen di panel kiri atau buat dokumen baru.
            </p>
          )}
        </div>
      </div>

      <SlideOverDrawer open={createOpen} title="Buat Dokumen Baru" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateDoc} className="space-y-3.5">
          <div>
            <label htmlFor="new-doc-proj" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Proyek
            </label>
            <select
              id="new-doc-proj"
              value={newProjId}
              onChange={(e) => setNewProjId(e.target.value)}
              className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="new-doc-title" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Judul Dokumen
            </label>
            <input
              id="new-doc-title"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-doc-cat" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Kategori
              </label>
              <input
                id="new-doc-cat"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
            <div>
              <label htmlFor="new-doc-tags" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Tags
              </label>
              <input
                id="new-doc-tags"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="sop,panduan"
                className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>
          <div>
            <label htmlFor="new-doc-gdocs" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Link Google Docs (Opsional)
            </label>
            <input
              id="new-doc-gdocs"
              type="url"
              value={newGdocsUrl}
              onChange={(e) => setNewGdocsUrl(e.target.value)}
              placeholder="https://docs.google.com/document/d/.../edit"
              className="mb-3 min-h-[40px] w-full rounded-[6px] border px-3 font-mono text-xs"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
            <label htmlFor="new-doc-body" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Konten Markdown
            </label>
            <textarea
              id="new-doc-body"
              rows={6}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              className="w-full rounded-[4px] border p-2.5 font-mono text-xs"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <div className="flex justify-end border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-[6px] px-4 text-sm font-medium"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan Dokumen
            </button>
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
};

/* ============================================================================
 * 2. ACTIVITY TIMELINE VIEW (/activity)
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

  const filtered = useMemo(() => {
    return activity.filter((a) => {
      if (projFilter && a.project_id !== projFilter) return false;
      if (entityFilter && a.entity_type !== entityFilter) return false;
      if (entryFilter && a.entry_type !== entryFilter) return false;
      return true;
    });
  }, [activity, projFilter, entityFilter, entryFilter]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            Linimasa Aktivitas Tim
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
            Jejak audit sistem dan komentar lintas proyek secara kronologis
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRefreshAll()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium hover:bg-[var(--bg-interactive)]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Muat Ulang
        </button>
      </div>

      <div
        className="flex flex-wrap gap-2 rounded-[8px] border p-2.5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <select
          aria-label="Filter proyek aktivitas"
          value={projFilter}
          onChange={(e) => setProjFilter(e.target.value)}
          className="min-h-[36px] rounded-[4px] border px-2.5 text-xs"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <option value="">Semua Proyek</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.project_code} — {p.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter tipe entitas"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="min-h-[36px] rounded-[4px] border px-2.5 text-xs"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <option value="">Semua Entitas</option>
          {ENUMS.ACTIVITY_ENTITY_TYPE.map((et) => (
            <option key={et} value={et}>
              {et}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter jenis entri"
          value={entryFilter}
          onChange={(e) => setEntryFilter(e.target.value)}
          className="min-h-[36px] rounded-[4px] border px-2.5 text-xs"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <option value="">Semua Jenis</option>
          {ENUMS.ACTIVITY_ENTRY_TYPE.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <div
        className="divide-y rounded-[8px] border shadow-sm"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {filtered.map((a) => (
          <div key={a.id} className="flex flex-col gap-1.5 p-3.5 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {a.actor_name || a.actor_email}
                </span>
                <span
                  className="rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold"
                  style={
                    a.entry_type === 'COMMENT'
                      ? { backgroundColor: 'var(--bg-interactive)', color: 'var(--accent-text)' }
                      : { backgroundColor: 'var(--bg-base)', color: 'var(--text-helper)' }
                  }
                >
                  {a.entry_type}
                </span>
                <span className="font-mono text-[11px]" style={{ color: 'var(--text-helper)' }}>
                  {a.entity_type} • {a.entity_id}
                </span>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {a.body}
              </p>
              {a.field_changed && (
                <p className="font-mono text-[11px]" style={{ color: 'var(--text-helper)' }}>
                  {a.field_changed}: {a.old_value || '(kosong)'} {'->'} {a.new_value}
                </p>
              )}
            </div>
            <span className="tabular-nums shrink-0 font-mono text-[11px]" style={{ color: 'var(--text-helper)' }}>
              {a.created_at.slice(0, 16).replace('T', ' ')}
            </span>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="flex flex-col items-center py-10 text-center">
            <History className="mb-2 h-6 w-6" style={{ color: 'var(--text-helper)' }} />
            <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
              Belum ada aktivitas pada filter terpilih.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. ADMIN SETTINGS VIEW (/admin) — ALLOWLIST, Credentials & Diagnostics
 * ============================================================================ */

interface AdminViewProps {
  user: SessionUser;
  team: AllowlistMember[];
  onRefreshAll: () => Promise<void>;
  onNotify: (toast: Omit<ToastItem, 'id'>) => void;
  onRequestStepUp: (action: StepUpAction, label: string, onConfirmed: (stepUpToken: string) => Promise<void>) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ user, team, onRefreshAll, onNotify, onRequestStepUp }) => {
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
      <div
        className="mx-auto max-w-md rounded-[8px] border p-6 text-center"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <Shield className="mx-auto mb-2 h-7 w-7" style={{ color: 'var(--danger-solid)' }} />
        <h1 className="text-base font-bold">403 — Akses Khusus Admin</h1>
        <p className="mt-1 text-xs" style={{ color: 'var(--text-helper)' }}>
          Halaman Pengaturan Tim & Sistem hanya dapat diakses oleh peran ADMIN.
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            Pengaturan Tim & Sistem
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
            Kelola ALLOWLIST P4, rotasi kredensial ter-hash, dan diagnostik Google Sheets/Drive
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'team', label: 'Anggota Tim (ALLOWLIST)', icon: Users },
          { id: 'security', label: 'Keamanan & Kredensial', icon: KeyRound },
          { id: 'diagnostics', label: 'Diagnostik & Seed', icon: Activity }
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id as typeof tab);
                if (item.id === 'diagnostics') void loadDiagnostics();
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium"
              style={
                active
                  ? { backgroundColor: 'var(--accent-solid)', borderColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }
                  : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'team' && (
        <div
          className="rounded-[8px] border shadow-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <h2 className="text-sm font-semibold">Daftar Anggota Terdaftar ({team.length})</h2>
            <button
              type="button"
              onClick={() => openMemberDrawer()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] px-3 text-xs font-medium"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Anggota
            </button>
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-helper)' }}>
                  <th className="px-4 py-2.5 font-semibold">Nama</th>
                  <th className="px-4 py-2.5 font-semibold">Email</th>
                  <th className="px-4 py-2.5 font-semibold">Peran</th>
                  <th className="px-4 py-2.5 font-semibold">Departemen</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {team.map((m) => (
                  <tr key={m.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="px-4 py-2.5 font-medium">{m.full_name}</td>
                    <td className="px-4 py-2.5 font-mono">{m.email}</td>
                    <td className="px-4 py-2.5 font-semibold">{m.role}</td>
                    <td className="px-4 py-2.5">{m.department || '-'}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className="rounded-[4px] px-2 py-0.5 text-[11px] font-medium"
                        style={
                          m.status === 'ACTIVE'
                            ? { backgroundColor: 'var(--success-soft-bg)', color: 'var(--success-soft-text)' }
                            : { backgroundColor: 'var(--bg-interactive)', color: 'var(--text-helper)' }
                        }
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openMemberDrawer(m)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-[4px] border px-2.5 text-xs font-medium"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >
                        <Edit3 className="h-3 w-3" />
                        Ubah
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Card View (md:hidden) */}
          <div className="divide-y md:hidden" style={{ borderColor: 'var(--border-subtle)' }}>
            {team.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 p-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{m.full_name}</p>
                  <p className="truncate font-mono text-xs" style={{ color: 'var(--text-helper)' }}>
                    {m.email}
                  </p>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {m.role} • {m.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openMemberDrawer(m)}
                  className="min-h-[40px] shrink-0 rounded-[6px] border px-3 text-xs font-medium"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Ubah
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'security' && (
        <form
          onSubmit={handleRotateCredentials}
          className="max-w-lg space-y-3.5 rounded-[8px] border p-4 shadow-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Rotasi passphrase internal (&gt;= 12 karakter) atau PIN 6 digit memerlukan verifikasi PIN saat ini (Step-Up PIN).
          </p>
          <div>
            <label htmlFor="sec-pass" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Passphrase Internal Baru (Opsional)
            </label>
            <input
              id="sec-pass"
              type="password"
              minLength={12}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="Minimal 12 karakter"
              className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <div>
            <label htmlFor="sec-pin" className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              PIN Step-Up Baru 6 Digit (Opsional)
            </label>
            <input
              id="sec-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6 digit angka"
              className="tabular-nums min-h-[40px] w-full rounded-[4px] border px-3 font-mono text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <button
            type="submit"
            className="min-h-[40px] rounded-[6px] px-4 text-sm font-medium"
            style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
          >
            Simpan Kredensial Baru
          </button>
        </form>
      )}

      {tab === 'diagnostics' && (
        <div className="space-y-4">
          <div
            className="rounded-[8px] border p-4 shadow-sm"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Kesehatan Sistem Backend</h2>
              <button
                type="button"
                onClick={() => void loadDiagnostics()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {loadingDiag ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Periksa
              </button>
            </div>
            {diag ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-[6px] border p-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-helper)' }}>Schema</span>
                    <p className="tabular-nums font-mono font-semibold">{diag.schemaVersion}</p>
                  </div>
                  <div className="rounded-[6px] border p-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-helper)' }}>Drive Root</span>
                    <p className="font-semibold">{diag.driveRootReady ? 'Siap (Private)' : 'Belum Siap'}</p>
                  </div>
                  <div className="rounded-[6px] border p-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-helper)' }}>Google OAuth</span>
                    <p className="font-semibold">{diag.googleClientIdSet ? 'Aktif' : 'Belum Diatur'}</p>
                  </div>
                  <div className="rounded-[6px] border p-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-helper)' }}>Baris Seed</span>
                    <p className="tabular-nums font-mono font-semibold">{diag.totalSeedRows}</p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
                Memuat laporan diagnostik...
              </p>
            )}
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border p-4"
            style={{ backgroundColor: 'var(--danger-soft-bg)', borderColor: 'var(--danger-solid)' }}
          >
            <div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--danger-soft-text)' }}>
                Bersihkan Data Sampel (Seed)
              </h3>
              <p className="text-xs" style={{ color: 'var(--danger-soft-text)' }}>
                Menghapus baris dengan is_seed = true di seluruh Sheet (akun Admin aktif dipertahankan). Memerlukan Step-Up PIN.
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
              className="min-h-[40px] rounded-[6px] px-4 text-xs font-semibold"
              style={{ backgroundColor: 'var(--danger-solid)', color: 'var(--danger-text-on-solid)' }}
            >
              Bersihkan Seed
            </button>
          </div>
        </div>
      )}

      <SlideOverDrawer
        open={drawerOpen}
        title={editingMember ? 'Ubah Anggota Tim' : 'Tambah Anggota Tim'}
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleSaveMember} className="space-y-3.5">
          <div>
            <label htmlFor="m-name" className="mb-1 block text-xs font-medium">
              Nama Lengkap
            </label>
            <input
              id="m-name"
              required
              value={mName}
              onChange={(e) => setMName(e.target.value)}
              className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            />
          </div>
          <div>
            <label htmlFor="m-email" className="mb-1 block text-xs font-medium">
              Email Internal / Google
            </label>
            <input
              id="m-email"
              type="email"
              required
              value={mEmail}
              onChange={(e) => setMEmail(e.target.value)}
              className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="m-role" className="mb-1 block text-xs font-medium">
                Peran
              </label>
              <select
                id="m-role"
                value={mRole}
                onChange={(e) => setMRole(e.target.value as Role)}
                className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                {ENUMS.ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="m-status" className="mb-1 block text-xs font-medium">
                Status
              </label>
              <select
                id="m-status"
                value={mStatus}
                onChange={(e) => setMStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                className="min-h-[40px] w-full rounded-[4px] border px-2.5 text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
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
            <label htmlFor="m-dept" className="mb-1 block text-xs font-medium">
              Departemen
            </label>
            <input
              id="m-dept"
              value={mDept}
              onChange={(e) => setMDept(e.target.value)}
              className="min-h-[40px] w-full rounded-[4px] border px-3 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            />
          </div>
          <div className="flex justify-end border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="submit"
              className="min-h-[40px] rounded-[6px] px-4 text-sm font-medium"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              Simpan Anggota
            </button>
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
};
