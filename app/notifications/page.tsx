'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { useActiveStatusPolling } from '@/lib/activeStatus';
import { X, Check } from 'lucide-react';
import { NotificationsSkeleton, NotificationRowSkeleton } from '@/components/skeletons/NotificationsSkeleton';
import {
  NotificationRow, NOTIFICATION_TYPE_META, notificationHref, timeAgo,
} from '@/lib/notificationDisplay';

// Session lives in an httpOnly cookie, bridged to an Authorization header by
// middleware.ts - don't read a stale localStorage token, nothing writes it.
function authHeaders(): Record<string, string> {
  return {};
}

export default function NotificationsPage() {
  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  // Family requests are resolved inline (Accept/Decline) rather than by
  // navigating away, so we track the outcome locally per notification id
  // to swap the buttons for a status line without waiting on a full reload.
  const [familyResolved, setFamilyResolved] = useState<Record<number, 'accepted' | 'declined'>>({});
  const [familyResponding, setFamilyResponding] = useState<number | null>(null);

  const hasLoadedRef = useRef(false);

  const load = useCallback(async () => {
    // Only the very first fetch blocks the page behind a spinner; every
    // later call (from the polling clock below) refreshes the list silently
    // so live updates don't flash the UI every few seconds.
    if (!hasLoadedRef.current) setLoading(true);
    try {
      const res = await fetch('/api/notifications?limit=50', { headers: authHeaders() });
      setItems(res.ok ? await res.json() : []);
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    load();
  }, [authLoading, isAuthenticated, router, load]);

  // Same shared polling clock as the active-status system and the header's
  // notification bell, so this list (and the badges elsewhere) update on
  // their own - immediately, every 5s while visible, and on refocus.
  useActiveStatusPolling(load);

  const markRead = async (id: number) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    try {
      await fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ notificationId: id }),
      });
    } catch {
      // best-effort
    }
  };

  const markAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    try {
      await fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ markAll: true }),
      });
    } catch {
      load();
    }
  };

  const removeOne = async (id: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setItems((prev) => prev.filter((n) => n.id !== id));
    try {
      await fetch(`/api/notifications?notificationId=${id}`, { method: 'DELETE', headers: authHeaders() });
    } catch {
      load();
    }
  };

  const respondFamily = async (n: NotificationRow, action: 'accept' | 'reject', e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) return;
    setFamilyResponding(n.id);
    try {
      const res = await fetch(`/api/users/${user.id}/family`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ requesterId: n.actor_id, action }),
      });
      if (!res.ok) throw new Error();
      setFamilyResolved((prev) => ({ ...prev, [n.id]: action === 'accept' ? 'accepted' : 'declined' }));
      if (!n.is_read) markRead(n.id);
    } catch {
      // best-effort - leave the buttons in place so the person can retry
    } finally {
      setFamilyResponding(null);
    }
  };

  const unreadCount = items.filter((n) => !n.is_read).length;

  if (authLoading || !user) {
    return <NotificationsSkeleton user={user} onLogout={() => { logout(); router.push('/login'); }} />;
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />

      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-4">
          <h1 className="font-display font-bold text-2xl" style={{ color: 'var(--oc-ink)' }}>Notifications</h1>
          {unreadCount > 0 && (
            <button onClick={markAllRead} className="oc-btn-ghost px-3.5 py-1.5 text-sm">
              Mark all as read
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-2">
            <NotificationRowSkeleton />
            <NotificationRowSkeleton />
            <NotificationRowSkeleton />
            <NotificationRowSkeleton />
          </div>
        ) : items.length === 0 ? (
          <p className="oc-muted text-center py-16">You're all caught up — no notifications yet.</p>
        ) : (
          <div className="space-y-2">
            {items.map((n) => {
              const meta = NOTIFICATION_TYPE_META[n.type] || NOTIFICATION_TYPE_META.mention;
              const Icon = meta.Icon;
              const isFamilyRequest = n.type === 'family_request';
              const resolved = familyResolved[n.id];
              return (
                <Link
                  key={n.id}
                  href={notificationHref(n)}
                  onClick={() => !n.is_read && markRead(n.id)}
                  className="oc-card p-3 flex items-center gap-3 relative group"
                  style={{ background: n.is_read ? undefined : 'var(--oc-line)' }}
                >
                  <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 relative" style={{ background: 'var(--oc-line)' }}>
                    <img src={n.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                    <span
                      className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center border-2"
                      style={{ background: 'var(--oc-paper-raised)', borderColor: 'var(--oc-paper-raised)', color: meta.color }}
                    >
                      <Icon size={11} />
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug" style={{ color: 'var(--oc-ink)' }}>
                      <span className="font-semibold">{n.display_name}</span> {meta.verb}
                    </p>
                    <p className="text-xs oc-muted mt-0.5">{timeAgo(n.created_at)}</p>

                    {isFamilyRequest && (
                      resolved ? (
                        <p className="text-xs mt-1.5 font-medium" style={{ color: resolved === 'accepted' ? 'var(--oc-teal)' : 'var(--oc-muted)' }}>
                          {resolved === 'accepted' ? 'Family connection confirmed' : 'Request declined'}
                        </p>
                      ) : (
                        <div className="flex items-center gap-2 mt-1.5">
                          <button
                            onClick={(e) => respondFamily(n, 'accept', e)}
                            disabled={familyResponding === n.id}
                            className="oc-btn-primary px-3 py-1 text-xs flex items-center gap-1 disabled:opacity-60"
                          >
                            <Check size={12} /> Accept
                          </button>
                          <button
                            onClick={(e) => respondFamily(n, 'reject', e)}
                            disabled={familyResponding === n.id}
                            className="oc-btn-ghost px-3 py-1 text-xs disabled:opacity-60"
                          >
                            Decline
                          </button>
                        </div>
                      )
                    )}
                  </div>

                  {!n.is_read && (
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--oc-violet)' }} aria-hidden="true" />
                  )}

                  <button
                    onClick={(e) => removeOne(n.id, e)}
                    aria-label="Dismiss notification"
                    className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-1 rounded-full hover:bg-black/10"
                  >
                    <X size={14} />
                  </button>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}