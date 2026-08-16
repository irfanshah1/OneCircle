import React from 'react';
import { Skeleton } from '../Skeleton';
import { Header } from '../Header';
import type { User } from '@/hooks/useAuth';

/** Mirrors app/memories/page.tsx: Header, page title, then 1-2 memory
 *  cards shaped like a simplified post (avatar+meta, media block, caption).
 *  Same max-w-3xl container on both desktop and mobile since the real page
 *  doesn't change layout at any breakpoint. */
export function MemoryCardSkeleton() {
  return (
    <div className="oc-card p-4">
      <div className="flex items-center gap-2 mb-3">
        <Skeleton className="w-9 h-9 rounded-full shrink-0" />
        <Skeleton className="h-3.5 w-40 rounded" />
      </div>
      <Skeleton className="w-full h-64 rounded-xl mb-3" />
      <Skeleton className="h-3.5 w-3/4 rounded mb-4" />
      <div className="flex gap-2">
        <Skeleton className="flex-1 h-9 rounded-lg" />
        <Skeleton className="flex-1 h-9 rounded-lg" />
      </div>
    </div>
  );
}

export function MemoriesSkeleton({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={onLogout} />
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-4">
        <Skeleton className="h-7 w-40 rounded" />
        <Skeleton className="h-4 w-64 rounded mb-2" />
        <MemoryCardSkeleton />
        <MemoryCardSkeleton />
      </div>
    </div>
  );
}
