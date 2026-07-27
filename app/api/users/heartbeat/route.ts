import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

// POST /api/users/heartbeat
// Called periodically by useAuth() while the user has an open, visible tab.
// Bumps users.last_active_at to NOW() (the DB session is UTC — see
// lib/activeStatus.ts) so friends/profile views can show "Active now" /
// "Active Xm ago" in Asia/Dhaka time.
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    await query('UPDATE users SET last_active_at = NOW() WHERE id = ?', [decoded.id]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Heartbeat error:', error);
    return NextResponse.json({ error: 'Failed to record activity' }, { status: 500 });
  }
}
