import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { verifyChatPin, trustDevice, getClientIp, getDeviceId } from '@/lib/chatSecurity';

export async function POST(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { pin } = body || {};
  if (!pin) return NextResponse.json({ error: 'PIN is required' }, { status: 400 });

  const deviceId = getDeviceId(request);
  if (!deviceId) {
    return NextResponse.json({ error: 'Missing device id' }, { status: 400 });
  }

  const result = await verifyChatPin(decoded.id, pin);
  if (!result.ok) {
    return NextResponse.json({ error: result.error, lockedUntil: result.lockedUntil || null }, { status: 401 });
  }

  await trustDevice(decoded.id, deviceId, getClientIp(request), request.headers.get('user-agent'));

  return NextResponse.json({ ok: true });
}
