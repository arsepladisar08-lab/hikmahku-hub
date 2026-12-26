import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Layers,
  LayoutGrid,
  Heart,
  Image as ImageIcon,
  Loader2,
  Plus,
  Quote,
  Radio,
  Send,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
import { useSwipeDrag } from '../hooks/useSwipeGesture';
import {
  CURATED_INSPIRATION_SEEDS,
  deriveInspirationBoard,
  encodeInspoDelete,
  encodeInspoPost,
  encodeInspoReact,
  INSPO_BROADCAST_CHANNEL,
  INSPO_ENTITY_ID,
  type DerivedInspirationItem,
  type InspirationCategory,
  type InspirationTone,
  type ParsedInspoEvent
} from '../lib/inspirationStore';
import type { ActivityCommentRecord, SessionUser, ToastItem } from '../types/contract';

interface InspirationBoardProps {
  user?: SessionUser | null;
  activity?: ActivityCommentRecord[];
  defaultProjectId?: string;
  onRefreshActivity?: () => Promise<void>;
  onNotify?: (toast: Omit<ToastItem, 'id'>) => void;
}

const TONE_OPTIONS: Array<{ id: InspirationTone; label: string; previewClass: string }> = [
  { id: 'lime', label: 'Lime', previewClass: 'bg-accent text-on-accent' },
  { id: 'forest', label: 'Forest', previewClass: 'bg-light-primary text-white dark:bg-dark-forest' },
  { id: 'cream', label: 'Krem', previewClass: 'bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface' },
  { id: 'lavender', label: 'Lavender', previewClass: 'bg-chip-dokumen text-[#0E2A1E]' },
  { id: 'sky', label: 'Biru Muda', previewClass: 'bg-chip-tracker text-[#0E2A1E]' }
];

function getCardToneClasses(tone: InspirationTone): {
  card: string;
  badge: string;
  body: string;
  meta: string;
} {
  switch (tone) {
    case 'forest':
      return {
        card: 'bg-light-primary text-white dark:bg-dark-forest',
        badge: 'border-white/25 bg-white/10 text-accent',
        body: 'text-[#EAF3EE]',
        meta: 'text-[#C6DBD0]'
      };
    case 'lime':
      return {
        card: 'bg-accent text-on-accent',
        badge: 'border-light-outline bg-white text-[#0E2A1E]',
        body: 'text-[#123325]',
        meta: 'text-[#1F4A38]'
      };
    case 'lavender':
      return {
        card: 'bg-chip-dokumen text-[#0E2A1E]',
        badge: 'border-light-outline bg-white/80 text-[#0E2A1E]',
        body: 'text-[#1F3A2F]',
        meta: 'text-[#315446]'
      };
    case 'sky':
      return {
        card: 'bg-chip-tracker text-[#0E2A1E]',
        badge: 'border-light-outline bg-white/80 text-[#0E2A1E]',
        body: 'text-[#1A352A]',
        meta: 'text-[#2D4F41]'
      };
    default:
      return {
        card: 'bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface',
        badge: 'border-light-outline bg-light-surface-variant text-light-on-surface dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface',
        body: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
        meta: 'text-light-helper dark:text-dark-helper'
      };
  }
}

function getInitials(name: string): string {
  const parts = String(name || 'T').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'T';
}

