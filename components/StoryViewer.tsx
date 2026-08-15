'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X, Send, Eye, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { REACTIONS } from './ReactionPicker';

export interface StoryItem {
  id: string;
  media_url: string;
  caption: string | null;
  visibility?: string;
  view_count?: number;
  created_at?: string;
  expires_at?: string;
  viewed_by_me?: boolean;
  my_reaction?: string | null;
}

export interface StoryGroup {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  has_unseen: boolean;
  stories: StoryItem[];
}

// Facebook/Instagram-style timing: photos hold for a flat duration, videos
// play for their own length (so viewers see the whole clip) but are still
// capped so one long upload can't stall the whole tray indefinitely.
const PHOTO_DURATION_MS = 10000;
const VIDEO_MAX_DURATION_MS = 30000;
const VIDEO_FALLBACK_DURATION_MS = 10000; // used if we can't read the video's real length in time
const TICK_MS = 50;

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i;

interface ViewerEntry {
  userId: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  viewedAt: string;
  reaction: string | null;
  conversationPublicId: string | null;
}

export function StoryViewer({
  groups,
  startGroupIndex,
  startItemIndex = 0,
  currentUserId,
  onClose,
  onGroupsChange,
}: {
  groups: StoryGroup[];
  startGroupIndex: number;
  startItemIndex?: number;
  currentUserId: number;
  onClose: () => void;
  onGroupsChange: (next: StoryGroup[]) => void;
}) {
  const router = useRouter();
  const [groupIndex, setGroupIndex] = useState(startGroupIndex);
  const [itemIndex, setItemIndex] = useState(startItemIndex);
  const [progress, setProgress] = useState(0); // 0-100 within the current item
  const [paused, setPaused] = useState(false);
  const [durationMs, setDurationMs] = useState(PHOTO_DURATION_MS);
  const [showViewers, setShowViewers] = useState(false);
  const [viewers, setViewers] = useState<ViewerEntry[] | null>(null);
  const [viewersLoading, setViewersLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replySent, setReplySent] = useState(false);
  const [replySending, setReplySending] = useState(false);
  const [replyFocused, setReplyFocused] = useState(false);

  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const seenRef = useRef<Set<string>>(new Set());
  const tickRef = useRef<any>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const group = groups[groupIndex] || null;
  const item = group?.stories[itemIndex] || null;
  const isOwner = !!group && group.user_id === currentUserId;
  const isVideo = !!item && VIDEO_EXT_RE.test(item.media_url);

  const goToItem = useCallback((gi: number, ii: number) => {
    setShowViewers(false);
    setViewers(null);
    setReplyText('');
    setReplySent(false);
    if (gi < 0) {
      onClose();
      return;
    }
    const g = groupsRef.current[gi];
    if (!g) {
      onClose();
      return;
    }
    if (ii < 0) {
      // Walked off the front of this group - go to the previous group's last item.
      goToItem(gi - 1, (groupsRef.current[gi - 1]?.stories.length || 1) - 1);
      return;
    }
    if (ii >= g.stories.length) {
      // Walked off the end of this group - go to the next group's first item.
      goToItem(gi + 1, 0);
      return;
    }
    setGroupIndex(gi);
    setItemIndex(ii);
    setProgress(0);
  }, [onClose]);

  const goNext = useCallback(() => goToItem(groupIndex, itemIndex + 1), [goToItem, groupIndex, itemIndex]);
  const goPrev = useCallback(() => goToItem(groupIndex, itemIndex - 1), [goToItem, groupIndex, itemIndex]);

  // Reset to this item's expected duration whenever the active item changes.
  // Photos always get the flat duration; videos start at the fallback and
  // get corrected to their real (capped) length once metadata loads.
  useEffect(() => {
    if (!item) return;
    setDurationMs(isVideo ? VIDEO_FALLBACK_DURATION_MS : PHOTO_DURATION_MS);
  }, [item?.id, isVideo]);

  // Autoplay clock. Ticks every TICK_MS and advances to the next item once
  // an item's full duration has elapsed - paused while the user is
  // holding down (tap-and-hold) or has the reply box focused.
  useEffect(() => {
    if (paused || replyFocused || showViewers || !item) return;
    tickRef.current = setInterval(() => {
      setProgress((p) => {
        const next = p + (TICK_MS / durationMs) * 100;
        if (next >= 100) {
          goNext();
          return 0;
        }
        return next;
      });
    }, TICK_MS);
    return () => clearInterval(tickRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, replyFocused, showViewers, groupIndex, itemIndex, item?.id, durationMs]);

  // Record a view (and optimistically mark it seen locally) whenever a
  // new item becomes the active one. Idempotent server-side, but we still
  // dedupe client-side with seenRef so switching back and forth doesn't
  // spam the endpoint.
  useEffect(() => {
    if (!item) return;
    if (seenRef.current.has(item.id)) return;
    seenRef.current.add(item.id);

    fetch(`/api/stories/${item.id}/view`, { method: 'POST' }).catch(() => {});

    if (!item.viewed_by_me && !isOwner) {
      const next = groupsRef.current.map((g, gi) => {
        if (gi !== groupIndex) return g;
        const stories = g.stories.map((s) => (s.id === item.id ? { ...s, viewed_by_me: true } : s));
        const stillUnseen = stories.some((s) => !s.viewed_by_me);
        return { ...g, stories, has_unseen: stillUnseen };
      });
      onGroupsChange(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, goNext, goPrev]);

  // Keep an actual <video> element's play state in sync with hold-to-pause,
  // and correct the progress-bar duration to the clip's real length (capped)
  // once the browser reports it.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !isVideo) return;
    if (paused || replyFocused || showViewers) v.pause();
    else v.play().catch(() => {});
  }, [paused, replyFocused, showViewers, isVideo]);

  const handleVideoLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v || !isFinite(v.duration) || v.duration <= 0) return;
    setDurationMs(Math.min(v.duration * 1000, VIDEO_MAX_DURATION_MS));
  };

  const react = async (type: string) => {
    if (!item) return;
    const storyId = item.id;
    const previousReaction = item.my_reaction ?? null;
    const removing = previousReaction === type;
    const applyReaction = (value: string | null) => {
      const next = groupsRef.current.map((g, gi) => {
        if (gi !== groupIndex) return g;
        const stories = g.stories.map((s) => (s.id === storyId ? { ...s, my_reaction: value } : s));
        return { ...g, stories };
      });
      onGroupsChange(next);
    };
    // Optimistic update so the tap feels instant, but we roll it back below
    // if the request didn't actually succeed - previously a failed/denied
    // reaction (expired story, revoked audience, network blip) still looked
    // "sent" in this browser forever while never reaching the DB, which is
    // why the story owner could see who viewed but never who reacted.
    applyReaction(removing ? null : type);
    try {
      const res = await fetch(`/api/stories/${storyId}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reactionType: type }),
      });
      if (!res.ok) applyReaction(previousReaction);
    } catch {
      applyReaction(previousReaction);
    }
  };

  const sendReply = async () => {
    if (!item || !replyText.trim() || replySending) return;
    setReplySending(true);
    try {
      const res = await fetch(`/api/stories/${item.id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: replyText.trim() }),
      });
      if (res.ok) {
        setReplyText('');
        setReplySent(true);
        setTimeout(() => setReplySent(false), 2000);
      }
    } catch {
      // Ignore - the reply box staying filled is signal enough that it didn't go through.
    } finally {
      setReplySending(false);
    }
  };

  const openViewers = async () => {
    if (!item) return;
    setShowViewers(true);
    setViewersLoading(true);
    try {
      const res = await fetch(`/api/stories/${item.id}/viewers`);
      if (res.ok) {
        const d = await res.json();
        setViewers(d.viewers || []);
      } else {
        setViewers([]);
      }
    } catch {
      setViewers([]);
    } finally {
      setViewersLoading(false);
    }
  };

  const deleteStory = async () => {
    if (!item || !confirm('Delete this story?')) return;
    try {
      const res = await fetch(`/api/stories/${item.id}`, { method: 'DELETE' });
      if (!res.ok) return;
      const next = groupsRef.current
        .map((g, gi) => {
          if (gi !== groupIndex) return g;
          return { ...g, stories: g.stories.filter((s) => s.id !== item.id) };
        })
        .filter((g) => g.stories.length > 0);
      onGroupsChange(next);
      if (!next[groupIndex] || next[groupIndex].stories.length === 0) {
        goToItem(groupIndex, 0);
      } else if (itemIndex >= next[groupIndex].stories.length) {
        goToItem(groupIndex, next[groupIndex].stories.length - 1);
      } else {
        setProgress(0);
      }
    } catch {
      // No-op - leave the story in place if the delete failed.
    }
  };

  const timeAgoShort = useMemo(() => {
    if (!item?.created_at) return '';
    const diffMs = Date.now() - new Date(item.created_at).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'now';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h`;
  }, [item?.created_at]);

  if (!group || !item) return null;

  return (
    <div className="fixed inset-0 bg-black z-[100] flex items-center justify-center select-none">
      <div className="relative w-full h-full sm:h-[92vh] sm:max-w-[420px] sm:rounded-xl overflow-hidden bg-black">
        {/* Progress bars */}
        <div className="absolute top-2 left-2 right-2 z-30 flex gap-1">
          {group.stories.map((s, i) => (
            <div key={s.id} className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden">
              <div
                className="h-full bg-white"
                style={{
                  width: i < itemIndex ? '100%' : i === itemIndex ? `${progress}%` : '0%',
                  transition: i === itemIndex ? 'none' : undefined,
                }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute top-6 left-2 right-2 z-30 flex items-center gap-2">
          <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-700 flex-shrink-0">
            <img src={group.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
          </div>
          <span className="text-white font-semibold text-sm truncate">{group.display_name}</span>
          {timeAgoShort && <span className="text-white/70 text-xs flex-shrink-0">{timeAgoShort}</span>}
          <div className="ml-auto flex items-center gap-1">
            {isOwner && (
              <button
                type="button"
                onClick={deleteStory}
                className="text-white/80 hover:text-white p-1.5"
                aria-label="Delete story"
              >
                <Trash2 size={18} />
              </button>
            )}
            <button type="button" onClick={onClose} className="text-white p-1.5" aria-label="Close">
              <X size={22} />
            </button>
          </div>
        </div>

        {/* Tap zones + media - bottom-16 leaves the footer's reaction/reply
            row entirely outside the tap area so those buttons can never be
            shadowed by the "next story" zone sitting on top of them. */}
        <div
          className="absolute inset-x-0 top-0 bottom-16"
          onPointerDown={() => setPaused(true)}
          onPointerUp={() => setPaused(false)}
          onPointerLeave={() => setPaused(false)}
        >
          {isVideo ? (
            <video
              ref={videoRef}
              src={item.media_url}
              className="w-full h-full object-contain bg-black"
              autoPlay
              muted
              playsInline
              onLoadedMetadata={handleVideoLoadedMetadata}
              onEnded={goNext}
            />
          ) : (
            <img src={item.media_url} alt="" className="w-full h-full object-contain bg-black" draggable={false} />
          )}
          <button
            type="button"
            className="absolute left-0 top-0 w-1/3 h-full"
            aria-label="Previous"
            onClick={goPrev}
          />
          <button
            type="button"
            className="absolute right-0 top-0 w-2/3 h-full"
            aria-label="Next"
            onClick={goNext}
          />
        </div>

        {/* Explicit skip controls - not everyone realizes tapping the edges
            works, and this is the fast way to blow past a story you're not
            interested in without waiting out the full duration. */}
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous story"
          className="absolute left-1.5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/30 text-white flex items-center justify-center hover:bg-black/50"
        >
          <ChevronLeft size={20} />
        </button>
        <button
          type="button"
          onClick={goNext}
          aria-label="Next story"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/30 text-white flex items-center justify-center hover:bg-black/50"
        >
          <ChevronRight size={20} />
        </button>

        {item.caption && (
          <div className="absolute bottom-24 left-0 right-0 z-20 px-4">
            <p className="text-white text-center text-sm bg-black/30 rounded-lg py-2 px-3 inline-block mx-auto">
              {item.caption}
            </p>
          </div>
        )}

        {/* Footer: viewer count (owner) or reactions + reply (everyone else) */}
        <div className="absolute bottom-0 left-0 right-0 z-30 p-3" onClick={(e) => e.stopPropagation()}>
          {isOwner ? (
            <button
              type="button"
              onClick={openViewers}
              className="flex items-center gap-1.5 text-white/90 text-sm bg-black/30 rounded-full px-3 py-1.5"
            >
              <Eye size={15} /> {item.view_count ?? 0} view{(item.view_count ?? 0) === 1 ? '' : 's'}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onFocus={() => setReplyFocused(true)}
                onBlur={() => setReplyFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') sendReply();
                }}
                placeholder={replySent ? 'Sent!' : `Reply to ${group.display_name.split(' ')[0]}…`}
                className="flex-1 bg-black/30 border border-white/30 rounded-full px-4 py-2 text-sm text-white placeholder-white/60 focus:outline-none focus:border-white/70"
              />
              {replyText.trim() ? (
                <button
                  type="button"
                  onClick={sendReply}
                  disabled={replySending}
                  className="text-white p-2 rounded-full bg-white/15 disabled:opacity-50"
                  aria-label="Send reply"
                >
                  <Send size={18} />
                </button>
              ) : (
                <div className="flex items-center gap-1">
                  {Object.entries(REACTIONS).map(([type, r]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => react(type)}
                      className={`text-xl leading-none transition-transform hover:scale-125 active:scale-90 ${
                        item.my_reaction === type ? 'scale-125' : 'opacity-80'
                      }`}
                      title={r.label}
                    >
                      {r.emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Owner-only viewers sheet */}
        {showViewers && (
          <div
            className="absolute inset-0 z-40 bg-black/70 flex items-end"
            onClick={() => setShowViewers(false)}
          >
            <div
              className="w-full bg-white rounded-t-2xl max-h-[70%] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                <h3 className="font-semibold text-gray-900 text-sm">
                  Viewed by {item.view_count ?? 0}
                </h3>
                <button onClick={() => setShowViewers(false)} className="text-gray-500">
                  <X size={18} />
                </button>
              </div>
              <div className="overflow-y-auto flex-1">
                {viewersLoading && <p className="text-sm text-gray-500 text-center py-6">Loading…</p>}
                {!viewersLoading && viewers?.length === 0 && (
                  <p className="text-sm text-gray-500 text-center py-6">No views yet.</p>
                )}
                {!viewersLoading && viewers && viewers.length > 0 && (() => {
                  const reacted = viewers.filter((v) => v.reaction);
                  const viewedOnly = viewers.filter((v) => !v.reaction);
                  const row = (v: ViewerEntry) => (
                    <button
                      key={v.userId}
                      type="button"
                      onClick={() =>
                        router.push(
                          v.conversationPublicId
                            ? `/messages/${v.conversationPublicId}`
                            : `/messages?startConversationWith=${v.userId}`
                        )
                      }
                      className="w-full flex items-center gap-3 px-4 py-2 hover:bg-gray-50 text-left"
                    >
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-gray-200 flex-shrink-0">
                        <img src={v.avatarUrl || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                      </div>
                      <span className="text-sm font-medium text-gray-900 flex-1 truncate">{v.displayName}</span>
                      {v.reaction && (
                        <span className="flex items-center gap-1 text-sm text-gray-500">
                          <span className="text-lg leading-none">{REACTIONS[v.reaction]?.emoji}</span>
                          {REACTIONS[v.reaction]?.label}
                        </span>
                      )}
                    </button>
                  );
                  return (
                    <>
                      {reacted.length > 0 && (
                        <>
                          <p className="px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
                            Reactions · {reacted.length}
                          </p>
                          {reacted.map(row)}
                        </>
                      )}
                      {viewedOnly.length > 0 && (
                        <>
                          <p className="px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
                            Views
                          </p>
                          {viewedOnly.map(row)}
                        </>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
