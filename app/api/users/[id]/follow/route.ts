import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

async function resolveUserId(idOrUsername: string): Promise<number | null> {
  if (/^\d+$/.test(idOrUsername)) return parseInt(idOrUsername, 10);
  const row = await queryOne('SELECT id FROM users WHERE username = ?', [idOrUsername]);
  return row ? row.id : null;
}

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
      return NextResponse.json({ error: "You can't follow yourself" }, { status: 400 });
    }

    const existing = await queryOne(
      'SELECT 1 AS x FROM follows WHERE follower_id = ? AND followee_id = ?',
      [decoded.id, targetId]
    );

    if (existing) {
      await query('DELETE FROM follows WHERE follower_id = ? AND followee_id = ?', [
        decoded.id,
        targetId,
      ]);
      return NextResponse.json({ following: false });
    }

    await query('INSERT INTO follows (follower_id, followee_id) VALUES (?, ?)', [
      decoded.id,
      targetId,
    ]);
    await query(
      `INSERT INTO notifications (recipient_id, actor_id, type, created_at) VALUES (?, ?, 'follow', NOW())`,
      [targetId, decoded.id]
    ).catch(() => {
      // Notifications schema may differ; following itself should not fail because of this.
    });

    return NextResponse.json({ following: true });
  } catch (error) {
    console.error('Follow toggle error:', error);
    return NextResponse.json({ error: 'Failed to update follow state' }, { status: 500 });
  }
}
