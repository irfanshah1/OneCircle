import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { getMutualCountsMap } from '@/lib/friendSuggestions';
import { sendFriendRequest } from '@/lib/friendRequests';
import { filterLastActive } from '@/lib/activeStatusPrivacy';

// GET /api/friends?status=accepted|pending|sent
//   pending = incoming requests awaiting the caller's response
//   sent    = outgoing requests the caller sent, still awaiting the other side
export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const status = request.nextUrl.searchParams.get('status') || 'accepted';

    if (status === 'pending') {
      const incoming = (await query(
        `SELECT fr.id AS request_id, fr.created_at, u.id, u.username, u.display_name, u.avatar_url, u.bio,
                u.last_active_at
         FROM friend_requests fr
         JOIN users u ON u.id = fr.sender_id
         WHERE fr.recipient_id = ? AND fr.status = 'pending'
         ORDER BY fr.created_at DESC`,
        [decoded.id]
      )) as any[];
      const mutuals = await getMutualCountsMap(decoded.id, incoming.map((p) => p.id));
      for (const p of incoming) p.mutual_count = mutuals[p.id] || 0;
      // Incoming requesters aren't friends yet, so this will always null
      // out last_active_at (correct - active status is friends-only), but
      // running it through the same shared filter keeps this route
      // consistent with every other place last_active_at is returned.
      return NextResponse.json(await filterLastActive(decoded.id, incoming));
    }

    if (status === 'sent') {
      const outgoing = (await query(
        `SELECT fr.id AS request_id, fr.created_at, u.id, u.username, u.display_name, u.avatar_url, u.bio,
                u.last_active_at
         FROM friend_requests fr
         JOIN users u ON u.id = fr.recipient_id
         WHERE fr.sender_id = ? AND fr.status = 'pending'
         ORDER BY fr.created_at DESC`,
        [decoded.id]
      )) as any[];
      const mutuals = await getMutualCountsMap(decoded.id, outgoing.map((p) => p.id));
      for (const p of outgoing) p.mutual_count = mutuals[p.id] || 0;
      return NextResponse.json(await filterLastActive(decoded.id, outgoing));
    }

    const friends = (await query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, u.bio, u.last_active_at, fr.status, fr.created_at
       FROM friend_requests fr
       JOIN users u ON (
         (fr.sender_id = ? AND fr.recipient_id = u.id) OR
         (fr.recipient_id = ? AND fr.sender_id = u.id)
       )
       WHERE fr.status = 'accepted'
       ORDER BY fr.updated_at DESC`,
      [decoded.id, decoded.id]
    )) as any[];
    const mutuals = await getMutualCountsMap(decoded.id, friends.map((p) => p.id));
    for (const p of friends) p.mutual_count = mutuals[p.id] || 0;

    return NextResponse.json(await filterLastActive(decoded.id, friends));
  } catch (error) {
    console.error('Get friends error:', error);
    return NextResponse.json({ error: 'Failed to fetch friends' }, { status: 500 });
  }
}

// POST /api/friends { friendId } -> send a friend request. Thin wrapper
// around the same sendFriendRequest() used by
// /api/users/:id/friend-request - this used to have its own separate
// (and subtly different - no block check, no notification, plain INSERT
// that threw on a re-send after cancel/decline) implementation, which is
// exactly what caused the sidebar's "Add Friend" button and the profile
// page's to behave inconsistently. Do not re-duplicate that logic here.
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const { friendId } = await request.json();
    if (!friendId) return NextResponse.json({ error: 'Friend ID is required' }, { status: 400 });

    const result = await sendFriendRequest(decoded.id, friendId);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(
      { message: 'Friend request sent', requestId: result.requestId, status: result.status },
      { status: 201 }
    );
  } catch (error) {
    console.error('Add friend error:', error);
    return NextResponse.json({ error: 'Failed to add friend' }, { status: 500 });
  }
}
