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
  workplace: string | null;
  job_title: string | null;
  workplace_start_month: number | null;
  workplace_start_year: number | null;
  workplace_end_month: number | null;
  workplace_end_year: number | null;
  workplace_current: boolean | number | null;
  college: string | null;
  college_start_month: number | null;
  college_start_year: number | null;
  college_end_month: number | null;
  college_end_year: number | null;
  college_current: boolean | number | null;
  university: string | null;
  university_start_month: number | null;
  university_start_year: number | null;
  university_end_month: number | null;
  university_end_year: number | null;
  university_current: boolean | number | null;
  high_school: string | null;
  high_school_start_month: number | null;
  high_school_start_year: number | null;
  high_school_end_month: number | null;
  high_school_end_year: number | null;
  high_school_current: boolean | number | null;
  current_city: string | null;
  hometown: string | null;
  relationship_status: string | null;
  relationship_since_month: number | null;
  relationship_since_year: number | null;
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

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: CURRENT_YEAR - 1940 + 2 }, (_, i) => CURRENT_YEAR + 1 - i);

// One start/end month-year pair + "still ongoing" checkbox, shared by the
// workplace/college/university/high-school fields below. `value` holds the
// five underlying columns for one prefix (e.g. workplace_start_month...);
// `onChange` receives a partial patch to merge into the parent details state.
function DateRangeFields({
  startLabel,
  currentLabel,
  value,
  onChange,
}: {
  startLabel: string;
  currentLabel: string;
  value: {
    start_month: number | string | null;
    start_year: number | string | null;
    end_month: number | string | null;
    end_year: number | string | null;
    current: boolean | number | null;
  };
  onChange: (patch: Partial<typeof value>) => void;
}) {
  const selectClass = 'oc-input px-2.5 py-2 rounded-lg text-sm';
  const isCurrent = !!value.current;

  return (
    <div className="sm:col-span-2 -mt-2 pl-0.5">
      <span className="block text-xs oc-muted mb-1">{startLabel}</span>
      <div className="flex flex-wrap gap-2 items-center">
        <select
          className={selectClass}
          value={value.start_month ?? ''}
          onChange={(e) => onChange({ start_month: e.target.value ? Number(e.target.value) : '' } as any)}
        >
          <option value="">Month</option>
          {MONTH_NAMES.map((m, i) => (
            <option key={m} value={i + 1}>{m}</option>
          ))}
        </select>
        <select
          className={selectClass}
          value={value.start_year ?? ''}
          onChange={(e) => onChange({ start_year: e.target.value ? Number(e.target.value) : '' } as any)}
        >
          <option value="">Year</option>
          {YEAR_OPTIONS.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>

        {!isCurrent && (
          <>
            <span className="text-xs oc-muted">to</span>
            <select
              className={selectClass}
              value={value.end_month ?? ''}
              onChange={(e) => onChange({ end_month: e.target.value ? Number(e.target.value) : '' } as any)}
            >
              <option value="">Month</option>
              {MONTH_NAMES.map((m, i) => (
                <option key={m} value={i + 1}>{m}</option>
              ))}
            </select>
            <select
              className={selectClass}
              value={value.end_year ?? ''}
              onChange={(e) => onChange({ end_year: e.target.value ? Number(e.target.value) : '' } as any)}
            >
              <option value="">Year</option>
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </>
        )}
      </div>
      <label className="flex items-center gap-2 mt-1.5 text-xs oc-muted">
        <input
          type="checkbox"
          checked={isCurrent}
          onChange={(e) =>
            onChange({
              current: e.target.checked,
              ...(e.target.checked ? { end_month: '', end_year: '' } : {}),
            } as any)
          }
        />
        {currentLabel}
      </label>
    </div>
  );
}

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
  const [workplaceRange, setWorkplaceRange] = useState({
    start_month: '' as number | string, start_year: '' as number | string,
    end_month: '' as number | string, end_year: '' as number | string, current: false as boolean | number,
  });
  const [college, setCollege] = useState('');
  const [collegeRange, setCollegeRange] = useState({
    start_month: '' as number | string, start_year: '' as number | string,
    end_month: '' as number | string, end_year: '' as number | string, current: false as boolean | number,
  });
  const [university, setUniversity] = useState('');
  const [universityRange, setUniversityRange] = useState({
    start_month: '' as number | string, start_year: '' as number | string,
    end_month: '' as number | string, end_year: '' as number | string, current: false as boolean | number,
  });
  const [highSchool, setHighSchool] = useState('');
  const [highSchoolRange, setHighSchoolRange] = useState({
    start_month: '' as number | string, start_year: '' as number | string,
    end_month: '' as number | string, end_year: '' as number | string, current: false as boolean | number,
  });
  const [relationshipStatus, setRelationshipStatus] = useState('');
  const [relationshipSinceMonth, setRelationshipSinceMonth] = useState<number | string>('');
  const [relationshipSinceYear, setRelationshipSinceYear] = useState<number | string>('');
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
        setWorkplaceRange({
          start_month: d?.workplace_start_month ?? '', start_year: d?.workplace_start_year ?? '',
          end_month: d?.workplace_end_month ?? '', end_year: d?.workplace_end_year ?? '',
          current: !!d?.workplace_current,
        });
        setCollege(d?.college || '');
        setCollegeRange({
          start_month: d?.college_start_month ?? '', start_year: d?.college_start_year ?? '',
          end_month: d?.college_end_month ?? '', end_year: d?.college_end_year ?? '',
          current: !!d?.college_current,
        });
        setUniversity(d?.university || '');
        setUniversityRange({
          start_month: d?.university_start_month ?? '', start_year: d?.university_start_year ?? '',
          end_month: d?.university_end_month ?? '', end_year: d?.university_end_year ?? '',
          current: !!d?.university_current,
        });
        setHighSchool(d?.high_school || '');
        setHighSchoolRange({
          start_month: d?.high_school_start_month ?? '', start_year: d?.high_school_start_year ?? '',
          end_month: d?.high_school_end_month ?? '', end_year: d?.high_school_end_year ?? '',
          current: !!d?.high_school_current,
        });
        setRelationshipStatus(d?.relationship_status || '');
        setRelationshipSinceMonth(d?.relationship_since_month ?? '');
        setRelationshipSinceYear(d?.relationship_since_year ?? '');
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
            workplace_start_month: workplaceRange.start_month,
            workplace_start_year: workplaceRange.start_year,
            workplace_end_month: workplaceRange.end_month,
            workplace_end_year: workplaceRange.end_year,
            workplace_current: workplaceRange.current ? 1 : 0,
            college,
            college_start_month: collegeRange.start_month,
            college_start_year: collegeRange.start_year,
            college_end_month: collegeRange.end_month,
            college_end_year: collegeRange.end_year,
            college_current: collegeRange.current ? 1 : 0,
            university,
            university_start_month: universityRange.start_month,
            university_start_year: universityRange.start_year,
            university_end_month: universityRange.end_month,
            university_end_year: universityRange.end_year,
            university_current: universityRange.current ? 1 : 0,
            high_school: highSchool,
            high_school_start_month: highSchoolRange.start_month,
            high_school_start_year: highSchoolRange.start_year,
            high_school_end_month: highSchoolRange.end_month,
            high_school_end_year: highSchoolRange.end_year,
            high_school_current: highSchoolRange.current ? 1 : 0,
            relationship_status: relationshipStatus,
            relationship_since_month: relationshipSinceMonth,
            relationship_since_year: relationshipSinceYear,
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
        {['married', 'in_relationship', 'engaged'].includes(relationshipStatus) && (
          <Field label={relationshipStatus === 'married' ? 'Married in' : 'Since'}>
            <div className="flex gap-2">
              <select
                className={`${inputClass} w-auto`}
                value={relationshipSinceMonth}
                onChange={(e) => setRelationshipSinceMonth(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">Month</option>
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
              <select
                className={`${inputClass} w-auto`}
                value={relationshipSinceYear}
                onChange={(e) => setRelationshipSinceYear(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">Year</option>
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </Field>
        )}
      </SectionCard>

      <SectionCard title="Places">
        <Field label="Current city">
          <input className={inputClass} value={currentCity} onChange={(e) => setCurrentCity(e.target.value)} />
        </Field>
        <Field label="Hometown">
          <input className={inputClass} value={hometown} onChange={(e) => setHometown(e.target.value)} />
        </Field>
      </SectionCard>

      <SectionCard title="Work & education" description="Add a start (and end) date to show a timeline on your profile.">
        <Field label="Workplace">
          <input className={inputClass} value={workplace} onChange={(e) => setWorkplace(e.target.value)} />
        </Field>
        <Field label="Job title">
          <input className={inputClass} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
        </Field>
        {workplace && (
          <DateRangeFields
            startLabel="Working from"
            currentLabel="I currently work here"
            value={workplaceRange as any}
            onChange={(patch) => setWorkplaceRange((r) => ({ ...r, ...patch }))}
          />
        )}

        <Field label="University">
          <input className={inputClass} value={university} onChange={(e) => setUniversity(e.target.value)} />
        </Field>
        <div />
        {university && (
          <DateRangeFields
            startLabel="Studied from"
            currentLabel="I currently study here"
            value={universityRange as any}
            onChange={(patch) => setUniversityRange((r) => ({ ...r, ...patch }))}
          />
        )}

        <Field label="College">
          <input className={inputClass} value={college} onChange={(e) => setCollege(e.target.value)} />
        </Field>
        <div />
        {college && (
          <DateRangeFields
            startLabel="Studied from"
            currentLabel="I currently study here"
            value={collegeRange as any}
            onChange={(patch) => setCollegeRange((r) => ({ ...r, ...patch }))}
          />
        )}

        <Field label="High school">
          <input className={inputClass} value={highSchool} onChange={(e) => setHighSchool(e.target.value)} />
        </Field>
        <div />
        {highSchool && (
          <DateRangeFields
            startLabel="Studied from"
            currentLabel="I currently study here"
            value={highSchoolRange as any}
            onChange={(patch) => setHighSchoolRange((r) => ({ ...r, ...patch }))}
          />
        )}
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
