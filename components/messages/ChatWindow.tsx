'use client';

import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Pin, Info, MoreVertical, Eye, EyeOff, Ban, Users, Settings } from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';
import { dateSeparatorLabel } from '@/lib/chatTime';
import { useActiveStatus, useActiveStatusPolling } from '@/lib/activeStatus';
import { useAuth } from '@/hooks/useAuth';
import { notifyConversationsChanged } from '@/lib/chatEvents';
import { MessageBubble, type ChatMessage } from './MessageBubble';
import { MessageComposer } from './MessageComposer';
import { ForwardModal } from './ForwardModal';
import { ChatDetailsPanel, CHAT_THEMES } from './ChatDetailsPanel';

interface ConversationDetail {
  id: string;
  type: 'direct' | 'group';
  title: string | null;
  avatarUrl: string | null;
  otherUser: { id: number; username: string; displayName: string; avatarUrl: string | null; lastActiveAt: string | null } | null;
  settings: { isMuted: boolean; mutedUntil?: string | null; isArchived: boolean; isPinned: boolean };
  // Nicknames are shared/visible to both participants now - either person
  // can set either one.
  nickname: string | null;
  myNickname: string | null;
  otherNickname: string | null;
  chatTheme: string | null;
  chatThemeType: 'color' | 'scenery' | 'custom';
  chatBackgroundUrl: string | null;
  pinnedMessages: { id: number; body: string | null; message_type: string }[];
}

const PAGE_SIZE = 15;
const MESSAGE_POLL_MS = 1200;
const TYPING_POLL_MS = 900;
const TYPING_PING_THROTTLE_MS = 1200;

// Module-level, so it survives switching between chats (and back) without
// re-fetching from scratch every time - a conversation you already opened
// this session shows its last-known messages instantly while the network
// call revalidates quietly in the background, instead of flashing a blank
// skeleton on every click.
const messagesCache = new Map<string, ChatMessage[]>();
const detailCache = new Map<string, ConversationDetail>();

// Sorts by actual send time first, id only as a tiebreaker. Real message
// ids are small sequential DB autoincrement values, but a locally-created
// pending message is keyed with a large negative temp id (see
// MessageComposer's nextTempId) so it never collides with a real one -
// sorting by plain numeric id would then shove every pending message to
// the *front* of the list instead of the end where it was just sent.
// Sorting by timestamp keeps it exactly where a just-sent message belongs.
function byTimeThenId(a: ChatMessage, b: ChatMessage) {
  const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  return diff !== 0 ? diff : a.id - b.id;
}

