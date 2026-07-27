'use client';

import React, { useState } from 'react';
import { MessageCircle, Share2, MoreVertical, ThumbsUp } from 'lucide-react';

const REACTIONS: Record<string, { emoji: string; label: string; color: string }> = {
  like: { emoji: '👍', label: 'Like', color: 'text-blue-600' },
  love: { emoji: '❤️', label: 'Love', color: 'text-red-600' },
  celebrate: { emoji: '🎉', label: 'Celebrate', color: 'text-amber-600' },
  support: { emoji: '🤝', label: 'Support', color: 'text-emerald-600' },
  insightful: { emoji: '💡', label: 'Insightful', color: 'text-purple-600' },
};

interface Comment {
  id: number;
  content: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
}

interface PostProps {
  id: number;
  content: string;
  mediaUrl?: string;
  extraMedia?: { media_url: string; media_type: string }[];
  username: string;
  displayName: string;
  userAvatar?: string | null;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
  myReaction?: string | null;
  onReact?: (type: string) => void;
  onShare?: () => void;
}

export function Post({
  id,
  content,
  mediaUrl,
  extraMedia = [],
  username,
  displayName,
  userAvatar,
  likesCount,
  commentsCount,
  createdAt,
  myReaction,
  onReact,
  onShare,
}: PostProps) {
  const [showOptions, setShowOptions] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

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

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/posts/${id}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ content: commentText.trim() }),
    });
    if (res.ok) {
      setCommentText('');
      setComments([]); // force refetch to show the new comment
      const refreshed = await fetch(`/api/posts/${id}/comments`);
      if (refreshed.ok) setComments(await refreshed.json());
    }
  };

  const activeReaction = myReaction ? REACTIONS[myReaction] : null;

  return (
    <div className="bg-white rounded-lg shadow mb-4 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center overflow-hidden">
            {userAvatar ? (
              <img src={userAvatar} alt={displayName} className="w-10 h-10 object-cover" />
            ) : (
              <span className="text-white font-bold text-sm">{displayName?.[0]}</span>
            )}
          </div>
          <div>
            <p className="font-bold text-gray-900">
              {displayName} <span className="text-gray-400 font-normal">@{username}</span>
            </p>
            <p className="text-xs text-gray-500">{formatDate(createdAt)}</p>
          </div>
        </div>
        <button
          onClick={() => setShowOptions(!showOptions)}
          className="relative text-gray-500 hover:text-gray-700"
        >
          <MoreVertical size={20} />
          {showOptions && (
            <div className="absolute right-0 mt-2 w-40 bg-white border border-gray-300 rounded-lg shadow-lg z-10">
              <button className="block w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-100">
                Save
              </button>
              <button className="block w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-100">
                Report
              </button>
            </div>
          )}
        </button>
      </div>

      {/* Content */}
      {content && <p className="text-gray-900 mb-4 whitespace-pre-wrap">{content}</p>}

      {/* Media */}
      {mediaUrl && extraMedia.length === 0 && (
        <div className="mb-4 rounded-lg overflow-hidden bg-gray-100">
          <img src={mediaUrl} alt="post media" className="w-full h-auto max-h-96 object-cover" />
        </div>
      )}
      {extraMedia.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg overflow-hidden">
          {[mediaUrl, ...extraMedia.map((m) => m.media_url)]
            .filter(Boolean)
            .map((url, i) => (
              <img key={i} src={url as string} alt="" className="w-full h-40 object-cover bg-gray-100" />
            ))}
        </div>
      )}

      {/* Stats */}
      <div className="flex justify-between text-sm text-gray-500 mb-2 pb-3 border-b border-gray-200">
        <span className="hover:underline cursor-pointer">
          {likesCount > 0 && `${Object.values(REACTIONS).slice(0, 3).map((r) => r.emoji).join('')} ${likesCount}`}
        </span>
        <button onClick={loadComments} className="hover:underline cursor-pointer">
          {commentsCount} comments
        </button>
      </div>

      {/* Actions */}
      <div className="flex gap-2 relative">
        <div
          className="flex-1 relative"
          onMouseEnter={() => setShowPicker(true)}
          onMouseLeave={() => setShowPicker(false)}
        >
          {showPicker && (
            <div className="absolute bottom-full left-0 mb-1 bg-white border border-gray-200 rounded-full shadow-lg flex gap-1 px-2 py-1 z-10">
              {Object.entries(REACTIONS).map(([type, r]) => (
                <button
                  key={type}
                  onClick={() => {
                    onReact?.(type);
                    setShowPicker(false);
                  }}
                  title={r.label}
                  className="text-2xl hover:scale-125 transition-transform"
                >
                  {r.emoji}
                </button>
              ))}
            </div>
          )}
          <button
            onClick={() => onReact?.(myReaction || 'like')}
            className={`w-full flex items-center justify-center gap-2 py-2 rounded-lg font-semibold transition ${
              activeReaction
                ? `${activeReaction.color} bg-gray-50 hover:bg-gray-100`
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            {activeReaction ? (
              <span className="text-lg leading-none">{activeReaction.emoji}</span>
            ) : (
              <ThumbsUp size={18} />
            )}
            {activeReaction ? activeReaction.label : 'Like'}
          </button>
        </div>
        <button
          onClick={loadComments}
          className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-semibold text-gray-600 hover:bg-gray-100 transition"
        >
          <MessageCircle size={18} />
          Comment
        </button>
        <button
          onClick={onShare}
          className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-semibold text-gray-600 hover:bg-gray-100 transition"
        >
          <Share2 size={18} />
          Share
        </button>
      </div>

      {/* Inline comments */}
      {showComments && (
        <div className="mt-3 pt-3 border-t border-gray-200 space-y-3">
          {loadingComments && <p className="text-sm text-gray-400">Loading comments…</p>}
          {comments.map((c) => (
            <div key={c.id} className="flex gap-2">
              <div className="w-8 h-8 rounded-full bg-gray-200 flex-shrink-0 overflow-hidden">
                {c.avatar_url && (
                  <img src={c.avatar_url} alt="" className="w-full h-full object-cover" />
                )}
              </div>
              <div className="bg-gray-100 rounded-2xl px-3 py-2 flex-1">
                <p className="text-sm font-semibold text-gray-900">{c.display_name}</p>
                <p className="text-sm text-gray-800">{c.content}</p>
              </div>
            </div>
          ))}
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
    </div>
  );
}
