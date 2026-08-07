import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { resolveUserId, sendFriendRequest } from '@/lib/friendRequests';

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

    const result = await sendFriendRequest(decoded.id, targetId);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(
      { message: 'Friend request sent', requestId: result.requestId, status: result.status },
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
