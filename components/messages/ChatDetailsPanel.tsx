'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import {
  X, Search, Bell, BellOff, Pin, Archive, ArchiveRestore, Trash2, Ban, Image as ImageIcon, Mic, Pencil, Check, Palette, Clock, Infinity as InfinityIcon, ChevronRight,
} from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';

export interface ChatTheme {
  id: string;
  label: string;
  mine: string;
  gradient: string;
}

export const CHAT_THEMES: ChatTheme[] = [
  { id: 'violet', label: 'Violet', mine: '#6D4AFF', gradient: 'linear-gradient(135deg,#8A6DFF,#4B2FD9)' },
  { id: 'ocean', label: 'Ocean', mine: '#1E8FE0', gradient: 'linear-gradient(135deg,#5FC7FF,#1259A8)' },
  { id: 'sunset', label: 'Sunset', mine: '#FF6B57', gradient: 'linear-gradient(135deg,#FFB454,#FF4D6D)' },
  { id: 'forest', label: 'Forest', mine: '#14B8A6', gradient: 'linear-gradient(135deg,#5EEAD4,#0E7C6F)' },
  { id: 'rose', label: 'Rose', mine: '#EC4899', gradient: 'linear-gradient(135deg,#FF9EC4,#BE1868)' },
  { id: 'midnight', label: 'Midnight', mine: '#3B3B57', gradient: 'linear-gradient(135deg,#6B6B99,#1E1E33)' },
];

function ThemeSwatch({ theme, selected, onClick }: { theme: ChatTheme; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5"
      title={theme.label}
    >
      <span
        className="w-11 h-11 rounded-full flex items-center justify-center"
        style={{
          background: theme.gradient,
          boxShadow: selected ? '0 0 0 2px var(--oc-paper-raised), 0 0 0 4px var(--oc-violet)' : '0 1px 4px rgba(0,0,0,0.15)',
        }}
      >
        {selected && <Check size={16} color="#fff" strokeWidth={3} />}
      </span>
      <span className="text-[10px] oc-muted">{theme.label}</span>
    </button>
  );
}

function Row({ icon, label, danger, onClick }: { icon: React.ReactNode; label: React.ReactNode; danger?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`oc-details-row ${danger ? 'oc-details-row--danger' : ''}`}
      style={danger ? { color: 'var(--oc-danger)' } : undefined}
      onClick={onClick}
    >
      <span className="oc-details-icon">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}

interface DetailShape {
  id: string;
  type: 'direct' | 'group';
  title: string | null;
  avatarUrl: string | null;
  otherUser: { id: number; username: string; displayName: string; avatarUrl: string | null } | null;
  settings: { isMuted: boolean; mutedUntil?: string | null; isArchived: boolean; isPinned: boolean };
  nickname: string | null;
  chatTheme: string | null;
}

