import React from 'react';
import { Skeleton } from '../Skeleton';

/**
 * Stand-in for the real <Header> while auth/user data is still loading.
 * Matches its height and slot layout so there's no layout shift once the
 * real header mounts.
 */
export function HeaderSkeleton() {
  return (
    <header
      className="sticky top-0 z-40 border-b"
      style={{ background: 'var(--oc-paper-raised)', borderColor: 'var(--oc-line)' }}
    >
      <div className="max-w-[1440px] mx-auto flex items-center gap-3 px-3 h-16">
        <Skeleton className="w-[34px] h-[34px] rounded-full shrink-0" />
        <Skeleton className="hidden sm:block w-24 h-5 rounded" />

        <div className="flex-1 max-w-md hidden md:block">
          <Skeleton className="w-full h-9 rounded-full" />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Skeleton className="hidden sm:block w-9 h-9 rounded-full" />
          <Skeleton className="hidden sm:block w-9 h-9 rounded-full" />
          <Skeleton className="hidden sm:block w-9 h-9 rounded-full" />
          <Skeleton className="hidden sm:block w-9 h-9 rounded-full" />
          <Skeleton className="w-9 h-9 rounded-full" />
        </div>
      </div>
    </header>
  );
}
