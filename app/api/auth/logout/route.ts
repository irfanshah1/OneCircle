import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookie,
  clearDeviceCookie,
  verifyToken,
  SESSION_COOKIE,
  DEVICE_COOKIE,
  hashDeviceSecret,
} from '@/lib/auth';
import { revokeSessionByDsh } from '@/lib/sessions';

export async function POST(request: NextRequest) {
  const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
  const deviceSecret = request.cookies.get(DEVICE_COOKIE)?.value;

  // Best-effort: mark this device's row in user_sessions as logged out so
  // it drops off "Where you're logged in" instead of lingering as if it
  // were still active.
  if (sessionToken && deviceSecret) {
    const decoded = verifyToken(sessionToken);
    if (decoded) {
      await revokeSessionByDsh(decoded.id, hashDeviceSecret(deviceSecret)).catch(() => {});
    }
  }

  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  clearDeviceCookie(response);
  return response;
}
