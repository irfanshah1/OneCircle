import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyPreAuthToken } from '@/lib/auth';
import { completeLogin } from '@/lib/loginSession';
import { verifyTotp, consumeBackupCode } from '@/lib/twoFactor';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const preauthToken = body.preauthToken ?? '';
    const code = (body.code ?? '').trim();

    if (!preauthToken || !code) {
      return NextResponse.json({ error: 'A verification code is required' }, { status: 400 });
    }

    const decoded = verifyPreAuthToken(preauthToken);
    if (!decoded) {
      return NextResponse.json({ error: 'Your session expired — please log in again' }, { status: 401 });
    }

    const user = await queryOne(
      `SELECT id, username, display_name, email, avatar_url, avatar_position_x, avatar_position_y,
              bio, is_verified, status, two_factor_secret, two_factor_backup_codes,
              role, email_verified_at
       FROM users WHERE id = ?`,
      [decoded.id]
    );
    if (!user || user.status !== 'active' || !user.two_factor_secret) {
      return NextResponse.json({ error: 'Two-factor authentication is not set up for this account' }, { status: 400 });
    }

    const isTotpMatch = /^\d{6}$/.test(code) && verifyTotp(user.two_factor_secret, code);

    if (isTotpMatch) {
      return completeLogin(user, request);
    }

    // Not a valid 6-digit TOTP code — try it as a one-time backup code instead.
    const { ok, remaining } = await consumeBackupCode(user.two_factor_backup_codes, code);
    if (ok) {
      await query('UPDATE users SET two_factor_backup_codes = ? WHERE id = ?', [
        JSON.stringify(remaining),
        user.id,
      ]);
      return completeLogin(user, request);
    }

    return NextResponse.json({ error: 'Invalid code. Please try again.' }, { status: 400 });
  } catch (error: any) {
    console.error('Verify-2FA error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
