import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useSwipeDrag } from '../hooks/useSwipeGesture';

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
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const { state: drag, bind: dragBind, reset } = useSwipeDrag({
    axis: isDesktop ? 'x' : 'y',
    threshold: isDesktop ? 96 : 84,
    velocityThreshold: 0.45,
    maxOffset: 340,
    allowNegative: false,
    allowPositive: true,
    rubberBand: 0.14,
    disabled: !open || receded,
    onSwipeRight: isDesktop ? onClose : undefined,
    onSwipeDown: !isDesktop ? onClose : undefined
  });

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  if (!open) return null;

  const dragOffset = drag.isDragging ? drag.offset : 0;
  const backdropOpacity = drag.isDragging ? Math.max(0.18, 1 - drag.progress * 0.65) : 1;
  const panelTransform = drag.isDragging
    ? isDesktop
      ? `translate3d(${dragOffset}px, 0, 0)`
      : `translate3d(0, ${dragOffset}px, 0)`
    : undefined;

  return createPortal(
    <div
      className="nb-drawer-backdrop fixed inset-0 z-50 flex items-end justify-end bg-[#0E2A1E]/55 backdrop-blur-[2px] md:items-stretch"
      style={{ opacity: backdropOpacity, transition: drag.isDragging ? 'none' : 'opacity 180ms ease' }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        className={`nb-drawer-panel relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[18px] border-t-2 border-light-outline bg-light-surface text-light-on-surface nb-shadow-md dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface md:h-full md:max-h-full md:rounded-none md:border-l-2 md:border-t-0 ${
          wide ? 'md:max-w-3xl' : 'md:max-w-lg'
        } ${receded ? 'nb-drawer-receded' : ''}`}
        style={
          panelTransform
            ? { transform: panelTransform, transition: 'none', willChange: 'transform' }
            : undefined
        }
      >
        {/* Swipeable Header & Grab Handle (Swipe Down on Mobile, Swipe Right on Desktop) */}
        <div
          {...dragBind}
          style={{ touchAction: isDesktop ? 'pan-y' : 'none' }}
          className="cursor-grab select-none active:cursor-grabbing"
          title={isDesktop ? 'Geser ke kanan untuk menutup' : 'Geser ke bawah untuk menutup'}
        >
          {/* Mobile grab handle */}
          <div className="flex justify-center bg-light-primary pt-2.5 dark:bg-dark-forest md:hidden">
            <span
              className={`h-1.5 rounded-full transition-all duration-150 ${
                drag.isDragging ? 'w-14 bg-accent' : 'w-10 bg-white/35'
              }`}
              aria-hidden="true"
            />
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
              data-no-swipe="true"
              onClick={onClose}
              aria-label="Tutup panel"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>,
    document.body
  );
};
