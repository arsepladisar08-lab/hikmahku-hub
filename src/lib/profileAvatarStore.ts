import { useEffect, useState } from 'react';

export type CharacterArchetype = 'auto' | 'glasses' | 'headphones' | 'beret' | 'sprout' | 'star' | 'hoodie';

export interface UserProfileCustomization {
  photoDataUrl?: string;
  characterStyle?: CharacterArchetype;
  tagline?: string;
  updatedAt?: string;
}

const STORAGE_KEY = 'hikmahku_hub_profile_avatars_v1';
const UPDATE_EVENT = 'hikmahku:profile-avatar-updated';

type ProfileMap = Record<string, UserProfileCustomization>;

function normalizeKey(value?: string): string {
  return String(value || '').trim().toLowerCase();
}

function readMap(): ProfileMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ProfileMap) : {};
  } catch {
    return {};
  }
}

function writeMap(map: ProfileMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
  } catch {
    // Ignore quota errors gracefully
  }
}

/** Retrieve saved profile customization by email first, falling back to full_name */
export function getMemberProfileCustomization(
  name?: string,
  email?: string
): UserProfileCustomization | null {
  const map = readMap();
  const eKey = normalizeKey(email);
  if (eKey && map[`email:${eKey}`]) return map[`email:${eKey}`];
  const nKey = normalizeKey(name);
  if (nKey && map[`name:${nKey}`]) return map[`name:${nKey}`];
  return null;
}

/** Save customization under both email and name keys so every surface (Tasks, Kanban, Sidebar, Activity) updates in sync */
export function saveMemberProfileCustomization(
  identity: { name?: string; email?: string },
  patch: UserProfileCustomization
): void {
  const map = readMap();
  const next: UserProfileCustomization = {
    ...getMemberProfileCustomization(identity.name, identity.email),
    ...patch,
    updatedAt: new Date().toISOString()
  };
  const eKey = normalizeKey(identity.email);
  const nKey = normalizeKey(identity.name);
  if (eKey) map[`email:${eKey}`] = next;
  if (nKey) map[`name:${nKey}`] = next;
  writeMap(map);
}

export function clearMemberProfilePhoto(identity: { name?: string; email?: string }): void {
  const current = getMemberProfileCustomization(identity.name, identity.email) || {};
  saveMemberProfileCustomization(identity, {
    ...current,
    photoDataUrl: undefined
  });
}

/** Deterministic character archetype derived from member's name when set to 'auto' */
export function resolveCharacterArchetype(
  name?: string,
  override?: CharacterArchetype
): Exclude<CharacterArchetype, 'auto'> {
  if (override && override !== 'auto') return override;
  const archetypes: Array<Exclude<CharacterArchetype, 'auto'>> = [
    'glasses',
    'headphones',
    'beret',
    'sprout',
    'star',
    'hoodie'
  ];
  const clean = normalizeKey(name) || 'tim';
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 37 + clean.charCodeAt(i)) >>> 0;
  }
  return archetypes[hash % archetypes.length];
}

/** Compress & center-crop uploaded image file into a lightweight 192x192 DataURL */
export function compressProfileImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        try {
          const webp = canvas.toDataURL('image/webp', 0.85);
          if (webp.startsWith('data:image/webp')) {
            resolve(webp);
            return;
          }
        } catch {
          // fallback to jpeg
        }
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/** React hook to re-render components automatically whenever any profile avatar is customized */
export function useProfileAvatarVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const handler = () => setVersion((v) => v + 1);
    window.addEventListener(UPDATE_EVENT, handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener(UPDATE_EVENT, handler);
      window.removeEventListener('storage', handler);
    };
  }, []);
  return version;
}

/** Hydrate local profile cache from Google Sheets ALLOWLIST (team.list) so teammates see each other's avatars across devices */
export function hydrateTeamProfilesFromServer(
  team: Array<{ full_name?: string; email?: string; avatar_url?: string; avatar_style?: string; tagline?: string }>
): void {
  if (!Array.isArray(team) || team.length === 0) return;
  const map = readMap();
  let changed = false;
  const validStyles: CharacterArchetype[] = ['auto', 'glasses', 'headphones', 'beret', 'sprout', 'star', 'hoodie'];

  for (const m of team) {
    const hasServerData =
      typeof m.avatar_url === 'string' ||
      typeof m.avatar_style === 'string' ||
      typeof m.tagline === 'string';
    if (!hasServerData) continue;

    const eKey = normalizeKey(m.email);
    const nKey = normalizeKey(m.full_name);
    const rawStyle = String(m.avatar_style || 'auto').trim().toLowerCase() as CharacterArchetype;
    const style: CharacterArchetype = validStyles.includes(rawStyle) ? rawStyle : 'auto';
    const next: UserProfileCustomization = {
      photoDataUrl: m.avatar_url ? String(m.avatar_url).trim() : undefined,
      characterStyle: style,
      tagline: m.tagline ? String(m.tagline).trim() : ''
    };

    const existing = (eKey && map[`email:${eKey}`]) || (nKey && map[`name:${nKey}`]);
    if (
      !existing ||
      existing.photoDataUrl !== next.photoDataUrl ||
      existing.characterStyle !== next.characterStyle ||
      existing.tagline !== next.tagline
    ) {
      if (eKey) map[`email:${eKey}`] = next;
      if (nKey) map[`name:${nKey}`] = next;
      changed = true;
    }
  }

  if (changed) {
    writeMap(map);
  }
}
