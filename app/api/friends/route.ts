import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const status = request.nextUrl.searchParams.get('status') || 'accepted';

    const friends = await query(
      `SELECT u.id, u.first_name, u.last_name, u.avatar_url, u.bio, f.status, f.created_at
       FROM friendships f
       JOIN users u ON (
         (f.user_id = ? AND f.friend_id = u.id) OR 
         (f.friend_id = ? AND f.user_id = u.id)
       )
       WHERE f.status = ?
       ORDER BY f.created_at DESC`,
      [decoded.id, decoded.id, status]
    );

    return NextResponse.json(friends);
  } catch (error) {
    console.error('Get friends error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch friends' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const { friendId } = await request.json();

    if (!friendId) {
      return NextResponse.json(
        { error: 'Friend ID is required' },
        { status: 400 }
      );
    }

    // Check if friendship already exists
    const existing = await query(
      `SELECT id, status FROM friendships 
       WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)`,
      [decoded.id, friendId, friendId, decoded.id]
    );

    if ((existing as any[]).length > 0) {
      const friendship = (existing as any[])[0];
      return NextResponse.json(
        { error: `Friendship already exists with status: ${friendship.status}` },
        { status: 400 }
      );
    }

    // Create friend request
    const result = await query(
      `INSERT INTO friendships (user_id, friend_id, status) 
       VALUES (?, ?, 'pending')`,
      [decoded.id, friendId]
    );

    return NextResponse.json(
      {
        message: 'Friend request sent',
        friendshipId: (result as any).insertId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Add friend error:', error);
    return NextResponse.json(
      { error: 'Failed to add friend' },
      { status: 500 }
    );
  }
}
