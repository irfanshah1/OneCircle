import React from 'react';
import { Skeleton } from '../Skeleton';
import { Header } from '../Header';
import type { User } from '@/hooks/useAuth';

export function NotificationRowSkeleton() {
  return (
    <div className="oc-card p-3 flex items-center gap-3">
      <div className="relative shrink-0">
        <Skeleton className="w-11 h-11 rounded-full" />
        <span
          className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2"
          style={{ background: 'var(--oc-line)', borderColor: 'var(--oc-paper-raised)' }}
        />
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        <Skeleton className="h-3.5 w-3/4 rounded" />
        <Skeleton className="h-2.5 w-16 rounded" />
      </div>
    </div>
  );
}

export function NotificationsSkeleton({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={onLogout} />
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Skeleton className="h-7 w-40 rounded mb-4" />
        <div className="space-y-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <NotificationRowSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
