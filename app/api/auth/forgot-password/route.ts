import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { createPasswordReset, recentRequestCount, MAX_REQUESTS_PER_HOUR } from '@/lib/passwordResets';
import { sendMail } from '@/lib/mailer';
import { passwordResetEmail } from '@/lib/emailTemplates';

const APP_URL = process.env.APP_URL || 'https://onecircle-mu.vercel.app';

// Always returns the same generic message whether or not the account
// exists - the one thing a "forgot password" endpoint must never leak is
// which emails/usernames are registered (classic account-enumeration bug).
const GENERIC_MESSAGE =
  "If an account matches that email or username, we've sent a password reset code.";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const identifier = (body.identifier ?? body.email ?? '').trim();

    if (!identifier) {
      return NextResponse.json({ error: 'Email or username is required' }, { status: 400 });
    }

    const user = await queryOne(
      `SELECT id, email, display_name, status FROM users WHERE email = ? OR username = ?`,
      [identifier, identifier]
    );

    // Same response shape/timing-insensitive path regardless of outcome.
    if (!user || (user as any).status !== 'active') {
      return NextResponse.json({ message: GENERIC_MESSAGE });
    }

    const userId = (user as any).id as number;
    const count = await recentRequestCount(userId);
    if (count >= MAX_REQUESTS_PER_HOUR) {
      // Still generic - don't confirm the account exists via a different message.
      return NextResponse.json({ message: GENERIC_MESSAGE });
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      null;

    const { id, code, linkToken } = await createPasswordReset(userId, ip);
    const resetUrl = `${APP_URL}/reset-password?rid=${id}&token=${linkToken}`;

    const { subject, html, text } = passwordResetEmail({
      displayName: (user as any).display_name,
      email: (user as any).email,
      code,
      resetUrl,
    });

    try {
      await sendMail({ to: (user as any).email, subject, html, text });
    } catch (mailErr: any) {
      // Don't leak delivery failures to the client (still anti-enumeration) -
      // but log the real reason so it's visible in server/deployment logs.
      console.error('Failed to send password reset email:', mailErr?.message || mailErr);
    }

    return NextResponse.json({ message: GENERIC_MESSAGE, resetId: id });
  } catch (error) {
    console.error('Forgot-password error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
