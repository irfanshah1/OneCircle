import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewFullProfile } from '@/lib/privacy';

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

    const profile = await queryOne('SELECT id, is_private FROM users WHERE id = ?', [profileUserId]);
    if (!profile) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (!(await canViewFullProfile(viewerId, profile))) {
      return NextResponse.json({ photos: [], restricted: true });
    }

    const isOwner = viewerId === profileUserId;
    const isFriend = await canViewFullProfile(viewerId, profile); // already true here, kept for privacy filter below
    const audienceFilter = isOwner
      ? "1=1"
      : isFriend
      ? "a.privacy IN ('public','friends')"
      : "a.privacy = 'public'";

    // Photos posted directly in posts (image_url + post_media), newest first.
    const postPhotos = (await query(
      `SELECT p.id AS post_id, p.image_url AS media_url, p.created_at, 'post' AS source
       FROM posts p
       WHERE p.user_id = ? AND p.is_deleted = 0 AND p.image_url IS NOT NULL
       UNION ALL
       SELECT pm.post_id, pm.media_url, p.created_at, 'post' AS source
       FROM post_media pm
       JOIN posts p ON p.id = pm.post_id
       WHERE p.user_id = ? AND p.is_deleted = 0 AND pm.media_type = 'image'
       ORDER BY created_at DESC
       LIMIT 60`,
      [profileUserId, profileUserId]
    )) as any[];

    // Album photos, respecting each album's own privacy setting.
    const albumPhotos = (await query(
      `SELECT ap.id AS photo_id, ap.media_url, ap.caption, ap.created_at, a.id AS album_id, a.title AS album_title, 'album' AS source
       FROM album_photos ap
       JOIN albums a ON a.id = ap.album_id
       WHERE a.user_id = ? AND ${audienceFilter}
       ORDER BY ap.created_at DESC
       LIMIT 60`,
      [profileUserId]
    )) as any[];

    const photos = [...postPhotos, ...albumPhotos]
      .filter((p) => p.media_url)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return NextResponse.json({ photos, restricted: false });
  } catch (error) {
    console.error('Get photos error:', error);
    return NextResponse.json({ error: 'Failed to fetch photos' }, { status: 500 });
  }
}
