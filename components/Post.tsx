'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { MessageCircle, Share2, MoreVertical, Globe, Users, Lock, UserCheck, UserX, Copy, Bookmark, BookmarkCheck } from 'lucide-react';
import { ReportModal } from './ReportModal';
import { ReactionPicker, ReactionSummary } from './ReactionPicker';
import { CommentThread, CommentNode } from './CommentThread';
import { AudienceSelector, AudienceValue, audienceLabel } from './AudienceSelector';
import { ShareModal } from './ShareModal';
import { ProfileHoverCard } from './ProfileHoverCard';
import { ReactionsModal } from './ReactionsModal';
import { MediaLightbox } from './MediaLightbox';
import { OptimizedImage } from './OptimizedImage';
import { FormattedText, applyFormatting, FormatMarker } from '@/lib/richText';
import { Bold, Italic, Underline, Strikethrough, List as ListIcon, ListOrdered } from 'lucide-react';

const AUDIENCE_ICON: Record<string, React.ReactNode> = {
  public: <Globe size={12} />,
  friends: <Users size={12} />,
  only_me: <Lock size={12} />,
  specific: <UserCheck size={12} />,
  except: <UserX size={12} />,
};

interface PostProps {
  id: number;
  /** Opaque 20-char hex id (lib/posts.ts) used for the shareable /post/
   *  permalink instead of the numeric id. Optional so older callers that
   *  haven't been updated to pass it yet still work — falls back to the
   *  numeric id, which resolvePostId() on the server accepts too. */
  publicId?: string | null;
  content: string;
  mediaUrl?: string;
  extraMedia?: { media_url: string; media_type: string }[];
  linkUrl?: string | null;
  linkTitle?: string | null;
  linkDescription?: string | null;
  linkImage?: string | null;
  linkSiteName?: string | null;
  userId: number;
  username: string;
  displayName: string;
  userAvatar?: string | null;
  likesCount: number;
  /** Per-type reaction breakdown ({ like: 3, love: 1, ... }) for the top-3 reaction glyphs, Facebook-style. Falls back to a single generic count if omitted. */
  reactionCounts?: Record<string, number>;
  commentsCount: number;
  shareCount?: number;
  createdAt: string;
  myReaction?: string | null;
  privacy?: string;
  isEdited?: boolean;
  isOwner?: boolean;
  currentUserId: number;
  sharedPost?: any;
  onReact?: (type: string) => void;
  onDeleted?: () => void;
  /** Whether the current viewer has this post in Saved. Optional since only
   *  the main feed/profile/circle queries currently join saved_items -
   *  falls back to false (button still fully works, just starts unlit). */
  isSaved?: boolean;
  /** Fires after a successful save/unsave so a parent list (e.g. the Saved
   *  page) can drop the post immediately instead of waiting for a refetch. */
  onSavedChange?: (saved: boolean) => void;
  /** Permalink page (/post/[id]) opens straight into the comment thread instead of the collapsed feed default. */
  initialShowComments?: boolean;
  /** Comment id to scroll to and highlight once comments are loaded, e.g. from a notification's ?comment= link. */
  highlightCommentId?: number | null;
}

// Session lives in an httpOnly cookie (sent automatically by the browser and
// bridged to an Authorization header by middleware.ts) - never read a stale
// 'token' from localStorage, nothing writes it anymore.
function authHeaders() {
  return { 'Content-Type': 'application/json' };
}

