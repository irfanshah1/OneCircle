'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User as UserIcon, ShieldCheck, Check, Loader2, Monitor, LogOut, Copy, ShieldOff, Smartphone, Ban, MessageCircleOff, BadgeCheck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { formatLastActive } from '@/lib/activeStatus';
import { VerificationTab } from '@/components/settings/VerificationTab';

type Tab = 'profile' | 'security' | 'blocked' | 'verification';

interface UserDetails {
  mobile_phone: string | null;
}

interface FullUser {
  id: number;
  username: string;
  display_name: string;
  display_name_changed_at: string | null;
  email: string;
  bio: string | null;
  details: UserDetails | null;
}

const NAME_CHANGE_COOLDOWN_DAYS = 60;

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
    { id: 'verification', label: 'Verification', icon: <BadgeCheck size={18} /> },
    { id: 'blocked', label: 'Blocked Users', icon: <Ban size={18} /> },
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
            {tab === 'verification' && <VerificationTab />}
            {tab === 'blocked' && <BlockedUsersTab />}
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

  const [firstName, setFirstName] = useState('');
  const [surname, setSurname] = useState('');
  const [email, setEmail] = useState('');
  const [mobilePhone, setMobilePhone] = useState('');
  // When the name was last changed - drives the 60-day cooldown below.
  const [nameChangedAt, setNameChangedAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/users/${userId}`);
        if (!res.ok) throw new Error('Failed to load profile');
        const data: FullUser = await res.json();
        if (cancelled) return;
        // Same split the signup form uses (first word / remainder) so the
        // "Name" field here always matches what people typed at signup.
        const parts = (data.display_name || '').trim().split(/\s+/);
        setFirstName(parts[0] || '');
        setSurname(parts.slice(1).join(' '));
        setEmail(data.email || '');
        setMobilePhone(data.details?.mobile_phone || '');
        setNameChangedAt(data.display_name_changed_at || null);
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

  // How many days until the name can be changed again, based on the last
  // change timestamp - mirrors the server-side check in
  // app/api/users/[id]/route.ts so the field can be disabled up front
  // instead of only failing on submit.
  const daysUntilNameChangeAllowed = (() => {
    if (!nameChangedAt) return 0;
    const nextAllowed = new Date(nameChangedAt).getTime() + NAME_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
    return Math.max(0, Math.ceil((nextAllowed - Date.now()) / (24 * 60 * 60 * 1000)));
  })();
  const nameLocked = daysUntilNameChangeAllowed > 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const displayName = `${firstName.trim()} ${surname.trim()}`.trim();
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: { display_name: displayName },
          details: {
            mobile_phone: mobilePhone,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save changes');
      if (data.nextAllowedAt) setNameChangedAt(new Date(data.nextAllowedAt).toString());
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

      <SectionCard title="Basic profile" description="Your name is visible on your public profile.">
        <div className="sm:col-span-2">
          <span className="block text-sm font-medium mb-1.5" style={{ color: 'var(--oc-ink)' }}>
            Name
          </span>
          <div className="grid grid-cols-2 gap-2">
            <input
              className={inputClass}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="First name"
              maxLength={30}
              disabled={nameLocked}
            />
            <input
              className={inputClass}
              value={surname}
              onChange={(e) => setSurname(e.target.value)}
              placeholder="Surname"
              maxLength={30}
              disabled={nameLocked}
            />
          </div>
          <p className="text-xs oc-muted mt-1.5">
            {nameLocked
              ? `You can change your name again in ${daysUntilNameChangeAllowed} day${daysUntilNameChangeAllowed === 1 ? '' : 's'}.`
              : `You can change your name once every ${NAME_CHANGE_COOLDOWN_DAYS} days.`}
          </p>
        </div>
      </SectionCard>

      <SectionCard title="Login info" description="Used for account recovery — not shown publicly.">
        <Field label="Login email">
          <input className={inputClass} value={email} disabled title="Contact support to change your login email" />
        </Field>
        <Field label="Mobile phone">
          <input className={inputClass} value={mobilePhone} onChange={(e) => setMobilePhone(e.target.value)} />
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

interface SessionInfo {
  id: number;
  device: string;
  ipAddress: string | null;
  createdAt: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

function SecurityTab() {
  return (
    <div className="space-y-4">
      <ChangePasswordSection />
      <SessionsSection />
      <TwoFactorSection />
    </div>
  );
}

interface BlockedUser {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  scope: 'full' | 'message';
  blocked_at: string;
}

// Settings > Blocked Users - lists everyone the account has blocked, split
// into the two scopes a block can be set with (see POST /api/users/:id/block
// and lib/privacy.ts#getBlockScope):
//   'full'    - blocked from the Profile "..." menu. Hides the profile,
//               posts, and messaging in both directions, and severed any
//               friendship/follow that existed.
//   'message' - blocked from the Messenger. Only messaging + commenting
//               are restricted; profile/posts/reactions still work.
// Unblocking just deletes the row (DELETE /api/users/:id/block) - it does
// not restore a friendship that a 'full' block had severed, same as
// Facebook/Instagram; the person would need to re-add each other.
function BlockedUsersTab() {
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = async () => {
    try {
      const res = await fetch('/api/blocks');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load blocked users');
      setBlocked(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load blocked users');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUnblock = async (id: number) => {
    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/users/${id}/block`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to unblock user');
      setBlocked((prev) => (prev ? prev.filter((u) => u.id !== id) : prev));
    } catch (err: any) {
      setError(err.message || 'Failed to unblock user');
    } finally {
      setBusyId(null);
    }
  };

  const fullBlocks = blocked?.filter((u) => u.scope === 'full') || [];
  const messageBlocks = blocked?.filter((u) => u.scope === 'message') || [];

  return (
    <div className="space-y-4">
      {error && (
        <div
          className="text-sm px-3 py-2 rounded-lg"
          style={{ background: 'rgba(230, 72, 75, 0.08)', color: 'var(--oc-danger)' }}
        >
          {error}
        </div>
      )}

      <BlockListSection
        icon={<Ban size={16} />}
        title="OneCircle blocks"
        description="Blocked from a profile. They can't see your profile or posts, can't message or comment, and any friendship or follow between you was removed."
        users={fullBlocks}
        loading={blocked === null}
        busyId={busyId}
        onUnblock={handleUnblock}
        emptyText="You haven't fully blocked anyone."
      />

      <BlockListSection
        icon={<MessageCircleOff size={16} />}
        title="OneChat blocks"
        description="Blocked from Messenger only. They can't message you or comment on your posts, but can still be friends and see and react to your posts."
        users={messageBlocks}
        loading={blocked === null}
        busyId={busyId}
        onUnblock={handleUnblock}
        emptyText="You haven't blocked anyone from chat."
      />
    </div>
  );
}

