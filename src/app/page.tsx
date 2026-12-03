'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Home,
  Compass,
  Bell,
  MessageCircle,
  Bookmark,
  User as UserIcon,
  LogOut,
  LogIn,
  Search,
  Sparkles,
  Hash,
  X,
  Flame,
} from 'lucide-react';
import type { ExploreData, Post, Story, User } from '@/lib/types';
import { apiFetch, setToken } from '@/lib/api';
import { Avatar, VerifiedBadge } from '@/components/Avatar';
import { AppleEmojiImg } from '@/components/AppleEmoji';
import { AuthModal } from '@/components/AuthModal';
import { StoriesBar } from '@/components/StoriesBar';
import { PostComposer } from '@/components/PostComposer';
import { PostCard } from '@/components/PostCard';
import { NotificationsView } from '@/components/NotificationsView';
import { MessagesView } from '@/components/MessagesView';
import { ProfileView } from '@/components/ProfileView';

type ActiveView = 'feed' | 'explore' | 'notifications' | 'messages' | 'bookmarks' | 'profile';

export default function HomePage() {
  const [viewer, setViewer] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [view, setView] = useState<ActiveView>('feed');
  const [feedTab, setFeedTab] = useState<'for_you' | 'following'>('for_you');
  const [posts, setPosts] = useState<Post[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [explore, setExplore] = useState<ExploreData>({ trends: [], users: [] });
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [dmPeerId, setDmPeerId] = useState<number | null>(null);
  const [sseTick, setSseTick] = useState(0);

  const loadViewer = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: User | null }>('/api/auth/me');
      setViewer(res.user);
    } catch {
      setViewer(null);
    }
  }, []);

  const loadExplore = useCallback(async () => {
    try {
      const res = await apiFetch<ExploreData>('/api/explore');
      setExplore(res);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadStories = useCallback(async () => {
    try {
      const res = await apiFetch<{ stories: Story[] }>('/api/stories');
      setStories(res.stories);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const loadFeed = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const params = new URLSearchParams();
      if (view === 'bookmarks') {
        params.set('tab', 'bookmarks');
      } else {
        params.set('tab', feedTab);
      }
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (activeTag) params.set('tag', activeTag);
      const res = await apiFetch<{ posts: Post[] }>(`/api/feed?${params.toString()}`);
      setPosts(res.posts);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingFeed(false);
    }
  }, [view, feedTab, searchQuery, activeTag]);

  useEffect(() => {
    loadViewer();
    loadStories();
    loadExplore();
  }, [loadViewer, loadStories, loadExplore]);

  useEffect(() => {
    if (view === 'feed' || view === 'bookmarks' || view === 'explore') {
      loadFeed();
    }
  }, [view, feedTab, activeTag, loadFeed]);

  // Real-time SSE updates
  useEffect(() => {
    const es = new EventSource('/api/stream');
    const refresh = () => setSseTick((t) => t + 1);
    es.addEventListener('new_post', () => {
      loadFeed();
      loadExplore();
    });
    es.addEventListener('new_story', () => loadStories());
    es.addEventListener('reaction', () => loadFeed());
    es.addEventListener('notification', () => {
      loadViewer();
      refresh();
    });
    es.addEventListener('dm', () => {
      loadViewer();
      refresh();
    });
    return () => es.close();
  }, [loadFeed, loadExplore, loadStories, loadViewer]);

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setToken('');
    setViewer(null);
    setView('feed');
    setFeedTab('for_you');
  }

  function openProfile(username: string) {
    setProfileUsername(username);
    setView('profile');
  }

  function handleTagClick(tag: string) {
    setActiveTag(tag);
    setView('feed');
  }

  function handleNav(target: ActiveView) {
    if ((target === 'notifications' || target === 'messages' || target === 'bookmarks') && !viewer) {
      setAuthOpen(true);
      return;
    }
    if (target === 'profile') {
      if (!viewer) {
        setAuthOpen(true);
        return;
      }
      setProfileUsername(viewer.username);
    }
    setView(target);
  }

  async function toggleSuggestedFollow(u: User) {
    if (!viewer) {
      setAuthOpen(true);
      return;
    }
    const res = await apiFetch<{ following: boolean }>(`/api/users/${u.username}/follow`, {
      method: 'POST',
    });
    setExplore((prev) => ({
      ...prev,
      users: prev.users.map((item) => (item.id === u.id ? { ...item, following: res.following } : item)),
    }));
  }

  return (
    <div className="min-h-screen text-slate-100">
      {/* Top Mobile Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#060913]/85 backdrop-blur-xl border-b border-white/10 px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => { setView('feed'); setActiveTag(''); setSearchQuery(''); }}
          className="flex items-center gap-2 font-extrabold text-lg cursor-pointer"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-amber-500 flex items-center justify-center shadow-lg">
            <Sparkles size={16} className="text-white" />
          </span>
          <span>SosyalBaba</span>
        </button>
        {viewer ? (
          <button type="button" onClick={() => openProfile(viewer.username)} className="cursor-pointer">
            <Avatar name={viewer.display_name} color={viewer.avatar_color} avatarUrl={viewer.avatar_url} size="sm" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-xs font-bold text-white cursor-pointer"
          >
            Giriş Yap
          </button>
        )}
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 lg:py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Sidebar */}
        <aside className="hidden lg:flex lg:col-span-3 flex-col justify-between sticky top-6 h-[calc(100vh-3rem)]">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => { setView('feed'); setActiveTag(''); setSearchQuery(''); }}
              className="flex items-center gap-3 px-3 py-2.5 mb-4 cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-500 to-amber-500 flex items-center justify-center shadow-lg shadow-indigo-500/25 group-hover:scale-105 transition-transform">
                <Sparkles size={20} className="text-white" />
              </div>
              <div className="text-left">
                <div className="text-lg font-extrabold tracking-tight text-white flex items-center gap-1.5">
                  SosyalBaba <AppleEmojiImg emoji="🔥" unified="1f525" size={18} />
                </div>
                <div className="text-[11px] text-slate-400">Next.js 16 • Apple Emoji</div>
              </div>
            </button>

            <nav className="space-y-1">
              <NavButton icon={<Home size={19} />} label="Ana Akış" active={view === 'feed'} onClick={() => handleNav('feed')} />
              <NavButton icon={<Compass size={19} />} label="Keşfet" active={view === 'explore'} onClick={() => handleNav('explore')} />
              <NavButton
                icon={<Bell size={19} />}
                label="Bildirimler"
                active={view === 'notifications'}
                badge={viewer?.unread_notifs}
                onClick={() => handleNav('notifications')}
              />
              <NavButton
                icon={<MessageCircle size={19} />}
                label="Mesajlar"
                active={view === 'messages'}
                badge={viewer?.unread_msgs}
                onClick={() => handleNav('messages')}
              />
              <NavButton
                icon={<Bookmark size={19} />}
                label="Kaydedilenler"
                active={view === 'bookmarks'}
                onClick={() => handleNav('bookmarks')}
              />
              <NavButton
                icon={<UserIcon size={19} />}
                label="Profilim"
                active={view === 'profile' && profileUsername === viewer?.username}
                onClick={() => handleNav('profile')}
              />
            </nav>
          </div>

          {/* Viewer Footer Card */}
          <div className="rounded-2xl bg-slate-900/70 border border-white/10 p-3.5">
            {viewer ? (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openProfile(viewer.username)}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <Avatar name={viewer.display_name} color={viewer.avatar_color} avatarUrl={viewer.avatar_url} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                      {viewer.display_name}
                      {!!viewer.verified && <VerifiedBadge size={13} />}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">@{viewer.username}</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Çıkış Yap"
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 cursor-pointer"
              >
                <LogIn size={16} /> Giriş Yap / Katıl
              </button>
            )}
          </div>
        </aside>

        {/* Center Feed / Content */}
        <main className="lg:col-span-6 min-w-0 pb-20 lg:pb-6">
          {view === 'feed' && (
            <>
              <StoriesBar
                stories={stories}
                user={viewer}
                onRequireAuth={() => setAuthOpen(true)}
                onStoryCreated={(s) => setStories((prev) => [s, ...prev])}
              />

              {/* Feed Tabs */}
              <div className="rounded-2xl bg-slate-900/65 border border-white/10 p-1.5 grid grid-cols-2 gap-1.5 mb-4">
                <button
                  type="button"
                  onClick={() => setFeedTab('for_you')}
                  className={`py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                    feedTab === 'for_you' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sizin İçin
                </button>
                <button
                  type="button"
                  onClick={() => (viewer ? setFeedTab('following') : setAuthOpen(true))}
                  className={`py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                    feedTab === 'following' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Takip Edilenler
                </button>
              </div>

              {activeTag && (
                <div className="mb-3 px-4 py-2.5 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-between">
                  <span className="text-xs font-semibold text-indigo-200 flex items-center gap-1.5">
                    <Hash size={14} /> Etiket filtresi: <strong>#{activeTag}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTag('')}
                    className="text-xs text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <X size={14} /> Temizle
                  </button>
                </div>
              )}

              <PostComposer
                user={viewer}
                onRequireAuth={() => setAuthOpen(true)}
                onPostCreated={(newPost) => {
                  setPosts((prev) => [newPost, ...prev]);
                  loadExplore();
                }}
              />

              {loadingFeed ? (
                <div className="rounded-2xl bg-slate-900/50 border border-white/10 p-10 text-center text-sm text-slate-400">
                  Akış yükleniyor...
                </div>
              ) : posts.length === 0 ? (
                <div className="rounded-2xl bg-slate-900/50 border border-white/10 p-10 text-center text-sm text-slate-400">
                  Gösterilecek gönderi bulunamadı.
                </div>
              ) : (
                posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    viewer={viewer}
                    onRequireAuth={() => setAuthOpen(true)}
                    onOpenProfile={openProfile}
                    onTagClick={handleTagClick}
                    onUpdatePost={(u) => setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)))}
                    onDeletePost={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                  />
                ))
              )}
            </>
          )}

          {view === 'explore' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-900/65 border border-white/10 p-4">
                <h2 className="font-bold text-base text-white flex items-center gap-2 mb-3">
                  <Flame size={18} className="text-amber-400" /> Türkiye Gündemi
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {explore.trends.map((t) => (
                    <button
                      key={t.tag}
                      type="button"
                      onClick={() => handleTagClick(t.tag.replace(/^#/, ''))}
                      className="p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 text-left transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-bold text-indigo-300">{t.tag}</div>
                      <div className="text-[11px] text-slate-400">{t.count} gönderi</div>
                    </button>
                  ))}
                </div>
              </div>
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  viewer={viewer}
                  onRequireAuth={() => setAuthOpen(true)}
                  onOpenProfile={openProfile}
                  onTagClick={handleTagClick}
                  onUpdatePost={(u) => setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)))}
                  onDeletePost={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                />
              ))}
            </div>
          )}

          {view === 'bookmarks' && (
            <div>
              <div className="rounded-2xl bg-slate-900/65 border border-white/10 p-4 mb-4">
                <h2 className="font-bold text-base text-white flex items-center gap-2">
                  <Bookmark size={18} className="text-amber-400" /> Kaydedilen Gönderiler
                </h2>
              </div>
              {posts.length === 0 ? (
                <div className="rounded-2xl bg-slate-900/50 border border-white/10 p-10 text-center text-sm text-slate-400">
                  Henüz kaydettiğin bir gönderi yok.
                </div>
              ) : (
                posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    viewer={viewer}
                    onRequireAuth={() => setAuthOpen(true)}
                    onOpenProfile={openProfile}
                    onTagClick={handleTagClick}
                    onUpdatePost={(u) => setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)))}
                    onDeletePost={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                  />
                ))
              )}
            </div>
          )}

          {view === 'notifications' && viewer && (
            <NotificationsView
              onOpenProfile={openProfile}
              onReadAll={() => setViewer((prev) => (prev ? { ...prev, unread_notifs: 0 } : prev))}
              sseTick={sseTick}
            />
          )}

          {view === 'messages' && viewer && (
            <MessagesView
              viewer={viewer}
              initialPeerId={dmPeerId}
              onReadMessages={loadViewer}
              sseTick={sseTick}
            />
          )}

          {view === 'profile' && profileUsername && (
            <ProfileView
              username={profileUsername}
              viewer={viewer}
              onBack={() => setView('feed')}
              onRequireAuth={() => setAuthOpen(true)}
              onOpenProfile={openProfile}
              onTagClick={handleTagClick}
              onMessageUser={(uid) => {
                setDmPeerId(uid);
                setView('messages');
              }}
              onProfileUpdated={(u) => {
                setViewer((prev) => (prev ? { ...prev, ...u } : u));
                loadFeed();
              }}
            />
          )}
        </main>

        {/* Right Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-6 h-fit">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (view !== 'feed') setView('feed');
              }}
              placeholder="Gönderi veya kişi ara..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-900/70 border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="rounded-2xl bg-slate-900/65 border border-white/10 p-4">
            <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-1.5">
              <Flame size={16} className="text-amber-400" /> Gündemdekiler
            </h3>
            <div className="space-y-2">
              {explore.trends.length === 0 ? (
                <p className="text-xs text-slate-500">Henüz trend yok.</p>
              ) : (
                explore.trends.map((t) => (
                  <button
                    key={t.tag}
                    type="button"
                    onClick={() => handleTagClick(t.tag.replace(/^#/, ''))}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-white/5 text-left transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-indigo-300">{t.tag}</span>
                    <span className="text-[11px] text-slate-500">{t.count}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-900/65 border border-white/10 p-4">
            <h3 className="text-sm font-bold text-white mb-3">Kimi Takip Etmeli</h3>
            <div className="space-y-3">
              {explore.users
                .filter((u) => u.id !== viewer?.id)
                .slice(0, 5)
                .map((u) => (
                  <div key={u.id} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openProfile(u.username)}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <Avatar name={u.display_name} color={u.avatar_color} avatarUrl={u.avatar_url} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                          {u.display_name}
                          {!!u.verified && <VerifiedBadge size={12} />}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">@{u.username}</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSuggestedFollow(u)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                        u.following
                          ? 'bg-white/10 text-slate-300'
                          : 'bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/35'
                      }`}
                    >
                      {u.following ? 'Takipte' : 'Takip Et'}
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Mobile Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#060913]/90 backdrop-blur-xl border-t border-white/10 px-2 py-2 flex items-center justify-around">
        <MobileNavBtn icon={<Home size={20} />} active={view === 'feed'} onClick={() => handleNav('feed')} />
        <MobileNavBtn icon={<Compass size={20} />} active={view === 'explore'} onClick={() => handleNav('explore')} />
        <MobileNavBtn
          icon={<Bell size={20} />}
          active={view === 'notifications'}
          badge={viewer?.unread_notifs}
          onClick={() => handleNav('notifications')}
        />
        <MobileNavBtn
          icon={<MessageCircle size={20} />}
          active={view === 'messages'}
          badge={viewer?.unread_msgs}
          onClick={() => handleNav('messages')}
        />
        <MobileNavBtn icon={<Bookmark size={20} />} active={view === 'bookmarks'} onClick={() => handleNav('bookmarks')} />
      </nav>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(u) => {
          setViewer(u);
          loadFeed();
          loadExplore();
        }}
      />
    </div>
  );
}

function NavButton({
  icon,
  label,
  active,
  badge,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all cursor-pointer ${
        active
          ? 'bg-gradient-to-r from-indigo-500/25 to-purple-500/15 text-white border border-indigo-400/25 shadow-sm'
          : 'text-slate-400 hover:text-white hover:bg-white/5'
      }`}
    >
      <span className="flex items-center gap-3">
        {icon}
        {label}
      </span>
      {!!badge && badge > 0 && (
        <span className="px-2 py-0.5 rounded-full bg-indigo-500 text-white text-[10px] font-bold">
          {badge}
        </span>
      )}
    </button>
  );
}

function MobileNavBtn({
  icon,
  active,
  badge,
  onClick,
}: {
  icon: React.ReactNode;
  active: boolean;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative p-2.5 rounded-xl cursor-pointer ${active ? 'text-indigo-400 bg-indigo-500/15' : 'text-slate-400'}`}
    >
      {icon}
      {!!badge && badge > 0 && (
        <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-indigo-500" />
      )}
    </button>
  );
}
