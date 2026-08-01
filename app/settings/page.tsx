'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User as UserIcon, ShieldCheck, Check, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';

type Tab = 'profile' | 'security';

interface UserDetails {
  workplace: string | null;
  job_title: string | null;
  college: string | null;
  high_school: string | null;
  current_city: string | null;
  hometown: string | null;
  relationship_status: string | null;
  website: string | null;
  nickname: string | null;
  birthday: string | null;
  birth_year_visible: boolean;
  gender: string | null;
  custom_gender: string | null;
  pronouns: string | null;
  contact_email: string | null;
  mobile_phone: string | null;
}

interface FullUser {
  id: number;
  username: string;
  display_name: string;
  email: string;
  bio: string | null;
  details: UserDetails | null;
}

const RELATIONSHIP_OPTIONS = [
  { value: '', label: 'Prefer not to say' },
  { value: 'single', label: 'Single' },
  { value: 'in_relationship', label: 'In a relationship' },
  { value: 'engaged', label: 'Engaged' },
  { value: 'married', label: 'Married' },
  { value: 'complicated', label: "It's complicated" },
  { value: 'separated', label: 'Separated' },
  { value: 'divorced', label: 'Divorced' },
  { value: 'widowed', label: 'Widowed' },
];

const GENDER_OPTIONS = [
  { value: '', label: 'Prefer not to say' },
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'custom', label: 'Custom' },
];

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium mb-1.5" style={{ color: 'var(--oc-ink)' }}>
        {label}
      </span>
      {children}
    </label>
  );
}

function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="oc-card p-5">
      <h2 className="font-semibold text-base mb-1" style={{ color: 'var(--oc-ink)' }}>
        {title}
      </h2>
      {description && <p className="text-sm oc-muted mb-4">{description}</p>}
      {!description && <div className="mb-4" />}
      <div className="grid sm:grid-cols-2 gap-4">{children}</div>
    </div>
  );
}

