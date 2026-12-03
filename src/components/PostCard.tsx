'use client';

import React, { useState } from 'react';
import {
  Heart,
  MessageCircle,
  Repeat2,
  Bookmark,
  Trash2,
  SmilePlus,
  Send,
  Smile,
  Check,
} from 'lucide-react';
import type { Comment, Post, PostReaction, User } from '@/lib/types';
import { apiFetch } from '@/lib/api';
import { QUICK_REACTIONS, formatRelativeTime } from '@/lib/emoji';
import { Avatar, VerifiedBadge } from './Avatar';
import { AppleEmojiImg, RichText } from './AppleEmoji';
import { EmojiPickerPopover } from './EmojiPickerPopover';

interface PostCardProps {
  post: Post;
  viewer: User | null;
  onRequireAuth: () => void;
  onOpenProfile: (username: string) => void;
  onTagClick: (tag: string) => void;
  onUpdatePost: (post: Post) => void;
  onDeletePost: (postId: number) => void;
}

export function PostCard({
  post,
  viewer,
  onRequireAuth,
  onOpenProfile,
  onTagClick,
  onUpdatePost,
  onDeletePost,
}: PostCardProps) {
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [showCommentEmoji, setShowCommentEmoji] = useState(false);
  const [showReactPopover, setShowReactPopover] = useState(false);
  const [showFullReactPicker, setShowFullReactPicker] = useState(false);

  async function toggleAction(action: 'like' | 'repost' | 'bookmark') {
    if (!viewer) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiFetch<{ active: boolean; count: number }>(`/api/posts/${post.id}/${action}`, {
        method: 'POST',
      });
      const next: Post = {
        ...post,
        stats: { ...post.stats },
        viewer: { ...post.viewer },
      };
      if (action === 'like') {
        next.viewer.liked = res.active;
        next.stats.likes = res.count;
      } else if (action === 'repost') {
        next.viewer.reposted = res.active;
        next.stats.reposts = res.count;
      } else {
        next.viewer.bookmarked = res.active;
      }
      onUpdatePost(next);
    } catch (err) {
      console.error(err);
    }
  }

  async function handleReaction(emoji: string, unified: string) {
    if (!viewer) {
      onRequireAuth();
      return;
    }
    setShowReactPopover(false);
    setShowFullReactPicker(false);
    try {
      const res = await apiFetch<{ active: boolean; reactions: PostReaction[] }>(
        `/api/posts/${post.id}/react`,
        {
          method: 'POST',
          json: { emoji, unified },
        }
      );
      onUpdatePost({ ...post, reactions: res.reactions });
    } catch (err) {
      console.error(err);
    }
  }

  async function handleVote(optionIdx: number) {
    if (!viewer) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiFetch<{ post: Post }>(`/api/posts/${post.id}/vote`, {
        method: 'POST',
        json: { option_idx: optionIdx },
      });
      onUpdatePost(res.post);
    } catch (err) {
      console.error(err);
    }
  }

  async function handleFollowAuthor() {
    if (!viewer) {
      onRequireAuth();
      return;
    }
    try {
      const res = await apiFetch<{ following: boolean }>(`/api/users/${post.author.username}/follow`, {
        method: 'POST',
      });
      onUpdatePost({
        ...post,
        author: { ...post.author, following: res.following },
      });
    } catch (err) {
      console.error(err);
    }
  }

  async function handleDelete() {
    if (!confirm('Bu gönderiyi silmek istediğine emin misin?')) return;
    try {
      await apiFetch(`/api/posts/${post.id}`, { method: 'DELETE' });
      onDeletePost(post.id);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Silinemedi');
    }
  }

  async function toggleComments() {
    const next = !showComments;
    setShowComments(next);
    if (next && comments.length === 0) {
      setLoadingComments(true);
      try {
        const res = await apiFetch<{ comments: Comment[] }>(`/api/posts/${post.id}/comments`);
        setComments(res.comments);
      } finally {
        setLoadingComments(false);
      }
    }
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!viewer) {
      onRequireAuth();
      return;
    }
    if (!commentText.trim()) return;
    setSendingComment(true);
    try {
      const res = await apiFetch<{ comment: Comment }>(`/api/posts/${post.id}/comments`, {
        method: 'POST',
        json: { content: commentText.trim() },
      });
      setComments((prev) => [...prev, res.comment]);
      setCommentText('');
      setShowCommentEmoji(false);
      onUpdatePost({
        ...post,
        stats: { ...post.stats, comments: post.stats.comments + 1 },
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Yorum gönderilemedi');
    } finally {
      setSendingComment(false);
    }
  }

  const canDelete = viewer && (viewer.id === post.user_id || viewer.username === 'baba');

  return (
    <article className="rounded-2xl bg-slate-900/65 border border-white/10 backdrop-blur-xl p-4 sm:p-5 mb-3.5 transition-all hover:border-white/15">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfile(post.author.username)}
            className="cursor-pointer shrink-0"
          >
            <Avatar
              name={post.author.display_name}
              color={post.author.avatar_color}
              avatarUrl={post.author.avatar_url}
              size="md"
            />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => onOpenProfile(post.author.username)}
                className="font-bold text-[15px] text-white hover:underline truncate cursor-pointer"
              >
                {post.author.display_name}
              </button>
              {post.author.verified && <VerifiedBadge size={15} />}
              {post.author.badge && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-400/20">
                  {post.author.badge}
                </span>
              )}
            </div>
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenProfile(post.author.username)}
                className="hover:text-slate-200 cursor-pointer"
              >
                @{post.author.username}
              </button>
              <span>•</span>
              <span>{formatRelativeTime(post.created_at)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {viewer && viewer.id !== post.user_id && (
            <button
              type="button"
              onClick={handleFollowAuthor}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                post.author.following
                  ? 'bg-white/10 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300'
                  : 'bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30 border border-indigo-400/25'
              }`}
            >
              {post.author.following ? 'Takipte' : 'Takip Et'}
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={handleDelete}
              title="Gönderiyi Sil"
              className="p-1.5 rounded-full text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {post.content && (
        <div className="mt-3 text-[15px] text-slate-100 leading-relaxed">
          <RichText
            text={post.content}
            onTagClick={onTagClick}
            onMentionClick={onOpenProfile}
          />
        </div>
      )}

      {/* Media */}
      {post.media_url && (
        <div className="mt-3 rounded-2xl overflow-hidden border border-white/10 bg-black/30">
          <img
            src={post.media_url}
            alt="Gönderi görseli"
            className="w-full max-h-[440px] object-cover"
            loading="lazy"
          />
        </div>
      )}

      {/* Poll */}
      {post.poll && (
        <div className="mt-3 p-3.5 rounded-2xl bg-slate-950/60 border border-white/10 space-y-2">
          {post.poll.options.map((opt) => {
            const pct = post.poll!.total_votes > 0
              ? Math.round((opt.count / post.poll!.total_votes) * 100)
              : 0;
            const isVoted = post.poll!.user_vote === opt.idx;
            return (
              <button
                key={opt.idx}
                type="button"
                onClick={() => handleVote(opt.idx)}
                className={`w-full relative overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                  isVoted
                    ? 'border-indigo-400/60 bg-indigo-500/10'
                    : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                }`}
              >
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                    isVoted ? 'bg-indigo-500/30' : 'bg-white/10'
                  }`}
                  style={{ width: `${pct}%` }}
                />
                <div className="relative flex items-center justify-between text-sm">
                  <span className="font-medium text-white flex items-center gap-1.5">
                    {isVoted && <Check size={14} className="text-indigo-400" />}
                    {opt.label}
                  </span>
                  <span className="text-xs font-semibold text-slate-300">{pct}%</span>
                </div>
              </button>
            );
          })}
          <div className="text-[11px] text-slate-400 pt-0.5">
            Toplam {post.poll.total_votes} oy
          </div>
        </div>
      )}

      {/* Apple Emoji Reactions Row */}
      <div className="mt-3.5 flex flex-wrap items-center gap-1.5 relative">
        {post.reactions?.map((r) => (
          <button
            key={r.emoji}
            type="button"
            onClick={() => handleReaction(r.emoji, r.unified)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
              r.reacted
                ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200 shadow-sm shadow-indigo-500/20'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            <AppleEmojiImg emoji={r.emoji} unified={r.unified} size={16} />
            <span>{r.count}</span>
          </button>
        ))}

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowReactPopover((v) => !v);
              setShowFullReactPicker(false);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-white/[0.04] hover:bg-white/10 border border-white/10 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
            title="Apple Emoji Tepkisi Ekle"
          >
            <SmilePlus size={14} />
            <span>Tepki</span>
          </button>

          {showReactPopover && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-0 bottom-full mb-2 z-40 p-2 rounded-2xl bg-[#0f172a] border border-white/15 shadow-2xl shadow-black/80 flex items-center gap-1"
            >
              {QUICK_REACTIONS.map((item) => (
                <button
                  key={item.unified}
                  type="button"
                  onClick={() => handleReaction(item.emoji, item.unified)}
                  title={item.label}
                  className="w-8 h-8 rounded-xl hover:bg-white/15 flex items-center justify-center transition-transform hover:scale-125 cursor-pointer"
                >
                  <AppleEmojiImg emoji={item.emoji} unified={item.unified} size={20} />
                </button>
              ))}
              <div className="w-px h-5 bg-white/10 mx-0.5" />
              <button
                type="button"
                onClick={() => {
                  setShowReactPopover(false);
                  setShowFullReactPicker(true);
                }}
                title="Tüm Apple Emojileri"
                className="px-2 h-8 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-300 text-xs font-semibold cursor-pointer"
              >
                +
              </button>
            </div>
          )}

          <EmojiPickerPopover
            open={showFullReactPicker}
            onClose={() => setShowFullReactPicker(false)}
            onSelect={(data) => handleReaction(data.emoji, data.unified)}
          />
        </div>
      </div>

      {/* Actions Bar */}
      <div className="mt-3.5 pt-3 border-t border-white/10 flex items-center justify-between text-slate-400">
        <button
          type="button"
          onClick={() => toggleAction('like')}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            post.viewer.liked
              ? 'text-rose-400 bg-rose-500/10'
              : 'hover:text-rose-400 hover:bg-rose-500/10'
          }`}
        >
          <Heart size={16} className={post.viewer.liked ? 'fill-rose-400' : ''} />
          <span>{post.stats.likes}</span>
        </button>

        <button
          type="button"
          onClick={toggleComments}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            showComments
              ? 'text-sky-400 bg-sky-500/10'
              : 'hover:text-sky-400 hover:bg-sky-500/10'
          }`}
        >
          <MessageCircle size={16} />
          <span>{post.stats.comments}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleAction('repost')}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            post.viewer.reposted
              ? 'text-emerald-400 bg-emerald-500/10'
              : 'hover:text-emerald-400 hover:bg-emerald-500/10'
          }`}
        >
          <Repeat2 size={16} />
          <span>{post.stats.reposts}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleAction('bookmark')}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            post.viewer.bookmarked
              ? 'text-amber-400 bg-amber-500/10'
              : 'hover:text-amber-400 hover:bg-amber-500/10'
          }`}
          title="Kaydet"
        >
          <Bookmark size={16} className={post.viewer.bookmarked ? 'fill-amber-400' : ''} />
        </button>
      </div>

      {/* Comments Drawer */}
      {showComments && (
        <div className="mt-3 pt-3 border-t border-white/10 space-y-3">
          {loadingComments ? (
            <div className="text-xs text-slate-400 py-2">Yorumlar yükleniyor...</div>
          ) : comments.length === 0 ? (
            <div className="text-xs text-slate-500 py-1">Henüz yorum yok. İlk yorumu sen yap!</div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {comments.map((c) => (
                <div key={c.id} className="flex gap-2.5 bg-slate-950/50 rounded-xl p-2.5 border border-white/5">
                  <button type="button" onClick={() => onOpenProfile(c.username)} className="cursor-pointer shrink-0">
                    <Avatar name={c.display_name} color={c.avatar_color} avatarUrl={c.avatar_url} size="xs" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white">{c.display_name}</span>
                      {!!c.verified && <VerifiedBadge size={12} />}
                      <span className="text-[11px] text-slate-500">• {formatRelativeTime(c.created_at)}</span>
                    </div>
                    <p className="text-xs text-slate-200 mt-0.5">
                      <RichText text={c.content} onTagClick={onTagClick} onMentionClick={onOpenProfile} />
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={submitComment} className="flex items-center gap-2 relative">
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowCommentEmoji((v) => !v)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-amber-300 cursor-pointer"
                title="Apple Emoji Ekle"
              >
                <Smile size={16} />
              </button>
              <EmojiPickerPopover
                open={showCommentEmoji}
                onClose={() => setShowCommentEmoji(false)}
                onSelect={(data) => setCommentText((prev) => prev + data.emoji)}
              />
            </div>
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              maxLength={300}
              placeholder="Yorum yaz..."
              className="flex-1 px-3 py-2 rounded-xl bg-slate-950/80 border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={sendingComment || !commentText.trim()}
              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 cursor-pointer"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
