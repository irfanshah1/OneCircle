import React from 'react';
import { Skeleton } from '../Skeleton';
import { HeaderSkeleton } from './HeaderSkeleton';

export function ProfileSkeleton() {
  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <HeaderSkeleton />
      <main className="max-w-2xl mx-auto px-4 py-6">
        <section className="oc-card overflow-hidden mb-4">
          <Skeleton className="w-full h-28 sm:h-40 rounded-none" />
          <div className="px-5 pb-5">
            <div className="flex items-end justify-between -mt-10">
              <Skeleton
                className="w-20 h-20 rounded-full shrink-0"
                style={{ border: '4px solid var(--oc-paper-raised)' }}
              />
              <Skeleton className="w-28 h-9 rounded-full mb-1" />
            </div>
            <Skeleton className="h-5 w-48 rounded mt-3" />
            <Skeleton className="h-3.5 w-32 rounded mt-2" />
            <Skeleton className="h-3.5 w-full rounded mt-3" />
            <Skeleton className="h-3.5 w-2/3 rounded mt-2" />
          </div>
        </section>

        <div className="flex gap-2 mb-4">
          <Skeleton className="h-9 w-20 rounded-full" />
          <Skeleton className="h-9 w-20 rounded-full" />
          <Skeleton className="h-9 w-20 rounded-full" />
          <Skeleton className="h-9 w-20 rounded-full" />
        </div>

        {[0, 1].map((i) => (
          <div key={i} className="oc-card mb-4 p-4">
            <div className="flex items-center gap-3 mb-3">
              <Skeleton className="w-10 h-10 rounded-full shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-32 rounded" />
                <Skeleton className="h-3 w-20 rounded" />
              </div>
            </div>
            <Skeleton className="h-3.5 w-full rounded mb-2" />
            <Skeleton className="h-3.5 w-2/3 rounded" />
          </div>
        ))}
      </main>
    </div>
  );
}
