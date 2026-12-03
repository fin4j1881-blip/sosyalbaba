'use client';

import React, { useRef, useState } from 'react';
import { Image as ImageIcon, BarChart2, Smile, Send, X, Plus, Trash2 } from 'lucide-react';
import type { Post, User } from '@/lib/types';
import { apiFetch } from '@/lib/api';
import { COMPOSER_QUICK_EMOJIS } from '@/lib/emoji';
import { Avatar } from './Avatar';
import { AppleEmojiImg } from './AppleEmoji';
import { EmojiPickerPopover } from './EmojiPickerPopover';

interface PostComposerProps {
  user: User | null;
  onRequireAuth: () => void;
  onPostCreated: (post: Post) => void;
}

export function PostComposer({ user, onRequireAuth, onPostCreated }: PostComposerProps) {
  const [content, setContent] = useState('');
  const [mediaData, setMediaData] = useState('');
  const [showPoll, setShowPoll] = useState(false);
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function insertEmoji(emoji: string) {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = content.slice(0, start) + emoji + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Görsel boyutu en fazla 5MB olabilir.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMediaData(reader.result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!content.trim() && !mediaData) return;
    setSubmitting(true);
    setError('');
    try {
      const cleanPoll = showPoll ? pollOptions.map((o) => o.trim()).filter(Boolean) : [];
      const res = await apiFetch<{ post: Post }>('/api/posts', {
        method: 'POST',
        json: {
          content: content.trim(),
          media_data: mediaData || undefined,
          poll_options: cleanPoll.length >= 2 ? cleanPoll : undefined,
        },
      });
      onPostCreated(res.post);
      setContent('');
      setMediaData('');
      setShowPoll(false);
      setPollOptions(['', '']);
      setShowEmojiPicker(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gönderi paylaşılamadı.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-slate-900/70 border border-white/10 backdrop-blur-xl p-4 mb-4 shadow-lg shadow-black/20"
    >
      <div className="flex gap-3">
        <Avatar
          name={user?.display_name || 'Misafir'}
          color={user?.avatar_color || '#4f46e5'}
          avatarUrl={user?.avatar_url}
          size="md"
        />
        <div className="flex-1 min-w-0">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onFocus={() => { if (!user) onRequireAuth(); }}
            maxLength={500}
            rows={3}
            placeholder={user ? `Neler oluyor ${user.display_name.split(' ')[0]}? Fikrini paylaş, #etiket veya Apple emoji ekle...` : 'Paylaşım yapmak için giriş yap...'}
            className="w-full bg-transparent text-slate-100 placeholder-slate-500 text-[15px] resize-none focus:outline-none leading-relaxed"
          />

          {/* Quick Apple Emoji Bar */}
          <div className="flex flex-wrap items-center gap-1.5 mt-1 mb-2">
            <span className="text-[11px] text-slate-500 mr-1">Hızlı Apple Emoji:</span>
            {COMPOSER_QUICK_EMOJIS.map((item) => (
              <button
                key={item.unified}
                type="button"
                onClick={() => insertEmoji(item.emoji)}
                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/5 flex items-center justify-center transition-transform hover:scale-110 cursor-pointer"
                title={item.emoji}
              >
                <AppleEmojiImg emoji={item.emoji} unified={item.unified} size={16} />
              </button>
            ))}
          </div>

          {mediaData && (
            <div className="relative mt-2 mb-3 rounded-2xl overflow-hidden border border-white/10 max-h-72 bg-black/30">
              <img src={mediaData} alt="Önizleme" className="w-full max-h-72 object-contain" />
              <button
                type="button"
                onClick={() => setMediaData('')}
                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {showPoll && (
            <div className="mt-2 mb-3 p-3 rounded-2xl bg-slate-950/70 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-300">Anket Seçenekleri</span>
                <button
                  type="button"
                  onClick={() => setShowPoll(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Kapat
                </button>
              </div>
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={opt}
                    maxLength={60}
                    onChange={(e) => {
                      const copy = [...pollOptions];
                      copy[idx] = e.target.value;
                      setPollOptions(copy);
                    }}
                    placeholder={`Seçenek ${idx + 1}`}
                    className="flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-white/10 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                      className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={() => setPollOptions([...pollOptions, ''])}
                  className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={14} /> Seçenek Ekle
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-1.5 mb-2">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <div className="flex items-center gap-1 relative">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                title="Görsel Ekle"
                className="p-2 rounded-xl text-slate-400 hover:text-indigo-400 hover:bg-indigo-500/10 transition-colors cursor-pointer"
              >
                <ImageIcon size={18} />
              </button>
              <button
                type="button"
                onClick={() => setShowPoll((v) => !v)}
                title="Anket Ekle"
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  showPoll ? 'text-amber-400 bg-amber-500/10' : 'text-slate-400 hover:text-amber-400 hover:bg-amber-500/10'
                }`}
              >
                <BarChart2 size={18} />
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((v) => !v)}
                  title="Apple Emoji Klavyesi"
                  className={`p-2 rounded-xl flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer ${
                    showEmojiPicker
                      ? 'text-amber-300 bg-amber-500/15'
                      : 'text-slate-400 hover:text-amber-300 hover:bg-amber-500/10'
                  }`}
                >
                  <Smile size={18} />
                  <span className="hidden sm:inline">Apple Emoji</span>
                </button>
                <EmojiPickerPopover
                  open={showEmojiPicker}
                  onClose={() => setShowEmojiPicker(false)}
                  onSelect={(data) => insertEmoji(data.emoji)}
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className={`text-xs ${content.length > 450 ? 'text-amber-400' : 'text-slate-500'}`}>
                {content.length}/500
              </span>
              <button
                type="submit"
                disabled={submitting || (!content.trim() && !mediaData)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white text-sm font-semibold flex items-center gap-1.5 shadow-lg shadow-indigo-500/20 disabled:opacity-45 transition-all cursor-pointer"
              >
                <Send size={15} /> {submitting ? 'Gönderiliyor' : 'Paylaş'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
