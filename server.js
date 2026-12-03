'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const { db, UPLOADS_DIR, hashPassword, verifyPassword } = require('./db');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon'
};

// Connected SSE clients for real-time updates
const sseClients = new Set();
function broadcastEvent(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch {
      sseClients.delete(res);
    }
  }
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function getAuthUser(req) {
  const authHeader = req.headers.authorization || '';
  let token = '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req);
    token = cookies.sb_token || '';
  }
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.username, u.display_name, u.bio, u.avatar_color, u.avatar_url,
           u.cover_gradient, u.badge, u.verified, u.created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  return row || null;
}

function readBody(req, limitBytes = 6 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function saveBase64Media(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return '';
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 5 * 1024 * 1024) {
    throw new Error('IMAGE_TOO_LARGE');
  }
  const filename = `sb-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
  return `/uploads/${filename}`;
}

function enrichPost(post, viewerId) {
  const likeCount = db.prepare('SELECT COUNT(*) AS c FROM likes WHERE post_id = ?').get(post.id).c;
  const commentCount = db.prepare('SELECT COUNT(*) AS c FROM comments WHERE post_id = ?').get(post.id).c;
  const repostCount = db.prepare('SELECT COUNT(*) AS c FROM reposts WHERE post_id = ?').get(post.id).c;

  const liked = viewerId
    ? !!db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND post_id = ?').get(viewerId, post.id)
    : false;
  const reposted = viewerId
    ? !!db.prepare('SELECT 1 FROM reposts WHERE user_id = ? AND post_id = ?').get(viewerId, post.id)
    : false;
  const bookmarked = viewerId
    ? !!db.prepare('SELECT 1 FROM bookmarks WHERE user_id = ? AND post_id = ?').get(viewerId, post.id)
    : false;
  const followingAuthor = viewerId && viewerId !== post.user_id
    ? !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(viewerId, post.user_id)
    : false;

  let poll = null;
  if (post.poll_json) {
    try {
      const parsed = JSON.parse(post.poll_json);
      const votes = db.prepare('SELECT option_idx, COUNT(*) AS c FROM poll_votes WHERE post_id = ? GROUP BY option_idx').all(post.id);
      const countMap = new Map(votes.map((v) => [v.option_idx, v.c]));
      let totalVotes = 0;
      const options = (parsed.options || []).map((label, idx) => {
        const count = countMap.get(idx) || 0;
        totalVotes += count;
        return { idx, label, count };
      });
      const userVoteRow = viewerId
        ? db.prepare('SELECT option_idx FROM poll_votes WHERE post_id = ? AND user_id = ?').get(post.id, viewerId)
        : null;
      poll = {
        question: parsed.question || '',
        options,
        total_votes: totalVotes,
        user_vote: userVoteRow ? userVoteRow.option_idx : null
      };
    } catch {
      poll = null;
    }
  }


  const reactionRows = db.prepare(`
    SELECT emoji, unified, COUNT(*) AS count
    FROM post_reactions
    WHERE post_id = ?
    GROUP BY emoji, unified
    ORDER BY count DESC, MIN(created_at) ASC
  `).all(post.id);
  const viewerReacts = viewerId
    ? new Set(db.prepare('SELECT emoji FROM post_reactions WHERE post_id = ? AND user_id = ?').all(post.id, viewerId).map((r) => r.emoji))
    : new Set();
  const reactions = reactionRows.map((r) => ({
    emoji: r.emoji,
    unified: r.unified,
    count: r.count,
    reacted: viewerReacts.has(r.emoji)
  }));
  return {
    id: post.id,
    user_id: post.user_id,
    content: post.content,
    media_url: post.media_url,
    media_type: post.media_type,
    poll,
    reactions,
    created_at: post.created_at,
    author: {
      id: post.user_id,
      username: post.username,
      display_name: post.display_name,
      avatar_color: post.avatar_color,
      avatar_url: post.avatar_url,
      badge: post.badge,
      verified: !!post.verified,
      following: followingAuthor
    },
    stats: {
      likes: likeCount,
      comments: commentCount,
      reposts: repostCount
    },
    viewer: {
      liked,
      reposted,
      bookmarked
    }
  };
}

function createNotification(userId, actorId, type, postId, text) {
  if (!userId || userId === actorId) return;
  db.prepare(`
    INSERT INTO notifications (user_id, actor_id, type, post_id, text, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(userId, actorId, type, postId || null, text, Date.now());
  broadcastEvent('notification', { userId, type });
}

function serveStaticFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bulunamadı');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
    });
    res.end(data);
  });
}

