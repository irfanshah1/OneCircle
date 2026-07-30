'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Image from 'next/image';
import { MoreVertical, Pin, BellOff, Bell, Archive, ArchiveRestore, Trash2, Search, X } from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';
import { MessageBubble, type ChatMessage } from './MessageBubble';
import { MessageComposer } from './MessageComposer';
import { ForwardModal } from './ForwardModal';

interface ConversationDetail {
  id: number;
  type: 'direct' | 'group';
  title: string | null;
  avatarUrl: string | null;
  otherUser: { id: number; username: string; displayName: string; avatarUrl: string | null; lastActiveAt: string | null } | null;
  settings: { isMuted: boolean; isArchived: boolean; isPinned: boolean };
  pinnedMessages: { id: number; body: string | null; message_type: string }[];
}

export function ChatWindow({ conversationId }: { conversationId: number }) {
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [forwardMessage, setForwardMessage] = useState<ChatMessage | null>(null);
  const [editMessage, setEditMessage] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [typingUsers, setTypingUsers] = useState<{ userId: number; displayName: string }[]>([]);
  const [viewOnceMedia, setViewOnceMedia] = useState<{ url: string; type: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTypingPing = useRef(0);

  const loadDetail = useCallback(async () => {
    const { res } = await chatFetch(`/api/conversations/${conversationId}`);
    if (res.ok) setDetail(await res.json());
  }, [conversationId]);

  const loadMessages = useCallback(async () => {
    const { res } = await chatFetch(`/api/conversations/${conversationId}/messages`);
    if (res.ok) {
      setMessages(await res.json());
      chatFetch(`/api/conversations/${conversationId}/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
    }
    setLoading(false);
  }, [conversationId]);

  useEffect(() => {
    setLoading(true);
    loadDetail();
    loadMessages();
    const poll = setInterval(loadMessages, 3000);
    const typingPoll = setInterval(async () => {
      const { res } = await chatFetch(`/api/conversations/${conversationId}/typing`);
      if (res.ok) setTypingUsers(await res.json());
    }, 2500);
    return () => {
      clearInterval(poll);
      clearInterval(typingPoll);
    };
  }, [conversationId, loadDetail, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const onTyping = () => {
    const now = Date.now();
    if (now - lastTypingPing.current < 2500) return;
    lastTypingPing.current = now;
    chatFetch(`/api/conversations/${conversationId}/typing`, { method: 'POST' });
  };

  const handleReact = async (m: ChatMessage, emoji: string) => {
    setMessages((prev) => prev.map((msg) => (msg.id === m.id ? { ...msg, reactions: [...msg.reactions.filter((r) => r.userId !== -1), { userId: -1, emoji }] } : msg)));
    await chatFetch(`/api/messages/${m.id}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emoji }),
    });
    loadMessages();
  };

  const handleDelete = async (m: ChatMessage, scope: 'me' | 'everyone') => {
    await chatFetch(`/api/messages/${m.id}?scope=${scope}`, { method: 'DELETE' });
    loadMessages();
  };

  const handlePin = async (m: ChatMessage) => {
    await chatFetch(`/api/messages/${m.id}/pin`, { method: m.isPinned ? 'DELETE' : 'POST' });
    loadMessages();
    loadDetail();
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMessage) return;
    await chatFetch(`/api/messages/${editMessage.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: editText }),
    });
    setEditMessage(null);
    loadMessages();
  };

  const handleOpenViewOnce = async (m: ChatMessage) => {
    const { res } = await chatFetch(`/api/messages/${m.id}/view`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setViewOnceMedia({ url: data.imageUrl || data.mediaUrl, type: data.type });
      loadMessages();
    }
  };

  const updateSettings = async (patch: Record<string, boolean>) => {
    await chatFetch(`/api/conversations/${conversationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    loadDetail();
    setMenuOpen(false);
  };

  const deleteConversation = async () => {
    if (!confirm('Delete this conversation? It will only be removed for you.')) return;
    await chatFetch(`/api/conversations/${conversationId}`, { method: 'DELETE' });
    setMessages([]);
    setMenuOpen(false);
  };

  const runSearch = async (q: string) => {
    setSearchQuery(q);
    const { res } = await chatFetch(`/api/conversations/${conversationId}/search?q=${encodeURIComponent(q)}`);
    if (res.ok) setSearchResults(await res.json());
  };

  if (loading || !detail) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="oc-skeleton w-8 h-8 rounded-full" />
      </div>
    );
  }

  const title = detail.type === 'direct' ? detail.otherUser?.displayName || detail.otherUser?.username : detail.title;
  const avatar = detail.type === 'direct' ? detail.otherUser?.avatarUrl : detail.avatarUrl;

  return (
    <div className="flex-1 flex flex-col h-full min-w-0">
      <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid var(--oc-line)' }}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-10 h-10 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
            {avatar && <Image src={avatar} alt="" fill className="object-cover" unoptimized />}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-sm truncate" style={{ color: 'var(--oc-ink)' }}>{title}</p>
            <p className="text-xs oc-muted truncate">
              {typingUsers.length > 0 ? 'typing…' : detail.otherUser?.lastActiveAt ? 'Active recently' : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 relative">
          <button className="oc-btn-ghost p-2 rounded-full" onClick={() => setSearchOpen((v) => !v)}>
            <Search size={18} />
          </button>
          <button className="oc-btn-ghost p-2 rounded-full" onClick={() => setMenuOpen((v) => !v)}>
            <MoreVertical size={18} />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 w-52 rounded-xl shadow-lg z-30 p-1" style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)' }}>
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" onClick={() => updateSettings({ mute: !detail.settings.isMuted })}>
                {detail.settings.isMuted ? <Bell size={15} /> : <BellOff size={15} />} {detail.settings.isMuted ? 'Unmute' : 'Mute'}
              </button>
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" onClick={() => updateSettings({ pinChat: !detail.settings.isPinned })}>
                <Pin size={15} /> {detail.settings.isPinned ? 'Unpin chat' : 'Pin chat'}
              </button>
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" onClick={() => updateSettings({ archive: !detail.settings.isArchived })}>
                {detail.settings.isArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />} {detail.settings.isArchived ? 'Unarchive' : 'Archive'}
              </button>
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" onClick={() => updateSettings({ markUnread: true })}>
                Mark as unread
              </button>
              <button className="oc-btn-ghost w-full text-left px-3 py-2 text-sm flex items-center gap-2" style={{ color: 'var(--oc-danger)' }} onClick={deleteConversation}>
                <Trash2 size={15} /> Delete conversation
              </button>
            </div>
          )}
        </div>
      </div>

      {detail.pinnedMessages.length > 0 && (
        <div className="px-4 py-2 flex items-center gap-2 text-xs overflow-x-auto" style={{ borderBottom: '1px solid var(--oc-line)', background: 'var(--oc-paper)' }}>
          <Pin size={12} className="shrink-0" />
          {detail.pinnedMessages.map((p) => (
            <span key={p.id} className="truncate max-w-[200px] oc-muted">{p.body || `a ${p.message_type}`}</span>
          ))}
        </div>
      )}

      {searchOpen && (
        <div className="px-4 py-2" style={{ borderBottom: '1px solid var(--oc-line)' }}>
          <div className="flex items-center gap-2">
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => runSearch(e.target.value)}
              placeholder="Search in this chat"
              className="oc-input flex-1 py-1.5 text-sm"
            />
            <button onClick={() => { setSearchOpen(false); setSearchResults([]); setSearchQuery(''); }}><X size={16} /></button>
          </div>
          {searchQuery && (
            <div className="mt-2 max-h-40 overflow-y-auto space-y-1">
              {searchResults.map((r) => (
                <div key={r.id} className="text-xs oc-muted truncate">{r.body || `a ${r.type}`}</div>
              ))}
              {searchResults.length === 0 && <p className="text-xs oc-muted">No matches.</p>}
            </div>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {messages.map((m) => (
          <MessageBubble
            key={m.id}
            message={m}
            onReply={setReplyTo}
            onForward={setForwardMessage}
            onEdit={(msg) => { setEditMessage(msg); setEditText(msg.body || ''); }}
            onDelete={handleDelete}
            onPin={handlePin}
            onReact={handleReact}
            onOpenViewOnce={handleOpenViewOnce}
          />
        ))}
        <div ref={bottomRef} />
      </div>

      <MessageComposer
        conversationId={conversationId}
        replyTo={replyTo}
        onClearReply={() => setReplyTo(null)}
        onSent={(m) => setMessages((prev) => [...prev, m])}
        onTyping={onTyping}
      />

      {forwardMessage && (
        <ForwardModal
          message={forwardMessage}
          onClose={() => setForwardMessage(null)}
          onForwarded={() => setForwardMessage(null)}
        />
      )}

      {editMessage && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.4)' }}>
          <form onSubmit={handleEditSubmit} className="oc-card w-full max-w-sm p-4">
            <p className="font-semibold text-sm mb-2" style={{ color: 'var(--oc-ink)' }}>Edit message</p>
            <textarea value={editText} onChange={(e) => setEditText(e.target.value)} className="oc-input w-full p-2 text-sm mb-3" rows={3} />
            <div className="flex gap-2 justify-end">
              <button type="button" className="oc-btn-ghost px-3 py-1.5 text-sm" onClick={() => setEditMessage(null)}>Cancel</button>
              <button type="submit" className="oc-btn-primary px-3 py-1.5 text-sm">Save</button>
            </div>
          </form>
        </div>
      )}

      {viewOnceMedia && (
        <div
          className="fixed inset-0 flex items-center justify-center z-50"
          style={{ background: 'rgba(0,0,0,0.85)' }}
          onClick={() => setViewOnceMedia(null)}
        >
          {viewOnceMedia.type === 'video' ? (
            <video src={viewOnceMedia.url} controls autoPlay className="max-w-[90vw] max-h-[85vh]" />
          ) : (
            <img src={viewOnceMedia.url} alt="" className="max-w-[90vw] max-h-[85vh] object-contain" />
          )}
        </div>
      )}
    </div>
  );
}
