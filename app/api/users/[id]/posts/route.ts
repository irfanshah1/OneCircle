import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { getProfileFeed } from '@/lib/feedQueries';
import { decodeCursor, clampLimit } from '@/lib/pagination';

async function resolveUserId(idOrUsername: string): Promise<number | null> {
  if (/^\d+$/.test(idOrUsername)) return parseInt(idOrUsername, 10);
  const row = await queryOne('SELECT id FROM users WHERE username = ?', [idOrUsername]);
  return row ? row.id : null;
}

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const profileUserId = await resolveUserId(params.id);
    if (!profileUserId) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    const profile = await queryOne('SELECT is_private FROM users WHERE id = ?', [profileUserId]);
    if (!profile) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Private accounts: only the owner or an accepted friend can see the timeline.
    if (profile.is_private && viewerId !== profileUserId) {
      const isFriend = viewerId
        ? await queryOne(
            `SELECT 1 AS x FROM friend_requests
             WHERE status = 'accepted' AND ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?))`,
            [viewerId, profileUserId, profileUserId, viewerId]
          )
        : null;
      if (!isFriend) {
        return NextResponse.json({ posts: [], restricted: true });
      }
    }

    const limit = clampLimit(request.nextUrl.searchParams.get('limit'));
    const cursor = decodeCursor(request.nextUrl.searchParams.get('cursor'));

    const { posts, nextCursor } = await getProfileFeed({ profileUserId, viewerId, cursor, limit });

    return NextResponse.json({ posts, items: posts, nextCursor, restricted: false });
  } catch (error) {
    console.error('Get user posts error:', error);
    return NextResponse.json({ error: 'Failed to fetch posts' }, { status: 500 });
  }
}
