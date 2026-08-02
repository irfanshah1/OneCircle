import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewPost } from '@/lib/audience';

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const postId = parseInt(params.id);

    // This used to leak the reactor list (names/avatars) for ANY post -
    // including private / friends-only / 'only_me' posts - to anyone who
    // guessed the id, with no auth check at all. /api/posts/[id] enforces
    // canViewPost() before returning the post itself; this route needs the
    // same check before returning who reacted to it.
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
      `SELECT r.type, u.id AS user_id, u.username, u.display_name, u.avatar_url, r.created_at
       FROM reactions r JOIN users u ON r.user_id = u.id
       WHERE r.post_id = ? ORDER BY r.created_at DESC`,
      [postId]
    );
    return NextResponse.json(reactions);
  } catch (error) {
    console.error('Get post reactions error:', error);
    return NextResponse.json({ error: 'Failed to fetch reactions' }, { status: 500 });
  }
}
