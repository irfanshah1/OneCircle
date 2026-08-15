import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { ensureStoryPublicId } from '@/lib/storyId';

// GET /api/stories/mine — every story the current user has ever posted,
// active or expired, for the Archive page (Facebook's "Story Archive").
// Unlike /api/stories (the 24h tray/feed), this intentionally skips the
// expires_at > NOW() filter and only ever scopes to the caller's own id,
// so there's no audience/privacy check to run - only the owner can see
// their own archive.
export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const rows = (await query(
      `SELECT s.id, s.public_id, s.media_url, s.caption, s.visibility, s.view_count, s.created_at, s.expires_at,
              (s.expires_at <= NOW()) AS is_expired
       FROM stories s
       WHERE s.user_id = ?
       ORDER BY s.created_at DESC`,
      [decoded.id]
    )) as any[];

    const stories = await Promise.all(
      rows.map(async (s) => ({
        id: s.public_id || (await ensureStoryPublicId(s.id)),
        media_url: s.media_url,
        caption: s.caption,
        visibility: s.visibility,
        view_count: s.view_count,
        created_at: s.created_at,
        expires_at: s.expires_at,
        is_expired: !!s.is_expired,
      }))
    );

    return NextResponse.json({ stories });
  } catch (error) {
    console.error('Get story archive error:', error);
    return NextResponse.json({ error: 'Failed to fetch story archive' }, { status: 500 });
  }
}
