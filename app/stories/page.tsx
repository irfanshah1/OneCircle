'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Archive, Settings as SettingsIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useSWRLite } from '@/hooks/useSWRLite';
import { useActiveStatusPolling } from '@/lib/activeStatus';
import { Header } from '@/components/Header';
import { StoryComposer } from '@/components/StoryComposer';
import { StoryViewer, type StoryGroup } from '@/components/StoryViewer';
import { timeAgo } from '@/lib/notificationDisplay';

/**
 * The dedicated Stories hub - same layout Facebook's Stories page uses:
 * a left rail ("Your story" + "All stories", with Archive/Settings up top)
 * and the viewer for whichever story is selected. Every story entry point
 * in the app (StoriesTray, profile page) shares this same StoryViewer
 * component, so opening a story here behaves identically to opening it
 * from anywhere else.
 */
export default function StoriesPage() {
  return (
    <Suspense fallback={null}>
      <StoriesPageInner />
    </Suspense>
  );
}

// useSearchParams() opts the whole tree into client-only rendering during
// prerender - Next.js requires it be wrapped in a Suspense boundary (the
// default fallback={null} is fine here since the page is 'use client' and
// this only affects the static export/build step, not runtime UX).
function StoriesPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, logout, isAuthenticated } = useAuth();
  const [showCreate, setShowCreate] = useState(false);
  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const { data: groups, refresh, mutate } = useSWRLite<StoryGroup[]>(
    isAuthenticated ? 'stories:all' : null,
    useCallback(async () => {
      const res = await fetch('/api/stories');
      if (!res.ok) return [];
      return res.json();
    }, [])
  );

  const list = groups || [];
  const requestedUser = searchParams.get('u');
  const requestedStory = searchParams.get('story');

  // Closing the viewer shouldn't have to wait on a router navigation to
  // round-trip before the modal disappears - that round trip (and the
  // re-render it causes on this component) was the "X does nothing / it
  // loops" symptom: pressing close hid nothing until the URL update landed,
  // and if a chevron-tap re-triggered a mount from the URL still carrying
  // ?u=/&story= in the same tick, it could look like the viewer reopened
  // itself. Tracking closed-ness locally makes close instant and
  // unconditional; the URL update below is just for shareable links/back
  // button, not what actually drives the modal's visibility.
  const [manuallyClosed, setManuallyClosed] = useState(false);
  useEffect(() => {
    setManuallyClosed(false);
  }, [requestedUser, requestedStory]);

  const viewerOpen = !!requestedUser && !manuallyClosed;

  // Same shared polling clock the feed's StoriesTray uses - without this,
  // a friend's new story never showed up here until you left the page and
  // came back (the one-shot useSWRLite fetch above only runs once on mount
  // and otherwise only refreshes after you post something yourself). Skip
  // it while the full-screen viewer is open so a background list refresh
  // can't reshuffle group order/indices out from under someone mid-story.
  useActiveStatusPolling(useCallback(() => {
    if (!isAuthenticated || viewerOpen) return;
    refresh();
  }, [isAuthenticated, viewerOpen, refresh]));

  let activeGroupIndex: number | null = null;
  let activeItemIndex = 0;
  if (viewerOpen) {
    activeGroupIndex = list.findIndex((g) => g.username === requestedUser);
    if (activeGroupIndex >= 0 && requestedStory) {
      const ii = list[activeGroupIndex].stories.findIndex((s) => String(s.id) === requestedStory);
      if (ii >= 0) activeItemIndex = ii;
    }
  }

  const openGroup = (username: string, storyId?: string) => {
    setManuallyClosed(false);
    const qs = storyId ? `?u=${username}&story=${storyId}` : `?u=${username}`;
    // replace (not push) - each story you open shouldn't pile up its own
    // back-button entry; the one entry for "/stories" is enough to return
    // to the feed from wherever you are in the tray.
    router.replace(`/stories${qs}`, { scroll: false });
  };
  const closeViewer = () => {
    setManuallyClosed(true);
    router.replace('/stories', { scroll: false });
  };

  const myGroup = user ? list.find((g) => g.user_id === user.id) : null;
  const others = user ? list.filter((g) => g.user_id !== user.id) : list;

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={handleLogout} />

      <div className="max-w-[1100px] mx-auto px-3 py-6 flex gap-6 items-start">
        {/* Left rail */}
        <aside className="w-full sm:w-80 flex-shrink-0">
          <div className="flex items-center justify-between mb-4">
            <h1 className="font-display text-2xl font-bold" style={{ color: 'var(--oc-ink)' }}>
              Stories
            </h1>
            <div className="flex items-center gap-3 text-sm">
              <Link href="/stories/archive" className="flex items-center gap-1 oc-muted hover:underline">
                <Archive size={14} /> Archive
              </Link>
              <Link href="/settings" className="flex items-center gap-1 oc-muted hover:underline">
                <SettingsIcon size={14} /> Settings
              </Link>
            </div>
          </div>

          <p className="text-xs font-semibold oc-muted mb-2 px-0.5">YOUR STORY</p>
          <button
            type="button"
            onClick={() => (myGroup ? openGroup(myGroup.username, myGroup.stories[0]?.id) : setShowCreate(true))}
            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-black/5 mb-4"
          >
            <div className="relative w-12 h-12 flex-shrink-0">
              <div className="w-12 h-12 rounded-full overflow-hidden bg-gray-200">
                <img src={user?.avatarUrl || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
              </div>
              <div
                className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center border-2"
                style={{ background: 'var(--oc-violet)', borderColor: 'var(--oc-paper)' }}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowCreate(true);
                }}
              >
                <Plus size={12} className="text-white" />
              </div>
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold" style={{ color: 'var(--oc-ink)' }}>
                {myGroup ? 'Your story' : 'Create a story'}
              </p>
              <p className="text-xs oc-muted">
                {myGroup ? `${myGroup.stories.length} update${myGroup.stories.length === 1 ? '' : 's'}` : 'Share a photo'}
              </p>
            </div>
          </button>

          <p className="text-xs font-semibold oc-muted mb-2 px-0.5">ALL STORIES</p>
          <div className="space-y-1">
            {others.length === 0 && <p className="text-sm oc-muted px-2 py-4">No stories from friends right now.</p>}
            {others.map((g) => (
              <button
                key={g.user_id}
                type="button"
                onClick={() => openGroup(g.username, g.stories[0]?.id)}
                className={`w-full flex items-center gap-3 p-2 rounded-lg hover:bg-black/5 ${
                  requestedUser === g.username ? 'bg-black/5' : ''
                }`}
              >
                <div className="w-11 h-11 rounded-full p-[2px] flex-shrink-0" style={{ background: g.has_unseen ? 'var(--oc-violet)' : 'var(--oc-line)' }}>
                  <div className="w-full h-full rounded-full overflow-hidden border-2" style={{ borderColor: 'var(--oc-paper)' }}>
                    <img src={g.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                  </div>
                </div>
                <div className="text-left min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: 'var(--oc-ink)' }}>
                    {g.display_name}
                  </p>
                  <p className="text-xs oc-muted">{timeAgo(g.stories[0]?.created_at)}</p>
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* Right: placeholder / hint area (the actual story opens as the shared full-screen viewer) */}
        <div className="hidden sm:flex flex-1 items-center justify-center h-[70vh] oc-card">
          <p className="oc-muted text-sm">Select a story to view it</p>
        </div>
      </div>

      {showCreate && (
        <StoryComposer
          onClose={() => setShowCreate(false)}
          onPosted={refresh}
        />
      )}

      {activeGroupIndex !== null && activeGroupIndex >= 0 && (
        <StoryViewer
          groups={list}
          startGroupIndex={activeGroupIndex}
          startItemIndex={activeItemIndex}
          currentUserId={user?.id || 0}
          onClose={closeViewer}
          onGroupsChange={(next) => mutate(next)}
        />
      )}
    </div>
  );
}