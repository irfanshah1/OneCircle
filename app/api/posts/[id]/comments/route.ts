import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { createNotification, notifyMentions } from '@/lib/notifications';

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const postId = parseInt(params.id);
    const comments = await query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_id, c.body AS content, c.created_at,
              u.username, u.display_name, u.avatar_url
       FROM comments c
       JOIN users u ON c.user_id = u.id
       WHERE c.post_id = ? AND c.is_deleted = 0
       ORDER BY c.created_at ASC`,
      [postId]
    );

    return NextResponse.json(comments);
  } catch (error) {
    console.error('Get comments error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch comments' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const postId = parseInt(params.id);
    const { content, parentId } = await request.json();

    if (!content || !content.trim()) {
      return NextResponse.json(
        { error: 'Comment text is required' },
        { status: 400 }
      );
    }

    const result = await query(
      `INSERT INTO comments (post_id, user_id, parent_id, body)
       VALUES (?, ?, ?, ?)`,
      [postId, decoded.id, parentId || null, content.trim()]
    );
    await query('UPDATE posts SET comment_count = comment_count + 1 WHERE id = ?', [
      postId,
    ]);

    const commentId = (result as any).insertId;

    const post = await queryOne('SELECT user_id FROM posts WHERE id = ?', [postId]);
    if (post) {
      createNotification({
        recipientId: post.user_id,
        actorId: decoded.id,
        type: 'comment',
        postId,
        commentId,
      }).catch(() => {});
    }

    notifyMentions({
      text: content,
      actorId: decoded.id,
      type: 'mention',
      postId,
      commentId,
      // Post owner already gets a 'comment' notification above; skip the duplicate.
      exclude: post ? [post.user_id] : [],
    }).catch(() => {});

    return NextResponse.json(
      {
        message: 'Comment created successfully',
        commentId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create comment error:', error);
    return NextResponse.json(
      { error: 'Failed to create comment' },
      { status: 500 }
    );
  }
}
