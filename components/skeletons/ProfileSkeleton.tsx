import React from 'react';
import { Skeleton } from '../Skeleton';
import { Header } from '../Header';
import type { User } from '@/hooks/useAuth';

export function ProfileSkeleton({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={onLogout} />
      <main className="max-w-5xl mx-auto px-4 py-6">
        {/* Cover + avatar + name + sub-nav, mirroring the real profile header */}
        <section className="oc-card overflow-hidden mb-4">
          <div className="oc-skeleton-dots w-full h-48 sm:h-64 md:h-80 rounded-none" aria-hidden="true" />
          <div className="px-5 pb-5">
            <div className="flex items-end justify-between -mt-12 sm:-mt-14">
              <Skeleton
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-full shrink-0"
                style={{ border: '4px solid var(--oc-paper-raised)' }}
              />
              <Skeleton className="w-28 h-9 rounded-full mb-1" />
            </div>
            <Skeleton className="h-5 w-52 rounded mt-3" />
            <Skeleton className="h-3.5 w-32 rounded mt-2" />
            <Skeleton className="h-3.5 w-24 rounded mt-2" />
            <div className="flex gap-4 mt-3">
              <Skeleton className="h-3.5 w-20 rounded" />
              <Skeleton className="h-3.5 w-20 rounded" />
              <Skeleton className="h-3.5 w-20 rounded" />
            </div>
            <div className="flex gap-1 mt-4 pt-3" style={{ borderTop: '1px solid var(--oc-line)' }}>
              <Skeleton className="h-8 w-16 rounded-full" />
              <Skeleton className="h-8 w-16 rounded-full" />
              <Skeleton className="h-8 w-16 rounded-full" />
            </div>
          </div>
        </section>

        {/* Two-column body: Intro card on the left, composer + posts on the right */}
        <div className="flex flex-col lg:flex-row gap-4 items-start">
          <aside className="w-full lg:w-[340px] shrink-0 space-y-4 order-2 lg:order-1">
            <div className="oc-card p-5">
              <Skeleton className="h-4 w-16 rounded mb-4" />
              <div className="space-y-3">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-2.5">
                    <Skeleton className="w-4 h-4 rounded shrink-0" />
                    <Skeleton className="h-3.5 flex-1 rounded" />
                  </div>
                ))}
              </div>
            </div>
            <div className="oc-card p-5">
              <Skeleton className="h-4 w-20 rounded mb-3" />
              <div className="grid grid-cols-3 gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="aspect-square rounded-lg" />
                ))}
              </div>
            </div>
          </aside>

          <div className="flex-1 min-w-0 w-full order-1 lg:order-2 space-y-4">
            <div className="oc-card p-4 flex items-center gap-3">
              <Skeleton className="w-10 h-10 rounded-full shrink-0" />
              <Skeleton className="h-9 flex-1 rounded-full" />
            </div>
            {[0, 1].map((i) => (
              <div key={i} className="oc-card p-4">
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
          </div>
        </div>
      </main>
    </div>
  );
}
