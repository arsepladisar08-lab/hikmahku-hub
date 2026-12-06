import type { ActivityCommentRecord, Role } from '../types/contract';

export type InspirationCategory = 'Quotes' | 'Visual' | 'Hiburan';
export type InspirationTone = 'forest' | 'lime' | 'cream' | 'lavender' | 'sky';

export interface InspirationPostPayload {
  id: string;
  category: InspirationCategory;
  title: string;
  body: string;
  subtitle?: string;
  badge?: string;
  tone: InspirationTone;
  author_name: string;
  author_email: string;
  created_at: string;
}

export interface InspirationDeletePayload {
  target_id: string;
}

export interface InspirationReactPayload {
  target_id: string;
  action: 'add' | 'remove';
  reactor_email: string;
  reactor_name: string;
}

export interface CuratedInspirationSeed {
  id: string;
  category: InspirationCategory;
  title: string;
  body: string;
  subtitle: string;
  badge: string;
  tone: InspirationTone;
  author_name: string;
  author_email: string;
  base_likes: number;
  created_at: string;
}

export interface DerivedInspirationItem {
  id: string;
  category: InspirationCategory;
  title: string;
  body: string;
  subtitle: string;
  badge: string;
  tone: InspirationTone;
  author_name: string;
  author_email: string;
  created_at: string;
  isUserContributed: boolean;
  likesCount: number;
  likedByMe: boolean;
  reactors: string[];
  canDelete: boolean;
}

export interface InspirationBoardSnapshot {
  items: DerivedInspirationItem[];
  participants: Array<{ email: string; name: string }>;
  totalInteractions: number;
}

export const INSPO_POST_PREFIX = '[INSPO_POST]';
export const INSPO_DEL_PREFIX = '[INSPO_DEL]';
export const INSPO_REACT_PREFIX = '[INSPO_REACT]';
export const INSPO_ENTITY_ID = 'INSPO_BOARD';
export const INSPO_BROADCAST_CHANNEL = 'hikmahku-inspo-live-v1';

export const CURATED_INSPIRATION_SEEDS: CuratedInspirationSeed[] = [
  {
    id: 'curated-ihsan',
    category: 'Quotes',
    title: 'Karya Terbaik Dimulai dari Niat yang Lurus',
    body: '“Sesungguhnya Allah mencintai seseorang yang apabila mengerjakan sesuatu, ia mengerjakannya dengan itqan (rapi, teliti, dan profesional).”',
    subtitle: 'Semangat Itqan • Tim Multimedia & Teknologi',
    badge: 'Quote Utama',
    tone: 'forest',
    author_name: 'Editorial Hikmahku',
    author_email: 'editorial@hikmahku.internal',
    base_likes: 6,
    created_at: '2026-01-01T08:00:00.000Z'
  },
  {
    id: 'curated-render',
    category: 'Hiburan',
    title: 'Aturan Emas Saat Render 99%',
    body: 'Jangan menatap progress bar After Effects terlalu lama—tarik napas, minum air putih, dan regangkan bahu 2 menit. Hasilnya tetap selesai lebih cepat dari stres!',
    subtitle: 'Mood Booster • Studio Break',
    badge: 'Relate Tim',
    tone: 'lime',
    author_name: 'Komunitas Kreatif',
    author_email: 'kreatif@hikmahku.internal',
    base_likes: 5,
    created_at: '2026-01-01T07:50:00.000Z'
  },
  {
    id: 'curated-visual-palette',
    category: 'Visual',
    title: 'Harmoni Visual: Kontras Jelas, Pesan Sampai',
    body: 'Satu focal point kuat + ruang bernapas 30% membuat visual edukasi lebih mudah diingat santri dan audiens dalam 3 detik pertama.',
    subtitle: 'Referensi Desain • Tipografi & Ruang',
    badge: 'Visual Note',
    tone: 'lavender',
    author_name: 'Design Lab',
    author_email: 'design@hikmahku.internal',
    base_likes: 4,
    created_at: '2026-01-01T07:40:00.000Z'
  },
  {
    id: 'curated-progress',
    category: 'Quotes',
    title: 'Konsisten 1% Setiap Hari',
    body: '“Karya besar bukan lahir dari begadang semalam, tetapi dari keberanian menyelesaikan satu tugas penting hari ini dengan penuh kesungguhan.”',
    subtitle: 'Pengingat Harian • Ritme Kerja Sehat',
    badge: 'Motivasi',
    tone: 'cream',
    author_name: 'Lead Produksi',
    author_email: 'lead@hikmahku.internal',
    base_likes: 4,
    created_at: '2026-01-01T07:30:00.000Z'
  }
];

export function encodeInspoPost(payload: InspirationPostPayload): string {
  return `${INSPO_POST_PREFIX}${JSON.stringify(payload)}`;
}

