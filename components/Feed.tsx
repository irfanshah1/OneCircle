'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Post } from './Post';
import { Loader2, LogOut, User, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';

export function Feed() {
  const router = useRouter();
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [postContent, setPostContent] = useState('');
  const [creatingPost, setCreatingPost] = useState(false);
  const [likedPosts, setLikedPosts] = useState<Set<number>>(new Set());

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
        setPosts(Array.isArray(data) ? data : data.posts || []);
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

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim()) return;

    setCreatingPost(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          content: postContent,
          privacy: 'public',
        }),
      });

      if (response.ok) {
        setPostContent('');
        fetchPosts();
      } else {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Failed to create post');
      }
    } catch (error) {
      setError('Failed to create post');
    } finally {
      setCreatingPost(false);
    }
  };

  const handleLike = async (postId: number) => {
    const alreadyLiked = likedPosts.has(postId);

    // Optimistic update
    setLikedPosts((prev) => {
      const newSet = new Set(prev);
      if (alreadyLiked) {
        newSet.delete(postId);
      } else {
        newSet.add(postId);
      }
      return newSet;
    });

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, likes_count: (p.likes_count || 0) + (alreadyLiked ? -1 : 1) }
          : p
      )
    );

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/posts/${postId}/like`, {
        method: alreadyLiked ? 'DELETE' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reactionType: 'like' }),
      });

      if (!response.ok) {
        // Revert on failure
        setLikedPosts((prev) => {
          const newSet = new Set(prev);
          if (alreadyLiked) {
            newSet.add(postId);
          } else {
            newSet.delete(postId);
          }
          return newSet;
        });
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? { ...p, likes_count: (p.likes_count || 0) + (alreadyLiked ? 1 : -1) }
              : p
          )
        );
      }
    } catch (error) {
      // Revert on network error too
      setLikedPosts((prev) => {
        const newSet = new Set(prev);
        if (alreadyLiked) {
          newSet.add(postId);
        } else {
          newSet.delete(postId);
        }
        return newSet;
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, likes_count: (p.likes_count || 0) + (alreadyLiked ? 1 : -1) }
            : p
        )
      );
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!user) {
    // Auth redirect is in-flight; avoid rendering user-dependent UI
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-blue-600">OneCircle</h1>

          <div className="flex-1 max-w-md mx-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 text-gray-400" size={20} />
              <input
                type="text"
                placeholder="Search..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-gray-700">{user.firstName}</span>
            <button className="text-gray-600 hover:text-gray-900">
              <User size={24} />
            </button>
            <button
              onClick={handleLogout}
              className="text-gray-600 hover:text-gray-900 flex items-center gap-2"
            >
              <LogOut size={20} />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Create Post */}
        <div className="bg-white rounded-lg shadow mb-4 p-4">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center">
              <span className="text-white font-bold">{user.firstName?.[0]}</span>
            </div>
            <input
              type="text"
              placeholder={`What's on your mind, ${user.firstName}?`}
              className="flex-1 bg-gray-100 rounded-full px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              rows={3}
            />
            <div className="flex gap-2 mt-4">
              <button
                type="button"
                className="flex-1 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-semibold transition"
              >
                📷 Photo
              </button>
              <button
                type="button"
                className="flex-1 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-semibold transition"
              >
                😊 Feeling
              </button>
              <button
                type="button"
                className="flex-1 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-semibold transition"
              >
                📍 Check in
              </button>
            </div>
            <button
              type="submit"
              disabled={creatingPost || !postContent.trim()}
              className="w-full mt-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold py-2 px-4 rounded-lg transition"
            >
              {creatingPost ? 'Posting...' : 'Post'}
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
          <div className="bg-white rounded-lg shadow p-8 text-center">
            <p className="text-gray-500">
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
              userName={`${post.first_name} ${post.last_name}`}
              userAvatar={post.avatar_url}
              likesCount={post.likes_count || 0}
              commentsCount={post.comments_count || 0}
              createdAt={post.created_at}
              isLiked={likedPosts.has(post.id)}
              onLike={() => handleLike(post.id)}
              onComment={() => {
                // Handle comment
              }}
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