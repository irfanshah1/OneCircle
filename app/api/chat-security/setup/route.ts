import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { hasChatPin, setChatPin, verifyChatPin, trustDevice, getClientIp, getDeviceId } from '@/lib/chatSecurity';

const PIN_RE = /^\d{6}$/;

export async function POST(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { pin, confirmPin, currentPin } = body || {};

  if (!PIN_RE.test(pin || '')) {
    return NextResponse.json({ error: 'PIN must be exactly 6 digits' }, { status: 400 });
  }
  if (pin !== confirmPin) {
    return NextResponse.json({ error: 'PINs do not match' }, { status: 400 });
  }

  const alreadySet = await hasChatPin(decoded.id);
  if (alreadySet) {
    if (!currentPin) {
      return NextResponse.json({ error: 'Current PIN is required to change it' }, { status: 400 });
    }
    const check = await verifyChatPin(decoded.id, currentPin);
    if (!check.ok) {
      return NextResponse.json({ error: check.error || 'Incorrect current PIN' }, { status: 401 });
    }
  }

  await setChatPin(decoded.id, pin);

  // Setting/changing the PIN on this device counts as verifying it here.
  const deviceId = getDeviceId(request);
  if (deviceId) {
    await trustDevice(decoded.id, deviceId, getClientIp(request), request.headers.get('user-agent'));
  }

  return NextResponse.json({ ok: true, wasChange: alreadySet });
}