function SavedToast({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div
      className="fixed bottom-6 right-6 flex items-center gap-2 px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium z-50"
      style={{ background: 'var(--oc-teal)', color: '#fff' }}
    >
      <Check size={16} />
      Saved
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser, logout } = useAuth();
  const [tab, setTab] = useState<Tab>('profile');

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user, router]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
        <Header user={user} onLogout={logout} />
        <div className="max-w-4xl mx-auto px-4 py-10 oc-muted text-sm">Loading…</div>
      </div>
    );
  }

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'profile', label: 'Profile & Personal Details', icon: <UserIcon size={18} /> },
    { id: 'security', label: 'Password & Security', icon: <ShieldCheck size={18} /> },
  ];

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={logout} />

      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="font-display font-bold text-2xl sm:text-3xl mb-1" style={{ color: 'var(--oc-ink)' }}>
          Settings
        </h1>
        <p className="oc-muted text-sm mb-6">Manage your profile details and account security.</p>

        <div className="grid md:grid-cols-[220px_1fr] gap-6 items-start">
          {/* Tab nav */}
          <nav className="oc-card p-2 flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-left whitespace-nowrap transition-colors shrink-0"
                style={{
                  background: tab === t.id ? 'var(--oc-violet)' : 'transparent',
                  color: tab === t.id ? '#fff' : 'var(--oc-ink)',
                }}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </nav>

          {/* Tab content */}
          <div>
            {tab === 'profile' && <ProfileTab userId={user.id} onSaved={refreshUser} />}
            {tab === 'security' && <SecurityTab />}
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileTab({ userId, onSaved }: { userId: number; onSaved: () => void }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [birthday, setBirthday] = useState('');
  const [gender, setGender] = useState('');
  const [customGender, setCustomGender] = useState('');
  const [pronouns, setPronouns] = useState('');
  const [currentCity, setCurrentCity] = useState('');
  const [hometown, setHometown] = useState('');
  const [workplace, setWorkplace] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [college, setCollege] = useState('');
  const [highSchool, setHighSchool] = useState('');
  const [relationshipStatus, setRelationshipStatus] = useState('');
  const [website, setWebsite] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [mobilePhone, setMobilePhone] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/users/${userId}`);
        if (!res.ok) throw new Error('Failed to load profile');
        const data: FullUser = await res.json();
        if (cancelled) return;
        setDisplayName(data.display_name || '');
        setBio(data.bio || '');
        setEmail(data.email || '');
        const d = data.details;
        setNickname(d?.nickname || '');
        setBirthday(d?.birthday ? d.birthday.slice(0, 10) : '');
        setGender(d?.gender || '');
        setCustomGender(d?.custom_gender || '');
        setPronouns(d?.pronouns || '');
        setCurrentCity(d?.current_city || '');
        setHometown(d?.hometown || '');
        setWorkplace(d?.workplace || '');
        setJobTitle(d?.job_title || '');
        setCollege(d?.college || '');
        setHighSchool(d?.high_school || '');
        setRelationshipStatus(d?.relationship_status || '');
        setWebsite(d?.website || '');
        setContactEmail(d?.contact_email || '');
        setMobilePhone(d?.mobile_phone || '');
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Failed to load profile');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: { display_name: displayName, bio },
          details: {
            nickname,
            birthday,
            gender,
            custom_gender: gender === 'custom' ? customGender : '',
            pronouns,
            current_city: currentCity,
            hometown,
            workplace,
            job_title: jobTitle,
            college,
            high_school: highSchool,
            relationship_status: relationshipStatus,
            website,
            contact_email: contactEmail,
            mobile_phone: mobilePhone,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save changes');
      onSaved();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="oc-card p-6 oc-muted text-sm">Loading profile…</div>;
  }

  const inputClass = 'oc-input w-full px-3 py-2 rounded-lg text-sm';

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {error && (
        <div
          className="text-sm px-3 py-2 rounded-lg"
          style={{ background: 'rgba(230, 72, 75, 0.08)', color: 'var(--oc-danger)' }}
        >
          {error}
        </div>
      )}

      <SectionCard title="Basic profile" description="Your name and bio are visible on your public profile.">
        <Field label="Display name">
          <input
            className={inputClass}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={60}
          />
        </Field>
        <Field label="Nickname">
          <input className={inputClass} value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={60} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Bio">
            <textarea
              className={inputClass}
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={280}
            />
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="Contact info" description="Used for account recovery — not shown publicly unless you choose to.">
        <Field label="Login email">
          <input className={inputClass} value={email} disabled title="Contact support to change your login email" />
        </Field>
        <Field label="Contact email">
          <input
            type="email"
            className={inputClass}
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
          />
        </Field>
        <Field label="Mobile phone">
          <input className={inputClass} value={mobilePhone} onChange={(e) => setMobilePhone(e.target.value)} />
        </Field>
        <Field label="Website">
          <input className={inputClass} value={website} onChange={(e) => setWebsite(e.target.value)} />
        </Field>
      </SectionCard>

      <SectionCard title="Basic info">
        <Field label="Birthday">
          <input
            type="date"
            className={inputClass}
            value={birthday}
            onChange={(e) => setBirthday(e.target.value)}
          />
        </Field>
        <Field label="Gender">
          <select className={inputClass} value={gender} onChange={(e) => setGender(e.target.value)}>
            {GENDER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        {gender === 'custom' && (
          <Field label="Custom gender">
            <input className={inputClass} value={customGender} onChange={(e) => setCustomGender(e.target.value)} />
          </Field>
        )}
        <Field label="Pronouns">
          <input className={inputClass} value={pronouns} onChange={(e) => setPronouns(e.target.value)} />
        </Field>
        <Field label="Relationship status">
          <select
            className={inputClass}
            value={relationshipStatus}
            onChange={(e) => setRelationshipStatus(e.target.value)}
          >
            {RELATIONSHIP_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
      </SectionCard>

      <SectionCard title="Places">
        <Field label="Current city">
          <input className={inputClass} value={currentCity} onChange={(e) => setCurrentCity(e.target.value)} />
        </Field>
        <Field label="Hometown">
          <input className={inputClass} value={hometown} onChange={(e) => setHometown(e.target.value)} />
        </Field>
      </SectionCard>

      <SectionCard title="Work & education">
        <Field label="Workplace">
          <input className={inputClass} value={workplace} onChange={(e) => setWorkplace(e.target.value)} />
        </Field>
        <Field label="Job title">
          <input className={inputClass} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
        </Field>
        <Field label="College">
          <input className={inputClass} value={college} onChange={(e) => setCollege(e.target.value)} />
        </Field>
        <Field label="High school">
          <input className={inputClass} value={highSchool} onChange={(e) => setHighSchool(e.target.value)} />
        </Field>
      </SectionCard>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="oc-btn-primary px-5 py-2.5 text-sm flex items-center gap-2">
          {saving && <Loader2 size={16} className="animate-spin" />}
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      <SavedToast show={saved} />
    </form>
  );
}

function SecurityTab() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const inputClass = 'oc-input w-full px-3 py-2 rounded-lg text-sm';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not change password');
      setSuccess('Your password has been changed.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err.message || 'Could not change password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="oc-card p-5">
        <h2 className="font-semibold text-base mb-1" style={{ color: 'var(--oc-ink)' }}>
          Change password
        </h2>
        <p className="text-sm oc-muted mb-4">
          Use a strong password you don&apos;t use anywhere else — at least 8 characters, with upper &amp; lowercase
          letters and a number.
        </p>

        {error && (
          <div
            className="text-sm px-3 py-2 rounded-lg mb-4"
            style={{ background: 'rgba(230, 72, 75, 0.08)', color: 'var(--oc-danger)' }}
          >
            {error}
          </div>
        )}
        {success && (
          <div
            className="flex items-center gap-2 text-sm px-3 py-2 rounded-lg mb-4"
            style={{ background: 'rgba(20, 184, 166, 0.12)', color: 'var(--oc-teal)' }}
          >
            <Check size={16} />
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 max-w-sm">
          <Field label="Current password">
            <input
              type="password"
              className={inputClass}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <Field label="New password">
            <input
              type="password"
              className={inputClass}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </Field>
          <Field label="Confirm new password">
            <input
              type="password"
              className={inputClass}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </Field>
          <button type="submit" disabled={saving} className="oc-btn-primary px-5 py-2.5 text-sm flex items-center gap-2">
            {saving && <Loader2 size={16} className="animate-spin" />}
            {saving ? 'Updating…' : 'Update password'}
          </button>
        </form>
      </div>

      <div className="oc-card p-5">
        <h2 className="font-semibold text-base mb-1" style={{ color: 'var(--oc-ink)' }}>
          Forgot your password instead?
        </h2>
        <p className="text-sm oc-muted mb-3">
          If you&apos;re logged out or can&apos;t remember your current password, reset it by email instead.
        </p>
        <Link href="/forgot-password" className="oc-btn-ghost inline-block px-4 py-2 text-sm">
          Go to password reset
        </Link>
      </div>
    </div>
  );
}
