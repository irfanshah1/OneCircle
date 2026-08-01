import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader, DEVICE_COOKIE, hashDeviceSecret } from '@/lib/auth';
import { listSessions, revokeOtherSessions, describeDevice } from '@/lib/sessions';

// GET /api/auth/sessions — powers "Where you're logged in". Marks which
// row is the browser tab making the request (`isCurrent`) by re-hashing
// this request's oc_device cookie and matching it against each row's
// stored device_secret_hash, the same check middleware.ts does.
export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const deviceSecret = request.cookies.get(DEVICE_COOKIE)?.value;
    const currentDsh = deviceSecret ? hashDeviceSecret(deviceSecret) : null;

    const rows = await listSessions(decoded.id);
    const sessions = rows
      .filter((r) => !r.revoked_at)
      .map((r) => ({
        id: r.id,
        device: describeDevice(r.user_agent),
        ipAddress: r.ip_address,
        createdAt: r.created_at,
        lastSeenAt: r.last_seen_at,
        isCurrent: !!currentDsh && r.device_secret_hash === currentDsh,
      }));

    return NextResponse.json({ sessions });
  } catch (error: any) {
    console.error('List sessions error:', error);
    return NextResponse.json({ error: 'Failed to load sessions' }, { status: 500 });
  }
}

// DELETE /api/auth/sessions — "Log out of all other sessions". Never
// touches the caller's own device, only every other still-active one.
export async function DELETE(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const deviceSecret = request.cookies.get(DEVICE_COOKIE)?.value;
    if (!deviceSecret) {
      return NextResponse.json({ error: 'Could not verify your current device' }, { status: 400 });
    }

    await revokeOtherSessions(decoded.id, hashDeviceSecret(deviceSecret));
    return NextResponse.json({ message: 'Logged out of all other sessions' });
  } catch (error: any) {
    console.error('Revoke other sessions error:', error);
    return NextResponse.json({ error: 'Failed to log out other sessions' }, { status: 500 });
  }
}
