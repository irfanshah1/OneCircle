import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewCircle, canViewCirclePosts } from '@/lib/circles';

function getViewerId(request: NextRequest): number {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? 0;
}

// GET /api/circles/[id]/media - flat gallery of every photo/video posted in the circle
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
      return NextResponse.json({ error: 'Join this circle to see its media' }, { status: 403 });
    }

    const page = Math.max(1, parseInt(request.nextUrl.searchParams.get('page') || '1'));
    const limit = Math.min(100, parseInt(request.nextUrl.searchParams.get('limit') || '30'));
    const offset = (page - 1) * limit;

    const media = await query(
      `SELECT pm.media_url, pm.media_type, pm.post_id, p.created_at
       FROM post_media pm
       JOIN posts p ON p.id = pm.post_id
       WHERE p.circle_id = ? AND p.is_deleted = 0
       UNION ALL
       SELECT p.image_url AS media_url, 'image' AS media_type, p.id AS post_id, p.created_at
       FROM posts p
       WHERE p.circle_id = ? AND p.is_deleted = 0 AND p.image_url IS NOT NULL AND p.post_type != 'album'
       ORDER BY created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [circleId, circleId]
    );

    return NextResponse.json(media);
  } catch (error) {
    console.error('Get circle media error:', error);
    return NextResponse.json({ error: 'Failed to load media' }, { status: 500 });
  }
}
