'use client';

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ReactionPicker } from './ReactionPicker';
import { CommentThread, CommentNode } from './CommentThread';
import { ProfileHoverCard } from './ProfileHoverCard';
import { ShareModal } from './ShareModal';

interface LightboxPost {
  id: number;
  content: string;
  username: string;
  displayName: string;
  userAvatar?: string | null;
  userId: number;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
  myReaction?: string | null;
}

function authHeaders() {
  const token = localStorage.getItem('token');
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

export function MediaLightbox({
  post,
  mediaUrls,
  startIndex = 0,
  currentUserId,
  onClose,
  onReact,
}: {
  post: LightboxPost;
  mediaUrls: string[];
  startIndex?: number;
  currentUserId: number;
  onClose: () => void;
  onReact: (type: string) => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const [comments, setComments] = useState<CommentNode[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [showShare, setShowShare] = useState(false);

  const loadComments = async () => {
    if (loaded) return;
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/posts/${post.id}/comments`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (res.ok) setComments(await res.json());
    setLoaded(true);
  };

  React.useEffect(() => {
    loadComments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshComments = async () => {
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/posts/${post.id}/comments`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (res.ok) setComments(await res.json());
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    await fetch(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ content: commentText.trim() }),
    });
    setCommentText('');
    refreshComments();
  };

  const isVideo = (url: string) => /\.(mp4|webm|mov)$/i.test(url);

  return (
    <div className="fixed inset-0 z-50 bg-black flex">
      <button onClick={onClose} className="absolute top-4 left-4 z-10 text-white/90 hover:text-white bg-black/40 rounded-full p-2">
        <X size={22} />
      </button>

      {/* Media area */}
      <div className="relative flex-1 flex items-center justify-center bg-black">
        {mediaUrls.length > 1 && index > 0 && (
          <button
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="absolute left-4 text-white/80 hover:text-white bg-black/40 rounded-full p-2"
          >
            <ChevronLeft size={28} />
          </button>
        )}
        {isVideo(mediaUrls[index]) ? (
          <video src={mediaUrls[index]} controls autoPlay className="max-h-screen max-w-full" />
        ) : (
          <img src={mediaUrls[index]} alt="" className="max-h-screen max-w-full object-contain" />
        )}
        {mediaUrls.length > 1 && index < mediaUrls.length - 1 && (
          <button
            onClick={() => setIndex((i) => Math.min(mediaUrls.length - 1, i + 1))}
            className="absolute right-4 text-white/80 hover:text-white bg-black/40 rounded-full p-2"
          >
            <ChevronRight size={28} />
          </button>
        )}
      </div>

      {/* Right sidebar: post meta, caption, comments, reactions, share */}
      <div className="w-[380px] bg-white flex flex-col h-screen">
        <div className="p-4 border-b border-gray-200 flex items-center gap-3">
          <ProfileHoverCard userId={post.userId} username={post.username}>
            <div className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden">
              {post.userAvatar && <img src={post.userAvatar} alt="" className="w-full h-full object-cover" />}
            </div>
          </ProfileHoverCard>
          <div>
            <ProfileHoverCard userId={post.userId} username={post.username}>
              <span className="font-semibold text-gray-900 hover:underline cursor-pointer">{post.displayName}</span>
            </ProfileHoverCard>
            <p className="text-xs text-gray-500">{new Date(post.createdAt).toLocaleString()}</p>
          </div>
        </div>

        {post.content && (
          <div className="p-4 border-b border-gray-200">
            <p className="text-sm text-gray-800 whitespace-pre-wrap">{post.content}</p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4">
          <CommentThread comments={comments} currentUserId={currentUserId} onChanged={refreshComments} />
        </div>

        <div className="border-t border-gray-200">
          <div className="flex justify-between px-4 py-2 text-xs text-gray-500">
            <span>{post.likesCount} reactions</span>
            <span>{post.commentsCount} comments</span>
          </div>
          <div className="flex px-2 py-1 border-t border-gray-100">
            <div className="flex-1 flex justify-center py-1.5">
              <ReactionPicker myReaction={post.myReaction} onReact={onReact} size="sm" />
            </div>
            <button
              onClick={() => setShowShare(true)}
              className="flex-1 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-md"
            >
              Share
            </button>
          </div>
          <form onSubmit={submitComment} className="flex gap-2 px-4 py-3 border-t border-gray-100">
            <input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment…"
              className="flex-1 bg-gray-100 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button type="submit" disabled={!commentText.trim()} className="text-blue-600 font-semibold text-sm px-2 disabled:text-gray-400">
              Post
            </button>
          </form>
        </div>
      </div>

      {showShare && <ShareModal postId={post.id} onClose={() => setShowShare(false)} onShared={() => {}} />}
    </div>
  );
}
