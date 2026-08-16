import React from 'react';
import { Skeleton } from '../Skeleton';
import { Header } from '../Header';
import type { User } from '@/hooks/useAuth';
import { PostCardSkeleton } from './FeedSkeleton';

/** Saved reuses the exact <Post> component for its cards, so its loading
 *  state reuses FeedSkeleton's PostCardSkeleton too - any future change to
 *  the post card shape stays in sync here automatically. */
export function SavedSkeleton({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={onLogout} />
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-4">
        <Skeleton className="h-7 w-32 rounded mb-4" />
        <PostCardSkeleton />
        <PostCardSkeleton />
        <PostCardSkeleton />
      </div>
    </div>
  );
}