export function Post({
  id,
  publicId,
  content,
  mediaUrl,
  extraMedia = [],
  linkUrl,
  linkTitle,
  linkDescription,
  linkImage,
  linkSiteName,
  userId,
  username,
  displayName,
  userAvatar,
  likesCount,
  reactionCounts,
  commentsCount,
  shareCount = 0,
  createdAt,
  myReaction,
  privacy = 'public',
  isEdited,
  isOwner,
  currentUserId,
  sharedPost,
  onReact,
  onDeleted,
  isSaved: isSavedProp = false,
  onSavedChange,
  initialShowComments = false,
  highlightCommentId = null,
}: PostProps) {
  const [showOptions, setShowOptions] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [isSaved, setIsSaved] = useState(isSavedProp);
  const [savePending, setSavePending] = useState(false);
  useEffect(() => setIsSaved(isSavedProp), [isSavedProp]);
  const toggleSave = async () => {
    if (savePending) return;
    const next = !isSaved;
    setIsSaved(next);
    setSavePending(true);
    setShowOptions(false);
    try {
      const res = await fetch('/api/saved', {
        method: next ? 'POST' : 'DELETE',
        headers: authHeaders(),
        body: JSON.stringify({ itemType: 'post', itemId: id }),
      });
      if (!res.ok) throw new Error('failed');
      onSavedChange?.(next);
    } catch {
      setIsSaved(!next); // revert on failure
    } finally {
      setSavePending(false);
    }
  };
  // Permalink always uses the opaque hex id when we have one, falling back
  // to the numeric id for feed rows loaded before public_id was backfilled.
  const permalinkPath = `/post/${publicId || id}`;
  const copyPostLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${permalinkPath}`);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // clipboard permission denied or unsupported - silently no-op
    }
    setShowOptions(false);
  };
  const [showComments, setShowComments] = useState(initialShowComments);
  const [comments, setComments] = useState<CommentNode[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [showShare, setShowShare] = useState(false);
  const [showReactionsModal, setShowReactionsModal] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(content);
  const [editAudience, setEditAudience] = useState<AudienceValue>({
    visibility: (privacy as any) || 'public',
    userIds: [],
    listIds: [],
  });
  const [postContent, setPostContent] = useState(content);
  const [postPrivacy, setPostPrivacy] = useState(privacy);
  const [postEdited, setPostEdited] = useState(!!isEdited);
  const [deleted, setDeleted] = useState(false);
  const editTextareaRef = React.useRef<HTMLTextAreaElement>(null);

  const formatEdit = (marker: FormatMarker) => {
    const ta = editTextareaRef.current;
    if (!ta) return;
    const result = applyFormatting(ta, marker);
    setEditContent(result.value);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(result.selStart, result.selEnd);
    });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  // Permalink page: comments should already be open and loaded on first
  // paint, not behind the usual "tap Comment to expand" click.
  React.useEffect(() => {
    if (!initialShowComments) return;
    (async () => {
      setLoadingComments(true);
      try {
        const res = await fetch(`/api/posts/${id}/comments`);
        if (res.ok) setComments(await res.json());
      } finally {
        setLoadingComments(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loadComments = async () => {
    setShowComments((prev) => !prev);
    if (comments.length > 0 || loadingComments) return;
    setLoadingComments(true);
    try {
      const res = await fetch(`/api/posts/${id}/comments`);
      if (res.ok) setComments(await res.json());
    } finally {
      setLoadingComments(false);
    }
  };

  const refreshComments = async () => {
    const res = await fetch(`/api/posts/${id}/comments`);
    if (res.ok) setComments(await res.json());
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const res = await fetch(`/api/posts/${id}/comments`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ content: commentText.trim() }),
    });
    if (res.ok) {
      setCommentText('');
      refreshComments();
    }
  };

  const saveEdit = async () => {
    const res = await fetch(`/api/posts/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({
        content: editContent,
        privacy: editAudience.visibility,
        audienceUserIds: editAudience.userIds,
        audienceListIds: editAudience.listIds,
      }),
    });
    if (res.ok) {
      setPostContent(editContent);
      setPostPrivacy(editAudience.visibility);
      setPostEdited(true);
      setEditing(false);
    }
  };

  const deletePost = async () => {
    if (!confirm('Delete this post?')) return;
    const res = await fetch(`/api/posts/${id}`, { method: 'DELETE', headers: authHeaders() });
    if (res.ok) {
      setDeleted(true);
      onDeleted?.();
    }
  };

  if (deleted) return null;

  // Unified media list: legacy single-image posts only set mediaUrl, newer
  // posts (multi photo/video) put everything in extraMedia. Combine once so
  // rendering/lightbox don't have to special-case "is this the old shape".
  const allMedia: { url: string; type: 'image' | 'video' }[] = extraMedia.length
    ? extraMedia.map((m) => ({ url: m.media_url, type: (m.media_type as 'image' | 'video') || 'image' }))
    : mediaUrl
    ? [{ url: mediaUrl, type: 'image' }]
    : [];

  return (
    <div className="oc-card mb-4 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <ProfileHoverCard userId={userId} username={username}>
            <div className="relative w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center overflow-hidden cursor-pointer">
              <OptimizedImage src={userAvatar} alt={displayName} className="object-cover" sizes="40px" />
            </div>
          </ProfileHoverCard>
          <div>
            <p className="font-bold" style={{ color: 'var(--oc-ink)' }}>
              <ProfileHoverCard userId={userId} username={username}>
                <span className="hover:underline cursor-pointer">{displayName}</span>
              </ProfileHoverCard>{' '}
              <span className="font-normal" style={{ color: 'var(--oc-ink-muted)' }}>@{username}</span>
            </p>
            <p className="text-xs flex items-center gap-1" style={{ color: 'var(--oc-ink-muted)' }}>
              <Link href={permalinkPath} className="hover:underline">
                {formatDate(createdAt)}
              </Link>
              <span className="mx-0.5">·</span>
              {AUDIENCE_ICON[postPrivacy] || <Globe size={12} />}
              {audienceLabel(postPrivacy as any)}
              {postEdited && <span className="italic ml-1">· edited</span>}
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowOptions(!showOptions)}
          className="relative"
          style={{ color: 'var(--oc-ink-muted)' }}
        >
          <MoreVertical size={20} />
          {showOptions && (
            <div
              className="absolute right-0 mt-2 w-40 rounded-lg shadow-lg z-10 oc-card p-1"
              style={{ background: 'var(--oc-paper-raised)' }}
            >
              {isOwner && (
                <>
                  <button
                    onClick={() => {
                      setEditing(true);
                      setShowOptions(false);
                    }}
                    className="block w-full text-left px-3 py-2 rounded-md text-sm"
                    style={{ color: 'var(--oc-ink)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    Edit
                  </button>
                  <button
                    onClick={deletePost}
                    className="block w-full text-left px-3 py-2 rounded-md text-sm"
                    style={{ color: 'var(--oc-danger, #E6484B)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    Delete
                  </button>
                </>
              )}
              <button
                onClick={toggleSave}
                disabled={savePending}
                className="flex items-center gap-2 w-full text-left px-3 py-2 rounded-md text-sm"
                style={{ color: isSaved ? 'var(--oc-violet)' : 'var(--oc-ink)' }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                {isSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                {isSaved ? 'Saved' : 'Save'}
              </button>
              <button
                onClick={copyPostLink}
                className="flex items-center gap-2 w-full text-left px-3 py-2 rounded-md text-sm"
                style={{ color: 'var(--oc-ink)' }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <Copy size={14} /> {linkCopied ? 'Link copied!' : 'Copy link'}
              </button>
              {!isOwner && (
                <button
                  onClick={() => {
                    setShowReport(true);
                    setShowOptions(false);
                  }}
                  className="block w-full text-left px-3 py-2 rounded-md text-sm"
                  style={{ color: 'var(--oc-ink)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  Report
                </button>
              )}
            </div>
          )}
        </button>
      </div>

      {showReport && (
        <ReportModal targetType="post" targetId={id} onClose={() => setShowReport(false)} />
      )}

      {/* Edit mode */}
      {editing ? (
        <div className="mb-4 space-y-2">
          <AudienceSelector value={editAudience} onChange={setEditAudience} />
          <div className="flex items-center gap-1">
            {([
              ['bold', Bold, 'Bold'],
              ['italic', Italic, 'Italic'],
              ['underline', Underline, 'Underline'],
              ['strike', Strikethrough, 'Strikethrough'],
              ['bullet', ListIcon, 'Bulleted list'],
              ['numbered', ListOrdered, 'Numbered list'],
            ] as [FormatMarker, any, string][]).map(([marker, Icon, label]) => (
              <button
                key={marker}
                type="button"
                title={label}
                aria-label={label}
                onClick={() => formatEdit(marker)}
                className="w-7 h-7 rounded-md flex items-center justify-center"
                style={{ background: 'var(--oc-line)', color: 'var(--oc-ink)' }}
              >
                <Icon size={14} />
              </button>
            ))}
          </div>
          <textarea
            ref={editTextareaRef}
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            rows={3}
            className="oc-input w-full p-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 rounded-md"
              style={{ color: 'var(--oc-ink-muted)' }}
            >
              Cancel
            </button>
            <button onClick={saveEdit} className="oc-btn-primary px-4 py-1.5">
              Save
            </button>
          </div>
        </div>
      ) : (
        <>
          {postContent && (
            <FormattedText text={postContent} className="mb-4 whitespace-pre-wrap" style={{ color: 'var(--oc-ink)' }} />
          )}

          {/* Shared original post preview */}
          {sharedPost && (
            <div className="mb-4 rounded-lg p-3" style={{ border: '1px solid var(--oc-line)' }}>
              {sharedPost.is_deleted ? (
                <p className="text-sm italic" style={{ color: 'var(--oc-ink-muted)' }}>This post is no longer available.</p>
              ) : (
                <>
                  <ProfileHoverCard userId={sharedPost.user_id} username={sharedPost.username}>
                    <span className="text-sm font-semibold hover:underline cursor-pointer" style={{ color: 'var(--oc-ink)' }}>
                      {sharedPost.display_name}
                    </span>
                  </ProfileHoverCard>
                  {sharedPost.content && (
                    <p className="text-sm mt-1" style={{ color: 'var(--oc-ink)' }}>{sharedPost.content}</p>
                  )}
                  {sharedPost.media_url && (
                    <div className="relative mt-2 rounded-md w-full h-72 cursor-pointer">
                      <OptimizedImage
                        src={sharedPost.media_url}
                        alt=""
                        className="rounded-md object-cover"
                        onClick={() => setLightboxIndex(0)}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {allMedia.length === 1 && (
            <div
              className="relative mb-4 rounded-lg overflow-hidden cursor-pointer h-96"
              style={{ background: 'var(--oc-line)' }}
              onClick={() => setLightboxIndex(0)}
            >
              {/* content-visibility lets the browser skip layout/paint work
                  for post media far below the fold - cheap, dependency-free
                  virtualization for the feed list (see components/Feed.tsx). */}
              {allMedia[0].type === 'video' ? (
                <video src={allMedia[0].url} className="w-full h-full object-cover" controls />
              ) : (
                <OptimizedImage src={allMedia[0].url} alt="post media" className="object-cover" priority={false} />
              )}
            </div>
          )}
          {allMedia.length > 1 && (
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg overflow-hidden">
              {allMedia.map((m, i) => (
                <div
                  key={i}
                  className="relative w-full h-40 cursor-pointer"
                  style={{ background: 'var(--oc-line)' }}
                  onClick={() => setLightboxIndex(i)}
                >
                  {m.type === 'video' ? (
                    <video src={m.url} className="w-full h-full object-cover" muted />
                  ) : (
                    <OptimizedImage src={m.url} alt="" className="object-cover" sizes="300px" />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Link preview card - Facebook-style attachment for a shared URL */}
          {linkUrl && (
            <a
              href={linkUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="block mb-4 rounded-lg overflow-hidden transition-colors"
              style={{ border: '1px solid var(--oc-line)' }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
            >
              {linkImage && <img src={linkImage} alt="" className="w-full max-h-64 object-cover" />}
              <div className="p-3">
                {linkSiteName && (
                  <p className="text-xs uppercase" style={{ color: 'var(--oc-ink-muted)' }}>{linkSiteName}</p>
                )}
                {linkTitle && (
                  <p className="text-sm font-semibold" style={{ color: 'var(--oc-ink)' }}>{linkTitle}</p>
                )}
                {linkDescription && (
                  <p className="text-xs line-clamp-2" style={{ color: 'var(--oc-ink-muted)' }}>{linkDescription}</p>
                )}
              </div>
            </a>
          )}
        </>
      )}

      {/* Stats */}
      <div
        className="flex justify-between text-sm mb-2 pb-3"
        style={{ color: 'var(--oc-ink-muted)', borderBottom: '1px solid var(--oc-line)' }}
      >
        <span className="hover:underline cursor-pointer" onClick={() => likesCount > 0 && setShowReactionsModal(true)}>
          {likesCount > 0 && (
            <ReactionSummary counts={reactionCounts && Object.keys(reactionCounts).length ? reactionCounts : { like: likesCount }} />
          )}
        </span>
        <div className="flex gap-3">
          <button onClick={loadComments} className="hover:underline cursor-pointer">
            {commentsCount} comments
          </button>
          {shareCount > 0 && <span>{shareCount} shares</span>}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2 relative">
        <div
          className="flex-1 flex justify-center py-2 rounded-lg transition-colors"
          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
        >
          <ReactionPicker myReaction={myReaction} onReact={(t) => onReact?.(t)} />
        </div>
        <button
          onClick={loadComments}
          className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-semibold transition-colors"
          style={{ color: 'var(--oc-ink-muted)' }}
          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
        >
          <MessageCircle size={18} />
          Comment
        </button>
        <button
          onClick={() => setShowShare(true)}
          className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-semibold transition-colors"
          style={{ color: 'var(--oc-ink-muted)' }}
          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
        >
          <Share2 size={18} />
          Share
        </button>
      </div>

      {/* Inline hierarchical comments */}
      {showComments && (
        <div className="mt-3 pt-3 space-y-3" style={{ borderTop: '1px solid var(--oc-line)' }}>
          {loadingComments && <p className="text-sm" style={{ color: 'var(--oc-ink-muted)' }}>Loading comments…</p>}
          <CommentThread
            comments={comments}
            currentUserId={currentUserId}
            onChanged={refreshComments}
            highlightCommentId={highlightCommentId}
            isPostOwner={isOwner}
          />
          <form onSubmit={submitComment} className="flex gap-2 pt-1">
            <input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment…"
              className="oc-search-pill flex-1 px-4 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={!commentText.trim()}
              className="font-semibold text-sm px-3"
              style={{ color: commentText.trim() ? 'var(--oc-violet)' : 'var(--oc-ink-muted)' }}
            >
              Post
            </button>
          </form>
        </div>
      )}

      {showShare && (
        <ShareModal postId={id} onClose={() => setShowShare(false)} onShared={() => {}} />
      )}

      {showReactionsModal && (
        <ReactionsModal postId={id} currentUserId={currentUserId} onClose={() => setShowReactionsModal(false)} />
      )}

      {lightboxIndex !== null && (
        <MediaLightbox
          post={{
            id,
            content: postContent,
            username,
            displayName,
            userAvatar,
            userId,
            likesCount,
            commentsCount,
            createdAt,
            myReaction,
          }}
          mediaUrls={allMedia.map((m) => m.url)}
          startIndex={lightboxIndex}
          currentUserId={currentUserId}
          onClose={() => setLightboxIndex(null)}
          onReact={(t) => onReact?.(t)}
        />
      )}
    </div>
  );
}
