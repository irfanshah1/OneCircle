'use client';

import React, { useState } from 'react';
import { Heart, MessageCircle, Share2, MoreVertical } from 'lucide-react';

interface PostProps {
  id: number;
  content: string;
  mediaUrl?: string;
  userName: string;
  userAvatar?: string;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
  onLike?: () => void;
  onComment?: () => void;
  onShare?: () => void;
  isLiked?: boolean;
}

export function Post({
  id,
  content,
  mediaUrl,
  userName,
  userAvatar,
  likesCount,
  commentsCount,
  createdAt,
  onLike,
  onComment,
  onShare,
  isLiked = false,
}: PostProps) {
  const [showOptions, setShowOptions] = useState(false);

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

  return (
    <div className="bg-white rounded-lg shadow mb-4 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-full flex items-center justify-center">
            {userAvatar ? (
              <img src={userAvatar} alt={userName} className="w-10 h-10 rounded-full" />
            ) : (
              <span className="text-white font-bold text-sm">{userName[0]}</span>
            )}
          </div>
          <div>
            <p className="font-bold text-gray-900">{userName}</p>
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
                Edit
              </button>
              <button className="block w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-100">
                Delete
              </button>
              <button className="block w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-100">
                Report
              </button>
            </div>
          )}
        </button>
      </div>

      {/* Content */}
      <p className="text-gray-900 mb-4">{content}</p>

      {/* Media */}
      {mediaUrl && (
        <div className="mb-4 rounded-lg overflow-hidden bg-gray-100">
          <img src={mediaUrl} alt="post media" className="w-full h-auto max-h-96 object-cover" />
        </div>
      )}

      {/* Stats */}
      <div className="flex gap-4 text-sm text-gray-500 mb-4 pb-4 border-b border-gray-200">
        <span className="hover:underline cursor-pointer">{likesCount} likes</span>
        <span className="hover:underline cursor-pointer">{commentsCount} comments</span>
        <span className="hover:underline cursor-pointer">0 shares</span>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={onLike}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-semibold transition ${
            isLiked
              ? 'text-red-600 bg-red-50 hover:bg-red-100'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />
          Like
        </button>
        <button
          onClick={onComment}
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
    </div>
  );
}
