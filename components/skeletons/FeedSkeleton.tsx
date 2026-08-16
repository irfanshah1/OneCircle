import React from 'react';
import { Skeleton } from '../Skeleton';
import { Header } from '../Header';
import type { User } from '@/hooks/useAuth';

export function PostCardSkeleton() {
  return (
    <div className="oc-card mb-4 p-4">
      <div className="flex items-center gap-3 mb-3">
        <Skeleton className="w-10 h-10 rounded-full shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-32 rounded" />
          <Skeleton className="h-3 w-20 rounded" />
        </div>
      </div>
      <div className="space-y-2 mb-3">
        <Skeleton className="h-3.5 w-full rounded" />
        <Skeleton className="h-3.5 w-4/5 rounded" />
      </div>
      <Skeleton className="w-full h-56 rounded-xl mb-3" />
      <div className="flex items-center gap-4 pb-3 mb-2" style={{ borderBottom: '1px solid var(--oc-line)' }}>
        <Skeleton className="h-3 w-14 rounded" />
        <Skeleton className="h-3 w-14 rounded ml-auto" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="flex-1 h-8 rounded-lg" />
        <Skeleton className="flex-1 h-8 rounded-lg" />
        <Skeleton className="flex-1 h-8 rounded-lg" />
      </div>
    </div>
  );
}

export function FeedSkeleton({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={onLogout} />

      <div className="max-w-[1440px] mx-auto px-3 py-6 flex gap-6 items-start">
        {/* Left rail */}
        <aside className="hidden lg:block w-64 shrink-0">
          <div className="space-y-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 px-2 py-2">
                <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                <Skeleton className="h-3.5 flex-1 rounded" />
              </div>
            ))}
          </div>
        </aside>

        {/* Main column */}
        <div className="flex-1 min-w-0 max-w-3xl mx-auto lg:mx-0">
          {/* Stories tray */}
          <div className="oc-card mb-4 p-3">
            <div className="flex gap-2.5 overflow-hidden">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="flex-shrink-0 w-28 h-48 rounded-xl" />
              ))}
            </div>
          </div>

          {/* Composer */}
          <div className="oc-card mb-4 p-4 flex items-center gap-3">
            <Skeleton className="w-10 h-10 rounded-full shrink-0" />
            <Skeleton className="flex-1 h-10 rounded-full" />
          </div>

          <PostCardSkeleton />
          <PostCardSkeleton />
          <PostCardSkeleton />
        </div>

        {/* Right rail */}
        <aside className="hidden xl:block w-72 shrink-0">
          <div className="space-y-1">
            <Skeleton className="h-3.5 w-28 rounded mb-3" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-2.5 px-1 py-1.5">
                <Skeleton className="w-11 h-11 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-3/4 rounded" />
                  <Skeleton className="h-2.5 w-1/2 rounded" />
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
