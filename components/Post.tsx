'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { MessageCircle, Share2, MoreVertical, Globe, Users, Lock, UserCheck, UserX, Copy } from 'lucide-react';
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
  initialShowComments = false,
  highlightCommentId = null,
}: PostProps) {
  const [showOptions, setShowOptions] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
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
    <div className="bg-white rounded-lg shadow mb-4 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <ProfileHoverCard userId={userId} username={username}>
            <div className="relative w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center overflow-hidden cursor-pointer">
              <OptimizedImage src={userAvatar} alt={displayName} className="object-cover" sizes="40px" />
            </div>
          </ProfileHoverCard>
          <div>
            <p className="font-bold text-gray-900">
              <ProfileHoverCard userId={userId} username={username}>
                <span className="hover:underline cursor-pointer">{displayName}</span>
              </ProfileHoverCard>{' '}
              <span className="text-gray-400 font-normal">@{username}</span>
            </p>
            <p className="text-xs text-gray-500 flex items-center gap-1">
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
        <button onClick={() => setShowOptions(!showOptions)} className="relative text-gray-500 hover:text-gray-700">
          <MoreVertical size={20} />
          {showOptions && (
            <div className="absolute right-0 mt-2 w-40 bg-white border border-gray-300 rounded-lg shadow-lg z-10">
              {isOwner && (
                <>
                  <button
                    onClick={() => {
                      setEditing(true);
                      setShowOptions(false);
                    }}
                    className="block w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-100"
                  >
                    Edit
                  </button>
                  <button
                    onClick={deletePost}
                    className="block w-full text-left px-4 py-2 text-red-600 hover:bg-gray-100"
                  >
                    Delete
                  </button>
                </>
              )}
              <button className="block w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-100">Save</button>
              <button
                onClick={copyPostLink}
                className="flex items-center gap-2 w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-100"
              >
                <Copy size={14} /> {linkCopied ? 'Link copied!' : 'Copy link'}
              </button>
              {!isOwner && (
                <button
                  onClick={() => {
                    setShowReport(true);
                    setShowOptions(false);
                  }}
                  className="block w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-100"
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
                className="w-7 h-7 rounded-md flex items-center justify-center bg-gray-100 hover:bg-gray-200 text-gray-700"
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
            className="w-full border border-gray-200 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setEditing(false)} className="px-3 py-1.5 text-gray-600 hover:bg-gray-100 rounded-md">
              Cancel
            </button>
            <button onClick={saveEdit} className="px-4 py-1.5 bg-blue-600 text-white rounded-md font-medium">
              Save
            </button>
          </div>
        </div>
      ) : (
        <>
          {postContent && <FormattedText text={postContent} className="text-gray-900 mb-4 whitespace-pre-wrap" />}

          {/* Shared original post preview */}
          {sharedPost && (
            <div className="mb-4 border border-gray-200 rounded-lg p-3">
              {sharedPost.is_deleted ? (
                <p className="text-sm text-gray-400 italic">This post is no longer available.</p>
              ) : (
                <>
                  <ProfileHoverCard userId={sharedPost.user_id} username={sharedPost.username}>
                    <span className="text-sm font-semibold text-gray-900 hover:underline cursor-pointer">
                      {sharedPost.display_name}
                    </span>
                  </ProfileHoverCard>
                  {sharedPost.content && <p className="text-sm text-gray-800 mt-1">{sharedPost.content}</p>}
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
              className="relative mb-4 rounded-lg overflow-hidden bg-gray-100 cursor-pointer h-96"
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
                <div key={i} className="relative w-full h-40 bg-gray-100 cursor-pointer" onClick={() => setLightboxIndex(i)}>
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
              className="block mb-4 border border-gray-200 rounded-lg overflow-hidden hover:bg-gray-50"
            >
              {linkImage && <img src={linkImage} alt="" className="w-full max-h-64 object-cover" />}
              <div className="p-3">
                {linkSiteName && <p className="text-xs uppercase text-gray-400">{linkSiteName}</p>}
                {linkTitle && <p className="text-sm font-semibold text-gray-900">{linkTitle}</p>}
                {linkDescription && <p className="text-xs text-gray-500 line-clamp-2">{linkDescription}</p>}
              </div>
            </a>
          )}
        </>
      )}

      {/* Stats */}
      <div className="flex justify-between text-sm text-gray-500 mb-2 pb-3 border-b border-gray-200">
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
        <div className="flex-1 flex justify-center py-2 rounded-lg hover:bg-gray-100 transition">
          <ReactionPicker myReaction={myReaction} onReact={(t) => onReact?.(t)} />
        </div>
        <button
          onClick={loadComments}
          className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-semibold text-gray-600 hover:bg-gray-100 transition"
        >
          <MessageCircle size={18} />
          Comment
        </button>
        <button
          onClick={() => setShowShare(true)}
          className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-semibold text-gray-600 hover:bg-gray-100 transition"
        >
          <Share2 size={18} />
          Share
        </button>
      </div>

      {/* Inline hierarchical comments */}
      {showComments && (
        <div className="mt-3 pt-3 border-t border-gray-200 space-y-3">
          {loadingComments && <p className="text-sm text-gray-400">Loading comments…</p>}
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
              className="flex-1 bg-gray-100 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={!commentText.trim()}
              className="text-blue-600 font-semibold text-sm px-3 disabled:text-gray-400"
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
