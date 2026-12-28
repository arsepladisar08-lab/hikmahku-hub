import type { TaskRecord } from '../types/contract';

export interface MemberAvatarStyle {
  bgClass: string;
  textClass: string;
  ringClass: string;
  borderLeftClass: string;
  softTintClass: string;
  dotClass: string;
}

const AVATAR_PALETTES: MemberAvatarStyle[] = [
  {
    bgClass: 'bg-[#BAE6FD] dark:bg-[#143B52]',
    textClass: 'text-[#075985] dark:text-[#BAE6FD]',
    ringClass: 'ring-[#38BDF8]/60',
    borderLeftClass: 'border-l-[#0284C7] dark:border-l-[#38BDF8]',
    softTintClass: 'bg-[#E0F2FE]/55 dark:bg-[#143B52]/30',
    dotClass: 'bg-[#0284C7] dark:bg-[#38BDF8]'
  },
  {
    bgClass: 'bg-[#FDE68A] dark:bg-[#4A2B11]',
    textClass: 'text-[#78350F] dark:text-[#FDE68A]',
    ringClass: 'ring-[#F59E0B]/60',
    borderLeftClass: 'border-l-[#D97706] dark:border-l-[#FBBF24]',
    softTintClass: 'bg-[#FEF3C7]/55 dark:bg-[#4A2B11]/30',
    dotClass: 'bg-[#D97706] dark:bg-[#FBBF24]'
  },
  {
    bgClass: 'bg-[#E9D5FF] dark:bg-[#3B1F5C]',
    textClass: 'text-[#581C87] dark:text-[#E9D5FF]',
    ringClass: 'ring-[#A855F7]/60',
    borderLeftClass: 'border-l-[#7C3AED] dark:border-l-[#C084FC]',
    softTintClass: 'bg-[#F3E8FF]/55 dark:bg-[#3B1F5C]/30',
    dotClass: 'bg-[#7C3AED] dark:bg-[#C084FC]'
  },
  {
    bgClass: 'bg-[#FECDD3] dark:bg-[#52182A]',
    textClass: 'text-[#881337] dark:text-[#FECDD3]',
    ringClass: 'ring-[#F43F5E]/60',
    borderLeftClass: 'border-l-[#E11D48] dark:border-l-[#FB7185]',
    softTintClass: 'bg-[#FFE4E6]/55 dark:bg-[#52182A]/30',
    dotClass: 'bg-[#E11D48] dark:bg-[#FB7185]'
  },
  {
    bgClass: 'bg-[#A7F3D0] dark:bg-[#164639]',
    textClass: 'text-[#064E3B] dark:text-[#A7F3D0]',
    ringClass: 'ring-[#10B981]/60',
    borderLeftClass: 'border-l-[#059669] dark:border-l-[#34D399]',
    softTintClass: 'bg-[#D1FAE5]/55 dark:bg-[#164639]/30',
    dotClass: 'bg-[#059669] dark:bg-[#34D399]'
  },
  {
    bgClass: 'bg-[#FED7AA] dark:bg-[#4E2A14]',
    textClass: 'text-[#7C2D12] dark:text-[#FED7AA]',
    ringClass: 'ring-[#F97316]/60',
    borderLeftClass: 'border-l-[#EA580C] dark:border-l-[#FB923C]',
    softTintClass: 'bg-[#FFEDD5]/55 dark:bg-[#4E2A14]/30',
    dotClass: 'bg-[#EA580C] dark:bg-[#FB923C]'
  },
  {
    bgClass: 'bg-[#C7D2FE] dark:bg-[#1E2A5E]',
    textClass: 'text-[#312E81] dark:text-[#C7D2FE]',
    ringClass: 'ring-[#6366F1]/60',
    borderLeftClass: 'border-l-[#4F46E5] dark:border-l-[#818CF8]',
    softTintClass: 'bg-[#E0E7FF]/55 dark:bg-[#1E2A5E]/30',
    dotClass: 'bg-[#4F46E5] dark:bg-[#818CF8]'
  },
  {
    bgClass: 'bg-[#D4F33D] dark:bg-[#2B3F24]',
    textClass: 'text-[#0E2A1E] dark:text-[#D4F33D]',
    ringClass: 'ring-[#84CC16]/65',
    borderLeftClass: 'border-l-[#65A30D] dark:border-l-[#D4F33D]',
    softTintClass: 'bg-[#F2FCD0]/60 dark:bg-[#2B3F24]/35',
    dotClass: 'bg-[#65A30D] dark:bg-[#D4F33D]'
  }
];

