import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader, DEVICE_COOKIE, hashDeviceSecret } from '@/lib/auth';
import { touchSession } from '@/lib/sessions';

// POST /api/users/heartbeat
// Called periodically by useAuth() while the user has an open, visible tab.
// Bumps users.last_active_at to NOW() (the DB session is UTC — see
// lib/activeStatus.ts) so friends/profile views can show "Active now" /
// "Active Xm ago" in Asia/Dhaka time. Also bumps the matching row in
// user_sessions so "Where you're logged in" shows a real last-active time
// per device, not just per account.
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    await query('UPDATE users SET last_active_at = NOW() WHERE id = ?', [decoded.id]);

    const deviceSecret = request.cookies.get(DEVICE_COOKIE)?.value;
    if (deviceSecret) {
      await touchSession(decoded.id, hashDeviceSecret(deviceSecret)).catch(() => {});
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Heartbeat error:', error);
    return NextResponse.json({ error: 'Failed to record activity' }, { status: 500 });
  }
}
