'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { MoreHorizontal, UserPlus, UserCheck, MessageCircle, Clock } from 'lucide-react';
import { refreshFriendState } from '@/lib/friendEvents';
import { ReportModal } from './ReportModal';

interface Summary {
  id: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  friendStatus: 'self' | 'friends' | 'incoming_pending' | 'outgoing_pending' | 'none';
  isBlocked: boolean;
  isMessageBlocked: boolean;
  mutualCount: number;
  mutualPreview: { id: number; display_name: string; avatar_url: string | null }[];
}

// The session cookie is attached automatically by the browser and bridged
// server-side by middleware.ts - this must never send an Authorization
// header built from localStorage's leftover 'token' key (nothing writes it
// anymore), since a stale value from a different account sharing this
// browser would silently hijack whose friend-status/block-state this card
// shows and acts on.
function authHeaders() {
  return { 'Content-Type': 'application/json' };
}

export function ProfileHoverCard({
  userId,
  username,
  children,
}: {
  userId: number;
  username: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const closeTimer = useRef<any>(null);
  const openTimer = useRef<any>(null);

  const load = async () => {
    if (summary || loading) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/users/${username}/summary`);
      if (res.ok) setSummary(await res.json());
    } finally {
      setLoading(false);
    }
  };

  const scheduleOpen = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    openTimer.current = setTimeout(() => {
      setOpen(true);
      load();
    }, 400);
  };
  const scheduleClose = () => {
    if (openTimer.current) clearTimeout(openTimer.current);
    closeTimer.current = setTimeout(() => {
      setOpen(false);
      setShowMenu(false);
    }, 300);
  };

  const sendFriendRequest = async () => {
    await fetch(`/api/users/${username}/friend-request`, { method: 'POST', headers: authHeaders() });
    setSummary((s) => (s ? { ...s, friendStatus: 'outgoing_pending' } : s));
    refreshFriendState();
  };

  const unfriend = async () => {
    if (!confirm(`Remove ${summary?.displayName} as a friend?`)) return;
    await fetch(`/api/users/${username}/friend-request`, { method: 'DELETE', headers: authHeaders() });
    setSummary((s) => (s ? { ...s, friendStatus: 'none' } : s));
    setShowMenu(false);
    refreshFriendState();
  };

  const blockUser = async () => {
    if (!confirm(`Block ${summary?.displayName}? They won't be able to see your profile or contact you.`)) return;
    await fetch(`/api/users/${username}/block`, { method: 'POST', headers: authHeaders() });
    setSummary((s) => (s ? { ...s, isBlocked: true, friendStatus: 'none' } : s));
    setShowMenu(false);
  };

  return (
    <span
      className="relative inline-block"
      onMouseEnter={scheduleOpen}
      onMouseLeave={scheduleClose}
    >
      {children}

      {open && (
        <div
          className="absolute z-30 top-full left-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-gray-200 p-4"
          onMouseEnter={() => clearTimeout(closeTimer.current)}
          onMouseLeave={scheduleClose}
        >
          {loading && !summary && <p className="text-sm text-gray-400">Loading…</p>}
          {summary && (
            <>
              <div className="flex items-start justify-between">
                <Link href={`/profile/${summary.username}`} className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
                    <img src={summary.avatarUrl || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                  </div>
                  <span className="font-semibold text-gray-900 hover:underline">{summary.displayName}</span>
                </Link>
                {summary.friendStatus !== 'self' && (
                  <button onClick={() => setShowMenu((m) => !m)} className="relative text-gray-400 hover:text-gray-600">
                    <MoreHorizontal size={18} />
                    {showMenu && (
                      <div className="absolute right-0 top-6 w-40 bg-white border border-gray-200 rounded-lg shadow-lg text-left z-10">
                        {summary.friendStatus === 'friends' && (
                          <button
                            onClick={unfriend}
                            className="block w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          >
                            Unfriend
                          </button>
                        )}
                        <button
                          onClick={blockUser}
                          className="block w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-gray-100"
                        >
                          Block
                        </button>
                        <button
                          onClick={() => { setShowReport(true); setShowMenu(false); }}
                          className="block w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                        >
                          Report
                        </button>
                      </div>
                    )}
                  </button>
                )}
              </div>

              {summary.mutualCount > 0 && (
                <div className="flex items-center gap-2 mt-3 text-xs text-gray-500">
                  <div className="flex -space-x-2">
                    {summary.mutualPreview.map((m) => (
                      <div key={m.id} className="w-5 h-5 rounded-full bg-gray-200 border border-white overflow-hidden">
                        <img src={m.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                      </div>
                    ))}
                  </div>
                  <span>
                    {summary.mutualCount} mutual friend{summary.mutualCount !== 1 ? 's' : ''}
                    {summary.mutualPreview[0] && `, including ${summary.mutualPreview[0].display_name}`}
                  </span>
                </div>
              )}

              {summary.friendStatus !== 'self' && (
                <div className="flex gap-2 mt-3">
                  {summary.friendStatus === 'friends' && (
                    <button className="flex-1 flex items-center justify-center gap-1.5 bg-gray-100 text-gray-700 font-semibold text-sm rounded-md py-1.5">
                      <UserCheck size={16} /> Friends
                    </button>
                  )}
                  {summary.friendStatus === 'none' && (
                    <button
                      onClick={sendFriendRequest}
                      className="flex-1 flex items-center justify-center gap-1.5 bg-blue-600 text-white font-semibold text-sm rounded-md py-1.5"
                    >
                      <UserPlus size={16} /> Add Friend
                    </button>
                  )}
                  {summary.friendStatus === 'outgoing_pending' && (
                    <button className="flex-1 flex items-center justify-center gap-1.5 bg-gray-100 text-gray-500 font-semibold text-sm rounded-md py-1.5" disabled>
                      <Clock size={16} /> Requested
                    </button>
                  )}
                  {summary.friendStatus === 'incoming_pending' && (
                    <button className="flex-1 flex items-center justify-center gap-1.5 bg-gray-100 text-gray-700 font-semibold text-sm rounded-md py-1.5">
                      <UserCheck size={16} /> Respond
                    </button>
                  )}
                  {!summary.isMessageBlocked && (
                    <Link
                      href={`/messages/${summary.username}`}
                      className="flex-1 flex items-center justify-center gap-1.5 bg-gray-100 text-gray-700 font-semibold text-sm rounded-md py-1.5"
                    >
                      <MessageCircle size={16} /> Message
                    </Link>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {showReport && summary && (
        <ReportModal targetType="user" targetId={summary.id} onClose={() => setShowReport(false)} />
      )}
    </span>
  );
}
