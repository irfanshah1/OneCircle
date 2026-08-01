import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { generateSecret, otpauthUrl } from '@/lib/twoFactor';

// Step 1 of enabling 2FA: mint a new TOTP secret, store it unconfirmed
// (two_factor_enabled stays 0 until /2fa/verify succeeds), and hand back a
// scannable QR code plus the raw secret for manual entry.
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const user = await queryOne('SELECT id, email, two_factor_enabled FROM users WHERE id = ?', [decoded.id]);
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    if (user.two_factor_enabled) {
      return NextResponse.json({ error: 'Two-factor authentication is already enabled' }, { status: 400 });
    }

    const secret = generateSecret();
    await query('UPDATE users SET two_factor_secret = ?, two_factor_enabled = 0 WHERE id = ?', [secret, user.id]);

    const url = otpauthUrl(user.email, secret);
    const qrCodeDataUrl = await QRCode.toDataURL(url);

    return NextResponse.json({ secret, otpauthUrl: url, qrCodeDataUrl });
  } catch (error: any) {
    console.error('2FA setup error:', error);
    return NextResponse.json({ error: 'Failed to start two-factor setup' }, { status: 500 });
  }
}
