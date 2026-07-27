'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';

interface PersonRow {
  id: number;
  request_id?: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function Avatar({ person }: { person: PersonRow }) {
  return (
    <div className="w-11 h-11 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
      {person.avatar_url ? (
        <img src={person.avatar_url} alt="" className="w-full h-full object-cover" />
      ) : (
        <span className="w-full h-full flex items-center justify-center font-bold text-sm" style={{ color: 'var(--oc-ink-muted)' }}>
          {person.display_name?.[0]}
        </span>
      )}
    </div>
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
      setFriends(friendsRes.ok ? await friendsRes.json() : []);
    } catch {
      // sidebar data is a nice-to-have; fail quietly
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
                <Link
                  key={f.id}
                  href={`/profile/${f.username}`}
                  className="flex items-center gap-2.5 px-1 py-1.5 rounded-lg hover:bg-black/5 transition-colors"
                >
                  <Avatar person={f} />
                  <span className="font-medium text-sm truncate" style={{ color: 'var(--oc-ink)' }}>
                    {f.display_name}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
