import React, { useState } from 'react';
import { Download, Smartphone, Share2, PlusSquare, WifiOff, X, CheckCircle2, MonitorSmartphone } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header-dark' | 'header-light' | 'card' | 'sidebar';
  onInstalledToast?: (msg: string) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header-dark',
  onInstalledToast
}) => {
  const { canNativeInstall, isInstalled, isIOS, installing, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  async function handleClick() {
    if (canNativeInstall) {
      const outcome = await install();
      if (outcome === 'accepted') {
        onInstalledToast?.('Hikmahku Hub berhasil diinstal ke perangkat Anda!');
      }
      return;
    }
    setShowGuide(true);
  }

  const buttonClass =
    variant === 'header-dark'
      ? 'inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-accent/60 bg-accent/15 px-2.5 text-xs font-bold text-accent transition-colors hover:bg-accent hover:text-on-accent'
      : variant === 'header-light'
        ? 'inline-flex h-9 items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-3 text-xs font-bold text-on-accent nb-shadow-sm dark:border-dark-outline'
        : variant === 'sidebar'
          ? 'nb-press mb-2 flex w-full items-center justify-center gap-2 rounded-full border-2 border-light-outline bg-accent py-2 text-xs font-bold text-on-accent nb-shadow-sm dark:border-dark-outline'
          : 'nb-press inline-flex items-center gap-2 rounded-full border-2 border-light-outline bg-light-surface px-3.5 py-2 text-xs font-bold text-light-on-surface nb-shadow-sm hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-accent-soft';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={installing}
        aria-label="Install Aplikasi Hikmahku Hub (PWA)"
        title="Install Hikmahku Hub sebagai aplikasi di perangkat agar langsung masuk ke dashboard"
        className={buttonClass}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className={variant === 'header-light' ? 'hidden sm:inline' : ''}>
          {installing ? 'Memasang...' : canNativeInstall ? 'Install App' : 'Install PWA'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0E2A1E]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Instalasi Aplikasi Hikmahku Hub"
        >
          <div className="w-full max-w-md rounded-[20px] border-2 border-light-outline bg-light-surface p-5 text-light-on-surface nb-shadow-lg dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border-2 border-light-outline bg-accent text-on-accent nb-shadow-sm">
                  <MonitorSmartphone className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold leading-tight">
                    Install Hikmahku Hub (PWA)
                  </h3>
                  <p className="text-xs text-light-helper dark:text-dark-helper">
                    Buka langsung ke dashboard tanpa login berulang
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup panduan instalasi"
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-light-outline hover:bg-light-surface-variant dark:border-dark-outline dark:hover:bg-dark-surface-variant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 rounded-[14px] border-2 border-light-outline bg-light-surface-variant p-3.5 text-xs dark:border-dark-outline dark:bg-dark-surface-variant">
              {isIOS ? (
                <>
                  <p className="font-bold text-light-on-surface dark:text-dark-on-surface">
                    Langkah di iPhone / iPad (Safari):
                  </p>
                  <ol className="space-y-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <li className="flex items-start gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-light-outline bg-accent font-mono text-[11px] font-bold text-on-accent">
                        1
                      </span>
                      <span>
                        Ketuk ikon <strong className="inline-flex items-center gap-0.5"><Share2 className="h-3 w-3" /> Share</strong> di bilah bawah Safari.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-light-outline bg-accent font-mono text-[11px] font-bold text-on-accent">
                        2
                      </span>
                      <span>
                        Pilih <strong className="inline-flex items-center gap-0.5"><PlusSquare className="h-3 w-3" /> Tambah ke Layar Utama</strong> (Add to Home Screen).
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-light-outline bg-accent font-mono text-[11px] font-bold text-on-accent">
                        3
                      </span>
                      <span>Ketuk <strong>Tambah</strong>, lalu buka Hikmahku Hub dari ikon layar utama.</span>
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="font-bold text-light-on-surface dark:text-dark-on-surface">
                    Langkah di Android Chrome / Desktop Chrome &amp; Edge:
                  </p>
                  <ol className="space-y-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <li className="flex items-start gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-light-outline bg-accent font-mono text-[11px] font-bold text-on-accent">
                        1
                      </span>
                      <span>
                        Buka menu browser (ikon <strong>⋮</strong> di kanan atas) atau ikon <strong>Install</strong> di bilah alamat URL.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-light-outline bg-accent font-mono text-[11px] font-bold text-on-accent">
                        2
                      </span>
                      <span>
                        Pilih <strong>&ldquo;Install Hikmahku Hub&rdquo;</strong> atau <strong>&ldquo;Tambahkan ke Layar Utama&rdquo;</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-light-outline bg-accent font-mono text-[11px] font-bold text-on-accent">
                        3
                      </span>
                      <span>Sesi login Anda tersimpan aman di perangkat (IndexedDB) agar langsung masuk dashboard.</span>
                    </li>
                  </ol>
                </>
              )}
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-[12px] border border-emerald-600/40 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>PWA Manifest, ikon maskable, &amp; Service Worker sudah aktif di perangkat ini.</span>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="nb-press inline-flex items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-4 py-2 text-xs font-bold text-on-accent nb-shadow-sm"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Mengerti</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-[65] flex -translate-x-1/2 items-center gap-2 rounded-full border-2 border-light-outline bg-[#0E2A1E] px-4 py-2 text-xs font-bold text-accent nb-shadow-md lg:bottom-5"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Mode Offline — Menampilkan data tersimpan di perangkat</span>
    </div>
  );
};
