'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, X, Share2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { FormattedText } from '@/lib/richText';
import { OptimizedImage } from '@/components/OptimizedImage';
import { MemoriesSkeleton } from '@/components/skeletons/MemoriesSkeleton';

interface MemoryPost {
  id: number;
  public_id: string | null;
  content: string;
  media_url: string | null;
  extra_media?: { media_url: string; media_type: string }[];
  post_type: string;
  created_at: string;
  years_ago: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

function yearsAgoLabel(n: number) {
  return `${n} year${n !== 1 ? 's' : ''} ago`;
}

function MemoryCard({ post, onHidden }: { post: MemoryPost; onHidden: () => void }) {
  const [sharing, setSharing] = useState(false);
  const [shared, setShared] = useState(false);
  const [hiding, setHiding] = useState(false);
  const media = post.media_url ? [{ media_url: post.media_url, media_type: 'image' }] : post.extra_media || [];

  // Reuses the same share flow every other "share to your timeline" action
  // in the app goes through (POST /api/posts with sharePostId) - a memory
  // reshare is just a normal share post whose original happens to be
  // yours, so it renders in Post.tsx and shows up in the feed exactly like
  // any other share, Facebook "On This Day" style.
  const reshareToTimeline = async () => {
    if (sharing || shared) return;
    setSharing(true);
    try {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sharePostId: post.id,
          shareCaption: `On this day, ${yearsAgoLabel(post.years_ago)} \u{1F4AD}`,
          privacy: 'public',
        }),
      });
      if (res.ok) setShared(true);
    } finally {
      setSharing(false);
    }
  };

  const hide = async () => {
    if (hiding) return;
    setHiding(true);
    try {
      await fetch(`/api/memories/${post.id}/hide`, { method: 'POST' });
      onHidden();
    } catch {
      setHiding(false);
    }
  };

  return (
    <div className="oc-card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{ background: 'var(--oc-violet)' }}
          >
            <Clock size={16} color="#fff" />
          </span>
          <div>
            <p className="text-sm font-semibold" style={{ color: 'var(--oc-ink)' }}>{yearsAgoLabel(post.years_ago)}</p>
            <p className="text-xs" style={{ color: 'var(--oc-ink-muted)' }}>
              {new Date(post.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
        </div>
        <button
          onClick={hide}
          disabled={hiding}
          aria-label="Hide this memory"
          title="Not interested in this one"
          style={{ color: 'var(--oc-ink-muted)' }}
        >
          <X size={18} />
        </button>
      </div>

      {post.content && (
        <FormattedText text={post.content} className="mb-3 whitespace-pre-wrap" style={{ color: 'var(--oc-ink)' }} />
      )}

      {media.length > 0 && (
        <div className="relative w-full h-64 rounded-xl overflow-hidden mb-3" style={{ background: 'var(--oc-line)' }}>
          {media[0].media_type === 'video' ? (
            <video src={media[0].media_url} className="w-full h-full object-cover" controls />
          ) : (
            <OptimizedImage src={media[0].media_url} alt="" className="object-cover" />
          )}
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={reshareToTimeline}
          disabled={sharing || shared}
          className="oc-btn-primary flex-1 flex items-center justify-center gap-2 py-2 text-sm"
        >
          <Share2 size={16} />
          {shared ? 'Shared to your timeline' : sharing ? 'Sharing…' : 'Share to your timeline'}
        </button>
      </div>
    </div>
  );
}

export default function MemoriesPage() {
  const { user, logout, loading: authLoading } = useAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<MemoryPost[] | null>(null);

  useEffect(() => {
    if (!user) return;
    fetch('/api/memories')
      .then((res) => (res.ok ? res.json() : { posts: [] }))
      .then((data) => setPosts(data.posts || []))
      .catch(() => setPosts([]));
  }, [user]);

  if (authLoading || !user) {
    return <MemoriesSkeleton user={user} onLogout={() => { logout(); router.push('/login'); }} />;
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />

      <div className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>Memories</h1>
        <p className="text-sm mb-6" style={{ color: 'var(--oc-ink-muted)' }}>
          Your posts from this day in past years.
        </p>

        {posts === null ? (
          <div className="space-y-4">
            <div className="oc-card p-4 h-64 animate-pulse" style={{ background: 'var(--oc-paper-raised)' }} />
          </div>
        ) : posts.length === 0 ? (
          <div className="oc-card p-10 text-center">
            <Clock size={32} className="mx-auto mb-3" style={{ color: 'var(--oc-ink-muted)' }} />
            <p style={{ color: 'var(--oc-ink)' }} className="font-semibold mb-1">No memories today</p>
            <p className="text-sm" style={{ color: 'var(--oc-ink-muted)' }}>
              Come back on the anniversary of a post to see it resurface here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <MemoryCard
                key={post.id}
                post={post}
                onHidden={() => setPosts((prev) => (prev || []).filter((p) => p.id !== post.id))}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