async function handleApi(req, res, urlObj) {
  const { pathname, searchParams } = urlObj;
  const method = req.method || 'GET';
  const viewer = getAuthUser(req);

  // Health check
  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, app: 'SosyalBaba', time: Date.now() });
  }

  // SSE real-time stream
  if (method === 'GET' && pathname === '/api/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });
    res.write('event: connected\ndata: {"ok":true}\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // Auth: me
  if (method === 'GET' && pathname === '/api/auth/me') {
    if (!viewer) {
      return sendJson(res, 200, { user: null });
    }
    const unreadNotifs = db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0').get(viewer.id).c;
    const unreadMsgs = db.prepare('SELECT COUNT(*) AS c FROM messages WHERE receiver_id = ? AND is_read = 0').get(viewer.id).c;
    return sendJson(res, 200, { user: { ...viewer, unread_notifs: unreadNotifs, unread_msgs: unreadMsgs } });
  }

  // Auth: register
  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readBody(req);
    const username = String(body.username || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    const displayName = String(body.display_name || '').trim();
    const password = String(body.password || '');

    if (username.length < 3 || username.length > 24) {
      return sendJson(res, 400, { error: 'Kullanıcı adı 3-24 karakter (harf, rakam, _) olmalıdır.' });
    }
    if (displayName.length < 2 || displayName.length > 40) {
      return sendJson(res, 400, { error: 'Görünen ad 2-40 karakter olmalıdır.' });
    }
    if (password.length < 4) {
      return sendJson(res, 400, { error: 'Şifre en az 4 karakter olmalıdır.' });
    }
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) {
      return sendJson(res, 409, { error: 'Bu kullanıcı adı zaten alınmış.' });
    }
    const palette = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6', '#06b6d4', '#ef4444'];
    const color = palette[Math.floor(Math.random() * palette.length)];
    const now = Date.now();
    const result = db.prepare(`
      INSERT INTO users (username, display_name, bio, avatar_color, badge, verified, password_hash, created_at)
      VALUES (?, ?, ?, ?, 'Üye', 0, ?, ?)
    `).run(username, displayName, 'SosyalBaba topluluğuna yeni katıldı ✨', color, hashPassword(password), now);

    const userId = Number(result.lastInsertRowid);
    // Auto-follow SosyalBaba official account
    const baba = db.prepare("SELECT id FROM users WHERE username = 'baba'").get();
    if (baba) {
      db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(userId, baba.id, now);
    }

    const token = crypto.randomBytes(24).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, now);
    const user = db.prepare('SELECT id, username, display_name, bio, avatar_color, avatar_url, cover_gradient, badge, verified, created_at FROM users WHERE id = ?').get(userId);

    return sendJson(res, 201, { token, user }, {
      'Set-Cookie': `sb_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`
    });
  }

  // Auth: login
  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readBody(req);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const userRow = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      return sendJson(res, 401, { error: 'Kullanıcı adı veya şifre hatalı.' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userRow.id, Date.now());
    const { password_hash, ...safeUser } = userRow;
    return sendJson(res, 200, { token, user: safeUser }, {
      'Set-Cookie': `sb_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`
    });
  }

  // Auth: logout
  if (method === 'POST' && pathname === '/api/auth/logout') {
    const cookies = parseCookies(req);
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : (cookies.sb_token || '');
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': 'sb_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
    });
  }

  // Feed
  if (method === 'GET' && pathname === '/api/feed') {
    const tab = searchParams.get('tab') || 'for_you';
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const tag = (searchParams.get('tag') || '').trim().toLowerCase();
    const username = (searchParams.get('username') || '').trim().toLowerCase();

    let sql = `
      SELECT p.*, u.username, u.display_name, u.avatar_color, u.avatar_url, u.badge, u.verified
      FROM posts p
      JOIN users u ON u.id = p.user_id
    `;
    const conditions = [];
    const params = [];

    if (tab === 'following' && viewer) {
      conditions.push('(p.user_id = ? OR p.user_id IN (SELECT following_id FROM follows WHERE follower_id = ?))');
      params.push(viewer.id, viewer.id);
    } else if (tab === 'bookmarks' && viewer) {
      conditions.push('p.id IN (SELECT post_id FROM bookmarks WHERE user_id = ?)');
      params.push(viewer.id);
    }

    if (username) {
      conditions.push('LOWER(u.username) = ?');
      params.push(username);
    }
    if (q) {
      conditions.push('(LOWER(p.content) LIKE ? OR LOWER(u.display_name) LIKE ? OR LOWER(u.username) LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (tag) {
      const normTag = tag.startsWith('#') ? tag : `#${tag}`;
      conditions.push('LOWER(p.content) LIKE ?');
      params.push(`%${normTag}%`);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY p.created_at DESC LIMIT 80';

    const rows = db.prepare(sql).all(...params);
    const posts = rows.map((row) => enrichPost(row, viewer ? viewer.id : null));
    return sendJson(res, 200, { posts });
  }

  // Create Post
  if (method === 'POST' && pathname === '/api/posts') {
    if (!viewer) return sendJson(res, 401, { error: 'Gönderi paylaşmak için giriş yapmalısın.' });
    const body = await readBody(req);
    const content = String(body.content || '').trim();
    const pollOptions = Array.isArray(body.poll_options)
      ? body.poll_options.map((x) => String(x).trim()).filter(Boolean).slice(0, 4)
      : [];
    let mediaUrl = '';
    let mediaType = '';
    if (body.media_data) {
      try {
        mediaUrl = saveBase64Media(body.media_data);
        if (mediaUrl) mediaType = 'image';
      } catch {
        return sendJson(res, 400, { error: 'Görsel boyutu en fazla 5MB olabilir.' });
      }
    }
    if (!content && !mediaUrl) {
      return sendJson(res, 400, { error: 'Gönderi içeriği veya görsel gerekli.' });
    }
    if (content.length > 500) {
      return sendJson(res, 400, { error: 'Gönderi en fazla 500 karakter olabilir.' });
    }
    let pollJson = '';
    if (pollOptions.length >= 2) {
      pollJson = JSON.stringify({ question: '', options: pollOptions });
    }
    const now = Date.now();
    const info = db.prepare(`
      INSERT INTO posts (user_id, content, media_url, media_type, poll_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(viewer.id, content, mediaUrl, mediaType, pollJson, now);

    const row = db.prepare(`
      SELECT p.*, u.username, u.display_name, u.avatar_color, u.avatar_url, u.badge, u.verified
      FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?
    `).get(info.lastInsertRowid);
    const post = enrichPost(row, viewer.id);
    broadcastEvent('new_post', { id: post.id, user_id: viewer.id });
    return sendJson(res, 201, { post });
  }

  // Delete Post
  const postDeleteMatch = pathname.match(/^\/api\/posts\/(\d+)$/);
  if (method === 'DELETE' && postDeleteMatch) {
    if (!viewer) return sendJson(res, 401, { error: 'Giriş gerekli.' });
    const postId = Number(postDeleteMatch[1]);
    const post = db.prepare('SELECT user_id FROM posts WHERE id = ?').get(postId);
    if (!post) return sendJson(res, 404, { error: 'Gönderi bulunamadı.' });
    if (post.user_id !== viewer.id && viewer.username !== 'baba') {
      return sendJson(res, 403, { error: 'Bu gönderiyi silme yetkin yok.' });
    }
    db.prepare('DELETE FROM posts WHERE id = ?').run(postId);
    return sendJson(res, 200, { ok: true });
  }

  // Post Actions: like / repost / bookmark
  const actionMatch = pathname.match(/^\/api\/posts\/(\d+)\/(like|repost|bookmark)$/);
  if (method === 'POST' && actionMatch) {
    if (!viewer) return sendJson(res, 401, { error: 'İşlem yapmak için giriş yapmalısın.' });
    const postId = Number(actionMatch[1]);
    const action = actionMatch[2];
    const post = db.prepare('SELECT id, user_id FROM posts WHERE id = ?').get(postId);
    if (!post) return sendJson(res, 404, { error: 'Gönderi bulunamadı.' });

    const table = action === 'like' ? 'likes' : action === 'repost' ? 'reposts' : 'bookmarks';
    const exists = db.prepare(`SELECT 1 FROM ${table} WHERE user_id = ? AND post_id = ?`).get(viewer.id, postId);
    let active = false;
    if (exists) {
      db.prepare(`DELETE FROM ${table} WHERE user_id = ? AND post_id = ?`).run(viewer.id, postId);
    } else {
      db.prepare(`INSERT INTO ${table} (user_id, post_id, created_at) VALUES (?, ?, ?)`).run(viewer.id, postId, Date.now());
      active = true;
      if (action === 'like') createNotification(post.user_id, viewer.id, 'like', postId, 'gönderini beğendi');
      if (action === 'repost') createNotification(post.user_id, viewer.id, 'repost', postId, 'gönderini yeniden paylaştı');
    }
    const count = db.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE post_id = ?`).get(postId).c;
    return sendJson(res, 200, { active, count });
  }

  // Apple Emoji Reactions
  const reactMatch = pathname.match(/^\/api\/posts\/(\d+)\/react$/);
  if (method === 'POST' && reactMatch) {
    if (!viewer) return sendJson(res, 401, { error: 'Tepki bırakmak için giriş yapmalısın.' });
    const postId = Number(reactMatch[1]);
    const body = await readBody(req);
    const emoji = String(body.emoji || '').trim().slice(0, 16);
    const unified = String(body.unified || '').trim().toLowerCase().replace(/[^0-9a-f-]/g, '').slice(0, 48);
    if (!emoji || !unified) {
      return sendJson(res, 400, { error: 'Geçersiz emoji verisi.' });
    }
    const post = db.prepare('SELECT id, user_id FROM posts WHERE id = ?').get(postId);
    if (!post) return sendJson(res, 404, { error: 'Gönderi bulunamadı.' });

    const exists = db.prepare('SELECT 1 FROM post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?').get(postId, viewer.id, emoji);
    let active = false;
    if (exists) {
      db.prepare('DELETE FROM post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?').run(postId, viewer.id, emoji);
    } else {
      db.prepare('INSERT INTO post_reactions (post_id, user_id, emoji, unified, created_at) VALUES (?, ?, ?, ?, ?)').run(postId, viewer.id, emoji, unified, Date.now());
      active = true;
      createNotification(post.user_id, viewer.id, 'react', postId, `gönderine ${emoji} tepkisi bıraktı`);
    }
    const rows = db.prepare(`
      SELECT emoji, unified, COUNT(*) AS count
      FROM post_reactions WHERE post_id = ?
      GROUP BY emoji, unified
      ORDER BY count DESC, MIN(created_at) ASC
    `).all(postId);
    const mySet = new Set(db.prepare('SELECT emoji FROM post_reactions WHERE post_id = ? AND user_id = ?').all(postId, viewer.id).map((r) => r.emoji));
    const reactions = rows.map((r) => ({ emoji: r.emoji, unified: r.unified, count: r.count, reacted: mySet.has(r.emoji) }));
    broadcastEvent('reaction', { post_id: postId });
    return sendJson(res, 200, { active, reactions });
  }

  // Poll Vote
  const voteMatch = pathname.match(/^\/api\/posts\/(\d+)\/vote$/);
  if (method === 'POST' && voteMatch) {
    if (!viewer) return sendJson(res, 401, { error: 'Oy vermek için giriş yapmalısın.' });
    const postId = Number(voteMatch[1]);
    const body = await readBody(req);
    const optionIdx = Number(body.option_idx);
    const post = db.prepare(`SELECT p.*, u.username, u.display_name, u.avatar_color, u.avatar_url, u.badge, u.verified FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?`).get(postId);
    if (!post || !post.poll_json) return sendJson(res, 404, { error: 'Anket bulunamadı.' });
    db.prepare(`INSERT INTO poll_votes (post_id, user_id, option_idx) VALUES (?, ?, ?) ON CONFLICT(post_id, user_id) DO UPDATE SET option_idx = excluded.option_idx`).run(postId, viewer.id, optionIdx);
    return sendJson(res, 200, { post: enrichPost(post, viewer.id) });
  }

  // Comments: GET & POST
  const commentsMatch = pathname.match(/^\/api\/posts\/(\d+)\/comments$/);
  if (commentsMatch) {
    const postId = Number(commentsMatch[1]);
    if (method === 'GET') {
      const comments = db.prepare(`
        SELECT c.*, u.username, u.display_name, u.avatar_color, u.avatar_url, u.verified
        FROM comments c JOIN users u ON u.id = c.user_id
        WHERE c.post_id = ? ORDER BY c.created_at ASC
      `).all(postId);
      return sendJson(res, 200, { comments });
    }
    if (method === 'POST') {
      if (!viewer) return sendJson(res, 401, { error: 'Yorum yapmak için giriş yapmalısın.' });
      const body = await readBody(req);
      const content = String(body.content || '').trim();
      if (!content || content.length > 300) {
        return sendJson(res, 400, { error: 'Yorum 1-300 karakter arasında olmalıdır.' });
      }
      const post = db.prepare('SELECT id, user_id FROM posts WHERE id = ?').get(postId);
      if (!post) return sendJson(res, 404, { error: 'Gönderi bulunamadı.' });
      const now = Date.now();
      const info = db.prepare('INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)').run(postId, viewer.id, content, now);
      const comment = db.prepare(`
        SELECT c.*, u.username, u.display_name, u.avatar_color, u.avatar_url, u.verified
        FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?
      `).get(info.lastInsertRowid);
      createNotification(post.user_id, viewer.id, 'comment', postId, `gönderine yorum yaptı: "${content.slice(0, 42)}"`);
      return sendJson(res, 201, { comment });
    }
  }

  // Stories
  if (pathname === '/api/stories') {
    if (method === 'GET') {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      const stories = db.prepare(`
        SELECT s.*, u.username, u.display_name, u.avatar_color, u.avatar_url, u.verified
        FROM stories s JOIN users u ON u.id = s.user_id
        WHERE s.created_at > ? ORDER BY s.created_at DESC
      `).all(cutoff);
      return sendJson(res, 200, { stories });
    }
    if (method === 'POST') {
      if (!viewer) return sendJson(res, 401, { error: 'Hikaye paylaşmak için giriş yapmalısın.' });
      const body = await readBody(req);
      const caption = String(body.caption || '').trim();
      const bgGradient = String(body.bg_gradient || 'linear-gradient(135deg, #4f46e5, #ec4899)');
      if (!caption || caption.length > 220) {
        return sendJson(res, 400, { error: 'Hikaye metni 1-220 karakter olmalıdır.' });
      }
      const info = db.prepare('INSERT INTO stories (user_id, caption, bg_gradient, created_at) VALUES (?, ?, ?, ?)').run(viewer.id, caption, bgGradient, Date.now());
      const story = db.prepare(`
        SELECT s.*, u.username, u.display_name, u.avatar_color, u.avatar_url, u.verified
        FROM stories s JOIN users u ON u.id = s.user_id WHERE s.id = ?
      `).get(info.lastInsertRowid);
      broadcastEvent('new_story', { id: story.id });
      return sendJson(res, 201, { story });
    }
  }

  // Explore: trending hashtags & suggested users
  if (method === 'GET' && pathname === '/api/explore') {
    const allPosts = db.prepare('SELECT content FROM posts ORDER BY created_at DESC LIMIT 200').all();
    const tagMap = new Map();
    const tagRegex = /#[a-zA-ZçğıöşüÇĞİÖŞÜ0-9_]+/g;
    for (const row of allPosts) {
      const matches = row.content.match(tagRegex) || [];
      for (const m of matches) {
        const key = m.toLowerCase();
        const prev = tagMap.get(key) || { tag: m, count: 0 };
        prev.count += 1;
        tagMap.set(key, prev);
      }
    }
    const trends = Array.from(tagMap.values()).sort((a, b) => b.count - a.count).slice(0, 8);

    const users = db.prepare(`
      SELECT u.id, u.username, u.display_name, u.bio, u.avatar_color, u.avatar_url, u.badge, u.verified,
        (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count
      FROM users u
      ORDER BY followers_count DESC, u.id ASC LIMIT 12
    `).all().map((u) => ({
      ...u,
      verified: !!u.verified,
      following: viewer && viewer.id !== u.id
        ? !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(viewer.id, u.id)
        : false
    }));

    return sendJson(res, 200, { trends, users });
  }

  // User Profile & Follow
  const userFollowMatch = pathname.match(/^\/api\/users\/([a-zA-Z0-9_]+)\/follow$/);
  if (method === 'POST' && userFollowMatch) {
    if (!viewer) return sendJson(res, 401, { error: 'Takip etmek için giriş yapmalısın.' });
    const targetUsername = userFollowMatch[1].toLowerCase();
    const target = db.prepare('SELECT id FROM users WHERE LOWER(username) = ?').get(targetUsername);
    if (!target) return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });
    if (target.id === viewer.id) return sendJson(res, 400, { error: 'Kendini takip edemezsin.' });

    const exists = db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(viewer.id, target.id);
    let following = false;
    if (exists) {
      db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(viewer.id, target.id);
    } else {
      db.prepare('INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(viewer.id, target.id, Date.now());
      following = true;
      createNotification(target.id, viewer.id, 'follow', null, 'seni takip etmeye başladı');
    }
    const followersCount = db.prepare('SELECT COUNT(*) AS c FROM follows WHERE following_id = ?').get(target.id).c;
    return sendJson(res, 200, { following, followers_count: followersCount });
  }

  const userProfileMatch = pathname.match(/^\/api\/users\/([a-zA-Z0-9_]+)$/);
  if (method === 'GET' && userProfileMatch) {
    const uname = userProfileMatch[1].toLowerCase();
    const user = db.prepare(`
      SELECT id, username, display_name, bio, avatar_color, avatar_url, cover_gradient, badge, verified, created_at
      FROM users WHERE LOWER(username) = ?
    `).get(uname);
    if (!user) return sendJson(res, 404, { error: 'Kullanıcı bulunamadı.' });
    const followers = db.prepare('SELECT COUNT(*) AS c FROM follows WHERE following_id = ?').get(user.id).c;
    const following = db.prepare('SELECT COUNT(*) AS c FROM follows WHERE follower_id = ?').get(user.id).c;
    const postsCount = db.prepare('SELECT COUNT(*) AS c FROM posts WHERE user_id = ?').get(user.id).c;
    const isFollowing = viewer && viewer.id !== user.id
      ? !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(viewer.id, user.id)
      : false;
    return sendJson(res, 200, {
      profile: {
        ...user,
        verified: !!user.verified,
        followers_count: followers,
        following_count: following,
        posts_count: postsCount,
        is_following: isFollowing
      }
    });
  }

  // Update Profile
  if (method === 'PATCH' && pathname === '/api/profile') {
    if (!viewer) return sendJson(res, 401, { error: 'Giriş gerekli.' });
    const body = await readBody(req);
    const displayName = String(body.display_name || viewer.display_name).trim().slice(0, 40);
    const bio = String(body.bio ?? viewer.bio).trim().slice(0, 180);
    const avatarColor = /^#[0-9a-fA-F]{6}$/.test(body.avatar_color || '') ? body.avatar_color : viewer.avatar_color;
    const coverGradient = (typeof body.cover_gradient === 'string' && body.cover_gradient.startsWith('linear-gradient(') && body.cover_gradient.length < 180)
      ? body.cover_gradient
      : viewer.cover_gradient;
    let avatarUrl = viewer.avatar_url;
    if (body.avatar_data) {
      try {
        const saved = saveBase64Media(body.avatar_data);
        if (saved) avatarUrl = saved;
      } catch {
        return sendJson(res, 400, { error: 'Avatar görseli en fazla 5MB olabilir.' });
      }
    }
    db.prepare('UPDATE users SET display_name = ?, bio = ?, avatar_color = ?, avatar_url = ?, cover_gradient = ? WHERE id = ?')
      .run(displayName || viewer.display_name, bio, avatarColor, avatarUrl, coverGradient, viewer.id);
    const updated = db.prepare('SELECT id, username, display_name, bio, avatar_color, avatar_url, cover_gradient, badge, verified, created_at FROM users WHERE id = ?').get(viewer.id);
    return sendJson(res, 200, { user: updated });
  }

  // Notifications
  if (method === 'GET' && pathname === '/api/notifications') {
    if (!viewer) return sendJson(res, 401, { error: 'Giriş gerekli.' });
    const items = db.prepare(`
      SELECT n.*, u.username AS actor_username, u.display_name AS actor_name, u.avatar_color AS actor_color, u.avatar_url AS actor_avatar, u.verified AS actor_verified
      FROM notifications n JOIN users u ON u.id = n.actor_id
      WHERE n.user_id = ? ORDER BY n.created_at DESC LIMIT 40
    `).all(viewer.id);
    return sendJson(res, 200, { notifications: items });
  }

  if (method === 'POST' && pathname === '/api/notifications/read') {
    if (!viewer) return sendJson(res, 401, { error: 'Giriş gerekli.' });
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(viewer.id);
    return sendJson(res, 200, { ok: true });
  }

  // Direct Messages
  if (method === 'GET' && pathname === '/api/messages/conversations') {
    if (!viewer) return sendJson(res, 401, { error: 'Giriş gerekli.' });
    const peers = db.prepare(`
      SELECT u.id, u.username, u.display_name, u.avatar_color, u.avatar_url, u.verified,
        (SELECT content FROM messages m WHERE (m.sender_id = u.id AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = u.id) ORDER BY m.created_at DESC LIMIT 1) AS last_message,
        (SELECT created_at FROM messages m WHERE (m.sender_id = u.id AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = u.id) ORDER BY m.created_at DESC LIMIT 1) AS last_time,
        (SELECT COUNT(*) FROM messages m WHERE m.sender_id = u.id AND m.receiver_id = ? AND m.is_read = 0) AS unread_count
      FROM users u
      WHERE u.id != ?
      ORDER BY COALESCE(last_time, 0) DESC, u.id ASC
    `).all(viewer.id, viewer.id, viewer.id, viewer.id, viewer.id, viewer.id);
    return sendJson(res, 200, { conversations: peers });
  }

  const dmMatch = pathname.match(/^\/api\/messages\/(\d+)$/);
  if (dmMatch) {
    if (!viewer) return sendJson(res, 401, { error: 'Giriş gerekli.' });
    const peerId = Number(dmMatch[1]);
    if (method === 'GET') {
      db.prepare('UPDATE messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ?').run(peerId, viewer.id);
      const messages = db.prepare(`
        SELECT * FROM messages
        WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
        ORDER BY created_at ASC LIMIT 120
      `).all(viewer.id, peerId, peerId, viewer.id);
      return sendJson(res, 200, { messages });
    }
    if (method === 'POST') {
      const body = await readBody(req);
      const content = String(body.content || '').trim();
      if (!content || content.length > 1000) {
        return sendJson(res, 400, { error: 'Mesaj 1-1000 karakter arasında olmalıdır.' });
      }
      const now = Date.now();
      const info = db.prepare('INSERT INTO messages (sender_id, receiver_id, content, is_read, created_at) VALUES (?, ?, ?, 0, ?)').run(viewer.id, peerId, content, now);
      const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(info.lastInsertRowid);
      broadcastEvent('dm', { sender_id: viewer.id, receiver_id: peerId, message });
      return sendJson(res, 201, { message });
    }
  }

  return sendJson(res, 404, { error: 'API uç noktası bulunamadı.' });
}

