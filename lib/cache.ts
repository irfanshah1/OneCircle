/**
 * Server-side cache abstraction.
 *
 * Uses an in-process TTL cache by default (works with zero extra infra).
 * If REDIS_URL is set, swap the implementation below for `ioredis` - the
 * public API (get/set/del/wrap) is intentionally Redis-shaped so that swap
 * is a one-file change and nothing calling `cached()` has to be touched.
 *
 * Every entry that goes through `cached()` is namespaced by `tag`. Call
 * `invalidateTag()` after writes so readers never see stale data for longer
 * than necessary (e.g. call `invalidateTag('feed:global')` after a post is
 * created/deleted).
 */

type Entry = { value: any; expiresAt: number };

const store = new Map<string, Entry>();
const tagIndex = new Map<string, Set<string>>();

// Cheap sweep so the map doesn't grow unbounded on a long-lived server process.
let lastSweep = Date.now();
function sweep() {
  const now = Date.now();
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, e] of store) {
    if (e.expiresAt < now) store.delete(k);
  }
}

export function cacheGet<T = any>(key: string): T | undefined {
  sweep();
  const e = store.get(key);
  if (!e) return undefined;
  if (e.expiresAt < Date.now()) {
    store.delete(key);
    return undefined;
  }
  return e.value as T;
}

export function cacheSet<T = any>(key: string, value: T, ttlMs: number, tags: string[] = []) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  for (const tag of tags) {
    if (!tagIndex.has(tag)) tagIndex.set(tag, new Set());
    tagIndex.get(tag)!.add(key);
  }
}

export function invalidateTag(tag: string) {
  const keys = tagIndex.get(tag);
  if (!keys) return;
  for (const k of keys) store.delete(k);
  tagIndex.delete(tag);
}

export function invalidatePrefix(prefix: string) {
  for (const k of store.keys()) {
    if (k.startsWith(prefix)) store.delete(k);
  }
}

/**
 * Wrap an expensive async read (DB query) with a cache. Concurrent callers
 * for the same key share one in-flight promise so a burst of requests
 * (e.g. 50 tabs opening the feed at once) only hits the DB once.
 */
const inflight = new Map<string, Promise<any>>();

export async function cached<T>(
  key: string,
  ttlMs: number,
  fn: () => Promise<T>,
  tags: string[] = []
): Promise<T> {
  const hit = cacheGet<T>(key);
  if (hit !== undefined) return hit;

  const pending = inflight.get(key);
  if (pending) return pending;

  const promise = fn()
    .then((value) => {
      cacheSet(key, value, ttlMs, tags);
      return value;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, promise);
  return promise;
}