export function encodeInspoDelete(payload: InspirationDeletePayload): string {
  return `${INSPO_DEL_PREFIX}${JSON.stringify(payload)}`;
}

export function encodeInspoReact(payload: InspirationReactPayload): string {
  return `${INSPO_REACT_PREFIX}${JSON.stringify(payload)}`;
}

export function isInspirationSystemComment(body: string | null | undefined): boolean {
  const s = String(body || '');
  return (
    s.startsWith(INSPO_POST_PREFIX) ||
    s.startsWith(INSPO_DEL_PREFIX) ||
    s.startsWith(INSPO_REACT_PREFIX)
  );
}

export function formatInspirationActivityLabel(body: string): string | null {
  const s = String(body || '');
  if (s.startsWith(INSPO_POST_PREFIX)) {
    try {
      const parsed = JSON.parse(s.slice(INSPO_POST_PREFIX.length)) as Partial<InspirationPostPayload>;
      return `Menambahkan inspirasi (${parsed.category || 'Quotes'}): "${parsed.title || parsed.body || ''}"`;
    } catch {
      return 'Menambahkan kartu baru di Papan Inspirasi & Quotes';
    }
  }
  if (s.startsWith(INSPO_DEL_PREFIX)) {
    return 'Menarik/menghapus kartu miliknya dari Papan Inspirasi & Quotes';
  }
  if (s.startsWith(INSPO_REACT_PREFIX)) {
    try {
      const parsed = JSON.parse(s.slice(INSPO_REACT_PREFIX.length)) as Partial<InspirationReactPayload>;
      return parsed.action === 'remove'
        ? 'Membatalkan dukungan di Papan Inspirasi & Quotes'
        : 'Menyukai & menyemangati kartu di Papan Inspirasi & Quotes';
    } catch {
      return 'Berinteraksi di Papan Inspirasi & Quotes';
    }
  }
  return null;
}

export type ParsedInspoEvent =
  | { kind: 'post'; created_at: string; payload: InspirationPostPayload }
  | { kind: 'delete'; created_at: string; payload: InspirationDeletePayload; actor_email: string }
  | { kind: 'react'; created_at: string; payload: InspirationReactPayload };

export function parseInspoEventFromComment(
  record: Pick<ActivityCommentRecord, 'body' | 'created_at' | 'actor_email' | 'actor_name'>
): ParsedInspoEvent | null {
  const body = String(record.body || '');
  const createdAt = record.created_at || new Date(0).toISOString();

  if (body.startsWith(INSPO_POST_PREFIX)) {
    try {
      const raw = JSON.parse(body.slice(INSPO_POST_PREFIX.length)) as Partial<InspirationPostPayload>;
      if (!raw.id || (!raw.title && !raw.body)) return null;
      const category: InspirationCategory =
        raw.category === 'Visual' || raw.category === 'Hiburan' ? raw.category : 'Quotes';
      const tone: InspirationTone =
        raw.tone === 'forest' ||
        raw.tone === 'lime' ||
        raw.tone === 'cream' ||
        raw.tone === 'lavender' ||
        raw.tone === 'sky'
          ? raw.tone
          : 'cream';
      return {
        kind: 'post',
        created_at: raw.created_at || createdAt,
        payload: {
          id: String(raw.id),
          category,
          title: String(raw.title || '').trim(),
          body: String(raw.body || '').trim(),
          subtitle: String(raw.subtitle || '').trim() || undefined,
          badge: String(raw.badge || '').trim() || undefined,
          tone,
          author_name: String(raw.author_name || record.actor_name || 'Rekan Tim').trim(),
          author_email: String(raw.author_email || record.actor_email || '').trim().toLowerCase(),
          created_at: raw.created_at || createdAt
        }
      };
    } catch {
      return null;
    }
  }

  if (body.startsWith(INSPO_DEL_PREFIX)) {
    try {
      const raw = JSON.parse(body.slice(INSPO_DEL_PREFIX.length)) as Partial<InspirationDeletePayload>;
      if (!raw.target_id) return null;
      return {
        kind: 'delete',
        created_at: createdAt,
        payload: { target_id: String(raw.target_id) },
        actor_email: String(record.actor_email || '').trim().toLowerCase()
      };
    } catch {
      return null;
    }
  }

  if (body.startsWith(INSPO_REACT_PREFIX)) {
    try {
      const raw = JSON.parse(body.slice(INSPO_REACT_PREFIX.length)) as Partial<InspirationReactPayload>;
      if (!raw.target_id) return null;
      const email = String(raw.reactor_email || record.actor_email || '').trim().toLowerCase();
      if (!email) return null;
      return {
        kind: 'react',
        created_at: createdAt,
        payload: {
          target_id: String(raw.target_id),
          action: raw.action === 'remove' ? 'remove' : 'add',
          reactor_email: email,
          reactor_name: String(raw.reactor_name || record.actor_name || email.split('@')[0]).trim()
        }
      };
    } catch {
      return null;
    }
  }

  return null;
}

