import React, { useState } from 'react';
import {
  Grid2X2,
  Heart,
  Headphones,
  LayoutDashboard,
  MessageCircle,
  Palette,
  Quote,
  Sparkles,
  Type as TypeIcon,
  Zap
} from 'lucide-react';

type InspoCategory = 'all' | 'quotes' | 'visual' | 'hiburan';
type InspoLayout = 'masonry' | 'grid';

const INITIAL_LIKES: Record<string, number> = {
  card1: 18,
  card2: 24,
  card3: 31,
  card4: 27,
  card5: 19,
  card6: 14
};

export const InspirationBoard: React.FC = () => {
  const [filter, setFilter] = useState<InspoCategory>('all');
  const [layout, setLayout] = useState<InspoLayout>('masonry');
  const [likes, setLikes] = useState<Record<string, number>>(INITIAL_LIKES);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});

  const toggleLike = (id: string) => {
    setLikedIds((prev) => {
      const nextLiked = !prev[id];
      setLikes((l) => ({
        ...l,
        [id]: (l[id] ?? 0) + (nextLiked ? 1 : -1)
      }));
      return { ...prev, [id]: nextLiked };
    });
  };

  const show = (cat: Exclude<InspoCategory, 'all'>) => filter === 'all' || filter === cat;

  const containerClass =
    layout === 'masonry'
      ? 'columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-4'
      : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4';

  const cardBreakClass = layout === 'masonry' ? 'break-inside-avoid' : 'h-full';

  return (
    <section aria-label="Papan Inspirasi dan Quotes Motivasi" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Papan Inspirasi &amp; Quotes
            </h2>
            <span
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold"
              style={{
                backgroundColor: 'var(--accent-solid)',
                color: 'var(--accent-text-on-solid)',
                borderColor: 'var(--border-subtle)'
              }}
            >
              Moodboard Tim
            </span>
          </div>
          <p className="text-xs" style={{ color: 'var(--text-helper)' }}>
            Quotes motivasi, referensi visual, dan hiburan ringan di sela produksi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Category Filter Pills */}
          <div
            role="group"
            aria-label="Filter papan inspirasi"
            className="inline-flex items-center gap-1 rounded-full border-2 p-1"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            {(
              [
                ['all', 'Semua'],
                ['quotes', 'Quotes'],
                ['visual', 'Visual'],
                ['hiburan', 'Hiburan']
              ] as Array<[InspoCategory, string]>
            ).map(([id, label]) => {
              const active = filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className="rounded-full px-3 py-1 text-xs font-extrabold transition-colors"
                  style={
                    active
                      ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Layout Switcher: Masonry vs Feed IG */}
          <div
            role="group"
            aria-label="Mode tampilan papan"
            className="inline-flex items-center gap-1 rounded-full border-2 p-1"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              aria-pressed={layout === 'masonry'}
              onClick={() => setLayout('masonry')}
              title="Tampilan Masonry ala Pinterest"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition-colors"
              style={
                layout === 'masonry'
                  ? {
                      backgroundColor: 'var(--accent-solid)',
                      color: 'var(--accent-text-on-solid)',
                      border: '1px solid var(--border-subtle)'
                    }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Masonry
            </button>
            <button
              type="button"
              aria-pressed={layout === 'grid'}
              onClick={() => setLayout('grid')}
              title="Tampilan Grid ala Instagram"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition-colors"
              style={
                layout === 'grid'
                  ? {
                      backgroundColor: 'var(--accent-solid)',
                      color: 'var(--accent-text-on-solid)',
                      border: '1px solid var(--border-subtle)'
                    }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Grid2X2 className="h-3.5 w-3.5" />
              Feed IG
            </button>
          </div>
        </div>
      </header>

      {/* Masonry / IG Grid Container */}
      <div className={containerClass}>
        {/* Card 1 [quotes]: Tall Editorial Quote (Deep Forest + Dot Grid) */}
        {show('quotes') && (
          <article
            className={`${cardBreakClass} forest-dot-grid flex flex-col justify-between gap-5 rounded-[18px] border-2 p-5 shadow-md`}
            style={{
              backgroundColor: 'var(--forest-solid)',
              borderColor: 'var(--border-subtle)',
              color: '#F4F7F3'
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-[#0E2A1E] bg-[#D4F33D] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0E2A1E]">
                Quotes
              </span>
              <Quote className="h-5 w-5 shrink-0 text-[#D4F33D]" />
            </div>
            <blockquote className="text-lg font-extrabold leading-snug text-white">
              “Detail kecil di setiap frame adalah pembeda antara karya biasa dan karya yang diingat.”
            </blockquote>
            <div className="flex items-center justify-between gap-2 border-t border-white/20 pt-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#0E2A1E] bg-[#D4F33D] text-[10px] font-extrabold text-[#0E2A1E]">
                  AL
                </span>
                <span className="text-xs font-bold text-[#D6E2DC]">Arsep Ladisar</span>
              </div>
              <button
                type="button"
                onClick={() => toggleLike('card1')}
                className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-xs font-bold text-white transition-colors hover:bg-white/20"
              >
                <Heart
                  className={`h-3.5 w-3.5 ${likedIds.card1 ? 'fill-[#D4F33D] text-[#D4F33D]' : 'text-[#D4F33D]'}`}
                />
                <span className="tabular-nums">{likes.card1}</span>
              </button>
            </div>
          </article>
        )}

        {/* Card 2 [visual]: Aisyah Putri — Palet Lab Virtual */}
        {show('visual') && (
          <article
            className={`${cardBreakClass} flex flex-col justify-between gap-4 rounded-[18px] border-2 p-4 shadow-sm`}
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-extrabold"
                  style={{ backgroundColor: '#E9D5FF', borderColor: '#0E2A1E', color: '#0E2A1E' }}
                >
                  AP
                </span>
                <div>
                  <p className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Aisyah Putri
                  </p>
                  <p className="text-[10px]" style={{ color: 'var(--text-helper)' }}>
                    2j lalu
                  </p>
                </div>
              </div>
              <span
                className="rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                style={{ backgroundColor: 'var(--bg-interactive)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Visual
              </span>
            </div>

            <div
              className="rounded-[12px] border-2 p-3"
              style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="mb-2 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                <span className="inline-flex items-center gap-1">
                  <Palette className="h-3.5 w-3.5" />
                  PALET LAB VIRTUAL
                </span>
                <span>4 warna</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { hex: '#0E2A1E', label: 'Forest' },
                  { hex: '#D4F33D', label: 'Lime' },
                  { hex: '#38BDF8', label: 'Cyan' },
                  { hex: '#F4F7F3', label: 'Sage' }
                ].map((sw) => (
                  <div key={sw.hex} className="space-y-1 text-center">
                    <div
                      className="h-10 rounded-md border"
                      style={{ backgroundColor: sw.hex, borderColor: 'var(--border-subtle)' }}
                    />
                    <span className="block font-mono text-[9px] font-bold" style={{ color: 'var(--text-helper)' }}>
                      {sw.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Referensi palet warna kontras tinggi untuk modul praktikum Biologi &amp; Kimia.
            </p>

            <div className="flex items-center justify-between border-t pt-2.5 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => toggleLike('card2')}
                className="inline-flex items-center gap-1 font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                <Heart className={`h-3.5 w-3.5 ${likedIds.card2 ? 'fill-rose-500 text-rose-500' : ''}`} />
                <span className="tabular-nums">{likes.card2}</span>
              </button>
              <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-helper)' }}>
                <MessageCircle className="h-3.5 w-3.5" />5
              </span>
            </div>
          </article>
        )}

        {/* Card 3 [quotes]: Acid-Lime Motivasi Card */}
        {show('quotes') && (
          <article
            className={`${cardBreakClass} flex flex-col justify-between gap-4 rounded-[18px] border-2 p-5 shadow-md`}
            style={{
              backgroundColor: 'var(--accent-solid)',
              borderColor: '#0E2A1E',
              color: '#0E2A1E'
            }}
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#0E2A1E] px-2.5 py-0.5 text-[10px] font-extrabold text-[#D4F33D]">
                Motivasi
              </span>
              <Sparkles className="h-4 w-4 text-[#0E2A1E]" />
            </div>
            <blockquote className="text-base font-extrabold leading-snug text-[#0E2A1E]">
              “Selesai lebih baik daripada sempurna yang tertunda. Iterasi selalu bisa menyempurnakan.”
            </blockquote>
            <div className="flex items-center justify-between border-t border-[#0E2A1E]/20 pt-3 text-xs font-bold">
              <span>Catatan Sprint #14</span>
              <button
                type="button"
                onClick={() => toggleLike('card3')}
                className="inline-flex items-center gap-1 rounded-full bg-[#0E2A1E] px-2.5 py-0.5 text-[11px] font-extrabold text-[#D4F33D]"
              >
                <Heart className={`h-3 w-3 ${likedIds.card3 ? 'fill-[#D4F33D]' : ''}`} />
                <span className="tabular-nums">{likes.card3}</span>
              </button>
            </div>
          </article>
        )}

        {/* Card 4 [hiburan]: Septian #StudioLife Status Render 99% */}
        {show('hiburan') && (
          <article
            className={`${cardBreakClass} dot-grid-bg flex flex-col justify-between gap-3.5 rounded-[18px] border-2 p-4 shadow-sm`}
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold"
                style={{ backgroundColor: 'var(--warning-soft-bg)', borderColor: 'var(--warning-solid)', color: 'var(--warning-soft-text)' }}
              >
                Hiburan
              </span>
              <span className="font-mono text-[11px] font-bold" style={{ color: 'var(--text-helper)' }}>
                #StudioLife
              </span>
            </div>

            <div
              className="rounded-[12px] border-2 p-3"
              style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
            >
              <p className="font-mono text-xs font-extrabold" style={{ color: 'var(--danger-soft-text)' }}>
                Status Render: 99%...
              </p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                <div className="h-full w-[99%] rounded-full" style={{ backgroundColor: 'var(--accent-solid)' }} />
              </div>
              <p className="mt-2.5 text-xs font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                Lalu tiba-tiba ada revisi ukuran font dari tim review.
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-helper)' }}>
                Septian • 1j lalu
              </span>
              <button
                type="button"
                onClick={() => toggleLike('card4')}
                className="nb-chip-toggle inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold"
                style={
                  likedIds.card4
                    ? { backgroundColor: 'var(--forest-solid)', color: '#D4F33D', borderColor: 'var(--border-subtle)' }
                    : { backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }
                }
              >
                Relate <span className="tabular-nums">{likes.card4}</span>
              </button>
            </div>
          </article>
        )}

        {/* Card 5 [visual]: Shafar — 12 FPS • EASE OUT */}
        {show('visual') && (
          <article
            className={`${cardBreakClass} flex flex-col justify-between gap-3.5 rounded-[18px] border-2 p-4 shadow-sm`}
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-extrabold"
                  style={{ backgroundColor: '#BAE6FD', borderColor: '#0E2A1E', color: '#0E2A1E' }}
                >
                  SH
                </span>
                <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Shafar
                </span>
              </div>
              <span className="font-mono text-[10px] font-bold" style={{ color: 'var(--text-helper)' }}>
                1/3
              </span>
            </div>

            <div
              className="flex flex-col items-start justify-between gap-3 rounded-[12px] border-2 p-3.5"
              style={{ backgroundColor: 'var(--forest-solid)', borderColor: 'var(--border-subtle)', color: '#F4F7F3' }}
            >
              <span className="inline-flex items-center gap-1 rounded-full bg-[#D4F33D] px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#0E2A1E]">
                <Zap className="h-3 w-3" />
                12 FPS • EASE OUT
              </span>
              <p className="text-sm font-extrabold leading-snug text-white">
                Trik Snappy Transition untuk Video Edukasi
              </p>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-helper)' }}>
                Motion Tips
              </span>
              <button
                type="button"
                onClick={() => toggleLike('card5')}
                className="inline-flex items-center gap-1 text-xs font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                <Heart className={`h-3.5 w-3.5 ${likedIds.card5 ? 'fill-rose-500 text-rose-500' : ''}`} />
                <span className="tabular-nums">{likes.card5}</span>
              </button>
            </div>
          </article>
        )}

        {/* Card 6 [quotes]: Zuhri — Istirahat 10 Menit */}
        {show('quotes') && (
          <article
            className={`${cardBreakClass} flex flex-col justify-between gap-4 rounded-[18px] border-2 p-4 shadow-sm`}
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <span
                className="rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold"
                style={{ backgroundColor: 'var(--accent-soft-bg)', borderColor: 'var(--border-subtle)', color: 'var(--accent-soft-text)' }}
              >
                Quotes
              </span>
              <Quote className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            </div>
            <blockquote className="text-sm font-extrabold leading-relaxed" style={{ color: 'var(--text-primary)' }}>
              “Istirahat 10 menit menyelamatkan 2 jam revisi yang tidak perlu.”
            </blockquote>
            <div className="flex items-center justify-between border-t pt-2.5 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
                — Zuhri
              </span>
              <button
                type="button"
                onClick={() => toggleLike('card6')}
                className="inline-flex items-center gap-1 font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                <Heart className={`h-3.5 w-3.5 ${likedIds.card6 ? 'fill-rose-500 text-rose-500' : ''}`} />
                <span className="tabular-nums">{likes.card6}</span>
              </button>
            </div>
          </article>
        )}

        {/* Card 7 [visual]: fadhilah ramadhana — Tipografi Aa Bb */}
        {show('visual') && (
          <article
            className={`${cardBreakClass} flex flex-col justify-between gap-3 rounded-[18px] border-2 p-4 shadow-sm`}
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <span
                className="rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                style={{ backgroundColor: 'var(--bg-interactive)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Visual
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold" style={{ color: 'var(--text-helper)' }}>
                <TypeIcon className="h-3.5 w-3.5" />
                Tipografi
              </span>
            </div>
            <div
              className="rounded-[12px] border-2 p-4 text-center"
              style={{ backgroundColor: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}
            >
              <p className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Aa Bb
              </p>
              <p className="mt-1 font-mono text-[11px] font-bold" style={{ color: 'var(--accent-text)' }}>
                Space Grotesk + Jakarta Sans
              </p>
            </div>
            <p className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
              fadhilah ramadhana
            </p>
          </article>
        )}

        {/* Card 8 [hiburan]: Lo-Fi Fokus Sore */}
        {show('hiburan') && (
          <article
            className={`${cardBreakClass} flex flex-col justify-between gap-3 rounded-[18px] border-2 p-4 shadow-sm`}
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <span
                className="rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                style={{ backgroundColor: 'var(--success-soft-bg)', borderColor: 'var(--success-solid)', color: 'var(--success-soft-text)' }}
              >
                Hiburan
              </span>
              <Headphones className="h-4 w-4" style={{ color: 'var(--accent-text)' }} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Lo-Fi Fokus Sore
              </p>
              <p className="font-mono text-[11px]" style={{ color: 'var(--text-helper)' }}>
                Ambient &amp; Synth • 42:18
              </p>
            </div>
            <div className="flex items-end gap-1 pt-1" aria-hidden="true">
              {[45, 80, 55, 95, 65, 85, 50, 75].map((h, i) => (
                <span
                  key={i}
                  className="nb-wave-bar h-5 flex-1 rounded-full"
                  style={{
                    backgroundColor: i % 2 === 0 ? 'var(--accent-solid)' : 'var(--border-subtle)',
                    height: `${Math.round((h / 100) * 24)}px`,
                    animationDelay: `${i * 0.15}s`
                  }}
                />
              ))}
            </div>
          </article>
        )}
      </div>
    </section>
  );
};
