'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

type Status = 'checking' | 'ready' | 'invalid';

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const rid = params.get('rid') || '';
  const token = params.get('token');
  const alreadyVerified = params.get('verified') === '1';

  const [status, setStatus] = useState<Status>('checking');
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    async function check() {
      if (!rid) {
        setStatus('invalid');
        setError('This reset link is missing information. Please request a new one.');
        return;
      }
      // Came from the code-entry step, which already verified this rid.
      if (alreadyVerified) {
        setStatus('ready');
        return;
      }
      // Came from the email's "Change password" button - verify the token.
      if (!token) {
        setStatus('invalid');
        setError('This reset link is invalid. Please request a new one.');
        return;
      }
      try {
        const res = await fetch('/api/auth/verify-reset-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rid, token }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus('invalid');
          setError(data.error || 'This reset link is invalid.');
          return;
        }
        setStatus('ready');
      } catch {
        setStatus('invalid');
        setError('Something went wrong. Please try again.');
      }
    }
    check();
  }, [rid, token, alreadyVerified]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rid, newPassword: password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reset password');
      setDone(true);
      setTimeout(() => router.push('/login'), 2000);
    } catch (err: any) {
      setError(err.message || 'Could not reset password');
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
          {status === 'checking' && (
            <p className="text-sm" style={{ color: 'var(--oc-ink-muted)' }}>
              Checking your reset link…
            </p>
          )}

          {status === 'invalid' && (
            <>
              <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
                Link invalid
              </h1>
              <div className="text-sm px-3 py-2 rounded-lg mt-3 mb-4" style={{ background: 'rgba(230,72,75,0.1)', color: 'var(--oc-danger)' }}>
                {error}
              </div>
              <Link href="/forgot-password" className="oc-btn-primary w-full py-2.5 text-sm flex items-center justify-center">
                Request a new reset code
              </Link>
            </>
          )}

          {status === 'ready' && !done && (
            <>
              <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
                Set a new password
              </h1>
              <p className="text-sm mb-6" style={{ color: 'var(--oc-ink-muted)' }}>
                At least 8 characters, with upper &amp; lowercase letters and a number.
              </p>

              <form onSubmit={handleSubmit} className="space-y-3">
                {error && (
                  <div className="text-sm px-3 py-2 rounded-lg" style={{ background: 'rgba(230,72,75,0.1)', color: 'var(--oc-danger)' }}>
                    {error}
                  </div>
                )}

                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="New password"
                  autoComplete="new-password"
                  required
                  className="oc-input w-full px-4 py-2.5 text-sm"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                  required
                  className="oc-input w-full px-4 py-2.5 text-sm"
                />

                <button type="submit" disabled={loading} className="oc-btn-primary w-full py-2.5 text-sm">
                  {loading ? 'Saving…' : 'Reset password'}
                </button>
              </form>
            </>
          )}

          {done && (
            <>
              <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
                Password updated
              </h1>
              <p className="text-sm" style={{ color: 'var(--oc-ink-muted)' }}>
                Redirecting you to log in…
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
