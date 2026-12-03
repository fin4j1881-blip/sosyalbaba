'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'sosyalbaba.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    bio TEXT DEFAULT '',
    avatar_color TEXT DEFAULT '#6366f1',
    avatar_url TEXT DEFAULT '',
    cover_gradient TEXT DEFAULT 'linear-gradient(135deg, #4f46e5 0%, #9333ea 50%, #ec4899 100%)',
    badge TEXT DEFAULT '',
    verified INTEGER DEFAULT 0,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    media_url TEXT DEFAULT '',
    media_type TEXT DEFAULT '',
    poll_json TEXT DEFAULT '',
    repost_of INTEGER REFERENCES posts(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS likes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, post_id)
  );

  CREATE TABLE IF NOT EXISTS bookmarks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, post_id)
  );

  CREATE TABLE IF NOT EXISTS reposts (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, post_id)
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS follows (
    follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (follower_id, following_id)
  );

  CREATE TABLE IF NOT EXISTS poll_votes (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    option_idx INTEGER NOT NULL,
    PRIMARY KEY (post_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    caption TEXT NOT NULL,
    bg_gradient TEXT NOT NULL,
    media_url TEXT DEFAULT '',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    actor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS post_reactions (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    emoji TEXT NOT NULL,
    unified TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (post_id, user_id, emoji)
  );
`);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = String(stored || '').split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function seedIfEmpty() {
  const countRow = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (countRow.c > 0) return;

  const now = Date.now();
  const min = 60 * 1000;
  const hr = 60 * min;

  const insertUser = db.prepare(`
    INSERT INTO users (username, display_name, bio, avatar_color, cover_gradient, badge, verified, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const demoPass = hashPassword('123456');

  const uBaba = insertUser.run(
    'baba',
    'SosyalBaba Resmi',
    'Türkiye’nin yeni nesil sosyal medya meydanı. Fikirler, sohbetler, gündem ve topluluk burada! 🚀',
    '#f59e0b',
    'linear-gradient(135deg, #f59e0b 0%, #ef4444 50%, #7c3aed 100%)',
    'Kurucu',
    1,
    demoPass,
    now - 10 * 24 * hr
  ).lastInsertRowid;

  const uKerem = insertUser.run(
    'kerem',
    'Kerem Demir',
    'Full-stack geliştirici & UI tutkunu. Kahve + kod + gece mesaisi ☕💻',
    '#6366f1',
    'linear-gradient(135deg, #312e81 0%, #6366f1 55%, #06b6d4 100%)',
    'Geliştirici',
    1,
    demoPass,
    now - 8 * 24 * hr
  ).lastInsertRowid;

  const uElif = insertUser.run(
    'elif',
    'Elif Kaya',
    'Dijital tasarımcı, sokak fotoğrafçısı. İstanbul’dan kareler 📸✨',
    '#ec4899',
    'linear-gradient(135deg, #be185d 0%, #ec4899 50%, #f59e0b 100%)',
    'Tasarım',
    1,
    demoPass,
    now - 7 * 24 * hr
  ).lastInsertRowid;

  const uCan = insertUser.run(
    'can',
    'Can Yılmaz',
    'Oyun dünyası, yapay zeka ve teknoloji incelemeleri 🎮🤖',
    '#10b981',
    'linear-gradient(135deg, #065f46 0%, #10b981 50%, #3b82f6 100%)',
    'Oyuncu',
    0,
    demoPass,
    now - 6 * 24 * hr
  ).lastInsertRowid;

  const uZeynep = insertUser.run(
    'zeynep',
    'Zeynep Arslan',
    'Müzik önerileri, kitap notları ve üçüncü dalga kahve durakları 🎧📚',
    '#8b5cf6',
    'linear-gradient(135deg, #4c1d95 0%, #8b5cf6 50%, #ec4899 100%)',
    'Müzik',
    0,
    demoPass,
    now - 5 * 24 * hr
  ).lastInsertRowid;

  // Follow relationships
  const insertFollow = db.prepare('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)');
  [
    [uKerem, uBaba], [uKerem, uElif], [uKerem, uCan],
    [uElif, uBaba], [uElif, uKerem], [uElif, uZeynep],
    [uCan, uBaba], [uCan, uKerem],
    [uZeynep, uElif], [uZeynep, uBaba],
    [uBaba, uKerem], [uBaba, uElif]
  ].forEach(([a, b]) => insertFollow.run(a, b, now - 2 * hr));

  // Sample SVG banner image saved to uploads for a rich visual post
  const svgBanner = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="45%" stop-color="#312e81"/>
      <stop offset="100%" stop-color="#9333ea"/>
    </linearGradient>
    <radialGradient id="glow" cx="75%" cy="30%" r="45%">
      <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <circle cx="950" cy="180" r="140" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="2"/>
  <circle cx="950" cy="180" r="210" fill="none" stroke="#f59e0b" stroke-opacity="0.22" stroke-width="1.5"/>
  <rect x="80" y="95" width="195" height="44" rx="22" fill="#f59e0b" fill-opacity="0.2" stroke="#f59e0b" stroke-opacity="0.6"/>
  <text x="177" y="124" font-family="sans-serif" font-size="20" font-weight="700" fill="#fbbf24" text-anchor="middle">SOSYALBABA v1.0</text>
  <text x="80" y="255" font-family="sans-serif" font-size="68" font-weight="800" fill="#ffffff">Sosyal Meydan</text>
  <text x="80" y="335" font-family="sans-serif" font-size="68" font-weight="800" fill="#fbbf24">Yeniden Doğdu.</text>
  <text x="80" y="410" font-family="sans-serif" font-size="28" fill="#cbd5e1">Anlık akış, hikayeler, anketler ve doğrudan mesajlaşma</text>
  <text x="80" y="452" font-family="sans-serif" font-size="28" fill="#cbd5e1">tek bir hızlı ve modern platformda.</text>
  <rect x="80" y="510" width="230" height="52" rx="14" fill="#6366f1"/>
  <text x="195" y="544" font-family="sans-serif" font-size="22" font-weight="700" fill="#ffffff" text-anchor="middle">#SosyalBaba</text>
</svg>`;
  fs.writeFileSync(path.join(UPLOADS_DIR, 'sosyalbaba-launch.svg'), svgBanner);

  const svgCity = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1e1b4b"/>
      <stop offset="55%" stop-color="#be185d"/>
      <stop offset="100%" stop-color="#f97316"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="675" fill="url(#sky)"/>
  <circle cx="600" cy="390" r="115" fill="#fde047" opacity="0.9"/>
  <path d="M0 470 Q300 430 600 470 T1200 470 L1200 675 L0 675 Z" fill="#0f172a" opacity="0.88"/>
  <rect x="110" y="320" width="70" height="160" fill="#090d16"/>
  <rect x="200" y="260" width="90" height="220" fill="#090d16"/>
  <rect x="330" y="350" width="60" height="130" fill="#090d16"/>
  <path d="M510 475 L540 240 L555 240 L585 475 Z" fill="#090d16"/>
  <path d="M820 475 Q960 320 1120 475" fill="none" stroke="#090d16" stroke-width="10"/>
  <line x1="880" y1="365" x2="880" y2="475" stroke="#090d16" stroke-width="6"/>
  <line x1="1040" y1="365" x2="1040" y2="475" stroke="#090d16" stroke-width="6"/>
  <text x="60" y="615" font-family="sans-serif" font-size="30" font-weight="700" fill="#f8fafc">İstanbul Gün Batımı • Kadıköy Sahil</text>
</svg>`;
  fs.writeFileSync(path.join(UPLOADS_DIR, 'istanbul-sunset.svg'), svgCity);

  const insertPost = db.prepare(`
    INSERT INTO posts (user_id, content, media_url, media_type, poll_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const p1 = insertPost.run(
    uBaba,
    'SosyalBaba resmen yayında! 🎉\nBurada sansürsüz fikirler, anlık gündem, anketler, hikayeler ve gerçek zamanlı sohbet var. İlk gönderini bırak, etiketini ekle ve yerini al! #SosyalBaba #YeniBaşlangıç',
    '/uploads/sosyalbaba-launch.svg',
    'image',
    '',
    now - 4 * hr
  ).lastInsertRowid;

  const p2 = insertPost.run(
    uElif,
    'Akşam üstü Kadıköy sahilinde ışık tam istediğim gibiydi. Renk paletini bozmadan dijital illüstrasyona dönüştürdüm. Nasıl olmuş? 🌅🎨 #İstanbul #Tasarım',
    '/uploads/istanbul-sunset.svg',
    'image',
    '',
    now - 3 * hr
  ).lastInsertRowid;

  const p3 = insertPost.run(
    uCan,
    'Hafta sonu maratonu için karar veremedim, sizce hangisine başlayayım? 🎮 #Oyun #Teknoloji',
    '',
    '',
    JSON.stringify({
      question: 'Hafta sonu hangi oyun?',
      options: ['Cyberpunk 2077: Phantom Liberty', 'Baldur’s Gate 3', 'Elden Ring: Shadow of the Erdtree', 'Indie keşif yap']
    }),
    now - 2 * hr
  ).lastInsertRowid;

  const p4 = insertPost.run(
    uKerem,
    'Node.js 26 ile harici bağımlılık bile kurmadan yerleşik SQLite + SSE üzerinden gerçek zamanlı bir sosyal ağ çıkarmak aşırı keyifliymiş. Performans yağ gibi akıyor ⚡ #Yazılım #Teknoloji',
    '',
    '',
    '',
    now - 55 * min
  ).lastInsertRowid;

  const p5 = insertPost.run(
    uZeynep,
    'Yağmurlu bir akşam, kulaklıkta lo-fi synthwave ve elde sıcak bir filtre kahve... Şu an bundan daha iyi çok az şey var ☕🎧 #Kahve #Müzik',
    '',
    '',
    '',
    now - 22 * min
  ).lastInsertRowid;

  // Poll votes
  const insertVote = db.prepare('INSERT INTO poll_votes (post_id, user_id, option_idx) VALUES (?, ?, ?)');
  insertVote.run(p3, uKerem, 1);
  insertVote.run(p3, uElif, 0);
  insertVote.run(p3, uZeynep, 2);
  insertVote.run(p3, uBaba, 1);

  // Likes
  const insertLike = db.prepare('INSERT INTO likes (user_id, post_id, created_at) VALUES (?, ?, ?)');
  [
    [uKerem, p1], [uElif, p1], [uCan, p1], [uZeynep, p1],
    [uBaba, p2], [uKerem, p2], [uZeynep, p2],
    [uKerem, p3], [uElif, p3],
    [uBaba, p4], [uElif, p4], [uCan, p4],
    [uElif, p5], [uKerem, p5]
  ].forEach(([u, p]) => insertLike.run(u, p, now - 15 * min));

  // Reposts & Bookmarks
  db.prepare('INSERT INTO reposts (user_id, post_id, created_at) VALUES (?, ?, ?)').run(uKerem, p1, now - 40 * min);
  db.prepare('INSERT INTO bookmarks (user_id, post_id, created_at) VALUES (?, ?, ?)').run(uKerem, p2, now - 30 * min);

  // Comments
  const insertComment = db.prepare('INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)');
  insertComment.run(p1, uKerem, 'Hayırlı olsun, arayüz ve hız efsane olmuş! 🔥', now - 3 * hr);
  insertComment.run(p1, uElif, 'Sonunda temiz ve göz yormayan bir yerli platform 😍', now - 2 * hr);
  insertComment.run(p2, uZeynep, 'Renk geçişleri inanılmaz, tam duvar kağıdı yapmalık!', now - 90 * min);
  insertComment.run(p4, uCan, 'Sıfır dependency mimariye saygım sonsuz 👏', now - 35 * min);


  // Sample Apple Emoji Reactions
  const insertReact = db.prepare('INSERT OR IGNORE INTO post_reactions (post_id, user_id, emoji, unified, created_at) VALUES (?, ?, ?, ?, ?)');
  [
    [p1, uKerem, '🔥', '1f525'],
    [p1, uElif, '🔥', '1f525'],
    [p1, uCan, '🚀', '1f680'],
    [p1, uZeynep, '🥳', '1f973'],
    [p2, uBaba, '😍', '1f60d'],
    [p2, uKerem, '👏', '1f44f'],
    [p3, uElif, '🎮', '1f3ae'],
    [p4, uBaba, '⚡', '26a1'],
    [p4, uCan, '🔥', '1f525'],
    [p5, uElif, '☕', '2615']
  ].forEach(([pid, uid, emoji, unified]) => insertReact.run(pid, uid, emoji, unified, now - 10 * min));
  // Stories
  const insertStory = db.prepare('INSERT INTO stories (user_id, caption, bg_gradient, created_at) VALUES (?, ?, ?, ?)');
  insertStory.run(uBaba, 'SosyalBaba v1 yayında! Yukarıdaki gönderiye göz at 🚀', 'linear-gradient(135deg, #f59e0b, #ef4444, #7c3aed)', now - 3 * hr);
  insertStory.run(uElif, 'Kadıköy’de gün batımı renkleri bugün bambaşka 🌇', 'linear-gradient(135deg, #ec4899, #8b5cf6)', now - 2 * hr);
  insertStory.run(uKerem, 'Gece kodlama seansı başladı 💻☕', 'linear-gradient(135deg, #4f46e5, #06b6d4)', now - 1 * hr);
  insertStory.run(uZeynep, 'Yeni hafta sonu çalma listesi hazır 🎧', 'linear-gradient(135deg, #7c3aed, #db2777)', now - 45 * min);

  // Notifications for kerem
  const insertNotif = db.prepare('INSERT INTO notifications (user_id, actor_id, type, post_id, text, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)');
  insertNotif.run(uKerem, uBaba, 'like', p4, 'gönderini beğendi', now - 45 * min);
  insertNotif.run(uKerem, uCan, 'comment', p4, 'gönderine yorum yaptı: "Sıfır dependency mimariye..."', now - 35 * min);
  insertNotif.run(uKerem, uElif, 'follow', null, 'seni takip etmeye başladı', now - 20 * min);

  // DMs
  const insertMsg = db.prepare('INSERT INTO messages (sender_id, receiver_id, content, is_read, created_at) VALUES (?, ?, ?, ?, ?)');
  insertMsg.run(uElif, uKerem, 'Selam Kerem! SosyalBaba tasarımı harika olmuş, eline sağlık 🙌', 1, now - 50 * min);
  insertMsg.run(uKerem, uElif, 'Çok teşekkürler Elif! Senin gün batımı çizimi de akışı uçurdu 🔥', 1, now - 46 * min);
  insertMsg.run(uElif, uKerem, 'Yeni profil kapakları için birkaç sürpriz daha hazırlıyorum 👀', 0, now - 10 * min);
  insertMsg.run(uBaba, uKerem, 'Hoş geldin Kerem! Platformla ilgili tüm önerilerini bekliyoruz 🚀', 0, now - 5 * min);
}

seedIfEmpty();

function seedReactionsIfEmpty() {
  const c = db.prepare('SELECT COUNT(*) AS c FROM post_reactions').get().c;
  if (c > 0) return;
  const posts = db.prepare('SELECT id FROM posts ORDER BY id ASC LIMIT 5').all();
  const users = db.prepare('SELECT id FROM users ORDER BY id ASC LIMIT 5').all();
  if (!posts.length || !users.length) return;
  const ins = db.prepare('INSERT OR IGNORE INTO post_reactions (post_id, user_id, emoji, unified, created_at) VALUES (?, ?, ?, ?, ?)');
  const now = Date.now();
  const samples = [
    [0, 1, '🔥', '1f525'],
    [0, 2, '🔥', '1f525'],
    [0, 3, '🚀', '1f680'],
    [0, 4, '🥳', '1f973'],
    [1, 0, '😍', '1f60d'],
    [1, 1, '👏', '1f44f'],
    [2, 2, '🎮', '1f3ae'],
    [3, 0, '⚡', '26a1'],
    [3, 3, '🔥', '1f525'],
    [4, 2, '☕', '2615']
  ];
  for (const [pi, ui, emoji, unified] of samples) {
    if (posts[pi] && users[ui]) {
      ins.run(posts[pi].id, users[ui].id, emoji, unified, now - 600000);
    }
  }
}
seedReactionsIfEmpty();

module.exports = {
  db,
  UPLOADS_DIR,
  hashPassword,
  verifyPassword
};
