'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { Plus, X } from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';
import { isOnline, useActiveStatusPolling } from '@/lib/activeStatus';
import { extractFirstUrl } from '@/lib/linkify';
import { LinkifiedText } from '@/components/LinkifiedText';
import { LinkPreviewCard } from '@/components/LinkPreviewCard';

interface NoteEntry {
  id: number;
  text: string;
  emoji: string | null;
  createdAt: string;
  expiresAt: string;
  isMine: boolean;
  user: { id: number; username: string; displayName: string; avatarUrl: string | null; lastActiveAt: string | null };
}

const QUICK_PROMPTS = ['💭 Thinking of...', '🎧 Listening to...', '📍 At...', '☕ Need coffee', '📚 Studying'];

export function NotesTray({
  currentUserId,
  currentUserAvatarUrl,
  currentUserAvatarPosition,
}: {
  currentUserId: number;
  /** The signed-in user's own avatar, so the "Your note" slot shows their
   *  real picture instead of the generic placeholder - the placeholder was
   *  only ever meant as a fallback for *other* people whose avatar failed
   *  to load, not as a stand-in for yourself. */
  currentUserAvatarUrl?: string | null;
  currentUserAvatarPosition?: { x?: number; y?: number };
}) {
  const [notes, setNotes] = useState<NoteEntry[]>([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [detail, setDetail] = useState<NoteEntry | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const { res } = await chatFetch('/api/notes');
    if (res.ok) setNotes(await res.json());
  };

  useActiveStatusPolling(load);

  const mine = notes.find((n) => n.isMine);
  const others = notes.filter((n) => !n.isMine);

  const post = async () => {
    const text = draft.trim();
    if (!text) return;
    setSaving(true);
    const { res } = await chatFetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (res.ok) {
      setDraft('');
      setComposerOpen(false);
      load();
    }
    setSaving(false);
  };

  const removeMine = async () => {
    await chatFetch('/api/notes', { method: 'DELETE' });
    setDetail(null);
    load();
  };

  const detailUrl = detail ? extractFirstUrl(detail.text) : null;

  return (
    <div className="-mx-1 px-1 mb-3 overflow-x-auto">
      <div className="flex gap-4">
        {/* Your own slot: shows your live note bubble if you have one,
            otherwise a plain "Your note" add button. */}
        <button type="button" onClick={() => setComposerOpen(true)} className="flex flex-col items-center gap-1 shrink-0 w-16">
          <div className="relative">
            {mine && (
              <div
                className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-1 rounded-2xl text-[10px] whitespace-nowrap max-w-[110px] truncate z-10"
                style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)', color: 'var(--oc-ink)' }}
              >
                {mine.text}
              </div>
            )}
            <div className={mine ? 'oc-orbit-ring' : ''}>
              <div className={mine ? 'oc-orbit-inner' : ''}>
                <div className="relative w-12 h-12 rounded-full overflow-hidden" style={{ background: 'var(--oc-line)' }}>
                  <Image
                    src={currentUserAvatarUrl || '/placeholder-user.svg'}
                    alt=""
                    fill
                    className="object-cover"
                    unoptimized
                    style={{
                      objectPosition: `${currentUserAvatarPosition?.x ?? 50}% ${currentUserAvatarPosition?.y ?? 50}%`,
                    }}
                  />
                </div>
              </div>
            </div>
            {/* You're always "active now" while you're the one looking at
                this screen, so the own-avatar slot gets the same green
                active dot everyone else's does - Messenger shows this too.
                Sits bottom-left so it doesn't collide with the add badge. */}
            <span
              className="absolute bottom-0 left-0 w-3 h-3 rounded-full"
              style={{ background: 'var(--oc-teal)', border: '2px solid var(--oc-paper-raised)' }}
              aria-label="Active now"
            />
            <span
              className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center"
              style={{ background: 'var(--oc-violet)', color: '#fff', border: '2px solid var(--oc-paper-raised)' }}
            >
              <Plus size={11} />
            </span>
          </div>
          <span className="text-[11px] oc-muted truncate w-full text-center">Your note</span>
        </button>

        {others.map((n) => (
          <button key={n.id} type="button" onClick={() => setDetail(n)} className="flex flex-col items-center gap-1 shrink-0 w-16">
            <div className="relative">
              <div
                className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-1 rounded-2xl text-[10px] whitespace-nowrap max-w-[110px] truncate z-10"
                style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)', color: 'var(--oc-ink)' }}
              >
                {n.text}
              </div>
              <div className="oc-orbit-ring">
                <div className="oc-orbit-inner">
                  <div className="relative w-12 h-12 rounded-full overflow-hidden" style={{ background: 'var(--oc-line)' }}>
                    <Image src={n.user.avatarUrl || '/placeholder-user.svg'} alt="" fill className="object-cover" unoptimized />
                  </div>
                </div>
              </div>
              {isOnline(n.user.lastActiveAt) && (
                <span
                  className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
                  style={{ background: 'var(--oc-teal)', border: '2px solid var(--oc-paper-raised)' }}
                />
              )}
            </div>
            <span className="text-[11px] truncate w-full text-center" style={{ color: 'var(--oc-ink)' }}>
              {n.user.displayName?.split(' ')[0] || n.user.username}
            </span>
          </button>
        ))}
      </div>

      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={() => setComposerOpen(false)}>
          <div
            className="w-full sm:w-96 rounded-t-3xl sm:rounded-3xl p-4"
            style={{ background: 'var(--oc-paper-raised)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <p className="font-display font-bold" style={{ color: 'var(--oc-ink)' }}>Share a note</p>
              <button onClick={() => setComposerOpen(false)}><X size={18} /></button>
            </div>
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 60))}
              placeholder="Share a thought, link, or what's on your mind…"
              rows={3}
              className="oc-input w-full text-sm resize-none mb-1"
            />
            <p className="text-[11px] oc-muted text-right mb-3">{draft.length}/60 · visible to friends for 24h</p>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDraft(p.slice(2))}
                  className="text-xs px-2.5 py-1 rounded-full oc-btn-ghost"
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              {mine && (
                <button type="button" onClick={removeMine} className="oc-btn-danger flex-1 py-2 text-sm">
                  Remove note
                </button>
              )}
              <button type="button" disabled={!draft.trim() || saving} onClick={post} className="oc-btn-primary flex-1 py-2 text-sm disabled:opacity-50">
                Share
              </button>
            </div>
          </div>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={() => setDetail(null)}>
          <div className="w-full sm:w-80 rounded-t-3xl sm:rounded-3xl p-4" style={{ background: 'var(--oc-paper-raised)' }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-3">
              <div className="relative w-9 h-9 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
                <Image src={detail.user.avatarUrl || '/placeholder-user.svg'} alt="" fill className="object-cover" unoptimized />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate" style={{ color: 'var(--oc-ink)' }}>{detail.user.displayName}</p>
                <p className="text-[11px] oc-muted">@{detail.user.username}</p>
              </div>
              <button className="ml-auto" onClick={() => setDetail(null)}><X size={18} /></button>
            </div>
            <p className="text-sm mb-1" style={{ color: 'var(--oc-ink)' }}>
              <LinkifiedText text={detail.text} linkStyle={{ color: 'var(--oc-chat-mine, var(--oc-violet))' }} />
            </p>
            {detailUrl && <LinkPreviewCard url={detailUrl} />}
          </div>
        </div>
      )}
    </div>
  );
}
