import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { getBlockScope, stripPrivateAvatars } from '@/lib/privacy';

async function resolveUserId(idOrUsername: string): Promise<number | null> {
  if (/^\d+$/.test(idOrUsername)) return parseInt(idOrUsername, 10);
  const row = await queryOne('SELECT id FROM users WHERE username = ?', [idOrUsername]);
  return row ? row.id : null;
}

// GET /api/users/:id/summary — small payload for the profile hover card:
// avatar/name, friend status with viewer, and a short mutual-friends preview.
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const userId = await resolveUserId(params.id);
    if (!userId) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    const user = await queryOne(
      `SELECT id, username, display_name, avatar_url, is_private, avatar_privacy FROM users WHERE id = ?`,
      [userId]
    );
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    // A hover card is still a "view" of this person's avatar - same rule
    // the full profile page enforces.
    await stripPrivateAvatars(viewerId, [user]);

    let friendStatus: 'self' | 'friends' | 'incoming_pending' | 'outgoing_pending' | 'none' = 'none';
    let isBlocked = false;
    let isMessageBlocked = false;

    if (viewerId === userId) {
      friendStatus = 'self';
    } else if (viewerId) {
      const fr = await queryOne(
        `SELECT sender_id, recipient_id, status FROM friend_requests
         WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
         ORDER BY id DESC LIMIT 1`,
        [viewerId, userId, userId, viewerId]
      );
      if (fr) {
        if (fr.status === 'accepted') friendStatus = 'friends';
        else if (fr.status === 'pending') {
          friendStatus = fr.sender_id === viewerId ? 'outgoing_pending' : 'incoming_pending';
        }
      }

      // Checks both directions and both scopes now - this used to only ask
      // "did I block them" with no scope, so it never reflected a full
      // block set the other way, or a Messenger-only block at all.
      const scope = await getBlockScope(viewerId, userId);
      isBlocked = scope === 'full';
      isMessageBlocked = scope !== null;
    }

    // Mutual friends: viewer's accepted friends intersected with this user's accepted friends.
    let mutualCount = 0;
    let mutualPreview: any[] = [];
    if (viewerId && viewerId !== userId) {
      const mutuals = (await query(
        `SELECT u.id, u.display_name, u.avatar_url, u.is_private, u.avatar_privacy FROM users u
         WHERE u.id IN (
           SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END
           FROM friend_requests WHERE status = 'accepted' AND (sender_id = ? OR recipient_id = ?)
         )
         AND u.id IN (
           SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END
           FROM friend_requests WHERE status = 'accepted' AND (sender_id = ? OR recipient_id = ?)
         )
         LIMIT 3`,
        [viewerId, viewerId, viewerId, userId, userId, userId]
      )) as any[];
      // These are all people the viewer is already friends with (that's
      // what "mutual" means here), so a 'friends' audience always passes -
      // this only ever has an effect on the rare 'only_me' avatar.
      await stripPrivateAvatars(viewerId, mutuals);
      mutualPreview = mutuals;

      const countRow = await queryOne(
        `SELECT COUNT(*) AS cnt FROM users u
         WHERE u.id IN (
           SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END
           FROM friend_requests WHERE status = 'accepted' AND (sender_id = ? OR recipient_id = ?)
         )
         AND u.id IN (
           SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END
           FROM friend_requests WHERE status = 'accepted' AND (sender_id = ? OR recipient_id = ?)
         )`,
        [viewerId, viewerId, viewerId, userId, userId, userId]
      );
      mutualCount = countRow?.cnt || 0;
    }

    return NextResponse.json({
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      avatarUrl: user.avatar_url,
      friendStatus,
      isBlocked,
      isMessageBlocked,
      mutualCount,
      mutualPreview,
    });
  } catch (error) {
    console.error('Get user summary error:', error);
    return NextResponse.json({ error: 'Failed to fetch user summary' }, { status: 500 });
  }
}
