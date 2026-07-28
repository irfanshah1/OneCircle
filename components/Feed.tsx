'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Post } from './Post';
import { StoriesTray } from './StoriesTray';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { RightSidebar } from './RightSidebar';
import { Image as ImageIcon, X as XIcon } from 'lucide-react';
import { FeedSkeleton } from './skeletons/FeedSkeleton';
import { useRouter } from 'next/navigation';
import { AudienceSelector, AudienceValue } from './AudienceSelector';

export function Feed() {
  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [postContent, setPostContent] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [creatingPost, setCreatingPost] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [audience, setAudience] = useState<AudienceValue>({ visibility: 'public', userIds: [], listIds: [] });
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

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

  const handlePickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    setImageFile(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim() && !imageFile) return;

    setCreatingPost(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      let mediaUrl: string | null = null;

      if (imageFile) {
        setUploadingImage(true);
        const formData = new FormData();
        formData.append('file', imageFile);
        formData.append('type', 'posts');
        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        setUploadingImage(false);
        if (!uploadRes.ok) {
          const d = await uploadRes.json().catch(() => ({}));
          setError(d.error || 'Failed to upload image');
          setCreatingPost(false);
          return;
        }
        const uploadData = await uploadRes.json();
        mediaUrl = uploadData.url;
      }

      const response = await fetch('/api/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          content: postContent,
          mediaUrl,
          privacy: audience.visibility,
          audienceUserIds: audience.userIds,
          audienceListIds: audience.listIds,
        }),
      });

      if (response.ok) {
        setPostContent('');
        clearImage();
        setComposerOpen(false);
        setAudience({ visibility: 'public', userIds: [], listIds: [] });
        fetchPosts();
      } else {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Failed to create post');
      }
    } catch (error) {
      setError('Failed to create post');
    } finally {
      setCreatingPost(false);
      setUploadingImage(false);
    }
  };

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
          <div className="oc-card mb-4 p-4">
            {!composerOpen ? (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
                  {user.avatarUrl ? (
                    <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center font-bold" style={{ color: 'var(--oc-ink-muted)' }}>
                      {user.displayName?.[0]}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setComposerOpen(true);
                    setTimeout(() => textareaRef.current?.focus(), 0);
                  }}
                  className="oc-input flex-1 rounded-full px-4 py-2.5 text-left text-sm"
                  style={{ color: 'var(--oc-ink-muted)' }}
                >
                  What's on your mind, {user.displayName?.split(' ')[0]}?
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreatePost}>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-display font-semibold" style={{ color: 'var(--oc-ink)' }}>
                    Create post
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setComposerOpen(false);
                      setPostContent('');
                      clearImage();
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center"
                    style={{ background: 'var(--oc-line)' }}
                    aria-label="Close"
                  >
                    <XIcon size={16} />
                  </button>
                </div>

                <div className="mb-3">
                  <AudienceSelector value={audience} onChange={setAudience} />
                </div>

                <div className="flex items-start gap-3 mb-3">
                  <div className="w-10 h-10 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
                    {user.avatarUrl ? (
                      <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="w-full h-full flex items-center justify-center font-bold" style={{ color: 'var(--oc-ink-muted)' }}>
                        {user.displayName?.[0]}
                      </span>
                    )}
                  </div>
                  <textarea
                    ref={textareaRef}
                    value={postContent}
                    onChange={(e) => setPostContent(e.target.value)}
                    placeholder={`What's on your mind, ${user.displayName?.split(' ')[0]}?`}
                    className="flex-1 resize-none bg-transparent focus:outline-none text-lg pt-1.5"
                    style={{ color: 'var(--oc-ink)' }}
                    rows={imagePreview ? 2 : 4}
                  />
                </div>

                {imagePreview && (
                  <div className="relative mb-3 rounded-lg overflow-hidden" style={{ background: 'var(--oc-line)' }}>
                    <img src={imagePreview} alt="Selected" className="w-full max-h-72 object-cover" />
                    <button
                      type="button"
                      onClick={clearImage}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center text-sm"
                      aria-label="Remove image"
                    >
                      ×
                    </button>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePickImage}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 mb-3 rounded-xl border text-sm font-semibold"
                  style={{ borderColor: 'var(--oc-line)', color: 'var(--oc-ink)' }}
                >
                  <ImageIcon size={20} style={{ color: 'var(--oc-teal)' }} />
                  Photo
                </button>

                {error && <p className="text-sm mb-3" style={{ color: 'var(--oc-danger)' }}>{error}</p>}

                <button
                  type="submit"
                  disabled={creatingPost || (!postContent.trim() && !imageFile)}
                  className="oc-btn-primary w-full py-2.5 text-sm"
                >
                  {uploadingImage ? 'Uploading image…' : creatingPost ? 'Posting…' : 'Post'}
                </button>
              </form>
            )}
          </div>

          {/* Error Message (feed load errors, not composer errors) */}
          {!composerOpen && error && (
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
