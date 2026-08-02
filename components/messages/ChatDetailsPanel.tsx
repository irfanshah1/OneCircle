'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import {
  X, Search, Bell, BellOff, Pin, Archive, ArchiveRestore, Trash2, Ban, Image as ImageIcon, Mic, Pencil, Check, Palette,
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

interface DetailShape {
  id: string;
  type: 'direct' | 'group';
  title: string | null;
  avatarUrl: string | null;
  otherUser: { id: number; username: string; displayName: string; avatarUrl: string | null } | null;
  settings: { isMuted: boolean; isArchived: boolean; isPinned: boolean };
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
  onUpdateSettings: (patch: Record<string, boolean>) => void;
  onBlock: () => void;
  onDeleteConversation: () => void;
  onThemeChange: (themeId: string | null) => void;
  onNicknameChange: (nickname: string | null) => void;
}) {
  const [tab, setTab] = useState<'main' | 'search' | 'media' | 'nickname' | 'theme'>('main');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [mediaKind, setMediaKind] = useState<'media' | 'files'>('media');
  const [mediaItems, setMediaItems] = useState<any[]>([]);
  const [nicknameInput, setNicknameInput] = useState(detail.nickname || '');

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

  return (
    <div
      className="absolute top-0 right-0 h-full w-full sm:w-[320px] flex flex-col z-40 oc-details-slide-in"
      style={{ background: 'var(--oc-paper-raised)', borderLeft: '1px solid var(--oc-line)' }}
    >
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
              <button className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3" onClick={() => setTab('search')}>
                <Search size={16} /> Search in conversation
              </button>
              {detail.type === 'direct' && (
                <button className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3" onClick={() => setTab('nickname')}>
                  <Pencil size={16} /> Nickname
                </button>
              )}
              <button className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3" onClick={() => setTab('theme')}>
                <Palette size={16} /> Theme
              </button>
              <button className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3" onClick={() => setTab('media')}>
                <ImageIcon size={16} /> Media, files &amp; links
              </button>
            </div>

            <div className="py-2" style={{ borderTop: '1px solid var(--oc-line)' }}>
              <button
                className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3"
                onClick={() => onUpdateSettings({ mute: !detail.settings.isMuted })}
              >
                {detail.settings.isMuted ? <Bell size={16} /> : <BellOff size={16} />} {detail.settings.isMuted ? 'Unmute' : 'Mute'} notifications
              </button>
              <button
                className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3"
                onClick={() => onUpdateSettings({ pinChat: !detail.settings.isPinned })}
              >
                <Pin size={16} /> {detail.settings.isPinned ? 'Unpin chat' : 'Pin chat'}
              </button>
              <button
                className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3"
                onClick={() => onUpdateSettings({ archive: !detail.settings.isArchived })}
              >
                {detail.settings.isArchived ? <ArchiveRestore size={16} /> : <Archive size={16} />} {detail.settings.isArchived ? 'Unarchive' : 'Archive'}
              </button>
              <button className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3" onClick={() => onUpdateSettings({ markUnread: true })}>
                Mark as unread
              </button>
            </div>

            <div className="py-2" style={{ borderTop: '1px solid var(--oc-line)' }}>
              {detail.type === 'direct' && detail.otherUser && (
                <button className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3" style={{ color: 'var(--oc-danger)' }} onClick={onBlock}>
                  <Ban size={16} /> Block {detail.otherUser.displayName || detail.otherUser.username}
                </button>
              )}
              <button className="oc-btn-ghost w-full text-left px-4 py-2.5 text-sm flex items-center gap-3" style={{ color: 'var(--oc-danger)' }} onClick={onDeleteConversation}>
                <Trash2 size={16} /> Delete conversation
              </button>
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
    </div>
  );
}
