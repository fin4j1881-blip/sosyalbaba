'use client';

import React from 'react';
import { BadgeCheck } from 'lucide-react';

interface AvatarProps {
  name: string;
  color?: string;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-sm',
  md: 'w-11 h-11 text-base',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl',
};

export function Avatar({ name, color = '#6366f1', avatarUrl, size = 'md', className = '' }: AvatarProps) {
  const initials = (name || 'SB')
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-full shrink-0 flex items-center justify-center font-bold text-white shadow-inner overflow-hidden ring-2 ring-white/10 ${className}`}
      style={{ background: avatarUrl ? undefined : color }}
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt={name} className="w-full h-full object-cover" />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
}

export function VerifiedBadge({ size = 15 }: { size?: number }) {
  return (
    <span title="Doğrulanmış Hesap" className="inline-flex items-center text-sky-400 shrink-0">
      <BadgeCheck size={size} className="fill-sky-400/20" />
    </span>
  );
}
