'use client';

import React, { useState, useEffect } from 'react';
import { X, Loader2, Trash2, Plus } from 'lucide-react';
import { ImagePositionPicker } from './ImagePositionPicker';
import { SearchableSelect } from './SearchableSelect';
import { BD_SCHOOLS, BD_COLLEGES, BD_UNIVERSITIES, BD_DISTRICTS } from '../lib/bdData';
import { FormattedText } from '../lib/richText';

interface Props {
  profile: any;
  authHeaders: () => Record<string, string>;
  onClose: () => void;
  onSaved: () => void;
}

type TabKey = 'basic' | 'work' | 'places' | 'relationship' | 'family' | 'contact' | 'social' | 'privacy';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'basic', label: 'Basic & photos' },
  { key: 'work', label: 'Work & education' },
  { key: 'places', label: 'Places' },
  { key: 'relationship', label: 'Relationship' },
  { key: 'family', label: 'Family' },
  { key: 'contact', label: 'Contact info' },
  { key: 'social', label: 'Social links' },
  { key: 'privacy', label: 'Privacy' },
];

const GENDER_OPTIONS = [
  ['', 'Prefer not to say'], ['female', 'Female'], ['male', 'Male'], ['custom', 'Custom'],
];

const RELATIONSHIP_OPTIONS = [
  ['single', 'Single'], ['in_relationship', 'In a relationship'], ['engaged', 'Engaged'],
  ['married', 'Married'], ['complicated', "It's complicated"], ['separated', 'Separated'],
  ['divorced', 'Divorced'], ['widowed', 'Widowed'], ['prefer_not_to_say', 'Prefer not to say'],
];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const CURRENT_YEAR = new Date().getFullYear();
// Wide enough for anyone alive today plus a little headroom for future-dated
// "starting" entries (e.g. an accepted offer that begins next year).
const YEAR_OPTIONS = Array.from({ length: CURRENT_YEAR - 1940 + 2 }, (_, i) => CURRENT_YEAR + 1 - i);

const FAMILY_TYPES = ['father', 'mother', 'sibling', 'spouse', 'partner', 'child', 'cousin', 'grandparent', 'other'];
const SOCIAL_PLATFORMS = ['instagram', 'x_twitter', 'youtube', 'linkedin', 'tiktok', 'github', 'facebook', 'website', 'other'];
const AUDIENCE_OPTIONS = [['public', 'Public'], ['friends', 'Friends'], ['only_me', 'Only me']];

async function uploadImage(file: File, type: 'avatars' | 'covers', headers: Record<string, string>) {
  const form = new FormData();
  form.append('file', file);
  form.append('type', type);
  const res = await fetch('/api/upload', { method: 'POST', headers, body: form });
  if (!res.ok) throw new Error('Upload failed');
  const data = await res.json();
  return data.url as string;
}

