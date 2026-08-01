'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import {
  Check, CheckCheck, Pin, Reply, Forward, Copy, Trash2, Pencil, Eye, Play, MoreHorizontal, SmilePlus,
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

function fullTimeLabel(iso: string) {
  return new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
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

function MoreRow({ icon, label, danger, disabled, disabledReason, onClick }: {
  icon: React.ReactNode; label: string; danger?: boolean; disabled?: boolean; disabledReason?: string; onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={disabled ? disabledReason : undefined}
      onClick={onClick}
      className="flex items-center justify-between gap-6 w-full px-4 py-2.5 text-sm transition-colors disabled:opacity-40"
      style={{ color: danger ? 'var(--oc-danger)' : 'var(--oc-ink)' }}
      onMouseEnter={(e) => !disabled && (e.currentTarget.style.background = 'var(--oc-paper)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      <span>{label}</span>
      {icon}
    </button>
  );
}

export function MessageBubble({
  message,
  avatarUrl,
  showAvatar,
  onReply,
  onForward,
  onEdit,
  onDelete,
  onPin,
  onReact,
  onOpenViewOnce,
}: {
  message: ChatMessage;
  avatarUrl?: string | null;
  showAvatar?: boolean;
  onReply: (m: ChatMessage) => void;
  onForward: (m: ChatMessage) => void;
  onEdit: (m: ChatMessage) => void;
  onDelete: (m: ChatMessage, scope: 'me' | 'everyone') => void;
  onPin: (m: ChatMessage) => void;
  onReact: (m: ChatMessage, emoji: string) => void;
  onOpenViewOnce: (m: ChatMessage) => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [justReacted, setJustReacted] = useState<string | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen && !pickerOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [moreOpen, pickerOpen]);

  const reactionCounts = message.reactions.reduce<Record<string, number>>((acc, r) => {
    acc[r.emoji] = (acc[r.emoji] || 0) + 1;
    return acc;
  }, {});

  const bubbleBg = message.isMine ? 'var(--oc-violet)' : 'var(--oc-line)';
  const bubbleColor = message.isMine ? '#fff' : 'var(--oc-ink)';

  const ageMs = Date.now() - new Date(message.createdAt).getTime();
  const canEdit = message.isMine && message.type === 'text' && ageMs < EDIT_WINDOW_MS;
  const canUnsend = message.isMine && !message.isRead && ageMs < UNSEND_WINDOW_MS;

  const react = (emoji: string) => {
    onReact(message, emoji);
    setJustReacted(emoji);
    setTimeout(() => setJustReacted(null), 350);
    setPickerOpen(false);
  };

  if (message.isDeleted) {
    return (
      <div className={`flex ${message.isMine ? 'justify-end' : 'justify-start'} mb-2 ${!message.isMine ? 'pl-8' : ''}`}>
        <div className="text-xs italic oc-muted px-3 py-2 rounded-2xl" style={{ border: '1px dashed var(--oc-line)' }}>
          This message was deleted
        </div>
      </div>
    );
  }

  const iconRow = (
    <div className="flex items-center gap-0.5 self-center oc-msg-actions" style={{ opacity: moreOpen || pickerOpen ? 1 : undefined }}>
      <button
        type="button"
        className="oc-btn-ghost p-1.5 rounded-full oc-emoji-btn"
        title="React"
        onClick={() => { setPickerOpen((v) => !v); setMoreOpen(false); }}
      >
        <SmilePlus size={16} />
      </button>
      <button
        type="button"
        className="oc-btn-ghost p-1.5 rounded-full"
        title="Reply"
        onClick={() => onReply(message)}
      >
        <Reply size={16} />
      </button>
      <button
        type="button"
        className="oc-btn-ghost p-1.5 rounded-full"
        title="More"
        onClick={() => { setMoreOpen((v) => !v); setPickerOpen(false); }}
      >
        <MoreHorizontal size={16} />
      </button>
    </div>
  );

  return (
    <div className={`flex ${message.isMine ? 'justify-end' : 'justify-start'} mb-1 group items-end gap-2`}>
      {!message.isMine && (
        <div className="w-6 h-6 rounded-full overflow-hidden shrink-0 relative" style={{ background: 'var(--oc-line)' }}>
          {showAvatar && <Image src={avatarUrl || '/placeholder-user.svg'} alt="" fill className="object-cover" unoptimized />}
        </div>
      )}

      <div
        ref={rowRef}
        className={`relative max-w-[85%] sm:max-w-[70%] flex items-center gap-1.5 ${message.isMine ? 'flex-row-reverse' : 'flex-row'}`}
      >
        {iconRow}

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

            {message.type === 'sticker' && message.mediaUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={message.mediaUrl} alt="Sticker" className="max-w-[140px]" />
            )}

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
        </div>

        {pickerOpen && (
          <div
            className={`absolute bottom-full mb-1 flex gap-1 p-1.5 rounded-full shadow-lg z-30 oc-picker-in ${message.isMine ? 'right-0' : 'left-0'}`}
            style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)' }}
          >
            {REACTION_EMOJI.map((emoji) => (
              <button key={emoji} type="button" className="text-lg oc-emoji-btn" onClick={() => react(emoji)}>
                {emoji}
              </button>
            ))}
          </div>
        )}

        {moreOpen && (
          <div
            className={`absolute bottom-full mb-1 w-60 rounded-2xl shadow-xl z-30 oc-picker-in overflow-hidden ${message.isMine ? 'right-0' : 'left-0'}`}
            style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)' }}
          >
            <div className="px-4 py-2.5 text-xs oc-muted" style={{ borderBottom: '1px solid var(--oc-line)' }}>
              {fullTimeLabel(message.createdAt)}
            </div>
            <div className="py-1">
              <MoreRow icon={<Forward size={16} />} label="Forward" onClick={() => { onForward(message); setMoreOpen(false); }} />
              {message.body && (
                <MoreRow
                  icon={<Copy size={16} />}
                  label="Copy"
                  onClick={() => { navigator.clipboard.writeText(message.body || ''); setMoreOpen(false); }}
                />
              )}
              <MoreRow icon={<Pin size={16} />} label={message.isPinned ? 'Unpin' : 'Pin'} onClick={() => { onPin(message); setMoreOpen(false); }} />
              {message.isMine && message.type === 'text' && (
                <MoreRow
                  icon={<Pencil size={16} />}
                  label="Edit"
                  disabled={!canEdit}
                  disabledReason="The 3-minute edit window has passed"
                  onClick={() => { if (canEdit) { onEdit(message); setMoreOpen(false); } }}
                />
              )}
              <MoreRow
                icon={<Trash2 size={16} />}
                label="Delete for me"
                danger
                onClick={() => { onDelete(message, 'me'); setMoreOpen(false); }}
              />
              {message.isMine && (
                <MoreRow
                  icon={<Trash2 size={16} />}
                  label="Unsend"
                  danger
                  disabled={!canUnsend}
                  disabledReason={message.isRead ? 'Already seen - can no longer be unsent' : 'The 3-minute window to unsend has passed'}
                  onClick={() => { if (canUnsend) { onDelete(message, 'everyone'); setMoreOpen(false); } }}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
