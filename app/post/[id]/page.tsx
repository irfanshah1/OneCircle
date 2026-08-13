'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { Post } from '@/components/Post';

/**
 * Post permalink page - the target of "comment on your post", "mentioned
 * you", "reacted to your comment", etc. notifications (see targetHref in
 * app/notifications/page.tsx) as well as anything else that needs a
 * shareable, standalone link to a single post ("Share to OneChat", copy
 * link, and so on).
 *
 * Deliberately thin: all the actual post/comment rendering, reacting,
 * editing, and commenting logic already lives in <Post> (which itself
 * renders <CommentThread>) - this page just fetches the one post by id and
 * asks <Post> to open pre-expanded, scrolled to and highlighting
 * ?comment=<id> when that query param is present (a notification about a
 * specific comment/reply carries it).
 */

interface PostData {
  id: number;
  public_id?: string | null;
  content: string;
  media_url: string | null;
  extra_media?: { media_url: string; media_type: string }[];
  link_url: string | null;
  link_title: string | null;
  link_description: string | null;
  link_image: string | null;
  link_site_name: string | null;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  likes_count: number;
  reaction_counts?: Record<string, number>;
  comments_count: number;
  share_count: number;
  created_at: string;
  my_reaction: string | null;
  privacy: string;
  is_edited: number | boolean;
  shared_post_id?: number | null;
  shared_post?: any;
}

export default function PostPermalinkPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();

  // params.id is now a 20-char hex public id (old numeric links still work -
  // /api/posts/[id] resolves either). Don't coerce to Number here like
  // before: that turned every hex id straight into NaN and made every
  // permalink 404.
  const postId = params?.id;
  const highlightCommentId = searchParams.get('comment') ? Number(searchParams.get('comment')) : null;

  const [post, setPost] = useState<PostData | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'not_found' | 'forbidden' | 'error'>('loading');

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await fetch(`/api/posts/${postId}`);
      if (res.status === 404) return setStatus('not_found');
      if (res.status === 403) return setStatus('forbidden');
      if (!res.ok) return setStatus('error');
      setPost(await res.json());
      setStatus('ok');
    } catch {
      setStatus('error');
    }
  }, [postId]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    if (!postId) {
      setStatus('not_found');
      return;
    }
    load();
  }, [authLoading, isAuthenticated, router, postId, load]);

  const handleReact = async (type: string) => {
    if (!post) return;
    const prevReaction = post.my_reaction;
    const willRemove = prevReaction === type;
    const nextCounts: Record<string, number> = { ...(post.reaction_counts || {}) };
    if (willRemove) {
      nextCounts[type] = Math.max(0, (nextCounts[type] || 0) - 1);
    } else {
      if (prevReaction) nextCounts[prevReaction] = Math.max(0, (nextCounts[prevReaction] || 0) - 1);
      nextCounts[type] = (nextCounts[type] || 0) + 1;
    }
    setPost({
      ...post,
      my_reaction: willRemove ? null : type,
      reaction_counts: nextCounts,
      likes_count: willRemove
        ? Math.max(0, post.likes_count - 1)
        : prevReaction
        ? post.likes_count
        : post.likes_count + 1,
    });
    try {
      const res = await fetch(`/api/posts/${post.id}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reactionType: type }),
      });
      if (!res.ok) throw new Error('failed');
    } catch {
      load();
    }
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
        <div className="max-w-2xl mx-auto px-4 py-8">
          <div className="oc-card p-8 animate-pulse" style={{ height: 240 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />

      <div className="max-w-2xl mx-auto px-4 py-6">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-sm font-medium mb-4 oc-muted hover:opacity-80"
        >
          <ArrowLeft size={16} /> Back
        </button>

        {status === 'loading' && (
          <div className="oc-card p-8 animate-pulse" style={{ height: 240 }} />
        )}

        {status === 'not_found' && (
          <div className="oc-card p-8 text-center">
            <p className="oc-muted">This post isn&apos;t available anymore.</p>
            <Link href="/feed" className="oc-btn-primary inline-block mt-4 px-4 py-2 text-sm">
              Back to feed
            </Link>
          </div>
        )}

        {status === 'forbidden' && (
          <div className="oc-card p-8 text-center">
            <p className="oc-muted">You don&apos;t have permission to view this post.</p>
            <Link href="/feed" className="oc-btn-primary inline-block mt-4 px-4 py-2 text-sm">
              Back to feed
            </Link>
          </div>
        )}

        {status === 'error' && (
          <div className="oc-card p-8 text-center">
            <p className="oc-muted">Something went wrong loading this post.</p>
            <button onClick={load} className="oc-btn-ghost inline-block mt-4 px-4 py-2 text-sm">
              Try again
            </button>
          </div>
        )}

        {status === 'ok' && post && (
          <Post
            id={post.id}
            publicId={post.public_id}
            content={post.content}
            mediaUrl={post.media_url || undefined}
            extraMedia={post.extra_media || []}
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
            shareCount={post.share_count || 0}
            createdAt={post.created_at}
            myReaction={post.my_reaction}
            privacy={post.privacy}
            isEdited={!!post.is_edited}
            isOwner={user.id === post.user_id}
            currentUserId={user.id}
            sharedPost={post.shared_post}
            onReact={handleReact}
            onDeleted={() => router.push('/feed')}
            initialShowComments
            highlightCommentId={highlightCommentId}
          />
        )}
      </div>
    </div>
  );
}