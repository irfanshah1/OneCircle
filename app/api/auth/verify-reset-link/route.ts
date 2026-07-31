import { NextRequest, NextResponse } from 'next/server';
import { verifyLinkToken } from '@/lib/passwordResets';

const REASON_MESSAGES: Record<string, string> = {
  not_found: 'This reset link is invalid. Please request a new one.',
  expired: 'This reset link has expired. Please request a new one.',
  used: 'This reset link has already been used.',
  locked: 'This reset link is temporarily locked. Please request a new one.',
  invalid_token: 'This reset link is invalid. Please request a new one.',
};

// Called by the reset-password page on load (rid + token come from the
// email's "Change password" URL) to check the link before showing the
// new-password form - never let a user type a new password only to find
// out afterward the link had expired.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rid = (body.rid ?? '').trim();
    const token = (body.token ?? '').trim();

    if (!rid || !token) {
      return NextResponse.json({ error: 'Missing reset id or token' }, { status: 400 });
    }

    const result = await verifyLinkToken(rid, token);
    if (!result.ok) {
      return NextResponse.json(
        { error: REASON_MESSAGES[result.reason] ?? 'Invalid link' },
        { status: 400 }
      );
    }

    return NextResponse.json({ message: 'Link verified' });
  } catch (error) {
    console.error('Verify-reset-link error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
