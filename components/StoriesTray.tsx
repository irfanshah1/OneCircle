'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Archive } from 'lucide-react';
import type { User } from '@/hooks/useAuth';
import { useActiveStatusPolling } from '@/lib/activeStatus';
import { Skeleton } from './Skeleton';
import { StoryComposer } from './StoryComposer';
import { StoryViewer, type StoryGroup } from './StoryViewer';

export function StoriesTray({ user }: { user: User | null }) {
  const router = useRouter();
  const [groups, setGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeGroupIndex, setActiveGroupIndex] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const fetchStories = async () => {
    try {
      // Session lives in an httpOnly cookie, bridged to an Authorization
      // header by middleware.ts - don't read a stale localStorage token.
      const res = await fetch('/api/stories');
      if (res.ok) {
        setGroups(await res.json());
      }
    } catch {
      // Fail quietly - stories are a nice-to-have, not core feed functionality
    } finally {
      setLoading(false);
    }
  };

  // Same shared polling clock as the active-status system and notifications -
  // fires immediately, then every few seconds while the tab is visible, so a
  // friend's newly-shared story shows up in the tray on its own.
  useActiveStatusPolling(fetchStories);

  const openCreate = () => setShowCreate(true);

  if (loading) {
    // Reserve the tray's real footprint with a skeleton instead of
    // rendering nothing - returning null here was why the stories row used
    // to visibly "pop in" a beat after the rest of the feed had already
    // settled (the composer and first posts render immediately since they
    // come from the server-rendered initial page, but stories are always a
    // client-only fetch). Same shape/sizing as the one in FeedSkeleton so
    // there's zero layout shift when the real tray swaps in.
    return (
      <div className="oc-card mb-4 p-3">
        <div className="flex gap-2.5 overflow-hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="flex-shrink-0 w-28 h-48 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="oc-card mb-4 p-3">
      <div className="flex items-center justify-between mb-2 px-0.5">
        <button
          type="button"
          onClick={() => router.push('/stories')}
          className="text-sm font-semibold hover:underline"
          style={{ color: 'var(--oc-ink)' }}
        >
          Stories
        </button>
        <button
          type="button"
          onClick={() => router.push('/stories/archive')}
          className="flex items-center gap-1 text-xs oc-muted hover:underline"
        >
          <Archive size={13} /> Archive
        </button>
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {/* "Create story" tile */}
        <button
          type="button"
          onClick={openCreate}
          className="relative flex-shrink-0 w-28 h-48 rounded-xl overflow-hidden group"
          style={{ background: 'var(--oc-line)' }}
        >
          <img
            src={user?.avatarUrl || '/placeholder-user.svg'}
            alt=""
            className="absolute inset-x-0 top-0 h-28 w-full object-cover"
            style={{ objectPosition: `${user?.avatarPositionX ?? 50}% ${user?.avatarPositionY ?? 50}%` }}
          />
          <div className="absolute inset-x-0 bottom-0 h-20" style={{ background: 'var(--oc-paper-raised)' }} />
          <div
            className="absolute left-1/2 -translate-x-1/2 bottom-9 w-9 h-9 rounded-full flex items-center justify-center border-4"
            style={{ background: 'var(--oc-violet)', borderColor: 'var(--oc-paper-raised)' }}
          >
            <Plus size={18} className="text-white" />
          </div>
          <span
            className="absolute inset-x-0 bottom-2 text-center text-xs font-semibold px-1"
            style={{ color: 'var(--oc-ink)' }}
          >
            Create story
          </span>
        </button>

        {groups.map((g, gi) => {
          const previewMedia = g.stories[0]?.media_url;
          return (
            <button
              key={g.user_id}
              onClick={() => setActiveGroupIndex(gi)}
              className="relative flex-shrink-0 w-28 h-48 rounded-xl overflow-hidden"
              style={{ background: '#000' }}
            >
              {previewMedia && (
                <img src={previewMedia} alt="" className="absolute inset-0 w-full h-full object-cover opacity-90" />
              )}
              <div
                className="absolute inset-0"
                style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0) 35%, rgba(0,0,0,0.65) 100%)' }}
              />
              <div
                className="absolute top-2 left-2 w-9 h-9 rounded-full p-[2.5px]"
                style={{ background: g.has_unseen ? 'var(--oc-violet)' : 'var(--oc-line)' }}
              >
                <div className="w-full h-full rounded-full overflow-hidden border-2" style={{ borderColor: '#000' }}>
                  <img src={g.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                </div>
              </div>
              <span className="absolute inset-x-0 bottom-2 text-center text-xs font-semibold text-white px-1.5 truncate">
                {g.display_name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Create-story modal */}
      {showCreate && (
        <StoryComposer onClose={() => setShowCreate(false)} onPosted={fetchStories} />
      )}

      {/* Full-screen story viewer, with autoplay across every group in the tray */}
      {activeGroupIndex !== null && (
        <StoryViewer
          groups={groups}
          startGroupIndex={activeGroupIndex}
          currentUserId={user?.id || 0}
          onClose={() => setActiveGroupIndex(null)}
          onGroupsChange={setGroups}
        />
      )}
    </div>
  );
}