export function ChatDetailsPanel({
  conversationId,
  detail,
  onClose,
  onUpdateSettings,
  onBlock,
  onDeleteConversation,
  onThemeChange,
  onNicknameChange,
}: {
  conversationId: string;
  detail: DetailShape;
  onClose: () => void;
  onUpdateSettings: (patch: Record<string, boolean | number | string>) => void;
  onBlock: () => void;
  onDeleteConversation: () => void;
  onThemeChange: (themeId: string | null) => void;
  onNicknameChange: (nickname: string | null) => void;
}) {
  const [tab, setTab] = useState<'main' | 'search' | 'media' | 'nickname' | 'theme' | 'mute'>('main');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [mediaKind, setMediaKind] = useState<'media' | 'files'>('media');
  const [mediaItems, setMediaItems] = useState<any[]>([]);
  const [nicknameInput, setNicknameInput] = useState(detail.nickname || '');
  const [muteHours, setMuteHours] = useState(8);
  const [muteDays, setMuteDays] = useState(7);

  useEffect(() => {
    setNicknameInput(detail.nickname || '');
  }, [detail.nickname]);

  const runSearch = async (q: string) => {
    setSearchQuery(q);
    const { res } = await chatFetch(`/api/conversations/${conversationId}/search?q=${encodeURIComponent(q)}`);
    if (res.ok) setSearchResults(await res.json());
  };

  useEffect(() => {
    if (tab !== 'media') return;
    chatFetch(`/api/conversations/${conversationId}/media?kind=${mediaKind}`).then(async ({ res }) => {
      if (res.ok) setMediaItems(await res.json());
    });
  }, [tab, mediaKind, conversationId]);

  const saveNickname = async () => {
    await chatFetch(`/api/conversations/${conversationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: nicknameInput.trim() }),
    });
    onNicknameChange(nicknameInput.trim() || null);
    setTab('main');
  };

  const pickTheme = async (themeId: string) => {
    const next = detail.chatTheme === themeId ? '' : themeId;
    await chatFetch(`/api/conversations/${conversationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatTheme: next }),
    });
    onThemeChange(next || null);
  };

  const muteFor = (opts: { unit: 'hours' | 'days' } | { unit: 'forever' }) => {
    if (opts.unit === 'hours') onUpdateSettings({ mute: true, muteUnit: 'hours', muteHours });
    else if (opts.unit === 'days') onUpdateSettings({ mute: true, muteUnit: 'days', muteDays });
    else onUpdateSettings({ mute: true, muteUnit: 'forever' });
    setTab('main');
  };

  const unmute = () => {
    onUpdateSettings({ mute: false });
    setTab('main');
  };

  const muteStatusLabel = () => {
    if (!detail.settings.isMuted) return null;
    if (!detail.settings.mutedUntil) return 'Muted forever';
    const d = new Date(detail.settings.mutedUntil);
    if (Number.isNaN(d.getTime())) return 'Muted';
    const sameDay = d.toDateString() === new Date().toDateString();
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const date = sameDay ? `today, ${time}` : `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`;
    return `Muted until ${date}`;
  };

  const displayName = detail.type === 'direct' ? detail.otherUser?.displayName || detail.otherUser?.username : detail.title;
  const avatar = (detail.type === 'direct' ? detail.otherUser?.avatarUrl : detail.avatarUrl) || '/placeholder-user.svg';

  const Header = ({ title }: { title: string }) => (
    <div className="flex items-center justify-between px-4 py-3 shrink-0" style={{ borderBottom: '1px solid var(--oc-line)' }}>
      <p className="font-semibold text-sm" style={{ color: 'var(--oc-ink)' }}>{title}</p>
      <button className="oc-btn-ghost p-1.5 rounded-full" onClick={tab === 'main' ? onClose : () => setTab('main')}>
        <X size={16} />
      </button>
    </div>
  );

  const panelBody = (
    <>
      {tab === 'main' && (
        <>
          <Header title="Details" />
          <div className="flex-1 overflow-y-auto">
            <div className="flex flex-col items-center gap-2 px-4 pt-6 pb-5" style={{ borderBottom: '1px solid var(--oc-line)' }}>
              <div className="relative w-20 h-20 rounded-full overflow-hidden" style={{ background: 'var(--oc-line)' }}>
                <Image src={avatar} alt="" fill className="object-cover" unoptimized />
              </div>
              <p className="font-semibold text-sm" style={{ color: 'var(--oc-ink)' }}>{detail.nickname || displayName}</p>
              {detail.nickname && <p className="text-xs oc-muted">@{detail.otherUser?.username}</p>}
            </div>

            <div className="py-2">
              <Row icon={<Search size={16} />} label="Search in conversation" onClick={() => setTab('search')} />
              {detail.type === 'direct' && (
                <Row icon={<Pencil size={16} />} label="Nickname" onClick={() => setTab('nickname')} />
              )}
              <Row icon={<Palette size={16} />} label="Theme" onClick={() => setTab('theme')} />
              <Row icon={<ImageIcon size={16} />} label="Media, files & links" onClick={() => setTab('media')} />
            </div>

            <div className="py-2" style={{ borderTop: '1px solid var(--oc-line)' }}>
              <button
                type="button"
                className="oc-details-row"
                onClick={() => setTab('mute')}
              >
                <span className="oc-details-icon">{detail.settings.isMuted ? <BellOff size={16} /> : <Bell size={16} />}</span>
                <span className="flex-1 min-w-0 text-left">
                  <span className="block truncate">{detail.settings.isMuted ? 'Notifications muted' : 'Mute notifications'}</span>
                  {detail.settings.isMuted && <span className="block text-[11px] oc-muted truncate">{muteStatusLabel()}</span>}
                </span>
                <ChevronRight size={15} className="oc-muted shrink-0" />
              </button>
              <Row
                icon={<Pin size={16} />}
                label={detail.settings.isPinned ? 'Unpin chat' : 'Pin chat'}
                onClick={() => onUpdateSettings({ pinChat: !detail.settings.isPinned })}
              />
              <Row
                icon={detail.settings.isArchived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
                label={detail.settings.isArchived ? 'Unarchive' : 'Archive'}
                onClick={() => onUpdateSettings({ archive: !detail.settings.isArchived })}
              />
              <Row icon={<span className="text-xs font-semibold">•</span>} label="Mark as unread" onClick={() => onUpdateSettings({ markUnread: true })} />
            </div>

            <div className="py-2" style={{ borderTop: '1px solid var(--oc-line)' }}>
              {detail.type === 'direct' && detail.otherUser && (
                <Row icon={<Ban size={16} />} label={`Block ${detail.otherUser.displayName || detail.otherUser.username}`} danger onClick={onBlock} />
              )}
              <Row icon={<Trash2 size={16} />} label="Delete conversation" danger onClick={onDeleteConversation} />
            </div>
          </div>
        </>
      )}

      {tab === 'search' && (
        <>
          <Header title="Search in conversation" />
          <div className="p-3">
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => runSearch(e.target.value)}
              placeholder="Search messages"
              className="oc-input w-full py-2 text-sm"
            />
            <div className="mt-3 space-y-1 max-h-[70vh] overflow-y-auto">
              {searchResults.map((r) => (
                <div key={r.id} className="text-xs oc-muted truncate px-1 py-1.5">{r.body || `a ${r.type}`}</div>
              ))}
              {searchQuery && searchResults.length === 0 && <p className="text-xs oc-muted px-1">No matches.</p>}
            </div>
          </div>
        </>
      )}

      {tab === 'nickname' && (
        <>
          <Header title="Nickname" />
          <div className="p-4">
            <p className="text-xs oc-muted mb-3">Only you will see this nickname.</p>
            <input
              autoFocus
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              placeholder={displayName || ''}
              className="oc-input w-full py-2 text-sm mb-3"
              maxLength={50}
            />
            <button className="oc-btn-primary w-full py-2 text-sm rounded-full" onClick={saveNickname}>Save</button>
          </div>
        </>
      )}

      {tab === 'theme' && (
        <>
          <Header title="Theme" />
          <div className="p-4 grid grid-cols-3 gap-4">
            {CHAT_THEMES.map((t) => (
              <ThemeSwatch key={t.id} theme={t} selected={detail.chatTheme === t.id} onClick={() => pickTheme(t.id)} />
            ))}
          </div>
          <p className="text-xs oc-muted px-4">Changes the bubble color for this chat, just for you.</p>
        </>
      )}

      {tab === 'mute' && (
        <>
          <Header title="Mute notifications" />
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {detail.settings.isMuted && (
              <div
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl"
                style={{ background: 'var(--oc-paper)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <BellOff size={15} className="oc-muted shrink-0" />
                  <p className="text-xs oc-muted truncate">{muteStatusLabel()}</p>
                </div>
                <button type="button" className="oc-btn-ghost text-xs px-3 py-1.5 rounded-full shrink-0" onClick={unmute}>
                  Unmute
                </button>
              </div>
            )}

            <p className="text-xs oc-muted -mb-2">You won't get notifications for this chat, but it'll still show up in your list.</p>

            {/* i) mute for __ hours */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="oc-details-icon"><Clock size={16} /></span>
                <span className="text-sm truncate">For</span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={muteHours}
                  onChange={(e) => setMuteHours(Math.max(1, Math.min(720, parseInt(e.target.value) || 1)))}
                  className="oc-input w-16 py-1.5 text-sm text-center"
                />
                <span className="text-sm">hour{muteHours === 1 ? '' : 's'}</span>
              </div>
              <button type="button" className="oc-btn-primary text-xs px-3 py-1.5 rounded-full shrink-0" onClick={() => muteFor({ unit: 'hours' })}>
                Mute
              </button>
            </div>

            {/* ii) mute for __ days */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="oc-details-icon"><Clock size={16} /></span>
                <span className="text-sm truncate">For</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={muteDays}
                  onChange={(e) => setMuteDays(Math.max(1, Math.min(365, parseInt(e.target.value) || 1)))}
                  className="oc-input w-16 py-1.5 text-sm text-center"
                />
                <span className="text-sm">day{muteDays === 1 ? '' : 's'}</span>
              </div>
              <button type="button" className="oc-btn-primary text-xs px-3 py-1.5 rounded-full shrink-0" onClick={() => muteFor({ unit: 'days' })}>
                Mute
              </button>
            </div>

            {/* iii) forever */}
            <div className="flex items-center justify-between gap-3" style={{ borderTop: '1px solid var(--oc-line)', paddingTop: '1.1rem' }}>
              <div className="flex items-center gap-2 min-w-0">
                <span className="oc-details-icon"><InfinityIcon size={16} /></span>
                <span className="text-sm truncate">Until I turn it back on</span>
              </div>
              <button type="button" className="oc-btn-primary text-xs px-3 py-1.5 rounded-full shrink-0" onClick={() => muteFor({ unit: 'forever' })}>
                Mute
              </button>
            </div>
          </div>
        </>
      )}

      {tab === 'media' && (
        <>
          <Header title="Media, files & links" />
          <div className="flex gap-1 px-3 pt-2">
            <button
              className="flex-1 text-xs py-1.5 rounded-full"
              style={{ background: mediaKind === 'media' ? 'var(--oc-violet)' : 'var(--oc-paper)', color: mediaKind === 'media' ? '#fff' : 'var(--oc-ink)' }}
              onClick={() => setMediaKind('media')}
            >
              Media
            </button>
            <button
              className="flex-1 text-xs py-1.5 rounded-full"
              style={{ background: mediaKind === 'files' ? 'var(--oc-violet)' : 'var(--oc-paper)', color: mediaKind === 'files' ? '#fff' : 'var(--oc-ink)' }}
              onClick={() => setMediaKind('files')}
            >
              Voice notes
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {mediaItems.length === 0 && (
              <p className="text-xs oc-muted text-center mt-8">
                {mediaKind === 'media' ? <ImageIcon size={20} className="mx-auto mb-2 oc-muted" /> : <Mic size={20} className="mx-auto mb-2 oc-muted" />}
                Nothing shared yet.
              </p>
            )}
            {mediaKind === 'media' ? (
              <div className="grid grid-cols-3 gap-1">
                {mediaItems.map((m) =>
                  m.type === 'video' ? (
                    <video key={m.id} src={m.url} className="w-full h-24 object-cover rounded-md" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={m.id} src={m.url} alt="" className="w-full h-24 object-cover rounded-md" />
                  )
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {mediaItems.map((m) => (
                  <audio key={m.id} src={m.url} controls className="w-full h-9" />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );

  return (
    <>
      {/* Desktop/tablet: a real third column that shares space with the
          chat area, so opening it shrinks the conversation instead of
          covering it. */}
      <div
        className="hidden sm:flex sm:w-[320px] h-full flex-col shrink-0 oc-details-slide-in"
        style={{ background: 'var(--oc-paper-raised)', borderLeft: '1px solid var(--oc-line)' }}
      >
        {panelBody}
      </div>

      {/* Mobile: not enough width for a 3rd column, so it takes over the
          full screen instead, like a native settings sheet. */}
      <div className="sm:hidden fixed inset-0 z-40 flex flex-col oc-details-slide-in" style={{ background: 'var(--oc-paper-raised)' }}>
        {panelBody}
      </div>
    </>
  );
}
