import { NextRequest, NextResponse } from 'next/server';
import {
  verifyToken,
  extractTokenFromHeader,
  DEVICE_COOKIE,
  hashDeviceSecret,
  clearSessionCookie,
  clearDeviceCookie,
} from '@/lib/auth';
import { getSession, revokeSession } from '@/lib/sessions';

// DELETE /api/auth/sessions/:id — log out one specific device, the same
// as clicking "Log out" next to a row in Facebook's Where You're Logged
// In list. If it happens to be the device making this very request, we
// also clear its cookies so the tab is logged out immediately.
export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const sessionId = parseInt(params.id, 10);
    if (!sessionId) return NextResponse.json({ error: 'Invalid session id' }, { status: 400 });

    const session = await getSession(decoded.id, sessionId);
    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

    await revokeSession(decoded.id, sessionId);

    const deviceSecret = request.cookies.get(DEVICE_COOKIE)?.value;
    const isCurrentDevice = !!deviceSecret && hashDeviceSecret(deviceSecret) === session.device_secret_hash;

    const response = NextResponse.json({ message: 'Logged out of that device', wasCurrentDevice: isCurrentDevice });
    if (isCurrentDevice) {
      clearSessionCookie(response);
      clearDeviceCookie(response);
    }
    return response;
  } catch (error: any) {
    console.error('Revoke session error:', error);
    return NextResponse.json({ error: 'Failed to log out that device' }, { status: 500 });
  }
}
