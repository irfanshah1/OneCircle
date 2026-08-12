'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { REACTIONS } from './ReactionPicker';

interface Reactor {
  type: string;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  // Backfilled by GET /api/posts/[id]/reactions relative to the viewer:
  // 'accepted' (already friends), 'pending' (a request exists either way),
  // or null/undefined (not connected at all).
  friend_status?: 'pending' | 'accepted' | null;
}

// Session lives in an httpOnly cookie (sent automatically by the browser and
// bridged to an Authorization header by middleware.ts) - never read a stale
// 'token' from localStorage, nothing writes it anymore.
function authHeaders() {
  return { 'Content-Type': 'application/json' };
}

export function ReactionsModal({
  postId,
  currentUserId,
  onClose,
}: {
  postId: number;
  /** Hides the "Add friend" button on the viewer's own row, and lets already-friends/pending rows show their real status instead of a misleading "Add friend". */
  currentUserId: number;
  onClose: () => void;
}) {
  const [reactors, setReactors] = useState<Reactor[]>([]);
  const [tab, setTab] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [requested, setRequested] = useState<Set<number>>(new Set());

  useEffect(() => {
    fetch(`/api/posts/${postId}/reactions`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setReactors)
      .finally(() => setLoading(false));
  }, [postId]);

  const counts: Record<string, number> = {};
  reactors.forEach((r) => (counts[r.type] = (counts[r.type] || 0) + 1));
  const tabs = ['all', ...Object.keys(REACTIONS).filter((t) => counts[t] > 0)];
  const visible = tab === 'all' ? reactors : reactors.filter((r) => r.type === tab);

  const addFriend = async (username: string, userId: number) => {
    await fetch(`/api/users/${username}/friend-request`, { method: 'POST', headers: authHeaders() });
    setRequested((s) => new Set(s).add(userId));
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-sm max-h-[70vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-4 px-4 pt-4 border-b border-gray-200 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`pb-3 px-1 flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap border-b-2 ${
                tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'
              }`}
            >
              {t === 'all' ? 'All' : <span className="text-base leading-none">{REACTIONS[t].emoji}</span>}
              {t === 'all' ? reactors.length : counts[t]}
            </button>
          ))}
          <button onClick={onClose} className="ml-auto pb-3 text-gray-400 hover:text-gray-700">✕</button>
        </div>

        <div className="overflow-y-auto p-2">
          {loading && <p className="text-sm text-gray-400 p-3">Loading…</p>}
          {!loading && visible.length === 0 && <p className="text-sm text-gray-400 p-3">No reactions yet.</p>}
          {visible.map((r) => {
            const isSelf = r.user_id === currentUserId;
            return (
              <div key={`${r.type}-${r.user_id}`} className="flex items-center justify-between px-2 py-2 hover:bg-gray-50 rounded-lg">
                <Link href={`/profile/${r.username}`} onClick={onClose} className="flex items-center gap-3 min-w-0">
                  <div className="relative w-10 h-10 rounded-full bg-gray-200 overflow-hidden shrink-0">
                    <img src={r.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                    <span className="absolute -bottom-1 -right-1 text-sm">{REACTIONS[r.type]?.emoji}</span>
                  </div>
                  <span className="text-sm font-medium text-gray-900 hover:underline truncate">{r.display_name}</span>
                </Link>

                {isSelf ? null : r.friend_status === 'accepted' ? (
                  <span className="text-sm text-gray-400 px-3 py-1.5">Friends</span>
                ) : r.friend_status === 'pending' || requested.has(r.user_id) ? (
                  <span className="text-sm text-gray-400 px-3 py-1.5">Requested</span>
                ) : (
                  <button
                    onClick={() => addFriend(r.username, r.user_id)}
                    className="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-semibold px-3 py-1.5 rounded-md shrink-0"
                  >
                    + Add friend
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
