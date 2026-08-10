'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Search, Pin, BellOff } from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';
import { isOnline, useActiveStatusPolling } from '@/lib/activeStatus';
import { onConversationsChanged } from '@/lib/chatEvents';

interface UserSearchResult {
  id: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isFriend: boolean;
}

export interface ConversationSummary {
  id: string;
  type: 'direct' | 'group';
  title: string | null;
  nickname: string | null;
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
  // Private system notices (e.g. a nickname change) are never sent by the
  // other person - they only ever surface in your own list - so they're
  // shown as-is, with no "You:" prefix, same as a plain status line.
  if (c.lastMessage.type === 'system') return c.lastMessage.body || '';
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

export function ConversationList({
  activeId,
  onlyArchived = false,
  belowBranding,
}: {
  activeId?: string;
  onlyArchived?: boolean;
  belowBranding?: React.ReactNode;
}) {
  const [tab, setTab] = useState<'chats' | 'requests'>('chats');
  // The Requests screen has two sub-views: new message requests (from
  // non-friends) and archived chats. Archived chats used to live behind an
  // unused standalone "onlyArchived" page nothing ever linked to; folding
  // them into Requests puts every "chat hidden from the main list, but not
  // deleted" thread in one findable place, mirroring where most people
  // actually look for archived chats.
  const [requestsSubTab, setRequestsSubTab] = useState<'new' | 'archived'>('new');
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [requestItems, setRequestItems] = useState<ConversationSummary[]>([]);
  const [archivedItems, setArchivedItems] = useState<ConversationSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const router = useRouter();

  // "People" results for the same search box, so typing a name can start
  // a brand new chat, not just filter existing ones - scoped through
  // search-users, which only ever returns people privacy actually allows
  // the viewer to message (see that route for why).
  const [peopleResults, setPeopleResults] = useState<UserSearchResult[]>([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [startingChatWith, setStartingChatWith] = useState<number | null>(null);

  const load = useCallback(async (q: string) => {
    const params = new URLSearchParams();
    if (q) params.set('search', q);
    if (onlyArchived) params.set('filter', 'archived');
    const requestParams = new URLSearchParams();
    if (q) requestParams.set('search', q);
    requestParams.set('filter', 'requests');
    const archivedParams = new URLSearchParams();
    if (q) archivedParams.set('search', q);
    archivedParams.set('filter', 'archived');

    const [inboxRes, requestsRes, archivedRes] = await Promise.all([
      chatFetch(`/api/conversations?${params.toString()}`),
      onlyArchived ? null : chatFetch(`/api/conversations?${requestParams.toString()}`),
      onlyArchived ? null : chatFetch(`/api/conversations?${archivedParams.toString()}`),
    ]);
    if (inboxRes.res.ok) setItems(await inboxRes.res.json());
    if (requestsRes && requestsRes.res.ok) setRequestItems(await requestsRes.res.json());
    if (archivedRes && archivedRes.res.ok) setArchivedItems(await archivedRes.res.json());
    setLoading(false);
  }, [onlyArchived]);

  useActiveStatusPolling(() => load(search));

  // Instant refresh the moment a message is sent from ChatWindow, rather
  // than waiting on the next 5s poll tick - keeps the sidebar preview in
  // lockstep with what's actually in the thread.
  const searchRef = useRef(search);
  searchRef.current = search;
  useEffect(() => onConversationsChanged(() => load(searchRef.current)), [load]);

  useEffect(() => {
    load(search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  // Debounced separately from the conversation filter above: searching
  // existing chats is a cheap LIKE query worth running on every keystroke,
  // but this hits message_privacy checks per candidate, so it waits for a
  // short pause in typing instead.
  useEffect(() => {
    const q = search.trim();
    if (tab !== 'chats' || !q) {
      setPeopleResults([]);
      setPeopleLoading(false);
      return;
    }
    setPeopleLoading(true);
    const timer = setTimeout(async () => {
      const { res } = await chatFetch(`/api/conversations/search-users?q=${encodeURIComponent(q)}`);
      if (res.ok) setPeopleResults(await res.json());
      setPeopleLoading(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, tab]);

  const startChatWith = async (userId: number) => {
    setStartingChatWith(userId);
    const { res } = await chatFetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    setStartingChatWith(null);
    if (res.ok) {
      const { conversationId } = await res.json();
      setSearch('');
      router.push(`/messages/${conversationId}`);
    }
  };

  const acceptRequest = async (id: string) => {
    setBusyId(id);
    const { res } = await chatFetch(`/api/conversations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acceptRequest: true }),
    });
    if (res.ok) load(search);
    setBusyId(null);
  };

  const declineRequest = async (id: string) => {
    setBusyId(id);
    const { res } = await chatFetch(`/api/conversations/${id}`, { method: 'DELETE' });
    if (res.ok) load(search);
    setBusyId(null);
  };

  const unarchive = async (id: string) => {
    setBusyId(id);
    const { res } = await chatFetch(`/api/conversations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archive: false }),
    });
    if (res.ok) load(search);
    setBusyId(null);
  };

  const inRequestsTab = tab === 'requests' && !onlyArchived;
  const list = onlyArchived
    ? items
    : tab === 'requests'
      ? requestsSubTab === 'archived' ? archivedItems : requestItems
      : items;

  return (
    <div className="flex flex-col h-full min-h-0" style={{ borderRight: '1px solid var(--oc-line)' }}>
      <div className="p-4 pb-2">
        <h1 className="font-display font-bold text-xl mb-3" style={{ color: 'var(--oc-ink)' }}>OneChat</h1>
        <div className="relative mb-3">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 oc-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="oc-search-pill w-full pl-9 py-2 text-sm border-none"
          />
        </div>
        {belowBranding}

        {!onlyArchived && (
          <div className="flex items-center justify-between mt-1">
            <button
              type="button"
              onClick={() => setTab('chats')}
              className="font-display font-bold text-lg transition-colors"
              style={{ color: tab === 'chats' ? 'var(--oc-ink)' : 'var(--oc-ink-muted)' }}
            >
              Messages
            </button>
            <button
              type="button"
              onClick={() => setTab('requests')}
              className="flex items-center gap-1.5 text-sm transition-colors"
              style={{
                color: tab === 'requests' ? 'var(--oc-ink)' : 'var(--oc-ink-muted)',
                fontWeight: tab === 'requests' ? 700 : 500,
              }}
            >
              Requests
              {requestItems.length > 0 && <span className="oc-badge">{requestItems.length}</span>}
            </button>
          </div>
        )}

        {inRequestsTab && (
          <div className="flex items-center gap-1 mt-3 p-0.5 rounded-full" style={{ background: 'var(--oc-paper)' }}>
            <button
              type="button"
              onClick={() => setRequestsSubTab('new')}
              className="flex-1 text-xs font-semibold py-1.5 rounded-full transition-colors"
              style={{
                background: requestsSubTab === 'new' ? 'var(--oc-paper-raised)' : 'transparent',
                color: requestsSubTab === 'new' ? 'var(--oc-ink)' : 'var(--oc-ink-muted)',
              }}
            >
              New requests{requestItems.length > 0 ? ` (${requestItems.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setRequestsSubTab('archived')}
              className="flex-1 text-xs font-semibold py-1.5 rounded-full transition-colors"
              style={{
                background: requestsSubTab === 'archived' ? 'var(--oc-paper-raised)' : 'transparent',
                color: requestsSubTab === 'archived' ? 'var(--oc-ink)' : 'var(--oc-ink-muted)',
              }}
            >
              Archived{archivedItems.length > 0 ? ` (${archivedItems.length})` : ''}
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
          <p className="text-sm oc-muted text-center py-10 px-4">
            {onlyArchived
              ? 'No archived chats.'
              : inRequestsTab
                ? requestsSubTab === 'archived'
                  ? 'No archived chats.'
                  : 'No message requests.'
                : search.trim()
                  ? 'No chats match.'
                  : 'No conversations yet - visit a profile and hit Message to start one.'}
          </p>
        ) : (
          list.map((c) => {
            const online = c.otherUser ? isOnline(c.otherUser.lastActiveAt) : false;
            return (
              <div key={c.id} className="relative">
                <Link
                  href={`/messages/${c.id}`}
                  className="flex items-center gap-3 p-2.5 rounded-xl transition-colors"
                  style={{ background: activeId === c.id ? 'var(--oc-line)' : 'transparent' }}
                >
                  <div className="relative w-12 h-12 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
                    <Image src={c.otherUser?.avatarUrl || c.avatarUrl || '/placeholder-user.svg'} alt="" fill className="object-cover" unoptimized />
                    {c.otherUser && online && (
                      <span
                        className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
                        style={{ background: 'var(--oc-teal)', border: '2px solid var(--oc-paper-raised)' }}
                        aria-label="Active now"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="font-semibold text-sm truncate" style={{ color: 'var(--oc-ink)' }}>
                        {c.type === 'direct' ? c.nickname || c.otherUser?.displayName || c.otherUser?.username : c.title}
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
                  {(c.unreadCount > 0 || c.manuallyUnread) && !(inRequestsTab && requestsSubTab === 'new') && (
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'var(--oc-violet)' }} />
                  )}
                </Link>

                {inRequestsTab && requestsSubTab === 'new' && (
                  <div className="flex gap-2 px-2.5 pb-2 -mt-1">
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => acceptRequest(c.id)}
                      className="oc-btn-primary text-xs px-3 py-1.5 disabled:opacity-50"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => declineRequest(c.id)}
                      className="oc-btn-ghost text-xs px-3 py-1.5 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                )}

                {inRequestsTab && requestsSubTab === 'archived' && (
                  <div className="flex gap-2 px-2.5 pb-2 -mt-1">
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => unarchive(c.id)}
                      className="oc-btn-primary text-xs px-3 py-1.5 disabled:opacity-50"
                    >
                      Unarchive
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => declineRequest(c.id)}
                      className="oc-btn-ghost text-xs px-3 py-1.5 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}

        {tab === 'chats' && !onlyArchived && search.trim() && (() => {
          const existingOtherIds = new Set(items.map((c) => c.otherUser?.id).filter(Boolean));
          const people = peopleResults.filter((p) => !existingOtherIds.has(p.id));
          if (!peopleLoading && people.length === 0) return null;
          return (
            <div className="mt-2 pt-2" style={{ borderTop: '1px solid var(--oc-line)' }}>
              <p className="text-xs font-semibold px-2.5 pb-1 oc-muted">People</p>
              {peopleLoading ? (
                <div className="space-y-2 p-2">
                  <div className="oc-skeleton h-14 rounded-xl" />
                </div>
              ) : (
                people.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={startingChatWith === p.id}
                    onClick={() => startChatWith(p.id)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl transition-colors text-left disabled:opacity-60"
                    style={{ background: 'transparent' }}
                  >
                    <div className="relative w-12 h-12 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
                      <Image src={p.avatarUrl || '/placeholder-user.svg'} alt="" fill className="object-cover" unoptimized />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate" style={{ color: 'var(--oc-ink)' }}>{p.displayName || p.username}</p>
                      <p className="text-xs truncate oc-muted">{p.isFriend ? 'Friend' : `@${p.username}`}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
