import React from 'react';

export type BannerTone = 'pine' | 'sky' | 'violet' | 'amber' | 'vault';

interface PageVisualBannerProps {
  imageSrc: string;
  imageAlt: string;
  tone?: BannerTone;
  badge?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

const TONE_SCRIM: Record<BannerTone, string> = {
  pine: 'from-[#0E2A1E]/95 via-[#0E2A1E]/82 to-[#0E2A1E]/28',
  sky: 'from-[#0C2A3E]/95 via-[#0F344C]/82 to-[#0F344C]/25',
  violet: 'from-[#2A1B45]/95 via-[#352256]/80 to-[#2A1B45]/25',
  amber: 'from-[#2C1E0E]/94 via-[#3A2712]/80 to-[#2C1E0E]/22',
  vault: 'from-[#0B2017]/96 via-[#112E22]/86 to-[#0B2017]/30'
};

const TONE_STRIPE: Record<BannerTone, string> = {
  pine: 'from-[#D4F33D] via-[#34D399] to-[#38BDF8]',
  sky: 'from-[#38BDF8] via-[#FBBF24] to-[#C084FC]',
  violet: 'from-[#E9D5FF] via-[#F9A8D4] to-[#FDE68A]',
  amber: 'from-[#FBBF24] via-[#34D399] to-[#818CF8]',
  vault: 'from-[#D4F33D] via-[#F59E0B] to-[#10B981]'
};

export const PageVisualBanner: React.FC<PageVisualBannerProps> = ({
  imageSrc,
  imageAlt,
  tone = 'pine',
  badge,
  title,
  subtitle,
  actions,
  footer,
  className = ''
}) => {
  return (
    <section
      className={`relative overflow-hidden rounded-[20px] border-2 border-light-outline bg-[#0E2A1E] text-white nb-shadow-md dark:border-dark-outline ${className}`}
    >
      {/* Curated editorial photography background */}
      <img
        src={imageSrc}
        alt={imageAlt}
        loading="eager"
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-right opacity-90 transition-transform duration-700"
      />

      {/* Directional high-contrast gradient scrim for effortless text readability */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${TONE_SCRIM[tone]}`}
      />

      {/* Subtle architectural dot pattern accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
          backgroundSize: '18px 18px'
        }}
      />

      {/* Top thin multicolor accent ribbon */}
      <div
        aria-hidden="true"
        className={`relative z-10 h-1 w-full bg-gradient-to-r ${TONE_STRIPE[tone]}`}
      />

      {/* Main Content */}
      <div className="relative z-10 flex flex-col gap-3 p-4 sm:gap-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex max-w-2xl flex-col gap-2">
            {badge && <div className="flex flex-wrap items-center gap-2">{badge}</div>}
            <div className="font-display text-xl font-bold leading-tight tracking-tight text-white sm:text-[30px]">
              {title}
            </div>
            {subtitle && (
              <div className="text-xs font-medium leading-relaxed text-white/85 sm:text-sm">
                {subtitle}
              </div>
            )}
          </div>

          {actions && (
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>
          )}
        </div>

        {footer && (
          <div className="border-t border-white/15 pt-3.5">{footer}</div>
        )}
      </div>
    </section>
  );
};
