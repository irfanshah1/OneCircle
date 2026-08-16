import React from 'react';
import { Skeleton } from '../Skeleton';
import { Header } from '../Header';
import type { User } from '@/hooks/useAuth';

export function EventCardSkeleton() {
  return (
    <div className="oc-card overflow-hidden">
      <Skeleton className="w-full h-32 rounded-none" />
      <div className="p-3 space-y-2">
        <Skeleton className="h-3 w-24 rounded" />
        <Skeleton className="h-4 w-3/4 rounded" />
        <Skeleton className="h-3 w-1/2 rounded" />
        <Skeleton className="h-8 w-full rounded-lg mt-2" />
      </div>
    </div>
  );
}

/** Mirrors app/events/page.tsx: title + create button row, tab pills, then
 *  a responsive card grid - 1 column on mobile, 2 on sm, 3 on lg, same
 *  breakpoints as the real page's grid so nothing reflows once data loads. */
export function EventsSkeleton({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={onLogout} />
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-4">
          <Skeleton className="h-7 w-28 rounded" />
          <Skeleton className="h-9 w-32 rounded-lg" />
        </div>
        <div className="flex gap-2 mb-6">
          <Skeleton className="h-9 w-24 rounded-full" />
          <Skeleton className="h-9 w-20 rounded-full" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <EventCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
