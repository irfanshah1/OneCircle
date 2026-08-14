'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MoreHorizontal, ChevronLeft, ChevronRight, Loader2, ShieldOff } from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';

interface BlockedUser {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  scope: 'full' | 'message';
  blocked_at: string;
}

/**
 * The chat window's own "..." menu - sits opposite the avatar/title, in the
 * same header row as the Info button. Surfaces two settings that already
 * exist elsewhere in OneCircle (Edit Profile > Active status, and
 * Settings > Blocked Users) so they're reachable without leaving Messages.
 * Reuses the exact same endpoints those screens use, so toggling here and
 * toggling there always agree.
 */
export function ChatOptionsMenu({ myUserId }: { myUserId: number }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'root' | 'blocked'>('root');
  const menuRef = useRef<HTMLDivElement>(null);

  // Active status - mirrors ProfileEditModal's on/off checkbox. Only the
  // simple on/off is exposed here; "only some friends" etc. still lives in
  // Edit Profile, this is just the quick toggle.
  const [activeStatusOn, setActiveStatusOn] = useState<boolean | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);

  // Blocked accounts - same data as Settings > Blocked Users.
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  const [unblockingId, setUnblockingId] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
        setView('root');
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const { res } = await chatFetch(`/api/users/${myUserId}`);
        if (!cancelled && res.ok) {
          const data = await res.json().catch(() => null);
          setActiveStatusOn((data?.active_status_privacy ?? 'friends') !== 'off');
        }
      } catch {
        if (!cancelled) setActiveStatusOn(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, myUserId]);

  useEffect(() => {
    if (!open || view !== 'blocked' || blocked !== null) return;
    let cancelled = false;
    (async () => {
      const { res } = await chatFetch('/api/blocks');
      if (!cancelled && res.ok) {
        const data = await res.json().catch(() => []);
        setBlocked(Array.isArray(data) ? data : []);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, view]);

  const toggleActiveStatus = async () => {
    if (activeStatusOn === null || savingStatus) return;
    const next = !activeStatusOn;
    setSavingStatus(true);
    setActiveStatusOn(next); // optimistic
    const { res } = await chatFetch(`/api/users/${myUserId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: { active_status_privacy: next ? 'friends' : 'off' } }),
    });
    if (!res.ok) setActiveStatusOn(!next); // revert on failure
    setSavingStatus(false);
  };

  const unblock = async (u: BlockedUser) => {
    setUnblockingId(u.id);
    const { res } = await chatFetch(`/api/users/${u.id}/block`, { method: 'DELETE' });
    if (res.ok) setBlocked((prev) => (prev ? prev.filter((x) => x.id !== u.id) : prev));
    setUnblockingId(null);
  };

  const messageBlocked = (blocked || []).filter((u) => u.scope === 'message');
  const fullBlocked = (blocked || []).filter((u) => u.scope === 'full');

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        aria-label="Chat options"
        onClick={() => {
          setOpen((v) => !v);
          setView('root');
        }}
        className="oc-btn-ghost p-2 rounded-full"
        style={{ color: open ? 'var(--oc-violet)' : undefined }}
      >
        <MoreHorizontal size={20} />
      </button>

      {open && (
        <div
          className="absolute right-0 top-[calc(100%+6px)] z-30 w-72 rounded-xl overflow-hidden"
          style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)', boxShadow: '0 8px 24px rgba(0,0,0,0.15)' }}
        >
          {view === 'root' && (
            <div className="py-1">
              <label className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left cursor-pointer">
                <span className="min-w-0">
                  <span className="block text-sm font-medium" style={{ color: 'var(--oc-ink)' }}>Active status</span>
                  <span className="block text-xs oc-muted mt-0.5">
                    {activeStatusOn === null ? 'Loading…' : activeStatusOn ? 'Friends can see when you’re active' : "You're hidden from everyone"}
                  </span>
                </span>
                {activeStatusOn === null || savingStatus ? (
                  <Loader2 size={16} className="animate-spin oc-muted shrink-0" />
                ) : (
                  <input type="checkbox" checked={activeStatusOn} onChange={toggleActiveStatus} className="shrink-0" />
                )}
              </label>

              <div style={{ borderTop: '1px solid var(--oc-line)' }} />

              <button
                type="button"
                onClick={() => setView('blocked')}
                className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-sm text-left transition-colors"
                style={{ color: 'var(--oc-ink)' }}
              >
                <span className="flex items-center gap-2.5">
                  <ShieldOff size={15} className="oc-muted shrink-0" />
                  Blocked accounts
                </span>
                <ChevronRight size={15} className="oc-muted shrink-0" />
              </button>
            </div>
          )}

          {view === 'blocked' && (
            <div className="py-1">
              <button
                type="button"
                onClick={() => setView('root')}
                className="w-full flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-semibold text-left"
                style={{ color: 'var(--oc-ink)' }}
              >
                <ChevronLeft size={16} />
                Blocked accounts
              </button>

              <div className="max-h-72 overflow-y-auto px-1 pb-1.5">
                {blocked === null ? (
                  <p className="text-xs oc-muted flex items-center gap-1.5 px-2.5 py-2"><Loader2 size={12} className="animate-spin" /> Loading…</p>
                ) : blocked.length === 0 ? (
                  <p className="text-xs oc-muted px-2.5 py-2">You haven't blocked anyone.</p>
                ) : (
                  <>
                    {messageBlocked.length > 0 && (
                      <BlockedGroup
                        label="Blocked from messaging (OneChat)"
                        users={messageBlocked}
                        unblockingId={unblockingId}
                        onUnblock={unblock}
                      />
                    )}
                    {fullBlocked.length > 0 && (
                      <BlockedGroup
                        label="Blocked from profile (OneCircle)"
                        users={fullBlocked}
                        unblockingId={unblockingId}
                        onUnblock={unblock}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BlockedGroup({
  label,
  users,
  unblockingId,
  onUnblock,
}: {
  label: string;
  users: BlockedUser[];
  unblockingId: number | null;
  onUnblock: (u: BlockedUser) => void;
}) {
  return (
    <div className="mt-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide oc-muted px-2.5 mb-1">{label}</p>
      {users.map((u) => (
        <div key={u.id} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg">
          <div className="w-7 h-7 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
            {u.avatar_url && <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />}
          </div>
          <span className="flex-1 min-w-0 text-sm truncate" style={{ color: 'var(--oc-ink)' }}>{u.display_name}</span>
          <button
            type="button"
            disabled={unblockingId === u.id}
            onClick={() => onUnblock(u)}
            className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full transition-colors disabled:opacity-50"
            style={{ background: 'var(--oc-line)', color: 'var(--oc-ink)' }}
          >
            {unblockingId === u.id ? '…' : 'Unblock'}
          </button>
        </div>
      ))}
    </div>
  );
}
