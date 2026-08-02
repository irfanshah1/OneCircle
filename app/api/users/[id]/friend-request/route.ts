import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { isFullyBlocked } from '@/lib/privacy';

async function resolveUserId(idOrUsername: string): Promise<number | null> {
  if (/^\d+$/.test(idOrUsername)) return parseInt(idOrUsername, 10);
  const row = await queryOne('SELECT id FROM users WHERE username = ?', [idOrUsername]);
  return row ? row.id : null;
}

// POST /api/users/:id/friend-request  -> send a friend request to :id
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

    const targetId = await resolveUserId(params.id);
    if (!targetId) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    if (targetId === decoded.id) {
      return NextResponse.json({ error: "You can't friend yourself" }, { status: 400 });
    }

    // Blocking already cancels any existing friend_requests row (see
    // /api/users/[id]/block), but nothing stopped either side from simply
    // sending a brand-new request right afterward - the block was never
    // actually checked here.
    if (await isFullyBlocked(decoded.id, targetId)) {
      return NextResponse.json({ error: 'Unable to send friend request' }, { status: 403 });
    }

    const existing = await queryOne(
      `SELECT id, status FROM friend_requests
       WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
       ORDER BY id DESC LIMIT 1`,
      [decoded.id, targetId, targetId, decoded.id]
    );

    if (existing && (existing.status === 'pending' || existing.status === 'accepted')) {
      return NextResponse.json(
        { error: `A friend request already exists (${existing.status})` },
        { status: 400 }
      );
    }

    // Re-send after a decline/cancel. The table has a UNIQUE KEY on
    // (sender_id, recipient_id), so a plain INSERT fails with a duplicate-key
    // error if this exact sender/recipient pair already has a row (even one
    // that's cancelled/declined). Use UPSERT to revive that row instead.
    const result = await query(
      `INSERT INTO friend_requests (sender_id, recipient_id, status)
       VALUES (?, ?, 'pending')
       ON DUPLICATE KEY UPDATE status = 'pending', updated_at = NOW()`,
      [decoded.id, targetId]
    );

    await query(
      `INSERT INTO notifications (recipient_id, actor_id, type, created_at) VALUES (?, ?, 'friend_request', NOW())`,
      [targetId, decoded.id]
    ).catch(() => {});

    // With ON DUPLICATE KEY UPDATE, mysql2 only returns a non-zero insertId
    // when a brand-new row was created; when the existing (cancelled/declined)
    // row was revived instead, fall back to its known id.
    const requestId = (result as any).insertId || existing?.id;

    return NextResponse.json(
      { message: 'Friend request sent', requestId, status: 'pending' },
      { status: 201 }
    );
  } catch (error) {
    console.error('Send friend request error:', error);
    return NextResponse.json({ error: 'Failed to send friend request' }, { status: 500 });
  }
}

// DELETE /api/users/:id/friend-request -> cancel an outgoing pending request, or unfriend if accepted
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

    const existing = await queryOne(
      `SELECT id, status FROM friend_requests
       WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
       ORDER BY id DESC LIMIT 1`,
      [decoded.id, targetId, targetId, decoded.id]
    );

    if (!existing) {
      return NextResponse.json({ message: 'Nothing to remove' });
    }

    const newStatus = existing.status === 'accepted' ? 'cancelled' : 'cancelled';
    await query(`UPDATE friend_requests SET status = ?, updated_at = NOW() WHERE id = ?`, [
      newStatus,
      existing.id,
    ]);

    return NextResponse.json({ message: 'Removed', status: newStatus });
  } catch (error) {
    console.error('Remove friend request error:', error);
    return NextResponse.json({ error: 'Failed to remove friend request' }, { status: 500 });
  }
}
