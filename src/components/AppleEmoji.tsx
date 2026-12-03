'use client';

import React from 'react';
import { getAppleEmojiUrl, resolveAppleUnified } from '@/lib/emoji';

interface AppleEmojiImgProps {
  emoji: string;
  unified?: string;
  size?: number;
  className?: string;
}

export function AppleEmojiImg({ emoji, unified, size = 18, className = '' }: AppleEmojiImgProps) {
  const resolved = unified || resolveAppleUnified(emoji);
  const [failed, setFailed] = React.useState(false);

  if (!resolved || failed) {
    return <span className={className}>{emoji}</span>;
  }

  return (
    <img
      src={getAppleEmojiUrl(resolved)}
      alt={emoji}
      width={size}
      height={size}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      className={`inline-block align-[-0.2em] select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

interface RichTextProps {
  text: string;
  onTagClick?: (tag: string) => void;
  onMentionClick?: (username: string) => void;
}

const TOKEN_REGEX = /(#[\p{L}\p{N}_]+|@[a-zA-Z0-9_]+|\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)/gu;

export function RichText({ text, onTagClick, onMentionClick }: RichTextProps) {
  if (!text) return null;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  const regex = new RegExp(TOKEN_REGEX.source, 'gu');
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${match.index}-${token}`;

    if (token.startsWith('#')) {
      const cleanTag = token.slice(1);
      nodes.push(
        <button
          key={key}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTagClick?.(cleanTag);
          }}
          className="text-indigo-400 hover:text-indigo-300 hover:underline font-medium transition-colors cursor-pointer"
        >
          {token}
        </button>
      );
    } else if (token.startsWith('@')) {
      const username = token.slice(1).toLowerCase();
      nodes.push(
        <button
          key={key}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onMentionClick?.(username);
          }}
          className="text-sky-400 hover:text-sky-300 hover:underline font-medium transition-colors cursor-pointer"
        >
          {token}
        </button>
      );
    } else {
      nodes.push(<AppleEmojiImg key={key} emoji={token} size={18} className="mx-[1px]" />);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <span className="whitespace-pre-wrap break-words leading-relaxed">{nodes}</span>;
}
