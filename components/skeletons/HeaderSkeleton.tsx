import React from 'react';
import { Skeleton } from '../Skeleton';

/**
 * Stand-in for the real <Header> while auth/user data is still loading.
 * Mirrors both the mobile row (hamburger, logo, create/search/messages
 * icons) and the desktop row (logo+search, centered nav, right-side
 * icons+avatar) from components/Header.tsx exactly - including the same
 * h-14/h-16 breakpoint - so there's no layout shift once the real header
 * mounts, on either viewport.
 */
export function HeaderSkeleton() {
  return (
    <header
      className="sticky top-0 z-40 border-b"
      style={{ background: 'var(--oc-paper-raised)', borderColor: 'var(--oc-line)' }}
    >
      <div className="max-w-[1440px] mx-auto flex items-center gap-3 px-3 h-14 sm:h-16">
        {/* Mobile row: hamburger, logo, create/search/messages icons */}
        <Skeleton className="sm:hidden w-9 h-9 rounded-full shrink-0" />
        <div className="sm:hidden flex items-center gap-2 shrink-0">
          <Skeleton className="w-[34px] h-[34px] rounded-full shrink-0" />
          <Skeleton className="w-24 h-4 rounded" />
        </div>
        <div className="sm:hidden ml-auto flex items-center gap-1.5">
          <Skeleton className="w-9 h-9 rounded-full" />
          <Skeleton className="w-9 h-9 rounded-full" />
          <Skeleton className="w-9 h-9 rounded-full" />
        </div>

        {/* Desktop/tablet row: logo+search on the left, centered nav,
            right-side icons + avatar */}
        <div className="hidden sm:grid sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-3 flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Skeleton className="w-[34px] h-[34px] rounded-full shrink-0" />
            <Skeleton className="hidden lg:block w-24 h-5 rounded" />
            <Skeleton className="w-10 h-10 rounded-full shrink-0 ml-1" />
          </div>

          <div className="flex items-center justify-center gap-1">
            <Skeleton className="w-16 h-10 rounded-lg" />
            <Skeleton className="w-16 h-10 rounded-lg" />
            <Skeleton className="w-16 h-10 rounded-lg" />
          </div>

          <div className="flex items-center justify-end gap-2">
            <Skeleton className="w-10 h-10 rounded-full" />
            <Skeleton className="w-10 h-10 rounded-full" />
            <Skeleton className="w-9 h-9 rounded-full" />
          </div>
        </div>
      </div>
    </header>
  );
}
