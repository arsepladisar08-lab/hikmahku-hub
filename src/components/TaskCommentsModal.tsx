import React, { useEffect, useState } from 'react';
import { Loader2, MessageSquare, Send, X } from 'lucide-react';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
import { formatDateOnly } from '../lib/notionFormulas';
import type { ActivityCommentRecord, TaskRecord, ToastItem } from '../types/contract';

interface TaskCommentsModalProps {
  task: TaskRecord | null;
  events: ActivityCommentRecord[];
  onClose: () => void;
  onRefreshAll: () => Promise<void>;
  onNotify: (toast: Omit<ToastItem, 'id'>) => void;
}

export const TaskCommentsModal: React.FC<TaskCommentsModalProps> = ({
  task,
  events,
  onClose,
  onRefreshAll,
  onNotify
}) => {
  const [commentText, setCommentText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!task) return;
    setCommentText('');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [task, onClose]);

  if (!task) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!task || !commentText.trim()) return;
    setSaving(true);
    const res = await callGas('comments.create', {
      entity_type: 'TASKS',
      entity_id: task.id,
      project_id: task.project_id,
      body: commentText.trim()
    });
    setSaving(false);
    if (isEnvelopeOk(res)) {
      setCommentText('');
      onNotify({ variant: 'success', title: 'Komentar terkirim' });
      await onRefreshAll();
    } else {
      onNotify({ variant: 'error', title: 'Gagal mengirim komentar', description: res.message });
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-comments-modal-title"
        className="flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-[20px] border-2 border-light-outline bg-light-surface nb-shadow-lg dark:border-dark-outline dark:bg-dark-surface"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-light-outline bg-light-surface-variant px-4 py-3.5 dark:border-dark-outline dark:bg-dark-surface-variant sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border-2 border-light-outline bg-light-primary text-accent dark:border-dark-outline dark:bg-dark-forest">
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2
                id="task-comments-modal-title"
                className="font-display truncate text-base font-bold text-light-on-surface dark:text-dark-on-surface"
              >
                Komentar Tugas ({events.length})
              </h2>
            </div>
            <p className="mt-1 truncate text-xs font-semibold text-light-helper dark:text-dark-helper">
              {task.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal komentar"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface text-light-on-surface transition-transform hover:-translate-y-0.5 dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body: Composer + Timeline */}
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-5">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              aria-label="Tulis komentar tugas"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Tulis catatan atau komentar untuk tim..."
              className="min-h-[42px] flex-1 rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-xs font-medium text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
            />
            <button
              type="submit"
              disabled={saving || !commentText.trim()}
              className="nb-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-4 text-xs font-bold text-on-accent nb-shadow-sm disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>Kirim</span>
            </button>
          </form>

          {events.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-light-outline/40 bg-light-surface-variant/60 p-6 text-center dark:border-dark-outline dark:bg-dark-surface-variant/50">
              <MessageSquare className="mx-auto mb-2 h-6 w-6 text-light-helper dark:text-dark-helper" aria-hidden="true" />
              <p className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                Belum ada komentar pada tugas ini
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-light-helper dark:text-dark-helper">
                Mulai diskusi atau catat progres revisi langsung dari sini.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {events.map((ev) => (
                <article
                  key={ev.id}
                  className="rounded-[14px] border-2 border-light-outline bg-light-surface-variant p-3 text-xs dark:border-dark-outline dark:bg-dark-surface-variant"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-light-on-surface dark:text-dark-on-surface">
                      {ev.actor_name || ev.actor_email}
                    </span>
                    <span className="tabular-nums font-mono text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                      {formatDateOnly(ev.created_at)}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-light-on-surface/90 dark:text-dark-on-surface/90">
                    {ev.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
