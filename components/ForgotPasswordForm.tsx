'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

type Step = 'request' | 'verify';

export function ForgotPasswordForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('request');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [rid, setRid] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong');
      setInfo(data.message);
      // resetId lets us move to the code-entry step without asking the
      // user to copy anything from the email besides the 6-digit code.
      if (data.resetId) {
        setRid(data.resetId);
        setStep('verify');
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-reset-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rid, code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid code');
      router.push(`/reset-password?rid=${rid}&verified=1`);
    } catch (err: any) {
      setError(err.message || 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10" style={{ background: 'var(--oc-paper)' }}>
      <div className="w-full max-w-sm">
        <Link href="/" className="flex items-center justify-center gap-2 mb-6">
          <Image src="/icon.svg" alt="" width={32} height={32} aria-hidden="true" />
          <span className="font-display font-semibold text-xl" style={{ color: 'var(--oc-ink)' }}>
            OneCircle
          </span>
        </Link>

        <div className="oc-card p-6 sm:p-8">
          {step === 'request' ? (
            <>
              <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
                Forgot password?
              </h1>
              <p className="text-sm mb-6" style={{ color: 'var(--oc-ink-muted)' }}>
                Enter your username or email and we'll send you a reset code.
              </p>

              <form onSubmit={handleRequest} className="space-y-3">
                {error && (
                  <div className="text-sm px-3 py-2 rounded-lg" style={{ background: 'rgba(230,72,75,0.1)', color: 'var(--oc-danger)' }}>
                    {error}
                  </div>
                )}
                {info && !error && (
                  <div className="text-sm px-3 py-2 rounded-lg" style={{ background: 'rgba(109,74,255,0.08)', color: 'var(--oc-ink)' }}>
                    {info}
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

                <button type="submit" disabled={loading} className="oc-btn-primary w-full py-2.5 text-sm">
                  {loading ? 'Sending…' : 'Send reset code'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
                Enter your code
              </h1>
              <p className="text-sm mb-6" style={{ color: 'var(--oc-ink-muted)' }}>
                We sent a 6-digit code to the email on that account. It expires in 15 minutes.
                You can also use the "Change password" button in that email instead.
              </p>

              <form onSubmit={handleVerify} className="space-y-3">
                {error && (
                  <div className="text-sm px-3 py-2 rounded-lg" style={{ background: 'rgba(230,72,75,0.1)', color: 'var(--oc-danger)' }}>
                    {error}
                  </div>
                )}

                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  autoComplete="one-time-code"
                  required
                  className="oc-input w-full px-4 py-2.5 text-sm tracking-[0.3em] text-center"
                />

                <button type="submit" disabled={loading || code.length !== 6} className="oc-btn-primary w-full py-2.5 text-sm">
                  {loading ? 'Verifying…' : 'Verify code'}
                </button>
              </form>
            </>
          )}

          <div className="my-6 border-t" style={{ borderColor: 'var(--oc-line)' }} />

          <Link href="/login" className="oc-btn-ghost w-full py-2.5 text-sm font-semibold flex items-center justify-center">
            Back to log in
          </Link>
        </div>
      </div>
    </main>
  );
}
