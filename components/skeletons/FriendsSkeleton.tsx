import React from 'react';
import { Skeleton } from '../Skeleton';
import { Header } from '../Header';
import type { User } from '@/hooks/useAuth';

export function PersonCardSkeleton() {
  return (
    <div className="oc-card p-4 flex items-center gap-3">
      <Skeleton className="w-14 h-14 rounded-full shrink-0" />
      <div className="flex-1 min-w-0 space-y-2">
        <Skeleton className="h-3.5 w-40 rounded" />
        <Skeleton className="h-3 w-24 rounded" />
      </div>
      <Skeleton className="w-20 h-8 rounded-full shrink-0" />
    </div>
  );
}

export function FriendsSkeleton({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={onLogout} />
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Skeleton className="h-7 w-32 rounded mb-4" />

        <div className="flex gap-2 mb-6">
          <Skeleton className="h-9 w-28 rounded-full" />
          <Skeleton className="h-9 w-32 rounded-full" />
          <Skeleton className="h-9 w-44 rounded-full" />
        </div>

        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <PersonCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
