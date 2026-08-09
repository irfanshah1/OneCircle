'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { useSWRLite } from '@/hooks/useSWRLite';
import { refreshFriendState, onFriendStateChanged } from '@/lib/friendEvents';

interface SuggestionRow {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  mutual_count?: number;
  similarity_count?: number;
  match_reasons?: string[];
}

const SUGGESTIONS_KEY = 'feed:people-you-may-know';

async function fetchSuggestions(): Promise<SuggestionRow[]> {
  const res = await fetch('/api/friends/suggestions?limit=12');
  return res.ok ? await res.json() : [];
}

// Mutual-friend count and shared-profile reasons (school/college/university/
// current city/hometown) are both surfaced by the API; this picks whichever
// single line is most informative for the card - a real match reason if we
// have one, else the mutual-friend count.
function reasonLine(person: SuggestionRow): string | null {
  // Prefer the strongest profile-similarity reason (school/college/uni/job
  // title/workplace/city) and append the mutual-friend count when we have
  // both, so a card can read "Also went to MIST · 3 mutual friends".
  const parts: string[] = [];
  if (person.match_reasons && person.match_reasons.length > 0) {
    parts.push(person.match_reasons[0]);
  }
  if (person.mutual_count) {
    parts.push(`${person.mutual_count} mutual friend${person.mutual_count !== 1 ? 's' : ''}`);
  }
  return parts.length ? parts.join(' · ') : null;
}

export function PeopleYouMayKnow() {
  const { data, loading, refresh, mutate } = useSWRLite<SuggestionRow[]>(
    SUGGESTIONS_KEY,
    fetchSuggestions,
    { ttlMs: 30_000 }
  );
  const suggestions = data ?? [];
  const [sentTo, setSentTo] = useState<Set<number>>(new Set());
  const [dismissed, setDismissed] = useState<Set<number>>(new Set());

  useEffect(() => onFriendStateChanged(refresh), [refresh]);

  const visible = suggestions.filter((s) => !dismissed.has(s.id));

  const sendRequest = async (friendId: number) => {
    setSentTo((prev) => new Set(prev).add(friendId));
    try {
      const res = await fetch('/api/friends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

  const dismiss = (id: number) => {
    setDismissed((prev) => new Set(prev).add(id));
    mutate((prev) => (prev ? prev.filter((s) => s.id !== id) : prev));
  };

  if (!loading && visible.length === 0) return null;

  return (
    <div className="oc-card mb-4 p-3">
      <div className="flex items-center justify-between px-1 mb-2">
        <h2 className="font-display font-semibold text-sm" style={{ color: 'var(--oc-ink)' }}>
          People you may know
        </h2>
        <Link href="/friends" className="text-xs font-semibold" style={{ color: 'var(--oc-violet)' }}>
          See all
        </Link>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {loading && visible.length === 0
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex-shrink-0 w-32 rounded-xl overflow-hidden" style={{ background: 'var(--oc-line)' }}>
                <div className="w-full h-28" style={{ background: 'var(--oc-line)' }} />
                <div className="p-2 space-y-2">
                  <div className="h-3 rounded" style={{ background: 'var(--oc-paper-raised)' }} />
                  <div className="h-6 rounded-full" style={{ background: 'var(--oc-paper-raised)' }} />
                </div>
              </div>
            ))
          : visible.map((person) => {
              const reason = reasonLine(person);
              const requested = sentTo.has(person.id);
              return (
                <div
                  key={person.id}
                  className="relative flex-shrink-0 w-32 rounded-xl overflow-hidden"
                  style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)' }}
                >
                  <button
                    type="button"
                    onClick={() => dismiss(person.id)}
                    className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center z-10"
                    style={{ background: 'rgba(0,0,0,0.45)' }}
                    aria-label="Remove suggestion"
                  >
                    <X size={12} className="text-white" />
                  </button>

                  <Link href={`/profile/${person.username}`} className="block">
                    <span className="w-full h-28 flex items-center justify-center overflow-hidden" style={{ background: 'var(--oc-line)' }}>
                      <img
                        src={person.avatar_url || '/placeholder-user.svg'}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    </span>
                  </Link>

                  <div className="p-2">
                    <Link
                      href={`/profile/${person.username}`}
                      className="font-semibold text-xs leading-tight block truncate hover:underline"
                      style={{ color: 'var(--oc-ink)' }}
                      title={person.display_name}
                    >
                      {person.display_name}
                    </Link>
                    <p className="text-[11px] oc-muted truncate mt-0.5 h-[14px]" title={reason ?? ''}>
                      {reason ?? ''}
                    </p>
                    <button
                      type="button"
                      onClick={() => sendRequest(person.id)}
                      disabled={requested}
                      className={
                        requested
                          ? 'oc-btn-ghost w-full mt-1.5 py-1 text-[11px]'
                          : 'oc-btn-primary w-full mt-1.5 py-1 text-[11px]'
                      }
                    >
                      {requested ? 'Requested' : 'Add Friend'}
                    </button>
                  </div>
                </div>
              );
            })}
      </div>
    </div>
  );
}
