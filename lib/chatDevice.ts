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

export function chatHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = localStorage.getItem('token');
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
  return { res, pinRequired: res.status === 428 };
}