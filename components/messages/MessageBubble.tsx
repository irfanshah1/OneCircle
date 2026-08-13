'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import {
  Check, CheckCheck, Clock, AlertCircle, Pin, Reply, Forward, Copy, Trash2, Pencil, Eye, Play, MoreHorizontal, SmilePlus, Flag,
} from 'lucide-react';
import { LinkifiedText } from '@/components/LinkifiedText';
import { FormattedText } from '@/components/FormattedText';
import { LinkPreviewCard } from '@/components/LinkPreviewCard';
import { extractFirstUrl } from '@/lib/linkify';
import { ReportModal } from '@/components/ReportModal';

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderId: number;
  type: 'text' | 'image' | 'video' | 'voice' | 'gif' | 'sticker' | 'share' | 'link' | 'system';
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
  /** Set locally the instant a message is submitted, before the server has
   *  confirmed it - lets the bubble render immediately instead of waiting
   *  on the round trip, like every real chat app does. Cleared once the
   *  server response replaces this entry. */
  pending?: boolean;
  /** Set locally if the send request errored out, so the message doesn't
   *  just silently vanish - the user sees exactly what didn't go through. */
  failed?: boolean;
  /** Stable local identity that survives the temp-id -> real-id swap on
   *  reconcile, so React keeps the same DOM node (no remount, no re-play
   *  of the entrance animation, no "blink") when a pending message is
   *  confirmed - only the ticks/id actually change. */
  clientId?: string;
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
  onDismissFailed,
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
  onDismissFailed?: (m: ChatMessage) => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showReport, setShowReport] = useState(false);
  // Touch devices have no hover, so a tap on the message body toggles this
  // to reveal the react/reply/more row on the outer edge of the bubble.
  // Tapping anywhere else (including a different message) closes it again.
  const [selected, setSelected] = useState(false);
  const [justReacted, setJustReacted] = useState<string | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen && !pickerOpen && !selected) return;
    const onOutside = (e: MouseEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
        setPickerOpen(false);
        setSelected(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [moreOpen, pickerOpen, selected]);

  const toggleSelected = () => setSelected((v) => !v);

  // Private system notices (nickname changes, etc.) skip all the normal
  // bubble chrome - no avatar, no tail, no reactions/reply/forward menu -
  // and render like the date separators above them: a centered, muted pill.
  if (message.type === 'system') {
    return (
      <div className="flex justify-center my-2">
        <span
          className="text-[11px] oc-muted px-3 py-1 rounded-full text-center max-w-[85%]"
          style={{ background: 'var(--oc-paper)', border: '1px solid var(--oc-line)' }}
        >
          {message.body}
        </span>
      </div>
    );
  }

  const reactionCounts = message.reactions.reduce<Record<string, number>>((acc, r) => {
    acc[r.emoji] = (acc[r.emoji] || 0) + 1;
    return acc;
  }, {});

  const bubbleBg = message.isMine ? 'var(--oc-chat-mine)' : 'var(--oc-chat-theirs)';
  const bubbleColor = message.isMine ? '#fff' : 'var(--oc-chat-theirs-ink)';
  // Only text/link/share content gets the colored "chat bubble" treatment.
  // Stickers, GIFs, photos, videos and voice notes render as bare items -
  // like Instagram - instead of being boxed inside a colored container.
  const linkUrl = message.type === 'text' ? extractFirstUrl(message.body) : null;
  const emojiOnly =
    message.type === 'text' &&
    !!message.body &&
    message.body.trim().length > 0 &&
    message.body.trim().replace(/[\u200d\ufe0f\s]/g, '').length <= 6 &&
    /^[\p{Extended_Pictographic}\u200d\ufe0f\s]+$/u.test(message.body.trim());
  const needsBubble = message.type === 'text' && !emojiOnly;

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

  // A message that hasn't been confirmed by the server yet doesn't have a
  // real id - reacting, replying to, or pinning it would target a row that
  // doesn't exist in the DB, so the action row simply isn't shown until
  // it's confirmed (usually well under a second later).
  const actionsDisabled = message.pending || message.failed;

  const iconRow = actionsDisabled ? null : (
    <div
      className={`flex items-center gap-0.5 self-center oc-msg-actions ${moreOpen || pickerOpen || selected ? 'oc-msg-actions-open' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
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

  const column = (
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

          <div
            className={needsBubble ? 'relative rounded-2xl px-3.5 py-2' : 'relative'}
            style={needsBubble ? { background: bubbleBg, color: bubbleColor } : undefined}
          >
            {message.type === 'text' && (
              emojiOnly ? (
                <p className="text-4xl leading-tight">{message.body}</p>
              ) : (
                <p className="text-sm whitespace-pre-wrap break-words">
                  <FormattedText
                    text={message.body || ''}
                    linkStyle={{ color: message.isMine ? '#fff' : 'var(--oc-chat-mine)', textDecorationColor: message.isMine ? 'rgba(255,255,255,0.6)' : undefined }}
                  />
                </p>
              )
            )}

            {message.type === 'sticker' && message.mediaUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={message.mediaUrl} alt="Sticker" className="w-[120px] h-[120px] object-contain" />
            )}

            {message.type === 'gif' && message.mediaUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={message.mediaUrl} alt="GIF" className="rounded-2xl max-w-[220px]" />
            )}

            {message.type === 'image' && message.imageUrl && (
              message.isViewOnce ? (
                <button
                  onClick={() => onOpenViewOnce(message)}
                  disabled={message.viewOnceOpened && !message.isMine}
                  className="flex items-center gap-2 text-sm px-3.5 py-2.5 rounded-2xl disabled:opacity-60"
                  style={{ background: 'var(--oc-chat-mine)', color: '#fff' }}
                >
                  <Eye size={16} /> {message.viewOnceOpened ? 'Opened' : 'View once photo - tap to open'}
                </button>
              ) : (
                <div className="rounded-2xl overflow-hidden max-w-[240px]">
                  <Image src={message.imageUrl} alt="" width={240} height={240} className="w-full h-auto object-cover" unoptimized />
                </div>
              )
            )}

            {message.type === 'video' && message.mediaUrl && (
              message.isViewOnce ? (
                <button
                  onClick={() => onOpenViewOnce(message)}
                  disabled={message.viewOnceOpened && !message.isMine}
                  className="flex items-center gap-2 text-sm px-3.5 py-2.5 rounded-2xl disabled:opacity-60"
                  style={{ background: 'var(--oc-chat-mine)', color: '#fff' }}
                >
                  <Play size={16} /> {message.viewOnceOpened ? 'Opened' : 'View once video - tap to open'}
                </button>
              ) : (
                <video src={message.mediaUrl} controls className="rounded-2xl max-w-[260px]" />
              )
            )}

            {message.type === 'voice' && message.mediaUrl && (
              <div
                className="flex items-center gap-2 rounded-full pl-1 pr-3 py-1"
                style={{ background: 'var(--oc-paper-raised)', border: '1px solid var(--oc-line)' }}
              >
                <audio src={message.mediaUrl} controls className="max-w-[210px] h-9" />
              </div>
            )}

            {(message.type === 'share' || message.type === 'link') && (
              <div className="w-56">
                {message.body && (
                  <p className="text-sm mb-1.5" style={{ color: 'var(--oc-ink)' }}>
                    <LinkifiedText text={message.body} linkStyle={{ color: 'var(--oc-chat-mine)' }} />
                  </p>
                )}
                <a
                  href={message.shareMeta?.url || '#'}
                  target={message.shareMeta?.url ? '_blank' : undefined}
                  rel="noopener noreferrer nofollow"
                  onClick={(e) => !message.shareMeta?.url && e.preventDefault()}
                  className="block rounded-xl overflow-hidden"
                  style={{ background: 'var(--oc-paper)', color: 'var(--oc-ink)', border: '1px solid var(--oc-line)' }}
                >
                  {message.shareMeta?.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={message.shareMeta.image} alt="" className="w-full h-28 object-cover" />
                  )}
                  <div className="p-2.5">
                    <p className="text-[10px] font-semibold uppercase oc-muted">{message.shareMeta?.siteName || message.shareType}</p>
                    <p className="text-sm font-medium truncate">{message.shareMeta?.title || 'Shared content'}</p>
                    {message.shareMeta?.subtitle && (
                      <p className="text-xs oc-muted truncate">{message.shareMeta.subtitle}</p>
                    )}
                  </div>
                </a>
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

            {needsBubble && (
              <div className="flex items-center gap-1 justify-end mt-0.5">
                {message.failed ? (
                  <button
                    type="button"
                    className="text-[10px] flex items-center gap-1 underline decoration-dotted"
                    style={{ color: 'var(--oc-danger, #e0245e)' }}
                    onClick={(e) => { e.stopPropagation(); onDismissFailed?.(message); }}
                    title="Failed to send - tap to dismiss"
                  >
                    <AlertCircle size={11} /> Failed to send
                  </button>
                ) : (
                  <span className="text-[10px] opacity-70">{timeLabel(message.createdAt)}{message.isEdited ? ' · edited' : ''}</span>
                )}
                {message.isMine && !message.failed && (
                  message.pending ? <Clock size={11} className="oc-msg-pending-spin" /> : message.isRead ? <CheckCheck size={12} /> : <Check size={12} />
                )}
              </div>
            )}

            {Object.keys(reactionCounts).length > 0 && (
              <div className="absolute -bottom-3 left-1 flex gap-0.5">
                {Object.entries(reactionCounts).map(([emoji, count]) => (
                  <ReactionPill key={emoji} emoji={emoji} count={count} justAdded={justReacted === emoji} />
                ))}
              </div>
            )}
          </div>

          {/* Bare items (stickers/GIFs/photos/videos/voice/emoji-only text)
              carry their timestamp below, outside any bubble - Instagram
              doesn't box these, so neither do we. */}
          {!needsBubble && (
            <div className="flex items-center gap-1 mt-1" style={{ justifyContent: message.isMine ? 'flex-end' : 'flex-start' }}>
              {message.failed ? (
                <button
                  type="button"
                  className="text-[10px] flex items-center gap-1 underline decoration-dotted"
                  style={{ color: 'var(--oc-danger, #e0245e)' }}
                  onClick={(e) => { e.stopPropagation(); onDismissFailed?.(message); }}
                  title="Failed to send - tap to dismiss"
                >
                  <AlertCircle size={11} /> Failed to send
                </button>
              ) : (
                <span className="text-[10px] oc-muted">{timeLabel(message.createdAt)}</span>
              )}
              {message.isMine && !message.failed && (
                message.pending ? <Clock size={11} className="oc-muted oc-msg-pending-spin" /> : message.isRead ? <CheckCheck size={11} className="oc-muted" /> : <Check size={11} className="oc-muted" />
              )}
            </div>
          )}

          {/* Link preview for a plain-text message containing a URL -
              rendered below the bubble, like Instagram/iMessage. */}
          {linkUrl && <LinkPreviewCard url={linkUrl} />}
        </div>
  );

  const popovers = (
    <>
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
              {!message.isMine && (
                <MoreRow
                  icon={<Flag size={16} />}
                  label="Report"
                  onClick={() => { setShowReport(true); setMoreOpen(false); }}
                />
              )}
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

        {showReport && (
          <ReportModal targetType="message" targetId={message.id} onClose={() => setShowReport(false)} />
        )}
    </>
  );

  return (
    <div className={`flex ${message.isMine ? 'justify-end' : 'justify-start'} mb-0.5 group items-end gap-2`}>
      {!message.isMine && (
        <div
          className="w-6 h-6 rounded-full overflow-hidden shrink-0 relative"
          style={{ background: showAvatar ? 'var(--oc-line)' : 'transparent' }}
        >
          {showAvatar && <Image src={avatarUrl || '/placeholder-user.svg'} alt="" fill className="object-cover" unoptimized />}
        </div>
      )}

      <div
        ref={rowRef}
        className="relative max-w-[85%] sm:max-w-[70%] flex items-end gap-1 oc-msg-row-tap oc-msg-enter"
        style={{ opacity: message.pending ? 0.65 : 1, transition: 'opacity 0.15s ease' }}
        onClick={actionsDisabled ? undefined : toggleSelected}
      >
        {message.isMine ? (
          <>
            {iconRow}
            {column}
          </>
        ) : (
          <>
            {column}
            {iconRow}
          </>
        )}
        {popovers}
      </div>
    </div>
  );
}
