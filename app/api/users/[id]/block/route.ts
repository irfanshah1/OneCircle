import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

async function resolveUserId(idOrUsername: string): Promise<number | null> {
  if (/^\d+$/.test(idOrUsername)) return parseInt(idOrUsername, 10);
  const row = await queryOne('SELECT id FROM users WHERE username = ?', [idOrUsername]);
  return row ? row.id : null;
}

// POST /api/users/:id/block -> block a user.
// body: { scope?: 'full' | 'message' }, default 'full' (block from Profile).
// 'message' (block from Messenger) only affects messaging/commenting -
// profile and posts stay visible. 'full' hides everything and also
// unfriends/unfollows/cancels pending requests, same as before.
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

    const body = await request.json().catch(() => ({}));
    const scope = body?.scope === 'message' ? 'message' : 'full';

    const targetId = await resolveUserId(params.id);
    if (!targetId) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    if (targetId === decoded.id) {
      return NextResponse.json({ error: "You can't block yourself" }, { status: 400 });
    }

    await query(
      `INSERT INTO blocks (blocker_id, blocked_id, scope) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE scope = VALUES(scope)`,
      [decoded.id, targetId, scope]
    );

    if (scope === 'full') {
      // A full (Profile) block severs any existing relationship in both
      // directions. A message-only (Messenger) block leaves friendship/
      // follows alone - it's scoped to chat, not the whole relationship.
      await query(
        `UPDATE friend_requests SET status = 'cancelled', updated_at = NOW()
         WHERE status IN ('pending','accepted')
           AND ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?))`,
        [decoded.id, targetId, targetId, decoded.id]
      ).catch(() => {});

      await query(
        `DELETE FROM follows WHERE (follower_id = ? AND followee_id = ?) OR (follower_id = ? AND followee_id = ?)`,
        [decoded.id, targetId, targetId, decoded.id]
      ).catch(() => {});
    }

    return NextResponse.json({ message: 'User blocked', blocked: true, scope });
  } catch (error) {
    console.error('Block user error:', error);
    return NextResponse.json({ error: 'Failed to block user' }, { status: 500 });
  }
}

// DELETE /api/users/:id/block -> unblock a user
export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const targetId = await resolveUserId(params.id);
    if (!targetId) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    await query('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?', [decoded.id, targetId]);

    return NextResponse.json({ message: 'User unblocked', blocked: false });
  } catch (error) {
    console.error('Unblock user error:', error);
    return NextResponse.json({ error: 'Failed to unblock user' }, { status: 500 });
  }
}
