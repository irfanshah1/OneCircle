import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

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

    const page = Math.max(1, parseInt(request.nextUrl.searchParams.get('page') || '1'));
    const limit = Math.min(50, parseInt(request.nextUrl.searchParams.get('limit') || '10'));
    const offset = (page - 1) * limit;

    const posts = (await query(
      `SELECT p.id, p.uuid, p.user_id, p.body AS content, p.image_url AS media_url,
              p.post_type, p.visibility AS privacy, p.reaction_count AS likes_count,
              p.comment_count AS comments_count, p.created_at,
              u.username, u.display_name, u.avatar_url,
              r.type AS my_reaction
       FROM posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN reactions r ON r.post_id = p.id AND r.user_id = ?
       WHERE p.user_id = ? AND p.is_deleted = 0
       ORDER BY p.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [viewerId, profileUserId]
    )) as any[];

    if (posts.length > 0) {
      const ids = posts.map((p) => p.id);
      const placeholders = ids.map(() => '?').join(',');
      const media = (await query(
        `SELECT post_id, media_url, media_type FROM post_media WHERE post_id IN (${placeholders}) ORDER BY position ASC`,
        ids
      )) as any[];
      const mediaByPost: Record<number, any[]> = {};
      for (const m of media) {
        (mediaByPost[m.post_id] ||= []).push(m);
      }
      for (const p of posts) {
        p.extra_media = mediaByPost[p.id] || [];
      }
    }

    return NextResponse.json({ posts, restricted: false });
  } catch (error) {
    console.error('Get user posts error:', error);
    return NextResponse.json({ error: 'Failed to fetch posts' }, { status: 500 });
  }
}