export const InspirationBoard: React.FC<InspirationBoardProps> = ({
  user,
  activity = [],
  defaultProjectId,
  onRefreshActivity,
  onNotify
}) => {
  const [filter, setFilter] = useState<'Semua' | InspirationCategory>('Semua');
  const [boardMode, setBoardMode] = useState<'grid' | 'deck'>('grid');
  const [deckIdx, setDeckIdx] = useState(0);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [optimisticEvents, setOptimisticEvents] = useState<ParsedInspoEvent[]>([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [livePulseText, setLivePulseText] = useState<string>('');

  // Composer form fields
  const [newCategory, setNewCategory] = useState<InspirationCategory>('Quotes');
  const [newTone, setNewTone] = useState<InspirationTone>('lime');
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');

  const channelRef = useRef<BroadcastChannel | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const flashPulse = useCallback((msg: string) => {
    setLivePulseText(msg);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setLivePulseText(''), 3600);
  }, []);

  // Real-time cross-tab synchronization via BroadcastChannel
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(INSPO_BROADCAST_CHANNEL);
    channelRef.current = ch;
    ch.onmessage = (event: MessageEvent<{ event?: ParsedInspoEvent; label?: string }>) => {
      if (event.data?.event) {
        setOptimisticEvents((prev) => [...prev, event.data.event!]);
        if (event.data.label) flashPulse(event.data.label);
      }
    };
    return () => {
      ch.close();
      channelRef.current = null;
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, [flashPulse]);

  // Background live polling every 15s while Beranda is visible so team interactions feel real-time
  useEffect(() => {
    if (!onRefreshActivity) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void onRefreshActivity();
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [onRefreshActivity]);

  const currentUserEmail = user?.email || 'tamu@hikmahku.internal';
  const currentUserName = user?.full_name || 'Rekan Tim';

  const snapshot = useMemo(
    () =>
      deriveInspirationBoard({
        curatedSeeds: CURATED_INSPIRATION_SEEDS,
        activityRecords: activity,
        optimisticEvents,
        currentUserEmail,
        currentUserRole: user?.role
      }),
    [activity, optimisticEvents, currentUserEmail, user?.role]
  );

  const visibleItems = useMemo(() => {
    if (filter === 'Semua') return snapshot.items;
    return snapshot.items.filter((item) => item.category === filter);
  }, [snapshot.items, filter]);

  const safeDeckIdx = visibleItems.length > 0 ? deckIdx % visibleItems.length : 0;
  const activeDeckItem = visibleItems[safeDeckIdx] || null;

  const { state: deckSwipe, bind: deckSwipeBind } = useSwipeDrag({
    axis: 'x',
    threshold: 68,
    velocityThreshold: 0.42,
    maxOffset: 220,
    disabled: boardMode !== 'deck' || visibleItems.length <= 1,
    onSwipeLeft: () => setDeckIdx((i) => (i + 1) % Math.max(1, visibleItems.length)),
    onSwipeRight: () => {
      if (activeDeckItem && !activeDeckItem.likedByMe) {
        void handleToggleLike(activeDeckItem);
      }
      setDeckIdx((i) => (i + 1) % Math.max(1, visibleItems.length));
    }
  });

  const emitLiveEvent = useCallback((ev: ParsedInspoEvent, label: string) => {
    setOptimisticEvents((prev) => [...prev, ev]);
    try {
      channelRef.current?.postMessage({ event: ev, label });
    } catch {
      // Ignore broadcast channel errors
    }
  }, []);

  async function handleAddInspiration(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    const body = newBody.trim();
    if (!title || !body) return;

    setSubmitting(true);
    const createdAt = new Date().toISOString();
    const payload = {
      id: `inspo-${Date.now().toString(36)}-${Math.floor(Math.random() * 9999).toString(36)}`,
      category: newCategory,
      title,
      body,
      subtitle: newSubtitle.trim() || `Dibagikan oleh ${currentUserName}`,
      badge:
        newCategory === 'Quotes'
          ? 'Quote Rekan'
          : newCategory === 'Visual'
            ? 'Inspirasi Visual'
            : 'Mood Booster',
      tone: newTone,
      author_name: currentUserName,
      author_email: currentUserEmail.toLowerCase(),
      created_at: createdAt
    };

    const optEvent: ParsedInspoEvent = {
      kind: 'post',
      created_at: createdAt,
      payload
    };

    emitLiveEvent(optEvent, `${currentUserName} baru saja menambahkan ${newCategory}`);
    setComposerOpen(false);
    setNewTitle('');
    setNewBody('');
    setNewSubtitle('');
    setFilter('Semua');

    const res = await callGas('comments.create', {
      entity_type: 'PROJECTS',
      entity_id: INSPO_ENTITY_ID,
      project_id: defaultProjectId || 'PRJ-INSPO',
      body: encodeInspoPost(payload)
    });
    setSubmitting(false);

    if (isEnvelopeOk(res)) {
      onNotify?.({ variant: 'success', title: 'Kartu inspirasi berhasil meramaikan papan!' });
      if (onRefreshActivity) void onRefreshActivity();
    } else {
      onNotify?.({
        variant: 'info',
        title: 'Inspirasi tampil di sesi lokal',
        description: res.message
      });
    }
  }

  async function handleToggleLike(item: DerivedInspirationItem) {
    const nextAction: 'add' | 'remove' = item.likedByMe ? 'remove' : 'add';
    const createdAt = new Date().toISOString();
    const payload = {
      target_id: item.id,
      action: nextAction,
      reactor_email: currentUserEmail.toLowerCase(),
      reactor_name: currentUserName
    };

    const optEvent: ParsedInspoEvent = {
      kind: 'react',
      created_at: createdAt,
      payload
    };

    emitLiveEvent(
      optEvent,
      nextAction === 'add'
        ? `${currentUserName} menyukai "${item.title}"`
        : `${currentUserName} membatalkan dukungan`
    );

    const res = await callGas('comments.create', {
      entity_type: 'PROJECTS',
      entity_id: INSPO_ENTITY_ID,
      project_id: defaultProjectId || 'PRJ-INSPO',
      body: encodeInspoReact(payload)
    });
    if (isEnvelopeOk(res) && onRefreshActivity) {
      void onRefreshActivity();
    }
  }

  async function handleConfirmDelete(item: DerivedInspirationItem) {
    const createdAt = new Date().toISOString();
    const payload = { target_id: item.id };
    const optEvent: ParsedInspoEvent = {
      kind: 'delete',
      created_at: createdAt,
      payload,
      actor_email: currentUserEmail.toLowerCase()
    };

    setConfirmDeleteId(null);
    emitLiveEvent(optEvent, `${currentUserName} menarik kartu "${item.title}"`);

    const res = await callGas('comments.create', {
      entity_type: 'PROJECTS',
      entity_id: INSPO_ENTITY_ID,
      project_id: defaultProjectId || 'PRJ-INSPO',
      body: encodeInspoDelete(payload)
    });

    if (isEnvelopeOk(res)) {
      onNotify?.({ variant: 'success', title: 'Kartu berhasil ditarik dari papan inspirasi' });
      if (onRefreshActivity) void onRefreshActivity();
    }
  }

  const categoryIcon = (cat: InspirationCategory) => {
    if (cat === 'Quotes') return <Quote className="h-3.5 w-3.5" aria-hidden="true" />;
    if (cat === 'Visual') return <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />;
    return <Coffee className="h-3.5 w-3.5" aria-hidden="true" />;
  };

  return (
    <section
      data-tour="inspiration-board"
      aria-label="Papan Inspirasi dan Quotes Interaktif Tim"
      className="flex flex-col gap-4 rounded-[20px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-md dark:border-dark-outline dark:bg-dark-surface sm:p-5"
    >
      {/* Header Row */}
      {/* Editorial Moodboard Visual Strip */}
      <div className="relative -mx-5 -mt-5 mb-1 overflow-hidden border-b-2 border-light-outline dark:border-dark-outline">
        <img
          src="/assets/visuals/moodboard-creative.webp"
          alt="Moodboard visual dan warna inspirasi tim Hikmahku Hub"
          className="h-24 w-full object-cover object-center sm:h-28"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#2A1B45]/88 via-[#2A1B45]/50 to-transparent"
        />
        <div className="absolute inset-0 flex items-center justify-between px-5">
          <div className="flex flex-col gap-1">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
              Creative Moodboard &amp; Ide Konten
            </span>
            <p className="text-xs font-semibold text-white/90 sm:text-sm">
              Kumpulkan referensi visual, quotes, dan ide segar sebelum naik ke produksi.
            </p>
          </div>
          <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
            <span className="h-4 w-4 rounded-full border border-white/70 bg-[#D4F33D]" />
            <span className="h-4 w-4 rounded-full border border-white/70 bg-[#F9A8D4]" />
            <span className="h-4 w-4 rounded-full border border-white/70 bg-[#FDE68A]" />
            <span className="h-4 w-4 rounded-full border border-white/70 bg-[#BAE6FD]" />
            <span className="h-4 w-4 rounded-full border border-white/70 bg-[#E9D5FF]" />
          </div>
        </div>
      </div>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border-2 border-light-outline bg-accent text-on-accent nb-shadow-sm">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="font-display text-lg font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Papan Inspirasi &amp; Quotes
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />
              Live
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-light-helper dark:text-dark-helper">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {snapshot.participants.length > 0
                ? `${snapshot.participants.length} rekan ikut meramaikan`
                : 'Jadilah yang pertama ikut meramaikan hari ini'}
            </span>
            {snapshot.participants.length > 0 && (
              <div className="flex -space-x-1.5" aria-hidden="true">
                {snapshot.participants.slice(0, 5).map((p) => (
                  <span
                    key={p.email}
                    title={p.name}
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-light-outline bg-light-accent-soft font-mono text-[9px] font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-forest dark:text-accent"
                  >
                    {getInitials(p.name)}
                  </span>
                ))}
              </div>
            )}
            {livePulseText && (
              <span className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-light-accent-soft px-2 py-0.5 text-[11px] font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-accent-soft dark:text-accent">
                <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                {livePulseText}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Category Filter Chips */}
          <div
            role="tablist"
            aria-label="Filter kategori Papan Inspirasi"
            className="inline-flex flex-wrap items-center gap-1 rounded-full border-2 border-light-outline bg-light-surface-variant p-1 dark:border-dark-outline dark:bg-dark-surface-variant"
          >
            {(['Semua', 'Quotes', 'Visual', 'Hiburan'] as const).map((tab) => {
              const active = filter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-light-primary text-accent dark:bg-dark-forest'
                      : 'text-light-on-surface-variant hover:text-light-on-surface dark:text-dark-on-surface-variant'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          {visibleItems.length > 1 && (
            <div
              role="group"
              aria-label="Mode tampilan Papan Inspirasi"
              className="inline-flex items-center gap-0.5 rounded-full border-2 border-light-outline bg-light-surface-variant p-0.5 dark:border-dark-outline dark:bg-dark-surface-variant"
            >
              <button
                type="button"
                aria-pressed={boardMode === 'deck'}
                onClick={() => setBoardMode('deck')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  boardMode === 'deck'
                    ? 'bg-light-primary text-accent dark:bg-dark-forest'
                    : 'text-light-helper dark:text-dark-helper'
                }`}
              >
                <Layers className="h-3 w-3" aria-hidden="true" />
                <span>Tumpukan</span>
              </button>
              <button
                type="button"
                aria-pressed={boardMode === 'grid'}
                onClick={() => setBoardMode('grid')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  boardMode === 'grid'
                    ? 'bg-light-primary text-accent dark:bg-dark-forest'
                    : 'text-light-helper dark:text-dark-helper'
                }`}
              >
                <LayoutGrid className="h-3 w-3" aria-hidden="true" />
                <span>Grid</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="nb-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-4 py-1.5 text-xs font-bold text-on-accent nb-shadow-sm"
          >
            {composerOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{composerOpen ? 'Tutup Form' : 'Ikut Meramaikan'}</span>
          </button>
        </div>
      </header>

      {/* Inline Real-Time Composer */}
      {composerOpen && (
        <form
          onSubmit={handleAddInspiration}
          className="flex flex-col gap-3 rounded-[16px] border-2 border-light-outline bg-light-surface-variant p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface-variant"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                Bagikan Quote, Catatan Visual, atau Mood Booster
              </h3>
              <p className="text-[11px] font-medium text-light-helper dark:text-dark-helper">
                Langsung tampil ke papan tim &amp; bisa kamu tarik kembali kapan saja.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['Quotes', 'Visual', 'Hiburan'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewCategory(cat)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${
                    newCategory === cat
                      ? 'border-light-outline bg-light-primary text-accent dark:border-dark-outline dark:bg-dark-forest'
                      : 'border-light-outline/60 bg-light-surface text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface'
                  }`}
                >
                  {categoryIcon(cat)}
                  <span>{cat}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="inspo-title" className="text-xs font-bold">
                Judul Singkat
              </label>
              <input
                id="inspo-title"
                required
                maxLength={90}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Contoh: Semangat Kejar Tayang Pekan Ini!"
                className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-sm font-semibold text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="inspo-subtitle" className="text-xs font-bold">
                Tag / Sumber Singkat (Opsional)
              </label>
              <input
                id="inspo-subtitle"
                maxLength={70}
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                placeholder="Contoh: Studio Break • Divisi Animasi"
                className="min-h-[40px] rounded-[12px] border-2 border-light-outline bg-light-surface px-3 text-sm font-medium text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="inspo-body" className="text-xs font-bold">
              Isi Kutipan / Pesan Inspirasi
            </label>
            <textarea
              id="inspo-body"
              required
              rows={2}
              maxLength={280}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Tulis kalimat penyemangat, tips visual singkat, atau candaan sehat untuk rekan satu tim..."
              className="w-full rounded-[12px] border-2 border-light-outline bg-light-surface p-3 text-sm font-medium text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-light-helper dark:text-dark-helper">Warna Kartu:</span>
              {TONE_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setNewTone(t.id)}
                  aria-pressed={newTone === t.id}
                  className={`rounded-full border-2 px-2.5 py-0.5 text-[11px] font-bold transition-transform ${t.previewClass} ${
                    newTone === t.id
                      ? 'scale-105 border-light-outline ring-2 ring-light-outline/40 dark:border-white'
                      : 'border-light-outline/50 opacity-75 hover:opacity-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="min-h-[38px] rounded-full border-2 border-light-outline bg-light-surface px-4 text-xs font-bold text-light-on-surface dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting || !newTitle.trim() || !newBody.trim()}
                className="nb-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-light-primary px-4 text-xs font-bold text-accent nb-shadow-sm disabled:opacity-50 dark:bg-dark-forest"
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                <span>Kirim ke Papan</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Cards Grid */}
      {visibleItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[16px] border-2 border-dashed border-light-outline py-10 text-center dark:border-dark-outline">
          <Sparkles className="h-6 w-6 text-light-helper dark:text-dark-helper" />
          <p className="text-sm font-semibold text-light-helper dark:text-dark-helper">
            Belum ada kartu pada kategori &ldquo;{filter}&rdquo;. Klik &ldquo;Ikut Meramaikan&rdquo; untuk menambahkan!
          </p>
        </div>
      ) : boardMode === 'deck' && visibleItems.length > 0 ? (
        (() => {
          const visibleCount = Math.min(3, visibleItems.length);
          const layers = Array.from({ length: visibleCount }, (_, offset) => ({
            item: visibleItems[(safeDeckIdx + offset) % visibleItems.length],
            offset
          })).reverse();

          return (
            <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
              <div className="relative min-h-[210px] pb-7 pt-1">
                {layers.map(({ item, offset }) => {
                  const isFront = offset === 0;
                  const toneStyles = getCardToneClasses(item.tone);
                  const isSaved = Boolean(savedIds[item.id]);
                  const dragProg = deckSwipe.isDragging ? deckSwipe.progress : 0;
                  const yShift = isFront ? 0 : Math.max(0, offset * 13 - dragProg * 8);
                  const scale = isFront ? 1 : Math.min(1, 1 - offset * 0.04 + dragProg * 0.03);
                  const frontTx = isFront && deckSwipe.isDragging ? deckSwipe.offset : 0;
                  const frontRot = isFront && deckSwipe.isDragging ? deckSwipe.offset * 0.038 : 0;

                  return (
                    <article
                      key={item.id}
                      {...(isFront ? deckSwipeBind : {})}
                      style={{
                        touchAction: isFront ? 'pan-y' : undefined,
                        transform: isFront
                          ? `translate3d(${frontTx}px, 0, 0) rotate(${frontRot}deg)`
                          : `translate3d(0, ${yShift}px, 0) scale(${scale})`,
                        transition: isFront && deckSwipe.isDragging ? 'none' : undefined,
                        zIndex: visibleCount - offset,
                        opacity: isFront ? 1 : offset === 1 ? 0.9 + dragProg * 0.1 : 0.78 + dragProg * 0.12
                      }}
                      className={`nb-peek-card flex w-full select-none flex-col justify-between gap-3 rounded-[18px] border-2 border-light-outline p-5 dark:border-dark-outline ${toneStyles.card} ${
                        isFront
                          ? 'relative cursor-grab nb-shadow-md active:cursor-grabbing'
                          : 'pointer-events-none absolute inset-x-0 top-1 nb-shadow-sm'
                      }`}
                    >
                      {isFront && deckSwipe.isDragging && deckSwipe.direction && (
                        <span
                          className={`pointer-events-none absolute right-4 top-3 z-10 rounded-full border-2 border-light-outline px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wide nb-shadow-sm ${
                            deckSwipe.direction === 'right'
                              ? 'bg-rose-500 text-white'
                              : 'bg-light-primary text-accent'
                          }`}
                        >
                          {deckSwipe.direction === 'right' ? 'Suka ❤️ →' : '← Berikutnya'}
                        </span>
                      )}

                      <div className="flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${toneStyles.badge}`}>
                            {categoryIcon(item.category)}
                            <span>{item.badge}</span>
                          </span>
                          <span className={`font-mono text-[10px] font-bold uppercase ${toneStyles.meta}`}>
                            {item.isUserContributed ? item.author_name : item.category}
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-bold leading-snug">{item.title}</h3>
                        <p className={`text-sm leading-relaxed ${toneStyles.body}`}>{item.body}</p>
                      </div>

                      <footer className="flex items-center justify-between gap-2 border-t border-current/15 pt-3">
                        <span className={`truncate text-[11px] font-semibold ${toneStyles.meta}`}>{item.subtitle}</span>
                        <div className="flex shrink-0 items-center gap-1.5" data-no-swipe="true">
                          <button
                            type="button"
                            onClick={() => void handleToggleLike(item)}
                            className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition-all ${
                              item.likedByMe
                                ? 'border-light-outline bg-rose-500 text-white nb-shadow-sm'
                                : 'border-current/25 bg-white/75 text-[#0E2A1E] hover:bg-white'
                            }`}
                          >
                            <Heart className={`h-3.5 w-3.5 ${item.likedByMe ? 'fill-current' : ''}`} />
                            <span className="tabular-nums font-mono">{item.likesCount}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSavedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                              isSaved
                                ? 'border-light-outline bg-[#0E2A1E] text-accent'
                                : 'border-current/25 bg-white/75 text-[#0E2A1E] hover:bg-white'
                            }`}
                          >
                            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </footer>
                    </article>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="tabular-nums font-mono text-[11px] font-semibold text-light-helper dark:text-dark-helper">
                  Kartu {safeDeckIdx + 1}/{visibleItems.length} • Geser kanan untuk Suka, kiri untuk lanjut
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Kartu inspirasi sebelumnya"
                    onClick={() => setDeckIdx((i) => (i - 1 + visibleItems.length) % visibleItems.length)}
                    className="nb-press flex h-8 w-8 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface text-light-on-surface nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Kartu inspirasi berikutnya"
                    onClick={() => setDeckIdx((i) => (i + 1) % visibleItems.length)}
                    className="nb-press flex h-8 w-8 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface text-light-on-surface nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        <div className="columns-1 gap-3.5 md:columns-2 xl:columns-3">
          {visibleItems.map((item) => {
            const toneStyles = getCardToneClasses(item.tone);
            const isSaved = Boolean(savedIds[item.id]);
            const isConfirmingDelete = confirmDeleteId === item.id;

            return (
              <article
                key={item.id}
                className={`break-inside-avoid mb-3.5 flex flex-col justify-between gap-3 rounded-[16px] border-2 border-light-outline p-4 nb-shadow-sm transition-transform hover:-translate-y-0.5 dark:border-dark-outline ${toneStyles.card}`}
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${toneStyles.badge}`}
                    >
                      {categoryIcon(item.category)}
                      <span>{item.badge}</span>
                    </span>
                    <span className={`font-mono text-[10px] font-bold uppercase ${toneStyles.meta}`}>
                      {item.isUserContributed ? item.author_name : item.category}
                    </span>
                  </div>

                  <h3 className="font-display text-base font-bold leading-snug">{item.title}</h3>
                  <p className={`text-sm leading-relaxed ${toneStyles.body}`}>{item.body}</p>
                </div>

                <footer className="flex flex-col gap-2 border-t border-current/15 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`truncate text-[11px] font-semibold ${toneStyles.meta}`}>
                      {item.subtitle}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleLike(item)}
                        aria-pressed={item.likedByMe}
                        aria-label={
                          item.likedByMe
                            ? `Kurangi dukungan untuk "${item.title}"`
                            : `Tambah dukungan untuk "${item.title}"`
                        }
                        title={
                          item.likedByMe
                            ? 'Klik untuk mengurangi dukunganmu'
                            : 'Klik untuk ikut mendukung / menyemangati'
                        }
                        className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition-all ${
                          item.likedByMe
                            ? 'border-light-outline bg-rose-500 text-white nb-shadow-sm'
                            : 'border-current/25 bg-white/75 text-[#0E2A1E] hover:bg-white'
                        }`}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${item.likedByMe ? 'fill-current' : ''}`}
                          aria-hidden="true"
                        />
                        <span className="tabular-nums font-mono">{item.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSavedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                        aria-pressed={isSaved}
                        aria-label={isSaved ? `Hapus simpanan "${item.title}"` : `Simpan "${item.title}"`}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                          isSaved
                            ? 'border-light-outline bg-[#0E2A1E] text-accent'
                            : 'border-current/25 bg-white/75 text-[#0E2A1E] hover:bg-white'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>

                      {item.canDelete && !isConfirmingDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Tarik kartu "${item.title}" dari papan`}
                          title="Tarik / hapus kartu milikmu"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-current/25 bg-white/75 text-rose-700 transition-colors hover:bg-rose-500 hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isConfirmingDelete && (
                    <div className="flex items-center justify-between gap-2 rounded-[10px] border border-light-outline bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-[#0E2A1E]">
                      <span>Tarik kartu ini dari papan?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleConfirmDelete(item)}
                          className="rounded-full border border-light-outline bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white"
                        >
                          Ya, Tarik
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-full border border-light-outline bg-light-surface-variant px-2.5 py-0.5 text-[11px] font-bold text-[#0E2A1E]"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
