'use client';

import React, { useEffect, useState } from 'react';
import { chatFetch } from '@/lib/chatDevice';
import type { ChatMessage } from './MessageBubble';
import type { ConversationSummary } from './ConversationList';

export function ForwardModal({
  message,
  onClose,
  onForwarded,
}: {
  message: ChatMessage;
  onClose: () => void;
  onForwarded: () => void;
}) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);

  useEffect(() => {
    chatFetch('/api/conversations').then(async ({ res }) => res.ok && setConversations(await res.json()));
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const submit = async () => {
    setSending(true);
    try {
      await Promise.all(
        Array.from(selected).map((conversationId) =>
          chatFetch(`/api/conversations/${conversationId}/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ forwardFromMessageId: message.id }),
          })
        )
      );
      onForwarded();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(0,0,0,0.4)' }}>
      <div className="oc-card w-full max-w-sm p-4 max-h-[70vh] flex flex-col">
        <p className="font-semibold text-sm mb-3" style={{ color: 'var(--oc-ink)' }}>Forward message</p>
        <div className="flex-1 overflow-y-auto space-y-1">
          {conversations.map((c) => (
            <label key={c.id} className="flex items-center gap-2 p-2 rounded-lg cursor-pointer" style={{ background: selected.has(c.id) ? 'var(--oc-line)' : 'transparent' }}>
              <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
              <span className="text-sm truncate">{c.type === 'direct' ? c.otherUser?.displayName || c.otherUser?.username : c.title}</span>
            </label>
          ))}
        </div>
        <div className="flex gap-2 justify-end mt-3">
          <button className="oc-btn-ghost px-3 py-1.5 text-sm" onClick={onClose}>Cancel</button>
          <button className="oc-btn-primary px-3 py-1.5 text-sm disabled:opacity-50" disabled={selected.size === 0 || sending} onClick={submit}>
            {sending ? 'Sending…' : 'Forward'}
          </button>
        </div>
      </div>
    </div>
  );
}
