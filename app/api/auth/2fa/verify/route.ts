import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { verifyTotp, generateBackupCodes } from '@/lib/twoFactor';

// Step 2: the person enters the 6-digit code their authenticator app is
// currently showing, proving they scanned the QR correctly. Only then do
// we actually turn 2FA on and hand out one-time backup codes.
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const code = (body.code ?? '').trim();
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json({ error: 'Enter the 6-digit code from your authenticator app' }, { status: 400 });
    }

    const user = await queryOne('SELECT id, two_factor_secret, two_factor_enabled FROM users WHERE id = ?', [decoded.id]);
    if (!user || !user.two_factor_secret) {
      return NextResponse.json({ error: 'Start two-factor setup first' }, { status: 400 });
    }
    if (user.two_factor_enabled) {
      return NextResponse.json({ error: 'Two-factor authentication is already enabled' }, { status: 400 });
    }

    if (!verifyTotp(user.two_factor_secret, code)) {
      return NextResponse.json({ error: 'That code is incorrect or has expired' }, { status: 400 });
    }

    const { plain, hashed } = await generateBackupCodes();

    await query(
      `UPDATE users
       SET two_factor_enabled = 1, two_factor_enabled_at = NOW(), two_factor_backup_codes = ?
       WHERE id = ?`,
      [JSON.stringify(hashed), user.id]
    );

    return NextResponse.json({ message: 'Two-factor authentication enabled', backupCodes: plain });
  } catch (error: any) {
    console.error('2FA verify error:', error);
    return NextResponse.json({ error: 'Failed to confirm two-factor authentication' }, { status: 500 });
  }
}