export function deriveInspirationBoard(params: {
  curatedSeeds?: CuratedInspirationSeed[];
  activityRecords: Array<Pick<ActivityCommentRecord, 'body' | 'created_at' | 'actor_email' | 'actor_name'>>;
  optimisticEvents?: ParsedInspoEvent[];
  currentUserEmail: string;
  currentUserRole?: Role;
}): InspirationBoardSnapshot {
  const {
    curatedSeeds = CURATED_INSPIRATION_SEEDS,
    activityRecords,
    optimisticEvents = [],
    currentUserEmail,
    currentUserRole
  } = params;

  const meEmail = currentUserEmail.trim().toLowerCase();
  const isModerator = currentUserRole === 'ADMIN' || currentUserRole === 'LEAD';

  const parsed: ParsedInspoEvent[] = [];
  for (const rec of activityRecords) {
    const ev = parseInspoEventFromComment(rec);
    if (ev) parsed.push(ev);
  }
  for (const opt of optimisticEvents) {
    parsed.push(opt);
  }

  // Chronological order (oldest -> newest) so latest add/remove or delete deterministically wins
  parsed.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

  const userPosts = new Map<string, InspirationPostPayload>();
  const deletedIds = new Set<string>();
  const reactionMap = new Map<string, Map<string, string>>(); // target_id -> Map<email, name>
  const participantMap = new Map<string, string>(); // email -> name

  for (const ev of parsed) {
    if (ev.kind === 'post') {
      userPosts.set(ev.payload.id, ev.payload);
      if (ev.payload.author_email) {
        participantMap.set(ev.payload.author_email, ev.payload.author_name);
      }
    } else if (ev.kind === 'delete') {
      deletedIds.add(ev.payload.target_id);
    } else if (ev.kind === 'react') {
      const { target_id, action, reactor_email, reactor_name } = ev.payload;
      if (!reactionMap.has(target_id)) {
        reactionMap.set(target_id, new Map());
      }
      const map = reactionMap.get(target_id)!;
      if (action === 'add') {
        map.set(reactor_email, reactor_name);
      } else {
        map.delete(reactor_email);
      }
    }
  }

  // Build active participants from surviving user posts + active reactions
  const activeParticipants = new Map<string, string>();
  const derivedUserItems: DerivedInspirationItem[] = [];

  for (const post of userPosts.values()) {
    if (deletedIds.has(post.id)) continue;
    if (post.author_email) {
      activeParticipants.set(post.author_email, post.author_name);
    }
    const reactorsMap = reactionMap.get(post.id) || new Map<string, string>();
    for (const [rEmail, rName] of reactorsMap.entries()) {
      activeParticipants.set(rEmail, rName);
    }
    derivedUserItems.push({
      id: post.id,
      category: post.category,
      title: post.title,
      body: post.body,
      subtitle: post.subtitle || `Dibagikan oleh ${post.author_name}`,
      badge: post.badge || 'Kontribusi Tim',
      tone: post.tone,
      author_name: post.author_name,
      author_email: post.author_email,
      created_at: post.created_at,
      isUserContributed: true,
      likesCount: reactorsMap.size,
      likedByMe: Boolean(meEmail && reactorsMap.has(meEmail)),
      reactors: Array.from(reactorsMap.values()),
      canDelete: Boolean((meEmail && post.author_email === meEmail) || isModerator)
    });
  }

  // Sort user posts newest first
  derivedUserItems.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  const derivedCuratedItems: DerivedInspirationItem[] = curatedSeeds
    .filter((seed) => !deletedIds.has(seed.id))
    .map((seed) => {
      const reactorsMap = reactionMap.get(seed.id) || new Map<string, string>();
      for (const [rEmail, rName] of reactorsMap.entries()) {
        activeParticipants.set(rEmail, rName);
      }
      return {
        id: seed.id,
        category: seed.category,
        title: seed.title,
        body: seed.body,
        subtitle: seed.subtitle,
        badge: seed.badge,
        tone: seed.tone,
        author_name: seed.author_name,
        author_email: seed.author_email,
        created_at: seed.created_at,
        isUserContributed: false,
        likesCount: seed.base_likes + reactorsMap.size,
        likedByMe: Boolean(meEmail && reactorsMap.has(meEmail)),
        reactors: Array.from(reactorsMap.values()),
        canDelete: false
      };
    });

  const items = [...derivedUserItems, ...derivedCuratedItems];
  const participants = Array.from(activeParticipants.entries()).map(([email, name]) => ({ email, name }));
  const totalInteractions =
    derivedUserItems.length +
    Array.from(reactionMap.entries()).reduce((acc, [targetId, m]) => {
      if (deletedIds.has(targetId)) return acc;
      return acc + m.size;
    }, 0);

  return {
    items,
    participants,
    totalInteractions
  };
}
