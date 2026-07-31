'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

export function LoginForm() {
  const router = useRouter();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(identifier, password);
      router.push('/feed');
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10" style={{ background: 'var(--oc-paper)' }}>
      <div className="w-full max-w-sm">
        <Link href="/" className="flex items-center justify-center gap-2 mb-6">
          <span className="oc-logo-mark" aria-hidden="true" />
          <span className="font-display font-semibold text-xl" style={{ color: 'var(--oc-ink)' }}>
            OneCircle
          </span>
        </Link>

        <div className="oc-card p-6 sm:p-8">
          <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
            Log in
          </h1>
          <p className="text-sm mb-6" style={{ color: 'var(--oc-ink-muted)' }}>
            Welcome back to your circle.
          </p>

          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <div
                className="text-sm px-3 py-2 rounded-lg"
                style={{ background: 'rgba(230,72,75,0.1)', color: 'var(--oc-danger)' }}
              >
                {error}
              </div>
            )}

            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Username or email"
              autoComplete="username"
              required
              className="oc-input w-full px-4 py-2.5 text-sm"
            />

            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              autoComplete="current-password"
              required
              className="oc-input w-full px-4 py-2.5 text-sm"
            />

            <div className="flex justify-end">
              <Link href="/forgot-password" className="text-xs font-semibold" style={{ color: 'var(--oc-ink-muted)' }}>
                Forgot password?
              </Link>
            </div>

            <button type="submit" disabled={loading} className="oc-btn-primary w-full py-2.5 text-sm">
              {loading ? 'Logging in…' : 'Log in'}
            </button>
          </form>

          <div className="my-6 border-t" style={{ borderColor: 'var(--oc-line)' }} />

          <Link href="/register" className="oc-btn-ghost w-full py-2.5 text-sm font-semibold flex items-center justify-center">
            Create new account
          </Link>
        </div>
      </div>
    </main>
  );
}
