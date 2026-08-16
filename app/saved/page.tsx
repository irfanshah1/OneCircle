'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bookmark } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { Post } from '@/components/Post';
import { SavedSkeleton } from '@/components/skeletons/SavedSkeleton';

interface SavedItem {
  savedId: number;
  itemType: string;
  savedAt: string;
  post?: any;
}

export default function SavedPage() {
  const { user, logout, loading: authLoading } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<SavedItem[] | null>(null);

  const load = () => {
    fetch('/api/saved')
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data) => setItems(data.items || []))
      .catch(() => setItems([]));
  };

  useEffect(() => {
    if (user) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleReact = async (postId: number, reactionType: string) => {
    setItems((prev) =>
      (prev || []).map((it) => {
        if (it.itemType !== 'post' || it.post?.id !== postId) return it;
        const willRemove = it.post.my_reaction === reactionType;
        return {
          ...it,
          post: {
            ...it.post,
            my_reaction: willRemove ? null : reactionType,
            likes_count: willRemove
              ? Math.max(0, it.post.likes_count - 1)
              : it.post.my_reaction
              ? it.post.likes_count
              : it.post.likes_count + 1,
          },
        };
      })
    );
    try {
      await fetch(`/api/posts/${postId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reactionType }),
      });
    } catch {
      load();
    }
  };

  if (authLoading || !user) {
    return <SavedSkeleton user={user} onLogout={() => { logout(); router.push('/login'); }} />;
  }

  const postItems = (items || []).filter((it) => it.itemType === 'post' && it.post);

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />

      <div className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="font-display font-bold text-2xl mb-4" style={{ color: 'var(--oc-ink)' }}>Saved</h1>

        {items === null ? (
          <div className="space-y-4">
            <div className="oc-card p-4 h-40 animate-pulse" style={{ background: 'var(--oc-paper-raised)' }} />
          </div>
        ) : postItems.length === 0 ? (
          <div className="oc-card p-10 text-center">
            <Bookmark size={32} className="mx-auto mb-3" style={{ color: 'var(--oc-ink-muted)' }} />
            <p style={{ color: 'var(--oc-ink)' }} className="font-semibold mb-1">Nothing saved yet</p>
            <p className="text-sm" style={{ color: 'var(--oc-ink-muted)' }}>
              Tap the ⋯ menu on any post and choose Save to keep it here.
            </p>
          </div>
        ) : (
          <div>
            {postItems.map(({ post }) => (
              <Post
                key={post.id}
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
                isOwner={user.id === post.user_id}
                currentUserId={user.id}
                shareCount={post.share_count || 0}
                sharedPost={post.shared_post}
                isSaved
                onSavedChange={(saved) => {
                  if (!saved) setItems((prev) => (prev || []).filter((it) => it.post?.id !== post.id));
                }}
                onReact={(type) => handleReact(post.id, type)}
                onDeleted={() => setItems((prev) => (prev || []).filter((it) => it.post?.id !== post.id))}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
