import React from 'react';
import { getMemberAvatarStyle } from '../lib/visualPalette';
import {
  getMemberProfileCustomization,
  resolveCharacterArchetype,
  useProfileAvatarVersion,
  type CharacterArchetype
} from '../lib/profileAvatarStore';

export type MemberAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface MemberAvatarProps {
  name?: string;
  email?: string;
  size?: MemberAvatarSize;
  overridePhotoUrl?: string | null;
  overrideArchetype?: CharacterArchetype;
  className?: string;
  title?: string;
}

const SIZE_CLASSES: Record<MemberAvatarSize, string> = {
  xs: 'h-5 w-5',
  sm: 'h-6 w-6',
  md: 'h-7 w-7',
  lg: 'h-10 w-10',
  xl: 'h-20 w-20'
};

/** Illustrated SVG character icon matched to team member name */
const CharacterSvg: React.FC<{ archetype: Exclude<CharacterArchetype, 'auto'> }> = ({ archetype }) => {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
      {/* Subtle shoulders */}
      <path d="M9 37c1.5-6 6-9 11-9s9.5 3 11 9" fill="currentColor" opacity="0.22" />
      {/* Friendly head silhouette */}
      <circle cx="20" cy="20" r="8.5" fill="currentColor" opacity="0.16" />
      <circle cx="20" cy="20" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      {/* Expressive eyes + warm smile */}
      <circle cx="17" cy="19.5" r="1.25" fill="currentColor" />
      <circle cx="23" cy="19.5" r="1.25" fill="currentColor" />
      <path
        d="M17 23.2c1.2 1.3 4.8 1.3 6 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Character-specific signature accessory */}
      {archetype === 'glasses' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="13.5" y="17.2" width="5.2" height="4.2" rx="1.4" />
          <rect x="21.3" y="17.2" width="5.2" height="4.2" rx="1.4" />
          <path d="M18.7 19.2h2.6" />
        </g>
      )}

      {archetype === 'headphones' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M10.5 20a9.5 9.5 0 0 1 19 0" />
          <rect x="8.8" y="18.2" width="3" height="5.4" rx="1.3" fill="currentColor" />
          <rect x="28.2" y="18.2" width="3" height="5.4" rx="1.3" fill="currentColor" />
        </g>
      )}

      {archetype === 'beret' && (
        <g fill="currentColor">
          <path d="M11 14.5c2-4.6 15.5-5.6 18-1.4-4 1.6-13.5 1.8-18 1.4Z" opacity="0.88" />
          <path d="M20 9.4l1.2-2.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {archetype === 'sprout' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M20 11.4V7.2" />
          <path d="M20 9.4c-2.6-2.4-5.2-1.8-5 1 1.6.7 3.6.3 5-1Z" fill="currentColor" opacity="0.85" />
          <path d="M20 8.8c2.6-2.4 5.2-1.8 5 1-1.6.7-3.6.3-5-1Z" fill="currentColor" opacity="0.85" />
        </g>
      )}

      {archetype === 'star' && (
        <g fill="currentColor">
          <path d="M20 5.8l1.2 2.4 2.6.4-1.9 1.8.4 2.6L20 11.7 17.7 13l.4-2.6-1.9-1.8 2.6-.4L20 5.8Z" />
        </g>
      )}

      {archetype === 'hoodie' && (
        <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <path d="M10.5 23.5c-1.8-6.5 1.5-13.5 9.5-13.5s11.3 7 9.5 13.5" />
          <path d="M16.5 29.5v4.5M23.5 29.5v4.5" strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
};

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  name,
  email,
  size = 'sm',
  overridePhotoUrl,
  overrideArchetype,
  className = '',
  title
}) => {
  // Subscribe to live profile updates across the entire app
  useProfileAvatarVersion();

  const displayName = String(name || email || 'Tim').trim();
  const saved = getMemberProfileCustomization(displayName, email);
  const photoUrl = overridePhotoUrl !== undefined ? overridePhotoUrl : saved?.photoDataUrl;
  const av = getMemberAvatarStyle(displayName);
  const archetype = resolveCharacterArchetype(
    displayName,
    overrideArchetype ?? saved?.characterStyle
  );

  return (
    <span
      title={title || displayName}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-light-outline dark:border-dark-outline ${SIZE_CLASSES[size]} ${av.bgClass} ${av.textClass} ${className}`}
    >
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={displayName}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <CharacterSvg archetype={archetype} />
      )}
    </span>
  );
};
