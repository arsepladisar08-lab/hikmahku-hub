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
      id: 'sidebar-nav',
      target: '[data-tour="sidebar-nav"]',
      title: 'Navigasi Cepat (⌘B)',
      body: 'Sidebar sengaja disembunyikan agar ruang kerja lega. Klik tombol ini atau tekan Ctrl+B / ⌘B kapan saja untuk berpindah menu.',
      icon: 'panel-left',
      mascotCharacter: 'boy',
      mascotPose: 'happy',
      mascotSrc: '',
      placement: 'bottom'
    },
    {
      id: 'tracker-quick',
      target: '[data-tour="tracker-quick"]',
      title: 'Task Tracker Terpadu (Tabel & Kanban)',
      body: 'Pantau seluruh tugas Animasi, Footage, Gambar, dan Simulasi dalam mode Tabel atau Kanban 4 kolom dengan prioritas otomatis.',
      icon: 'table',
      mascotCharacter: 'girl',
      mascotPose: 'thinking',
      mascotSrc: '',
      placement: 'bottom'
    },
    {
      id: 'add-task-cta',
      target: '[data-tour="add-task-cta"]',
      title: 'Tambah Tugas Tanpa Pindah Halaman',
      body: 'Buat tugas produksi baru kapan saja lewat panel geser cepat. Durasi, Hold, Revisi, dan tenggat otomatis dihitung mengikuti alur Notion.',
      icon: 'plus',
      mascotCharacter: 'boy',
      mascotPose: 'excited',
      mascotSrc: '',
      placement: 'bottom'
    },
    {
      id: 'progress-ring',
      target: '[data-tour="progress-ring"]',
      title: 'Fokus Produksi & Progres Real-Time',
      body: 'Lihat capaian tim dan daftar tugas prioritas Anda di sini. Klik tugas mana saja untuk membuka Detail Tugas langsung di tempat.',
      icon: 'pie-chart',
      mascotCharacter: 'girl',
      mascotPose: 'happy',
      mascotSrc: '',
      placement: 'bottom',
      onBeforeStep: (ctx) => ctx.ensureOverview()
    },
    {
      id: 'theme-toggle',
      target: '[data-tour="theme-toggle"]',
      title: 'Tema Terang & Soft Dark',
      body: 'Ganti suasana tampilan antara mode Terang dan Soft Dark dengan transisi radial halus yang nyaman untuk sesi kerja panjang.',
      icon: 'sun-moon',
      mascotCharacter: 'boy',
      mascotPose: 'excited',
      mascotSrc: '',
      placement: 'bottom'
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
