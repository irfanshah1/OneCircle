'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// Module-level cache: survives across component unmounts/remounts (e.g. tab
// switches, back/forward nav) for as long as the JS bundle is alive, which is
// the whole point - it's what makes a second visit to a profile feel instant
// instead of re-showing a loading spinner every single time.
const cache = new Map<string, { data: any; ts: number }>();
const inflight = new Map<string, Promise<any>>();

const DEFAULT_TTL_MS = 30_000;

export function invalidateSWRCache(keyPrefix: string) {
  for (const key of cache.keys()) {
    if (key.startsWith(keyPrefix)) cache.delete(key);
  }
}

export function primeSWRCache(key: string, data: any) {
  cache.set(key, { data, ts: Date.now() });
}

interface Options {
  ttlMs?: number;
  enabled?: boolean;
}

/**
 * key: null disables the fetch (e.g. waiting on auth). fetcher must be stable
 * (wrap in useCallback) or accept the re-creation cost each render.
 */
export function useSWRLite<T = any>(
  key: string | null,
  fetcher: () => Promise<T>,
  options: Options = {}
) {
  const { ttlMs = DEFAULT_TTL_MS, enabled = true } = options;
  const cached = key ? cache.get(key) : undefined;

  const [data, setData] = useState<T | undefined>(cached?.data);
  // Only show a blocking "loading" state the very first time this key has
  // never been fetched. Every subsequent visit renders the cached data
  // immediately and revalidates silently.
  const [loading, setLoading] = useState(!cached && !!key && enabled);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const load = useCallback(
    async (force = false) => {
      if (!key || !enabled) return;
      const fresh = cache.get(key);
      if (!force && fresh && Date.now() - fresh.ts < ttlMs) {
        setData(fresh.data);
        setLoading(false);
        return;
      }

      let promise = inflight.get(key);
      if (!promise) {
        promise = fetcherRef.current();
        inflight.set(key, promise);
        promise.finally(() => inflight.delete(key));
      }

      try {
        const result = await promise;
        cache.set(key, { data: result, ts: Date.now() });
        setData(result);
        setError(null);
      } catch (e: any) {
        setError(e?.message || 'Failed to load');
      } finally {
        setLoading(false);
      }
    },
    [key, enabled, ttlMs]
  );

  useEffect(() => {
    if (!key || !enabled) return;
    const hasCached = cache.has(key);
    setData(cache.get(key)?.data);
    setLoading(!hasCached);
    // Always revalidate in the background, even when serving cached data
    // instantly - this is the "stale" part of stale-while-revalidate.
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  const mutate = useCallback(
    (updater: T | ((prev: T | undefined) => T)) => {
      const next = typeof updater === 'function' ? (updater as any)(data) : updater;
      setData(next);
      if (key) cache.set(key, { data: next, ts: Date.now() });
    },
    [data, key]
  );

  return { data, loading, error, refresh: () => load(true), mutate };
}
