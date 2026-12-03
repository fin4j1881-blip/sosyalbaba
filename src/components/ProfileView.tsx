'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Edit3, MessageCircle, Calendar, Check, X } from 'lucide-react';
import type { Post, User } from '@/lib/types';
import { apiFetch } from '@/lib/api';
import { Avatar, VerifiedBadge } from './Avatar';
import { RichText } from './AppleEmoji';
import { PostCard } from './PostCard';

interface ProfileViewProps {
  username: string;
  viewer: User | null;
  onBack: () => void;
  onRequireAuth: () => void;
  onOpenProfile: (username: string) => void;
  onTagClick: (tag: string) => void;
  onMessageUser: (userId: number) => void;
  onProfileUpdated: (user: User) => void;
}

const COVER_PRESETS = [
  'linear-gradient(135deg, #4f46e5 0%, #9333ea 50%, #ec4899 100%)',
  'linear-gradient(135deg, #f59e0b 0%, #ef4444 50%, #7c3aed 100%)',
  'linear-gradient(135deg, #065f46 0%, #10b981 50%, #3b82f6 100%)',
  'linear-gradient(135deg, #0f172a 0%, #312e81 55%, #06b6d4 100%)',
];

export function ProfileView({
  username,
  viewer,
  onBack,
  onRequireAuth,
  onOpenProfile,
  onTagClick,
  onMessageUser,
  onProfileUpdated,
}: ProfileViewProps) {
  const [profile, setProfile] = useState<User | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [cover, setCover] = useState(COVER_PRESETS[0]);
  const [saving, setSaving] = useState(false);

  async function loadProfile() {
    setLoading(true);
    try {
      const [profRes, feedRes] = await Promise.all([
        apiFetch<{ profile: User }>(`/api/users/${username}`),
        apiFetch<{ posts: Post[] }>(`/api/feed?username=${encodeURIComponent(username)}`),
      ]);
      setProfile(profRes.profile);
      setPosts(feedRes.posts);
      setDisplayName(profRes.profile.display_name);
      setBio(profRes.profile.bio || '');
      setCover(profRes.profile.cover_gradient || COVER_PRESETS[0]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfile();
  }, [username]);

  async function toggleFollow() {
    if (!viewer) {
      onRequireAuth();
      return;
    }
    if (!profile) return;
    const res = await apiFetch<{ following: boolean; followers_count: number }>(
      `/api/users/${profile.username}/follow`,
      { method: 'POST' }
    );
    setProfile({
      ...profile,
      is_following: res.following,
      followers_count: res.followers_count,
    });
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/profile', {
        method: 'PATCH',
        json: { display_name: displayName, bio, cover_gradient: cover },
      });
      setProfile((prev) => (prev ? { ...prev, ...res.user } : res.user));
      onProfileUpdated(res.user);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (loading || !profile) {
    return (
      <div className="rounded-2xl bg-slate-900/65 border border-white/10 p-8 text-center text-sm text-slate-400">
        Profil yükleniyor...
      </div>
    );
  }

  const isMe = viewer?.id === profile.id;

  return (
    <div>
      <div className="rounded-2xl bg-slate-900/65 border border-white/10 backdrop-blur-xl overflow-hidden mb-4">
        <div
          className="h-36 sm:h-44 relative"
          style={{ background: profile.cover_gradient || COVER_PRESETS[0] }}
        >
          <button
            type="button"
            onClick={onBack}
            className="absolute top-3 left-3 px-3 py-1.5 rounded-full bg-black/50 hover:bg-black/70 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
          >
            <ArrowLeft size={14} /> Akışa Dön
          </button>
        </div>

        <div className="px-5 pb-5">
          <div className="flex items-end justify-between -mt-10 mb-3">
            <Avatar
              name={profile.display_name}
              color={profile.avatar_color}
              avatarUrl={profile.avatar_url}
              size="xl"
              className="ring-4 ring-[#060913]"
            />
            <div className="flex items-center gap-2">
              {isMe ? (
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 size={14} /> Profili Düzenle
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => (viewer ? onMessageUser(profile.id) : onRequireAuth())}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-white cursor-pointer"
                    title="Mesaj Gönder"
                  >
                    <MessageCircle size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={toggleFollow}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      profile.is_following
                        ? 'bg-white/10 text-slate-200 hover:bg-rose-500/20 hover:text-rose-300'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/25'
                    }`}
                  >
                    {profile.is_following ? 'Takip Ediliyor' : 'Takip Et'}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <h1 className="text-xl font-extrabold text-white">{profile.display_name}</h1>
            {!!profile.verified && <VerifiedBadge size={18} />}
            {profile.badge && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-400/20">
                {profile.badge}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-400 mt-0.5">@{profile.username}</div>

          {profile.bio && (
            <p className="text-sm text-slate-200 mt-3 leading-relaxed">
              <RichText text={profile.bio} onTagClick={onTagClick} onMentionClick={onOpenProfile} />
            </p>
          )}

          <div className="flex items-center gap-5 mt-4 text-xs text-slate-400">
            <span>
              <strong className="text-white font-bold">{profile.following_count ?? 0}</strong> Takip
            </span>
            <span>
              <strong className="text-white font-bold">{profile.followers_count ?? 0}</strong> Takipçi
            </span>
            <span>
              <strong className="text-white font-bold">{profile.posts_count ?? posts.length}</strong> Gönderi
            </span>
            {profile.created_at && (
              <span className="hidden sm:flex items-center gap-1">
                <Calendar size={13} />
                {new Date(profile.created_at).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })}
              </span>
            )}
          </div>

          {editing && (
            <form onSubmit={saveProfile} className="mt-4 pt-4 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-300">Profili Güncelle</span>
                <button type="button" onClick={() => setEditing(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X size={15} />
                </button>
              </div>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={40}
                placeholder="Görünen Ad"
                className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={180}
                rows={2}
                placeholder="Hakkında..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
              />
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Kapak:</span>
                {COVER_PRESETS.map((g, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCover(g)}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                      cover === g ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ background: g }}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Check size={14} /> {saving ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </form>
          )}
        </div>
      </div>

      {posts.length === 0 ? (
        <div className="rounded-2xl bg-slate-900/50 border border-white/10 p-8 text-center text-sm text-slate-400">
          Bu kullanıcının henüz gönderisi yok.
        </div>
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            viewer={viewer}
            onRequireAuth={onRequireAuth}
            onOpenProfile={onOpenProfile}
            onTagClick={onTagClick}
            onUpdatePost={(u) => setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)))}
            onDeletePost={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
          />
        ))
      )}
    </div>
  );
}
