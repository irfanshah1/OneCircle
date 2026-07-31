import { useEffect, useState } from 'react';
import { HEARTBEAT_INTERVAL_MS } from '@/lib/activeStatus';
import { chatHeaders } from '@/lib/chatDevice';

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
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Each component that calls useAuth() gets independent state (this isn't
    // a Context), so every instance needs to rehydrate from localStorage on
    // its own mount - both the token AND the user object.
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (storedToken) {
      setToken(storedToken);
    }
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        localStorage.removeItem('user');
      }
    }
    setLoading(false);

    // The cached user object (avatar, display name, bio) can go stale —
    // e.g. it was saved at login and the person edits their avatar later in
    // the same session, or on a different device. Silently refresh it from
    // the DB so the header always shows what's actually in the database.
    if (storedToken) {
      fetch('/api/auth/me', { headers: { Authorization: `Bearer ${storedToken}` } })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.user) {
            setUser(data.user);
            localStorage.setItem('user', JSON.stringify(data.user));
          }
        })
        .catch(() => {
          // Stale cached data is better than nothing here; ignore network errors.
        });
    }
  }, []);

  // Active-status heartbeat: pings the server every HEARTBEAT_INTERVAL_MS
  // (and immediately on mount / whenever the tab becomes visible again) so
  // users.last_active_at stays fresh while the person is actually around.
  // A backgrounded/hidden tab stops pinging, so "Active now" reflects real
  // presence rather than just an open browser tab.
  useEffect(() => {
    if (!token) return;

    const sendHeartbeat = () => {
      if (document.visibilityState !== 'visible') return;
      fetch('/api/users/heartbeat', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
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
  }, [token]);

  const refreshUser = async () => {
    const storedToken = localStorage.getItem('token');
    if (!storedToken) return;
    try {
      const res = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${storedToken}` } });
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
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Login failed');
      }

      setUser(data.user);
      setToken(data.token);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));

      return data;
    } catch (error) {
      throw error;
    }
  };

  const register = async (
    username: string,
    displayName: string,
    email: string,
    password: string,
    confirmPassword: string,
    extra?: { birthday?: string; gender?: string }
  ) => {
    try {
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
      setToken(data.token);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));

      return data;
    } catch (error) {
      throw error;
    }
  };

  const logout = () => {
    // Fire-and-forget, headers built now (while the token is still in
    // localStorage) so this device needs the chat PIN again next login -
    // trust no longer just expires on its own after a few days.
    fetch('/api/chat-security/logout', { method: 'POST', headers: chatHeaders() }).catch(() => {});
    setUser(null);
    setToken(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };

  return {
    user,
    token,
    loading,
    login,
    register,
    logout,
    refreshUser,
    isAuthenticated: !!token,
  };
}