'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 100 }, (_, i) => CURRENT_YEAR - 13 - i);

const GENDER_OPTIONS = [
  ['female', 'Female'],
  ['male', 'Male'],
  ['custom', 'Custom'],
  ['prefer_not_to_say', 'Prefer not to say'],
];

export function RegisterForm() {
  const router = useRouter();
  const { register } = useAuth();

  const [firstName, setFirstName] = useState('');
  const [surname, setSurname] = useState('');
  const [username, setUsername] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [gender, setGender] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const displayName = `${firstName.trim()} ${surname.trim()}`.trim();
    if (!displayName || !username || !email || !password) {
      setError('Please fill in all required fields.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const birthday =
      day && month && year
        ? `${year}-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
        : undefined;

    setLoading(true);
    try {
      await register(username, displayName, email, password, confirmPassword, {
        birthday,
        gender: gender || undefined,
      });
      router.push('/feed');
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'oc-input w-full px-4 py-2.5 text-sm';
  const labelClass = 'block font-semibold text-sm mb-1.5';

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10" style={{ background: 'var(--oc-paper)' }}>
      <div className="w-full max-w-md">
        <Link href="/" className="flex items-center justify-center gap-2 mb-6">
          <Image src="/icon.svg" alt="" width={40} height={40} className="rounded-full shrink-0" priority />
          <span className="font-display font-semibold text-xl" style={{ color: 'var(--oc-ink)' }}>
            OneCircle
          </span>
        </Link>

        <div className="oc-card p-6 sm:p-8">
          <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
            Create your account
          </h1>
          <p className="text-sm mb-6" style={{ color: 'var(--oc-ink-muted)' }}>
            It's quick and easy to join your circle.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                className="text-sm px-3 py-2 rounded-lg"
                style={{ background: 'rgba(230,72,75,0.1)', color: 'var(--oc-danger)' }}
              >
                {error}
              </div>
            )}

            <div>
              <label className={labelClass} style={{ color: 'var(--oc-ink)' }}>Name</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                  required
                  className={inputClass}
                />
                <input
                  type="text"
                  value={surname}
                  onChange={(e) => setSurname(e.target.value)}
                  placeholder="Surname"
                  required
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--oc-ink)' }}>Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="john.doe"
                pattern="[a-zA-Z0-9._]{3,30}"
                title="3-30 characters: letters, numbers, dots, underscores"
                required
                className={inputClass}
              />
              <p className="text-xs mt-1" style={{ color: 'var(--oc-ink-muted)' }}>
                This becomes your profile link: onecircle.com/profile/{username || 'username'}
              </p>
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--oc-ink)' }}>Date of birth</label>
              <div className="grid grid-cols-3 gap-2">
                <select value={day} onChange={(e) => setDay(e.target.value)} className={inputClass}>
                  <option value="">Day</option>
                  {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <select value={month} onChange={(e) => setMonth(e.target.value)} className={inputClass}>
                  <option value="">Month</option>
                  {MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
                <select value={year} onChange={(e) => setYear(e.target.value)} className={inputClass}>
                  <option value="">Year</option>
                  {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--oc-ink)' }}>Gender</label>
              <select value={gender} onChange={(e) => setGender(e.target.value)} className={inputClass}>
                <option value="">Select your gender</option>
                {GENDER_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--oc-ink)' }}>Email address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--oc-ink)' }}>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} style={{ color: 'var(--oc-ink)' }}>Confirm password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                required
                className={inputClass}
              />
            </div>

            <p className="text-xs" style={{ color: 'var(--oc-ink-muted)' }}>
              By tapping Sign up, you agree to OneCircle's Terms and acknowledge our Privacy Policy.
            </p>

            <button type="submit" disabled={loading} className="oc-btn-primary w-full py-2.5 text-sm">
              {loading ? 'Creating account…' : 'Sign up'}
            </button>

            <Link href="/login" className="oc-btn-ghost w-full py-2.5 text-sm font-semibold flex items-center justify-center">
              I already have an account
            </Link>
          </form>
        </div>
      </div>
    </main>
  );
}
