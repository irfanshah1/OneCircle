'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { useActiveStatus, sortByRecentActivity, useActiveStatusPolling } from '@/lib/activeStatus';
import { refreshFriendState, onFriendStateChanged } from '@/lib/friendEvents';
import { FriendsSkeleton, PersonCardSkeleton } from '@/components/skeletons/FriendsSkeleton';

interface PersonRow {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  request_id?: number;
  last_active_at?: string | null;
  mutual_count?: number;
}

function mutualLabel(count?: number): string | null {
  if (!count) return null;
  return `${count} mutual friend${count !== 1 ? 's' : ''}`;
}

// The session cookie is attached automatically and bridged server-side by
// middleware.ts - sending an Authorization header from localStorage's
// leftover 'token' key (nothing writes it anymore) is what caused friend
// requests/lists here to silently act on a *different*, stale-cached
// account when multiple accounts had been used in the same browser.
function authHeaders(): Record<string, string> {
  return {};
}

function PersonCard({
  person,
  children,
  showStatus,
}: {
  person: PersonRow;
  children?: React.ReactNode;
  showStatus?: boolean;
}) {
  const { online, label } = useActiveStatus(showStatus ? person.last_active_at : null);
  return (
    <div className="oc-card p-4 flex items-center gap-3">
      <Link href={`/profile/${person.username}`} className="relative w-14 h-14 shrink-0 block">
        <span className="w-14 h-14 rounded-full overflow-hidden flex items-center justify-center" style={{ background: 'var(--oc-line)' }}>
          <img src={person.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
        </span>
        {showStatus && online && (
          <span
            className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full"
            style={{ background: 'var(--oc-teal)', border: '2px solid var(--oc-paper-raised)' }}
            aria-label="Active now"
          />
        )}
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/profile/${person.username}`} className="font-semibold hover:underline block truncate" style={{ color: 'var(--oc-ink)' }}>
          {person.display_name}
        </Link>
        {showStatus ? (
          <p className="text-sm truncate" style={{ color: online ? 'var(--oc-teal)' : 'var(--oc-ink-muted)' }}>
            {label}
          </p>
        ) : (
          <p className="text-sm oc-muted truncate">@{person.username}</p>
        )}
        {mutualLabel(person.mutual_count) && (
          <p className="text-xs oc-muted truncate">{mutualLabel(person.mutual_count)}</p>
        )}
      </div>
      {children}
    </div>
  );
}

export default function FriendsPage() {
  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();
  const [pending, setPending] = useState<PersonRow[]>([]);
  const [friends, setFriends] = useState<PersonRow[]>([]);
  const [suggestions, setSuggestions] = useState<PersonRow[]>([]);
  const [sentTo, setSentTo] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'requests' | 'all' | 'suggestions'>('requests');

  const hasLoadedRef = useRef(false);

  const load = useCallback(async () => {
    if (!hasLoadedRef.current) setLoading(true);
    try {
      const [pendingRes, friendsRes, suggestionsRes] = await Promise.all([
        fetch('/api/friends?status=pending', { headers: authHeaders() }),
        fetch('/api/friends?status=accepted', { headers: authHeaders() }),
        fetch('/api/friends/suggestions?limit=20', { headers: authHeaders() }),
      ]);
      setPending(pendingRes.ok ? await pendingRes.json() : []);
      setFriends(friendsRes.ok ? sortByRecentActivity(await friendsRes.json()) : []);
      setSuggestions(suggestionsRes.ok ? await suggestionsRes.json() : []);
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
    }
  }, []);

  const sendRequest = async (friendId: number) => {
    setSentTo((prev) => new Set(prev).add(friendId));
    try {
      const res = await fetch('/api/friends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ friendId }),
      });
      if (!res.ok) {
        setSentTo((prev) => {
          const next = new Set(prev);
          next.delete(friendId);
          return next;
        });
      } else {
        refreshFriendState();
      }
    } catch {
      setSentTo((prev) => {
        const next = new Set(prev);
        next.delete(friendId);
        return next;
      });
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    load();
  }, [authLoading, isAuthenticated, router, load]);

  useActiveStatusPolling(load);
  useEffect(() => onFriendStateChanged(load), [load]);

  const resolveRequest = async (requestId: number, action: 'accept' | 'decline') => {
    setPending((prev) => prev.filter((p) => p.request_id !== requestId));
    try {
      await fetch(`/api/friend-requests/${requestId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ action }),
      });
      if (action === 'accept') load();
      refreshFriendState();
    } catch {
      load();
    }
  };

  if (authLoading || !user) {
    return <FriendsSkeleton />;
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />

      <div className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="font-display font-bold text-2xl mb-4" style={{ color: 'var(--oc-ink)' }}>Friends</h1>

        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setTab('requests')}
            className="px-4 py-2 rounded-full text-sm font-semibold"
            style={{
              background: tab === 'requests' ? 'var(--oc-violet)' : 'var(--oc-line)',
              color: tab === 'requests' ? '#fff' : 'var(--oc-ink)',
            }}
          >
            Requests{pending.length > 0 ? ` (${pending.length})` : ''}
          </button>
          <button
            onClick={() => setTab('all')}
            className="px-4 py-2 rounded-full text-sm font-semibold"
            style={{
              background: tab === 'all' ? 'var(--oc-violet)' : 'var(--oc-line)',
              color: tab === 'all' ? '#fff' : 'var(--oc-ink)',
            }}
          >
            All friends ({friends.length})
          </button>
          <button
            onClick={() => setTab('suggestions')}
            className="px-4 py-2 rounded-full text-sm font-semibold"
            style={{
              background: tab === 'suggestions' ? 'var(--oc-violet)' : 'var(--oc-line)',
              color: tab === 'suggestions' ? '#fff' : 'var(--oc-ink)',
            }}
          >
            People you may know{suggestions.length > 0 ? ` (${suggestions.length})` : ''}
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            <PersonCardSkeleton />
            <PersonCardSkeleton />
            <PersonCardSkeleton />
          </div>
        ) : tab === 'requests' ? (
          pending.length === 0 ? (
            <p className="oc-muted text-center py-10">No pending friend requests.</p>
          ) : (
            <div className="space-y-3">
              {pending.map((p) => (
                <PersonCard key={p.request_id} person={p}>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => resolveRequest(p.request_id!, 'accept')}
                      className="oc-btn-primary px-4 py-1.5 text-sm"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => resolveRequest(p.request_id!, 'decline')}
                      className="oc-btn-ghost px-4 py-1.5 text-sm"
                    >
                      Delete
                    </button>
                  </div>
                </PersonCard>
              ))}
            </div>
          )
        ) : tab === 'all' ? (
          friends.length === 0 ? (
            <p className="oc-muted text-center py-10">No friends yet.</p>
          ) : (
            <div className="space-y-3">
              {friends.map((f) => (
                <PersonCard key={f.id} person={f} showStatus />
              ))}
            </div>
          )
        ) : suggestions.length === 0 ? (
          <p className="oc-muted text-center py-10">No suggestions right now.</p>
        ) : (
          <div className="space-y-3">
            {suggestions.map((s) => (
              <PersonCard key={s.id} person={s}>
                <button
                  onClick={() => sendRequest(s.id)}
                  disabled={sentTo.has(s.id)}
                  className={sentTo.has(s.id) ? 'oc-btn-ghost px-4 py-1.5 text-sm shrink-0' : 'oc-btn-primary px-4 py-1.5 text-sm shrink-0'}
                >
                  {sentTo.has(s.id) ? 'Requested' : 'Add Friend'}
                </button>
              </PersonCard>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
