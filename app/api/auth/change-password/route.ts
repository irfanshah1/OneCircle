import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { comparePassword, hashPassword, verifyToken, extractTokenFromHeader } from '@/lib/auth';

function isPasswordStrongEnough(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) {
    return 'Password must include both uppercase and lowercase letters';
  }
  if (!/[0-9]/.test(password)) return 'Password must include at least one number';
  return null;
}

// Authenticated in-app password change: unlike /api/auth/reset-password
// (which is reached via the "forgot password" email flow and never sees
// the old password), this route requires the caller to already be logged
// in AND prove they know the current password before a new one is set.
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const body = await request.json();
    const currentPassword = body.currentPassword ?? '';
    const newPassword = body.newPassword ?? '';

    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: 'Current and new password are required' }, { status: 400 });
    }

    const strengthError = isPasswordStrongEnough(newPassword);
    if (strengthError) {
      return NextResponse.json({ error: strengthError }, { status: 400 });
    }

    const user = await queryOne('SELECT id, password_hash FROM users WHERE id = ?', [decoded.id]);
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const matches = await comparePassword(currentPassword, user.password_hash);
    if (!matches) {
      return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });
    }

    if (currentPassword === newPassword) {
      return NextResponse.json({ error: 'New password must be different from the current password' }, { status: 400 });
    }

    const newHash = await hashPassword(newPassword);
    await query('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [newHash, decoded.id]);

    return NextResponse.json({ message: 'Password changed successfully' });
  } catch (error: any) {
    console.error('Change-password error:', error);
    return NextResponse.json({ error: 'Something went wrong', detail: error?.message }, { status: 500 });
  }
}
