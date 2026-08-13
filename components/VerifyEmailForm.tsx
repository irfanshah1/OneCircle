'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MailCheck, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

// Mandatory signup email verification. Reached either:
//  - straight after registering (logged in, ev: false) - shows the code form
//  - from the email's "Verify email" button (?rid=&token=) - auto-verifies
export function VerifyEmailForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading, refreshUser, logout } = useAuth();

  const rid = params.get('rid') || '';
  const linkToken = params.get('token');

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [linkChecking, setLinkChecking] = useState(!!(rid && linkToken));
  const [done, setDone] = useState(false);
  const [resending, setResending] = useState(false);
  // Tracks whichever verification id is actually current: the one from the
  // URL if present, otherwise whatever the last PUT (resend) call handed
  // back. This is what handleVerify posts against - it must never silently
  // stay empty, or every submit just loops into another resend.
  const [activeRid, setActiveRid] = useState(rid);

  useEffect(() => {
    if (rid) setActiveRid(rid);
  }, [rid]);

  // If the link carries a token, verify it immediately - no code needed.
  useEffect(() => {
    if (!rid || !linkToken) return;
    (async () => {
      try {
        const res = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: rid, token: linkToken }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'This verification link is invalid.');
        setDone(true);
        await refreshUser();
        setTimeout(() => router.push('/feed'), 1500);
      } catch (err: any) {
        setError(err.message || 'This verification link is invalid.');
      } finally {
        setLinkChecking(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rid, linkToken]);

  useEffect(() => {
    if (!authLoading && !user && !linkToken) router.replace('/login');
  }, [authLoading, user, linkToken, router]);

  useEffect(() => {
    if (user?.emailVerified) router.replace('/feed');
  }, [user, router]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from your email');
      return;
    }
    setVerifying(true);
    try {
      // If this tab has a rid (came from clicking the email link, or from a
      // resend that handed one back), send it - it pins the exact row. If
      // not, e.g. straight after signup with the code typed by hand, omit
      // it: the server resolves the newest open verification row for the
      // logged-in user on its own.
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activeRid ? { id: activeRid, code } : { code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'That code is incorrect.');
      setDone(true);
      await refreshUser();
      setTimeout(() => router.push('/feed'), 1200);
    } catch (err: any) {
      setError(err.message || 'That code is incorrect.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setInfo('');
    setResending(true);
    try {
      const res = await fetch('/api/auth/verify-email', { method: 'PUT' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not resend verification email');
      if (data.rid) setActiveRid(data.rid);
      setInfo('A new verification email is on its way - check your inbox.');
    } catch (err: any) {
      setError(err.message || 'Could not resend verification email');
    } finally {
      setResending(false);
    }
  };

  if (authLoading || linkChecking) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4" style={{ background: 'var(--oc-paper)' }}>
        <Loader2 className="animate-spin" size={28} style={{ color: 'var(--oc-violet)' }} />
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10" style={{ background: 'var(--oc-paper)' }}>
      <div className="w-full max-w-md oc-card p-8">
        <div
          className="w-14 h-14 rounded-full flex items-center justify-center mb-5"
          style={{ background: 'rgba(109, 74, 255, 0.1)', color: 'var(--oc-violet)' }}
        >
          <MailCheck size={26} />
        </div>

        <h1 className="font-display font-bold text-2xl mb-2" style={{ color: 'var(--oc-ink)' }}>
          Verify your email
        </h1>

        {done ? (
          <p className="text-sm oc-muted">Your email is verified. Taking you to OneCircle…</p>
        ) : (
          <>
            <p className="text-sm oc-muted mb-6">
              We sent a 6-digit code{user?.email ? <> to <strong style={{ color: 'var(--oc-ink)' }}>{user.email}</strong></> : ''}.
              Enter it below, or use the "Verify email" button in that email instead.
            </p>

            {error && (
              <div
                className="text-sm px-3 py-2 rounded-lg mb-4"
                style={{ background: 'rgba(230, 72, 75, 0.08)', color: 'var(--oc-danger)' }}
              >
                {error}
              </div>
            )}
            {info && (
              <div
                className="text-sm px-3 py-2 rounded-lg mb-4"
                style={{ background: 'rgba(20, 184, 166, 0.1)', color: 'var(--oc-teal)' }}
              >
                {info}
              </div>
            )}

            <form onSubmit={handleVerify} className="space-y-4">
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="oc-input w-full text-center text-2xl tracking-[0.5em] font-semibold"
                autoFocus
              />
              <button type="submit" disabled={verifying} className="oc-btn-primary w-full">
                {verifying ? 'Verifying…' : 'Verify email'}
              </button>
            </form>

            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="oc-btn-ghost w-full mt-3"
            >
              {resending ? 'Sending…' : "Didn't get it? Resend code"}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={logout}
          className="text-xs oc-muted underline mt-6 block mx-auto"
        >
          Log out and switch accounts
        </button>
      </div>
    </main>
  );
}
