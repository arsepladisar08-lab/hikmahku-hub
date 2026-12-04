import React, { useState } from 'react';
import {
  Bookmark,
  Coffee,
  Film,
  Grid2X2,
  Headphones,
  Heart,
  Laugh,
  LayoutDashboard,
  MessageCircle,
  Pause,
  Play,
  Quote,
  Sparkles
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
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);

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

  const toggleSave = (id: string) => {
    setSavedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const show = (cat: Exclude<InspoCategory, 'all'>) => filter === 'all' || filter === cat;

  const containerClass =
    layout === 'masonry'
      ? 'columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-4'
      : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4';

  const cardBreakClass = layout === 'masonry' ? 'break-inside-avoid' : 'h-full';

  return (
    <section data-tour="inspiration-board" aria-label="Papan Inspirasi dan Quotes Motivasi" className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-lg font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Papan Inspirasi &amp; Quotes
            </h2>
            <span className="rounded-full border border-light-outline bg-accent px-2.5 py-0.5 text-xs font-bold text-on-accent">
              Moodboard Tim
            </span>
          </div>
          <p className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Quotes motivasi, referensi visual, dan hiburan ringan di sela produksi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Category Filter Pills */}
          <div
            role="group"
            aria-label="Filter papan inspirasi"
            className="inline-flex items-center gap-1 rounded-full border-2 border-light-outline bg-light-surface p-1 dark:border-dark-outline dark:bg-dark-surface"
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
                  className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-forest dark:text-accent'
                      : 'text-light-on-surface hover:bg-light-surface-variant dark:text-dark-on-surface dark:hover:bg-dark-surface-variant'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Layout Switcher: Masonry vs Feed IG (Pin | Grid on mobile) */}
          <div
            role="group"
            aria-label="Mode tampilan papan"
            className="inline-flex items-center gap-1 rounded-full border-2 border-light-outline bg-light-surface p-1 dark:border-dark-outline dark:bg-dark-surface"
          >
            <button
              type="button"
              aria-pressed={layout === 'masonry'}
              onClick={() => setLayout('masonry')}
              title="Tampilan Masonry ala Pinterest"
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                layout === 'masonry'
                  ? 'border border-light-outline bg-accent text-on-accent'
                  : 'text-light-on-surface hover:bg-light-surface-variant dark:text-dark-on-surface dark:hover:bg-dark-surface-variant'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sm:hidden">Pin</span>
              <span className="hidden sm:inline">Masonry</span>
            </button>
            <button
              type="button"
              aria-pressed={layout === 'grid'}
              onClick={() => setLayout('grid')}
              title="Tampilan Grid ala Instagram"
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                layout === 'grid'
                  ? 'border border-light-outline bg-accent text-on-accent'
                  : 'text-light-on-surface hover:bg-light-surface-variant dark:text-dark-on-surface dark:hover:bg-dark-surface-variant'
              }`}
            >
              <Grid2X2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sm:hidden">Grid</span>
              <span className="hidden sm:inline">Feed IG</span>
            </button>
          </div>
        </div>
      </header>

      {/* Masonry / IG Grid Container */}
      <div className={containerClass}>
        {/* Pin 1 [quotes]: Tall Editorial Quote (Deep Forest + Dot Grid) */}
        {show('quotes') && (
          <article
            className={`${cardBreakClass} dot-grid-bg flex flex-col justify-between gap-5 rounded-[18px] border-2 border-light-outline bg-light-primary p-5 text-light-on-primary nb-shadow-md dark:border-dark-outline dark:bg-dark-forest`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full border border-light-outline bg-accent px-2.5 py-0.5 text-xs font-bold text-on-accent">
                Quotes
              </span>
              <Quote className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            </div>
            <blockquote className="font-display text-lg font-bold leading-snug text-white">
              “Detail kecil di setiap frame adalah pembeda antara karya biasa dan karya yang diingat.”
            </blockquote>
            <div className="flex items-center justify-between gap-2 border-t border-dark-outline pt-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-light-outline bg-accent font-mono text-xs font-bold text-on-accent">
                  AL
                </span>
                <span className="truncate text-xs font-bold text-dark-on-surface-variant">Arsep Ladisar</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleLike('card1')}
                  aria-label="Suka kutipan Arsep Ladisar"
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 font-mono text-xs font-semibold transition-colors ${
                    likedIds.card1
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-dark-outline bg-dark-surface-variant text-white hover:border-accent'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${likedIds.card1 ? 'fill-current' : ''}`} />
                  <span className="tabular-nums">{likes.card1}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleSave('card1')}
                  aria-label="Simpan kutipan"
                  aria-pressed={Boolean(savedIds.card1)}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                    savedIds.card1
                      ? 'border-light-outline bg-accent text-on-accent'
                      : 'border-dark-outline bg-dark-surface-variant text-white hover:border-accent'
                  }`}
                >
                  <Bookmark className={`h-3.5 w-3.5 ${savedIds.card1 ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>
          </article>
        )}

        {/* Pin 2 [visual]: Aisyah Putri — Palet Lab Virtual */}
        {show('visual') && (
          <article
            className={`${cardBreakClass} flex flex-col overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-light-surface-variant px-4 py-3 dark:border-dark-outline">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-light-outline bg-chip-dokumen font-mono text-xs font-bold text-light-on-surface">
                  AP
                </span>
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                    Aisyah Putri
                  </span>
                  <span className="font-mono text-[11px] text-light-helper dark:text-dark-helper">2j lalu</span>
                </div>
              </div>
              <span className="rounded-full border border-light-outline bg-chip-dokumen px-2 py-0.5 text-xs font-bold text-light-on-surface">
                Visual
              </span>
            </div>

            <div className="bg-light-surface-variant p-3 dark:bg-dark-surface-variant">
              <div className="flex aspect-[4/3] flex-col justify-between rounded-[14px] border-2 border-light-outline bg-light-surface p-3">
                <div className="grid flex-1 grid-cols-4 gap-2">
                  <div className="rounded-[8px] border border-light-outline bg-light-primary" />
                  <div className="rounded-[8px] border border-light-outline bg-accent" />
                  <div className="rounded-[8px] border border-light-outline bg-amber-300" />
                  <div className="rounded-[8px] border border-light-outline bg-teal-400" />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <span className="font-mono text-xs font-bold text-light-on-surface">PALET LAB VIRTUAL</span>
                  <span className="font-mono text-xs text-light-helper">4 warna</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 p-4">
              <p className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Referensi palet warna kontras tinggi untuk modul praktikum Biologi &amp; Kimia.
              </p>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleLike('card2')}
                    aria-label="Suka Palet Lab Virtual"
                    className={`inline-flex items-center gap-1 rounded-full border border-light-outline px-2.5 py-1 font-mono text-xs font-semibold transition-colors dark:border-dark-outline ${
                      likedIds.card2
                        ? 'bg-light-danger-soft text-light-on-danger-soft'
                        : 'bg-light-surface-variant hover:bg-light-accent-soft dark:bg-dark-surface-variant'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${likedIds.card2 ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">{likes.card2}</span>
                  </button>
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-light-helper dark:text-dark-helper">
                    <MessageCircle className="h-3.5 w-3.5" /> 5
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSave('card2')}
                  aria-label="Simpan referensi visual"
                  aria-pressed={Boolean(savedIds.card2)}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full border border-light-outline transition-colors dark:border-dark-outline ${
                    savedIds.card2
                      ? 'bg-accent text-on-accent'
                      : 'bg-light-surface-variant hover:bg-accent hover:text-on-accent dark:bg-dark-surface-variant'
                  }`}
                >
                  <Bookmark className={`h-3.5 w-3.5 ${savedIds.card2 ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>
          </article>
        )}

        {/* Pin 3 [quotes]: Acid-Lime Motivation Card */}
        {show('quotes') && (
          <article
            className={`${cardBreakClass} flex flex-col gap-4 rounded-[18px] border-2 border-light-outline bg-accent p-5 text-on-accent nb-shadow-md`}
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-light-primary px-2.5 py-0.5 text-xs font-bold text-white">
                Motivasi
              </span>
              <Sparkles className="h-4 w-4 text-on-accent" aria-hidden="true" />
            </div>
            <blockquote className="font-display text-base font-bold leading-snug">
              “Selesai lebih baik daripada sempurna yang tertunda. Iterasi selalu bisa menyempurnakan.”
            </blockquote>
            <div className="flex items-center justify-between border-t border-light-outline/25 pt-2">
              <span className="text-xs font-bold">Catatan Sprint #14</span>
              <button
                type="button"
                onClick={() => toggleLike('card3')}
                aria-label="Suka Catatan Sprint #14"
                className={`inline-flex items-center gap-1 rounded-full border border-light-outline px-2.5 py-1 font-mono text-xs font-semibold ${
                  likedIds.card3 ? 'bg-light-primary text-accent' : 'bg-light-surface text-light-on-surface'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${likedIds.card3 ? 'fill-current' : ''}`} />
                <span className="tabular-nums">{likes.card3}</span>
              </button>
            </div>
          </article>
        )}

        {/* Pin 4 [hiburan]: Studio Relate Break (Coffee icon + Status Render 99%) */}
        {show('hiburan') && (
          <article
            className={`${cardBreakClass} flex flex-col gap-3 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface`}
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full border border-light-outline bg-chip-kanban px-2.5 py-0.5 text-xs font-bold text-light-on-surface">
                Hiburan
              </span>
              <span className="font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                #StudioLife
              </span>
            </div>
            <div className="flex flex-col items-center gap-2 rounded-[14px] border border-light-outline bg-light-surface-variant p-4 text-center dark:border-dark-outline dark:bg-dark-surface-variant">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-light-outline bg-light-warning-soft text-light-on-warning-soft">
                <Coffee className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                Status Render: 99%...
              </p>
              <p className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Lalu tiba-tiba ada revisi ukuran font dari tim review.
              </p>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-light-helper dark:text-dark-helper">Septian • 1j lalu</span>
              <button
                type="button"
                onClick={() => toggleLike('card4')}
                className={`inline-flex items-center gap-1.5 rounded-full border border-light-outline px-2.5 py-1 text-xs font-bold transition-colors ${
                  likedIds.card4
                    ? 'bg-light-primary text-accent'
                    : 'bg-light-accent-soft text-light-on-surface'
                }`}
              >
                <Laugh className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Relate</span>
                <span className="tabular-nums font-mono">{likes.card4}</span>
              </button>
            </div>
          </article>
        )}

        {/* Pin 5 [visual]: Shafar — 12 FPS • EASE OUT Carousel Tip */}
        {show('visual') && (
          <article
            className={`${cardBreakClass} flex flex-col overflow-hidden rounded-[18px] border-2 border-light-outline bg-light-surface nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-light-surface-variant px-4 py-3 dark:border-dark-outline">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-light-outline bg-chip-beranda font-mono text-xs font-bold text-light-on-surface">
                  SH
                </span>
                <span className="truncate text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                  Shafar
                </span>
              </div>
              <span className="rounded-full bg-light-primary px-2 py-0.5 font-mono text-xs font-semibold text-white">
                1/3
              </span>
            </div>

            <div className="flex flex-col gap-3 bg-light-primary p-4 text-white dark:bg-dark-forest">
              <div className="flex items-center justify-between text-accent">
                <Film className="h-5 w-5" aria-hidden="true" />
                <span className="font-mono text-xs font-semibold">12 FPS • EASE OUT</span>
              </div>
              <p className="font-display text-base font-bold leading-snug">
                Trik Snappy Transition untuk Video Edukasi
              </p>
              <div className="flex h-10 items-center gap-1.5 rounded-[8px] border border-dark-outline bg-dark-surface-variant px-3">
                <span className="h-2 w-8 rounded-full bg-accent" />
                <span className="h-2 w-12 rounded-full bg-chip-tracker" />
                <span className="h-2 w-6 rounded-full bg-chip-dokumen" />
                <span className="h-2 flex-1 rounded-full bg-dark-outline" />
              </div>
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <button
                type="button"
                onClick={() => toggleLike('card5')}
                aria-label="Suka tips animasi Shafar"
                className={`inline-flex items-center gap-1 rounded-full border border-light-outline px-2.5 py-1 font-mono text-xs font-semibold dark:border-dark-outline ${
                  likedIds.card5
                    ? 'bg-light-danger-soft text-light-on-danger-soft'
                    : 'bg-light-surface-variant dark:bg-dark-surface-variant'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${likedIds.card5 ? 'fill-current' : ''}`} />
                <span className="tabular-nums">{likes.card5}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleSave('card5')}
                aria-label="Simpan tips animasi"
                aria-pressed={Boolean(savedIds.card5)}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full border border-light-outline transition-colors dark:border-dark-outline ${
                  savedIds.card5
                    ? 'bg-accent text-on-accent'
                    : 'bg-light-surface-variant hover:bg-accent hover:text-on-accent dark:bg-dark-surface-variant'
                }`}
              >
                <Bookmark className={`h-3.5 w-3.5 ${savedIds.card5 ? 'fill-current' : ''}`} />
              </button>
            </div>
          </article>
        )}

        {/* Pin 6 [quotes]: Zuhri — Compact Quote Pin with 6px Acid-Lime left accent */}
        {show('quotes') && (
          <article
            className={`${cardBreakClass} flex flex-col gap-3 rounded-[18px] border-2 border-l-[6px] border-light-outline border-l-accent bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:border-l-accent dark:bg-dark-surface`}
          >
            <span className="self-start rounded-full border border-light-outline bg-light-surface-variant px-2 py-0.5 text-xs font-bold dark:border-dark-outline dark:bg-dark-surface-variant">
              Quotes
            </span>
            <blockquote className="text-base font-bold leading-snug text-light-on-surface dark:text-dark-on-surface">
              “Istirahat 10 menit menyelamatkan 2 jam revisi yang tidak perlu.”
            </blockquote>
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-bold text-light-helper dark:text-dark-helper">— Zuhri</span>
              <button
                type="button"
                onClick={() => toggleLike('card6')}
                aria-label="Suka kutipan Zuhri"
                className={`inline-flex items-center gap-1 rounded-full border border-light-outline px-2 py-0.5 font-mono text-xs font-semibold dark:border-dark-outline ${
                  likedIds.card6
                    ? 'bg-light-danger-soft text-light-on-danger-soft'
                    : 'bg-light-surface-variant dark:bg-dark-surface-variant'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${likedIds.card6 ? 'fill-current' : ''}`} />
                <span className="tabular-nums">{likes.card6}</span>
              </button>
            </div>
          </article>
        )}

        {/* Pin 7 [visual]: fadhilah ramadhana — Tipografi Aa Bb */}
        {show('visual') && (
          <article
            className={`${cardBreakClass} flex flex-col gap-3 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface`}
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full border border-light-outline bg-chip-tracker px-2 py-0.5 text-xs font-bold text-light-on-surface">
                Visual
              </span>
              <span className="font-mono text-xs font-semibold text-light-helper dark:text-dark-helper">
                Tipografi
              </span>
            </div>
            <div className="flex flex-col gap-1 rounded-[14px] border-2 border-light-outline bg-light-accent-soft p-4">
              <span className="font-display text-3xl font-bold leading-none text-light-on-surface">Aa Bb</span>
              <span className="text-xs font-bold text-light-on-surface">Space Grotesk + Jakarta Sans</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-light-helper dark:text-dark-helper">fadhilah ramadhana</span>
              <button
                type="button"
                onClick={() => toggleSave('card7')}
                aria-label="Simpan referensi tipografi"
                aria-pressed={Boolean(savedIds.card7)}
                className={`inline-flex h-7 w-7 items-center justify-center rounded-full border border-light-outline transition-colors dark:border-dark-outline ${
                  savedIds.card7
                    ? 'bg-accent text-on-accent'
                    : 'bg-light-surface-variant hover:bg-accent hover:text-on-accent dark:bg-dark-surface-variant'
                }`}
              >
                <Bookmark className={`h-3.5 w-3.5 ${savedIds.card7 ? 'fill-current' : ''}`} />
              </button>
            </div>
          </article>
        )}

        {/* Pin 8 [hiburan]: Mini Studio Playlist — Lo-Fi Fokus Sore */}
        {show('hiburan') && (
          <article
            className={`${cardBreakClass} flex flex-col gap-3 rounded-[18px] border-2 border-light-outline bg-light-surface p-4 nb-shadow-sm dark:border-dark-outline dark:bg-dark-surface`}
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full border border-light-outline bg-chip-aktivitas px-2.5 py-0.5 text-xs font-bold text-light-on-surface">
                Hiburan
              </span>
              <Headphones className="h-4 w-4 text-light-helper dark:text-dark-helper" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsAudioPlaying((p) => !p)}
                aria-label={isAudioPlaying ? 'Jeda playlist fokus' : 'Putar playlist fokus'}
                aria-pressed={isAudioPlaying}
                className="nb-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-light-outline bg-accent text-on-accent nb-shadow-sm"
              >
                {isAudioPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
              </button>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                  Lo-Fi Fokus Sore
                </span>
                <span className="font-mono text-xs text-light-helper dark:text-dark-helper">
                  {isAudioPlaying ? 'Sedang diputar • 42:18' : 'Ambient & Synth • 42:18'}
                </span>
              </div>
            </div>
          </article>
        )}
      </div>
    </section>
  );
};
