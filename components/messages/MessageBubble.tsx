'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  Check, CheckCheck, Pin, CornerUpLeft, Forward, Copy, Trash2, Pencil, Eye, Play, ChevronDown, SmilePlus,
} from 'lucide-react';

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderId: number;
  type: 'text' | 'image' | 'video' | 'voice' | 'gif' | 'sticker' | 'share' | 'link';
  body: string | null;
  imageUrl: string | null;
  mediaUrl: string | null;
  mediaDurationSeconds: number | null;
  isViewOnce: boolean;
  allowReplay: boolean;
  viewOnceOpened: boolean;
  shareType: string | null;
  shareRefId: number | null;
  shareMeta: any;
  isForwarded: boolean;
  isDeleted: boolean;
  isEdited: boolean;
  isPinned: boolean;
  replyTo: { id: number; senderId: number; body: string | null; type: string; isDeleted: boolean } | null;
  reactions: { userId: number; emoji: string }[];
  isMine: boolean;
  isRead: boolean;
  createdAt: string;
  media: { url: string; type: 'image' | 'video' }[];
}

const REACTION_EMOJI = ['❤️', '😂', '😮', '😢', '👍', '👎'];
const UNSEND_WINDOW_MS = 3 * 60 * 1000;
const EDIT_WINDOW_MS = 3 * 60 * 1000;

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function ReactionPill({ emoji, count, justAdded }: { emoji: string; count: number; justAdded: boolean }) {
  return (
    <span
      className={`text-xs rounded-full px-1.5 py-0.5 -mt-2 relative z-10 shadow-sm ${justAdded ? 'oc-reaction-pop' : ''}`}
      style={{ background: 'var(--oc-paper)', border: '1px solid var(--oc-line)' }}
    >
      {emoji} {count > 1 ? count : ''}
    </span>
  );
}

