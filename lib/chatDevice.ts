// Every browser gets one random, persistent device id (stored in
// localStorage, never expires client-side). Combined server-side with the
// account, this is the (user, device) pair the chat-lock PIN system trusts
// indefinitely - until the person logs out (which revokes it) or clears
// their browser's storage (which throws away the device id itself) - see
// lib/chatSecurity.ts.

const DEVICE_ID_KEY = 'onechat_device_id';

export function getDeviceId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`).replace(/-/g, '');
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

// The session lives only in the httpOnly `oc_session` cookie now (see
// lib/auth.ts) - the browser attaches it automatically, and middleware.ts
// bridges it into a real Authorization header server-side. This used to
// also read a `token` out of localStorage and send it as an explicit
// Authorization header, which is legacy from before that migration and
// nothing writes to it anymore. Left in, it was actively dangerous: if a
// stale token from a *different* account ever ended up in localStorage
// (e.g. from testing multiple accounts in one browser), every chat
// request - conversation list, messages, the PIN gate - would silently
// authenticate as that other account instead of whoever is actually
// logged in via cookie. Do not resurrect this.
export function chatHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'X-Device-Id': getDeviceId(),
    ...extra,
  };
}

/** Fetch wrapper for chat endpoints. Resolves to { res, pinRequired }, so
 *  callers can pop the PIN modal on a 428 without a hardcoded status check
 *  scattered everywhere. */
export async function chatFetch(input: string, init?: RequestInit): Promise<{ res: Response; pinRequired: boolean }> {
  const res = await fetch(input, {
    ...init,
    headers: { ...chatHeaders(), ...(init?.headers || {}) },
  });
  const pinRequired = res.status === 428;
  // Remember this across every chat-surface caller (Header, MessagesRail,
  // PinGate, ...) so background pollers - unread-count in particular -
  // can stop hammering the API with requests that are guaranteed to keep
  // 428ing every 5s until the person actually unlocks OneChat. See
  // isChatLocked()/onChatLockChanged() below.
  setChatLocked(pinRequired);
  return { res, pinRequired };
}

// -----------------------------------------------------------------------
// Shared "is OneChat currently PIN-locked" flag + tiny event bus.
//
// Background pollers (Header's and MessagesRail's unread-count badge
// fetch) used to call chatFetch on a blind 5s timer with no idea whether
// the device was PIN-locked, so once a device's 7-day trust window
// expired they'd retry a request that was guaranteed to 428 forever,
// every 5 seconds, on every page, logging a failed network request each
// time - pure noise and wasted round trips until the person happened to
// open /messages and clear the PinGate. Pollers now skip the request
// entirely while locked, and PinGate calls markChatUnlocked() the moment
// the person clears the gate so any paused poller resumes immediately
// instead of waiting for its next tick.
// -----------------------------------------------------------------------
let chatLocked = false;
const lockListeners = new Set<(locked: boolean) => void>();

function setChatLocked(locked: boolean): void {
  if (locked === chatLocked) return;
  chatLocked = locked;
  lockListeners.forEach((fn) => fn(chatLocked));
}

export function isChatLocked(): boolean {
  return chatLocked;
}

/** Called by PinGate once status/verify/setup confirms the device is
 *  unlocked, so paused pollers don't have to wait out their own interval. */
export function markChatUnlocked(): void {
  setChatLocked(false);
}

/** Subscribe to lock/unlock transitions. Returns an unsubscribe function. */
export function onChatLockChanged(fn: (locked: boolean) => void): () => void {
  lockListeners.add(fn);
  return () => lockListeners.delete(fn);
}