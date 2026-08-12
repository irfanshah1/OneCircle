import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { createNotification, notifyMentions, notifyCircleMentions } from '@/lib/notifications';
import { canViewPost } from '@/lib/audience';
import { isMessageBlocked } from '@/lib/privacy';

// Returns a flat list; each comment carries parent_id so the client can
// build the nested (comment-of-comment) tree. Includes the viewer's own
// reaction per comment, same pattern as posts.
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const postId = parseInt(params.id);
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    // Same audience rules as the post itself - comments on a private /
    // friends-only / 'only_me' post were listable by anyone who knew the
    // post id, with no check here at all.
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

    const comments = await query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_id, c.body AS content,
              c.is_edited, c.edited_at, c.reply_count, c.reaction_count, c.created_at,
              u.username, u.display_name, u.avatar_url,
              r.type AS my_reaction
       FROM comments c
       JOIN users u ON c.user_id = u.id
       LEFT JOIN reactions r ON r.comment_id = c.id AND r.user_id = ?
       WHERE c.post_id = ? AND c.is_deleted = 0
       ORDER BY c.created_at ASC`,
      [viewerId, postId]
    );

    return NextResponse.json(comments);
  } catch (error) {
    console.error('Get comments error:', error);
    return NextResponse.json({ error: 'Failed to fetch comments' }, { status: 500 });
  }
}

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const postId = parseInt(params.id);
    const { content, parentId } = await request.json();

    if (!content || !content.trim()) {
      return NextResponse.json({ error: 'Comment text is required' }, { status: 400 });
    }

    // A 'message' scope block (set from Messenger) still lets the blocked
    // person see and react to posts, but not comment - and a 'full' block
    // (set from Profile) hides the post/comments entirely, same as viewing.
    const post = await queryOne(
      `SELECT id, user_id, visibility, is_deleted FROM posts WHERE id = ?`,
      [postId]
    );
    if (!post || post.is_deleted) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }
    if (!(await canViewPost(decoded.id, post.user_id, post.id, post.visibility))) {
      return NextResponse.json({ error: 'Not allowed to view this post' }, { status: 403 });
    }
    if (post.user_id !== decoded.id && (await isMessageBlocked(decoded.id, post.user_id))) {
      return NextResponse.json({ error: 'You cannot comment on this post' }, { status: 403 });
    }

    let parent: any = null;
    if (parentId) {
      parent = await queryOne('SELECT id, user_id, post_id, is_deleted FROM comments WHERE id = ?', [
        parentId,
      ]);
      if (!parent || parent.is_deleted || parent.post_id !== postId) {
        return NextResponse.json({ error: 'Parent comment not found' }, { status: 404 });
      }
    }

    const result = await query(
      `INSERT INTO comments (post_id, user_id, parent_id, body) VALUES (?, ?, ?, ?)`,
      [postId, decoded.id, parentId || null, content.trim()]
    );
    const commentId = (result as any).insertId;

    await query('UPDATE posts SET comment_count = comment_count + 1 WHERE id = ?', [postId]);
    if (parent) {
      await query('UPDATE comments SET reply_count = reply_count + 1 WHERE id = ?', [parent.id]);
    }

    if (parent && parent.user_id !== decoded.id) {
      createNotification({
        recipientId: parent.user_id,
        actorId: decoded.id,
        type: 'reply',
        postId,
        commentId,
      }).catch(() => {});
    } else if (!parent && post) {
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
      exclude: [post?.user_id, parent?.user_id].filter(Boolean) as number[],
    }).catch(() => {});
    notifyCircleMentions({
      text: content,
      actorId: decoded.id,
      postId,
      commentId,
      exclude: [post?.user_id, parent?.user_id].filter(Boolean) as number[],
    }).catch(() => {});

    return NextResponse.json({ message: 'Comment created successfully', commentId }, { status: 201 });
  } catch (error) {
    console.error('Create comment error:', error);
    return NextResponse.json({ error: 'Failed to create comment' }, { status: 500 });
  }
}
