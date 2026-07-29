'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Post } from './Post';
import { StoriesTray } from './StoriesTray';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { RightSidebar } from './RightSidebar';
import { FeedSkeleton } from './skeletons/FeedSkeleton';
import { useRouter } from 'next/navigation';
import { PostComposer } from './PostComposer';

export function Feed() {
  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/posts?page=1&limit=10', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Failed to fetch posts');
        setPosts([]);
      } else {
        setPosts(Array.isArray(data) ? data : []);
      }
    } catch (error: any) {
      setError('Failed to fetch posts');
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return; // wait for useAuth to hydrate from localStorage first

    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    fetchPosts();
  }, [authLoading, isAuthenticated, router, fetchPosts]);

  const handleReact = async (postId: number, reactionType: string) => {
    const idx = posts.findIndex((p) => p.id === postId);
    if (idx === -1) return;

    const prevReaction = posts[idx].my_reaction;
    const willRemove = prevReaction === reactionType;

    // Optimistic update
    setPosts((prev) =>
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
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/posts/${postId}/like`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reactionType }),
      });

      if (!response.ok) throw new Error('failed');
    } catch {
      // Revert on failure by refetching that one post's state via the full feed
      fetchPosts();
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  if (authLoading || loading || !user) {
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

          {/* Create Post */}
          <PostComposer user={user} onCreated={fetchPosts} />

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
                onDeleted={() => setPosts((prev) => prev.filter((p) => p.id !== post.id))}
              />
            ))
          )}
        </div>

        <RightSidebar />
      </div>
    </div>
  );
}
