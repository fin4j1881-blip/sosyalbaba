'use client';

import React, { useState } from 'react';
import { Plus, X, Sparkles } from 'lucide-react';
import type { Story, User } from '@/lib/types';
import { apiFetch } from '@/lib/api';
import { formatRelativeTime } from '@/lib/emoji';
import { Avatar, VerifiedBadge } from './Avatar';
import { RichText } from './AppleEmoji';

interface StoriesBarProps {
  stories: Story[];
  user: User | null;
  onRequireAuth: () => void;
  onStoryCreated: (story: Story) => void;
}

const GRADIENTS = [
  'linear-gradient(135deg, #4f46e5 0%, #9333ea 50%, #ec4899 100%)',
  'linear-gradient(135deg, #f59e0b 0%, #ef4444 50%, #db2777 100%)',
  'linear-gradient(135deg, #065f46 0%, #10b981 55%, #06b6d4 100%)',
  'linear-gradient(135deg, #0f172a 0%, #3b82f6 50%, #8b5cf6 100%)',
];

export function StoriesBar({ stories, user, onRequireAuth, onStoryCreated }: StoriesBarProps) {
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [creating, setCreating] = useState(false);
  const [caption, setCaption] = useState('');
  const [gradient, setGradient] = useState(GRADIENTS[0]);
  const [saving, setSaving] = useState(false);

  async function submitStory(e: React.FormEvent) {
    e.preventDefault();
    if (!caption.trim()) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ story: Story }>('/api/stories', {
        method: 'POST',
        json: { caption: caption.trim(), bg_gradient: gradient },
      });
      onStoryCreated(res.story);
      setCaption('');
      setCreating(false);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Hikaye paylaşılamadı');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="rounded-2xl bg-slate-900/65 border border-white/10 backdrop-blur-xl p-3.5 mb-4">
        <div className="flex items-center gap-3 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => (user ? setCreating(true) : onRequireAuth())}
            className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
          >
            <div className="w-16 h-16 rounded-full p-[2px] bg-gradient-to-tr from-indigo-500/60 to-amber-500/60 group-hover:from-indigo-400 group-hover:to-amber-400 transition-all">
              <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center">
                <Plus size={22} className="text-indigo-400 group-hover:scale-110 transition-transform" />
              </div>
            </div>
            <span className="text-[11px] font-medium text-slate-300 max-w-[68px] truncate">Hikaye Ekle</span>
          </button>

          {stories.map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setActiveStory(story)}
              className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
            >
              <div className="w-16 h-16 rounded-full p-[2.5px] bg-gradient-to-tr from-amber-500 via-pink-500 to-indigo-500 group-hover:scale-105 transition-transform">
                <div className="w-full h-full rounded-full bg-slate-950 p-[2px] flex items-center justify-center">
                  <Avatar
                    name={story.display_name}
                    color={story.avatar_color}
                    avatarUrl={story.avatar_url}
                    size="lg"
                    className="!w-full !h-full !ring-0"
                  />
                </div>
              </div>
              <span className="text-[11px] font-medium text-slate-300 max-w-[68px] truncate">
                {story.display_name.split(' ')[0]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {activeStory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
          onClick={() => setActiveStory(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm h-[520px] rounded-3xl p-6 flex flex-col justify-between relative shadow-2xl border border-white/15"
            style={{ background: activeStory.bg_gradient }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Avatar
                  name={activeStory.display_name}
                  color={activeStory.avatar_color}
                  avatarUrl={activeStory.avatar_url}
                  size="sm"
                />
                <div>
                  <div className="text-sm font-bold text-white flex items-center gap-1">
                    {activeStory.display_name}
                    {!!activeStory.verified && <VerifiedBadge size={14} />}
                  </div>
                  <div className="text-[11px] text-white/75">@{activeStory.username} • {formatRelativeTime(activeStory.created_at)}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveStory(null)}
                className="p-1.5 rounded-full bg-black/30 hover:bg-black/50 text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="text-center px-2">
              <p className="text-xl font-bold text-white drop-shadow-md leading-relaxed">
                <RichText text={activeStory.caption} />
              </p>
            </div>

            <div className="h-1 rounded-full bg-white/30 overflow-hidden">
              <div className="h-full w-full bg-white/90 rounded-full" />
            </div>
          </div>
        </div>
      )}

      {creating && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          onClick={() => setCreating(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#0f172a] border border-white/10 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Sparkles size={18} className="text-amber-400" /> Yeni Hikaye Paylaş
              </h3>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={submitStory} className="space-y-4">
              <div
                className="h-44 rounded-2xl p-5 flex items-center justify-center text-center border border-white/10"
                style={{ background: gradient }}
              >
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={220}
                  placeholder="Anını paylaş... (örn: Kahve molası ☕🔥)"
                  className="w-full h-full bg-transparent text-white placeholder-white/60 text-center font-semibold text-base resize-none focus:outline-none flex items-center"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Arka Plan:</span>
                {GRADIENTS.map((g, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setGradient(g)}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                      gradient === g ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ background: g }}
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={saving || !caption.trim()}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-pink-500 text-white font-semibold text-sm disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Paylaşılıyor...' : 'Hikayeyi Yayınla'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
