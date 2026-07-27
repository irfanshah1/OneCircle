'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { Loader2 } from 'lucide-react';

interface PersonRow {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  request_id?: number;
}

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function PersonCard({ person, children }: { person: PersonRow; children?: React.ReactNode }) {
  return (
    <div className="oc-card p-4 flex items-center gap-3">
      <Link href={`/profile/${person.username}`} className="w-14 h-14 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
        {person.avatar_url ? (
          <img src={person.avatar_url} alt="" className="w-full h-full object-cover" />
        ) : (
          <span className="w-full h-full flex items-center justify-center font-bold" style={{ color: 'var(--oc-ink-muted)' }}>
            {person.display_name?.[0]}
          </span>
        )}
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/profile/${person.username}`} className="font-semibold hover:underline block truncate" style={{ color: 'var(--oc-ink)' }}>
          {person.display_name}
        </Link>
        <p className="text-sm oc-muted truncate">@{person.username}</p>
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
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'requests' | 'all'>('requests');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pendingRes, friendsRes] = await Promise.all([
        fetch('/api/friends?status=pending', { headers: authHeaders() }),
        fetch('/api/friends?status=accepted', { headers: authHeaders() }),
      ]);
      setPending(pendingRes.ok ? await pendingRes.json() : []);
      setFriends(friendsRes.ok ? await friendsRes.json() : []);
    } finally {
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

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--oc-violet)' }} />
      </div>
    );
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
        </div>

        {loading ? (
          <Loader2 className="w-6 h-6 animate-spin mx-auto my-10" style={{ color: 'var(--oc-violet)' }} />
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
        ) : friends.length === 0 ? (
          <p className="oc-muted text-center py-10">No friends yet.</p>
        ) : (
          <div className="space-y-3">
            {friends.map((f) => (
              <PersonCard key={f.id} person={f} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
