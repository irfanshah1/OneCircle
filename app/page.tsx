'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

export default function Page() {
  const router = useRouter();
  const { login } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Logged-in users never actually see this effect run in practice -
    // middleware.ts now redirects them to /feed server-side before this
    // page's markup ever ships. This is just a safety net for the (rare)
    // case a session cookie exists but couldn't be decoded at the edge.
    fetch('/api/auth/me')
      .then((res) => {
        if (res.ok) router.replace('/feed');
      })
      .catch(() => {});
  }, [router]);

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
    <main className="min-h-screen flex items-center" style={{ background: 'var(--oc-paper)' }}>
      <div className="w-full max-w-6xl mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
        {/* Left: brand illustration + tagline */}
        <div className="flex flex-col items-center lg:items-start text-center lg:text-left">
          <svg
            viewBox="0 0 480 380"
            className="w-full max-w-md mb-6"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ringA" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--oc-coral)" />
                <stop offset="50%" stopColor="var(--oc-violet)" />
                <stop offset="100%" stopColor="var(--oc-teal)" />
              </linearGradient>
              <linearGradient id="ringB" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--oc-teal)" />
                <stop offset="100%" stopColor="var(--oc-violet)" />
              </linearGradient>
            </defs>

            {/* connecting lines between orbiting nodes */}
            <g stroke="var(--oc-line)" strokeWidth="2" fill="none">
              <line x1="240" y1="180" x2="110" y2="90" />
              <line x1="240" y1="180" x2="380" y2="80" />
              <line x1="240" y1="180" x2="90" y2="280" />
              <line x1="240" y1="180" x2="360" y2="290" />
              <line x1="240" y1="180" x2="240" y2="330" />
            </g>

            {/* central large orbit ring (logo motif, scaled up) */}
            <circle cx="240" cy="180" r="72" fill="url(#ringA)" />
            <circle cx="240" cy="180" r="58" fill="var(--oc-paper)" />
            <circle cx="215" cy="158" r="20" fill="var(--oc-paper-raised)" />

            {/* small orbiting circles representing friends/connections */}
            <circle cx="110" cy="90" r="26" fill="url(#ringB)" />
            <circle cx="110" cy="90" r="19" fill="var(--oc-paper)" />

            <circle cx="380" cy="80" r="20" fill="var(--oc-coral)" opacity="0.9" />
            <circle cx="380" cy="80" r="14" fill="var(--oc-paper)" />

            <circle cx="90" cy="280" r="22" fill="var(--oc-teal)" opacity="0.9" />
            <circle cx="90" cy="280" r="15" fill="var(--oc-paper)" />

            <circle cx="360" cy="290" r="28" fill="url(#ringA)" />
            <circle cx="360" cy="290" r="20" fill="var(--oc-paper)" />

            <circle cx="240" cy="330" r="16" fill="var(--oc-violet)" opacity="0.9" />
            <circle cx="240" cy="330" r="10" fill="var(--oc-paper)" />
          </svg>

          <h1 className="font-display font-bold text-4xl sm:text-5xl leading-tight mb-4" style={{ color: 'var(--oc-ink)' }}>
            Connect with your circle.
          </h1>
          <p className="text-lg max-w-md" style={{ color: 'var(--oc-ink-muted)' }}>
            Share your moments, grow your circles, and stay close to the people who matter — all
            in one place.
          </p>
        </div>

        {/* Right: embedded login form */}
        <div className="w-full max-w-sm mx-auto lg:mx-0 lg:ml-auto">
          <div className="oc-card p-6 sm:p-8">
            <div className="flex items-center gap-2 mb-6">
              <Image src="/icon.svg" alt="" width={32} height={32} aria-hidden="true" />
              <span className="font-display font-semibold text-xl" style={{ color: 'var(--oc-ink)' }}>
                OneCircle
              </span>
            </div>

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

              <button
                type="submit"
                disabled={loading}
                className="oc-btn-primary w-full py-2.5 text-sm"
              >
                {loading ? 'Logging in…' : 'Log in'}
              </button>
            </form>

            <div className="my-6 border-t" style={{ borderColor: 'var(--oc-line)' }} />

            <div className="flex justify-center">
              <Link href="/register" className="oc-btn-ghost px-6 py-2.5 text-sm font-semibold">
                Create new account
              </Link>
            </div>
          </div>

          <p className="text-xs text-center mt-4" style={{ color: 'var(--oc-ink-muted)' }}>
            By continuing, you agree to OneCircle's Terms and acknowledge our Privacy Policy.
          </p>
        </div>
      </div>
    </main>
  );
}