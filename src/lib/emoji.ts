import { emojiByUnified, Categories } from 'emoji-picker-react';

export const APPLE_EMOJI_CDN = 'https://cdn.jsdelivr.net/npm/emoji-datasource-apple/img/apple/64';

export const QUICK_REACTIONS = [
  { emoji: '🔥', unified: '1f525', label: 'Ateş' },
  { emoji: '❤️', unified: '2764-fe0f', label: 'Kalp' },
  { emoji: '😂', unified: '1f602', label: 'Kahkaha' },
  { emoji: '👏', unified: '1f44f', label: 'Alkış' },
  { emoji: '🚀', unified: '1f680', label: 'Roket' },
  { emoji: '🤯', unified: '1f92f', label: 'Şaşkın' },
  { emoji: '😍', unified: '1f60d', label: 'Harika' },
  { emoji: '⚡', unified: '26a1', label: 'Şimşek' },
];

export const COMPOSER_QUICK_EMOJIS = [
  { emoji: '🔥', unified: '1f525' },
  { emoji: '🚀', unified: '1f680' },
  { emoji: '✨', unified: '2728' },
  { emoji: '❤️', unified: '2764-fe0f' },
  { emoji: '☕', unified: '2615' },
  { emoji: '🎉', unified: '1f389' },
  { emoji: '😎', unified: '1f60e' },
  { emoji: '👏', unified: '1f44f' },
];

export const TR_EMOJI_CATEGORIES = [
  { category: Categories.SUGGESTED, name: 'Sık Kullanılanlar' },
  { category: Categories.SMILEYS_PEOPLE, name: 'İfadeler ve İnsanlar' },
  { category: Categories.ANIMALS_NATURE, name: 'Doğa ve Hayvanlar' },
  { category: Categories.FOOD_DRINK, name: 'Yiyecek ve İçecek' },
  { category: Categories.TRAVEL_PLACES, name: 'Seyahat ve Yerler' },
  { category: Categories.ACTIVITIES, name: 'Etkinlikler' },
  { category: Categories.OBJECTS, name: 'Nesneler' },
  { category: Categories.SYMBOLS, name: 'Semboller' },
  { category: Categories.FLAGS, name: 'Bayraklar' },
];

export function rawEmojiToHex(emoji: string): string {
  const cps: string[] = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) cps.push(cp.toString(16));
  }
  return cps.join('-').toLowerCase();
}

export function resolveAppleUnified(emoji: string): string | null {
  if (!emoji) return null;
  const raw = rawEmojiToHex(emoji);
  if (emojiByUnified(raw)) return raw;

  const withoutFe0f = raw
    .split('-')
    .filter((p) => p !== 'fe0f')
    .join('-');
  if (withoutFe0f && emojiByUnified(withoutFe0f)) return withoutFe0f;

  const withFe0f = `${withoutFe0f}-fe0f`;
  if (emojiByUnified(withFe0f)) return withFe0f;

  return null;
}

export function getAppleEmojiUrl(unified: string): string {
  return `${APPLE_EMOJI_CDN}/${unified}.png`;
}

export function formatRelativeTime(ts: number): string {
  const diff = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return 'şimdi';
  const mins = Math.floor(diff / 60);
  if (mins < 60) return `${mins} dk`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} sa`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} gün`;
  return new Date(ts).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
