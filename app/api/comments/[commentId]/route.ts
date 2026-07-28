import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

function auth(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  return token ? verifyToken(token) : null;
}

// Edit a comment's text (author only).
export async function PATCH(request: NextRequest, props: { params: Promise<{ commentId: string }> }) {
  const params = await props.params;
  try {
    const decoded = auth(request);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const commentId = parseInt(params.commentId);
    const comment = await queryOne('SELECT id, user_id, is_deleted FROM comments WHERE id = ?', [
      commentId,
    ]);
    if (!comment || comment.is_deleted) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }
    if (comment.user_id !== decoded.id) {
      return NextResponse.json({ error: 'You can only edit your own comments' }, { status: 403 });
    }

    const { content } = await request.json();
    if (!content || !content.trim()) {
      return NextResponse.json({ error: 'Comment text is required' }, { status: 400 });
    }

    await query('UPDATE comments SET body = ?, is_edited = 1, edited_at = NOW() WHERE id = ?', [
      content.trim(),
      commentId,
    ]);

    return NextResponse.json({ message: 'Comment updated successfully' });
  } catch (error) {
    console.error('Edit comment error:', error);
    return NextResponse.json({ error: 'Failed to update comment' }, { status: 500 });
  }
}

// Soft-delete a comment (author, or the post owner moderating their own post).
export async function DELETE(request: NextRequest, props: { params: Promise<{ commentId: string }> }) {
  const params = await props.params;
  try {
    const decoded = auth(request);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const commentId = parseInt(params.commentId);
    const comment = await queryOne(
      `SELECT c.id, c.user_id, c.post_id, c.parent_id, c.is_deleted, p.user_id AS post_owner_id
       FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = ?`,
      [commentId]
    );
    if (!comment || comment.is_deleted) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }
    if (comment.user_id !== decoded.id && comment.post_owner_id !== decoded.id) {
      return NextResponse.json({ error: 'Not allowed to delete this comment' }, { status: 403 });
    }

    // Soft-delete this comment and every descendant reply, same as Facebook's
    // "delete comment + its replies" behavior.
    const toDelete = [commentId];
    const queue = [commentId];
    while (queue.length) {
      const parentId = queue.shift()!;
      const children = (await query('SELECT id FROM comments WHERE parent_id = ? AND is_deleted = 0', [
        parentId,
      ])) as any[];
      for (const c of children) {
        toDelete.push(c.id);
        queue.push(c.id);
      }
    }

    const placeholders = toDelete.map(() => '?').join(',');
    await query(`UPDATE comments SET is_deleted = 1 WHERE id IN (${placeholders})`, toDelete);
    await query('UPDATE posts SET comment_count = GREATEST(comment_count - ?, 0) WHERE id = ?', [
      toDelete.length,
      comment.post_id,
    ]);
    if (comment.parent_id) {
      await query('UPDATE comments SET reply_count = GREATEST(reply_count - 1, 0) WHERE id = ?', [
        comment.parent_id,
      ]);
    }

    return NextResponse.json({ message: 'Comment deleted successfully' });
  } catch (error) {
    console.error('Delete comment error:', error);
    return NextResponse.json({ error: 'Failed to delete comment' }, { status: 500 });
  }
}
