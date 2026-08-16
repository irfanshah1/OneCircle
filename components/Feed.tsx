'use client';

import React, { useCallback, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Post } from './Post';
import { StoriesTray } from './StoriesTray';
import { PeopleYouMayKnow } from './PeopleYouMayKnow';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { RightSidebar } from './RightSidebar';
import { FeedSkeleton } from './skeletons/FeedSkeleton';
import { useRouter } from 'next/navigation';
import { PostComposer } from './PostComposer';
import { useInfiniteFeed, useLoadMoreSentinel } from '@/hooks/useInfiniteFeed';
import { useQueryClient } from '@tanstack/react-query';

const FEED_QUERY_KEY = ['feed', 'global'] as const;

export function Feed({ initialPosts }: { initialPosts?: any[] } = {}) {
  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  // If the server component that rendered this page already fetched page 1
  // (see app/feed/page.tsx), seed React Query's cache with it so the client
  // never re-requests data it was just handed in the initial HTML - this is
  // the actual payoff of doing the first fetch as a Server Component.
  useEffect(() => {
    if (initialPosts && initialPosts.length) {
      queryClient.setQueryData(FEED_QUERY_KEY, (existing: any) =>
        existing ?? { pages: [{ posts: initialPosts, nextCursor: null }], pageParams: [null] }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {
    posts,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
    error,
    refetch,
  } = useInfiniteFeed({
    queryKey: FEED_QUERY_KEY,
    url: '/api/posts',
    enabled: isAuthenticated,
  });

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const sentinelRef = useLoadMoreSentinel(loadMore, !!hasNextPage);

  useEffect(() => {
    if (authLoading) return; // wait for useAuth to hydrate first
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [authLoading, isAuthenticated, router]);

  const mutatePosts = useCallback(
    (updater: (prev: any[]) => any[]) => {
      queryClient.setQueryData(FEED_QUERY_KEY, (existing: any) => {
        if (!existing) return existing;
        // Apply the updater across the flattened list, then re-chunk back
        // into pages so React Query's shape stays intact.
        const flat = existing.pages.flatMap((p: any) => p.posts);
        const updated = updater(flat);
        let cursor = 0;
        const pages = existing.pages.map((p: any) => {
          const slice = updated.slice(cursor, cursor + p.posts.length);
          cursor += p.posts.length;
          return { ...p, posts: slice };
        });
        return { ...existing, pages };
      });
    },
    [queryClient]
  );

  const handleReact = async (postId: number, reactionType: string) => {
    const current = posts.find((p) => p.id === postId);
    if (!current) return;

    const prevReaction = current.my_reaction;
    const willRemove = prevReaction === reactionType;

    mutatePosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        // Keep the per-type breakdown (used for the top-3 reaction glyphs)
        // in sync with the same optimistic update applied to likes_count.
        const nextCounts: Record<string, number> = { ...(p.reaction_counts || {}) };
        if (willRemove) {
          nextCounts[reactionType] = Math.max(0, (nextCounts[reactionType] || 0) - 1);
        } else {
          if (prevReaction) nextCounts[prevReaction] = Math.max(0, (nextCounts[prevReaction] || 0) - 1);
          nextCounts[reactionType] = (nextCounts[reactionType] || 0) + 1;
        }
        return {
          ...p,
          my_reaction: willRemove ? null : reactionType,
          reaction_counts: nextCounts,
          likes_count: willRemove
            ? Math.max(0, p.likes_count - 1)
            : prevReaction
            ? p.likes_count
            : p.likes_count + 1,
        };
      })
    );

    try {
      const response = await fetch(`/api/posts/${postId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reactionType }),
      });
      if (!response.ok) throw new Error('failed');
    } catch {
      refetch();
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const handlePostCreated = () => {
    queryClient.invalidateQueries({ queryKey: FEED_QUERY_KEY });
  };

  if (authLoading || (isLoading && posts.length === 0) || !user) {
    return <FeedSkeleton user={user} onLogout={handleLogout} />;
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={handleLogout} />

      <div className="max-w-[1440px] mx-auto px-3 py-6 flex gap-6 items-start">
        <Sidebar user={user} />

        <div className="flex-1 min-w-0 max-w-3xl mx-auto lg:mx-0">
          <StoriesTray user={user} />
          <PeopleYouMayKnow />
          <PostComposer user={user} onCreated={handlePostCreated} />

          {error && (
            <div className="oc-card mb-4 p-3 text-sm" style={{ color: 'var(--oc-danger)' }}>
              {(error as Error).message}
            </div>
          )}

          {posts.length === 0 ? (
            <div className="oc-card p-8 text-center">
              <p className="oc-muted">
                {error ? 'Failed to load posts' : 'No posts yet. Be the first to post!'}
              </p>
            </div>
          ) : (
            <>
              {posts.map((post, i) => (
                // `content-visibility: auto` tells the browser to skip
                // layout/style/paint for posts that are far off-screen,
                // and to auto-size a placeholder using `containIntrinsicSize`
                // so scrollbar height stays stable as posts mount/unmount
                // their internal work. This gets most of the benefit of a
                // "virtualized" list (cheap off-screen rendering) without a
                // windowing library, which would otherwise fight with each
                // Post's own variable height (text + 0-4 images + comments).
                <div
                  key={post.id}
                  style={
                    i > 4
                      ? ({
                          contentVisibility: 'auto',
                          containIntrinsicSize: '0 420px',
                        } as React.CSSProperties)
                      : undefined
                  }
                >
                  <Post
                    id={post.id}
                    publicId={post.public_id}
                    content={post.content}
                    mediaUrl={post.media_url}
                    extraMedia={post.extra_media}
                    linkUrl={post.link_url}
                    linkTitle={post.link_title}
                    linkDescription={post.link_description}
                    linkImage={post.link_image}
                    linkSiteName={post.link_site_name}
                    userId={post.user_id}
                    username={post.username}
                    displayName={post.display_name}
                    userAvatar={post.avatar_url}
                    likesCount={post.likes_count || 0}
                    reactionCounts={post.reaction_counts}
                    commentsCount={post.comments_count || 0}
                    createdAt={post.created_at}
                    myReaction={post.my_reaction}
                    privacy={post.privacy}
                    isEdited={!!post.is_edited}
                    isOwner={user?.id === post.user_id}
                    currentUserId={user?.id || 0}
                    shareCount={post.share_count || 0}
                    sharedPost={post.shared_post}
                    isSaved={!!post.is_saved}
                    onReact={(type) => handleReact(post.id, type)}
                    onDeleted={() => mutatePosts((prev) => prev.filter((p) => p.id !== post.id))}
                  />
                </div>
              ))}

              {/* Infinite-scroll trigger. Fixed height so the observer has
                  something to intersect even before more posts arrive. */}
              <div ref={sentinelRef} style={{ height: 1 }} />
              {isFetchingNextPage && (
                <div className="text-center py-4 oc-muted text-sm">Loading more…</div>
              )}
              {!hasNextPage && posts.length > 0 && (
                <div className="text-center py-4 oc-muted text-sm">You're all caught up</div>
              )}
            </>
          )}
        </div>

        <RightSidebar />
      </div>
    </div>
  );
}
