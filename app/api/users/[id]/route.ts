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
  { params }: { params: { id: string } }
) {
  try {
    const userId = await resolveUserId(params.id);
    if (!userId) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    const user = await queryOne(
      `SELECT id, username, display_name, bio, avatar_url, avatar_position_x, avatar_position_y,
              cover_url, cover_position_x, cover_position_y, is_verified, is_private,
              friend_request_privacy, created_at
       FROM users WHERE id = ?`,
      [userId]
    );

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const details = await queryOne(
      `SELECT workplace, job_title, college, high_school, current_city, hometown,
              relationship_status, website, nickname, birthday, birth_year_visible,
              gender, custom_gender, languages, religious_views, political_views
       FROM user_profile_details WHERE user_id = ?`,
      [userId]
    );

    const stats = await queryOne(
      `SELECT
        (SELECT COUNT(*) FROM posts WHERE user_id = ? AND is_deleted = 0) AS posts_count,
        (SELECT COUNT(*) FROM friend_requests WHERE (sender_id = ? OR recipient_id = ?) AND status = 'accepted') AS friend_count,
        (SELECT COUNT(*) FROM follows WHERE followee_id = ?) AS follower_count,
        (SELECT COUNT(*) FROM follows WHERE follower_id = ?) AS following_count`,
      [userId, userId, userId, userId, userId]
    );

    let viewerContext: Record<string, any> = {
      isOwnProfile: viewerId === userId,
      isFollowing: false,
      friendStatus: null as 'accepted' | 'incoming_pending' | 'outgoing_pending' | null,
    };

    if (viewerId && viewerId !== userId) {
      const follow = await queryOne(
        'SELECT 1 AS x FROM follows WHERE follower_id = ? AND followee_id = ?',
        [viewerId, userId]
      );
      viewerContext.isFollowing = !!follow;

      const fr = await queryOne(
        `SELECT id, sender_id, recipient_id, status FROM friend_requests
         WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
         ORDER BY id DESC LIMIT 1`,
        [viewerId, userId, userId, viewerId]
      );
      if (fr && fr.status === 'accepted') {
        viewerContext.friendStatus = 'accepted';
      } else if (fr && fr.status === 'pending') {
        viewerContext.friendStatus =
          fr.recipient_id === viewerId ? 'incoming_pending' : 'outgoing_pending';
        viewerContext.friendRequestId = fr.id;
      }
    }

    return NextResponse.json({
      ...user,
      ...stats,
      details: details || null,
      viewer: viewerContext,
    });
  } catch (error) {
    console.error('Get user error:', error);
    return NextResponse.json({ error: 'Failed to fetch user' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    const userId = await resolveUserId(params.id);
    if (!decoded || !userId || decoded.id !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const updates = await request.json();
    const ALLOWED = ['display_name', 'bio', 'avatar_url', 'cover_url', 'is_private'];
    const fields = Object.keys(updates).filter((key) => ALLOWED.includes(key));

    if (fields.length) {
      const setClause = fields.map((key) => `${key} = ?`).join(', ');
      const values = fields.map((key) => updates[key]);
      await query(`UPDATE users SET ${setClause}, updated_at = NOW() WHERE id = ?`, [
        ...values,
        userId,
      ]);
    }

    return NextResponse.json({ message: 'Profile updated successfully' });
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
