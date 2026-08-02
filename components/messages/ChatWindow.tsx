'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowLeft, MoreVertical, Pin, BellOff, Bell, Archive, ArchiveRestore, Trash2, Search, X, Ban } from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';
import { dateSeparatorLabel } from '@/lib/chatTime';
import { useActiveStatus } from '@/lib/activeStatus';
import { MessageBubble, type ChatMessage } from './MessageBubble';
import { MessageComposer } from './MessageComposer';
import { ForwardModal } from './ForwardModal';

interface ConversationDetail {
  id: string;
  type: 'direct' | 'group';
  title: string | null;
  avatarUrl: string | null;
  otherUser: { id: number; username: string; displayName: string; avatarUrl: string | null; lastActiveAt: string | null } | null;
  settings: { isMuted: boolean; isArchived: boolean; isPinned: boolean };
  pinnedMessages: { id: number; body: string | null; message_type: string }[];
}

const PAGE_SIZE = 15;
const MESSAGE_POLL_MS = 1500;
const TYPING_POLL_MS = 1200;
const TYPING_PING_THROTTLE_MS = 1200;

// Module-level, so it survives switching between chats (and back) without
// re-fetching from scratch every time - a conversation you already opened
// this session shows its last-known messages instantly while the network
// call revalidates quietly in the background, instead of flashing a blank
// skeleton on every click.
const messagesCache = new Map<string, ChatMessage[]>();
const detailCache = new Map<string, ConversationDetail>();

