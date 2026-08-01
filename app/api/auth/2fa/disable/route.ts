import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { comparePassword, verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { verifyTotp, consumeBackupCode } from '@/lib/twoFactor';

// Turning 2FA off is deliberately as strict as turning it on: the current
// password AND a valid code (app or backup) are both required, so a
// hijacked-but-still-logged-in session alone can't silently disable it.
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const password = body.password ?? '';
    const code = (body.code ?? '').trim();

    if (!password || !code) {
      return NextResponse.json({ error: 'Your password and a verification code are required' }, { status: 400 });
    }

    const user = await queryOne(
      `SELECT id, password_hash, two_factor_secret, two_factor_enabled, two_factor_backup_codes
       FROM users WHERE id = ?`,
      [decoded.id]
    );
    if (!user || !user.two_factor_enabled) {
      return NextResponse.json({ error: 'Two-factor authentication is not enabled' }, { status: 400 });
    }

    const passwordOk = await comparePassword(password, user.password_hash);
    if (!passwordOk) {
      return NextResponse.json({ error: 'Incorrect password' }, { status: 400 });
    }

    const totpOk = /^\d{6}$/.test(code) && verifyTotp(user.two_factor_secret, code);
    const backup = totpOk ? { ok: false, remaining: [] } : await consumeBackupCode(user.two_factor_backup_codes, code);

    if (!totpOk && !backup.ok) {
      return NextResponse.json({ error: 'That code is incorrect' }, { status: 400 });
    }

    await query(
      `UPDATE users
       SET two_factor_enabled = 0, two_factor_secret = NULL, two_factor_backup_codes = NULL, two_factor_enabled_at = NULL
       WHERE id = ?`,
      [user.id]
    );

    return NextResponse.json({ message: 'Two-factor authentication turned off' });
  } catch (error: any) {
    console.error('2FA disable error:', error);
    return NextResponse.json({ error: 'Failed to disable two-factor authentication' }, { status: 500 });
  }
}
