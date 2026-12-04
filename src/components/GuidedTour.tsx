import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  PanelLeftOpen,
  PieChart,
  Plus,
  SunMoon,
  Table2,
  X
} from 'lucide-react';
import {
  TOUR_CONFIG,
  markTourCompleted,
  type TourConfig,
  type TourIconName
} from '../lib/tourConfig';
import { HikmahkuMascot } from './HikmahkuMascot';

interface GuidedTourProps {
  open: boolean;
  config?: TourConfig;
  onClose: () => void;
  onComplete?: () => void;
  onEnsureOverview: () => void;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

const ICON_MAP: Record<TourIconName, React.ComponentType<{ className?: string }>> = {
  'panel-left': PanelLeftOpen,
  table: Table2,
  plus: Plus,
  'pie-chart': PieChart,
  'sun-moon': SunMoon,
  compass: Compass
};

function findVisibleTarget(selector: string): HTMLElement | null {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return nodes[0] || null;
}

const SPOTLIGHT_PAD = 8;
const POPOVER_GAP = 14;
const VIEWPORT_MARGIN = 16;

export const GuidedTour: React.FC<GuidedTourProps> = ({
  open,
  config = TOUR_CONFIG,
  onClose,
  onComplete,
  onEnsureOverview
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; isMobile: boolean }>({
    top: 80,
    left: 16,
    isMobile: false
  });
  const [celebrating, setCelebrating] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const steps = config.steps;
  const currentStep = steps[stepIdx];
  const totalSteps = steps.length;
  const isLastStep = stepIdx === totalSteps - 1;

  const finishTour = useCallback(
    (completed: boolean) => {
      markTourCompleted();
      if (completed && config.mascotEnabled) {
        setCelebrating(true);
        window.setTimeout(() => {
          setCelebrating(false);
          onComplete?.();
          onClose();
        }, 520);
      } else {
        setCelebrating(false);
        if (completed) onComplete?.();
        onClose();
      }
    },
    [config.mascotEnabled, onClose, onComplete]
  );

  const goNext = useCallback(() => {
    if (isLastStep) {
      finishTour(true);
    } else {
      setStepIdx((i) => Math.min(totalSteps - 1, i + 1));
    }
  }, [finishTour, isLastStep, totalSteps]);

  const goPrev = useCallback(() => {
    setStepIdx((i) => Math.max(0, i - 1));
  }, []);

  // Reset to step 0 whenever tour opens
  useEffect(() => {
    if (open) {
      setStepIdx(0);
      setCelebrating(false);
    }
  }, [open]);

  // Measure target element & compute viewport-safe popover coordinates
  const syncPositions = useCallback(() => {
    if (!open || !currentStep) return;
    const el = findVisibleTarget(currentStep.target);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw < 640;

    if (!el) {
      setTargetRect(null);
      setPopoverPos({
        top: Math.max(VIEWPORT_MARGIN, vh / 2 - 120),
        left: Math.max(VIEWPORT_MARGIN, vw / 2 - 200),
        isMobile
      });
      return;
    }

    const r = el.getBoundingClientRect();
    const box: RectBox = {
      top: Math.max(4, r.top - SPOTLIGHT_PAD),
      left: Math.max(4, r.left - SPOTLIGHT_PAD),
      width: Math.min(vw - 8, r.width + SPOTLIGHT_PAD * 2),
      height: Math.min(vh - 8, r.height + SPOTLIGHT_PAD * 2)
    };
    setTargetRect(box);

    if (isMobile) {
      setPopoverPos({ top: 0, left: VIEWPORT_MARGIN, isMobile: true });
      return;
    }

    const popW = popoverRef.current?.offsetWidth || (config.mascotEnabled ? 430 : 350);
    const popH = popoverRef.current?.offsetHeight || 220;
    const pref = currentStep.placement || 'auto';

    const spaceBelow = vh - (box.top + box.height) - POPOVER_GAP;
    const spaceAbove = box.top - POPOVER_GAP;
    const spaceRight = vw - (box.left + box.width) - POPOVER_GAP;
    const spaceLeft = box.left - POPOVER_GAP;

    let place = pref;
    if (place === 'auto') {
      if (spaceBelow >= popH + VIEWPORT_MARGIN) place = 'bottom';
      else if (spaceAbove >= popH + VIEWPORT_MARGIN) place = 'top';
      else if (spaceRight >= popW + VIEWPORT_MARGIN) place = 'right';
      else place = 'left';
    } else if (place === 'bottom' && spaceBelow < popH + VIEWPORT_MARGIN && spaceAbove >= popH) {
      place = 'top';
    } else if (place === 'top' && spaceAbove < popH + VIEWPORT_MARGIN && spaceBelow >= popH) {
      place = 'bottom';
    } else if (place === 'right' && spaceRight < popW + VIEWPORT_MARGIN && spaceLeft >= popW) {
      place = 'left';
    }

    let top = box.top + box.height + POPOVER_GAP;
    let left = box.left;

    if (place === 'top') {
      top = box.top - popH - POPOVER_GAP;
      left = box.left + box.width / 2 - popW / 2;
    } else if (place === 'bottom') {
      top = box.top + box.height + POPOVER_GAP;
      left = box.left + box.width / 2 - popW / 2;
    } else if (place === 'right') {
      top = box.top + box.height / 2 - popH / 2;
      left = box.left + box.width + POPOVER_GAP;
    } else if (place === 'left') {
      top = box.top + box.height / 2 - popH / 2;
      left = box.left - popW - POPOVER_GAP;
    }

    // Clamp cleanly inside viewport
    top = Math.max(VIEWPORT_MARGIN, Math.min(vh - popH - VIEWPORT_MARGIN, top));
    left = Math.max(VIEWPORT_MARGIN, Math.min(vw - popW - VIEWPORT_MARGIN, left));

    setPopoverPos({ top, left, isMobile: false });
  }, [config.mascotEnabled, currentStep, open]);

  // Run lifecycle hooks (onBeforeStep -> scrollIntoView -> measure -> onEnterStep)
  useEffect(() => {
    if (!open || !currentStep) return;
    let cancelled = false;
    let scrollTimer = 0;

    void (async () => {
      if (currentStep.onBeforeStep) {
        await currentStep.onBeforeStep({ ensureOverview: onEnsureOverview });
      }
      if (cancelled) return;

      // Allow React frame to paint if tab changed
      requestAnimationFrame(() => {
        if (cancelled) return;
        const el = findVisibleTarget(currentStep.target);
        if (el) {
          const prefersReduced =
            window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          el.scrollIntoView({
            behavior: prefersReduced ? 'auto' : 'smooth',
            block: 'center',
            inline: 'nearest'
          });
        }
        syncPositions();
        scrollTimer = window.setTimeout(() => {
          if (cancelled) return;
          syncPositions();
          const latestEl = findVisibleTarget(currentStep.target);
          currentStep.onEnterStep?.(latestEl);
        }, 280);
      });
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(scrollTimer);
    };
  }, [open, stepIdx, currentStep, onEnsureOverview, syncPositions]);

  // Reposition on window scroll & resize
  useLayoutEffect(() => {
    if (!open) return;
    syncPositions();
    const onViewportChange = () => syncPositions();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, syncPositions]);

  // Keyboard navigation (Esc, ArrowLeft, ArrowRight)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishTour(false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finishTour, goNext, goPrev, open]);

  if (!open || !currentStep) return null;

  const StepIcon = ICON_MAP[currentStep.icon] || Compass;
  const allowClick = currentStep.allowTargetClick ?? config.allowTargetClick;

  const portalContent = (
    <div className="fixed inset-0 z-50 pointer-events-none" aria-live="polite">
      {/* Click-blocker backdrop outside spotlight */}
      <div
        className="fixed inset-0 pointer-events-auto"
        style={{ backgroundColor: targetRect ? 'transparent' : 'rgba(14, 42, 30, 0.62)' }}
        onClick={() => finishTour(false)}
        aria-hidden="true"
      />

      {/* Animated Spotlight Cutout & Soft Pulse Glow */}
      {targetRect && (
        <div
          id="hikmahku-tour-spotlight"
          role={allowClick ? 'button' : undefined}
          tabIndex={allowClick ? 0 : -1}
          aria-label={allowClick ? `Klik area sorotan untuk lanjut: ${currentStep.title}` : undefined}
          onClick={(e) => {
            e.stopPropagation();
            if (allowClick) goNext();
          }}
          onKeyDown={(e) => {
            if (allowClick && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              goNext();
            }
          }}
          className={`tour-spotlight-box pointer-events-auto fixed rounded-[14px] border-2 ${
            allowClick ? 'cursor-pointer' : 'pointer-events-none'
          }`}
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            borderColor: '#D4F33D',
            boxShadow: '0 0 0 9999px rgba(14, 42, 30, 0.62), 0 0 0 4px rgba(212, 243, 61, 0.45)'
          }}
        />
      )}

      {/* Adaptive Step Popover + Optional Mascot Guide */}
      <div
        ref={popoverRef}
        id="hikmahku-tour-popover"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-step-title"
        onClick={(e) => e.stopPropagation()}
        className={`tour-popover-box pointer-events-auto fixed z-[55] ${
          popoverPos.isMobile
            ? 'bottom-4 left-4 right-4 max-w-none'
            : config.mascotEnabled
              ? 'w-[430px] max-w-[calc(100vw-32px)]'
              : 'w-[350px] max-w-[calc(100vw-32px)]'
        }`}
        style={
          popoverPos.isMobile
            ? undefined
            : {
                top: popoverPos.top,
                left: popoverPos.left
              }
        }
      >
        <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-end">
          {/* OPTIONAL MASCOT GUIDE (mascotEnabled = true) */}
          {config.mascotEnabled && (
            <div className="relative flex shrink-0 items-center">
              <div
                className={`flex h-20 w-20 items-center justify-center overflow-visible sm:h-24 sm:w-24 ${
                  celebrating ? 'scale-110 transition-transform duration-300' : ''
                }`}
              >
                {currentStep.mascotSrc ? (
                  <img
                    src={currentStep.mascotSrc}
                    alt="Maskot pemandu Hikmahku Hub"
                    className="mascot-idle h-full w-full object-contain"
                  />
                ) : (
                  <HikmahkuMascot
                    character={currentStep.mascotCharacter || 'boy'}
                    mood={celebrating ? 'excited' : currentStep.mascotPose || 'happy'}
                    className="h-20 w-20 sm:h-24 sm:w-24"
                  />
                )}
              </div>
              {/* Speech Pointer toward Dialog Box */}
              <span
                aria-hidden="true"
                className="z-10 hidden h-3.5 w-3.5 -mr-[17px] rotate-45 border-b-2 border-l-2 sm:block"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)'
                }}
              />
            </div>
          )}

          {/* Step Dialog Card */}
          <div
            key={currentStep.id}
            className="nb-modal-panel flex w-full flex-1 flex-col gap-3.5 rounded-[18px] border-2 p-4 shadow-md sm:p-5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)'
            }}
          >
            {/* Header: Contextual Icon (clean mode) + Step Badge + Morphing Dots + Skip/Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {!config.mascotEnabled && (
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border"
                    style={{
                      backgroundColor: 'var(--accent-solid)',
                      color: 'var(--accent-text-on-solid)',
                      borderColor: 'var(--border-subtle)'
                    }}
                  >
                    <StepIcon className="h-3.5 w-3.5" />
                  </span>
                )}
                <span
                  className="tabular-nums rounded-full border px-2 py-0.5 font-mono text-[11px] font-extrabold"
                  style={{
                    backgroundColor: 'var(--bg-base)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {stepIdx + 1}/{totalSteps}
                </span>

                {/* Smooth Morphing Step Dots */}
                <div className="flex items-center gap-1" aria-label="Progres langkah tur">
                  {steps.map((s, idx) => {
                    const active = idx === stepIdx;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-label={`Lompat ke langkah ${idx + 1}: ${s.title}`}
                        onClick={() => setStepIdx(idx)}
                        className="tour-step-dot h-2 rounded-full border"
                        style={{
                          width: active ? '22px' : '8px',
                          backgroundColor: active
                            ? 'var(--accent-solid)'
                            : idx < stepIdx
                              ? 'var(--forest-solid)'
                              : 'var(--bg-interactive)',
                          borderColor: active ? '#0E2A1E' : 'transparent'
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => finishTour(false)}
                  className="rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors hover:bg-[var(--bg-interactive)]"
                  style={{ color: 'var(--text-helper)' }}
                >
                  Lewati
                </button>
                <button
                  type="button"
                  aria-label="Tutup panduan tur"
                  onClick={() => finishTour(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-[9px] border transition-colors hover:bg-[var(--accent-solid)] hover:text-[#0E2A1E]"
                  style={{
                    backgroundColor: 'var(--bg-base)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Microcopy */}
            <div className="space-y-1">
              <h2
                id="tour-step-title"
                className="text-base font-extrabold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                {celebrating ? 'Siap berkarya di Hikmahku Hub!' : currentStep.title}
              </h2>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {celebrating
                  ? 'Panduan selesai — Anda bisa memutar ulang kapan saja lewat tombol Panduan di bar atas.'
                  : currentStep.body}
              </p>
            </div>

            {/* Footer Controls */}
            <div
              className="flex items-center justify-between gap-2 border-t pt-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                disabled={stepIdx === 0 || celebrating}
                onClick={goPrev}
                className="nb-chip-toggle inline-flex min-h-[36px] items-center gap-1 rounded-full border-2 px-3 text-xs font-bold disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--bg-base)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Kembali
              </button>

              <button
                type="button"
                disabled={celebrating}
                onClick={goNext}
                className="inline-flex min-h-[36px] items-center gap-1.5 px-4 text-xs font-extrabold"
                style={{
                  backgroundColor: 'var(--accent-solid)',
                  color: 'var(--accent-text-on-solid)'
                }}
              >
                {isLastStep ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mulai Bekerja
                  </>
                ) : (
                  <>
                    Lanjut
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return portalContent;
  return createPortal(portalContent, document.body);
};
