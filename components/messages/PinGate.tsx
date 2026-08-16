'use client';

import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { chatFetch, markChatUnlocked } from '@/lib/chatDevice';

type Status = 'checking' | 'unlocked' | 'needs-setup' | 'needs-verify';

function PinDigitsInput({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <input
      autoFocus={autoFocus}
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={6}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      placeholder="••••••"
      className="oc-input w-full text-center text-2xl tracking-[0.5em] py-3"
      style={{ letterSpacing: '0.5em' }}
    />
  );
}

export function PinGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('checking');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [skipSetup, setSkipSetup] = useState(false);

  const checkStatus = async () => {
    setError(null);
    const { res } = await chatFetch('/api/chat-security/status');
    if (!res.ok) {
      setStatus('needs-verify'); // fail safe: require a check rather than silently unlocking
      return;
    }
    const data = await res.json();
    if (!data.hasPin) setStatus(skipSetup ? 'unlocked' : 'needs-setup');
    else if (data.deviceTrusted) { setStatus('unlocked'); markChatUnlocked(); }
    else setStatus('needs-verify');
  };

  useEffect(() => {
    checkStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { res } = await chatFetch('/api/chat-security/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, confirmPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not set up your PIN');
        return;
      }
      setStatus('unlocked');
      markChatUnlocked();
    } finally {
      setBusy(false);
    }
  };

  const submitVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { res } = await chatFetch('/api/chat-security/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Incorrect PIN');
        return;
      }
      setStatus('unlocked');
      markChatUnlocked();
    } finally {
      setBusy(false);
    }
  };

  if (status === 'checking') {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="oc-skeleton w-8 h-8 rounded-full" />
      </div>
    );
  }

  if (status === 'unlocked') return <>{children}</>;

  const isSetup = status === 'needs-setup';

  return (
    <div className="flex items-center justify-center py-16 px-4">
      <div className="oc-card w-full max-w-sm p-6 text-center">
        <div
          className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4"
          style={{ background: 'var(--oc-line)' }}
        >
          {isSetup ? <ShieldCheck size={26} style={{ color: 'var(--oc-violet)' }} /> : <Lock size={26} style={{ color: 'var(--oc-violet)' }} />}
        </div>
        <h2 className="font-display font-bold text-lg mb-1" style={{ color: 'var(--oc-ink)' }}>
          {isSetup ? 'Secure your OneChat' : 'Enter your OneChat PIN'}
        </h2>
        <p className="text-sm oc-muted mb-5">
          {isSetup
            ? 'Set a 6-digit PIN to protect your messages. This device will stay unlocked until you log out.'
            : "This is a new device or your 7-day unlock expired. Enter your PIN to continue."}
        </p>

        <form onSubmit={isSetup ? submitSetup : submitVerify} className="space-y-3">
          <PinDigitsInput value={pin} onChange={setPin} autoFocus />
          {isSetup && <PinDigitsInput value={confirmPin} onChange={setConfirmPin} />}

          {error && (
            <p className="text-sm" style={{ color: 'var(--oc-danger)' }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || pin.length !== 6 || (isSetup && confirmPin.length !== 6)}
            className="oc-btn-primary w-full py-2.5 disabled:opacity-50"
          >
            {busy ? 'Please wait…' : isSetup ? 'Set PIN & continue' : 'Unlock messages'}
          </button>

          {isSetup && (
            <button
              type="button"
              className="oc-btn-ghost w-full py-2 text-sm"
              onClick={() => {
                setSkipSetup(true);
                setStatus('unlocked');
                markChatUnlocked();
              }}
            >
              Skip for now
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