export function ChatWindow({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const { user: me } = useAuth();
  const [detail, setDetail] = useState<ConversationDetail | null>(() => detailCache.get(conversationId) || null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => messagesCache.get(conversationId) || []);
  const [loading, setLoading] = useState(() => !messagesCache.has(conversationId));
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [forwardMessage, setForwardMessage] = useState<ChatMessage | null>(null);
  const [editMessage, setEditMessage] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Header "..." menu (parallel/opposite the Info button): quick active-status
  // toggle (reuses the same active_status_privacy column + PUT /api/users/:id
  // that ProfileEditModal's full Privacy > Active Status control writes to),
  // plus block/unblock for this chat and a "Blocked accounts" sub-panel
  // (reuses GET /api/blocks and POST|DELETE /api/users/:id/block, same as
  // Settings > Blocked Users).
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<'root' | 'blocked'>('root');
  const [menuLoaded, setMenuLoaded] = useState(false);
  const [menuBusy, setMenuBusy] = useState(false);
  const [myActiveStatusPrivacy, setMyActiveStatusPrivacy] = useState<string | null>(null);
  const [otherBlockScope, setOtherBlockScope] = useState<'full' | 'message' | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<
    { id: number; username: string; display_name: string; avatar_url: string | null; scope: 'full' | 'message' }[] | null
  >(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [typingUsers, setTypingUsers] = useState<{ userId: number; displayName: string }[]>([]);
  const [viewOnceMedia, setViewOnceMedia] = useState<{ url: string; type: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTypingPing = useRef(0);
  const isNearBottomRef = useRef(true);
  const oldestIdRef = useRef<number | null>(null);
  const rafCleanupRef = useRef<number | null>(null);
  // Counts sends made from this window that are still waiting on the
  // server. See loadLatest below for why this matters.
  const pendingSendsRef = useRef(0);
  // Hidden until the chat is confirmed scrolled to the latest message, so
  // the user never sees a half-scrolled "middle of the thread" frame.
  const [viewReady, setViewReady] = useState(false);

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
        for (const m of latest) {
          // A send made from this window is already on screen as a pending
          // bubble and will be swapped in directly by the composer's own
          // reconcile call, which is always the more authoritative (and
          // usually faster) path for a message *we* just sent. Without
          // this guard, a poll landing in the small window before that
          // reconcile fires would insert the same message a second time -
          // it briefly renders twice, then "corrects" once reconcile
          // catches up and removes the now-redundant pending bubble. This
          // only skips messages the poll hasn't seen before (byId.has
          // check), so it never blocks legitimate updates - read
          // receipts, reactions, edits - to messages already in the list.
          if (m.isMine && pendingSendsRef.current > 0 && !byId.has(m.id)) continue;
          byId.set(m.id, m);
        }
        return Array.from(byId.values()).sort(byTimeThenId);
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
            return Array.from(byId.values()).sort(byTimeThenId);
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

  // Fetches who's currently typing. Pulled out of the interval below so it
  // can also be called immediately on conversation switch and right after
  // sending a message, instead of only ever firing on the next scheduled
  // tick (up to TYPING_POLL_MS late, which read as sluggish).
  const loadTyping = useCallback(async () => {
    const { res } = await chatFetch(`/api/conversations/${conversationId}/typing`);
    if (res.ok) setTypingUsers(await res.json());
  }, [conversationId]);

  useEffect(() => {
    const cachedMessages = messagesCache.get(conversationId);
    setDetail(detailCache.get(conversationId) || null);
    setMessages(cachedMessages || []);
    setLoading(!cachedMessages);
    oldestIdRef.current = cachedMessages?.[0]?.id ?? null;
    setHasMore(true);
    // A stale "X is typing…" from the previous thread must never bleed
    // into a freshly opened one, even for the instant before the first
    // typing fetch resolves.
    setTypingUsers([]);
    pendingSendsRef.current = 0;
    loadDetail();
    loadLatest();
    loadTyping();
    const poll = setInterval(loadLatest, MESSAGE_POLL_MS);
    const typingPoll = setInterval(loadTyping, TYPING_POLL_MS);
    return () => {
      clearInterval(poll);
      clearInterval(typingPoll);
    };
  }, [conversationId, loadDetail, loadLatest, loadTyping]);

  // The header's "Active now" / "Active 5m ago" line and its green dot
  // used to only refresh when loadDetail() happened to be called from an
  // unrelated action (pin, settings change, conversation switch) - so it
  // could sit stale for minutes. Riding the same shared polling clock the
  // rest of the app already uses (active status, notes, badge counts)
  // keeps it live in lockstep with everywhere else, at no extra cost.
  useActiveStatusPolling(loadDetail);

  // Instantly snaps the scroll container to the very bottom - a direct
  // scrollTop assignment, not scrollIntoView, so there's no smooth-scroll
  // animation and no chance of an ancestor element getting scrolled
  // instead. This is what makes opening a chat land exactly on the latest
  // message, never somewhere in the middle.
  const snapToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  // Tracks which conversation has already had its "land on the latest
  // message" dance completed, so re-renders of the same conversation
  // don't redo it (and don't re-trigger the reveal fade).
  const revealedForRef = useRef<string | null>(null);

  // The instant a different conversation is opened, mark it unrevealed and
  // force "near bottom" back on - cached messages can already be the same
  // length as what loadLatest just re-fetched (no length change to key
  // off), yet this is a whole different chat that should still open
  // scrolled to its latest message rather than wherever the previous
  // chat's scroll position happened to be.
  useLayoutEffect(() => {
    if (revealedForRef.current !== conversationId) {
      isNearBottomRef.current = true;
      setViewReady(false);
    }
  }, [conversationId]);

  // Runs before paint, so messages never visibly appear scrolled to the
  // wrong spot first and then jump - the container is kept hidden (see
  // viewReady below) until this confirms the bottom position, including a
  // couple of follow-up snaps across frames to absorb layout shifts from
  // images that finish loading late (header avatar, pinned-message bar).
  useLayoutEffect(() => {
    if (loading) return;
    if (isNearBottomRef.current) snapToBottom();
    if (revealedForRef.current === conversationId) return;
    const raf1 = requestAnimationFrame(() => {
      snapToBottom();
      const raf2 = requestAnimationFrame(() => {
        snapToBottom();
        revealedForRef.current = conversationId;
        setViewReady(true);
      });
      rafCleanupRef.current = raf2;
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (rafCleanupRef.current) cancelAnimationFrame(rafCleanupRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, messages, loading]);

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

  // Adds a message to the thread the instant it's submitted - before the
  // network request has even resolved - so sending feels immediate. The
  // composer builds the optimistic bubble (it knows the payload); this
  // just puts it on screen and pins the scroll to it.
  const handleOptimisticAdd = useCallback((m: ChatMessage) => {
    isNearBottomRef.current = true;
    pendingSendsRef.current += 1;
    setMessages((prev) => [...prev, m]);
  }, []);

  // Swaps the optimistic bubble for the server-confirmed one once the
  // request resolves (same clientId, so React reuses the same DOM node -
  // no remount, no re-played entrance animation, no "blink"). A null
  // finalMessage means the send failed, so the bubble is marked failed
  // instead of just disappearing.
  const handleReconcile = useCallback((clientId: string, finalMessage: ChatMessage | null) => {
    // Always decrement, even if this send's conversation was switched away
    // from before it resolved (in which case there's no matching clientId
    // left to update below) - otherwise the counter could get stuck above
    // zero and permanently suppress the poll-merge fast-path for every
    // conversation from then on.
    pendingSendsRef.current = Math.max(0, pendingSendsRef.current - 1);
    setMessages((prev) =>
      prev.map((msg) =>
        msg.clientId === clientId
          ? finalMessage
            ? { ...finalMessage, clientId }
            : { ...msg, pending: false, failed: true }
          : msg
      )
    );
    // Let the sidebar know its last-message preview is now stale, instead
    // of it sitting behind by up to a full poll cycle.
    if (finalMessage) notifyConversationsChanged();
  }, []);

  const handleDismissFailed = useCallback((m: ChatMessage) => {
    setMessages((prev) => prev.filter((msg) => msg.clientId !== m.clientId));
  }, []);

  const handleOpenViewOnce = async (m: ChatMessage) => {
    const { res } = await chatFetch(`/api/messages/${m.id}/view`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setViewOnceMedia({ url: data.imageUrl || data.mediaUrl, type: data.type });
      loadLatest();
    }
  };

  const updateSettings = async (patch: Record<string, boolean | number | string>) => {
    await chatFetch(`/api/conversations/${conversationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    loadDetail();
  };

  const deleteConversation = async () => {
    if (!confirm('Delete this conversation? It will only be removed for you.')) return;
    await chatFetch(`/api/conversations/${conversationId}`, { method: 'DELETE' });
    setMessages([]);
    setDetailsOpen(false);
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
    setDetailsOpen(false);
    router.push('/messages');
  };

  const { online, label: activeLabel } = useActiveStatus(detail?.otherUser?.lastActiveAt);

  // Close the "..." menu on an outside click, same pattern as other popovers.
  useEffect(() => {
    if (!menuOpen) return;
    function onDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const loadMenuData = useCallback(async () => {
    if (!me) return;
    try {
      const [meRes, blocksRes] = await Promise.all([
        fetch(`/api/users/${me.username}`),
        fetch('/api/blocks'),
      ]);
      const meData = meRes.ok ? await meRes.json() : null;
      const blocks = blocksRes.ok ? await blocksRes.json() : [];
      setMyActiveStatusPrivacy(meData?.active_status_privacy || 'friends');
      setBlockedUsers(blocks);
      const otherId = detail?.otherUser?.id;
      const mine = otherId != null ? blocks.find((b: any) => b.id === otherId) : null;
      setOtherBlockScope(mine ? mine.scope : null);
    } catch {
      setMyActiveStatusPrivacy((v) => v ?? 'friends');
      setBlockedUsers((v) => v ?? []);
    } finally {
      setMenuLoaded(true);
    }
  }, [me, detail]);

  async function toggleActiveStatus() {
    if (!me || menuBusy) return;
    setMenuBusy(true);
    const next = myActiveStatusPrivacy === 'off' ? 'friends' : 'off';
    try {
      const res = await fetch(`/api/users/${me.username}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: { active_status_privacy: next } }),
      });
      if (res.ok) setMyActiveStatusPrivacy(next);
    } finally {
      setMenuBusy(false);
    }
  }

  async function toggleBlockOther() {
    const other = detail?.otherUser;
    if (!other || menuBusy) return;
    setMenuBusy(true);
    try {
      if (otherBlockScope) {
        const res = await fetch(`/api/users/${other.id}/block`, { method: 'DELETE' });
        if (res.ok) {
          setOtherBlockScope(null);
          setBlockedUsers((prev) => (prev ? prev.filter((u) => u.id !== other.id) : prev));
        }
      } else {
        const res = await fetch(`/api/users/${other.id}/block`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scope: 'message' }),
        });
        if (res.ok) {
          setOtherBlockScope('message');
          setBlockedUsers((prev) => [
            ...(prev || []).filter((u) => u.id !== other.id),
            { id: other.id, username: other.username, display_name: other.displayName, avatar_url: other.avatarUrl, scope: 'message' },
          ]);
        }
      }
    } finally {
      setMenuBusy(false);
    }
  }

  async function unblockFromList(id: number) {
    if (menuBusy) return;
    setMenuBusy(true);
    try {
      const res = await fetch(`/api/users/${id}/block`, { method: 'DELETE' });
      if (res.ok) {
        setBlockedUsers((prev) => (prev ? prev.filter((u) => u.id !== id) : prev));
        if (detail?.otherUser?.id === id) setOtherBlockScope(null);
      }
    } finally {
      setMenuBusy(false);
    }
  }

  if (loading || !detail) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="oc-skeleton w-8 h-8 rounded-full" />
      </div>
    );
  }

  const title = detail.otherNickname || (detail.type === 'direct' ? detail.otherUser?.displayName || detail.otherUser?.username : detail.title);
  const avatar = (detail.type === 'direct' ? detail.otherUser?.avatarUrl : detail.avatarUrl) || '/placeholder-user.svg';
  const activeTheme = detail.chatThemeType === 'color' && detail.chatTheme ? CHAT_THEMES.find((t) => t.id === detail.chatTheme) : null;
  const backgroundUrl = detail.chatThemeType !== 'color' ? detail.chatBackgroundUrl : null;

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
    <div className="flex-1 flex h-full min-h-0 min-w-0 overflow-hidden">
      <div
        className="flex-1 flex flex-col h-full min-h-0 min-w-0"
        style={activeTheme ? ({ '--oc-chat-mine': activeTheme.mine } as React.CSSProperties) : undefined}
      >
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
            {(typingUsers.length > 0 || activeLabel) && (
              <p className="text-xs truncate" style={{ color: online && !typingUsers.length ? 'var(--oc-teal)' : 'var(--oc-ink-muted)' }}>{statusText}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 relative shrink-0">
          <div className="relative" ref={menuRef}>
            <button
              className="oc-btn-ghost p-2 rounded-full"
              onClick={() => {
                const next = !menuOpen;
                setMenuOpen(next);
                setMenuView('root');
                if (next && !menuLoaded) loadMenuData();
              }}
              title="More options"
              style={{ color: menuOpen ? 'var(--oc-violet)' : undefined }}
            >
              <MoreVertical size={20} />
            </button>

            {menuOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-72 rounded-xl shadow-lg z-30 p-2"
                style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)' }}
              >
                {menuView === 'root' ? (
                  <>
                    <div className="px-2 py-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--oc-ink-muted)' }}>
                      Active status
                    </div>
                    <button
                      type="button"
                      disabled={menuBusy}
                      onClick={toggleActiveStatus}
                      className="w-full flex items-center gap-2 px-2 py-2 rounded-lg text-sm text-left oc-btn-ghost disabled:opacity-50"
                    >
                      {myActiveStatusPrivacy === 'off' ? <Eye size={16} /> : <EyeOff size={16} />}
                      {myActiveStatusPrivacy === null
                        ? 'Loading…'
                        : myActiveStatusPrivacy === 'off'
                        ? 'Turn on active status'
                        : 'Turn off active status'}
                    </button>
                    <Link
                      href={me ? `/profile/${me.username}` : '/settings'}
                      className="w-full flex items-center gap-2 px-2 py-2 rounded-lg text-sm oc-btn-ghost"
                      onClick={() => setMenuOpen(false)}
                    >
                      <Settings size={16} /> Customize active status…
                    </Link>

                    <div className="my-2" style={{ borderTop: '1px solid var(--oc-line)' }} />

                    <div className="px-2 py-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--oc-ink-muted)' }}>
                      Messages
                    </div>
                    {detail.type === 'direct' && detail.otherUser && (
                      <button
                        type="button"
                        disabled={menuBusy}
                        onClick={toggleBlockOther}
                        className="w-full flex items-center gap-2 px-2 py-2 rounded-lg text-sm text-left oc-btn-ghost disabled:opacity-50"
                        style={{ color: otherBlockScope ? undefined : '#dc2626' }}
                      >
                        <Ban size={16} />
                        {otherBlockScope === 'full'
                          ? `Unblock ${title} (blocked from profile)`
                          : otherBlockScope === 'message'
                          ? `Unblock ${title}`
                          : `Block ${title} from messages`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMenuView('blocked')}
                      className="w-full flex items-center gap-2 px-2 py-2 rounded-lg text-sm text-left oc-btn-ghost"
                    >
                      <Users size={16} /> Blocked accounts{blockedUsers ? ` (${blockedUsers.length})` : ''}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setMenuView('root')}
                      className="flex items-center gap-1 px-2 py-1.5 text-xs mb-1"
                      style={{ color: 'var(--oc-ink-muted)' }}
                    >
                      <ArrowLeft size={14} /> Back
                    </button>
                    <div className="max-h-64 overflow-y-auto">
                      {blockedUsers === null ? (
                        <p className="px-2 py-2 text-sm" style={{ color: 'var(--oc-ink-muted)' }}>Loading…</p>
                      ) : blockedUsers.length === 0 ? (
                        <p className="px-2 py-2 text-sm" style={{ color: 'var(--oc-ink-muted)' }}>No blocked accounts.</p>
                      ) : (
                        blockedUsers.map((u) => (
                          <div key={u.id} className="flex items-center gap-2 px-2 py-2 rounded-lg">
                            <div className="relative w-8 h-8 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
                              <Image src={u.avatar_url || '/placeholder-user.svg'} alt="" fill className="object-cover" unoptimized />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium truncate">{u.display_name}</p>
                              <p className="text-xs truncate" style={{ color: 'var(--oc-ink-muted)' }}>
                                {u.scope === 'full' ? 'Blocked from profile' : 'Blocked from messages'}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={menuBusy}
                              onClick={() => unblockFromList(u.id)}
                              className="oc-btn-ghost text-xs px-2 py-1 rounded-full shrink-0 disabled:opacity-50"
                            >
                              Unblock
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            className="oc-btn-ghost p-2 rounded-full"
            onClick={() => setDetailsOpen((v) => !v)}
            title="Chat details"
            style={{ color: detailsOpen ? 'var(--oc-violet)' : undefined }}
          >
            <Info size={20} />
          </button>
        </div>
      </div>

      {/* Non-scrolling wrapper around the pinned bar + message list, so the
          scenery/custom picture (positioned absolute against THIS box)
          stays put while only the messages inside scroll over it - fixes
          the picture being pinned to the top of the scrollable content
          and scrolling away with it. */}
      <div className="flex-1 flex flex-col min-h-0 relative">
        {backgroundUrl && (
          // key'd on the url so switching pictures (or conversations)
          // never shows the previous one for a frame. A very light scrim
          // keeps text/timestamps readable without hiding the picture.
          <div
            key={backgroundUrl}
            className="absolute inset-0 bg-cover bg-center pointer-events-none"
            style={{ backgroundImage: `url(${backgroundUrl})` }}
          >
            <div className="absolute inset-0" style={{ background: 'var(--oc-paper-raised)', opacity: 0.18 }} />
          </div>
        )}

        {detail.pinnedMessages.length > 0 && (
          <div className="px-4 py-2 flex items-center gap-2 text-xs overflow-x-auto shrink-0 relative" style={{ borderBottom: '1px solid var(--oc-line)', background: backgroundUrl ? 'transparent' : 'var(--oc-paper)' }}>
            <Pin size={12} className="shrink-0" />
            {detail.pinnedMessages.map((p) => (
              <span key={p.id} className="truncate max-w-[200px] oc-muted">{p.body || `a ${p.message_type}`}</span>
            ))}
          </div>
        )}

        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 min-h-0 relative"
          style={{ opacity: viewReady ? 1 : 0, transition: viewReady ? 'opacity 100ms ease' : 'none' }}
        >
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
            <React.Fragment key={m.clientId || m.id}>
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
                  onDismissFailed={handleDismissFailed}
                />
              </div>
            </React.Fragment>
          );
        })}
        <div ref={bottomRef} />
        </div>
      </div>

      <MessageComposer
        conversationId={conversationId}
        currentUserId={me?.id ?? 0}
        replyTo={replyTo}
        onClearReply={() => setReplyTo(null)}
        onOptimisticAdd={handleOptimisticAdd}
        onReconcile={handleReconcile}
        onTyping={onTyping}
      />
      </div>

      {detailsOpen && (
        <ChatDetailsPanel
          conversationId={conversationId}
          detail={detail}
          onClose={() => setDetailsOpen(false)}
          onUpdateSettings={updateSettings}
          onBlock={blockFromMessenger}
          onDeleteConversation={deleteConversation}
          onThemeChange={(patch) => {
            setDetail((d) => (d ? { ...d, ...patch } : d));
            // Theme is shared now - the change just posted a system notice
            // into the thread for both sides, so pull it in right away.
            loadLatest();
            notifyConversationsChanged();
          }}
          onNicknameChange={(target, nickname) => {
            setDetail((d) => {
              if (!d) return d;
              if (target === 'me') return { ...d, myNickname: nickname };
              return { ...d, otherNickname: nickname, nickname };
            });
            // The nickname change just posted a system notice into the
            // thread server-side - pull it in right away instead of
            // waiting for the next poll tick, and let the sidebar refresh
            // its preview/title too.
            loadLatest();
            notifyConversationsChanged();
          }}
        />
      )}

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