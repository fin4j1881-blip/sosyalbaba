'use client';

import React, { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { EmojiStyle, Theme, type EmojiClickData } from 'emoji-picker-react';
import { TR_EMOJI_CATEGORIES } from '@/lib/emoji';

const EmojiPicker = dynamic(() => import('emoji-picker-react'), {
  ssr: false,
  loading: () => (
    <div className="w-[330px] h-[390px] rounded-2xl bg-[#111827] border border-white/10 flex items-center justify-center text-xs text-slate-400">
      Apple Emoji klavyesi yükleniyor...
    </div>
  ),
});

interface EmojiPickerPopoverProps {
  open: boolean;
  onClose: () => void;
  onSelect: (emojiData: { emoji: string; unified: string }) => void;
  align?: 'left' | 'right';
}

export function EmojiPickerPopover({ open, onClose, onSelect, align = 'left' }: EmojiPickerPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={ref}
      onClick={(e) => e.stopPropagation()}
      className={`absolute z-50 mt-2 shadow-2xl shadow-black/70 rounded-2xl overflow-hidden border border-white/10 ${
        align === 'right' ? 'right-0' : 'left-0'
      }`}
    >
      <EmojiPicker
        emojiStyle={EmojiStyle.APPLE}
        theme={Theme.DARK}
        lazyLoadEmojis={true}
        searchPlaceHolder="Apple emoji ara..."
        categories={TR_EMOJI_CATEGORIES}
        previewConfig={{ showPreview: false }}
        skinTonesDisabled={false}
        width={330}
        height={390}
        onEmojiClick={(data: EmojiClickData) => {
          onSelect({ emoji: data.emoji, unified: data.unified });
        }}
      />
    </div>
  );
}
