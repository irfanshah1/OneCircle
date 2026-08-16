import { useEffect, useState } from 'react';
import { HEARTBEAT_INTERVAL_MS } from '@/lib/activeStatus';
import { chatHeaders } from '@/lib/chatDevice';
import { invalidateSWRCache } from '@/hooks/useSWRLite';

export interface User {
  id: number;
  username: string;
  displayName: string;
  email: string;
  avatarUrl?: string | null;
  avatarPositionX?: number;
  avatarPositionY?: number;
  bio?: string | null;
  isVerified?: boolean;
  twoFactorEnabled?: boolean;
  role?: 'user' | 'moderator' | 'admin';
  emailVerified?: boolean;
  /** True when the profile is locked - Public is disabled for posts/stories. */
  isLocked?: boolean;
}

// The session itself lives in an httpOnly cookie set by /api/auth/login,
// /api/auth/register (and cleared by /api/auth/logout) - this hook never
// sees or stores the raw token. The browser attaches the cookie to every
// same-origin fetch() automatically, so plain `fetch('/api/...')` calls
// are already authenticated; middleware.ts is what turns that cookie into
// the Authorization header the API routes actually read.
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Each component that calls useAuth() gets independent state (this isn't
    // a Context), so every instance rehydrates on its own mount by asking
    // the server who the current session cookie belongs to - there's no
    // local token to read anymore.
    let cancelled = false;

    // Defense in depth: 'token' is dead legacy state from before the
    // httpOnly-cookie migration - nothing writes it anymore, but if a
    // stale value is still sitting in someone's browser from testing an
    // older build (or a different account), purge it now so it can't
    // silently override the real cookie session anywhere it might still
    // be read.
    localStorage.removeItem('token');

    // Non-sensitive cached copy (avatar, display name, bio) so the header
    // can paint instantly instead of waiting on the network every time.
    const cachedUser = localStorage.getItem('user');
    if (cachedUser) {
      try {
        setUser(JSON.parse(cachedUser));
      } catch {
        localStorage.removeItem('user');
      }
    }

    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.user) {
          setUser(data.user);
          localStorage.setItem('user', JSON.stringify(data.user));
        } else {
          setUser(null);
          localStorage.removeItem('user');
        }
      })
      .catch(() => {
        // Network hiccup - keep whatever cached user we already rendered.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Active-status heartbeat: pings the server every HEARTBEAT_INTERVAL_MS
  // (and immediately on mount / whenever the tab becomes visible again) so
  // users.last_active_at stays fresh while the person is actually around.
  // A backgrounded/hidden tab stops pinging, so "Active now" reflects real
  // presence rather than just an open browser tab.
  useEffect(() => {
    if (!user) return;

    const sendHeartbeat = () => {
      if (document.visibilityState !== 'visible') return;
      fetch('/api/users/heartbeat', { method: 'POST' }).catch(() => {
        // best-effort; a missed heartbeat just means the status ages out
      });
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
    document.addEventListener('visibilitychange', sendHeartbeat);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', sendHeartbeat);
    };
  }, [user]);

  const refreshUser = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.user) {
        setUser(data.user);
        localStorage.setItem('user', JSON.stringify(data.user));
      }
    } catch {
      // best-effort
    }
  };

  const login = async (identifier: string, password: string) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Login failed');
    }

    // Password was correct, but this account has 2FA enabled — no session
    // cookie has been set yet. Hand the pre-auth token back to the caller
    // (LoginForm shows a "enter your code" step) instead of logging in.
    if (data.requires2FA) {
      return { requires2FA: true as const, preauthToken: data.preauthToken as string };
    }

    // No token in the response body to store - the server already set it
    // as an httpOnly cookie we can't (and don't need to) read.
    setUser(data.user);
    localStorage.setItem('user', JSON.stringify(data.user));

    return data;
  };

  // Second step of a 2FA login: the code from an authenticator app (or a
  // backup code) plus the short-lived preauthToken from login() above.
  const verifyTwoFactor = async (preauthToken: string, code: string) => {
    const response = await fetch('/api/auth/login/verify-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preauthToken, code }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Invalid code');
    }

    setUser(data.user);
    localStorage.setItem('user', JSON.stringify(data.user));

    return data;
  };

  const register = async (
    username: string,
    displayName: string,
    email: string,
    password: string,
    confirmPassword: string,
    extra?: { birthday?: string; gender?: string }
  ) => {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        displayName,
        email,
        password,
        confirmPassword,
        birthday: extra?.birthday,
        gender: extra?.gender,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Registration failed');
    }

    setUser(data.user);
    localStorage.setItem('user', JSON.stringify(data.user));

    return data;
  };

  const logout = () => {
    // Fire-and-forget, while the session cookie is still valid: clears the
    // httpOnly session cookie itself, and separately revokes this device's
    // chat-PIN trust so the next login on this browser needs the PIN again.
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    fetch('/api/chat-security/logout', { method: 'POST', headers: chatHeaders() }).catch(() => {});
    setUser(null);
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    invalidateSWRCache('profile:');
  };

  return {
    user,
    loading,
    login,
    verifyTwoFactor,
    register,
    logout,
    refreshUser,
    isAuthenticated: !!user,
  };
}