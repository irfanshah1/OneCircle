'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Post } from './Post';
import { StoriesTray } from './StoriesTray';
import { Header } from './Header';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

export function Feed() {
  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [postContent, setPostContent] = useState('');
  const [creatingPost, setCreatingPost] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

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
          privacy: 'public',
        }),
      });

      if (response.ok) {
        setPostContent('');
        clearImage();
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

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin " style={{ color: "var(--oc-violet)" }} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin " style={{ color: "var(--oc-violet)" }} />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={handleLogout} />

      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Stories */}
        <StoriesTray user={user} />

        {/* Create Post */}
        <div className="oc-card mb-4 p-4">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center overflow-hidden">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-white font-bold">{user.displayName?.[0]}</span>
              )}
            </div>
            <input
              type="text"
              placeholder={`What's on your mind, ${user.displayName}?`}
              className="oc-input flex-1 rounded-full px-4 py-2"
              onClick={() => document.getElementById('postForm')?.focus()}
              readOnly
            />
          </div>

          <form onSubmit={handleCreatePost} className="border-t border-gray-200 pt-4">
            <textarea
              id="postForm"
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Share what you're thinking..."
              className="oc-input w-full px-4 py-2 resize-none"
              rows={3}
            />

            {imagePreview && (
              <div className="relative mt-3 rounded-lg overflow-hidden bg-gray-100">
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

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 py-2 oc-muted hover:bg-black/5 rounded-lg font-semibold transition"
              >
                📷 Photo
              </button>
            </div>
            <button
              type="submit"
              disabled={creatingPost || (!postContent.trim() && !imageFile)}
              className="oc-btn-primary w-full mt-4 py-2 px-4"
            >
              {uploadingImage ? 'Uploading image...' : creatingPost ? 'Posting...' : 'Post'}
            </button>
          </form>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            <p>{error}</p>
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
              username={post.username}
              displayName={post.display_name}
              userAvatar={post.avatar_url}
              likesCount={post.likes_count || 0}
              commentsCount={post.comments_count || 0}
              createdAt={post.created_at}
              myReaction={post.my_reaction}
              onReact={(type) => handleReact(post.id, type)}
              onShare={() => {
                // Handle share
              }}
            />
          ))
        )}
      </div>
    </div>
  );
}
