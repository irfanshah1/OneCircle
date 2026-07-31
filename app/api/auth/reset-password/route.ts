import { NextRequest, NextResponse } from 'next/server';
import { hashPassword } from '@/lib/auth';
import { getResetById, consumeAndSetPassword } from '@/lib/passwordResets';

const REASON_MESSAGES: Record<string, string> = {
  not_found: 'This reset request is invalid. Please start over.',
  expired: 'This reset request has expired. Please start over.',
  used: 'This reset request has already been used.',
  locked: 'This reset request is locked. Please request a new one.',
  not_verified: 'Please verify your code or reset link first.',
};

function isPasswordStrongEnough(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) {
    return 'Password must include both uppercase and lowercase letters';
  }
  if (!/[0-9]/.test(password)) return 'Password must include at least one number';
  return null;
}

// The last step: rid must already have verified_at set, from either
// /api/auth/verify-reset-code or /api/auth/verify-reset-link. This route
// never re-checks the code/token itself - that already happened, and
// re-accepting either here would just reopen the same brute-force surface
// those endpoints guard against.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rid = (body.rid ?? '').trim();
    const newPassword = body.newPassword ?? '';

    if (!rid || !newPassword) {
      return NextResponse.json({ error: 'Reset id and new password are required' }, { status: 400 });
    }

    const strengthError = isPasswordStrongEnough(newPassword);
    if (strengthError) {
      return NextResponse.json({ error: strengthError }, { status: 400 });
    }

    const reset = await getResetById(rid);
    if (!reset) {
      return NextResponse.json({ error: REASON_MESSAGES.not_found }, { status: 400 });
    }

    const passwordHash = await hashPassword(newPassword);
    const result = await consumeAndSetPassword(rid, reset.user_id, passwordHash);

    if (!result.ok) {
      return NextResponse.json(
        { error: REASON_MESSAGES[result.reason] ?? 'Could not reset password' },
        { status: 400 }
      );
    }

    return NextResponse.json({ message: 'Password reset successfully' });
  } catch (error) {
    console.error('Reset-password error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
