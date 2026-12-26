import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  KeyRound,
  Link2,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserPlus
} from 'lucide-react';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
import { formatInspirationActivityLabel } from '../lib/inspirationStore';
import { formatDateOnly, formatDateTimeId, toDocumentPreviewUrl } from '../lib/notionFormulas';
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
  type TaskRecord,
  type ToastItem
} from '../types/contract';
import { SlideOverDrawer } from './SlideOverDrawer';
import { PrivateFileUploader } from './PrivateFileUploader';
import { PageVisualBanner } from './PageVisualBanner';
import { getMemberAvatarStyle } from '../lib/visualPalette';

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
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [notesEditing, setNotesEditing] = useState(false);
  const [showMetaDetails, setShowMetaDetails] = useState(false);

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
  const [commentBody, setCommentBody] = useState('');

  const canDeleteDoc = user.role === 'LEAD' || user.role === 'ADMIN';

  useEffect(() => {
    if (!fullscreenPreview) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setFullscreenPreview(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreenPreview]);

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

  const previewUrl = useMemo(() => toDocumentPreviewUrl(editGdocsUrl), [editGdocsUrl]);
  const hasValidGdocs = Boolean(previewUrl);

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

  async function handleDocComment(e?: React.SyntheticEvent) {
    e?.preventDefault();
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

  const privateDocsCount = useMemo(
    () => documents.filter((d) => Boolean(d.file_id || d.file_url)).length,
    [documents]
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Editorial Documents & Private Vault Banner */}
      <PageVisualBanner
        imageSrc="/assets/visuals/docs-vault.webp"
        imageAlt="Visual arsip dokumen tim dan brankas privat Hikmahku Hub"
        tone="vault"
        badge={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9D5FF]/40 bg-[#581C87]/55 px-2.5 py-0.5 text-[11px] font-bold text-[#E9D5FF] backdrop-blur-sm">
              <FileText className="h-3 w-3" aria-hidden="true" />
              {documents.length} Dokumen Tim
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A]/45 bg-[#78350F]/55 px-2.5 py-0.5 text-[11px] font-bold text-[#FDE68A] backdrop-blur-sm">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              {privateDocsCount} Lampiran Brankas Privat
            </span>
          </>
        }
        title="Pusat Dokumen &amp; Brankas Privat"
        subtitle="Semua SOP, brief, link Google Docs dari tugas, serta berkas Drive privat ber-PIN tersusun rapi dalam satu tempat."
        actions={
          <button
            type="button"
            onClick={() => {
              setNewProjId(projects[0]?.id || '');
              setCreateOpen(true);
            }}
            className="nb-press inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-accent px-4 py-1.5 text-xs font-bold text-on-accent nb-shadow-sm sm:text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Dokumen Baru</span>
          </button>
        }
      />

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
                      {d.gdocs_url ? ' • Pratinjau aktif' : ''}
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

        {/* 2. Right Document Workspace (lg:col-span-9) — Preview-First Layout */}
        <section
          aria-label="Ruang Kerja Dokumen"
          className="col-span-12 flex flex-col gap-4 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-md dark:border-dark-outline dark:bg-dark-surface sm:p-5 lg:col-span-9"
        >
          {selectedDoc ? (
            <form onSubmit={handleSaveDoc} className="flex flex-col gap-4">
              {/* Compact Top Header: Title + Status + Full-Screen Preview + Save */}
              <header className="flex flex-wrap items-center justify-between gap-2.5 border-b-2 border-light-surface-variant pb-3 dark:border-dark-outline">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <input
                    id="doc-title"
                    aria-label="Judul Dokumen"
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="min-w-0 flex-1 rounded-[10px] border-2 border-transparent bg-transparent px-2 py-1 font-display text-lg font-bold text-light-on-surface hover:border-light-outline/30 focus:border-light-outline focus:bg-light-surface-variant focus:outline-none dark:text-dark-on-surface dark:focus:border-dark-outline dark:focus:bg-dark-surface-variant"
                  />
                  <span
                    className={`shrink-0 rounded-full border border-light-outline px-2.5 py-0.5 text-[11px] font-bold dark:border-dark-outline ${docStatusPillClass(
                      editStatus
                    )}`}
                  >
                    {editStatus}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMetaDetails((v) => !v)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border-2 border-light-outline px-3 text-xs font-bold transition-colors dark:border-dark-outline ${
                      showMetaDetails
                        ? 'bg-light-accent-soft text-light-on-surface dark:bg-dark-accent-soft dark:text-accent'
                        : 'bg-light-surface-variant text-light-on-surface hover:bg-light-accent-soft/60 dark:bg-dark-surface-variant dark:text-dark-on-surface'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Info &amp; Tautan</span>
                  </button>

                  {hasValidGdocs && (
                    <button
                      type="button"
                      onClick={() => setFullscreenPreview(true)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-light-primary px-3.5 text-xs font-bold text-accent nb-shadow-sm dark:border-dark-outline dark:bg-dark-forest"
                    >
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Layar Penuh</span>
                    </button>
                  )}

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
                      aria-label="Arsipkan dokumen"
                      title="Arsipkan dokumen (PIN)"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border-2 border-light-outline bg-light-warning-soft px-3 text-xs font-bold text-light-on-warning-soft dark:border-dark-outline dark:bg-dark-warning-soft dark:text-dark-on-warning-soft"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Arsip</span>
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="nb-press inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-light-outline bg-accent px-4 text-xs font-bold text-on-accent nb-shadow-sm disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>Simpan</span>
                  </button>
                </div>
              </header>

              {/* Collapsible Metadata & Link Strip (keeps Preview dominant at top) */}
              {showMetaDetails && (
                <div className="grid grid-cols-12 gap-2.5 rounded-[14px] border-2 border-light-outline bg-light-surface-variant p-3 dark:border-dark-outline dark:bg-dark-surface-variant">
                  <div className="col-span-12 flex flex-col gap-1 lg:col-span-6">
                    <label htmlFor="doc-gdocs" className="text-[11px] font-bold text-light-helper dark:text-dark-helper">
                      Link Google Docs / Drive
                    </label>
                    <input
                      id="doc-gdocs"
                      type="url"
                      value={editGdocsUrl}
                      onChange={(e) => setEditGdocsUrl(e.target.value)}
                      placeholder="https://docs.google.com/document/d/.../edit"
                      className="min-h-[36px] w-full rounded-[10px] border-2 border-light-outline bg-light-surface px-2.5 font-mono text-xs dark:border-dark-outline dark:bg-dark-surface"
                    />
                  </div>
                  <div className="col-span-4 flex flex-col gap-1 lg:col-span-2">
                    <label htmlFor="doc-status" className="text-[11px] font-bold text-light-helper dark:text-dark-helper">
                      Status
                    </label>
                    <select
                      id="doc-status"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as DocStatus)}
                      className="min-h-[36px] rounded-[10px] border-2 border-light-outline bg-light-surface px-2 text-xs font-bold dark:border-dark-outline dark:bg-dark-surface"
                    >
                      {ENUMS.DOC_STATUS.filter((st) => st !== 'ARCHIVED').map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-4 flex flex-col gap-1 lg:col-span-2">
                    <label htmlFor="doc-cat" className="text-[11px] font-bold text-light-helper dark:text-dark-helper">
                      Kategori
                    </label>
                    <input
                      id="doc-cat"
                      value={editCat}
                      onChange={(e) => setEditCat(e.target.value)}
                      className="min-h-[36px] rounded-[10px] border-2 border-light-outline bg-light-surface px-2.5 text-xs font-bold dark:border-dark-outline dark:bg-dark-surface"
                    />
                  </div>
                  <div className="col-span-4 flex flex-col gap-1 lg:col-span-2">
                    <label htmlFor="doc-tags" className="text-[11px] font-bold text-light-helper dark:text-dark-helper">
                      Tags
                    </label>
                    <input
                      id="doc-tags"
                      value={editTags}
                      onChange={(e) => setEditTags(e.target.value)}
                      className="min-h-[36px] rounded-[10px] border-2 border-light-outline bg-light-surface px-2.5 font-mono text-xs dark:border-dark-outline dark:bg-dark-surface"
                    />
                  </div>
                </div>
              )}

              {/* 1. PRIMARY HERO: Live Document Preview Takes Precedence Over Everything */}
              <div className="flex flex-col overflow-hidden rounded-[16px] border-2 border-light-outline bg-light-surface dark:border-dark-outline dark:bg-dark-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-light-outline bg-light-accent-soft px-4 py-2 dark:border-dark-outline dark:bg-dark-accent-soft">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-light-on-accent-soft dark:text-accent" aria-hidden="true" />
                    <span className="text-xs font-bold text-light-on-accent-soft dark:text-accent">
                      Pratinjau Dokumen
                    </span>
                  </div>
                  {hasValidGdocs ? (
                    <button
                      type="button"
                      onClick={() => setFullscreenPreview(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-light-outline bg-light-surface px-3 py-1 text-[11px] font-bold text-light-on-surface transition-colors hover:bg-accent hover:text-on-accent dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
                    >
                      <Maximize2 className="h-3 w-3" aria-hidden="true" />
                      <span>Pratinjau Layar Penuh</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                      Belum ada tautan pratinjau
                    </span>
                  )}
                </div>

                {hasValidGdocs ? (
                  <iframe
                    title={`Pratinjau ${editTitle || selectedDoc.title}`}
                    src={previewUrl}
                    className="h-[520px] w-full bg-white sm:h-[560px]"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 bg-light-surface-variant/60 px-6 py-12 text-center dark:bg-dark-surface-variant/40">
                    <Link2 className="h-7 w-7 text-light-helper dark:text-dark-helper" aria-hidden="true" />
                    <div className="max-w-md space-y-1">
                      <p className="text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                        Tempel link Google Docs atau Google Drive untuk menampilkan pratinjau di sini
                      </p>
                      <p className="text-xs text-light-helper dark:text-dark-helper">
                        Dokumen dapat dibaca langsung di halaman ini termasuk dalam mode layar penuh.
                      </p>
                    </div>
                    <div className="flex w-full max-w-lg items-center gap-2">
                      <input
                        type="url"
                        aria-label="Tempel link Google Docs atau Drive"
                        value={editGdocsUrl}
                        onChange={(e) => setEditGdocsUrl(e.target.value)}
                        placeholder="https://docs.google.com/document/d/.../edit"
                        className="min-h-[38px] flex-1 rounded-[10px] border-2 border-light-outline bg-light-surface px-3 font-mono text-xs dark:border-dark-outline dark:bg-dark-surface"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 2. SECONDARY: Simplified Catatan & Ringkasan (Inline Edit/Read inside section itself) */}
              <div className="flex flex-col overflow-hidden rounded-[16px] border-2 border-light-outline bg-light-surface-variant/60 dark:border-dark-outline dark:bg-dark-surface-variant/50">
                <div className="flex items-center justify-between border-b border-light-outline/20 bg-light-surface px-4 py-2 dark:border-dark-outline dark:bg-dark-surface">
                  <span className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                    Catatan &amp; Ringkasan
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotesEditing((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-full border border-light-outline/40 bg-light-surface-variant px-2.5 py-0.5 text-[11px] font-bold text-light-on-surface transition-colors hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
                  >
                    {notesEditing ? (
                      <>
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>Selesai Sunting</span>
                      </>
                    ) : (
                      <>
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        <span>Sunting Catatan</span>
                      </>
                    )}
                  </button>
                </div>
                {notesEditing ? (
                  <textarea
                    id="doc-content"
                    aria-label="Catatan dan Ringkasan Dokumen"
                    rows={5}
                    maxLength={45000}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    placeholder="Tulis ringkasan singkat, poin penting, atau catatan revisi dokumen..."
                    className="w-full resize-y border-0 bg-transparent p-3.5 text-sm leading-relaxed text-light-on-surface focus:outline-none focus:ring-0 dark:text-dark-on-surface"
                  />
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setNotesEditing(true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setNotesEditing(true);
                      }
                    }}
                    className="min-h-[84px] cursor-text whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed text-light-on-surface-variant hover:bg-light-surface/60 dark:text-dark-on-surface-variant dark:hover:bg-dark-surface/40"
                  >
                    {editContent?.trim() || 'Belum ada catatan ringkasan. Klik di sini untuk menambahkan catatan singkat...'}
                  </div>
                )}
              </div>

              {/* 3. MINIMALIST BOTTOM STRIP: Compact Comments + Drive Attachment */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                {/* Minimalist Comments (7 cols) */}
                <div className="flex flex-col gap-2.5 rounded-[14px] border border-light-outline/30 bg-light-surface-variant/40 p-3.5 dark:border-dark-outline dark:bg-dark-surface-variant/40 xl:col-span-7">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                      <MessageSquare className="h-3.5 w-3.5 text-light-helper dark:text-dark-helper" aria-hidden="true" />
                      <span>Komentar ({docComments.length})</span>
                    </span>
                  </div>

                  {docComments.length > 0 ? (
                    <ul className="max-h-36 divide-y divide-light-outline/10 overflow-y-auto dark:divide-dark-outline/50">
                      {docComments.map((c) => (
                        <li key={c.id} className="flex items-baseline justify-between gap-3 py-1.5 text-xs">
                          <p className="min-w-0 flex-1 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <span className="mr-1.5 font-bold text-light-on-surface dark:text-dark-on-surface">
                              {c.actor_name}:
                            </span>
                            <span>{c.body}</span>
                          </p>
                          <span className="tabular-nums shrink-0 font-mono text-[10px] text-light-helper dark:text-dark-helper">
                            {formatDateOnly(c.created_at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[11px] text-light-helper dark:text-dark-helper">Belum ada komentar.</p>
                  )}

                  <div className="flex items-center gap-2 pt-0.5">
                    <input
                      type="text"
                      aria-label="Tulis komentar dokumen"
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleDocComment(e);
                        }
                      }}
                      placeholder="Tulis komentar singkat..."
                      className="min-h-[34px] flex-1 rounded-full border border-light-outline/40 bg-light-surface px-3 text-xs font-medium dark:border-dark-outline dark:bg-dark-surface"
                    />
                    <button
                      type="button"
                      disabled={!commentBody.trim()}
                      onClick={(e) => void handleDocComment(e)}
                      aria-label="Kirim komentar"
                      className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border-2 border-light-outline bg-accent text-on-accent disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Compact Private Drive Attachment — Brankas Privat Vault Surface (5 cols) */}
                <div className="relative overflow-hidden rounded-[16px] border-2 border-[#0E2A1E] bg-gradient-to-br from-[#F2FCD0]/70 via-[#E9EFE8] to-[#D1FAE5]/70 p-3.5 nb-shadow-sm dark:border-[#425E51] dark:from-[#12251D] dark:via-[#183328] dark:to-[#1E4032] xl:col-span-5">
                  <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-light-outline/20 pb-2 dark:border-white/15">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-light-outline bg-[#0E2A1E] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-accent dark:border-dark-outline">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      Brankas Privat
                    </span>
                    <span className="text-[10px] font-bold text-light-helper dark:text-[#A7F3D0]">
                      Hapus dilindungi PIN
                    </span>
                  </div>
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
              </div>
            </form>
          ) : (
            <div className="py-12 text-center text-sm font-semibold text-light-helper dark:text-dark-helper">
              Pilih dokumen di panel kiri atau klik &ldquo;Baru&rdquo; untuk membuat dokumen.
            </div>
          )}
        </section>
      </div>

      {/* Full-Screen Document Preview Modal (Escape to close) */}
      {fullscreenPreview && hasValidGdocs && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau dokumen layar penuh"
          className="fixed inset-0 z-[70] flex flex-col bg-[#0E2A1E]/92 p-3 sm:p-5"
        >
          <div className="mb-2.5 flex items-center justify-between gap-3 rounded-[14px] border-2 border-light-outline bg-light-surface px-4 py-2.5 text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate font-display text-sm font-bold">{editTitle || selectedDoc?.title}</span>
              <span className="hidden rounded-full border border-light-outline bg-light-surface-variant px-2 py-0.5 text-[10px] font-bold sm:inline dark:border-dark-outline dark:bg-dark-surface-variant">
                Tekan Esc untuk keluar
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFullscreenPreview(false)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-3.5 text-xs font-bold text-on-accent"
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keluar Layar Penuh</span>
            </button>
          </div>
          <iframe
            title={`Pratinjau layar penuh ${editTitle || selectedDoc?.title || ''}`}
            src={previewUrl}
            className="h-full w-full flex-1 rounded-[14px] border-2 border-light-outline bg-white"
          />
        </div>
      )}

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

const ACTIVITY_FIELD_LABELS: Record<string, string> = {
  title: 'Nama / Judul',
  description: 'Catatan Tugas',
  status: 'Status Kanban',
  status_stages: 'Tahap Pengerjaan',
  priority: 'Prioritas',
  assignee_email: 'Personel',
  tanggal_mulai: 'Tanggal Mulai',
  due_date: 'Tanggal Tenggat',
  tanggal_digunakan: 'Tanggal Digunakan',
  jenis_tugas: 'Jenis Tugas',
  sub_project: 'Sub Project',
  gdocs_url: 'Link Dokumen',
  durasi_revisi: 'Durasi Revisi',
  content_markdown: 'Catatan & Ringkasan',
  category: 'Kategori',
  is_archived: 'Status Arsip'
};

function getActivityActionMeta(a: ActivityCommentRecord): { label: string; badgeClass: string } {
  if (a.entry_type === 'COMMENT') {
    return {
      label: 'Komentar',
      badgeClass: 'bg-light-accent-soft text-light-on-accent-soft dark:bg-dark-accent-soft dark:text-accent'
    };
  }
  if (a.field_changed === 'is_archived') {
    return {
      label: 'Arsipkan',
      badgeClass: 'bg-light-danger-soft text-light-on-danger-soft dark:bg-dark-danger-soft dark:text-dark-on-danger-soft'
    };
  }
  if (a.field_changed === 'status' && !a.old_value) {
    return {
      label: a.entity_type === 'DOCUMENTS' ? 'Buat Dokumen' : 'Buat Tugas',
      badgeClass: 'bg-light-success-soft text-light-on-success-soft dark:bg-dark-success-soft dark:text-dark-on-success-soft'
    };
  }
  if (a.field_changed === 'status' && a.old_value) {
    return {
      label: 'Pindah Status',
      badgeClass: 'bg-light-info-soft text-light-on-info-soft dark:bg-dark-info-soft dark:text-dark-on-info-soft'
    };
  }
  if (a.entity_type === 'DOCUMENTS') {
    return {
      label: 'Edit Dokumen',
      badgeClass: 'bg-chip-dokumen text-light-on-surface'
    };
  }
  return {
    label: 'Edit Tugas',
    badgeClass: 'bg-light-warning-soft text-light-on-warning-soft dark:bg-dark-warning-soft dark:text-dark-on-warning-soft'
  };
}

function getActorInitials(name?: string): string {
  const clean = String(name || '?').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

interface ActivityViewProps {
  projects: ProjectRecord[];
  tasks?: TaskRecord[];
  documents?: DocumentRecord[];
  activity: ActivityCommentRecord[];
  onRefreshAll: () => Promise<void>;
}

export const ActivityView: React.FC<ActivityViewProps> = ({
  projects,
  tasks = [],
  documents = [],
  activity,
  onRefreshAll
}) => {
  const [projFilter, setProjFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [entryFilter, setEntryFilter] = useState('');
  const [visibleCount, setVisibleCount] = useState(20);

  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [projects]);

  const taskMap = useMemo(() => {
    const map = new Map<string, TaskRecord>();
    tasks.forEach((t) => map.set(t.id, t));
    return map;
  }, [tasks]);

  const docMap = useMemo(() => {
    const map = new Map<string, DocumentRecord>();
    documents.forEach((d) => map.set(d.id, d));
    return map;
  }, [documents]);

  const actorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of activity) {
      const label = String(a.actor_name || a.actor_email || '').trim();
      if (label && !map.has(label.toLowerCase())) {
        map.set(label.toLowerCase(), label);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
  }, [activity]);

  const filtered = useMemo(() => {
    return activity.filter((a) => {
      if (projFilter && a.project_id !== projFilter) return false;
      if (actorFilter && String(a.actor_name || a.actor_email || '').toLowerCase() !== actorFilter.toLowerCase()) {
        return false;
      }
      if (entityFilter && a.entity_type !== entityFilter) return false;
      if (entryFilter && a.entry_type !== entryFilter) return false;
      return true;
    });
  }, [activity, projFilter, actorFilter, entityFilter, entryFilter]);

  const visibleItems = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Editorial Activity Pulse Banner */}
      <PageVisualBanner
        imageSrc="/assets/visuals/activity-pulse.webp"
        imageAlt="Visual linimasa aktivitas prisma kaca Hikmahku Hub"
        tone="amber"
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A]/45 bg-[#78350F]/55 px-3 py-1 font-mono text-[11px] font-bold text-[#FDE68A] backdrop-blur-sm">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            {filtered.length} jejak aktivitas terekam
          </span>
        }
        title="Linimasa Aktivitas Tim"
        subtitle="Pantau siapa yang memperbarui tugas, mengunggah dokumen, atau berdiskusi secara kronologis dan transparan."
        actions={
          <button
            type="button"
            onClick={() => void onRefreshAll()}
            className="nb-press inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-light-outline bg-accent px-4 py-1.5 text-xs font-bold text-on-accent nb-shadow-sm"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Muat Ulang</span>
          </button>
        }
      />

      {/* 2. Filter Bar (Proyek, Pelaku, Tipe Entitas, Jenis Entri) */}
      <section
        aria-label="Filter linimasa aktivitas"
        className="grid grid-cols-1 gap-3 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="act-actor" className="text-xs font-bold text-light-helper dark:text-dark-helper">
            Anggota (Pelaku)
          </label>
          <select
            id="act-actor"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="min-h-[38px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant"
          >
            <option value="">Semua Anggota</option>
            {actorOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="act-project" className="text-xs font-bold text-light-helper dark:text-dark-helper">
            Proyek
          </label>
          <select
            id="act-project"
            value={projFilter}
            onChange={(e) => setProjFilter(e.target.value)}
            className="min-h-[38px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant"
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
            Target
          </label>
          <select
            id="act-entity"
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="min-h-[38px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant"
          >
            <option value="">Semua Target</option>
            <option value="TASKS">Tugas</option>
            <option value="DOCUMENTS">Dokumen</option>
            <option value="PROJECTS">Proyek &amp; Papan</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="act-entry" className="text-xs font-bold text-light-helper dark:text-dark-helper">
            Jenis Aktivitas
          </label>
          <select
            id="act-entry"
            value={entryFilter}
            onChange={(e) => setEntryFilter(e.target.value)}
            className="min-h-[38px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-1.5 text-xs font-semibold dark:border-dark-outline dark:bg-dark-surface-variant"
          >
            <option value="">Semua Jenis</option>
            <option value="SYSTEM_EVENT">Perubahan Data</option>
            <option value="COMMENT">Komentar Tim</option>
          </select>
        </div>
      </section>

      {/* 3. Chronological Structured Audit Cards */}
      <section aria-label="Daftar aktivitas terbaru" className="flex flex-col gap-3">
        {visibleItems.map((a) => {
          const isComment = a.entry_type === 'COMMENT';
          const actorDisplay = a.actor_name || a.actor_email || 'Anggota Tim';
          const projName = (a.project_id && projectMap.get(a.project_id)) || '';
          const matchedTask = a.entity_type === 'TASKS' ? taskMap.get(a.entity_id) : undefined;
          const matchedDoc = a.entity_type === 'DOCUMENTS' ? docMap.get(a.entity_id) : undefined;
          const actionMeta = getActivityActionMeta(a);
          const fieldLabel = a.field_changed ? (ACTIVITY_FIELD_LABELS[a.field_changed] || a.field_changed) : '';
          const targetLabel = matchedTask
            ? `${matchedTask.task_key} • ${matchedTask.title}`
            : matchedDoc
              ? `Dokumen: ${matchedDoc.title}`
              : a.entity_id === 'INSPO_BOARD'
                ? 'Papan Inspirasi'
                : projName || a.entity_type;

          return (
            <article
              key={a.id}
              className="flex flex-col gap-2.5 rounded-[16px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface"
            >
              {/* Row 1: Who (Avatar + Name) + Action Badge + Timestamp */}
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-light-outline bg-light-primary font-mono text-[11px] font-bold text-accent">
                    {getActorInitials(actorDisplay)}
                  </span>
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <span className="text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                      {actorDisplay}
                    </span>
                    <span
                      className={`rounded-full border border-light-outline px-2 py-0.5 text-[11px] font-bold dark:border-dark-outline ${actionMeta.badgeClass}`}
                    >
                      {actionMeta.label}
                    </span>
                  </div>
                </div>
                <time className="tabular-nums font-mono text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                  {formatDateTimeId(a.created_at)}
                </time>
              </header>

              {/* Row 2: Target Context (Task / Document + Project) */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="inline-flex max-w-full items-center gap-1 rounded-[8px] border border-light-outline/40 bg-light-surface-variant px-2.5 py-0.5 font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface">
                  <span className="truncate">{targetLabel}</span>
                </span>
                {projName && targetLabel !== projName && (
                  <span className="rounded-[8px] border border-light-outline/30 px-2 py-0.5 font-mono text-[11px] font-semibold text-light-helper dark:border-dark-outline dark:text-dark-helper">
                    {projName}
                  </span>
                )}
              </div>

              {/* Row 3: Clear Description / Comment Body */}
              <p className="text-sm font-medium leading-snug text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {formatInspirationActivityLabel(a.body) ?? (isComment ? `“${a.body}”` : a.body)}
              </p>

              {/* Row 4: Structured Field Change Diff (Field Label: Old -> New) */}
              {a.field_changed && (
                <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-light-outline/40 bg-light-surface-variant px-3 py-2 text-xs dark:border-dark-outline dark:bg-dark-surface-variant">
                  <span className="font-bold text-light-on-surface dark:text-dark-on-surface">
                    {fieldLabel}:
                  </span>
                  <span className="max-w-[260px] truncate rounded-[6px] border border-light-outline/40 bg-light-danger-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-light-on-danger-soft line-through dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft">
                    {a.old_value || '(kosong)'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-light-on-surface dark:text-dark-on-surface" aria-hidden="true" />
                  <span className="max-w-[260px] truncate rounded-[6px] border border-light-outline/40 bg-light-success-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-light-on-success-soft dark:border-dark-outline dark:bg-dark-success-soft dark:text-dark-on-success-soft">
                    {a.new_value || '(kosong)'}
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
            onClick={() => setVisibleCount((n) => n + 20)}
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
      {/* Editorial Admin & Security Control Banner */}
      <PageVisualBanner
        imageSrc="/assets/visuals/docs-vault.webp"
        imageAlt="Visual pusat kendali keamanan Admin Hikmahku Hub"
        tone="vault"
        badge={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0]/45 bg-[#064E3B]/65 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#A7F3D0] backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ADMIN ONLY
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white backdrop-blur-sm">
              {team.filter((m) => m.status === 'ACTIVE').length} anggota aktif
            </span>
          </>
        }
        title="Pusat Kendali Admin &amp; Keamanan"
        subtitle="Kelola daftar anggota, rotasi PIN &amp; passphrase, serta diagnostik sinkronisasi Google Sheets dari satu panel."
        actions={
          <button
            type="button"
            onClick={() => openMemberDrawer()}
            className="nb-press inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full border-2 border-light-outline bg-accent px-5 py-2 text-sm font-bold text-on-accent nb-shadow-sm"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Anggota</span>
          </button>
        }
      />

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
