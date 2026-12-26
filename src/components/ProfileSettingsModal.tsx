import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import type { SessionUser } from '../types/contract';
import { callGas, isEnvelopeOk } from '../lib/gasClient';
import { MemberAvatar } from './MemberAvatar';
import {
  clearMemberProfilePhoto,
  compressProfileImageFile,
  getMemberProfileCustomization,
  saveMemberProfileCustomization,
  type CharacterArchetype
} from '../lib/profileAvatarStore';

interface ProfileSettingsModalProps {
  open: boolean;
  user: SessionUser;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

const ARCHETYPE_OPTIONS: Array<{ id: CharacterArchetype; label: string }> = [
  { id: 'auto', label: 'Otomatis (Nama)' },
  { id: 'glasses', label: 'Kacamata' },
  { id: 'headphones', label: 'Headphone' },
  { id: 'beret', label: 'Baret Kreatif' },
  { id: 'sprout', label: 'Tunas Hijau' },
  { id: 'star', label: 'Bintang' },
  { id: 'hoodie', label: 'Hoodie Santai' }
];

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  open,
  user,
  onClose,
  onSaved
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [characterStyle, setCharacterStyle] = useState<CharacterArchetype>('auto');
  const [tagline, setTagline] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const saved = getMemberProfileCustomization(user.full_name, user.email);
    setPhotoDataUrl(saved?.photoDataUrl);
    setCharacterStyle(saved?.characterStyle || 'auto');
    setTagline(saved?.tagline || '');
    setError('');
  }, [open, user.full_name, user.email]);

  if (!open) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran file maksimal 5 MB.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const compressed = await compressProfileImageFile(file);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto profil.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');

    saveMemberProfileCustomization(
      { name: user.full_name, email: user.email },
      {
        photoDataUrl,
        characterStyle,
        tagline: tagline.trim()
      }
    );

    try {
      const res = await callGas('profile.update', {
        avatar_url: photoDataUrl || '',
        avatar_style: characterStyle,
        tagline: tagline.trim()
      });
      if (isEnvelopeOk(res)) {
        onSaved?.('Profil & avatar tersimpan ke Google Sheets untuk seluruh tim!');
      } else {
        onSaved?.('Profil tersimpan lokal (deploy code.gs terbaru untuk sinkron lintas perangkat).');
      }
    } catch {
      onSaved?.('Profil tersimpan lokal di perangkat ini.');
    } finally {
      setSaving(false);
      onClose();
    }
  }

  function handleRemovePhoto() {
    setPhotoDataUrl(undefined);
    clearMemberProfilePhoto({ name: user.full_name, email: user.email });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kustomisasi Profil Tim"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSave(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col gap-5 overflow-hidden rounded-[22px] border-2 border-light-outline bg-light-surface p-5 nb-shadow-md dark:border-dark-outline dark:bg-dark-surface sm:p-6"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full border border-light-outline bg-accent px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-on-accent">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Kustomisasi Profil
            </span>
            <h2 className="mt-1 font-display text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
              {user.full_name}
            </h2>
            <p className="text-xs font-semibold text-light-helper dark:text-dark-helper">
              {user.email} • {user.role}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal profil"
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-light-outline bg-light-surface-variant text-light-on-surface hover:bg-light-danger-soft dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Live Avatar Preview & Upload Controls */}
        <div className="flex flex-col items-center gap-3 rounded-[16px] border-2 border-light-outline/30 bg-light-surface-variant/65 p-4 dark:border-dark-outline dark:bg-dark-surface-variant/65">
          <div className="relative">
            <MemberAvatar
              name={user.full_name}
              email={user.email}
              size="xl"
              overridePhotoUrl={photoDataUrl ?? null}
              overrideArchetype={characterStyle}
              className="border-2 nb-shadow-sm"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Unggah foto profil"
              className="nb-press absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-light-outline bg-accent text-on-accent nb-shadow-sm"
            >
              <Camera className="h-4 w-4" />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="nb-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-light-surface px-3.5 py-1 text-xs font-bold text-light-on-surface nb-shadow-sm hover:bg-light-accent-soft dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{uploading ? 'Memproses...' : photoDataUrl ? 'Ganti Foto' : 'Unggah Foto Profil'}</span>
            </button>

            {photoDataUrl && (
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-light-danger-soft px-3 py-1 text-xs font-bold text-light-on-danger-soft dark:border-dark-outline dark:bg-dark-danger-soft dark:text-dark-on-danger-soft"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pakai Karakter Default</span>
              </button>
            )}
          </div>

          {error && (
            <p className="text-center text-xs font-bold text-rose-600 dark:text-rose-400">{error}</p>
          )}
        </div>

        {/* Default Character Avatar Picker */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
              Ikon Karakter Default (jika tanpa foto)
            </label>
            {characterStyle !== 'auto' && (
              <button
                type="button"
                onClick={() => setCharacterStyle('auto')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-light-helper hover:text-light-on-surface dark:text-dark-helper"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Otomatis</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ARCHETYPE_OPTIONS.map((opt) => {
              const selected = characterStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setCharacterStyle(opt.id);
                    if (photoDataUrl) setPhotoDataUrl(undefined);
                  }}
                  className={`flex items-center gap-2 rounded-[12px] border-2 px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                    selected && !photoDataUrl
                      ? 'border-light-outline bg-light-primary text-accent dark:border-dark-outline dark:bg-dark-forest'
                      : 'border-light-outline/30 bg-light-surface-variant text-light-on-surface hover:border-light-outline dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface'
                  }`}
                >
                  <MemberAvatar
                    name={user.full_name}
                    email={user.email}
                    size="sm"
                    overridePhotoUrl={null}
                    overrideArchetype={opt.id}
                  />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Short Status / Bio */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-tagline" className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
            Status Singkat (opsional)
          </label>
          <input
            id="profile-tagline"
            type="text"
            maxLength={48}
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Misal: Fokus edit animasi minggu ini"
            className="min-h-[40px] w-full rounded-[12px] border-2 border-light-outline bg-light-surface px-3 py-2 text-xs font-semibold text-light-on-surface placeholder:text-light-helper dark:border-dark-outline dark:bg-dark-surface-variant dark:text-dark-on-surface dark:placeholder:text-dark-helper"
          />
        </div>

        <footer className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-full border-2 border-light-outline bg-light-surface px-4 py-1.5 text-xs font-bold text-light-on-surface hover:bg-light-surface-variant dark:border-dark-outline dark:bg-dark-surface dark:text-dark-on-surface"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || uploading}
            className="nb-press disabled:opacity-50 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 border-light-outline bg-accent px-5 py-1.5 text-xs font-bold text-on-accent nb-shadow-sm"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Profil'}</span>
          </button>
        </footer>
      </form>
    </div>
  );
};
