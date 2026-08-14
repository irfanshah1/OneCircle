import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

// PATCH /api/friend-requests/:id  { action: 'accept' | 'decline' }
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const requestId = parseInt(params.id, 10);
    const { action } = await request.json();
    if (!['accept', 'decline'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const fr = await queryOne('SELECT * FROM friend_requests WHERE id = ?', [requestId]);
    if (!fr) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    if (fr.recipient_id !== decoded.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (fr.status !== 'pending') {
      return NextResponse.json({ error: 'Request already resolved' }, { status: 400 });
    }

    const newStatus = action === 'accept' ? 'accepted' : 'declined';
    await query('UPDATE friend_requests SET status = ?, updated_at = NOW() WHERE id = ?', [
      newStatus,
      requestId,
    ]);

    if (action === 'accept') {
      await query(
        `INSERT INTO notifications (recipient_id, actor_id, type, created_at) VALUES (?, ?, 'friend_accept', NOW())`,
        [fr.sender_id, decoded.id]
      ).catch(() => {});
    }

    return NextResponse.json({ message: `Request ${newStatus}`, status: newStatus });
  } catch (error) {
    console.error('Resolve friend request error:', error);
    return NextResponse.json({ error: 'Failed to update friend request' }, { status: 500 });
  }
}

// DELETE /api/friend-requests/:id - cancel a request YOU sent, while it's
// still pending. This is the "Cancel" action on the Friends > Requests >
// Sent tab - distinct from PATCH decline, which is the recipient's call.
// Uses the 'cancelled' status (see friend_requests.status enum) rather
// than deleting the row, so the unique (sender_id, recipient_id) key still
// lets sendFriendRequest() upsert a fresh 'pending' row if they re-send.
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

    const requestId = parseInt(params.id, 10);
    const fr = await queryOne('SELECT * FROM friend_requests WHERE id = ?', [requestId]);
    if (!fr) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    if (fr.sender_id !== decoded.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (fr.status !== 'pending') {
      return NextResponse.json({ error: 'Request already resolved' }, { status: 400 });
    }

    await query("UPDATE friend_requests SET status = 'cancelled', updated_at = NOW() WHERE id = ?", [
      requestId,
    ]);

    return NextResponse.json({ message: 'Request cancelled', status: 'cancelled' });
  } catch (error) {
    console.error('Cancel friend request error:', error);
    return NextResponse.json({ error: 'Failed to cancel friend request' }, { status: 500 });
  }
}
