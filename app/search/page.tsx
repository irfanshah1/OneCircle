'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { Post } from '@/components/Post';
import { Skeleton } from '@/components/Skeleton';
import { BadgeCheck, SearchX } from 'lucide-react';

// Session lives in an httpOnly cookie, bridged to an Authorization header by
// middleware.ts - don't read a stale localStorage token, nothing writes it.
function authHeaders(): Record<string, string> {
  return {};
}

function SearchPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const q = searchParams.get('q')?.trim() || '';
  const { user, logout, isAuthenticated, loading: authLoading } = useAuth();

  const [users, setUsers] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async () => {
    if (!q) {
      setUsers([]);
      setPosts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=all&limit=20`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        setError('Search failed');
        setUsers([]);
        setPosts([]);
        return;
      }
      const data = await res.json();
      setUsers(Array.isArray(data.users) ? data.users : []);
      setPosts(Array.isArray(data.posts) ? data.posts : []);
    } catch {
      setError('Search failed');
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    runSearch();
  }, [authLoading, isAuthenticated, router, runSearch]);

  const handleReact = async (postId: number, reactionType: string) => {
    const idx = posts.findIndex((p) => p.id === postId);
    if (idx === -1) return;
    const prevReaction = posts[idx].my_reaction;
    const willRemove = prevReaction === reactionType;

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              my_reaction: willRemove ? null : reactionType,
              likes_count: willRemove ? Math.max(0, p.likes_count - 1) : prevReaction ? p.likes_count : p.likes_count + 1,
            }
          : p
      )
    );

    try {
      const res = await fetch(`/api/posts/${postId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ reactionType }),
      });
      if (!res.ok) throw new Error('failed');
    } catch {
      runSearch();
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const noResults = !loading && !error && users.length === 0 && posts.length === 0;

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={handleLogout} />

      <main className="max-w-2xl mx-auto px-4 py-6">
        <h1 className="font-display text-xl font-semibold mb-4" style={{ color: 'var(--oc-ink)' }}>
          {q ? (
            <>Search results for <span style={{ color: 'var(--oc-violet)' }}>"{q}"</span></>
          ) : (
            'Search OneCircle'
          )}
        </h1>

        {!q && (
          <div className="oc-card p-8 text-center oc-muted">Type something in the search bar above to get started.</div>
        )}

        {error && (
          <div className="oc-card p-3 mb-4 text-sm" style={{ borderColor: 'var(--oc-danger)', color: 'var(--oc-danger)' }}>{error}</div>
        )}

        {loading && q && (
          <div className="space-y-4">
            <div className="oc-card p-4 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="w-11 h-11 rounded-full shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-40 rounded" />
                    <Skeleton className="h-3 w-24 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {noResults && (
          <div className="oc-card p-10 text-center flex flex-col items-center gap-2">
            <SearchX size={30} className="oc-muted" />
            <p className="font-medium">No results for "{q}"</p>
            <p className="text-sm oc-muted">Try a different name, username, or keyword.</p>
          </div>
        )}

        {!loading && users.length > 0 && (
          <section className="oc-card p-4 mb-4">
            <h2 className="font-display font-semibold mb-3" style={{ color: 'var(--oc-ink)' }}>People</h2>
            <div className="space-y-1">
              {users.map((u) => (
                <Link
                  key={u.id}
                  href={`/profile/${u.username}`}
                  className="flex items-center gap-3 px-1.5 py-2 rounded-lg hover:bg-black/5 transition-colors"
                >
                  <span className="w-12 h-12 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
                    <img
                      src={u.avatar_url || '/placeholder-user.svg'}
                      alt=""
                      className="w-full h-full object-cover"
                      style={{ objectPosition: `${u.avatar_position_x ?? 50}% ${u.avatar_position_y ?? 50}%` }}
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 font-medium truncate" style={{ color: 'var(--oc-ink)' }}>
                      {u.display_name}
                      {!!u.is_verified && <BadgeCheck size={14} style={{ color: 'var(--oc-violet)' }} />}
                    </span>
                    <span className="block text-sm oc-muted truncate">@{u.username}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {!loading && posts.length > 0 && (
          <section>
            <h2 className="font-display font-semibold mb-3 px-1" style={{ color: 'var(--oc-ink)' }}>Posts</h2>
            <div className="space-y-4">
              {posts.map((post: any) => (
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
                  commentsCount={post.comments_count || 0}
                  createdAt={post.created_at}
                  myReaction={post.my_reaction}
                  currentUserId={user?.id || 0}
                  isOwner={user?.id === post.user_id}
                  onReact={(type) => handleReact(post.id, type)}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function SearchPageFallback() {
  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <main className="max-w-2xl mx-auto px-4 py-6" />
    </div>
  );
}

// useSearchParams() opts the component that calls it out of static
// rendering unless it's wrapped in Suspense - without this boundary,
// `next build` fails to prerender /search entirely.
export default function SearchPage() {
  return (
    <Suspense fallback={<SearchPageFallback />}>
      <SearchPageInner />
    </Suspense>
  );
}
