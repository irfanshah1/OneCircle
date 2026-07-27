import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewField, canViewFullProfile } from '@/lib/privacy';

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

    const profile = await queryOne(
      `SELECT id, is_private, friends_list_privacy FROM users WHERE id = ?`,
      [profileUserId]
    );
    if (!profile) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Whole-profile lock takes priority (matches the Timeline/Photos gating).
    if (!(await canViewFullProfile(viewerId, profile))) {
      return NextResponse.json({ friends: [], restricted: true });
    }

    if (!(await canViewField(viewerId, profile, 'friends_list'))) {
      return NextResponse.json({ friends: [], restricted: true });
    }

    const friends = (await query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, u.avatar_position_x, u.avatar_position_y,
              u.is_verified, u.last_active_at
       FROM friend_requests fr
       JOIN users u ON u.id = CASE WHEN fr.sender_id = ? THEN fr.recipient_id ELSE fr.sender_id END
       WHERE fr.status = 'accepted' AND (fr.sender_id = ? OR fr.recipient_id = ?)
       ORDER BY u.display_name ASC`,
      [profileUserId, profileUserId, profileUserId]
    )) as any[];

    return NextResponse.json({ friends, restricted: false });
  } catch (error) {
    console.error('Get friends list error:', error);
    return NextResponse.json({ error: 'Failed to fetch friends' }, { status: 500 });
  }
}
