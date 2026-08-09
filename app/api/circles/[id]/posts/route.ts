import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewCircle, canViewCirclePosts, logActivity } from '@/lib/circles';
import { notifyMentions } from '@/lib/notifications';
import { getCircleFeed, invalidateFeedCaches } from '@/lib/feedQueries';
import { decodeCursor, clampLimit } from '@/lib/pagination';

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

    const limit = clampLimit(request.nextUrl.searchParams.get('limit'));
    const cursor = decodeCursor(request.nextUrl.searchParams.get('cursor'));
    const onlyPinned = request.nextUrl.searchParams.get('pinned') === 'true';
    const q = (request.nextUrl.searchParams.get('q') || '').trim();

    const { posts, nextCursor } = await getCircleFeed({
      circleId,
      viewerId,
      cursor,
      limit,
      onlyPinned,
      search: q || undefined,
    });

    return NextResponse.json({ posts, items: posts, nextCursor });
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