export function ProfileEditModal({ profile, authHeaders, onClose, onSaved }: Props) {
  const [tab, setTab] = useState<TabKey>('basic');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Selecting text inside the modal (e.g. copying a bio line) and releasing
  // the mouse button past the edge of the dialog fires a native "click" on
  // the backdrop even though the drag started inside - onClick alone can't
  // tell that apart from an actual click-to-dismiss. Track where the
  // mousedown happened and only treat it as "closed by clicking outside"
  // when BOTH the press and the release were on the backdrop itself.
  const mouseDownOnBackdrop = React.useRef(false);

  const [user, setUser] = useState({
    display_name: profile.display_name || '',
    bio: profile.bio || '',
    avatar_url: profile.avatar_url || '',
    avatar_position_x: Number(profile.avatar_position_x ?? 50),
    avatar_position_y: Number(profile.avatar_position_y ?? 50),
    cover_url: profile.cover_url || '',
    cover_position_x: Number(profile.cover_position_x ?? 50),
    cover_position_y: Number(profile.cover_position_y ?? 50),
    is_private: !!profile.is_private,
    friend_request_privacy: profile.friend_request_privacy || 'everyone',
    accept_follow_requests: !!profile.accept_follow_requests,
    avatar_privacy: profile.avatar_privacy || 'public',
    cover_privacy: profile.cover_privacy || 'public',
    bio_privacy: profile.bio_privacy || 'public',
    friends_list_privacy: profile.friends_list_privacy || 'public',
    active_status_privacy: profile.active_status_privacy || 'friends',
  });

  const [details, setDetails] = useState({
    workplace: profile.details?.workplace || '',
    job_title: profile.details?.job_title || '',
    workplace_start_month: profile.details?.workplace_start_month || '',
    workplace_start_year: profile.details?.workplace_start_year || '',
    workplace_end_month: profile.details?.workplace_end_month || '',
    workplace_end_year: profile.details?.workplace_end_year || '',
    workplace_current: !!profile.details?.workplace_current,
    high_school: profile.details?.high_school || '',
    high_school_start_month: profile.details?.high_school_start_month || '',
    high_school_start_year: profile.details?.high_school_start_year || '',
    high_school_end_month: profile.details?.high_school_end_month || '',
    high_school_end_year: profile.details?.high_school_end_year || '',
    high_school_current: !!profile.details?.high_school_current,
    college: profile.details?.college || '',
    college_start_month: profile.details?.college_start_month || '',
    college_start_year: profile.details?.college_start_year || '',
    college_end_month: profile.details?.college_end_month || '',
    college_end_year: profile.details?.college_end_year || '',
    college_current: !!profile.details?.college_current,
    university: profile.details?.university || '',
    university_start_month: profile.details?.university_start_month || '',
    university_start_year: profile.details?.university_start_year || '',
    university_end_month: profile.details?.university_end_month || '',
    university_end_year: profile.details?.university_end_year || '',
    university_current: !!profile.details?.university_current,
    current_city: profile.details?.current_city || '',
    hometown: profile.details?.hometown || '',
    relationship_status: profile.details?.relationship_status || 'prefer_not_to_say',
    relationship_since_month: profile.details?.relationship_since_month || '',
    relationship_since_year: profile.details?.relationship_since_year || '',
    website: profile.details?.website || '',
    nickname: profile.details?.nickname || '',
    pronouns: profile.details?.pronouns || '',
    gender: profile.details?.gender || '',
    custom_gender: profile.details?.custom_gender || '',
    birthday: profile.details?.birthday ? String(profile.details.birthday).slice(0, 10) : '',
    birth_year_visible: profile.details?.birth_year_visible ?? true,
    languages: profile.details?.languages || '',
    contact_email: profile.details?.contact_email || '',
    mobile_phone: profile.details?.mobile_phone || '',
    work_education_privacy: profile.details?.work_education_privacy || 'public',
    places_privacy: profile.details?.places_privacy || 'public',
    relationship_privacy: profile.details?.relationship_privacy || 'public',
    basic_info_privacy: profile.details?.basic_info_privacy || 'public',
    contact_info_privacy: profile.details?.contact_info_privacy || 'friends',
  });

  const [family, setFamily] = useState<any[]>(profile.familyMembers || []);
  const [familyRequests, setFamilyRequests] = useState<any[]>(profile.familyRequestsIncoming || []);
  const [newFamily, setNewFamily] = useState({ relationshipType: 'sibling', displayName: '', relatedUsername: '' });

  const [links, setLinks] = useState<any[]>(profile.socialLinks || []);
  const [newLink, setNewLink] = useState({ platform: 'website', url: '' });

  const [avatarUploading, setAvatarUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);

  const setU = (patch: Partial<typeof user>) => setUser((u) => ({ ...u, ...patch }));
  const setD = (patch: Partial<typeof details>) => setDetails((d) => ({ ...d, ...patch }));

  const handleAvatarFile = async (file: File) => {
    setAvatarUploading(true);
    try {
      const url = await uploadImage(file, 'avatars', authHeaders());
      setU({ avatar_url: url });
    } catch {
      setError('Avatar upload failed');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleCoverFile = async (file: File) => {
    setCoverUploading(true);
    try {
      const url = await uploadImage(file, 'covers', authHeaders());
      setU({ cover_url: url });
    } catch {
      setError('Cover upload failed');
    } finally {
      setCoverUploading(false);
    }
  };

  const addFamilyMember = async () => {
    if (!newFamily.displayName && !newFamily.relatedUsername) return;
    try {
      const res = await fetch(`/api/users/${profile.id}/family`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(newFamily),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setFamily((f) => [
        ...f,
        {
          id: data.id,
          relationship_type: newFamily.relationshipType,
          display_name: newFamily.displayName || null,
          related_username: newFamily.relatedUsername || null,
          status: data.status,
        },
      ]);
      setNewFamily({ relationshipType: 'sibling', displayName: '', relatedUsername: '' });
    } catch (e: any) {
      setError(e.message || 'Failed to add family member');
    }
  };

  const removeFamilyMember = async (id: number) => {
    setFamily((f) => f.filter((m) => m.id !== id));
    await fetch(`/api/users/${profile.id}/family?memberId=${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    }).catch(() => {});
  };

  const respondFamilyRequest = async (memberId: number, action: 'accept' | 'reject') => {
    try {
      const res = await fetch(`/api/users/${profile.id}/family`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ memberId, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const req = familyRequests.find((r) => r.id === memberId);
      setFamilyRequests((rs) => rs.filter((r) => r.id !== memberId));
      if (action === 'accept' && req) {
        setFamily((f) => [
          ...f,
          {
            id: memberId,
            relationship_type: req.relationship_type,
            related_username: req.requester_username,
            related_display_name: req.requester_display_name,
            status: 'confirmed',
            perspective: 'reverse',
          },
        ]);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to respond to request');
    }
  };

  const addSocialLink = async () => {
    if (!newLink.url.trim()) return;
    try {
      const res = await fetch(`/api/users/${profile.id}/social-links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(newLink),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setLinks((l) => [...l, { id: data.id, platform: data.platform, url: data.url }]);
      setNewLink({ platform: 'website', url: '' });
    } catch (e: any) {
      setError(e.message || 'Failed to add link');
    }
  };

  const removeSocialLink = async (id: number) => {
    setLinks((l) => l.filter((x) => x.id !== id));
    await fetch(`/api/users/${profile.id}/social-links?linkId=${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    }).catch(() => {});
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/users/${profile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          user: {
            display_name: user.display_name,
            bio: user.bio,
            avatar_url: user.avatar_url,
            avatar_position_x: user.avatar_position_x,
            avatar_position_y: user.avatar_position_y,
            cover_url: user.cover_url,
            cover_position_x: user.cover_position_x,
            cover_position_y: user.cover_position_y,
            is_private: user.is_private,
            friend_request_privacy: user.is_private ? user.friend_request_privacy : 'everyone',
            accept_follow_requests: user.accept_follow_requests,
            avatar_privacy: user.avatar_privacy,
            cover_privacy: user.cover_privacy,
            bio_privacy: user.bio_privacy,
            friends_list_privacy: user.friends_list_privacy,
            active_status_privacy: user.active_status_privacy,
          },
          details: {
            ...details,
            birthday: details.birthday || null,
          },
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        console.error('Profile save failed:', d);
        const msg = d.detail || d.error || 'Failed to save';
        throw new Error(d.code ? `${msg} (${d.code})` : msg);
      }
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'w-full px-3 py-2 rounded-lg text-sm border';
  const inputStyle = { background: 'var(--oc-paper)', borderColor: 'var(--oc-line)', color: 'var(--oc-ink)' };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.5)' }}
      onMouseDown={(e) => { mouseDownOnBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => {
        if (e.target === e.currentTarget && mouseDownOnBackdrop.current) onClose();
        mouseDownOnBackdrop.current = false;
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] rounded-2xl overflow-hidden flex flex-col"
        style={{ background: 'var(--oc-paper-raised)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: 'var(--oc-line)' }}>
          <h2 className="font-display font-semibold text-lg">Edit profile</h2>
          <button onClick={onClose} className="oc-btn-ghost p-1.5 rounded-full">
            <X size={18} />
          </button>
        </div>

        <nav className="flex flex-wrap gap-1 px-4 pt-3 text-sm border-b" style={{ borderColor: 'var(--oc-line)' }}>
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-2 whitespace-nowrap rounded-t-lg shrink-0 ${tab === t.key ? 'font-semibold' : 'oc-muted'}`}
              style={tab === t.key ? { color: 'var(--oc-violet)', borderBottom: '2px solid var(--oc-violet)' } : {}}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
          {error && (
            <div className="p-2.5 rounded-lg" style={{ background: 'rgba(230,72,75,0.1)', color: 'var(--oc-danger)' }}>
              {error}
            </div>
          )}

          {tab === 'basic' && (
            <>
              <div>
                <label className="block font-medium mb-1.5">Cover photo</label>
                {user.cover_url ? (
                  <ImagePositionPicker
                    src={user.cover_url}
                    posX={user.cover_position_x}
                    posY={user.cover_position_y}
                    onChange={(x, y) => setU({ cover_position_x: x, cover_position_y: y })}
                    height={120}
                  />
                ) : (
                  <div className="h-[120px] rounded-lg overflow-hidden">
                    <img src="/default-cover.svg" alt="" className="w-full h-full object-cover" />
                  </div>
                )}
                <label className="oc-btn-ghost inline-block mt-2 px-3 py-1.5 text-xs cursor-pointer">
                  {coverUploading ? <Loader2 size={14} className="animate-spin inline" /> : 'Change cover'}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleCoverFile(e.target.files[0])} />
                </label>
              </div>

              <div>
                <label className="block font-medium mb-1.5">Profile photo</label>
                <div className="w-28">
                  {user.avatar_url ? (
                    <ImagePositionPicker
                      src={user.avatar_url}
                      posX={user.avatar_position_x}
                      posY={user.avatar_position_y}
                      onChange={(x, y) => setU({ avatar_position_x: x, avatar_position_y: y })}
                      height={112}
                      rounded
                    />
                  ) : (
                    <div className="w-28 h-28 rounded-full overflow-hidden" style={{ background: 'var(--oc-line)' }}>
                      <img src="/placeholder-user.svg" alt="" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
                <label className="oc-btn-ghost inline-block mt-2 px-3 py-1.5 text-xs cursor-pointer">
                  {avatarUploading ? <Loader2 size={14} className="animate-spin inline" /> : 'Change photo'}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleAvatarFile(e.target.files[0])} />
                </label>
              </div>

              <div>
                <label className="block font-medium mb-1">Name</label>
                <input className={inputClass} style={inputStyle} value={user.display_name} maxLength={60} onChange={(e) => setU({ display_name: e.target.value })} />
              </div>
              <div>
                <label className="block font-medium mb-1">Bio</label>
                <textarea className={inputClass} style={inputStyle} rows={3} maxLength={280} value={user.bio} onChange={(e) => setU({ bio: e.target.value })} />
                {/* Live formatted preview, so people can see bold/italic/lists/mentions render as they type, same as the post composer. */}
                {user.bio.trim() && (
                  <div
                    className="mt-2 text-sm rounded-lg p-2 border break-words"
                    style={{ borderColor: 'var(--oc-line)', color: 'var(--oc-ink-muted)' }}
                  >
                    <FormattedText text={user.bio} />
                  </div>
                )}
              </div>
              <div>
                <label className="block font-medium mb-1">Nickname</label>
                <input className={inputClass} style={inputStyle} value={details.nickname} onChange={(e) => setD({ nickname: e.target.value })} />
              </div>
              <div>
                <label className="block font-medium mb-1">Pronouns</label>
                <input className={inputClass} style={inputStyle} placeholder="e.g. she/her, he/him, they/them" maxLength={30} value={details.pronouns} onChange={(e) => setD({ pronouns: e.target.value })} />
              </div>
              <div>
                <label className="block font-medium mb-1">Gender</label>
                <select className={inputClass} style={inputStyle} value={details.gender} onChange={(e) => setD({ gender: e.target.value })}>
                  {GENDER_OPTIONS.map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
                {details.gender === 'custom' && (
                  <input
                    className={`${inputClass} mt-2`}
                    style={inputStyle}
                    placeholder="Describe your gender"
                    maxLength={60}
                    value={details.custom_gender}
                    onChange={(e) => setD({ custom_gender: e.target.value })}
                  />
                )}
              </div>
              <div>
                <label className="block font-medium mb-1">Website</label>
                <input className={inputClass} style={inputStyle} placeholder="https://..." value={details.website} onChange={(e) => setD({ website: e.target.value })} />
              </div>
              <div>
                <label className="block font-medium mb-1">Languages</label>
                <input className={inputClass} style={inputStyle} placeholder="e.g. Bangla, English" value={details.languages} onChange={(e) => setD({ languages: e.target.value })} />
              </div>
              <div>
                <label className="block font-medium mb-1">Birthday</label>
                <input type="date" className={inputClass} style={inputStyle} value={details.birthday} onChange={(e) => setD({ birthday: e.target.value })} />
                <label className="flex items-center gap-2 mt-1.5 text-xs oc-muted">
                  <input type="checkbox" checked={details.birth_year_visible} onChange={(e) => setD({ birth_year_visible: e.target.checked })} />
                  Show birth year on my profile
                </label>
              </div>
              <PrivacyRow label="Who can see your gender, pronouns & languages" value={details.basic_info_privacy} onChange={(v) => setD({ basic_info_privacy: v })} />
            </>
          )}

          {tab === 'work' && (
            <>
              <div>
                <label className="block font-medium mb-1">Job title</label>
                <input className={inputClass} style={inputStyle} value={details.job_title} onChange={(e) => setD({ job_title: e.target.value })} />
              </div>
              <div>
                <label className="block font-medium mb-1">Workplace</label>
                <input className={inputClass} style={inputStyle} value={details.workplace} onChange={(e) => setD({ workplace: e.target.value })} />
                {details.workplace && (
                  <MonthYearRange
                    prefix="workplace"
                    startLabel="Working from"
                    currentLabel="I currently work here"
                    details={details}
                    setD={setD}
                  />
                )}
              </div>
              <div>
                <label className="block font-medium mb-1">School</label>
                <SearchableSelect
                  options={BD_SCHOOLS}
                  inputClass={inputClass}
                  inputStyle={inputStyle}
                  placeholder="Search for your school"
                  value={details.high_school}
                  onChange={(v) => setD({ high_school: v })}
                />
                {details.high_school && (
                  <MonthYearRange
                    prefix="high_school"
                    startLabel="Studied from"
                    currentLabel="I currently study here"
                    details={details}
                    setD={setD}
                  />
                )}
              </div>
              <div>
                <label className="block font-medium mb-1">College</label>
                <SearchableSelect
                  options={BD_COLLEGES}
                  inputClass={inputClass}
                  inputStyle={inputStyle}
                  placeholder="Search for your college"
                  value={details.college}
                  onChange={(v) => setD({ college: v })}
                />
                {details.college && (
                  <MonthYearRange
                    prefix="college"
                    startLabel="Studied from"
                    currentLabel="I currently study here"
                    details={details}
                    setD={setD}
                  />
                )}
              </div>
              <div>
                <label className="block font-medium mb-1">University</label>
                <SearchableSelect
                  options={BD_UNIVERSITIES}
                  inputClass={inputClass}
                  inputStyle={inputStyle}
                  placeholder="Search for your university"
                  value={details.university}
                  onChange={(v) => setD({ university: v })}
                />
                {details.university && (
                  <MonthYearRange
                    prefix="university"
                    startLabel="Studied from"
                    currentLabel="I currently study here"
                    details={details}
                    setD={setD}
                  />
                )}
              </div>
              <PrivacyRow label="Who can see work & education" value={details.work_education_privacy} onChange={(v) => setD({ work_education_privacy: v })} />
            </>
          )}

          {tab === 'places' && (
            <>
              <div>
                <label className="block font-medium mb-1">Current city</label>
                <SearchableSelect
                  options={BD_DISTRICTS}
                  inputClass={inputClass}
                  inputStyle={inputStyle}
                  placeholder="Search for your district"
                  value={details.current_city}
                  onChange={(v) => setD({ current_city: v })}
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Hometown</label>
                <SearchableSelect
                  options={BD_DISTRICTS}
                  inputClass={inputClass}
                  inputStyle={inputStyle}
                  placeholder="Search for your district"
                  value={details.hometown}
                  onChange={(v) => setD({ hometown: v })}
                />
              </div>
              <PrivacyRow label="Who can see your places" value={details.places_privacy} onChange={(v) => setD({ places_privacy: v })} />
            </>
          )}

          {tab === 'relationship' && (
            <>
              <div>
                <label className="block font-medium mb-1">Relationship status</label>
                <select className={inputClass} style={inputStyle} value={details.relationship_status} onChange={(e) => setD({ relationship_status: e.target.value })}>
                  {RELATIONSHIP_OPTIONS.map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
                {['married', 'in_relationship', 'engaged', 'partner'].includes(details.relationship_status) && (
                  <div className="mt-2">
                    <label className="block text-xs oc-muted mb-1">
                      {details.relationship_status === 'married' ? 'Married in' : 'Since'}
                    </label>
                    <div className="flex gap-2">
                      <select
                        className="px-2.5 py-2 rounded-lg text-sm border"
                        style={inputStyle}
                        value={details.relationship_since_month}
                        onChange={(e) => setD({ relationship_since_month: e.target.value ? Number(e.target.value) : '' })}
                      >
                        <option value="">Month</option>
                        {MONTH_NAMES.map((m, i) => (
                          <option key={m} value={i + 1}>{m}</option>
                        ))}
                      </select>
                      <select
                        className="px-2.5 py-2 rounded-lg text-sm border"
                        style={inputStyle}
                        value={details.relationship_since_year}
                        onChange={(e) => setD({ relationship_since_year: e.target.value ? Number(e.target.value) : '' })}
                      >
                        <option value="">Year</option>
                        {YEAR_OPTIONS.map((y) => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
              <PrivacyRow label="Who can see your relationship status" value={details.relationship_privacy} onChange={(v) => setD({ relationship_privacy: v })} />
            </>
          )}

          {tab === 'family' && (
            <>
              {familyRequests.length > 0 && (
                <div className="space-y-2 pb-3 mb-1 border-b" style={{ borderColor: 'var(--oc-line)' }}>
                  <p className="font-medium">Family requests</p>
                  {familyRequests.map((r) => (
                    <div key={r.id} className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: 'var(--oc-paper)' }}>
                      <span>
                        <strong>@{r.requester_username}</strong> added you as their <strong className="capitalize">{r.relationship_type}</strong>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <button onClick={() => respondFamilyRequest(r.id, 'accept')} className="oc-btn-primary px-3 py-1 text-xs">Confirm</button>
                        <button onClick={() => respondFamilyRequest(r.id, 'reject')} className="oc-btn-ghost px-3 py-1 text-xs">Decline</button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-2">
                {family.length === 0 && <p className="oc-muted">No family members added yet.</p>}
                {family.map((m) => (
                  <div key={m.id} className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: 'var(--oc-paper)' }}>
                    <span>
                      <strong className="capitalize">{m.display_relationship_type || m.relationship_type}</strong>: {m.related_username ? `@${m.related_username}` : m.display_name}
                      {m.status === 'pending' && <span className="oc-muted"> (pending confirmation)</span>}
                    </span>
                    <button onClick={() => removeFamilyMember(m.id)} className="oc-btn-ghost p-1">
                      <Trash2 size={14} style={{ color: 'var(--oc-danger)' }} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t" style={{ borderColor: 'var(--oc-line)' }}>
                <select className={inputClass} style={inputStyle} value={newFamily.relationshipType} onChange={(e) => setNewFamily((f) => ({ ...f, relationshipType: e.target.value }))}>
                  {FAMILY_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
                </select>
                <input className={inputClass} style={inputStyle} placeholder="Name" value={newFamily.displayName} onChange={(e) => setNewFamily((f) => ({ ...f, displayName: e.target.value }))} />
                <input className={inputClass} style={inputStyle} placeholder="or @username" value={newFamily.relatedUsername} onChange={(e) => setNewFamily((f) => ({ ...f, relatedUsername: e.target.value }))} />
              </div>
              <button onClick={addFamilyMember} className="oc-btn-ghost px-3 py-1.5 text-xs flex items-center gap-1">
                <Plus size={14} /> Add family member
              </button>
            </>
          )}

          {tab === 'contact' && (
            <>
              <div>
                <label className="block font-medium mb-1">Contact email</label>
                <input type="email" className={inputClass} style={inputStyle} placeholder="you@example.com" value={details.contact_email} onChange={(e) => setD({ contact_email: e.target.value })} />
              </div>
              <div>
                <label className="block font-medium mb-1">Phone number</label>
                <input type="tel" className={inputClass} style={inputStyle} placeholder="+880 1XXXXXXXXX" value={details.mobile_phone} onChange={(e) => setD({ mobile_phone: e.target.value })} />
              </div>
              <PrivacyRow label="Who can see your contact info" value={details.contact_info_privacy} onChange={(v) => setD({ contact_info_privacy: v })} />
            </>
          )}

          {tab === 'social' && (
            <>
              <div className="space-y-2">
                {links.length === 0 && <p className="oc-muted">No social links added yet.</p>}
                {links.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: 'var(--oc-paper)' }}>
                    <span className="truncate"><strong className="capitalize">{l.platform.replace('_', ' ')}</strong>: {l.url}</span>
                    <button onClick={() => removeSocialLink(l.id)} className="oc-btn-ghost p-1">
                      <Trash2 size={14} style={{ color: 'var(--oc-danger)' }} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t" style={{ borderColor: 'var(--oc-line)' }}>
                <select className={inputClass} style={inputStyle} value={newLink.platform} onChange={(e) => setNewLink((l) => ({ ...l, platform: e.target.value }))}>
                  {SOCIAL_PLATFORMS.map((p) => <option key={p} value={p} className="capitalize">{p.replace('_', ' ')}</option>)}
                </select>
                <input className={`${inputClass} sm:col-span-2`} style={inputStyle} placeholder="https://..." value={newLink.url} onChange={(e) => setNewLink((l) => ({ ...l, url: e.target.value }))} />
              </div>
              <button onClick={addSocialLink} className="oc-btn-ghost px-3 py-1.5 text-xs flex items-center gap-1">
                <Plus size={14} /> Add link
              </button>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={user.is_private} onChange={(e) => setU({ is_private: e.target.checked })} />
                Lock my account (only friends see posts, avatar, cover & bio by default)
              </label>

              {!user.is_private && (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={user.accept_follow_requests} onChange={(e) => setU({ accept_follow_requests: e.target.checked })} />
                  Let people follow me
                </label>
              )}

              {user.is_private && (
                <div>
                  <label className="block font-medium mb-1">Who can send me friend requests</label>
                  <select className={inputClass} style={inputStyle} value={user.friend_request_privacy} onChange={(e) => setU({ friend_request_privacy: e.target.value })}>
                    <option value="friends_of_friends">Friends of friends</option>
                    <option value="no_one">No one</option>
                  </select>
                </div>
              )}

              <PrivacyRow label="Profile photo" value={user.avatar_privacy} onChange={(v) => setU({ avatar_privacy: v })} />
              <PrivacyRow label="Cover photo" value={user.cover_privacy} onChange={(v) => setU({ cover_privacy: v })} />
              <PrivacyRow label="Bio" value={user.bio_privacy} onChange={(v) => setU({ bio_privacy: v })} />
              <PrivacyRow label="Friends list" value={user.friends_list_privacy} onChange={(v) => setU({ friends_list_privacy: v })} />
              <p className="oc-muted text-xs">
                When your account is locked, these can never be wider than "Friends" even if set to "Public".
              </p>

              <div className="pt-2 border-t" style={{ borderColor: 'var(--oc-line)' }}>
                <ActiveStatusSettings
                  value={user.active_status_privacy}
                  onChange={(v) => setU({ active_status_privacy: v })}
                  authHeaders={authHeaders}
                />
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4 border-t" style={{ borderColor: 'var(--oc-line)' }}>
          <button onClick={onClose} className="oc-btn-ghost px-4 py-2 text-sm">Cancel</button>
          <button onClick={save} disabled={saving} className="oc-btn-primary px-4 py-2 text-sm flex items-center gap-1.5">
            {saving && <Loader2 size={14} className="animate-spin" />} Save changes
          </button>
        </div>
      </div>
    </div>
  );
}

// Month/year pair + "still going on" checkbox, used for work and education
// entries so profiles can show a real range ("Jan 2022 - Present") instead
// of just a bare place name. `prefix` matches the detail keys, e.g.
// prefix="workplace" reads/writes workplace_start_month, workplace_end_year, etc.
function MonthYearRange({
  prefix,
  startLabel,
  currentLabel,
  details,
  setD,
}: {
  prefix: string;
  startLabel: string;
  currentLabel: string;
  details: Record<string, any>;
  setD: (patch: Record<string, any>) => void;
}) {
  const selectClass = 'px-2.5 py-2 rounded-lg text-sm border';
  const selectStyle = { background: 'var(--oc-paper)', borderColor: 'var(--oc-line)', color: 'var(--oc-ink)' };
  const isCurrent = !!details[`${prefix}_current`];

  return (
    <div className="mt-2">
      <label className="block text-xs oc-muted mb-1">{startLabel}</label>
      <div className="flex gap-2">
        <select
          className={selectClass}
          style={selectStyle}
          value={details[`${prefix}_start_month`]}
          onChange={(e) => setD({ [`${prefix}_start_month`]: e.target.value ? Number(e.target.value) : '' })}
        >
          <option value="">Month</option>
          {MONTH_NAMES.map((m, i) => (
            <option key={m} value={i + 1}>{m}</option>
          ))}
        </select>
        <select
          className={selectClass}
          style={selectStyle}
          value={details[`${prefix}_start_year`]}
          onChange={(e) => setD({ [`${prefix}_start_year`]: e.target.value ? Number(e.target.value) : '' })}
        >
          <option value="">Year</option>
          {YEAR_OPTIONS.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      <label className="flex items-center gap-2 mt-2 text-xs oc-muted">
        <input
          type="checkbox"
          checked={isCurrent}
          onChange={(e) =>
            setD({
              [`${prefix}_current`]: e.target.checked,
              ...(e.target.checked ? { [`${prefix}_end_month`]: '', [`${prefix}_end_year`]: '' } : {}),
            })
          }
        />
        {currentLabel}
      </label>

      {!isCurrent && (
        <>
          <label className="block text-xs oc-muted mb-1 mt-2">Until</label>
          <div className="flex gap-2">
            <select
              className={selectClass}
              style={selectStyle}
              value={details[`${prefix}_end_month`]}
              onChange={(e) => setD({ [`${prefix}_end_month`]: e.target.value ? Number(e.target.value) : '' })}
            >
              <option value="">Month</option>
              {MONTH_NAMES.map((m, i) => (
                <option key={m} value={i + 1}>{m}</option>
              ))}
            </select>
            <select
              className={selectClass}
              style={selectStyle}
              value={details[`${prefix}_end_year`]}
              onChange={(e) => setD({ [`${prefix}_end_year`]: e.target.value ? Number(e.target.value) : '' })}
            >
              <option value="">Year</option>
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </>
      )}
    </div>
  );
}

type ActiveStatusMode = 'off' | 'friends' | 'some_friends' | 'except_friends';

interface SimplePerson {
  id: number;
  username: string;
  display_name: string;
  avatar_url?: string | null;
}

// "Active status" (the green online dot / "Active now" label) settings.
// Off by default for every account - a non-friend can never see it no
// matter what, and friends only see it once the owner explicitly turns it
// on here. Turning it on can be narrowed further to just some friends, or
// to all friends except a chosen few - mirrors Facebook's Active Status
// settings screen.
function ActiveStatusSettings({
  value,
  onChange,
  authHeaders,
}: {
  value: ActiveStatusMode;
  onChange: (v: ActiveStatusMode) => void;
  authHeaders: () => Record<string, string>;
}) {
  const isOn = value !== 'off';
  const mode: 'some_friends' | 'except_friends' = value === 'some_friends' ? 'some_friends' : 'except_friends';

  const [friends, setFriends] = useState<SimplePerson[] | null>(null);
  const [exceptions, setExceptions] = useState<SimplePerson[] | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  const needsList = value === 'some_friends' || value === 'except_friends';

  useEffect(() => {
    if (!needsList) return;
    let cancelled = false;
    (async () => {
      try {
        const [fRes, eRes] = await Promise.all([
          fetch('/api/friends', { headers: authHeaders() }),
          fetch('/api/settings/active-status', { headers: authHeaders() }),
        ]);
        const fData = fRes.ok ? await fRes.json() : [];
        const eData = eRes.ok ? await eRes.json() : { users: [] };
        if (!cancelled) {
          setFriends(fData);
          setExceptions(eData.users || []);
        }
      } catch {
        if (!cancelled) { setFriends([]); setExceptions([]); }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsList]);

  async function addException(person: SimplePerson) {
    setBusyId(person.id);
    try {
      const res = await fetch('/api/settings/active-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ targetId: person.id }),
      });
      if (res.ok) {
        setExceptions((prev) => [...(prev || []), person].sort((a, b) => a.display_name.localeCompare(b.display_name)));
        setQuery('');
        setPickerOpen(false);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function removeException(personId: number) {
    setBusyId(personId);
    try {
      const res = await fetch('/api/settings/active-status', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ targetId: personId }),
      });
      if (res.ok) {
        setExceptions((prev) => (prev || []).filter((p) => p.id !== personId));
      }
    } finally {
      setBusyId(null);
    }
  }

  const exceptionIds = new Set((exceptions || []).map((p) => p.id));
  const pickerResults = (friends || [])
    .filter((f) => !exceptionIds.has(f.id))
    .filter((f) => !query.trim() || f.display_name.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 20);

  return (
    <div>
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-medium">Active status</span>
          <span className="block oc-muted text-xs mt-0.5">
            Let friends see when you're active (green dot) or how recently you were.
            Off by default, and never visible to anyone who isn't your friend.
          </span>
        </span>
        <input
          type="checkbox"
          checked={isOn}
          onChange={(e) => onChange(e.target.checked ? 'friends' : 'off')}
        />
      </label>

      {isOn && (
        <div className="mt-3 space-y-2 pl-1">
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" checked={value === 'friends'} onChange={() => onChange('friends')} />
            All friends
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" checked={value === 'except_friends'} onChange={() => onChange('except_friends')} />
            All friends except…
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" checked={value === 'some_friends'} onChange={() => onChange('some_friends')} />
            Only some friends…
          </label>

          {needsList && (
            <div className="mt-2 rounded-lg border p-3" style={{ borderColor: 'var(--oc-line)' }}>
              <p className="text-xs oc-muted mb-2">
                {mode === 'except_friends'
                  ? "These friends won't see your active status:"
                  : 'Only these friends will see your active status:'}
              </p>

              {exceptions === null ? (
                <p className="text-xs oc-muted flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Loading…</p>
              ) : exceptions.length === 0 ? (
                <p className="text-xs oc-muted">No one added yet.</p>
              ) : (
                <ul className="space-y-1 mb-2">
                  {exceptions.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2 min-w-0">
                        {p.avatar_url ? (
                          <img src={p.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />
                        ) : (
                          <span className="w-6 h-6 rounded-full shrink-0" style={{ background: 'var(--oc-line)' }} />
                        )}
                        <span className="truncate">{p.display_name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeException(p.id)}
                        disabled={busyId === p.id}
                        className="oc-muted hover:opacity-70 shrink-0"
                        aria-label={`Remove ${p.display_name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="relative">
                <input
                  className="w-full px-2.5 py-1.5 rounded-lg text-sm border"
                  style={{ background: 'var(--oc-paper)', borderColor: 'var(--oc-line)', color: 'var(--oc-ink)' }}
                  placeholder="Add a friend by name…"
                  value={query}
                  onFocus={() => setPickerOpen(true)}
                  onChange={(e) => { setQuery(e.target.value); setPickerOpen(true); }}
                />
                {pickerOpen && (
                  <div
                    className="absolute z-10 mt-1 w-full max-h-40 overflow-y-auto rounded-lg border shadow-lg"
                    style={{ background: 'var(--oc-paper)', borderColor: 'var(--oc-line)' }}
                  >
                    {friends === null ? (
                      <div className="px-3 py-2 text-xs oc-muted">Loading…</div>
                    ) : pickerResults.length === 0 ? (
                      <div className="px-3 py-2 text-xs oc-muted">No matches</div>
                    ) : (
                      pickerResults.map((p) => (
                        <div
                          key={p.id}
                          onMouseDown={(e) => { e.preventDefault(); addException(p); }}
                          className="px-3 py-2 text-sm cursor-pointer hover:opacity-80 flex items-center gap-2"
                        >
                          {p.avatar_url ? (
                            <img src={p.avatar_url} alt="" className="w-5 h-5 rounded-full object-cover" />
                          ) : (
                            <span className="w-5 h-5 rounded-full" style={{ background: 'var(--oc-line)' }} />
                          )}
                          {p.display_name}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PrivacyRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block font-medium mb-1">{label}</label>
      <select
        className="w-full px-3 py-2 rounded-lg text-sm border"
        style={{ background: 'var(--oc-paper)', borderColor: 'var(--oc-line)', color: 'var(--oc-ink)' }}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {AUDIENCE_OPTIONS.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </div>
  );
}
