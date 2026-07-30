import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { hasChatPin, isDeviceTrusted, getClientIp, getDeviceId } from '@/lib/chatSecurity';

export async function GET(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const deviceId = getDeviceId(request);
  const ip = getClientIp(request);

  const [hasPin, deviceTrusted] = await Promise.all([
    hasChatPin(decoded.id),
    isDeviceTrusted(decoded.id, deviceId, ip),
  ]);

  return NextResponse.json({ hasPin, deviceTrusted });
}
