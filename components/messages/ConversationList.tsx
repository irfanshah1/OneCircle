'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Search, Pin, PinOff, BellOff, Archive, ArchiveRestore, ChevronLeft, MoreHorizontal, Check, Trash2 } from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';
import { ChatOptionsMenu } from './ChatOptionsMenu';
import { isOnline, useActiveStatusPolling } from '@/lib/activeStatus';
import { onConversationsChanged, notifyConversationsChanged } from '@/lib/chatEvents';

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
  // The other person's own nickname in this chat - shared/visible to both
  // sides and settable by either - overrides their display name here.
  nickname: string | null;
  avatarUrl: string | null;
  isMuted: boolean;
  mutedUntil?: string | null;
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

export function ConversationList({
  activeId,
  onlyArchived = false,
  belowBranding,
  myUserId,
}: {
  activeId?: string;
  onlyArchived?: boolean;
  belowBranding?: React.ReactNode;
  /** Renders the account-wide "..." options menu (active status + blocked
   *  users) next to the OneChat title when provided - see ChatOptionsMenu. */
  myUserId?: number;
}) {
  const [tab, setTab] = useState<'chats' | 'requests'>('chats');
  // Archived chats live as a sub-section of Requests (tab === 'requests'),
  // rather than a separate destination - toggled with requestsView instead
  // of a route change, so it opens instantly and stays in sync with the
  // same search box.
  const [requestsView, setRequestsView] = useState<'requests' | 'archived'>('requests');
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [requestItems, setRequestItems] = useState<ConversationSummary[]>([]);
  const [archivedItems, setArchivedItems] = useState<ConversationSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Which row's 3-dot quick-actions menu is currently open - only one at a
  // time, closed on outside click / Escape / row change.
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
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

  const list = tab === 'requests' ? (requestsView === 'archived' ? archivedItems : requestItems) : items;
  const showingArchived = tab === 'requests' && requestsView === 'archived';

  const unarchive = async (id: string) => {
    setBusyId(id);
    const { res } = await chatFetch(`/api/conversations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archive: false }),
    });
    if (res.ok) { load(search); notifyConversationsChanged(); }
    setBusyId(null);
  };

  // Closes the open row menu on an outside click or Escape, same pattern
  // as any other popover in the app - it shouldn't linger once the person
  // clicks elsewhere in the list or the chat window behind it.
  useEffect(() => {
    if (!menuOpenId) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpenId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpenId(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpenId]);

  // One shared patcher for the 3-dot row menu: applies the change
  // optimistically so the list responds instantly, then reconciles with
  // whatever the server returns instead of waiting on the next poll tick.
  const patchConversation = async (id: string, body: Record<string, unknown>) => {
    setMenuOpenId(null);
    setBusyId(id);
    const bump = (list: ConversationSummary[]) =>
      list.map((c) => (c.id !== id ? c : {
        ...c,
        isPinned: typeof body.pinChat === 'boolean' ? body.pinChat : c.isPinned,
        isArchived: typeof body.archive === 'boolean' ? body.archive : c.isArchived,
        manuallyUnread: typeof body.markUnread === 'boolean' ? body.markUnread : c.manuallyUnread,
        unreadCount: body.markAsRead ? 0 : c.unreadCount,
      }));
    setItems((prev) => bump(prev));
    setArchivedItems((prev) => bump(prev));

    if (body.markAsRead) {
      await chatFetch(`/api/conversations/${id}/read`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    } else {
      await chatFetch(`/api/conversations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    }
    load(search);
    notifyConversationsChanged();
    setBusyId(null);
  };

  const deleteConversation = async (id: string) => {
    setMenuOpenId(null);
    if (!confirm('Delete this conversation? It will only be removed for you.')) return;
    setBusyId(id);
    const { res } = await chatFetch(`/api/conversations/${id}`, { method: 'DELETE' });
    if (res.ok) { load(search); notifyConversationsChanged(); }
    setBusyId(null);
  };

  return (
    <div className="flex flex-col h-full min-h-0" style={{ borderRight: '1px solid var(--oc-line)' }}>
      <div className="p-4 pb-2">
        <div className="flex items-center justify-between mb-3">
          <h1 className="font-display font-bold text-xl" style={{ color: 'var(--oc-ink)' }}>OneChat</h1>
          {/* Account-wide chat settings (active status + blocked users) -
              not tied to whichever conversation happens to be open, so it
              lives here opposite the OneChat title instead of in the
              per-conversation ChatWindow header. */}
          {myUserId != null && <ChatOptionsMenu myUserId={myUserId} />}
        </div>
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

        {!onlyArchived && tab === 'chats' && (
          <div className="flex items-center justify-between mt-1">
            <span className="font-display font-bold text-lg" style={{ color: 'var(--oc-ink)' }}>Messages</span>
            <button
              type="button"
              onClick={() => { setTab('requests'); setRequestsView('requests'); }}
              className="flex items-center gap-1.5 text-sm transition-colors"
              style={{ color: 'var(--oc-ink-muted)', fontWeight: 500 }}
            >
              Requests
              {requestItems.length > 0 && <span className="oc-badge">{requestItems.length}</span>}
              {archivedItems.length > 0 && requestItems.length === 0 && <Archive size={13} className="oc-muted" />}
            </button>
          </div>
        )}

        {/* Requests header: a back arrow to Messages, plus a Requests/Archived
            sub-toggle so archived chats live inside this same section
            instead of needing their own destination. */}
        {!onlyArchived && tab === 'requests' && (
          <div className="mt-1">
            <button
              type="button"
              onClick={() => setTab('chats')}
              className="flex items-center gap-1 text-sm font-semibold mb-2.5"
              style={{ color: 'var(--oc-ink)' }}
            >
              <ChevronLeft size={16} />
              Messages
            </button>
            <div className="flex items-center gap-1 p-1 rounded-full" style={{ background: 'var(--oc-paper)' }}>
              <button
                type="button"
                onClick={() => setRequestsView('requests')}
                className="flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 rounded-full transition-colors"
                style={{
                  background: requestsView === 'requests' ? 'var(--oc-paper-raised)' : 'transparent',
                  color: requestsView === 'requests' ? 'var(--oc-ink)' : 'var(--oc-ink-muted)',
                  fontWeight: requestsView === 'requests' ? 700 : 500,
                  boxShadow: requestsView === 'requests' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                Requests
                {requestItems.length > 0 && <span className="oc-badge">{requestItems.length}</span>}
              </button>
              <button
                type="button"
                onClick={() => setRequestsView('archived')}
                className="flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 rounded-full transition-colors"
                style={{
                  background: requestsView === 'archived' ? 'var(--oc-paper-raised)' : 'transparent',
                  color: requestsView === 'archived' ? 'var(--oc-ink)' : 'var(--oc-ink-muted)',
                  fontWeight: requestsView === 'archived' ? 700 : 500,
                  boxShadow: requestsView === 'archived' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Archive size={12} />
                Archived
                {archivedItems.length > 0 && <span className="oc-badge">{archivedItems.length}</span>}
              </button>
            </div>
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
            {onlyArchived || showingArchived
              ? 'No archived chats.'
              : tab === 'requests'
                ? 'No message requests.'
                : search.trim()
                  ? 'No chats match.'
                  : 'No conversations yet - visit a profile and hit Message to start one.'}
          </p>
        ) : (
          list.map((c) => {
            const online = c.otherUser ? isOnline(c.otherUser.lastActiveAt) : false;
            const isUnread = c.unreadCount > 0 || c.manuallyUnread;
            const showQuickActions = tab === 'chats' || showingArchived;
            return (
              <div key={c.id} className="relative group">
                <Link
                  href={`/messages/${c.id}`}
                  className="flex items-center gap-3 p-2.5 rounded-xl transition-colors"
                  style={{ background: activeId === c.id || menuOpenId === c.id ? 'var(--oc-line)' : 'transparent' }}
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
                      style={{ color: isUnread ? 'var(--oc-ink)' : 'var(--oc-ink-muted)', fontWeight: isUnread ? 600 : 400 }}
                    >
                      {preview(c)}
                    </p>
                  </div>
                  {isUnread && (tab !== 'requests' || showingArchived) && (
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'var(--oc-violet)' }} />
                  )}
                  {showQuickActions && (
                    <button
                      type="button"
                      aria-label="Chat options"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setMenuOpenId((cur) => (cur === c.id ? null : c.id));
                      }}
                      className="shrink-0 p-1.5 rounded-full oc-btn-ghost opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                      style={{ opacity: menuOpenId === c.id ? 1 : undefined }}
                    >
                      <MoreHorizontal size={16} />
                    </button>
                  )}
                </Link>

                {showQuickActions && menuOpenId === c.id && (
                  <div
                    ref={menuRef}
                    className="absolute right-2 top-[calc(100%-6px)] z-20 w-56 rounded-xl overflow-hidden py-1"
                    style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)', boxShadow: '0 8px 24px rgba(0,0,0,0.15)' }}
                  >
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => patchConversation(c.id, isUnread ? { markAsRead: true } : { markUnread: true })}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors disabled:opacity-50"
                      style={{ color: 'var(--oc-ink)' }}
                    >
                      <Check size={15} className="oc-muted shrink-0" />
                      {isUnread ? 'Mark as read' : 'Mark as unread'}
                    </button>
                    {!showingArchived && (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => patchConversation(c.id, { pinChat: !c.isPinned })}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors disabled:opacity-50"
                        style={{ color: 'var(--oc-ink)' }}
                      >
                        {c.isPinned ? <PinOff size={15} className="oc-muted shrink-0" /> : <Pin size={15} className="oc-muted shrink-0" />}
                        {c.isPinned ? 'Unpin chat' : 'Pin chat'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => (showingArchived ? unarchive(c.id) : patchConversation(c.id, { archive: true }))}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors disabled:opacity-50"
                      style={{ color: 'var(--oc-ink)' }}
                    >
                      {showingArchived ? <ArchiveRestore size={15} className="oc-muted shrink-0" /> : <Archive size={15} className="oc-muted shrink-0" />}
                      {showingArchived ? 'Unarchive' : 'Archive'}
                    </button>
                    <div style={{ borderTop: '1px solid var(--oc-line)' }} className="my-1" />
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => deleteConversation(c.id)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors disabled:opacity-50"
                      style={{ color: 'var(--oc-danger, #e0245e)' }}
                    >
                      <Trash2 size={15} className="shrink-0" />
                      Delete conversation
                    </button>
                  </div>
                )}

                {tab === 'requests' && requestsView === 'requests' && (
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
