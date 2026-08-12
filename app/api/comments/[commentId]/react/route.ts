import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { createNotification } from '@/lib/notifications';
import { canViewPost } from '@/lib/audience';

const VALID_TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry', 'care'];

function auth(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  return token ? verifyToken(token) : null;
}

export async function POST(request: NextRequest, props: { params: Promise<{ commentId: string }> }) {
  const params = await props.params;
  try {
    const decoded = auth(request);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const commentId = parseInt(params.commentId);
    const comment = await queryOne('SELECT id, user_id, post_id, is_deleted FROM comments WHERE id = ?', [
      commentId,
    ]);
    if (!comment || comment.is_deleted) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const reactionType = VALID_TYPES.includes(body.reactionType) ? body.reactionType : 'like';

    const existing = (await query('SELECT id, type FROM reactions WHERE comment_id = ? AND user_id = ?', [
      commentId,
      decoded.id,
    ])) as any[];

    if (existing.length > 0 && existing[0].type === reactionType) {
      await query('DELETE FROM reactions WHERE id = ?', [existing[0].id]);
      await query('UPDATE comments SET reaction_count = GREATEST(reaction_count - 1, 0) WHERE id = ?', [
        commentId,
      ]);
      return NextResponse.json({ message: 'Reaction removed', reaction: null });
    }

    if (existing.length > 0) {
      await query('UPDATE reactions SET type = ?, created_at = NOW() WHERE id = ?', [
        reactionType,
        existing[0].id,
      ]);
      return NextResponse.json({ message: 'Reaction updated', reaction: reactionType });
    }

    await query('INSERT INTO reactions (user_id, comment_id, type) VALUES (?, ?, ?)', [
      decoded.id,
      commentId,
      reactionType,
    ]);
    await query('UPDATE comments SET reaction_count = reaction_count + 1 WHERE id = ?', [commentId]);

    if (comment.user_id !== decoded.id) {
      createNotification({
        recipientId: comment.user_id,
        actorId: decoded.id,
        type: 'comment_reaction',
        postId: comment.post_id,
        commentId,
      }).catch(() => {});
    }

    return NextResponse.json({ message: 'Reaction added', reaction: reactionType }, { status: 201 });
  } catch (error) {
    console.error('React to comment error:', error);
    return NextResponse.json({ error: 'Failed to react to comment' }, { status: 500 });
  }
}

export async function GET(request: NextRequest, props: { params: Promise<{ commentId: string }> }) {
  const params = await props.params;
  try {
    const commentId = parseInt(params.commentId);

    // Same audience check as the post & comment list routes - a comment's
    // reactions inherit the visibility of the post it's attached to, and
    // that was never enforced here.
    const decoded = auth(request);
    const viewerId = decoded?.id ?? 0;
    const commentPost = await queryOne(
      `SELECT p.id, p.user_id, p.visibility, p.is_deleted
       FROM comments c JOIN posts p ON p.id = c.post_id
       WHERE c.id = ? AND c.is_deleted = 0`,
      [commentId]
    );
    if (!commentPost || commentPost.is_deleted) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }
    if (!(await canViewPost(viewerId, commentPost.user_id, commentPost.id, commentPost.visibility))) {
      return NextResponse.json({ error: 'Not allowed to view this post' }, { status: 403 });
    }

    const reactions = await query(
      `SELECT r.type, u.id AS user_id, u.username, u.display_name, u.avatar_url
       FROM reactions r JOIN users u ON r.user_id = u.id
       WHERE r.comment_id = ? ORDER BY r.created_at DESC`,
      [commentId]
    );
    return NextResponse.json(reactions);
  } catch (error) {
    console.error('Get comment reactions error:', error);
    return NextResponse.json({ error: 'Failed to fetch reactions' }, { status: 500 });
  }
}