function BlockListSection({
  icon,
  title,
  description,
  users,
  loading,
  busyId,
  onUnblock,
  emptyText,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  users: BlockedUser[];
  loading: boolean;
  busyId: number | null;
  onUnblock: (id: number) => void;
  emptyText: string;
}) {
  return (
    <div className="oc-card p-5">
      <div className="flex items-center gap-2 mb-1">
        <span style={{ color: 'var(--oc-ink-muted)' }}>{icon}</span>
        <h2 className="font-semibold text-base" style={{ color: 'var(--oc-ink)' }}>
          {title}
        </h2>
      </div>
      <p className="text-sm oc-muted mb-4">{description}</p>

      {loading ? (
        <p className="text-sm oc-muted">Loading…</p>
      ) : users.length === 0 ? (
        <p className="text-sm oc-muted">{emptyText}</p>
      ) : (
        <div className="space-y-2">
          {users.map((u) => (
            <div
              key={u.id}
              className="flex items-center gap-3 p-3 rounded-lg"
              style={{ border: '1px solid var(--oc-line)' }}
            >
              <span
                className="w-10 h-10 rounded-full shrink-0 overflow-hidden flex items-center justify-center"
                style={{ background: 'var(--oc-line)', color: 'var(--oc-ink-muted)' }}
              >
                {u.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <UserIcon size={18} />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-sm truncate" style={{ color: 'var(--oc-ink)' }}>
                  {u.display_name}
                </p>
                <p className="text-xs oc-muted truncate">
                  @{u.username} · Blocked{' '}
                  {new Date(u.blocked_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUnblock(u.id)}
                disabled={busyId !== null}
                className="oc-btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0"
              >
                {busyId === u.id ? <Loader2 size={14} className="animate-spin" /> : <ShieldOff size={14} />}
                Unblock
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ChangePasswordSection() {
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

      <div className="my-5 border-t" style={{ borderColor: 'var(--oc-line)' }} />

      <h3 className="font-semibold text-sm mb-1" style={{ color: 'var(--oc-ink)' }}>
        Forgot your password instead?
      </h3>
      <p className="text-sm oc-muted mb-3">
        If you&apos;re logged out or can&apos;t remember your current password, reset it by email instead.
      </p>
      <Link href="/forgot-password" className="oc-btn-ghost inline-block px-4 py-2 text-sm">
        Go to password reset
      </Link>
    </div>
  );
}

// "Where you're logged in" — lists every device with an active session
// (user_sessions), the same idea as Facebook's device list: browser/OS,
// rough location by IP, when it first logged in, and when it was last
// active, with the ability to log a single device out or log out
// everywhere else at once.
function SessionsSection() {
  const [sessions, setSessions] = useState<SessionInfo[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | 'others' | null>(null);

  const load = async () => {
    try {
      const res = await fetch('/api/auth/sessions');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load sessions');
      setSessions(data.sessions);
    } catch (err: any) {
      setError(err.message || 'Failed to load sessions');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleLogoutOne = async (id: number) => {
    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/auth/sessions/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to log out that device');
      if (data.wasCurrentDevice) {
        window.location.href = '/login';
        return;
      }
      setSessions((prev) => (prev ? prev.filter((s) => s.id !== id) : prev));
    } catch (err: any) {
      setError(err.message || 'Failed to log out that device');
    } finally {
      setBusyId(null);
    }
  };

  const handleLogoutOthers = async () => {
    setBusyId('others');
    setError('');
    try {
      const res = await fetch('/api/auth/sessions', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to log out other sessions');
      setSessions((prev) => (prev ? prev.filter((s) => s.isCurrent) : prev));
    } catch (err: any) {
      setError(err.message || 'Failed to log out other sessions');
    } finally {
      setBusyId(null);
    }
  };

  const otherCount = sessions ? sessions.filter((s) => !s.isCurrent).length : 0;

  return (
    <div className="oc-card p-5">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
        <h2 className="font-semibold text-base" style={{ color: 'var(--oc-ink)' }}>
          Where you&apos;re logged in
        </h2>
        {otherCount > 0 && (
          <button
            type="button"
            onClick={handleLogoutOthers}
            disabled={busyId !== null}
            className="oc-btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            {busyId === 'others' && <Loader2 size={14} className="animate-spin" />}
            Log out of all other sessions
          </button>
        )}
      </div>
      <p className="text-sm oc-muted mb-4">
        Devices that are currently signed in to your account, most recently active first.
      </p>

      {error && (
        <div
          className="text-sm px-3 py-2 rounded-lg mb-4"
          style={{ background: 'rgba(230, 72, 75, 0.08)', color: 'var(--oc-danger)' }}
        >
          {error}
        </div>
      )}

      {sessions === null ? (
        <p className="text-sm oc-muted">Loading…</p>
      ) : sessions.length === 0 ? (
        <p className="text-sm oc-muted">No active sessions found.</p>
      ) : (
        <div className="space-y-2">
          {sessions.map((s) => {
            const isPhone = /iPhone|Android/i.test(s.device);
            return (
              <div
                key={s.id}
                className="flex items-center gap-3 p-3 rounded-lg"
                style={{ border: '1px solid var(--oc-line)' }}
              >
                <span
                  className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: 'var(--oc-line)', color: 'var(--oc-ink-muted)' }}
                >
                  {isPhone ? <Smartphone size={18} /> : <Monitor size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm truncate" style={{ color: 'var(--oc-ink)' }}>
                      {s.device}
                    </span>
                    {s.isCurrent && (
                      <span
                        className="text-xs font-semibold px-2 py-0.5 rounded-full"
                        style={{ background: 'rgba(20, 184, 166, 0.15)', color: 'var(--oc-teal)' }}
                      >
                        This device
                      </span>
                    )}
                  </div>
                  <p className="text-xs oc-muted truncate">
                    {s.isCurrent ? 'Active now' : `Active ${formatLastActive(s.lastSeenAt)}`}
                    {s.ipAddress ? ` · ${s.ipAddress}` : ''} · Logged in{' '}
                    {new Date(s.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                </div>
                {!s.isCurrent && (
                  <button
                    type="button"
                    onClick={() => handleLogoutOne(s.id)}
                    disabled={busyId !== null}
                    className="oc-btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0"
                  >
                    {busyId === s.id ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
                    Log out
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

type TwoFactorStep = 'status' | 'setup' | 'backup-codes' | 'disable';

// Two-factor authentication — TOTP (Google Authenticator / Authy style)
// with one-time backup codes, gated behind the account's current
// password on both enable-confirm and disable.
function TwoFactorSection() {
  const { user, refreshUser } = useAuth();
  const [step, setStep] = useState<TwoFactorStep>('status');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [setupCode, setSetupCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  const enabled = !!user?.twoFactorEnabled;
  const inputClass = 'oc-input w-full px-3 py-2 rounded-lg text-sm';

  const startSetup = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/setup', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start setup');
      setQrCodeDataUrl(data.qrCodeDataUrl);
      setSecret(data.secret);
      setStep('setup');
    } catch (err: any) {
      setError(err.message || 'Could not start setup');
    } finally {
      setLoading(false);
    }
  };

  const confirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: setupCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid code');
      setBackupCodes(data.backupCodes);
      setStep('backup-codes');
      setSetupCode('');
      refreshUser();
    } catch (err: any) {
      setError(err.message || 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: disablePassword, code: disableCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not disable two-factor authentication');
      setStep('status');
      setDisablePassword('');
      setDisableCode('');
      refreshUser();
    } catch (err: any) {
      setError(err.message || 'Could not disable two-factor authentication');
    } finally {
      setLoading(false);
    }
  };

  const copyBackupCodes = () => {
    navigator.clipboard.writeText(backupCodes.join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="oc-card p-5">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
        <h2 className="font-semibold text-base" style={{ color: 'var(--oc-ink)' }}>
          Two-factor authentication
        </h2>
        <span
          className="text-xs font-semibold px-2 py-0.5 rounded-full"
          style={{
            background: enabled ? 'rgba(20, 184, 166, 0.15)' : 'var(--oc-line)',
            color: enabled ? 'var(--oc-teal)' : 'var(--oc-ink-muted)',
          }}
        >
          {enabled ? 'Enabled' : 'Disabled'}
        </span>
      </div>
      <p className="text-sm oc-muted mb-4">
        Add an extra step when logging in using an authenticator app like Google Authenticator or Authy.
      </p>

      {error && (
        <div
          className="text-sm px-3 py-2 rounded-lg mb-4"
          style={{ background: 'rgba(230, 72, 75, 0.08)', color: 'var(--oc-danger)' }}
        >
          {error}
        </div>
      )}

      {step === 'status' && (
        <>
          {enabled ? (
            <button
              type="button"
              onClick={() => setStep('disable')}
              className="oc-btn-danger px-4 py-2 text-sm flex items-center gap-2"
            >
              <ShieldOff size={16} />
              Turn off two-factor authentication
            </button>
          ) : (
            <button
              type="button"
              onClick={startSetup}
              disabled={loading}
              className="oc-btn-primary px-4 py-2 text-sm flex items-center gap-2"
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              <ShieldCheck size={16} />
              Turn on two-factor authentication
            </button>
          )}
        </>
      )}

      {step === 'setup' && (
        <form onSubmit={confirmSetup} className="space-y-4 max-w-sm">
          <p className="text-sm" style={{ color: 'var(--oc-ink)' }}>
            1. Scan this QR code with your authenticator app.
          </p>
          {qrCodeDataUrl && (
            <img src={qrCodeDataUrl} alt="Two-factor QR code" className="w-40 h-40 rounded-lg border" style={{ borderColor: 'var(--oc-line)' }} />
          )}
          <p className="text-xs oc-muted">
            Can&apos;t scan it? Enter this code manually: <span className="font-mono">{secret}</span>
          </p>
          <p className="text-sm" style={{ color: 'var(--oc-ink)' }}>
            2. Enter the 6-digit code it shows.
          </p>
          <input
            type="text"
            inputMode="numeric"
            className={`${inputClass} text-center tracking-widest`}
            value={setupCode}
            onChange={(e) => setSetupCode(e.target.value)}
            placeholder="123456"
            autoFocus
            required
          />
          <div className="flex gap-2">
            <button type="submit" disabled={loading} className="oc-btn-primary px-4 py-2 text-sm flex items-center gap-2">
              {loading && <Loader2 size={16} className="animate-spin" />}
              Confirm & enable
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('status');
                setError('');
              }}
              className="oc-btn-ghost px-4 py-2 text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {step === 'backup-codes' && (
        <div className="max-w-sm space-y-3">
          <div
            className="flex items-center gap-2 text-sm px-3 py-2 rounded-lg"
            style={{ background: 'rgba(20, 184, 166, 0.12)', color: 'var(--oc-teal)' }}
          >
            <Check size={16} />
            Two-factor authentication is on.
          </div>
          <p className="text-sm" style={{ color: 'var(--oc-ink)' }}>
            Save these backup codes somewhere safe. Each one can be used once to log in if you lose access to your
            authenticator app.
          </p>
          <div className="oc-input p-3 rounded-lg font-mono text-sm grid grid-cols-2 gap-x-4 gap-y-1">
            {backupCodes.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={copyBackupCodes} className="oc-btn-ghost px-4 py-2 text-sm flex items-center gap-2">
              <Copy size={14} />
              {copied ? 'Copied!' : 'Copy codes'}
            </button>
            <button type="button" onClick={() => setStep('status')} className="oc-btn-primary px-4 py-2 text-sm">
              Done
            </button>
          </div>
        </div>
      )}

      {step === 'disable' && (
        <form onSubmit={handleDisable} className="space-y-4 max-w-sm">
          <p className="text-sm oc-muted">
            Confirm your password and a current code (or a backup code) to turn two-factor authentication off.
          </p>
          <Field label="Password">
            <input
              type="password"
              className={inputClass}
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <Field label="Verification code">
            <input
              type="text"
              inputMode="numeric"
              className={inputClass}
              value={disableCode}
              onChange={(e) => setDisableCode(e.target.value)}
              placeholder="6-digit code or backup code"
              required
            />
          </Field>
          <div className="flex gap-2">
            <button type="submit" disabled={loading} className="oc-btn-danger px-4 py-2 text-sm flex items-center gap-2">
              {loading && <Loader2 size={16} className="animate-spin" />}
              Turn off
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('status');
                setError('');
              }}
              className="oc-btn-ghost px-4 py-2 text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
