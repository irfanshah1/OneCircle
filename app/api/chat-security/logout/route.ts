import { NextRequest, NextResponse } from 'next/server';
import { extractTokenFromHeader, verifyToken } from '@/lib/auth';
import { getDeviceId, revokeDeviceTrust } from '@/lib/chatSecurity';

// Called by useAuth's logout() right before it clears the local session.
// This revokes chat-PIN trust for the current (user, device) pair so the
// next login on this browser is treated as untrusted and asks for the PIN
// again - mirroring what clearing Facebook's own session cookies does.
export async function POST(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  // No valid token means there's nothing to revoke (already signed out) -
  // still respond 200 so the client's fire-and-forget call doesn't error.
  if (!decoded) return NextResponse.json({ ok: true });

  const deviceId = getDeviceId(request);
  if (deviceId) await revokeDeviceTrust(decoded.id, deviceId);

  return NextResponse.json({ ok: true });
}