const next = require('next');
const dev = process.env.NODE_ENV !== 'production';
const nextApp = next({ dev, dir: __dirname });
const nextHandle = nextApp.getRequestHandler();

nextApp.prepare().then(() => {
  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(urlObj.pathname);

      if (pathname.startsWith('/api/')) {
        await handleApi(req, res, urlObj);
        return;
      }

      if (pathname.startsWith('/uploads/')) {
        const rel = path.basename(pathname);
        const target = path.join(UPLOADS_DIR, rel);
        if (!target.startsWith(UPLOADS_DIR)) {
          res.writeHead(403);
          res.end('Yasak');
          return;
        }
        return serveStaticFile(res, target);
      }

      await nextHandle(req, res);
    } catch (err) {
      if (err && err.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { error: 'İstek boyutu çok büyük.' });
      }
      if (err && err.message === 'INVALID_JSON') {
        return sendJson(res, 400, { error: 'Geçersiz JSON.' });
      }
      console.error('Server error:', err);
      return sendJson(res, 500, { error: 'Sunucu hatası oluştu.' });
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SosyalBaba (Next.js 16) sunucusu http://localhost:${PORT} adresinde çalışıyor`);
  });
}).catch((err) => {
  console.error('Next.js başlatma hatası:', err);
  process.exit(1);
});
