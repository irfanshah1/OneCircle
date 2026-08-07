import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewCircle, canViewCirclePosts, logActivity } from '@/lib/circles';
import { notifyMentions } from '@/lib/notifications';

function getViewerId(request: NextRequest): number {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? 0;
}

// GET /api/circles/[id]/posts?page=&pinned=true
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    const circleId = parseInt(params.id);
    const { allowed, circle, membership } = await canViewCircle(circleId, viewerId);
    if (!allowed || !circle) return NextResponse.json({ error: 'Circle not found' }, { status: 404 });
    if (!(await canViewCirclePosts(circle as any, membership))) {
      return NextResponse.json({ error: 'Join this circle to see its posts' }, { status: 403 });
    }

    const page = Math.max(1, parseInt(request.nextUrl.searchParams.get('page') || '1'));
    const limit = Math.min(50, parseInt(request.nextUrl.searchParams.get('limit') || '10'));
    const offset = (page - 1) * limit;
    const onlyPinned = request.nextUrl.searchParams.get('pinned') === 'true';
    const q = (request.nextUrl.searchParams.get('q') || '').trim();

    const posts = (await query(
      `SELECT p.id, p.uuid, p.user_id, p.body AS content, p.image_url AS media_url,
              p.post_type, p.is_pinned, p.reaction_count AS likes_count,
              p.comment_count AS comments_count, p.share_count, p.is_edited, p.created_at,
              u.username, u.display_name, u.avatar_url,
              r.type AS my_reaction
       FROM posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN reactions r ON r.post_id = p.id AND r.user_id = ?
       WHERE p.circle_id = ? AND p.is_deleted = 0
         ${onlyPinned ? 'AND p.is_pinned = 1' : ''}
         ${q ? 'AND p.body LIKE ?' : ''}
       ORDER BY p.is_pinned DESC, p.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      q ? [viewerId, circleId, `%${q}%`] : [viewerId, circleId]
    )) as any[];

    if (posts.length) {
      const ids = posts.map((p) => p.id);
      const placeholders = ids.map(() => '?').join(',');
      const media = (await query(
        `SELECT post_id, media_url, media_type FROM post_media WHERE post_id IN (${placeholders}) ORDER BY position ASC`,
        ids
      )) as any[];
      const byPost: Record<number, any[]> = {};
      for (const m of media) (byPost[m.post_id] ||= []).push(m);
      for (const p of posts) p.extra_media = byPost[p.id] || [];
    }

    return NextResponse.json(posts);
  } catch (error) {
    console.error('Get circle posts error:', error);
    return NextResponse.json({ error: 'Failed to load posts' }, { status: 500 });
  }
}

// POST /api/circles/[id]/posts - create a post inside this circle
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    const circleId = parseInt(params.id);

    const membership = await queryOne(
      'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, decoded.id]
    );
    if (!membership || membership.status !== 'active') {
      return NextResponse.json({ error: 'Join this circle to post' }, { status: 403 });
    }

    const body = await request.json();
    const { content, mediaUrl, extraMedia } = body;
    if (!content && !mediaUrl && !(extraMedia && extraMedia.length)) {
      return NextResponse.json({ error: 'Content or media is required' }, { status: 400 });
    }

    const postType = extraMedia?.length ? 'album' : mediaUrl ? 'photo' : 'text';

    const result = await query(
      `INSERT INTO posts (user_id, circle_id, body, image_url, post_type, visibility)
       VALUES (?, ?, ?, ?, ?, 'public')`,
      [decoded.id, circleId, content || null, mediaUrl || null, postType]
    );
    const postId = (result as any).insertId;

    if (extraMedia?.length) {
      for (let i = 0; i < extraMedia.length; i++) {
        await query(
          'INSERT INTO post_media (post_id, media_url, media_type, position) VALUES (?, ?, ?, ?)',
          [postId, extraMedia[i].url, extraMedia[i].type || 'image', i]
        );
      }
    }

    await logActivity(circleId, decoded.id, 'posted', 'post', postId);
    if (content) {
      notifyMentions({ text: content, actorId: decoded.id, type: 'mention', postId }).catch(() => {});
    }

    return NextResponse.json({ message: 'Post created', postId }, { status: 201 });
  } catch (error) {
    console.error('Create circle post error:', error);
    return NextResponse.json({ error: 'Failed to create post' }, { status: 500 });
  }
}
