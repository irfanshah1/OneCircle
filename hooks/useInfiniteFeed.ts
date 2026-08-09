'use client';

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

/**
 * Single implementation of "cursor-paginated list of posts, with infinite
 * scroll" - used identically by Feed.tsx (global feed), the circle page,
 * and the profile page. Before this, each of those three had its own copy
 * of fetch-page-1-and-never-fetch-again, so scrolling to the bottom of a
 * circle or a profile silently showed nothing further. Now all three:
 *  - share the same TanStack Query cache key shape, so switching tabs and
 *    coming back doesn't re-fetch data that's still fresh
 *  - dedupe concurrent requests for the same key automatically (built into
 *    React Query)
 *  - load more via the same IntersectionObserver-based `sentinelRef`
 *
 * `queryKey` should be unique per surface, e.g. ['feed', 'global'],
 * ['feed', 'circle', circleId], ['feed', 'profile', userId].
 */
export function useInfiniteFeed(opts: {
  queryKey: readonly unknown[];
  url: string; // base URL, e.g. `/api/posts` or `/api/circles/${id}/posts`
  extraParams?: Record<string, string>;
  enabled?: boolean;
}) {
  const { queryKey, url, extraParams, enabled = true } = opts;

  const query = useInfiniteQuery({
    queryKey,
    enabled,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams(extraParams);
      if (pageParam) params.set('cursor', pageParam);
      const res = await fetch(`${url}?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load posts');
      return {
        posts: (data.items ?? data.posts ?? (Array.isArray(data) ? data : [])) as any[],
        nextCursor: (data.nextCursor ?? null) as string | null,
        restricted: !!data.restricted,
      };
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const posts = query.data?.pages.flatMap((p) => p.posts) ?? [];
  const restricted = !!query.data?.pages[0]?.restricted;

  return { ...query, posts, restricted };
}

/**
 * Drop a <div ref={sentinelRef} /> after the last rendered post; this fires
 * `onIntersect` (typically `fetchNextPage`) once it scrolls near the
 * viewport, which is the "load more" trigger for all three feed surfaces.
 */
export function useLoadMoreSentinel(onIntersect: () => void, canLoadMore: boolean) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !canLoadMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) onIntersect();
      },
      { rootMargin: '600px' } // start loading before the user hits bottom
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onIntersect, canLoadMore]);

  return sentinelRef;
}

export function useInvalidateFeeds() {
  const qc = useQueryClient();
  return (queryKey: readonly unknown[]) => qc.invalidateQueries({ queryKey });
}
