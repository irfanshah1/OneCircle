import { useEffect, useRef, useState } from 'react';

// -----------------------------------------------------------------------
// OneCircle "active status" system
//
// Source of truth: users.last_active_at (already in the schema). It's
// stamped on login and on the /api/users/heartbeat ping the client sends
// while a session is open.
//
// The DB session runs with `time_zone = "+00:00"` (see the phpMyAdmin
// dump header), so every DATETIME column — including last_active_at — is
// written and read as UTC. MySQL hands that back as a bare
// "YYYY-MM-DD HH:MM:SS" string with no offset, and JS's Date parser treats
// space-separated strings like that as *local* time, not UTC. We correct
// for that here so the "online" check and the on-screen label are correct
// no matter what timezone the server or the visitor's browser is in.
//
// OneCircle's audience is Bangladesh, so display is pinned to Asia/Dhaka
// regardless of the viewer's own device timezone — same as the old PHP
// site's date_default_timezone_set('Asia/Dhaka').
// -----------------------------------------------------------------------

const DHAKA_TZ = 'Asia/Dhaka';

/** Someone is shown as "online" if we've heard from them within this window. */
export const ONLINE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

/** How often the client re-pings the heartbeat endpoint while active. */
export const HEARTBEAT_INTERVAL_MS = 15 * 1000; // 15 seconds

/** How often status-bearing lists/profiles silently re-fetch, so "Active
 *  now" / online dots update on their own instead of only on page reload.
 *  Kept as low as is reasonable for a polling (non-websocket) system -
 *  going much faster starts to strain the DB connection pool and gains
 *  little, since the heartbeat itself only ticks every HEARTBEAT_INTERVAL_MS. */
export const ACTIVE_STATUS_POLL_MS = 5 * 1000; // 5 seconds

function parseDbTimestamp(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;

  let iso = value.includes('T') ? value : value.replace(' ', 'T');
  if (!/Z$|[+-]\d\d:\d\d$/.test(iso)) iso += 'Z'; // stamp it as UTC
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

export function isOnline(lastActiveAt: string | Date | null | undefined): boolean {
  const d = parseDbTimestamp(lastActiveAt);
  if (!d) return false;
  return Date.now() - d.getTime() < ONLINE_THRESHOLD_MS;
}

/** Milliseconds since last activity. Never-active users sort to the very end. */
export function msSinceActive(lastActiveAt: string | Date | null | undefined): number {
  const d = parseDbTimestamp(lastActiveAt);
  if (!d) return Infinity;
  return Date.now() - d.getTime();
}

/**
 * Orders a list so online people are on top, and among everyone else the
 * most recently active come first — i.e. longer-inactive users sink lower.
 * This single comparator produces both groupings at once, since "online"
 * is just "very small time since active".
 */
export function sortByRecentActivity<T extends { last_active_at?: string | Date | null }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => msSinceActive(a.last_active_at) - msSinceActive(b.last_active_at));
}

const dhakaTimeFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: DHAKA_TZ,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const dhakaDateFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: DHAKA_TZ,
  month: 'short',
  day: 'numeric',
});
// en-CA gives a stable YYYY-MM-DD, handy for same-day/yesterday comparisons.
const dhakaDayKeyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: DHAKA_TZ });

/** e.g. "Active now", "Active 12m ago", "Active today at 11:42 PM", "Active on Jul 20" */
export function formatLastActive(lastActiveAt: string | Date | null | undefined): string {
  const d = parseDbTimestamp(lastActiveAt);
  if (!d) return '';

  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  if (diffMs < ONLINE_THRESHOLD_MS) return 'Active now';

  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 60) return `Active ${diffMins}m ago`;

  const diffHours = Math.floor(diffMs / 3600000);
  if (diffHours < 24) return `Active ${diffHours}h ago`;

  const todayKey = dhakaDayKeyFmt.format(now);
  const dateKey = dhakaDayKeyFmt.format(d);
  if (dateKey === todayKey) return `Active today at ${dhakaTimeFmt.format(d)}`;

  const yesterdayKey = dhakaDayKeyFmt.format(new Date(now.getTime() - 86400000));
  if (dateKey === yesterdayKey) return `Active yesterday at ${dhakaTimeFmt.format(d)}`;

  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays < 7) return `Active ${diffDays}d ago`;

  return `Active on ${dhakaDateFmt.format(d)}`;
}

export interface ActiveStatus {
  online: boolean;
  label: string;
}

export function getActiveStatus(lastActiveAt: string | Date | null | undefined): ActiveStatus {
  return { online: isOnline(lastActiveAt), label: formatLastActive(lastActiveAt) };
}

/**
 * Client-side hook: recomputes the online/label pair on an interval so
 * "Active now" correctly flips to "Active 5m ago" etc. without a refetch.
 */
export function useActiveStatus(
  lastActiveAt: string | Date | null | undefined,
  tickMs = 30000
): ActiveStatus {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return getActiveStatus(lastActiveAt);
}

// -----------------------------------------------------------------------
// Global polling bus
//
// Instead of every page rolling its own setInterval + visibilitychange
// boilerplate, there's a single app-wide timer here. Any component - now
// or in any page added later - opts in with one line:
//
//   useActiveStatusPolling(refetchSomething);
//
// and it automatically joins the shared clock: fires once immediately,
// then every ACTIVE_STATUS_POLL_MS while the tab is visible, and again
// the instant the tab regains focus after being backgrounded. All
// subscribers across the whole app share the one timer, so adding more
// live pages doesn't add more intervals.
// -----------------------------------------------------------------------

type PollListener = () => void;
const pollListeners = new Set<PollListener>();
let pollTimer: ReturnType<typeof setInterval> | null = null;

function ensureGlobalPollTimer() {
  if (pollTimer || typeof window === 'undefined') return;
  pollTimer = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    pollListeners.forEach((fn) => fn());
  }, ACTIVE_STATUS_POLL_MS);
}

/**
 * Subscribes `callback` to the shared active-status polling clock. Use this
 * for anything that should refresh live (friend lists, profile headers,
 * conversation status, etc.) instead of writing a bespoke interval.
 */
export function useActiveStatusPolling(callback: () => void): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    ensureGlobalPollTimer();
    const fire = () => callbackRef.current();
    pollListeners.add(fire);
    fire(); // immediate first load, don't wait a full interval

    const onVisible = () => {
      if (document.visibilityState === 'visible') fire();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      pollListeners.delete(fire);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
