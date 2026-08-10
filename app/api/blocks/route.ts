import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

// GET /api/blocks -> list of users the caller has blocked
export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    // scope is returned so the Settings > Blocked users list can split
    // these into "OneCircle" (full) vs "OneChat" (message) categories -
    // the client used to have no way to tell them apart.
    const blocked = await query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, b.scope, b.created_at AS blocked_at
       FROM blocks b
       JOIN users u ON u.id = b.blocked_id
       WHERE b.blocker_id = ?
       ORDER BY b.created_at DESC`,
      [decoded.id]
    );

    return NextResponse.json(blocked);
  } catch (error) {
    console.error('Get blocks error:', error);
    return NextResponse.json({ error: 'Failed to fetch blocked users' }, { status: 500 });
  }
}