export function MessageBubble({
  message,
  onReply,
  onForward,
  onEdit,
  onDelete,
  onPin,
  onReact,
  onOpenViewOnce,
}: {
  message: ChatMessage;
  onReply: (m: ChatMessage) => void;
  onForward: (m: ChatMessage) => void;
  onEdit: (m: ChatMessage) => void;
  onDelete: (m: ChatMessage, scope: 'me' | 'everyone') => void;
  onPin: (m: ChatMessage) => void;
  onReact: (m: ChatMessage, emoji: string) => void;
  onOpenViewOnce: (m: ChatMessage) => void;
}) {
  const [actionsOpen, setActionsOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [justReacted, setJustReacted] = useState<string | null>(null);

  const reactionCounts = message.reactions.reduce<Record<string, number>>((acc, r) => {
    acc[r.emoji] = (acc[r.emoji] || 0) + 1;
    return acc;
  }, {});

  const bubbleBg = message.isMine ? 'var(--oc-violet)' : 'var(--oc-line)';
  const bubbleColor = message.isMine ? '#fff' : 'var(--oc-ink)';

  const ageMs = Date.now() - new Date(message.createdAt).getTime();
  const canEdit = message.isMine && message.type === 'text' && ageMs < EDIT_WINDOW_MS;
  const canUnsend = message.isMine && !message.isRead && ageMs < UNSEND_WINDOW_MS;

  const copyText = () => {
    if (message.body) navigator.clipboard.writeText(message.body);
    setActionsOpen(false);
  };

  const react = (emoji: string) => {
    onReact(message, emoji);
    setJustReacted(emoji);
    setTimeout(() => setJustReacted(null), 350);
    setPickerOpen(false);
    setActionsOpen(false);
  };

  if (message.isDeleted) {
    return (
      <div className={`flex ${message.isMine ? 'justify-end' : 'justify-start'} mb-2`}>
        <div className="text-xs italic oc-muted px-3 py-2 rounded-2xl" style={{ border: '1px dashed var(--oc-line)' }}>
          This message was deleted
        </div>
      </div>
    );
  }

  const actionsBar = (
    <div className={`flex items-center gap-0.5 self-end mb-1 relative ${actionsOpen ? 'oc-msg-actions-open' : ''} oc-msg-actions`}>
      <div className="relative">
        <button
          className="oc-btn-ghost p-1.5 rounded-full oc-emoji-btn"
          title="React"
          onClick={(e) => {
            e.stopPropagation();
            setPickerOpen((v) => !v);
            setActionsOpen(false);
          }}
        >
          <SmilePlus size={15} />
        </button>
        {pickerOpen && (
          <div
            className="absolute bottom-full mb-1 flex gap-1 p-1.5 rounded-full shadow-lg z-30 oc-picker-in"
            style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)', [message.isMine ? 'right' : 'left']: 0 }}
          >
            {REACTION_EMOJI.map((emoji) => (
              <button key={emoji} className="text-lg oc-emoji-btn" onClick={(e) => { e.stopPropagation(); react(emoji); }}>
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        className="oc-btn-ghost p-1.5 rounded-full"
        title="More"
        onClick={(e) => {
          e.stopPropagation();
          setActionsOpen((v) => !v);
          setPickerOpen(false);
        }}
      >
        <ChevronDown size={15} />
      </button>
    </div>
  );

  return (
    <div className={`flex ${message.isMine ? 'justify-end' : 'justify-start'} mb-1 group`}>
      <div className={`max-w-[85%] sm:max-w-[75%] flex items-end gap-1 ${message.isMine ? 'flex-row-reverse' : 'flex-row'}`}>
        {actionsBar}

        <div className="flex flex-col" style={{ alignItems: message.isMine ? 'flex-end' : 'flex-start' }}>
          {message.isPinned && (
            <div className="flex items-center gap-1 text-[11px] oc-muted mb-0.5">
              <Pin size={10} /> Pinned
            </div>
          )}

          {message.replyTo && (
            <div
              className="text-xs px-2.5 py-1.5 rounded-xl mb-1 opacity-80 max-w-full truncate"
              style={{ background: 'var(--oc-paper)', border: '1px solid var(--oc-line)' }}
            >
              {message.replyTo.isDeleted ? 'Original message deleted' : message.replyTo.body || `a ${message.replyTo.type}`}
            </div>
          )}

          {message.isForwarded && (
            <div className="flex items-center gap-1 text-[11px] oc-muted mb-0.5">
              <Forward size={10} /> Forwarded
            </div>
          )}

          <div className="relative rounded-2xl px-3.5 py-2" style={{ background: bubbleBg, color: bubbleColor }}>
            {message.type === 'text' && <p className="text-sm whitespace-pre-wrap break-words">{message.body}</p>}

            {message.type === 'sticker' && <div className="text-5xl leading-none py-1 oc-reaction-pop">{message.body}</div>}

            {message.type === 'gif' && message.mediaUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={message.mediaUrl} alt="GIF" className="rounded-lg max-w-[220px]" />
            )}

            {message.type === 'image' && message.imageUrl && (
              message.isViewOnce ? (
                <button
                  onClick={() => onOpenViewOnce(message)}
                  disabled={message.viewOnceOpened && !message.isMine}
                  className="flex items-center gap-2 text-sm px-2 py-1.5 disabled:opacity-60"
                >
                  <Eye size={16} /> {message.viewOnceOpened ? 'Opened' : 'View once photo - tap to open'}
                </button>
              ) : (
                <div className="rounded-lg overflow-hidden max-w-[240px]">
                  <Image src={message.imageUrl} alt="" width={240} height={240} className="w-full h-auto object-cover" unoptimized />
                </div>
              )
            )}

            {message.type === 'video' && message.mediaUrl && (
              message.isViewOnce ? (
                <button
                  onClick={() => onOpenViewOnce(message)}
                  disabled={message.viewOnceOpened && !message.isMine}
                  className="flex items-center gap-2 text-sm px-2 py-1.5 disabled:opacity-60"
                >
                  <Play size={16} /> {message.viewOnceOpened ? 'Opened' : 'View once video - tap to open'}
                </button>
              ) : (
                <video src={message.mediaUrl} controls className="rounded-lg max-w-[260px]" />
              )
            )}

            {message.type === 'voice' && message.mediaUrl && (
              <audio src={message.mediaUrl} controls className="max-w-[220px]" />
            )}

            {(message.type === 'share' || message.type === 'link') && (
              <div className="w-56">
                {message.body && <p className="text-sm mb-1.5">{message.body}</p>}
                <div className="rounded-lg overflow-hidden" style={{ background: 'var(--oc-paper)', color: 'var(--oc-ink)' }}>
                  {message.shareMeta?.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={message.shareMeta.image} alt="" className="w-full h-28 object-cover" />
                  )}
                  <div className="p-2">
                    <p className="text-xs font-semibold uppercase oc-muted">{message.shareType}</p>
                    <p className="text-sm font-medium truncate">{message.shareMeta?.title || 'Shared content'}</p>
                    {message.shareMeta?.subtitle && (
                      <p className="text-xs oc-muted truncate">{message.shareMeta.subtitle}</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {message.media.length > 0 && (
              <div className="grid grid-cols-2 gap-1 mt-1 max-w-[240px]">
                {message.media.map((m, i) =>
                  m.type === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={m.url} alt="" className="rounded-lg w-full h-24 object-cover" />
                  ) : (
                    <video key={i} src={m.url} className="rounded-lg w-full h-24 object-cover" />
                  )
                )}
              </div>
            )}

            <div className="flex items-center gap-1 justify-end mt-0.5">
              <span className="text-[10px] opacity-70">{timeLabel(message.createdAt)}{message.isEdited ? ' · edited' : ''}</span>
              {message.isMine && (message.isRead ? <CheckCheck size={12} /> : <Check size={12} />)}
            </div>

            {Object.keys(reactionCounts).length > 0 && (
              <div className="absolute -bottom-3 left-1 flex gap-0.5">
                {Object.entries(reactionCounts).map(([emoji, count]) => (
                  <ReactionPill key={emoji} emoji={emoji} count={count} justAdded={justReacted === emoji} />
                ))}
              </div>
            )}
          </div>

          {actionsOpen && (
            <div
              className="mt-3 flex flex-wrap gap-1 p-1.5 rounded-xl shadow-md z-20 oc-picker-in"
              style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)' }}
            >
              <button className="oc-btn-ghost px-2 py-1 text-sm flex items-center gap-1" onClick={() => { onReply(message); setActionsOpen(false); }}>
                <CornerUpLeft size={14} /> Reply
              </button>
              <button className="oc-btn-ghost px-2 py-1 text-sm flex items-center gap-1" onClick={() => { onForward(message); setActionsOpen(false); }}>
                <Forward size={14} /> Forward
              </button>
              {message.body && (
                <button className="oc-btn-ghost px-2 py-1 text-sm flex items-center gap-1" onClick={copyText}>
                  <Copy size={14} /> Copy
                </button>
              )}
              <button className="oc-btn-ghost px-2 py-1 text-sm flex items-center gap-1" onClick={() => { onPin(message); setActionsOpen(false); }}>
                <Pin size={14} /> {message.isPinned ? 'Unpin' : 'Pin'}
              </button>
              {canEdit && (
                <button className="oc-btn-ghost px-2 py-1 text-sm flex items-center gap-1" onClick={() => { onEdit(message); setActionsOpen(false); }}>
                  <Pencil size={14} /> Edit
                </button>
              )}
              <button
                className="oc-btn-ghost px-2 py-1 text-sm flex items-center gap-1"
                style={{ color: 'var(--oc-danger)' }}
                onClick={() => { onDelete(message, 'me'); setActionsOpen(false); }}
              >
                <Trash2 size={14} /> Delete for me
              </button>
              {message.isMine && (
                <button
                  className="oc-btn-ghost px-2 py-1 text-sm flex items-center gap-1 disabled:opacity-40"
                  style={{ color: 'var(--oc-danger)' }}
                  disabled={!canUnsend}
                  title={!canUnsend ? (message.isRead ? 'Already seen - can no longer be unsent' : 'The 3-minute window to unsend has passed') : undefined}
                  onClick={() => { if (canUnsend) { onDelete(message, 'everyone'); setActionsOpen(false); } }}
                >
                  <Trash2 size={14} /> Unsend
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
