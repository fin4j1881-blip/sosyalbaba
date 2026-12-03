'use strict';

const App = {
  user: null,
  view: 'feed',
  feedTab: 'for_you',
  searchQuery: '',
  activeTag: '',
  profileUsername: '',
  posts: [],
  stories: [],
  exploreData: { trends: [], users: [] },
  conversations: [],
  activePeerId: null,
  dmMessages: [],
  notifications: [],
  openComments: new Set(),
  commentsCache: new Map(),
  composerMediaData: '',
  composerPollOpen: false,
  storyTimer: null,
  sse: null,

  async init() {
    this.loadTheme();
    this.bindSearch();
    await this.refreshAuth();
    await Promise.all([this.loadStories(), this.loadExplore()]);
    await this.renderView();
    this.connectSSE();
  },

  esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  timeAgo(ts) {
    const diff = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000));
    if (diff < 60) return 'Az önce';
    if (diff < 3600) return `${Math.floor(diff / 60)} dk`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} sa`;
    return `${Math.floor(diff / 86400)} gün`;
  },

  async api(path, opts = {}) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Bir hata oluştu');
    }
    return data;
  },

  toast(msg) {
    const wrap = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  },

  loadTheme() {
    const saved = localStorage.getItem('sb_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    this.updateThemeBtn(saved);
  },

  toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('sb_theme', next);
    this.updateThemeBtn(next);
  },

  updateThemeBtn(theme) {
    const ico = document.getElementById('theme-icon');
    const lbl = document.getElementById('theme-label');
    if (ico) ico.textContent = theme === 'dark' ? '☀️' : '🌙';
    if (lbl) lbl.textContent = theme === 'dark' ? 'Açık Tema' : 'Koyu Tema';
  },

  connectSSE() {
    if (this.sse) this.sse.close();
    const sse = new EventSource('/api/stream');
    sse.addEventListener('new_post', () => {
      if (this.view === 'feed') this.loadFeed();
      this.loadExplore();
    });
    sse.addEventListener('new_story', () => this.loadStories());
    sse.addEventListener('notification', (e) => {
      try {
        const d = JSON.parse(e.data);
        if (this.user && d.userId === this.user.id) {
          this.refreshAuth();
          if (this.view === 'notifications') this.loadNotifications();
        }
      } catch {}
    });
    sse.addEventListener('dm', (e) => {
      try {
        const d = JSON.parse(e.data);
        if (!this.user) return;
        if (d.receiver_id === this.user.id || d.sender_id === this.user.id) {
          this.refreshAuth();
          if (this.view === 'messages') {
            this.loadConversations(true);
            if (this.activePeerId === d.sender_id || this.activePeerId === d.receiver_id) {
              this.openConversation(this.activePeerId, true);
            }
          }
        }
      } catch {}
    });
    this.sse = sse;
  },

  async refreshAuth() {
    const data = await this.api('/api/auth/me');
    this.user = data.user;
    this.renderAuthSidebar();
    this.renderQuickDemoWidget();
    this.updateBadges();
  },

  updateBadges() {
    const nBadge = document.getElementById('badge-notifs');
    const mBadge = document.getElementById('badge-msgs');
    const nCount = this.user?.unread_notifs || 0;
    const mCount = this.user?.unread_msgs || 0;
    if (nBadge) {
      nBadge.textContent = nCount;
      nBadge.classList.toggle('hidden', nCount <= 0);
    }
    if (mBadge) {
      mBadge.textContent = mCount;
      mBadge.classList.toggle('hidden', mCount <= 0);
    }
  },

  avatarHtml(u, size = '') {
    if (!u) return '';
    const initials = this.esc((u.display_name || u.username || '?').trim().slice(0, 1).toUpperCase());
    const bg = this.esc(u.avatar_color || '#6366f1');
    if (u.avatar_url) {
      return `<div class="avatar ${size}" style="background:${bg}" onclick="App.goProfile('${this.esc(u.username)}')"><img src="${this.esc(u.avatar_url)}" alt="${initials}"/></div>`;
    }
    return `<div class="avatar ${size}" style="background:${bg}" onclick="App.goProfile('${this.esc(u.username)}')">${initials}</div>`;
  },

  renderAuthSidebar() {
    const card = document.getElementById('auth-card');
    if (!card) return;
    if (!this.user) {
      card.innerHTML = `
        <div style="flex:1">
          <div style="font-weight:800;font-size:.9rem">Misafir Modu</div>
          <div style="font-size:.76rem;color:var(--text-muted)">Paylaşmak için giriş yap</div>
        </div>
        <button class="btn-primary" style="padding:7px 12px;font-size:.8rem" onclick="App.openAuthModal()">Giriş</button>
      `;
      return;
    }
    card.innerHTML = `
      ${this.avatarHtml(this.user, 'sm')}
      <div style="flex:1;min-width:0;cursor:pointer" onclick="App.goProfile('${this.esc(this.user.username)}')">
        <div style="font-weight:800;font-size:.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${this.esc(this.user.display_name)}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">@${this.esc(this.user.username)}</div>
      </div>
      <button class="icon-btn" title="Çıkış Yap" onclick="App.logout()">🚪</button>
    `;
  },

  renderQuickDemoWidget() {
    const el = document.getElementById('quick-demo-widget');
    if (!el) return;
    const accounts = [
      { u: 'kerem', label: 'Kerem' },
      { u: 'baba', label: 'SosyalBaba' },
      { u: 'elif', label: 'Elif' },
      { u: 'can', label: 'Can' },
      { u: 'zeynep', label: 'Zeynep' }
    ];
    el.innerHTML = `
      <div class="widget-head">
        <h3>⚡ Hızlı Hesap Geçişi</h3>
      </div>
      <div style="font-size:.78rem;color:var(--text-muted);margin-bottom:10px">
        ${this.user ? `Aktif: <b>@${this.esc(this.user.username)}</b> • Tek tıkla başka hesaba geç:` : 'Tek tıkla demo hesaba giriş yap (şifre: 123456):'}
      </div>
      <div class="demo-chips">
        ${accounts.map((a) => `
          <button class="demo-chip" onclick="App.quickDemoLogin('${a.u}')">${a.label}</button>
        `).join('')}
      </div>
    `;
  },

  async quickDemoLogin(username) {
    try {
      await this.api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password: '123456' })
      });
      await this.refreshAuth();
      await Promise.all([this.loadExplore(), this.renderView()]);
      this.toast(`@${username} hesabına geçildi!`);
    } catch (e) {
      this.toast(e.message);
    }
  },

  async logout() {
    await this.api('/api/auth/logout', { method: 'POST' });
    this.user = null;
    this.renderAuthSidebar();
    this.renderQuickDemoWidget();
    this.updateBadges();
    this.renderView();
    this.toast('Çıkış yapıldı.');
  },

  bindSearch() {
    const input = document.getElementById('global-search');
    const clearBtn = document.getElementById('search-clear');
    if (!input) return;
    let timer = null;
    input.addEventListener('input', () => {
      clearBtn.classList.toggle('hidden', !input.value);
      clearTimeout(timer);
      timer = setTimeout(() => {
        this.searchQuery = input.value.trim();
        if (this.view !== 'feed') this.view = 'feed';
        this.updateNavActive();
        this.renderView();
      }, 220);
    });
  },

  clearSearch() {
    const input = document.getElementById('global-search');
    const clearBtn = document.getElementById('search-clear');
    if (input) input.value = '';
    if (clearBtn) clearBtn.classList.add('hidden');
    this.searchQuery = '';
    this.activeTag = '';
    this.renderView();
  },

  filterByTag(tag) {
    this.activeTag = tag;
    this.view = 'feed';
    this.updateNavActive();
    this.renderView();
  },

  go(view) {
    this.view = view;
    this.activeTag = '';
    this.updateNavActive();
    this.renderView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  goProfile(username) {
    if (!username) {
      if (!this.user) {
        this.openAuthModal();
        return;
      }
      username = this.user.username;
    }
    this.profileUsername = username;
    this.view = 'profile';
    this.updateNavActive();
    this.renderView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  updateNavActive() {
    document.querySelectorAll('.nav-item, .mob-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === this.view);
    });
  },

  focusComposer() {
    if (!this.user) {
      this.openAuthModal();
      return;
    }
    if (this.view !== 'feed') {
      this.go('feed');
      setTimeout(() => document.getElementById('composer-input')?.focus(), 180);
    } else {
      const el = document.getElementById('composer-input');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    }
  },

  async loadStories() {
    try {
      const data = await this.api('/api/stories');
      this.stories = data.stories || [];
      if (this.view === 'feed') this.renderStoriesStrip();
    } catch {}
  },

  async loadExplore() {
    try {
      const data = await this.api('/api/explore');
      this.exploreData = data;
      this.renderTrendsWidget();
      this.renderWhoToFollow();
    } catch {}
  },

  renderTrendsWidget() {
    const el = document.getElementById('trends-list');
    if (!el) return;
    const trends = this.exploreData.trends || [];
    if (trends.length === 0) {
      el.innerHTML = `<div style="font-size:.84rem;color:var(--text-muted)">Henüz etiket yok.</div>`;
      return;
    }
    el.innerHTML = trends.map((t, i) => `
      <div class="trend-item" onclick="App.filterByTag('${this.esc(t.tag)}')">
        <div>
          <div style="font-size:.7rem;color:var(--text-dim);font-weight:700">${i + 1} • Türkiye Gündemi</div>
          <div class="trend-tag">${this.esc(t.tag)}</div>
        </div>
        <span class="trend-count">${t.count} gönderi</span>
      </div>
    `).join('');
  },

  renderWhoToFollow() {
    const el = document.getElementById('who-to-follow');
    if (!el) return;
    const users = (this.exploreData.users || []).filter((u) => !this.user || u.id !== this.user.id).slice(0, 4);
    el.innerHTML = users.map((u) => `
      <div class="follow-row">
        ${this.avatarHtml(u, 'sm')}
        <div class="follow-info">
          <div class="follow-name" onclick="App.goProfile('${this.esc(u.username)}')">
            ${this.esc(u.display_name)} ${u.verified ? '<span class="verified-tick">✓</span>' : ''}
          </div>
          <div class="follow-handle">@${this.esc(u.username)}</div>
        </div>
        <button class="btn-follow ${u.following ? 'following' : ''}" onclick="App.toggleFollow('${this.esc(u.username)}')">
          ${u.following ? 'Takip' : 'Takip Et'}
        </button>
      </div>
    `).join('');
  },

  async toggleFollow(username) {
    if (!this.user) return this.openAuthModal();
    try {
      await this.api(`/api/users/${encodeURIComponent(username)}/follow`, { method: 'POST' });
      await this.loadExplore();
      if (this.view === 'profile') await this.renderProfileView();
      if (this.view === 'feed') await this.loadFeed();
    } catch (e) {
      this.toast(e.message);
    }
  },

  async renderView() {
    const container = document.getElementById('view-container');
    if (!container) return;
    if (this.view === 'feed') {
      await this.renderFeedView();
    } else if (this.view === 'explore') {
      await this.renderExploreView();
    } else if (this.view === 'notifications') {
      await this.renderNotificationsView();
    } else if (this.view === 'messages') {
      await this.renderMessagesView();
    } else if (this.view === 'bookmarks') {
      await this.renderBookmarksView();
    } else if (this.view === 'profile') {
      await this.renderProfileView();
    }
  },

  async renderFeedView() {
    const container = document.getElementById('view-container');
    const filterPill = this.activeTag || this.searchQuery
      ? `<div class="tool-chip active" onclick="App.clearSearch()">Filtre: ${this.esc(this.activeTag || this.searchQuery)} ✕</div>`
      : '';
    container.innerHTML = `
      <div class="page-header-bar">
        <h1 class="page-header-title">Ana Akış</h1>
        <div style="display:flex;align-items:center;gap:8px">
          ${filterPill}
          <div class="feed-tabs">
            <button class="feed-tab ${this.feedTab === 'for_you' ? 'active' : ''}" onclick="App.switchFeedTab('for_you')">Sana Özel</button>
            <button class="feed-tab ${this.feedTab === 'following' ? 'active' : ''}" onclick="App.switchFeedTab('following')">Takip</button>
          </div>
        </div>
      </div>
      <div id="stories-strip" class="stories-strip"></div>
      ${this.renderComposerHtml()}
      <div id="feed-list" class="feed-list"></div>
    `;
    this.renderStoriesStrip();
    this.bindComposerEvents();
    await this.loadFeed();
  },

  switchFeedTab(tab) {
    if (tab === 'following' && !this.user) return this.openAuthModal();
    this.feedTab = tab;
    this.renderFeedView();
  },

  renderStoriesStrip() {
    const strip = document.getElementById('stories-strip');
    if (!strip) return;
    const addBtn = `
      <button class="story-pill" onclick="App.openStoryModal()">
        <div class="story-ring add-ring">
          <div class="story-inner" style="background:var(--bg-elevated);color:var(--accent);font-size:1.5rem">+</div>
        </div>
        <span class="story-name">Hikayem</span>
      </button>
    `;
    const items = this.stories.map((s, idx) => `
      <button class="story-pill" onclick="App.openStoryViewer(${idx})">
        <div class="story-ring">
          <div class="story-inner" style="background:${this.esc(s.avatar_color || '#6366f1')}">
            ${this.esc((s.display_name || s.username).slice(0, 1).toUpperCase())}
          </div>
        </div>
        <span class="story-name">${this.esc(s.display_name.split(' ')[0])}</span>
      </button>
    `).join('');
    strip.innerHTML = addBtn + items;
  },

  renderComposerHtml() {
    const avatar = this.user
      ? this.avatarHtml(this.user)
      : `<div class="avatar" style="background:#334155" onclick="App.openAuthModal()">?</div>`;
    return `
      <div class="composer-card">
        ${avatar}
        <div class="composer-body">
          <textarea id="composer-input" class="composer-textarea" maxlength="500" placeholder="SosyalBaba'da bugün neler oluyor? (#etiket ekle)"></textarea>
          <div id="composer-media-preview" class="composer-preview hidden">
            <img id="composer-preview-img" src="" alt="Önizleme" />
            <button class="preview-remove" onclick="App.removeComposerMedia()">✕</button>
          </div>
          <div id="composer-poll-box" class="poll-builder ${this.composerPollOpen ? '' : 'hidden'}">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:.82rem;font-weight:700">
              <span>📊 Anket Seçenekleri</span>
              <button class="tool-chip" onclick="App.togglePollBuilder()">Kaldır</button>
            </div>
            <input class="poll-input" id="poll-opt-0" placeholder="1. Seçenek" maxlength="60" />
            <input class="poll-input" id="poll-opt-1" placeholder="2. Seçenek" maxlength="60" />
            <input class="poll-input" id="poll-opt-2" placeholder="3. Seçenek (opsiyonel)" maxlength="60" />
          </div>
          <div class="composer-footer">
            <div class="composer-tools">
              <label class="tool-chip" style="cursor:pointer">
                🖼️ Fotoğraf
                <input type="file" id="composer-file" accept="image/*" hidden />
              </label>
              <button type="button" class="tool-chip ${this.composerPollOpen ? 'active' : ''}" onclick="App.togglePollBuilder()">📊 Anket</button>
              <button type="button" class="tool-chip" onclick="App.insertTag('#SosyalBaba')">#SosyalBaba</button>
              <button type="button" class="tool-chip" onclick="App.insertTag('🔥')">🔥</button>
            </div>
            <div class="composer-submit-wrap">
              <span id="char-counter" class="char-counter">0 / 500</span>
              <button class="btn-primary" id="btn-publish-post" onclick="App.publishPost()">Paylaş</button>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  bindComposerEvents() {
    const input = document.getElementById('composer-input');
    const counter = document.getElementById('char-counter');
    const fileInput = document.getElementById('composer-file');
    if (input && counter) {
      input.addEventListener('input', () => {
        const len = input.value.length;
        counter.textContent = `${len} / 500`;
        counter.className = 'char-counter' + (len > 440 ? ' warn' : '');
      });
    }
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 4.5 * 1024 * 1024) {
          this.toast('Görsel 4.5MB sınırını aşamaz.');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          this.composerMediaData = String(reader.result || '');
          const prev = document.getElementById('composer-media-preview');
          const img = document.getElementById('composer-preview-img');
          if (prev && img) {
            img.src = this.composerMediaData;
            prev.classList.remove('hidden');
          }
        };
        reader.readAsDataURL(file);
      });
    }
  },

  removeComposerMedia() {
    this.composerMediaData = '';
    const prev = document.getElementById('composer-media-preview');
    if (prev) prev.classList.add('hidden');
    const fileInput = document.getElementById('composer-file');
    if (fileInput) fileInput.value = '';
  },

  togglePollBuilder() {
    this.composerPollOpen = !this.composerPollOpen;
    const box = document.getElementById('composer-poll-box');
    if (box) box.classList.toggle('hidden', !this.composerPollOpen);
  },

  insertTag(text) {
    const input = document.getElementById('composer-input');
    if (!input) return;
    const space = input.value && !input.value.endsWith(' ') ? ' ' : '';
    input.value += space + text + ' ';
    input.dispatchEvent(new Event('input'));
    input.focus();
  },

  async publishPost() {
    if (!this.user) return this.openAuthModal();
    const input = document.getElementById('composer-input');
    const content = (input?.value || '').trim();
    const pollOptions = this.composerPollOpen
      ? ['poll-opt-0', 'poll-opt-1', 'poll-opt-2'].map((id) => document.getElementById(id)?.value.trim()).filter(Boolean)
      : [];
    if (!content && !this.composerMediaData) {
      return this.toast('Bir şeyler yaz veya fotoğraf seç!');
    }
    try {
      await this.api('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          content,
          media_data: this.composerMediaData,
          poll_options: pollOptions
        })
      });
      if (input) input.value = '';
      this.removeComposerMedia();
      this.composerPollOpen = false;
      this.toast('Gönderi paylaşıldı! 🚀');
      await Promise.all([this.loadFeed(), this.loadExplore()]);
    } catch (e) {
      this.toast(e.message);
    }
  },

  async loadFeed(customListId = 'feed-list', customParams = {}) {
    const list = document.getElementById(customListId);
    if (!list) return;
    const params = new URLSearchParams();
    params.set('tab', customParams.tab || this.feedTab);
    if (this.searchQuery && !customParams.username) params.set('q', this.searchQuery);
    if (this.activeTag && !customParams.username) params.set('tag', this.activeTag);
    if (customParams.username) params.set('username', customParams.username);

    const data = await this.api(`/api/feed?${params.toString()}`);
    this.posts = data.posts || [];
    if (this.posts.length === 0) {
      list.innerHTML = `<div class="empty-state">Burada henüz gönderi yok. İlk gönderiyi sen paylaş! ✨</div>`;
      return;
    }
    list.innerHTML = this.posts.map((p) => this.renderPostCard(p)).join('');
  },

  formatContent(text) {
    const safe = this.esc(text);
    return safe.replace(/(#[a-zA-ZçğıöşüÇĞİÖŞÜ0-9_]+)/g, (m) => {
      return `<span class="hashtag-link" onclick="App.filterByTag('${m}')">${m}</span>`;
    });
  },

  renderPostCard(p) {
    const a = p.author;
    const isMine = this.user && (this.user.id === p.user_id || this.user.username === 'baba');
    const commentsOpen = this.openComments.has(p.id);
    const comments = this.commentsCache.get(p.id) || [];

    let pollHtml = '';
    if (p.poll && p.poll.options?.length) {
      const total = p.poll.total_votes || 0;
      const hasVoted = p.poll.user_vote !== null && p.poll.user_vote !== undefined;
      pollHtml = `
        <div class="poll-box">
          ${p.poll.options.map((opt) => {
            const pct = total > 0 ? Math.round((opt.count / total) * 100) : 0;
            const isUserChoice = p.poll.user_vote === opt.idx;
            return `
              <button class="poll-option ${isUserChoice ? 'voted' : ''}" onclick="App.votePoll(${p.id}, ${opt.idx})">
                <div class="poll-bar" style="width:${hasVoted ? pct : 0}%"></div>
                <span class="poll-label">${isUserChoice ? '✓ ' : ''}${this.esc(opt.label)}</span>
                ${hasVoted ? `<span class="poll-pct">%${pct}</span>` : ''}
              </button>
            `;
          }).join('')}
          <div class="poll-meta">${total} oy</div>
        </div>
      `;
    }

    return `
      <article class="post-card" id="post-${p.id}">
        <div class="post-head">
          ${this.avatarHtml(a)}
          <div class="post-author-meta">
            <div class="post-author-row">
              <span class="post-name" onclick="App.goProfile('${this.esc(a.username)}')">${this.esc(a.display_name)}</span>
              ${a.verified ? '<span class="verified-tick" title="Doğrulanmış">✓</span>' : ''}
              ${a.badge ? `<span class="role-badge">${this.esc(a.badge)}</span>` : ''}
            </div>
            <div class="post-handle-time">@${this.esc(a.username)} • ${this.timeAgo(p.created_at)}</div>
          </div>
          ${isMine ? `<button class="action-btn danger" title="Sil" onclick="App.deletePost(${p.id})">🗑️</button>` : ''}
        </div>
        ${p.content ? `<div class="post-content">${this.formatContent(p.content)}</div>` : ''}
        ${p.media_url ? `<div class="post-media"><img src="${this.esc(p.media_url)}" alt="Medya" onclick="App.openLightbox('${this.esc(p.media_url)}')"/></div>` : ''}
        ${pollHtml}
        <div class="post-actions">
          <button class="action-btn ${p.viewer.liked ? 'liked' : ''}" onclick="App.postAction(${p.id}, 'like')">
            <span>${p.viewer.liked ? '❤️' : '🤍'}</span>
            <span>${p.stats.likes}</span>
          </button>
          <button class="action-btn" onclick="App.toggleComments(${p.id})">
            <span>💬</span>
            <span>${p.stats.comments}</span>
          </button>
          <button class="action-btn ${p.viewer.reposted ? 'reposted' : ''}" onclick="App.postAction(${p.id}, 'repost')">
            <span>🔁</span>
            <span>${p.stats.reposts}</span>
          </button>
          <button class="action-btn ${p.viewer.bookmarked ? 'bookmarked' : ''}" onclick="App.postAction(${p.id}, 'bookmark')">
            <span>${p.viewer.bookmarked ? '🔖' : '📑'}</span>
          </button>
        </div>
        ${commentsOpen ? `
          <div class="comments-drawer">
            ${comments.map((c) => `
              <div class="comment-item">
                ${this.avatarHtml(c, 'sm')}
                <div style="flex:1;min-width:0">
                  <div style="font-size:.82rem;font-weight:800">
                    ${this.esc(c.display_name)} <span style="color:var(--text-muted);font-weight:500">@${this.esc(c.username)} • ${this.timeAgo(c.created_at)}</span>
                  </div>
                  <div style="font-size:.88rem;margin-top:2px">${this.esc(c.content)}</div>
                </div>
              </div>
            `).join('')}
            <form class="comment-form" onsubmit="App.submitComment(event, ${p.id})">
              <input class="comment-input" id="comment-input-${p.id}" placeholder="Yorum yaz..." maxlength="300" />
              <button class="btn-primary" type="submit">Gönder</button>
            </form>
          </div>
        ` : ''}
      </article>
    `;
  },

  async postAction(postId, action) {
    if (!this.user) return this.openAuthModal();
    try {
      await this.api(`/api/posts/${postId}/${action}`, { method: 'POST' });
      await this.refreshCurrentFeedList();
    } catch (e) {
      this.toast(e.message);
    }
  },

  async votePoll(postId, optionIdx) {
    if (!this.user) return this.openAuthModal();
    try {
      await this.api(`/api/posts/${postId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ option_idx: optionIdx })
      });
      await this.refreshCurrentFeedList();
    } catch (e) {
      this.toast(e.message);
    }
  },

  async deletePost(postId) {
    try {
      await this.api(`/api/posts/${postId}`, { method: 'DELETE' });
      this.toast('Gönderi silindi.');
      await Promise.all([this.refreshCurrentFeedList(), this.loadExplore()]);
    } catch (e) {
      this.toast(e.message);
    }
  },

  async toggleComments(postId) {
    if (this.openComments.has(postId)) {
      this.openComments.delete(postId);
      await this.refreshCurrentFeedList();
      return;
    }
    const data = await this.api(`/api/posts/${postId}/comments`);
    this.commentsCache.set(postId, data.comments || []);
    this.openComments.add(postId);
    await this.refreshCurrentFeedList();
  },

  async submitComment(e, postId) {
    e.preventDefault();
    if (!this.user) return this.openAuthModal();
    const input = document.getElementById(`comment-input-${postId}`);
    const content = (input?.value || '').trim();
    if (!content) return;
    try {
      await this.api(`/api/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content })
      });
      const data = await this.api(`/api/posts/${postId}/comments`);
      this.commentsCache.set(postId, data.comments || []);
      await this.refreshCurrentFeedList();
    } catch (err) {
      this.toast(err.message);
    }
  },

  async refreshCurrentFeedList() {
    if (this.view === 'feed') return this.loadFeed('feed-list');
    if (this.view === 'bookmarks') return this.loadFeed('bookmarks-list', { tab: 'bookmarks' });
    if (this.view === 'profile') return this.loadFeed('profile-posts-list', { username: this.profileUsername });
    if (this.view === 'explore') return this.loadFeed('explore-feed-list', { tab: 'for_you' });
  },

  async renderExploreView() {
    await this.loadExplore();
    const container = document.getElementById('view-container');
    const trends = this.exploreData.trends || [];
    const users = this.exploreData.users || [];
    container.innerHTML = `
      <div class="page-header-bar">
        <h1 class="page-header-title">🧭 Keşfet</h1>
      </div>
      <div class="widget-card">
        <div class="widget-head"><h3>🔥 Öne Çıkan Etiketler</h3></div>
        <div class="demo-chips">
          ${trends.map((t) => `<button class="demo-chip" onclick="App.filterByTag('${this.esc(t.tag)}')">${this.esc(t.tag)} (${t.count})</button>`).join('')}
        </div>
      </div>
      <div class="widget-card">
        <div class="widget-head"><h3>👥 SosyalBaba Topluluğu</h3></div>
        <div class="follow-list">
          ${users.map((u) => `
            <div class="follow-row">
              ${this.avatarHtml(u)}
              <div class="follow-info">
                <div class="follow-name" onclick="App.goProfile('${this.esc(u.username)}')">
                  ${this.esc(u.display_name)} ${u.verified ? '<span class="verified-tick">✓</span>' : ''}
                </div>
                <div class="follow-handle">@${this.esc(u.username)} • ${this.esc(u.bio || '')}</div>
              </div>
              ${this.user && this.user.id === u.id ? '' : `<button class="btn-follow ${u.following ? 'following' : ''}" onclick="App.toggleFollow('${this.esc(u.username)}')">${u.following ? 'Takip' : 'Takip Et'}</button>`}
            </div>
          `).join('')}
        </div>
      </div>
      <div id="explore-feed-list" class="feed-list"></div>
    `;
    await this.loadFeed('explore-feed-list', { tab: 'for_you' });
  },

  async renderNotificationsView() {
    const container = document.getElementById('view-container');
    if (!this.user) {
      container.innerHTML = `<div class="empty-state">Bildirimlerini görmek için giriş yapmalısın. <br><br><button class="btn-primary" onclick="App.openAuthModal()">Giriş Yap</button></div>`;
      return;
    }
    await this.loadNotifications();
  },

  async loadNotifications() {
    const container = document.getElementById('view-container');
    const data = await this.api('/api/notifications');
    const list = data.notifications || [];
    container.innerHTML = `
      <div class="page-header-bar">
        <h1 class="page-header-title">🔔 Bildirimler</h1>
        <button class="btn-secondary" onclick="App.markAllRead()">Tümünü Okundu İşaretle</button>
      </div>
      <div class="feed-list">
        ${list.length === 0 ? '<div class="empty-state">Henüz bildirim yok.</div>' : list.map((n) => `
          <div class="notif-item ${n.is_read ? '' : 'unread'}">
            ${this.avatarHtml({ username: n.actor_username, display_name: n.actor_name, avatar_color: n.actor_color, avatar_url: n.actor_avatar }, 'sm')}
            <div style="flex:1">
              <div><b style="cursor:pointer" onclick="App.goProfile('${this.esc(n.actor_username)}')">${this.esc(n.actor_name)}</b> ${this.esc(n.text)}</div>
              <div style="font-size:.76rem;color:var(--text-muted);margin-top:3px">${this.timeAgo(n.created_at)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  },

  async markAllRead() {
    await this.api('/api/notifications/read', { method: 'POST' });
    await this.refreshAuth();
    await this.loadNotifications();
    this.toast('Tüm bildirimler okundu.');
  },

  async renderMessagesView() {
    const container = document.getElementById('view-container');
    if (!this.user) {
      container.innerHTML = `<div class="empty-state">Mesajlaşmak için giriş yapmalısın. <br><br><button class="btn-primary" onclick="App.openAuthModal()">Giriş Yap</button></div>`;
      return;
    }
    container.innerHTML = `
      <div class="page-header-bar"><h1 class="page-header-title">💬 Doğrudan Mesajlar</h1></div>
      <div class="dm-shell">
        <div class="dm-peers" id="dm-peers"></div>
        <div class="dm-chat" id="dm-chat"></div>
      </div>
    `;
    await this.loadConversations();
  },

  async loadConversations(keepPeer = false) {
    const data = await this.api('/api/messages/conversations');
    this.conversations = data.conversations || [];
    if (!keepPeer && !this.activePeerId && this.conversations.length > 0) {
      this.activePeerId = this.conversations[0].id;
    }
    const peersEl = document.getElementById('dm-peers');
    if (!peersEl) return;
    peersEl.innerHTML = this.conversations.map((c) => `
      <div class="dm-peer ${this.activePeerId === c.id ? 'active' : ''}" onclick="App.openConversation(${c.id})">
        ${this.avatarHtml(c, 'sm')}
        <div style="flex:1;min-width:0">
          <div style="font-weight:700;font-size:.86rem;display:flex;justify-content:space-between">
            <span>${this.esc(c.display_name)}</span>
            ${c.unread_count > 0 ? `<span class="nav-badge">${c.unread_count}</span>` : ''}
          </div>
          <div style="font-size:.75rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
            ${this.esc(c.last_message || '@' + c.username)}
          </div>
        </div>
      </div>
    `).join('');
    if (this.activePeerId) {
      await this.openConversation(this.activePeerId, true);
    }
  },

  async openConversation(peerId, skipPeersReload = false) {
    this.activePeerId = peerId;
    const peer = this.conversations.find((c) => c.id === peerId);
    const data = await this.api(`/api/messages/${peerId}`);
    this.dmMessages = data.messages || [];
    this.refreshAuth();
    const chatEl = document.getElementById('dm-chat');
    if (!chatEl) return;
    chatEl.innerHTML = `
      <div class="dm-chat-head">
        ${peer ? this.avatarHtml(peer, 'sm') : ''}
        <span>${this.esc(peer?.display_name || 'Sohbet')}</span>
      </div>
      <div class="dm-messages" id="dm-messages-scroll">
        ${this.dmMessages.length === 0 ? '<div style="color:var(--text-muted);margin:auto">İlk mesajı gönder 👋</div>' : this.dmMessages.map((m) => `
          <div class="dm-bubble ${m.sender_id === this.user.id ? 'mine' : 'theirs'}">
            <div>${this.esc(m.content)}</div>
            <div style="font-size:.68rem;opacity:.75;margin-top:4px;text-align:right">${this.timeAgo(m.created_at)}</div>
          </div>
        `).join('')}
      </div>
      <form class="dm-input-bar" onsubmit="App.sendDm(event)">
        <input class="comment-input" id="dm-input" placeholder="Mesaj yaz..." maxlength="1000" />
        <button class="btn-primary" type="submit">Gönder</button>
      </form>
    `;
    const sc = document.getElementById('dm-messages-scroll');
    if (sc) sc.scrollTop = sc.scrollHeight;
    if (!skipPeersReload) await this.loadConversations(true);
  },

  async sendDm(e) {
    e.preventDefault();
    const input = document.getElementById('dm-input');
    const content = (input?.value || '').trim();
    if (!content || !this.activePeerId) return;
    await this.api(`/api/messages/${this.activePeerId}`, {
      method: 'POST',
      body: JSON.stringify({ content })
    });
    if (input) input.value = '';
    await this.openConversation(this.activePeerId);
  },

  async renderBookmarksView() {
    const container = document.getElementById('view-container');
    if (!this.user) {
      container.innerHTML = `<div class="empty-state">Kaydedilenleri görmek için giriş yapmalısın. <br><br><button class="btn-primary" onclick="App.openAuthModal()">Giriş Yap</button></div>`;
      return;
    }
    container.innerHTML = `
      <div class="page-header-bar"><h1 class="page-header-title">🔖 Kaydedilenler</h1></div>
      <div id="bookmarks-list" class="feed-list"></div>
    `;
    await this.loadFeed('bookmarks-list', { tab: 'bookmarks' });
  },

  async renderProfileView() {
    const container = document.getElementById('view-container');
    const uname = this.profileUsername || this.user?.username || 'baba';
    const data = await this.api(`/api/users/${encodeURIComponent(uname)}`);
    const p = data.profile;
    const isMe = this.user && this.user.id === p.id;
    container.innerHTML = `
      <div class="page-header-bar">
        <h1 class="page-header-title">${this.esc(p.display_name)}</h1>
        <span style="font-size:.82rem;color:var(--text-muted)">${p.posts_count} gönderi</span>
      </div>
      <div class="profile-card">
        <div class="profile-cover" style="background:${this.esc(p.cover_gradient)}"></div>
        <div class="profile-main">
          <div class="profile-top-row">
            ${this.avatarHtml(p, 'lg')}
            <div style="display:flex;gap:8px">
              ${isMe
                ? `<button class="btn-secondary" onclick="App.openEditProfileModal()">Profili Düzenle</button>`
                : `<button class="btn-primary" onclick="App.toggleFollow('${this.esc(p.username)}')">${p.is_following ? 'Takip Ediliyor' : 'Takip Et'}</button>
                   <button class="btn-secondary" onclick="App.startDmWith(${p.id})">Mesaj At</button>`
              }
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 style="margin:0;font-size:1.3rem">${this.esc(p.display_name)}</h2>
            ${p.verified ? '<span class="verified-tick">✓</span>' : ''}
            ${p.badge ? `<span class="role-badge">${this.esc(p.badge)}</span>` : ''}
          </div>
          <div style="color:var(--text-muted);font-size:.88rem;margin-bottom:10px">@${this.esc(p.username)}</div>
          <div style="font-size:.95rem;line-height:1.5">${this.esc(p.bio || '')}</div>
          <div class="profile-stats">
            <span><b>${p.following_count}</b> Takip</span>
            <span><b>${p.followers_count}</b> Takipçi</span>
            <span><b>${p.posts_count}</b> Gönderi</span>
          </div>
        </div>
      </div>
      <div id="profile-posts-list" class="feed-list"></div>
    `;
    await this.loadFeed('profile-posts-list', { username: p.username });
  },

  startDmWith(userId) {
    if (!this.user) return this.openAuthModal();
    this.activePeerId = userId;
    this.go('messages');
  },

  openStoryViewer(idx) {
    const s = this.stories[idx];
    if (!s) return;
    const viewer = document.getElementById('story-viewer');
    const card = document.getElementById('story-card-content');
    card.style.background = s.bg_gradient;
    card.innerHTML = `
      <div>
        <div class="story-progress"><div class="story-progress-fill"></div></div>
        <div style="display:flex;align-items:center;gap:10px;margin-top:14px">
          ${this.avatarHtml(s, 'sm')}
          <div>
            <div style="font-weight:800">${this.esc(s.display_name)}</div>
            <div style="font-size:.76rem;opacity:.85">@${this.esc(s.username)} • ${this.timeAgo(s.created_at)}</div>
          </div>
          <button class="icon-btn" style="margin-left:auto;background:rgba(0,0,0,.35);color:#fff;border:none" onclick="App.closeStoryViewer()">✕</button>
        </div>
      </div>
      <div style="font-size:1.35rem;font-weight:800;line-height:1.45;text-shadow:0 4px 18px rgba(0,0,0,.35)">
        ${this.esc(s.caption)}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:.78rem;opacity:.85">Hikaye ${idx + 1} / ${this.stories.length}</span>
        ${idx + 1 < this.stories.length ? `<button class="btn-secondary" style="background:rgba(255,255,255,.2);border:none;color:#fff" onclick="App.openStoryViewer(${idx + 1})">Sonraki →</button>` : ''}
      </div>
    `;
    viewer.classList.remove('hidden');
    clearTimeout(this.storyTimer);
    this.storyTimer = setTimeout(() => {
      if (idx + 1 < this.stories.length) this.openStoryViewer(idx + 1);
      else this.closeStoryViewer();
    }, 5000);
  },

  closeStoryViewer() {
    clearTimeout(this.storyTimer);
    document.getElementById('story-viewer')?.classList.add('hidden');
  },

  openStoryModal() {
    if (!this.user) return this.openAuthModal();
    this.openModal(`
      <h3 style="margin:0 0 14px">✨ Yeni Hikaye Paylaş</h3>
      <div class="field-group">
        <label>Hikaye Mesajın</label>
        <textarea id="story-caption-input" class="field-input" rows="3" maxlength="220" placeholder="Bugün modun nasıl?"></textarea>
      </div>
      <div class="field-group">
        <label>Arka Plan Teması</label>
        <select id="story-bg-input" class="field-input">
          <option value="linear-gradient(135deg, #6366f1, #a855f7)">İndigo & Mor</option>
          <option value="linear-gradient(135deg, #f59e0b, #ef4444)">Gün Batımı Ateşi</option>
          <option value="linear-gradient(135deg, #10b981, #06b6d4)">Okyanus Zümrüt</option>
          <option value="linear-gradient(135deg, #ec4899, #8b5cf6)">Neon Pembe</option>
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button class="btn-secondary" onclick="App.closeModal()">Vazgeç</button>
        <button class="btn-primary" onclick="App.submitStory()">Hikayeyi Yayınla</button>
      </div>
    `);
  },

  async submitStory() {
    const caption = document.getElementById('story-caption-input')?.value.trim();
    const bg_gradient = document.getElementById('story-bg-input')?.value;
    if (!caption) return this.toast('Bir metin yazmalısın.');
    try {
      await this.api('/api/stories', {
        method: 'POST',
        body: JSON.stringify({ caption, bg_gradient })
      });
      this.closeModal();
      await this.loadStories();
      this.toast('Hikayen paylaşıldı!');
    } catch (e) {
      this.toast(e.message);
    }
  },

  openAuthModal(mode = 'login') {
    this.openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
        <h3 style="margin:0">${mode === 'login' ? 'SosyalBaba’ya Giriş Yap' : 'Yeni Hesap Oluştur'}</h3>
        <button class="icon-btn" onclick="App.closeModal()">✕</button>
      </div>
      <div class="feed-tabs" style="margin-bottom:14px">
        <button class="feed-tab ${mode === 'login' ? 'active' : ''}" style="flex:1" onclick="App.openAuthModal('login')">Giriş Yap</button>
        <button class="feed-tab ${mode === 'register' ? 'active' : ''}" style="flex:1" onclick="App.openAuthModal('register')">Kayıt Ol</button>
      </div>
      <form onsubmit="App.submitAuth(event, '${mode}')">
        <div class="field-group">
          <label>Kullanıcı Adı</label>
          <input class="field-input" id="auth-username" placeholder="ör: kerem" required />
        </div>
        ${mode === 'register' ? `
          <div class="field-group">
            <label>Görünen Ad</label>
            <input class="field-input" id="auth-display" placeholder="ör: Kerem Demir" required />
          </div>
        ` : ''}
        <div class="field-group">
          <label>Şifre</label>
          <input class="field-input" type="password" id="auth-password" placeholder="••••••" required />
        </div>
        <button class="btn-primary" style="width:100%;padding:12px;margin-top:6px" type="submit">
          ${mode === 'login' ? 'Giriş Yap' : 'Hesabı Oluştur'}
        </button>
      </form>
      <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
        <div style="font-size:.76rem;color:var(--text-muted);margin-bottom:8px">Veya tek tıkla demo hesaba gir (Şifre: 123456):</div>
        <div class="demo-chips">
          <button class="demo-chip" onclick="App.closeModal();App.quickDemoLogin('kerem')">@kerem</button>
          <button class="demo-chip" onclick="App.closeModal();App.quickDemoLogin('baba')">@baba</button>
          <button class="demo-chip" onclick="App.closeModal();App.quickDemoLogin('elif')">@elif</button>
        </div>
      </div>
    `);
  },

  async submitAuth(e, mode) {
    e.preventDefault();
    const username = document.getElementById('auth-username')?.value.trim();
    const password = document.getElementById('auth-password')?.value;
    const display_name = document.getElementById('auth-display')?.value.trim();
    try {
      await this.api(mode === 'login' ? '/api/auth/login' : '/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, password, display_name })
      });
      this.closeModal();
      await this.refreshAuth();
      await Promise.all([this.loadExplore(), this.renderView()]);
      this.toast('Hoş geldin! 🎉');
    } catch (err) {
      this.toast(err.message);
    }
  },

  openEditProfileModal() {
    if (!this.user) return;
    this.openModal(`
      <h3 style="margin:0 0 14px">Profili Düzenle</h3>
      <div class="field-group">
        <label>Görünen Ad</label>
        <input class="field-input" id="edit-display" value="${this.esc(this.user.display_name)}" maxlength="40" />
      </div>
      <div class="field-group">
        <label>Biyografi</label>
        <textarea class="field-input" id="edit-bio" rows="3" maxlength="180">${this.esc(this.user.bio || '')}</textarea>
      </div>
      <div class="field-group">
        <label>Avatar Rengi</label>
        <input type="color" id="edit-color" value="${this.esc(this.user.avatar_color || '#6366f1')}" style="width:60px;height:36px;border:none;background:none" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button class="btn-secondary" onclick="App.closeModal()">İptal</button>
        <button class="btn-primary" onclick="App.saveProfile()">Kaydet</button>
      </div>
    `);
  },

  async saveProfile() {
    const display_name = document.getElementById('edit-display')?.value.trim();
    const bio = document.getElementById('edit-bio')?.value.trim();
    const avatar_color = document.getElementById('edit-color')?.value;
    try {
      await this.api('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ display_name, bio, avatar_color })
      });
      this.closeModal();
      await this.refreshAuth();
      await this.renderProfileView();
      this.toast('Profil güncellendi!');
    } catch (e) {
      this.toast(e.message);
    }
  },

  openModal(html) {
    const box = document.getElementById('modal-box');
    const bd = document.getElementById('modal-backdrop');
    if (box && bd) {
      box.innerHTML = html;
      bd.classList.remove('hidden');
    }
  },

  closeModal() {
    document.getElementById('modal-backdrop')?.classList.add('hidden');
  },

  openLightbox(src) {
    const lb = document.getElementById('lightbox');
    const img = document.getElementById('lightbox-img');
    if (lb && img) {
      img.src = src;
      lb.classList.remove('hidden');
    }
  },

  closeLightbox() {
    document.getElementById('lightbox')?.classList.add('hidden');
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