export function ChatWindow({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<ConversationDetail | null>(() => detailCache.get(conversationId) || null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => messagesCache.get(conversationId) || []);
  const [loading, setLoading] = useState(() => !messagesCache.has(conversationId));
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [forwardMessage, setForwardMessage] = useState<ChatMessage | null>(null);
  const [editMessage, setEditMessage] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [typingUsers, setTypingUsers] = useState<{ userId: number; displayName: string }[]>([]);
  const [viewOnceMedia, setViewOnceMedia] = useState<{ url: string; type: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTypingPing = useRef(0);
  const isNearBottomRef = useRef(true);
  const oldestIdRef = useRef<number | null>(null);

  const loadDetail = useCallback(async () => {
    const { res } = await chatFetch(`/api/conversations/${conversationId}`);
    if (res.ok) {
      const data = await res.json();
      detailCache.set(conversationId, data);
      setDetail(data);
    }
  }, [conversationId]);

  // Initial + polling load: always fetches just the latest page. New
  // messages get appended; anything already scrolled-up-to (older) is left
  // alone so we don't fight the user's scroll position.
  const loadLatest = useCallback(async () => {
    const { res } = await chatFetch(`/api/conversations/${conversationId}/messages?limit=${PAGE_SIZE}`);
    if (res.ok) {
      const latest: ChatMessage[] = await res.json();
      setMessages((prev) => {
        if (prev.length === 0) {
          oldestIdRef.current = latest[0]?.id ?? null;
          setHasMore(latest.length === PAGE_SIZE);
          return latest;
        }
        const byId = new Map(prev.map((m) => [m.id, m]));
        for (const m of latest) byId.set(m.id, m);
        return Array.from(byId.values()).sort((a, b) => a.id - b.id);
      });
      chatFetch(`/api/conversations/${conversationId}/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
    }
    setLoading(false);
  }, [conversationId]);

  const loadOlder = useCallback(async () => {
    if (loadingOlder || !hasMore || !oldestIdRef.current) return;
    setLoadingOlder(true);
    const container = scrollRef.current;
    const prevHeight = container?.scrollHeight || 0;
    try {
      const { res } = await chatFetch(
        `/api/conversations/${conversationId}/messages?before=${oldestIdRef.current}&limit=${PAGE_SIZE}`
      );
      if (res.ok) {
        const older: ChatMessage[] = await res.json();
        if (older.length < PAGE_SIZE) setHasMore(false);
        if (older.length > 0) {
          oldestIdRef.current = older[0].id;
          setMessages((prev) => {
            const byId = new Map(older.map((m) => [m.id, m]));
            for (const m of prev) byId.set(m.id, m);
            return Array.from(byId.values()).sort((a, b) => a.id - b.id);
          });
          // Preserve scroll position so loading older messages doesn't
          // yank the view down to what's now the middle of the list.
          requestAnimationFrame(() => {
            if (container) container.scrollTop = container.scrollHeight - prevHeight;
          });
        }
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, loadingOlder, hasMore]);

  // Keep the module cache in sync with whatever's on screen, from any code
  // path that touches these (poll, reactions, edits, sends, older-page loads).
  useEffect(() => {
    messagesCache.set(conversationId, messages);
  }, [conversationId, messages]);

  useEffect(() => {
    if (detail) detailCache.set(conversationId, detail);
  }, [conversationId, detail]);

  useEffect(() => {
    const cachedMessages = messagesCache.get(conversationId);
    setDetail(detailCache.get(conversationId) || null);
    setMessages(cachedMessages || []);
    setLoading(!cachedMessages);
    oldestIdRef.current = cachedMessages?.[0]?.id ?? null;
    setHasMore(true);
    loadDetail();
    loadLatest();
    const poll = setInterval(loadLatest, MESSAGE_POLL_MS);
    const typingPoll = setInterval(async () => {
      const { res } = await chatFetch(`/api/conversations/${conversationId}/typing`);
      if (res.ok) setTypingUsers(await res.json());
    }, TYPING_POLL_MS);
    return () => {
      clearInterval(poll);
      clearInterval(typingPoll);
    };
  }, [conversationId, loadDetail, loadLatest]);

  // Jump to the bottom the moment a different conversation is opened, since
  // cached messages can already be at the same length as what loadLatest
  // just re-fetched (no length change to key off), yet this is a whole
  // different chat that should still open scrolled to its latest message.
  useEffect(() => {
    isNearBottomRef.current = true;
    bottomRef.current?.scrollIntoView({ block: 'end' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  useEffect(() => {
    if (isNearBottomRef.current) bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (el.scrollTop < 80) loadOlder();
  };

  const onTyping = () => {
    const now = Date.now();
    if (now - lastTypingPing.current < TYPING_PING_THROTTLE_MS) return;
    lastTypingPing.current = now;
    chatFetch(`/api/conversations/${conversationId}/typing`, { method: 'POST' });
  };

  const handleReact = async (m: ChatMessage, emoji: string) => {
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === m.id ? { ...msg, reactions: [...msg.reactions.filter((r) => r.userId !== -1), { userId: -1, emoji }] } : msg
      )
    );
    await chatFetch(`/api/messages/${m.id}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emoji }),
    });
    loadLatest();
  };

  const handleDelete = async (m: ChatMessage, scope: 'me' | 'everyone') => {
    const { res } = await chatFetch(`/api/messages/${m.id}?scope=${scope}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.error) alert(data.error);
    }
    loadLatest();
  };

  const handlePin = async (m: ChatMessage) => {
    await chatFetch(`/api/messages/${m.id}/pin`, { method: m.isPinned ? 'DELETE' : 'POST' });
    loadLatest();
    loadDetail();
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMessage) return;
    const { res } = await chatFetch(`/api/messages/${editMessage.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: editText }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.error) alert(data.error);
    }
    setEditMessage(null);
    loadLatest();
  };

  const handleOpenViewOnce = async (m: ChatMessage) => {
    const { res } = await chatFetch(`/api/messages/${m.id}/view`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setViewOnceMedia({ url: data.imageUrl || data.mediaUrl, type: data.type });
      loadLatest();
    }
  };

  const updateSettings = async (patch: Record<string, boolean>) => {
    await chatFetch(`/api/conversations/${conversationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    loadDetail();
    setMenuOpen(false);
  };

  const deleteConversation = async () => {
    if (!confirm('Delete this conversation? It will only be removed for you.')) return;
    await chatFetch(`/api/conversations/${conversationId}`, { method: 'DELETE' });
    setMessages([]);
    setMenuOpen(false);
  };

  // Messenger-scope block: only messaging + commenting stop working -
  // profile and posts stay visible/reactable on both sides. This is
  // deliberately separate from the full block on the profile page.
  const blockFromMessenger = async () => {
    if (detail.type !== 'direct' || !detail.otherUser) return;
    if (
      !confirm(
        `Block ${detail.otherUser.displayName || detail.otherUser.username} from messaging you? They'll still be able to see your profile and posts.`
      )
    )
      return;
    await fetch(`/api/users/${detail.otherUser.id}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'message' }),
    });
    setMenuOpen(false);
    router.push('/messages');
  };

  const runSearch = async (q: string) => {
    setSearchQuery(q);
    const { res } = await chatFetch(`/api/conversations/${conversationId}/search?q=${encodeURIComponent(q)}`);
    if (res.ok) setSearchResults(await res.json());
  };

  const { online, label: activeLabel } = useActiveStatus(detail?.otherUser?.lastActiveAt);

  if (loading || !detail) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="oc-skeleton w-8 h-8 rounded-full" />
      </div>
    );
  }

  const title = detail.type === 'direct' ? detail.otherUser?.displayName || detail.otherUser?.username : detail.title;
  const avatar = (detail.type === 'direct' ? detail.otherUser?.avatarUrl : detail.avatarUrl) || '/placeholder-user.svg';

  const statusText =
    typingUsers.length > 0 ? (
      <span className="inline-flex items-center gap-1">
        typing
        <span className="oc-typing-dot">.</span>
        <span className="oc-typing-dot">.</span>
        <span className="oc-typing-dot">.</span>
      </span>
    ) : (
      activeLabel
    );

  let lastDateLabel = '';

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 min-w-0">
      <div className="flex items-center justify-between px-3 sm:px-4 py-3 shrink-0" style={{ borderBottom: '1px solid var(--oc-line)' }}>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link href="/messages" className="md:hidden oc-btn-ghost p-1.5 rounded-full shrink-0">
            <ArrowLeft size={18} />
          </Link>
          <div className="relative w-10 h-10 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
            <Image src={avatar} alt="" fill className="object-cover" unoptimized />
            {detail.type === 'direct' && online && (
              <span
                className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
                style={{ background: 'var(--oc-teal)', border: '2px solid var(--oc-paper-raised)' }}
                aria-label="Active now"
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-sm truncate" style={{ color: 'var(--oc-ink)' }}>{title}</p>
            <p className="text-xs truncate" style={{ color: online && !typingUsers.length ? 'var(--oc-teal)' : 'var(--oc-ink-muted)' }}>{statusText}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 relative shrink-0">
          <button className="oc-btn-ghost p-2 rounded-full" onClick={() => setSearchOpen((v) => !v)}>
            <Search size={18} />
          </button>
          <button className="oc-btn-ghost p-2 rounded-full" onClick={() => setMenuOpen((v) => !v)}>
            <MoreVertical size={18} />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 w-52 rounded-xl shadow-lg z-30 p-1" style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)' }}>
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" onClick={() => updateSettings({ mute: !detail.settings.isMuted })}>
                {detail.settings.isMuted ? <Bell size={15} /> : <BellOff size={15} />} {detail.settings.isMuted ? 'Unmute' : 'Mute'}
              </button>
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" onClick={() => updateSettings({ pinChat: !detail.settings.isPinned })}>
                <Pin size={15} /> {detail.settings.isPinned ? 'Unpin chat' : 'Pin chat'}
              </button>
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" onClick={() => updateSettings({ archive: !detail.settings.isArchived })}>
                {detail.settings.isArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />} {detail.settings.isArchived ? 'Unarchive' : 'Archive'}
              </button>
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" onClick={() => updateSettings({ markUnread: true })}>
                Mark as unread
              </button>
              {detail.type === 'direct' && detail.otherUser && (
                <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" style={{ color: 'var(--oc-danger)' }} onClick={blockFromMessenger}>
                  <Ban size={15} /> Block {detail.otherUser.displayName || detail.otherUser.username}
                </button>
              )}
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" style={{ color: 'var(--oc-danger)' }} onClick={deleteConversation}>
                <Trash2 size={15} /> Delete conversation
              </button>
            </div>
          )}
        </div>
      </div>

      {detail.pinnedMessages.length > 0 && (
        <div className="px-4 py-2 flex items-center gap-2 text-xs overflow-x-auto shrink-0" style={{ borderBottom: '1px solid var(--oc-line)', background: 'var(--oc-paper)' }}>
          <Pin size={12} className="shrink-0" />
          {detail.pinnedMessages.map((p) => (
            <span key={p.id} className="truncate max-w-[200px] oc-muted">{p.body || `a ${p.message_type}`}</span>
          ))}
        </div>
      )}

      {searchOpen && (
        <div className="px-4 py-2 shrink-0" style={{ borderBottom: '1px solid var(--oc-line)' }}>
          <div className="flex items-center gap-2">
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => runSearch(e.target.value)}
              placeholder="Search in this chat"
              className="oc-input flex-1 py-1.5 text-sm"
            />
            <button onClick={() => { setSearchOpen(false); setSearchResults([]); setSearchQuery(''); }}><X size={16} /></button>
          </div>
          {searchQuery && (
            <div className="mt-2 max-h-40 overflow-y-auto space-y-1">
              {searchResults.map((r) => (
                <div key={r.id} className="text-xs oc-muted truncate">{r.body || `a ${r.type}`}</div>
              ))}
              {searchResults.length === 0 && <p className="text-xs oc-muted">No matches.</p>}
            </div>
          )}
        </div>
      )}

      <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 min-h-0">
        {loadingOlder && (
          <div className="flex justify-center py-2"><div className="oc-skeleton w-5 h-5 rounded-full" /></div>
        )}
        {!hasMore && messages.length > 0 && (
          <p className="text-center text-[11px] oc-muted mb-3">You're all caught up - this is the start of your conversation.</p>
        )}
        {messages.map((m, i) => {
          const label = dateSeparatorLabel(m.createdAt);
          const showSeparator = label !== lastDateLabel;
          lastDateLabel = label;
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const isFirstInGroup = showSeparator || !prev || prev.senderId !== m.senderId;
          const isLastInGroup = !next || next.senderId !== m.senderId || dateSeparatorLabel(next.createdAt) !== label;
          return (
            <React.Fragment key={m.id}>
              {showSeparator && (
                <div className="flex justify-center my-3">
                  <span className="text-[11px] oc-muted px-3 py-1 rounded-full" style={{ background: 'var(--oc-paper)', border: '1px solid var(--oc-line)' }}>
                    {label}
                  </span>
                </div>
              )}
              {/* New sender / new burst gets breathing room above it;
                  consecutive messages from the same sender sit close
                  together, Instagram-style. */}
              <div className={isFirstInGroup && !showSeparator ? 'mt-2.5' : undefined}>
                <MessageBubble
                  message={m}
                  avatarUrl={avatar}
                  showAvatar={isLastInGroup}
                  onReply={setReplyTo}
                  onForward={setForwardMessage}
                  onEdit={(msg) => { setEditMessage(msg); setEditText(msg.body || ''); }}
                  onDelete={handleDelete}
                  onPin={handlePin}
                  onReact={handleReact}
                  onOpenViewOnce={handleOpenViewOnce}
                />
              </div>
            </React.Fragment>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <MessageComposer
        conversationId={conversationId}
        replyTo={replyTo}
        onClearReply={() => setReplyTo(null)}
        onSent={(m) => {
          isNearBottomRef.current = true;
          setMessages((prev) => [...prev, m]);
        }}
        onTyping={onTyping}
      />

      {forwardMessage && (
        <ForwardModal
          message={forwardMessage}
          onClose={() => setForwardMessage(null)}
          onForwarded={() => setForwardMessage(null)}
        />
      )}

      {editMessage && (
        <div className="fixed inset-0 flex items-center justify-center z-50 px-4" style={{ background: 'rgba(0,0,0,0.4)' }}>
          <form onSubmit={handleEditSubmit} className="oc-card w-full max-w-sm p-4">
            <p className="font-semibold text-sm mb-2" style={{ color: 'var(--oc-ink)' }}>Edit message</p>
            <textarea value={editText} onChange={(e) => setEditText(e.target.value)} className="oc-input w-full p-2 text-sm mb-3" rows={3} />
            <div className="flex gap-2 justify-end">
              <button type="button" className="oc-btn-ghost px-3 py-1.5 text-sm" onClick={() => setEditMessage(null)}>Cancel</button>
              <button type="submit" className="oc-btn-primary px-3 py-1.5 text-sm">Save</button>
            </div>
          </form>
        </div>
      )}

      {viewOnceMedia && (
        <div
          className="fixed inset-0 flex items-center justify-center z-50"
          style={{ background: 'rgba(0,0,0,0.85)' }}
          onClick={() => setViewOnceMedia(null)}
        >
          {viewOnceMedia.type === 'video' ? (
            <video src={viewOnceMedia.url} controls autoPlay className="max-w-[90vw] max-h-[85vh]" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={viewOnceMedia.url} alt="" className="max-w-[90vw] max-h-[85vh] object-contain" />
          )}
        </div>
      )}
    </div>
  );
}
