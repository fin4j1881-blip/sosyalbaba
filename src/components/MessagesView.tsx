'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Send, Smile, MessageSquare } from 'lucide-react';
import type { Conversation, DirectMessage, User } from '@/lib/types';
import { apiFetch } from '@/lib/api';
import { formatRelativeTime } from '@/lib/emoji';
import { Avatar, VerifiedBadge } from './Avatar';
import { RichText } from './AppleEmoji';
import { EmojiPickerPopover } from './EmojiPickerPopover';

interface MessagesViewProps {
  viewer: User;
  initialPeerId?: number | null;
  onReadMessages?: () => void;
  sseTick?: number;
}

export function MessagesView({ viewer, initialPeerId, onReadMessages, sseTick }: MessagesViewProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activePeer, setActivePeer] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  async function loadConversations() {
    const res = await apiFetch<{ conversations: Conversation[] }>('/api/messages/conversations');
    setConversations(res.conversations);
    if (initialPeerId) {
      const found = res.conversations.find((c) => c.id === initialPeerId);
      if (found) setActivePeer(found);
    } else if (!activePeer && res.conversations.length > 0) {
      setActivePeer(res.conversations[0]);
    }
  }

  async function loadThread(peerId: number) {
    const res = await apiFetch<{ messages: DirectMessage[] }>(`/api/messages/${peerId}`);
    setMessages(res.messages);
    onReadMessages?.();
    setConversations((prev) =>
      prev.map((c) => (c.id === peerId ? { ...c, unread_count: 0 } : c))
    );
  }

  useEffect(() => {
    loadConversations();
  }, [initialPeerId]);

  useEffect(() => {
    if (activePeer) {
      loadThread(activePeer.id);
    }
  }, [activePeer?.id, sseTick]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activePeer || !text.trim()) return;
    setSending(true);
    try {
      const res = await apiFetch<{ message: DirectMessage }>(`/api/messages/${activePeer.id}`, {
        method: 'POST',
        json: { content: text.trim() },
      });
      setMessages((prev) => [...prev, res.message]);
      setText('');
      setShowEmoji(false);
      loadConversations();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="rounded-2xl bg-slate-900/65 border border-white/10 backdrop-blur-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[640px]">
      {/* Peers List */}
      <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-white/10 flex flex-col max-h-56 md:max-h-none overflow-y-auto">
        <div className="p-3.5 border-b border-white/10 font-bold text-sm text-white flex items-center gap-2">
          <MessageSquare size={16} className="text-indigo-400" /> Sohbetler
        </div>
        {conversations.map((peer) => (
          <button
            key={peer.id}
            type="button"
            onClick={() => setActivePeer(peer)}
            className={`w-full p-3 flex items-center gap-2.5 text-left transition-colors border-b border-white/5 cursor-pointer ${
              activePeer?.id === peer.id ? 'bg-indigo-500/15' : 'hover:bg-white/5'
            }`}
          >
            <Avatar name={peer.display_name} color={peer.avatar_color} avatarUrl={peer.avatar_url} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-white truncate flex items-center gap-1">
                  {peer.display_name}
                  {!!peer.verified && <VerifiedBadge size={12} />}
                </span>
                {peer.unread_count > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-indigo-500 text-[10px] font-bold text-white">
                    {peer.unread_count}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                {peer.last_message || `@${peer.username}`}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="md:col-span-8 flex flex-col min-h-0">
        {activePeer ? (
          <>
            <div className="p-3.5 border-b border-white/10 flex items-center gap-2.5 bg-slate-950/40">
              <Avatar
                name={activePeer.display_name}
                color={activePeer.avatar_color}
                avatarUrl={activePeer.avatar_url}
                size="sm"
              />
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-1">
                  {activePeer.display_name}
                  {!!activePeer.verified && <VerifiedBadge size={14} />}
                </div>
                <div className="text-[11px] text-slate-400">@{activePeer.username}</div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  Henüz mesaj yok. Merhaba diyerek sohbeti başlat!
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.sender_id === viewer.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${
                          mine
                            ? 'bg-gradient-to-br from-indigo-600 to-purple-600 text-white rounded-br-sm'
                            : 'bg-slate-800/90 text-slate-100 border border-white/10 rounded-bl-sm'
                        }`}
                      >
                        <div>
                          <RichText text={m.content} />
                        </div>
                        <div className={`text-[10px] mt-1 ${mine ? 'text-indigo-200/80' : 'text-slate-400'}`}>
                          {formatRelativeTime(m.created_at)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            <form onSubmit={sendMessage} className="p-3 border-t border-white/10 flex items-center gap-2 relative">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowEmoji((v) => !v)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-amber-300 cursor-pointer"
                  title="Apple Emoji Ekle"
                >
                  <Smile size={18} />
                </button>
                <div className="bottom-full mb-2 absolute left-0">
                  <EmojiPickerPopover
                    open={showEmoji}
                    onClose={() => setShowEmoji(false)}
                    onSelect={(data) => setText((prev) => prev + data.emoji)}
                  />
                </div>
              </div>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={1000}
                placeholder={`${activePeer.display_name} kişisine mesaj yaz...`}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
              >
                <Send size={15} />
              </button>
            </form>
          </>
        ) : (
          <div className="h-full flex items-center justify-center text-sm text-slate-500">
            Bir sohbet seçin.
          </div>
        )}
      </div>
    </div>
  );
}
