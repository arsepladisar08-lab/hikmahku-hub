import type { MascotCharacter, MascotMood } from '../components/HikmahkuMascot';

export type TourPlacement = 'top' | 'bottom' | 'left' | 'right' | 'auto';
export type TourIconName = 'panel-left' | 'table' | 'plus' | 'pie-chart' | 'sun-moon' | 'compass';

export interface TourLifecycleContext {
  ensureOverview: () => void;
}

export interface TourStep {
  id: string;
  /** CSS selector matching the target element (e.g. [data-tour="sidebar-nav"]) */
  target: string;
  title: string;
  body: string;
  /** Minimalist contextual icon shown when mascotEnabled = false */
  icon: TourIconName;
  /** Mascot character & mood shown when mascotEnabled = true (fallback SVG) */
  mascotCharacter?: MascotCharacter;
  mascotPose?: MascotMood;
  /** Optional custom mascot image URL/path (overrides built-in SVG when provided) */
  mascotSrc?: string;
  placement?: TourPlacement;
  /** Allow clicking directly on the highlighted element to advance the tour */
  allowTargetClick?: boolean;
  /** Optional hook executed before locating/scrolling to the target */
  onBeforeStep?: (ctx: TourLifecycleContext) => void | Promise<void>;
  /** Optional hook executed after the spotlight settles on the target */
  onEnterStep?: (targetEl: HTMLElement | null) => void;
}

export interface TourConfig {
  /**
   * SINGLE-POINT MASCOT TOGGLE:
   * - true  = Mode Maskot (karakter pemandu animasi + speech pointer)
   * - false = Mode Minimalis / Clean (tanpa maskot, ikon kontekstual + badge 1/N)
   */
  mascotEnabled: boolean;
  storageKey: string;
  allowTargetClick: boolean;
  steps: TourStep[];
}

export const TOUR_CONFIG: TourConfig = {
  mascotEnabled: true,
  storageKey: 'hikmahku_tour_v1_done',
  allowTargetClick: true,
  steps: [
    {
      id: 'dashboard-actions',
      target: '[data-tour="dashboard-actions"]',
      title: 'Aksi Cepat Produksi di Beranda',
      body: 'Langsung buka Task Tracker (Tabel & Kanban) atau klik Tambah Tugas untuk membuat tugas produksi baru tanpa meninggalkan Beranda.',
      icon: 'plus',
      mascotCharacter: 'boy',
      mascotPose: 'happy',
      mascotSrc: '',
      placement: 'bottom',
      onBeforeStep: (ctx) => ctx.ensureOverview()
    },
    {
      id: 'progress-ring',
      target: '[data-tour="progress-ring"]',
      title: 'Fokus Produksi & Progres Real-Time',
      body: 'Pantau persentase penyelesaian tim dan antrean tugas prioritas aktif di sini. Klik tugas mana saja untuk membuka Detail Tugas langsung di tempat.',
      icon: 'pie-chart',
      mascotCharacter: 'girl',
      mascotPose: 'happy',
      mascotSrc: '',
      placement: 'bottom',
      onBeforeStep: (ctx) => ctx.ensureOverview()
    },
    {
      id: 'jenis-cards',
      target: '[data-tour="jenis-cards"]',
      title: 'Pintasan 4 Kategori Produksi',
      body: 'Akses langsung pipeline Animasi, Footage, Gambar, dan Simulasi Interaktif dengan satu klik untuk melihat progres masing-masing kategori.',
      icon: 'table',
      mascotCharacter: 'girl',
      mascotPose: 'thinking',
      mascotSrc: '',
      placement: 'bottom',
      onBeforeStep: (ctx) => ctx.ensureOverview()
    },
    {
      id: 'inspiration-board',
      target: '[data-tour="inspiration-board"]',
      title: 'Papan Inspirasi & Quotes Tim',
      body: 'Jaga semangat berkarya dengan quotes motivasi, referensi visual, filter kategori, mode Masonry/Feed IG, serta pemutar Lo-Fi di sela produksi.',
      icon: 'compass',
      mascotCharacter: 'boy',
      mascotPose: 'excited',
      mascotSrc: '',
      placement: 'top',
      onBeforeStep: (ctx) => ctx.ensureOverview()
    },
    {
      id: 'workload-summary',
      target: '[data-tour="workload-summary"]',
      title: 'Ringkasan Beban Kerja Tim',
      body: 'Lihat pembagian tugas seluruh anggota tim secara transparan. Klik nama personel untuk langsung memfilter tugas mereka di Task Tracker.',
      icon: 'panel-left',
      mascotCharacter: 'girl',
      mascotPose: 'excited',
      mascotSrc: '',
      placement: 'top',
      onBeforeStep: (ctx) => ctx.ensureOverview()
    }
  ]
};

export function isTourCompleted(): boolean {
  try {
    return window.localStorage.getItem(TOUR_CONFIG.storageKey) === 'true';
  } catch {
    return false;
  }
}

export function markTourCompleted(): void {
  try {
    window.localStorage.setItem(TOUR_CONFIG.storageKey, 'true');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetTourCompleted(): void {
  try {
    window.localStorage.removeItem(TOUR_CONFIG.storageKey);
  } catch {
    // Ignore
  }
}
