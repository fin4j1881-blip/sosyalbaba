'use client';

import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import type { NotificationItem } from '@/lib/types';
import { apiFetch } from '@/lib/api';
import { formatRelativeTime } from '@/lib/emoji';
import { Avatar } from './Avatar';
import { RichText } from './AppleEmoji';

interface NotificationsViewProps {
  onOpenProfile: (username: string) => void;
  onReadAll: () => void;
  sseTick?: number;
}

export function NotificationsView({ onOpenProfile, onReadAll, sseTick }: NotificationsViewProps) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setItems(res.notifications);
      await apiFetch('/api/notifications/read', { method: 'POST' });
      onReadAll();
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [sseTick]);

  return (
    <div className="rounded-2xl bg-slate-900/65 border border-white/10 backdrop-blur-xl overflow-hidden">
      <div className="p-4 border-b border-white/10 flex items-center justify-between">
        <h2 className="font-bold text-base text-white flex items-center gap-2">
          <Bell size={18} className="text-indigo-400" /> Bildirimler
        </h2>
        <span className="text-xs text-emerald-400 flex items-center gap-1">
          <CheckCheck size={14} /> Okundu
        </span>
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-400">Bildirimler yükleniyor...</div>
      ) : items.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">Henüz bildirimin yok.</div>
      ) : (
        <div className="divide-y divide-white/5">
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start gap-3 transition-colors ${
                n.is_read === 0 ? 'bg-indigo-500/10' : 'hover:bg-white/[0.03]'
              }`}
            >
              <button type="button" onClick={() => onOpenProfile(n.actor_username)} className="cursor-pointer shrink-0">
                <Avatar name={n.actor_name} color={n.actor_color} avatarUrl={n.actor_avatar} size="sm" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-200">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(n.actor_username)}
                    className="font-bold text-white hover:underline cursor-pointer mr-1"
                  >
                    {n.actor_name}
                  </button>
                  <RichText text={n.text} />
                </p>
                <span className="text-[11px] text-slate-500">{formatRelativeTime(n.created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
