'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ReactionPicker, REACTIONS } from './ReactionPicker';
import { FormattedText } from '@/lib/richText';
import { ReportModal } from './ReportModal';

export interface CommentNode {
  id: number;
  post_id: number;
  user_id: number;
  parent_id: number | null;
  content: string;
  is_edited?: number | boolean;
  reply_count?: number;
  reaction_count?: number;
  my_reaction?: string | null;
  username: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
  children?: CommentNode[];
}

function buildTree(flat: CommentNode[]): CommentNode[] {
  const byId: Record<number, CommentNode> = {};
  flat.forEach((c) => (byId[c.id] = { ...c, children: [] }));
  const roots: CommentNode[] = [];
  flat.forEach((c) => {
    const node = byId[c.id];
    if (c.parent_id && byId[c.parent_id]) {
      byId[c.parent_id].children!.push(node);
    } else {
      roots.push(node);
    }
  });
  return roots;
}

function timeAgo(dateString: string) {
  const diffMs = Date.now() - new Date(dateString).getTime();
  const m = Math.floor(diffMs / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d`;
}

// Session lives in an httpOnly cookie (sent automatically by the browser and
// bridged to an Authorization header by middleware.ts) - never read a stale
// 'token' from localStorage, nothing writes it anymore.
function authHeaders() {
  return { 'Content-Type': 'application/json' };
}

function CommentItem({
  node,
  currentUserId,
  onChanged,
  highlightCommentId,
  isPostOwner,
}: {
  node: CommentNode;
  currentUserId: number;
  onChanged: () => void;
  highlightCommentId?: number | null;
  /** Whether the current viewer owns the post this comment thread belongs
   *  to - post owners can delete (moderate) any comment on their own post,
   *  same as the server-side rule in app/api/comments/[commentId]/route.ts. */
  isPostOwner?: boolean;
}) {
  const [replying, setReplying] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(node.content);
  const [showReplies, setShowReplies] = useState(true);
  const [myReaction, setMyReaction] = useState(node.my_reaction || null);
  const [reactionCount, setReactionCount] = useState(node.reaction_count || 0);
  const [showReport, setShowReport] = useState(false);
  const isMine = node.user_id === currentUserId;
  // Only the comment's own author can edit it, but either the comment
  // author OR the post owner can delete it (post owners moderate their own
  // post's comments) - anyone else gets neither button.
  const canDelete = isMine || !!isPostOwner;
  const isHighlighted = highlightCommentId != null && node.id === highlightCommentId;
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isHighlighted && rootRef.current) {
      rootRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    // Only run once when this node becomes the highlight target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHighlighted]);

  // Reply-to-reply: prefill the composer with the target's @handle so the
  // reply reads naturally even though it's threaded under the top-level
  // parent comment (comments here are only nested one level deep visually).
  useEffect(() => {
    if (replying) setReplyText(`@${node.username} `);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replying]);

  const react = async (type: string) => {
    const wasReacted = myReaction === type;
    setMyReaction(wasReacted ? null : type);
    setReactionCount((c) => c + (wasReacted ? -1 : myReaction ? 0 : 1));
    try {
      await fetch(`/api/comments/${node.id}/react`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ reactionType: type }),
      });
    } catch {
      onChanged();
    }
  };

  const submitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    await fetch(`/api/posts/${node.post_id}/comments`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ content: replyText.trim(), parentId: node.id }),
    });
    setReplyText('');
    setReplying(false);
    onChanged();
  };

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editText.trim()) return;
    await fetch(`/api/comments/${node.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ content: editText.trim() }),
    });
    setEditing(false);
    onChanged();
  };

  const remove = async () => {
    if (!confirm('Delete this comment and its replies?')) return;
    await fetch(`/api/comments/${node.id}`, { method: 'DELETE', headers: authHeaders() });
    onChanged();
  };

  const active = myReaction ? REACTIONS[myReaction] : null;

  return (
    <div
      ref={rootRef}
      id={`comment-${node.id}`}
      className="flex gap-2 rounded-lg transition-colors duration-700"
      style={isHighlighted ? { background: 'var(--oc-line, #eef2ff)', boxShadow: '0 0 0 2px var(--oc-violet, #7c3aed)' } : undefined}
    >
      <div className="w-8 h-8 rounded-full bg-gray-200 flex-shrink-0 overflow-hidden">
        <img src={node.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
      </div>
      <div className="flex-1 min-w-0">
        {editing ? (
          <form onSubmit={submitEdit} className="flex gap-2">
            <input
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="flex-1 bg-gray-100 rounded-full px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
            <button type="submit" className="text-blue-600 text-sm font-semibold">Save</button>
            <button type="button" onClick={() => setEditing(false)} className="text-gray-500 text-sm">Cancel</button>
          </form>
        ) : (
          <div className="bg-gray-100 rounded-2xl px-3 py-2 inline-block max-w-full">
            <p className="text-sm font-semibold text-gray-900">{node.display_name}</p>
            <FormattedText text={node.content} className="text-sm text-gray-800 whitespace-pre-wrap" />
          </div>
        )}

        <div className="flex items-center gap-3 mt-1 pl-2 text-xs text-gray-500">
          <span>{timeAgo(node.created_at)}</span>
          {node.is_edited ? <span className="italic">edited</span> : null}
          <ReactionPicker myReaction={myReaction} onReact={react} size="sm" />
          {reactionCount > 0 && (
            <span className="flex items-center gap-0.5">
              {active?.emoji || '👍'} {reactionCount}
            </span>
          )}
          <button onClick={() => setReplying((r) => !r)} className="font-semibold hover:underline">
            Reply
          </button>
          {isMine && (
            <button onClick={() => setEditing(true)} className="font-semibold hover:underline">
              Edit
            </button>
          )}
          {canDelete && (
            <button onClick={remove} className="font-semibold hover:underline text-red-500">
              Delete
            </button>
          )}
          {!isMine && (
            <button onClick={() => setShowReport(true)} className="font-semibold hover:underline text-gray-400">
              Report
            </button>
          )}
        </div>

        {showReport && (
          <ReportModal targetType="comment" targetId={node.id} onClose={() => setShowReport(false)} />
        )}

        {replying && (
          <form onSubmit={submitReply} className="flex gap-2 mt-2 pl-2">
            <input
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${node.display_name}…`}
              className="flex-1 bg-gray-100 rounded-full px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
            <button type="submit" disabled={!replyText.trim()} className="text-blue-600 text-sm font-semibold disabled:text-gray-400">
              Reply
            </button>
          </form>
        )}

        {node.children && node.children.length > 0 && (
          <div className="mt-2 pl-3 border-l-2 border-gray-100 space-y-3">
            {showReplies ? (
              <>
                {node.children.map((child) => (
                  <CommentItem
                    key={child.id}
                    node={child}
                    currentUserId={currentUserId}
                    onChanged={onChanged}
                    highlightCommentId={highlightCommentId}
                    isPostOwner={isPostOwner}
                  />
                ))}
                {node.children.length > 1 && (
                  <button onClick={() => setShowReplies(false)} className="text-xs text-gray-500 font-semibold hover:underline">
                    Hide replies
                  </button>
                )}
              </>
            ) : (
              <button onClick={() => setShowReplies(true)} className="text-xs text-gray-500 font-semibold hover:underline">
                View {node.children.length} {node.children.length === 1 ? 'reply' : 'replies'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function CommentThread({
  comments,
  currentUserId,
  onChanged,
  highlightCommentId,
  isPostOwner,
}: {
  comments: CommentNode[];
  currentUserId: number;
  onChanged: () => void;
  /** Comment id to scroll to and briefly highlight, e.g. from a notification's ?comment= link. */
  highlightCommentId?: number | null;
  /** Whether the current viewer owns the post - lets them delete (moderate)
   *  any comment on it, not just their own. See CommentItem's canDelete. */
  isPostOwner?: boolean;
}) {
  const tree = useMemo(() => buildTree(comments), [comments]);
  if (tree.length === 0) return null;
  return (
    <div className="space-y-3">
      {tree.map((node) => (
        <CommentItem
          key={node.id}
          node={node}
          currentUserId={currentUserId}
          onChanged={onChanged}
          highlightCommentId={highlightCommentId}
          isPostOwner={isPostOwner}
        />
      ))}
    </div>
  );
}