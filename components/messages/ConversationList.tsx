'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Search, Pin, BellOff, Check, X as XIcon } from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';

export interface ConversationSummary {
  id: number;
  type: 'direct' | 'group';
  title: string | null;
  avatarUrl: string | null;
  isMuted: boolean;
  isArchived: boolean;
  isPinned: boolean;
  isRequest: boolean;
  manuallyUnread: boolean;
  unreadCount: number;
  lastMessage: { body: string | null; type: string; senderId: number; isDeleted: boolean; isMine: boolean } | null;
  otherUser: { id: number; username: string; displayName: string; avatarUrl: string | null; lastActiveAt: string | null } | null;
}

function preview(c: ConversationSummary) {
  if (!c.lastMessage) return 'Say hi 👋';
  if (c.lastMessage.isDeleted) return 'Message deleted';
  const prefix = c.lastMessage.isMine ? 'You: ' : '';
  switch (c.lastMessage.type) {
    case 'image': return `${prefix}sent a photo`;
    case 'video': return `${prefix}sent a video`;
    case 'voice': return `${prefix}sent a voice message`;
    case 'gif': return `${prefix}sent a GIF`;
    case 'sticker': return `${prefix}sent a sticker`;
    case 'share': return `${prefix}shared something`;
    default: return `${prefix}${c.lastMessage.body || ''}`;
  }
}

type ListTab = 'chats' | 'requests';

export function ConversationList({ activeId, onlyArchived = false }: { activeId?: number; onlyArchived?: boolean }) {
  const [tab, setTab] = useState<ListTab>('chats');
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [requestItems, setRequestItems] = useState<ConversationSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async (q: string) => {
    const params = new URLSearchParams();
    if (q) params.set('search', q);
    if (onlyArchived) params.set('filter', 'archived');
    const [{ res }, reqRes] = await Promise.all([
      chatFetch(`/api/conversations?${params.toString()}`),
      onlyArchived ? Promise.resolve(null) : chatFetch(`/api/conversations?filter=requests`),
    ]);
    if (res.ok) setItems(await res.json());
    if (reqRes && reqRes.res.ok) setRequestItems(await reqRes.res.json());
    setLoading(false);
  }, [onlyArchived]);

  useEffect(() => {
    load(search);
    const interval = setInterval(() => load(search), 3000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, onlyArchived]);

  const respond = async (id: number, action: 'accept' | 'decline') => {
    setBusyId(id);
    try {
      await chatFetch(`/api/conversations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestAction: action }),
      });
      setRequestItems((prev) => prev.filter((c) => c.id !== id));
      if (action === 'accept') load(search);
    } finally {
      setBusyId(null);
    }
  };

  const list = tab === 'requests' ? requestItems : items;
  const emptyMessage =
    tab === 'requests'
      ? 'No message requests right now.'
      : onlyArchived
      ? 'No archived chats.'
      : 'No conversations yet - visit a profile and hit Message to start one.';

  return (
    <div className="flex flex-col h-full min-h-0" style={{ borderRight: '1px solid var(--oc-line)' }}>
      <div className="p-4 pb-2">
        <h1 className="font-display font-bold text-xl mb-3" style={{ color: 'var(--oc-ink)' }}>OneChat</h1>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 oc-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="oc-input w-full pl-9 py-2 text-sm"
          />
        </div>

        {!onlyArchived && (
          <div className="flex gap-1 mt-3 text-sm">
            <button
              onClick={() => setTab('chats')}
              className={`${tab === 'chats' ? 'oc-btn-primary' : 'oc-btn-ghost'} px-3 py-1.5 flex-1`}
            >
              Chats
            </button>
            <button
              onClick={() => setTab('requests')}
              className={`${tab === 'requests' ? 'oc-btn-primary' : 'oc-btn-ghost'} px-3 py-1.5 flex-1 flex items-center justify-center gap-1.5`}
            >
              Requests
              {requestItems.length > 0 && (
                <span
                  className="text-[11px] leading-none rounded-full px-1.5 py-0.5"
                  style={{ background: tab === 'requests' ? 'rgba(255,255,255,0.25)' : 'var(--oc-violet)', color: tab === 'requests' ? 'inherit' : '#fff' }}
                >
                  {requestItems.length}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2">
        {loading ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4].map((i) => <div key={i} className="oc-skeleton h-14 rounded-xl" />)}
          </div>
        ) : list.length === 0 ? (
          <p className="text-sm oc-muted text-center py-10 px-4">{emptyMessage}</p>
        ) : (
          list.map((c) => (
            <div key={c.id} className="relative">
              <Link
                href={`/messages/${c.id}`}
                className="flex items-center gap-3 p-2.5 rounded-xl transition-colors"
                style={{ background: activeId === c.id ? 'var(--oc-line)' : 'transparent' }}
              >
                <div className="relative w-12 h-12 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
                  <Image src={c.otherUser?.avatarUrl || c.avatarUrl || '/placeholder-user.svg'} alt="" fill className="object-cover" unoptimized />
                  {c.otherUser?.lastActiveAt && Date.now() - new Date(c.otherUser.lastActiveAt).getTime() < 2 * 60 * 1000 && (
                    <span
                      className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
                      style={{ background: '#2ECC71', border: '2px solid var(--oc-paper-raised)' }}
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <p className="font-semibold text-sm truncate" style={{ color: 'var(--oc-ink)' }}>
                      {c.type === 'direct' ? c.otherUser?.displayName || c.otherUser?.username : c.title}
                    </p>
                    {c.isPinned && <Pin size={11} className="oc-muted shrink-0" />}
                    {c.isMuted && <BellOff size={11} className="oc-muted shrink-0" />}
                  </div>
                  <p
                    className="text-xs truncate"
                    style={{ color: c.unreadCount > 0 || c.manuallyUnread ? 'var(--oc-ink)' : 'var(--oc-ink-muted)', fontWeight: c.unreadCount > 0 || c.manuallyUnread ? 600 : 400 }}
                  >
                    {preview(c)}
                  </p>
                </div>
                {tab !== 'requests' && (c.unreadCount > 0 || c.manuallyUnread) && (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: 'var(--oc-violet)' }}
                  />
                )}
              </Link>
              {tab === 'requests' && (
                <div className="flex gap-2 px-2.5 pb-2 -mt-1">
                  <button
                    disabled={busyId === c.id}
                    onClick={() => respond(c.id, 'accept')}
                    className="oc-btn-primary flex-1 py-1.5 text-xs flex items-center justify-center gap-1"
                  >
                    <Check size={13} /> Accept
                  </button>
                  <button
                    disabled={busyId === c.id}
                    onClick={() => respond(c.id, 'decline')}
                    className="oc-btn-ghost flex-1 py-1.5 text-xs flex items-center justify-center gap-1"
                  >
                    <XIcon size={13} /> Delete
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}