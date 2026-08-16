'use client';

import React, { useEffect, useState } from 'react';
import { Globe, Users, Lock, UserCheck, UserX, ListChecks, ChevronDown } from 'lucide-react';

export type Audience = 'public' | 'friends' | 'only_me' | 'specific' | 'except';

export interface AudienceValue {
  visibility: Audience;
  userIds: number[];
  listIds: number[];
}

const OPTIONS: { value: Audience; label: string; icon: React.ReactNode; desc: string }[] = [
  { value: 'public', label: 'Public', icon: <Globe size={16} />, desc: 'Anyone on or off One Circle' },
  { value: 'friends', label: 'Friends', icon: <Users size={16} />, desc: 'Your friends on One Circle' },
  { value: 'only_me', label: 'Only Me', icon: <Lock size={16} />, desc: 'Only you can see this' },
  { value: 'specific', label: 'Specific Friends', icon: <UserCheck size={16} />, desc: 'Only show to some friends' },
  { value: 'except', label: 'Friends Except…', icon: <UserX size={16} />, desc: 'Hide from some friends' },
];

const LABELS: Record<Audience, string> = {
  public: 'Public',
  friends: 'Friends',
  only_me: 'Only Me',
  specific: 'Specific Friends',
  except: 'Friends Except',
};

export function audienceLabel(a: AudienceValue | Audience) {
  const v = typeof a === 'string' ? a : a.visibility;
  return LABELS[v] || 'Public';
}

export function AudienceSelector({
  value,
  onChange,
  disablePublic,
}: {
  value: AudienceValue;
  onChange: (v: AudienceValue) => void;
  /** Locked profiles can't post/story Public - grays out that option and
   *  auto-downgrades an incoming 'public' value to 'friends' so a stale
   *  default never sits selected-but-unusable. Server-side enforcement
   *  lives in lib/privacy.ts (clampAudienceForLockedUser) regardless of
   *  this prop, so this is purely a UI affordance. */
  disablePublic?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<Audience | null>(null); // which mode is open in the friend picker
  const [friends, setFriends] = useState<any[]>([]);
  const [lists, setLists] = useState<any[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<Set<number>>(new Set(value.userIds));
  const [selectedLists, setSelectedLists] = useState<Set<number>>(new Set(value.listIds));

  const current = OPTIONS.find((o) => o.value === value.visibility) || OPTIONS[0];

  // If the profile is locked after 'public' was already selected (e.g. the
  // default audience loaded before the /api/auth/me isLocked check
  // resolved), fall back to Friends rather than leaving a disabled option
  // selected. Backend still clamps this independently on submit.
  useEffect(() => {
    if (disablePublic && value.visibility === 'public') {
      onChange({ visibility: 'friends', userIds: [], listIds: [] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disablePublic]);

  useEffect(() => {
    if (!picking) return;
    fetch('/api/friends')
      .then((r) => (r.ok ? r.json() : []))
      .then(setFriends)
      .catch(() => setFriends([]));
    fetch('/api/friend-lists')
      .then((r) => (r.ok ? r.json() : []))
      .then(setLists)
      .catch(() => setLists([]));
  }, [picking]);

  const choose = (opt: Audience) => {
    if (opt === 'public' && disablePublic) return;
    if (opt === 'specific' || opt === 'except') {
      setPicking(opt);
      setOpen(false);
    } else {
      onChange({ visibility: opt, userIds: [], listIds: [] });
      setOpen(false);
    }
  };

  const confirmPicker = () => {
    if (!picking) return;
    onChange({
      visibility: picking,
      userIds: Array.from(selectedUsers),
      listIds: Array.from(selectedLists),
    });
    setPicking(null);
  };

  return (
    <div className="relative inline-block text-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium"
      >
        {current.icon}
        {current.label}
        <ChevronDown size={14} />
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-64 bg-white border border-gray-200 rounded-lg shadow-lg py-1">
          {OPTIONS.map((o) => {
            const locked = o.value === 'public' && disablePublic;
            return (
              <button
                key={o.value}
                type="button"
                onClick={() => choose(o.value)}
                disabled={locked}
                title={locked ? 'Your profile is locked. Unlock it to post Public.' : undefined}
                className={`w-full flex items-start gap-3 px-3 py-2 text-left ${
                  locked ? 'opacity-40 cursor-not-allowed' : 'hover:bg-gray-100'
                }`}
              >
                <span className="mt-0.5 text-gray-500">{locked ? <Lock size={16} /> : o.icon}</span>
                <span>
                  <span className="block font-medium text-gray-900">{o.label}</span>
                  <span className="block text-xs text-gray-500">
                    {locked ? 'Unlock your profile to post Public' : o.desc}
                  </span>
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setPicking('specific');
              setOpen(false);
            }}
            className="w-full flex items-center gap-3 px-3 py-2 hover:bg-gray-100 text-left border-t border-gray-100"
          >
            <ListChecks size={16} className="text-gray-500" />
            <span className="font-medium text-gray-900">Custom Lists</span>
          </button>
        </div>
      )}

      {picking && (
        <div className="fixed inset-0 z-30 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm max-h-[80vh] overflow-y-auto">
            <div className="p-4 border-b border-gray-200 font-semibold">
              {picking === 'specific' ? 'Specific Friends' : 'Friends Except…'}
            </div>
            <div className="p-4 space-y-4">
              {lists.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 mb-2">LISTS</p>
                  {lists.map((l) => (
                    <label key={l.id} className="flex items-center gap-2 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedLists.has(l.id)}
                        onChange={(e) => {
                          const next = new Set(selectedLists);
                          e.target.checked ? next.add(l.id) : next.delete(l.id);
                          setSelectedLists(next);
                        }}
                      />
                      <span className="text-sm text-gray-800">{l.name} ({l.members?.length || 0})</span>
                    </label>
                  ))}
                </div>
              )}
              <div>
                <p className="text-xs font-semibold text-gray-500 mb-2">FRIENDS</p>
                {friends.length === 0 && <p className="text-sm text-gray-400">No friends yet.</p>}
                {friends.map((f) => (
                  <label key={f.id} className="flex items-center gap-2 py-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedUsers.has(f.id)}
                      onChange={(e) => {
                        const next = new Set(selectedUsers);
                        e.target.checked ? next.add(f.id) : next.delete(f.id);
                        setSelectedUsers(next);
                      }}
                    />
                    <span className="text-sm text-gray-800">{f.display_name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="p-4 border-t border-gray-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPicking(null)}
                className="px-3 py-1.5 rounded-md text-gray-600 hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmPicker}
                disabled={selectedUsers.size === 0 && selectedLists.size === 0}
                className="px-3 py-1.5 rounded-md bg-blue-600 text-white font-medium disabled:opacity-50"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
