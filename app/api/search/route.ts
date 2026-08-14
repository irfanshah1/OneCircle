import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewField } from '@/lib/privacy';
import { filterLastActive } from '@/lib/activeStatusPrivacy';

// GET /api/search?q=&type=users|posts|all|quick&limit=
//
// type=quick  -> a handful of user matches only, tuned for the live
//                search-as-you-type dropdown (small payload, fast).
// type=users  -> fuller user match list, for the search results page.
// type=posts  -> public post matches, for the search results page.
// type=all    -> both users and posts (used by the results page by default).
export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    const viewerId = decoded.id;

    const q = (request.nextUrl.searchParams.get('q') || '').trim();
    const type = request.nextUrl.searchParams.get('type') || 'all';
    const limitParam = parseInt(request.nextUrl.searchParams.get('limit') || '10', 10);
    const limit = Math.max(1, Math.min(50, Number.isFinite(limitParam) ? limitParam : 10));

    if (q.length < 1) {
      return NextResponse.json({ query: q, users: [], posts: [] });
    }

    const like = `%${q}%`;
    const startsWith = `${q}%`;

    const users =
      type === 'users' || type === 'all' || type === 'quick'
        ? await query(
            `SELECT u.id, u.username, u.display_name, u.avatar_url, u.avatar_position_x, u.avatar_position_y,
                    u.bio, u.is_verified, u.last_active_at, u.is_private, u.avatar_privacy, u.bio_privacy
             FROM users u
             WHERE u.status = 'active'
               AND u.id != ?
               AND (u.username LIKE ? OR u.display_name LIKE ?)
               AND NOT EXISTS (
                 SELECT 1 FROM blocks b
                 WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                    OR (b.blocker_id = u.id AND b.blocked_id = ?)
               )
             ORDER BY
               (u.username LIKE ? OR u.display_name LIKE ?) DESC,
               CHAR_LENGTH(u.display_name) ASC
             LIMIT ${type === 'quick' ? Math.min(limit, 6) : limit}`,
            [viewerId, like, like, viewerId, viewerId, startsWith, startsWith]
          )
        : [];

    // A search result card is still a "view" of that person - the exact
    // same rule the profile page enforces via canViewField applies here,
    // so a locked/friends-only avatar or bio can't leak out just because
    // it was found through search instead of a direct profile visit.
    await Promise.all(
      (users as any[]).map(async (u) => {
        const [avatarOk, bioOk] = await Promise.all([
          canViewField(viewerId, u, 'avatar'),
          canViewField(viewerId, u, 'bio'),
        ]);
        if (!avatarOk) u.avatar_url = null;
        if (!bioOk) u.bio = null;
        delete u.is_private;
        delete u.avatar_privacy;
        delete u.bio_privacy;
      })
    );

    // Same friends-only active-status gate as everywhere else - a search
    // result card is still a "view" of that person.
    const visibleUsers = await filterLastActive(viewerId, users as any[]);

    const posts =
      type === 'posts' || type === 'all'
        ? await query(
            `SELECT p.id, p.public_id, p.body AS content, p.image_url AS media_url, p.created_at,
                    p.link_url, p.link_title, p.link_description, p.link_image, p.link_site_name,
                    u.id AS user_id, u.username, u.display_name, u.avatar_url
             FROM posts p
             JOIN users u ON u.id = p.user_id
             WHERE p.is_deleted = 0
               AND p.visibility = 'public'
               AND p.body LIKE ?
               AND NOT EXISTS (
                 SELECT 1 FROM blocks b
                 WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                    OR (b.blocker_id = u.id AND b.blocked_id = ?)
               )
             ORDER BY p.created_at DESC
             LIMIT ${limit}`,
            [like, viewerId, viewerId]
          )
        : [];

    return NextResponse.json({ query: q, users: visibleUsers, posts });
  } catch (error) {
    console.error('Search error:', error);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
