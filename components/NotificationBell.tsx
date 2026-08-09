'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell, UserPlus, UserCheck, Users, Heart, MessageCircle, AtSign, Image as ImageIcon, Loader2, Check,
} from 'lucide-react';
import { useActiveStatusPolling } from '@/lib/activeStatus';
import { useSWRLite } from '@/hooks/useSWRLite';

export interface NotificationRow {
  id: number;
  actor_id: number;
  type: 'follow' | 'reaction' | 'comment' | 'mention' | 'friend_request' | 'friend_accept' | 'message_mention' | 'story' | 'family_request' | 'family_accept';
  is_read: number;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export const NOTIFICATION_TYPE_META: Record<NotificationRow['type'], { verb: string; Icon: any; color: string }> = {
  friend_request: { verb: 'sent you a friend request', Icon: UserPlus, color: 'var(--oc-violet)' },
  friend_accept: { verb: 'accepted your friend request', Icon: UserCheck, color: 'var(--oc-violet)' },
  follow: { verb: 'started following you', Icon: Users, color: 'var(--oc-violet)' },
  reaction: { verb: 'reacted to your post', Icon: Heart, color: '#e0245e' },
  comment: { verb: 'commented on your post', Icon: MessageCircle, color: 'var(--oc-violet)' },
  mention: { verb: 'mentioned you', Icon: AtSign, color: 'var(--oc-violet)' },
  message_mention: { verb: 'mentioned you in a message', Icon: AtSign, color: 'var(--oc-violet)' },
  story: { verb: 'shared a new story', Icon: ImageIcon, color: 'var(--oc-violet)' },
  family_request: { verb: 'added you as a family member', Icon: Users, color: 'var(--oc-violet)' },
  family_accept: { verb: 'confirmed your family connection', Icon: UserCheck, color: 'var(--oc-violet)' },
};

export function notificationHref(n: NotificationRow): string {
  switch (n.type) {
    case 'friend_request':
      return '/friends';
    case 'friend_accept':
    case 'follow':
    case 'story':
    case 'family_request':
    case 'family_accept':
      return `/profile/${n.username}`;
    case 'message_mention':
      return '/messages';
    default:
      return '/feed';
  }
}

export function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

// Session lives in an httpOnly cookie, bridged to an Authorization header by
// middleware.ts - don't read a stale localStorage token, nothing writes it.
function authHeaders(): Record<string, string> {
  return {};
}

interface NotificationBellProps {
  /** Highlight the icon as active, e.g. when pathname === '/notifications'. */
  active?: boolean;
  /** Fires whenever the unread count changes, so the parent Header can reuse it (mobile menu label, aria text, etc.) without a second fetch. */
  onUnreadChange?: (count: number) => void;
  /** 'header' (default) drops the panel down and extends left, for a
   *  top-right trigger. 'rail' pops it rightward from a left-edge trigger. */
  placement?: 'header' | 'rail';
  /** Current logged-in user's id - needed to resolve /api/users/:id/family
   *  when responding to a family_request straight from the dropdown. */
  userId?: number;
  /** Facebook-style always-filled circular button (fixed 40x40, grey
   *  background even when idle) instead of the default icon-only button
   *  that only shows its background on hover/open. */
  filled?: boolean;
}

/**
 * Bell icon + live badge + Facebook-style dropdown preview of the latest
 * notifications. Data comes from the same shared polling clock that drives
 * the "active now" system (lib/activeStatus.ts) - one 5s tick keeps this,
 * friend online-dots, and badge counts all in sync, dynamically, with no
 * websocket required.
 */
export function NotificationBell({ active, onUnreadChange, placement = 'header', userId, filled }: NotificationBellProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [familyResolved, setFamilyResolved] = useState<Record<number, 'accepted' | 'declined'>>({});
  const [familyResponding, setFamilyResponding] = useState<number | null>(null);

  const fetchLatest = useCallback(async (): Promise<NotificationRow[]> => {
    const res = await fetch('/api/notifications?limit=8', { headers: authHeaders() });
    if (!res.ok) throw new Error('Failed to load notifications');
    return res.json();
  }, []);

  const { data, mutate, refresh } = useSWRLite<NotificationRow[]>('notifications:bell:8', fetchLatest, {
    ttlMs: 4000,
  });
  const items = data || [];
  const unreadCount = items.filter((n) => !n.is_read).length;

  // Join the shared active-status polling clock instead of a bespoke
  // setInterval - fires immediately, then every ACTIVE_STATUS_POLL_MS while
  // the tab is visible, and again the instant it regains focus.
  useActiveStatusPolling(refresh);

  const lastReportedRef = useRef<number>(-1);
  useEffect(() => {
    if (lastReportedRef.current === unreadCount) return;
    lastReportedRef.current = unreadCount;
    onUnreadChange?.(unreadCount);
  }, [unreadCount, onUnreadChange]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const markRead = useCallback(
    (id: number) => {
      mutate((prev) => (prev || []).map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ notificationId: id }),
      }).catch(() => {});
    },
    [mutate]
  );

  const markAllRead = useCallback(async () => {
    mutate((prev) => (prev || []).map((n) => ({ ...n, is_read: 1 })));
    try {
      await fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ markAll: true }),
      });
    } catch {
      refresh();
    }
  }, [mutate, refresh]);

  const openNotification = (n: NotificationRow) => {
    setOpen(false);
    if (!n.is_read) markRead(n.id);
    router.push(notificationHref(n));
  };

  const respondFamily = async (n: NotificationRow, action: 'accept' | 'reject') => {
    if (!userId) return;
    setFamilyResponding(n.id);
    try {
      const res = await fetch(`/api/users/${userId}/family`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ requesterId: n.actor_id, action }),
      });
      if (!res.ok) throw new Error();
      setFamilyResolved((prev) => ({ ...prev, [n.id]: action === 'accept' ? 'accepted' : 'declined' }));
      if (!n.is_read) markRead(n.id);
    } catch {
      // best-effort - buttons stay so the person can retry
    } finally {
      setFamilyResponding(null);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
        className={
          filled
            ? 'relative hidden sm:flex items-center justify-center w-10 h-10 rounded-full transition-colors shrink-0'
            : 'relative hidden sm:inline-flex p-2.5 rounded-full transition-colors'
        }
        style={{
          color: active || open ? 'var(--oc-violet)' : 'var(--oc-ink)',
          background: filled ? 'var(--oc-line)' : open ? 'var(--oc-line)' : 'transparent',
        }}
        onMouseEnter={(e) => {
          if (open) return;
          e.currentTarget.style.background = filled ? 'var(--oc-ink-muted)' : 'var(--oc-line)';
        }}
        onMouseLeave={(e) => {
          if (open) return;
          e.currentTarget.style.background = filled ? 'var(--oc-line)' : 'transparent';
        }}
      >
        <Bell size={filled ? 20 : 22} strokeWidth={1.8} />
        {unreadCount > 0 && (
          <span className="oc-badge absolute -top-0.5 -right-0.5">{Math.min(99, unreadCount)}</span>
        )}
      </button>

      {open && (
        <div
          className={`absolute w-96 max-w-[92vw] oc-card p-2 z-50 shadow-lg ${placement === 'rail' ? 'left-full ml-2 top-0' : 'right-0 top-full mt-2'}`}
          role="menu"
        >
          <div className="flex items-center justify-between px-2 py-1.5">
            <span className="font-display font-semibold text-base" style={{ color: 'var(--oc-ink)' }}>
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-medium"
                style={{ color: 'var(--oc-violet)' }}
              >
                Mark all as read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {!data ? (
              <Loader2 className="w-5 h-5 animate-spin mx-auto my-8" style={{ color: 'var(--oc-violet)' }} />
            ) : items.length === 0 ? (
              <p className="oc-muted text-sm text-center py-8">You're all caught up.</p>
            ) : (
              items.map((n) => {
                const meta = NOTIFICATION_TYPE_META[n.type] || NOTIFICATION_TYPE_META.mention;
                const Icon = meta.Icon;
                const isFamilyRequest = n.type === 'family_request';
                const resolved = familyResolved[n.id];
                return (
                  <div
                    key={n.id}
                    className="w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left hover:bg-black/5 transition-colors"
                    style={{ background: n.is_read ? undefined : 'var(--oc-line)' }}
                  >
                    <button type="button" onClick={() => openNotification(n)} className="shrink-0">
                      <div
                        className="w-10 h-10 rounded-full overflow-hidden relative"
                        style={{ background: 'var(--oc-line)' }}
                      >
                        <img src={n.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                        <span
                          className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center border-2"
                          style={{ background: 'var(--oc-paper-raised)', borderColor: 'var(--oc-paper-raised)', color: meta.color }}
                        >
                          <Icon size={11} />
                        </span>
                      </div>
                    </button>

                    <button type="button" onClick={() => openNotification(n)} className="min-w-0 flex-1 text-left">
                      <p className="text-sm leading-snug" style={{ color: 'var(--oc-ink)' }}>
                        <span className="font-semibold">{n.display_name}</span> {meta.verb}
                      </p>
                      <p className="text-xs oc-muted mt-0.5">{timeAgo(n.created_at)}</p>
                    </button>

                    {isFamilyRequest && (
                      resolved ? (
                        <span className="text-xs shrink-0 oc-muted">{resolved === 'accepted' ? 'Confirmed' : 'Declined'}</span>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => respondFamily(n, 'accept')}
                            disabled={familyResponding === n.id}
                            className="oc-btn-primary px-2.5 py-1 text-xs flex items-center gap-1 disabled:opacity-60"
                          >
                            <Check size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => respondFamily(n, 'reject')}
                            disabled={familyResponding === n.id}
                            className="oc-btn-ghost px-2.5 py-1 text-xs disabled:opacity-60"
                          >
                            ✕
                          </button>
                        </div>
                      )
                    )}

                    {!n.is_read && !isFamilyRequest && (
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--oc-violet)' }} aria-hidden="true" />
                    )}
                  </div>
                );
              })
            )}
          </div>

          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="block text-center text-sm font-medium py-2 mt-1 rounded-lg hover:bg-black/5"
            style={{ color: 'var(--oc-violet)' }}
          >
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}