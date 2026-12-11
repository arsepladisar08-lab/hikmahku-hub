import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface SlideOverDrawerProps {
  open: boolean;
  title: string;
  subtitle?: string;
  wide?: boolean;
  receded?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const SlideOverDrawer: React.FC<SlideOverDrawerProps> = ({
  open,
  title,
  subtitle,
  wide = false,
  receded = false,
  onClose,
  children
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="nb-drawer-backdrop fixed inset-0 z-50 flex items-end justify-end bg-[#0E2A1E]/55 backdrop-blur-[2px] md:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        className={`nb-drawer-panel relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[18px] border-t-2 border-light-outline bg-light-surface text-light-on-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface md:h-full md:max-h-full md:rounded-none md:border-l-2 md:border-t-0 ${
          wide ? 'md:max-w-3xl' : 'md:max-w-lg'
        } ${receded ? 'nb-drawer-receded' : ''}`}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center bg-light-primary pt-2.5 dark:bg-dark-forest md:hidden">
          <span className="h-1 w-10 rounded-full bg-white/30" aria-hidden="true" />
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-light-outline bg-light-primary px-4 py-3 text-light-on-primary dark:border-dark-outline dark:bg-dark-forest">
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-bold text-white">{title}</h2>
            {subtitle && (
              <p className="truncate text-[11px] font-medium text-accent/90">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>,
    document.body
  );
};
