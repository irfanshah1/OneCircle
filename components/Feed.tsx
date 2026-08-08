'use client';

import React, { useEffect } from 'react';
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
import { useSWRLite } from '@/hooks/useSWRLite';

const FEED_KEY = 'feed:page1';

async function fetchFeedPage(): Promise<any[]> {
  const response = await fetch('/api/posts?page=1&limit=10');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to fetch posts');
  return Array.isArray(data) ? data : [];
}

export function Feed() {
  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();

  // key stays null until we know we're authenticated, so this never fires
  // (and never shows a skeleton) for a request that's about to redirect to
  // /login anyway. Once mounted, a cached feed paints instantly on repeat
  // visits (tab switch, back/forward) while a fresh copy loads silently
  // behind it - only the very first load in this session blocks on
  // FeedSkeleton.
  const {
    data: posts = [],
    loading,
    error,
    refresh,
    mutate,
  } = useSWRLite<any[]>(isAuthenticated ? FEED_KEY : null, fetchFeedPage, { ttlMs: 15_000 });

  useEffect(() => {
    if (authLoading) return; // wait for useAuth to hydrate first
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [authLoading, isAuthenticated, router]);

  const handleReact = async (postId: number, reactionType: string) => {
    const idx = posts.findIndex((p) => p.id === postId);
    if (idx === -1) return;

    const prevReaction = posts[idx].my_reaction;
    const willRemove = prevReaction === reactionType;

    // Optimistic update
    mutate((prev = []) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              my_reaction: willRemove ? null : reactionType,
              likes_count: willRemove
                ? Math.max(0, p.likes_count - 1)
                : prevReaction
                ? p.likes_count // switching type, count unchanged
                : p.likes_count + 1,
            }
          : p
      )
    );

    try {
      const response = await fetch(`/api/posts/${postId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reactionType }),
      });

      if (!response.ok) throw new Error('failed');
    } catch {
      // Revert on failure by refetching the feed
      refresh();
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  if (authLoading || (loading && posts.length === 0) || !user) {
    return <FeedSkeleton />;
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={handleLogout} />

      <div className="max-w-[1440px] mx-auto px-3 py-6 flex gap-6 items-start">
        <Sidebar user={user} />

        <div className="flex-1 min-w-0 max-w-3xl mx-auto lg:mx-0">
          {/* Stories */}
          <StoriesTray user={user} />

          {/* People you may know - mutual friends + shared school/college/
              university/current city/hometown, right under Stories */}
          <PeopleYouMayKnow />

          {/* Create Post */}
          <PostComposer user={user} onCreated={refresh} />

          {/* Error Message (feed load errors, not composer errors) */}
          {error && (
            <div className="oc-card mb-4 p-3 text-sm" style={{ color: 'var(--oc-danger)' }}>
              {error}
            </div>
          )}

          {/* Posts Feed */}
          {posts.length === 0 ? (
            <div className="oc-card p-8 text-center">
              <p className="oc-muted">
                {error ? 'Failed to load posts' : 'No posts yet. Be the first to post!'}
              </p>
            </div>
          ) : (
            posts.map((post) => (
              <Post
                key={post.id}
                id={post.id}
                content={post.content}
                mediaUrl={post.media_url}
                extraMedia={post.extra_media}
                userId={post.user_id}
                username={post.username}
                displayName={post.display_name}
                userAvatar={post.avatar_url}
                likesCount={post.likes_count || 0}
                commentsCount={post.comments_count || 0}
                createdAt={post.created_at}
                myReaction={post.my_reaction}
                privacy={post.privacy}
                isEdited={!!post.is_edited}
                isOwner={user?.id === post.user_id}
                currentUserId={user?.id || 0}
                shareCount={post.share_count || 0}
                sharedPost={post.shared_post}
                onReact={(type) => handleReact(post.id, type)}
                onDeleted={() => mutate((prev = []) => prev.filter((p) => p.id !== post.id))}
              />
            ))
          )}
        </div>

        <RightSidebar />
      </div>
    </div>
  );
}
