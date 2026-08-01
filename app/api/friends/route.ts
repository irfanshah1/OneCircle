import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { getMutualCountsMap } from '@/lib/friendSuggestions';

// GET /api/friends?status=accepted|pending  (pending = incoming requests awaiting the caller)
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
      return NextResponse.json(incoming);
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

    return NextResponse.json(friends);
  } catch (error) {
    console.error('Get friends error:', error);
    return NextResponse.json({ error: 'Failed to fetch friends' }, { status: 500 });
  }
}

// POST /api/friends { friendId } -> send a friend request (mirrors /api/users/:id/friend-request)
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const { friendId } = await request.json();
    if (!friendId) return NextResponse.json({ error: 'Friend ID is required' }, { status: 400 });
    if (friendId === decoded.id) {
      return NextResponse.json({ error: "You can't friend yourself" }, { status: 400 });
    }

    const existing = (await query(
      `SELECT id, status FROM friend_requests
       WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
       ORDER BY id DESC LIMIT 1`,
      [decoded.id, friendId, friendId, decoded.id]
    )) as any[];

    if (existing.length > 0 && ['pending', 'accepted'].includes(existing[0].status)) {
      return NextResponse.json(
        { error: `Friend request already exists (${existing[0].status})` },
        { status: 400 }
      );
    }

    const result = await query(
      `INSERT INTO friend_requests (sender_id, recipient_id, status) VALUES (?, ?, 'pending')`,
      [decoded.id, friendId]
    );

    return NextResponse.json(
      { message: 'Friend request sent', requestId: (result as any).insertId },
      { status: 201 }
    );
  } catch (error) {
    console.error('Add friend error:', error);
    return NextResponse.json({ error: 'Failed to add friend' }, { status: 500 });
  }
}