export function getMemberAvatarStyle(name?: string): MemberAvatarStyle {
  const clean = String(name || 'Tim').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

export function isTaskAssignedToUser(
  task: Pick<TaskRecord, 'assignee_name' | 'assignee_email'>,
  userFullName?: string,
  userEmail?: string
): boolean {
  const uName = String(userFullName || '').trim().toLowerCase();
  const uEmail = String(userEmail || '').trim().toLowerCase();
  const tName = String(task.assignee_name || '').trim().toLowerCase();
  const tEmail = String(task.assignee_email || '').trim().toLowerCase();
  if (uEmail && tEmail && uEmail === tEmail) return true;
  if (uName && tName && (tName === uName || tName.includes(uName) || uName.includes(tName))) {
    return true;
  }
  return false;
}

/** Semantic progress bar fill color so team immediately reads momentum at a glance */
export function getProgressBarClass(pct: number): string {
  if (pct >= 100) return 'bg-[#10B981] dark:bg-[#34D399]';
  if (pct >= 75) return 'bg-[#7C3AED] dark:bg-[#A78BFA]';
  if (pct >= 35) return 'bg-[#F59E0B] dark:bg-[#FBBF24]';
  return 'bg-[#0284C7] dark:bg-[#38BDF8]';
}

/** Semantic deadline pill styling: Rose (overdue), Amber (<=2d), Emerald (done), Neutral (safe) */
export function getDeadlinePillMeta(
  dueDate?: string,
  isDone?: boolean,
  warn?: string,
  isWaitingLeaderAcc?: boolean
): { className: string; tag?: string; isOverdue?: boolean; overdueDays?: number } {
  if (isDone) {
    return {
      className:
        'border-[#059669]/40 bg-[#D1FAE5] text-[#064E3B] dark:border-[#34D399]/40 dark:bg-[#164639] dark:text-[#A7F3D0]',
      tag: 'Selesai'
    };
  }
  if (isWaitingLeaderAcc) {
    return {
      className:
        'border-[#7C3AED]/50 bg-[#F3E8FF] text-[#581C87] dark:border-[#C084FC]/45 dark:bg-[#3B1F5C] dark:text-[#E9D5FF]',
      tag: 'Menunggu ACC'
    };
  }
  if (dueDate) {
    const clean = String(dueDate).slice(0, 10);
    const parsed = new Date(`${clean}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffDays = Math.round((parsed.getTime() - today.getTime()) / 86400000);
      if (diffDays < 0) {
        const overdueDays = Math.abs(diffDays);
        return {
          className:
            'border-[#BE123C] bg-[#E11D48] text-white shadow-sm dark:border-[#FB7185] dark:bg-[#BE123C] dark:text-white',
          tag: `TERLAMBAT +${overdueDays}h`,
          isOverdue: true,
          overdueDays
        };
      }
      if (diffDays <= 2) {
        return {
          className:
            'border-[#D97706]/50 bg-[#FEF3C7] text-[#78350F] dark:border-[#FBBF24]/45 dark:bg-[#4A2B11] dark:text-[#FDE68A]',
          tag: diffDays === 0 ? 'Hari ini' : `H-${diffDays}`
        };
      }
      return {
        className:
          'border-light-outline/25 bg-light-surface-variant text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'
      };
    }
  }
  const w = String(warn || '').toLowerCase();
  if (w.includes('terlambat') || w.includes('lewat') || w.includes('overdue')) {
    return {
      className:
        'border-[#BE123C] bg-[#E11D48] text-white shadow-sm dark:border-[#FB7185] dark:bg-[#BE123C] dark:text-white',
      tag: 'TERLAMBAT',
      isOverdue: true
    };
  }
  return {
    className:
      'border-light-outline/25 bg-light-surface-variant text-light-on-surface-variant dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface-variant'
  };
}

export interface KanbanLaneTheme {
  headerBg: string;
  bodyBg: string;
  dotColor: string;
  badgeBg: string;
  cardAccentBorder: string;
  subtitle: string;
}

export const KANBAN_LANE_THEMES: Record<'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE', KanbanLaneTheme> = {
  TODO: {
    headerBg: 'bg-[#E0F2FE] dark:bg-[#143B52]/75',
    bodyBg: 'bg-[#F0F9FF]/65 dark:bg-[#102533]/45',
    dotColor: 'bg-[#0284C7] dark:bg-[#38BDF8]',
    badgeBg: 'bg-white/90 text-[#075985] dark:bg-[#0B2230] dark:text-[#BAE6FD]',
    cardAccentBorder: 'border-l-[#0284C7] dark:border-l-[#38BDF8]',
    subtitle: 'Antrean & Hold'
  },
  IN_PROGRESS: {
    headerBg: 'bg-[#FEF3C7] dark:bg-[#4A2B11]/75',
    bodyBg: 'bg-[#FFFBEB]/65 dark:bg-[#291A0B]/40',
    dotColor: 'bg-[#D97706] dark:bg-[#FBBF24]',
    badgeBg: 'bg-white/90 text-[#78350F] dark:bg-[#2B1707] dark:text-[#FDE68A]',
    cardAccentBorder: 'border-l-[#D97706] dark:border-l-[#FBBF24]',
    subtitle: 'Sedang Dikerjakan'
  },
  IN_REVIEW: {
    headerBg: 'bg-[#F3E8FF] dark:bg-[#3B1F5C]/75',
    bodyBg: 'bg-[#FAF5FF]/65 dark:bg-[#231436]/45',
    dotColor: 'bg-[#7C3AED] dark:bg-[#C084FC]',
    badgeBg: 'bg-white/90 text-[#581C87] dark:bg-[#231038] dark:text-[#E9D5FF]',
    cardAccentBorder: 'border-l-[#7C3AED] dark:border-l-[#C084FC]',
    subtitle: 'Finishing & Revisi'
  },
  DONE: {
    headerBg: 'bg-[#D1FAE5] dark:bg-[#164639]/75',
    bodyBg: 'bg-[#ECFDF5]/60 dark:bg-[#102B24]/45',
    dotColor: 'bg-[#059669] dark:bg-[#34D399]',
    badgeBg: 'bg-white/90 text-[#064E3B] dark:bg-[#0C2921] dark:text-[#A7F3D0]',
    cardAccentBorder: 'border-l-[#059669] dark:border-l-[#34D399]',
    subtitle: 'Selesai Terverifikasi'
  }
};
