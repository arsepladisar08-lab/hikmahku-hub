import React, { useRef, useState } from 'react';
import { Lock, Upload, ExternalLink, Trash2, RefreshCw, FileText, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
import { ENUMS } from '../types/contract';

interface PrivateFileUploaderProps {
  entity: 'tasks' | 'documents';
  entityId: string;
  expectedUpdatedAt: string;
  fileId: string;
  fileUrl: string;
  fileName: string;
  canDelete: boolean;
  onRequestDelete: () => void;
  onUploaded: () => void;
}

type UploadState = 'idle' | 'compressing' | 'uploading' | 'error' | 'done';

async function compressImageIfNeeded(file: File): Promise<{ base64: string; mimeType: string; name: string }> {
  if (file.type === 'application/pdf') {
    const base64 = await fileToBase64(file);
    return { base64, mimeType: 'application/pdf', name: file.name };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format gambar tidak dapat dimuat.'));
    el.src = dataUrl;
  });

  const maxDim = 1600;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas kompresi tidak tersedia.');
  ctx.drawImage(img, 0, 0, width, height);

  const targetMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const compressed = canvas.toDataURL(targetMime, 0.82);
  const base64 = compressed.replace(/^data:[^;]+;base64,/, '');
  return { base64, mimeType: targetMime, name: file.name };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^;]+;base64,/, ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}

export const PrivateFileUploader: React.FC<PrivateFileUploaderProps> = ({
  entity,
  entityId,
  expectedUpdatedAt,
  fileId,
  fileUrl,
  fileName,
  canDelete,
  onRequestDelete,
  onUploaded
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [state, setState] = useState<UploadState>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected) return;
    e.target.value = '';

    if (!(ENUMS.ALLOWED_UPLOAD_MIME as readonly string[]).includes(selected.type)) {
      setState('error');
      setErrorMsg('Format tidak didukung. Pilih JPEG, PNG, WebP, atau PDF.');
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setState('error');
      setErrorMsg('Ukuran file melebihi batas maksimal 5 MB.');
      return;
    }

    try {
      setState('compressing');
      setErrorMsg('');
      const prepared = await compressImageIfNeeded(selected);

      setState('uploading');
      const ticketRes = await callGas<{ ticket: string }>('file.ticket', {
        entity,
        entityId
      });
      if (!isEnvelopeOk(ticketRes) || !ticketRes.data?.ticket) {
        setState('error');
        setErrorMsg(ticketRes.message || 'Gagal menerbitkan tiket unggahan.');
        return;
      }

      const action = fileId ? 'file.replace' : 'file.upload';
      const uploadRes = await callGas(action, {
        ticket: ticketRes.data.ticket,
        entity,
        entityId,
        expected_updated_at: expectedUpdatedAt,
        fileName: prepared.name,
        mimeType: prepared.mimeType,
        base64Data: prepared.base64
      });

      // Gate W-09: wajib verifikasi status === 'success' && code === 'OK'
      if (uploadRes.status === 'success' && uploadRes.code === 'OK') {
        setState('done');
        onUploaded();
      } else {
        setState('error');
        setErrorMsg(uploadRes.message || 'Unggahan gagal diverifikasi oleh server.');
      }
    } catch (err) {
      setState('error');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses file lampiran.');
    }
  }

  return (
    <div
      className="rounded-[8px] border p-3.5"
      style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-helper)' }}>
          Lampiran Google Drive
        </span>
        <span
          className="inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11px] font-medium"
          style={{ backgroundColor: 'var(--bg-interactive)', color: 'var(--text-secondary)' }}
        >
          <Lock className="h-3 w-3" aria-hidden="true" />
          Private — Khusus Tim
        </span>
      </div>

      <input
        ref={inputRef}
        id={`file-upload-${entity}-${entityId}`}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={handleFileSelect}
        className="sr-only"
      />

      {fileId && fileUrl ? (
        <div
          className="flex flex-col gap-2.5 rounded-[6px] border p-3 sm:flex-row sm:items-center sm:justify-between"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <FileText className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-solid)' }} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                {fileName || 'Lampiran Tersimpan'}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
                Tersimpan tertutup di folder proyek Google Drive
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium hover:bg-[var(--bg-interactive)]"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Buka di Drive
            </a>
            <button
              type="button"
              disabled={state === 'compressing' || state === 'uploading'}
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium hover:bg-[var(--bg-interactive)]"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Ganti
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={onRequestDelete}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium"
                style={{ borderColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)', backgroundColor: 'var(--danger-soft-bg)' }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </button>
            )}
          </div>
        </div>
      ) : (
        <label
          htmlFor={`file-upload-${entity}-${entityId}`}
          className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center rounded-[6px] border border-dashed px-4 py-3 text-center transition-colors hover:bg-[var(--bg-interactive)]"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Upload className="mb-1 h-4 w-4" style={{ color: 'var(--accent-solid)' }} />
          <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
            Pilih Gambar (kompresi ~1 MB) atau PDF (maks 5 MB)
          </span>
          <span className="text-[11px]" style={{ color: 'var(--text-helper)' }}>
            Otomatis disimpan secara Private di Google Drive
          </span>
        </label>
      )}

      {(state === 'compressing' || state === 'uploading') && (
        <div className="mt-2.5 flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent-solid)' }}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {state === 'compressing' ? 'Memproses & mengompresi berkas...' : 'Mengunggah aman ke Google Drive Private...'}
        </div>
      )}

      {state === 'done' && (
        <div
          role="status"
          className="mt-2.5 flex items-center gap-2 rounded-[6px] px-3 py-1.5 text-xs font-medium"
          style={{ backgroundColor: 'var(--success-soft-bg)', color: 'var(--success-soft-text)' }}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Lampiran terverifikasi tersimpan Private di Google Drive.
        </div>
      )}

      {state === 'error' && errorMsg && (
        <div
          role="alert"
          className="mt-2.5 flex items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-xs font-medium"
          style={{ backgroundColor: 'var(--danger-soft-bg)', color: 'var(--danger-soft-text)' }}
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="shrink-0 underline"
          >
            Coba Lagi
          </button>
        </div>
      )}
    </div>
  );
};
