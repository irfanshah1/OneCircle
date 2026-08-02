import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { createNotification } from '@/lib/notifications';
import { canViewPost } from '@/lib/audience';

const VALID_TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry', 'care'];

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
    const body = await request.json().catch(() => ({}));
    const reactionType = VALID_TYPES.includes(body.reactionType) ? body.reactionType : 'like';

    const existing = (await query(
      'SELECT id, type FROM reactions WHERE post_id = ? AND user_id = ?',
      [postId, decoded.id]
    )) as any[];

    if (existing.length > 0 && existing[0].type === reactionType) {
      // Clicking the same reaction again removes it (unreact)
      await query('DELETE FROM reactions WHERE id = ?', [existing[0].id]);
      await query(
        'UPDATE posts SET reaction_count = GREATEST(reaction_count - 1, 0) WHERE id = ?',
        [postId]
      );
      return NextResponse.json({ message: 'Reaction removed', reaction: null });
    }

    if (existing.length > 0) {
      // Switching reaction type (e.g. like -> love): count doesn't change
      await query('UPDATE reactions SET type = ?, created_at = NOW() WHERE id = ?', [
        reactionType,
        existing[0].id,
      ]);
      return NextResponse.json({ message: 'Reaction updated', reaction: reactionType });
    }

    await query(
      'INSERT INTO reactions (user_id, post_id, type) VALUES (?, ?, ?)',
      [decoded.id, postId, reactionType]
    );
    await query('UPDATE posts SET reaction_count = reaction_count + 1 WHERE id = ?', [
      postId,
    ]);

    const post = await queryOne('SELECT user_id FROM posts WHERE id = ?', [postId]);
    if (post) {
      createNotification({
        recipientId: post.user_id,
        actorId: decoded.id,
        type: 'reaction',
        postId,
      }).catch(() => {});
    }

    return NextResponse.json(
      { message: 'Reaction added', reaction: reactionType },
      { status: 201 }
    );
  } catch (error) {
    console.error('React to post error:', error);
    return NextResponse.json(
      { error: 'Failed to react to post' },
      { status: 500 }
    );
  }
}

// DELETE kept for the client's optimistic-unlike path; behaves like re-POSTing
// the same reaction (i.e. removes whatever the user currently has).
export async function DELETE(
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
    const existing = (await query(
      'SELECT id FROM reactions WHERE post_id = ? AND user_id = ?',
      [postId, decoded.id]
    )) as any[];

    if (existing.length > 0) {
      await query('DELETE FROM reactions WHERE id = ?', [existing[0].id]);
      await query(
        'UPDATE posts SET reaction_count = GREATEST(reaction_count - 1, 0) WHERE id = ?',
        [postId]
      );
    }

    return NextResponse.json({ message: 'Reaction removed', reaction: null });
  } catch (error) {
    console.error('Remove reaction error:', error);
    return NextResponse.json(
      { error: 'Failed to remove reaction' },
      { status: 500 }
    );
  }
}

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const postId = parseInt(params.id);

    // Same audience check as GET /api/posts/[id] and /reactions - without
    // it this leaked who liked a private / friends-only / 'only_me' post
    // to anyone who knew the id.
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;
    const post = await queryOne(
      `SELECT id, user_id, visibility, is_deleted FROM posts WHERE id = ?`,
      [postId]
    );
    if (!post || post.is_deleted) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }
    if (!(await canViewPost(viewerId, post.user_id, post.id, post.visibility))) {
      return NextResponse.json({ error: 'Not allowed to view this post' }, { status: 403 });
    }

    const reactions = await query(
      `SELECT r.type, u.id AS user_id, u.username, u.display_name, u.avatar_url
       FROM reactions r
       JOIN users u ON r.user_id = u.id
       WHERE r.post_id = ?
       ORDER BY r.created_at DESC`,
      [postId]
    );

    return NextResponse.json(reactions);
  } catch (error) {
    console.error('Get reactions error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch reactions' },
      { status: 500 }
    );
  }
}
