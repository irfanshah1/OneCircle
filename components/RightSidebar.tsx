'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { useActiveStatus, sortByRecentActivity, useActiveStatusPolling } from '@/lib/activeStatus';

interface PersonRow {
  id: number;
  request_id?: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  last_active_at?: string | null;
}

// The session cookie is attached automatically and bridged server-side by
// middleware.ts - sending an Authorization header from localStorage's
// leftover 'token' key (nothing writes it anymore) is what caused this
// widget to show a *different* account's friends/requests when multiple
// accounts had been used in the same browser.
function authHeaders(): Record<string, string> {
  return {};
}

function Avatar({ person, showStatus }: { person: PersonRow; showStatus?: boolean }) {
  const { online } = useActiveStatus(showStatus ? person.last_active_at : null);
  return (
    <div className="relative w-11 h-11 shrink-0">
      <div className="w-11 h-11 rounded-full overflow-hidden" style={{ background: 'var(--oc-line)' }}>
        <img src={person.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
      </div>
      {showStatus && online && (
        <span
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
          style={{ background: 'var(--oc-teal)', border: '2px solid var(--oc-paper-raised)' }}
          aria-label="Active now"
        />
      )}
    </div>
  );
}

function FriendRow({ friend }: { friend: PersonRow }) {
  const { online, label } = useActiveStatus(friend.last_active_at);
  return (
    <Link
      href={`/profile/${friend.username}`}
      className="flex items-center gap-2.5 px-1 py-1.5 rounded-lg hover:bg-black/5 transition-colors"
    >
      <Avatar person={friend} showStatus />
      <span className="min-w-0">
        <span className="block font-medium text-sm truncate" style={{ color: 'var(--oc-ink)' }}>
          {friend.display_name}
        </span>
        <span className="block text-xs truncate" style={{ color: online ? 'var(--oc-teal)' : 'var(--oc-ink-muted)' }}>
          {label}
        </span>
      </span>
    </Link>
  );
}

export function RightSidebar() {
  const [pending, setPending] = useState<PersonRow[]>([]);
  const [friends, setFriends] = useState<PersonRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [pendingRes, friendsRes] = await Promise.all([
        fetch('/api/friends?status=pending', { headers: authHeaders() }),
        fetch('/api/friends?status=accepted', { headers: authHeaders() }),
      ]);
      setPending(pendingRes.ok ? await pendingRes.json() : []);
      setFriends(friendsRes.ok ? sortByRecentActivity(await friendsRes.json()) : []);
    } catch {
      // sidebar data is a nice-to-have; fail quietly
    } finally {
      setLoading(false);
    }
  }, []);

  useActiveStatusPolling(load);

  const resolveRequest = async (requestId: number, action: 'accept' | 'decline') => {
    setPending((prev) => prev.filter((p) => p.request_id !== requestId));
    try {
      await fetch(`/api/friend-requests/${requestId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ action }),
      });
      if (action === 'accept') load();
    } catch {
      load();
    }
  };

  return (
    <aside className="hidden xl:block w-72 shrink-0">
      <div className="sticky top-20 space-y-4">
        <div>
          <div className="flex items-center justify-between px-1 mb-2">
            <h2 className="font-semibold text-sm" style={{ color: 'var(--oc-ink-muted)' }}>Friend requests</h2>
            {pending.length > 0 && (
              <Link href="/friends" className="text-xs font-semibold" style={{ color: 'var(--oc-violet)' }}>
                See all
              </Link>
            )}
          </div>

          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin mx-auto my-4" style={{ color: 'var(--oc-violet)' }} />
          ) : pending.length === 0 ? (
            <p className="text-sm oc-muted px-1">No pending requests.</p>
          ) : (
            <div className="space-y-2">
              {pending.slice(0, 4).map((p) => (
                <div key={p.request_id} className="oc-card p-3">
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <Avatar person={p} />
                    <Link href={`/profile/${p.username}`} className="font-semibold text-sm hover:underline truncate" style={{ color: 'var(--oc-ink)' }}>
                      {p.display_name}
                    </Link>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => resolveRequest(p.request_id!, 'accept')}
                      className="oc-btn-primary flex-1 py-1.5 text-xs"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => resolveRequest(p.request_id!, 'decline')}
                      className="oc-btn-ghost flex-1 py-1.5 text-xs"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between px-1 mb-2">
            <h2 className="font-semibold text-sm" style={{ color: 'var(--oc-ink-muted)' }}>Friends</h2>
            {friends.length > 0 && (
              <Link href="/friends" className="text-xs font-semibold" style={{ color: 'var(--oc-violet)' }}>
                See all
              </Link>
            )}
          </div>

          {!loading && friends.length === 0 ? (
            <p className="text-sm oc-muted px-1">No friends yet.</p>
          ) : (
            <div className="space-y-0.5">
              {friends.slice(0, 8).map((f) => (
                <FriendRow key={f.id} friend={f} />
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
