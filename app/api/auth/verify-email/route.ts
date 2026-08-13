import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { extractTokenFromHeader, verifyToken } from '@/lib/auth';
import { completeLogin } from '@/lib/loginSession';
import {
  createEmailVerification,
  recentRequestCount,
  verifyByCode,
  verifyByLinkToken,
  verifyLatestCodeForUser,
  MAX_REQUESTS_PER_HOUR,
} from '@/lib/emailVerifications';
import { sendMail } from '@/lib/mailer';
import { verifyEmailEmail } from '@/lib/emailTemplates';

const APP_URL = process.env.APP_URL || 'https://onecircle.dev';

const REASON_MESSAGES: Record<string, string> = {
  not_found: 'This verification link is invalid. Please request a new one.',
  expired: 'This code has expired. Please request a new one.',
  used: 'This has already been verified.',
  locked: 'Too many incorrect attempts. Please request a new code.',
  invalid_code: 'That code is incorrect.',
  invalid_token: 'This verification link is invalid. Please request a new one.',
};

interface FullUserRow {
  id: number;
  username: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  avatar_position_x: number;
  avatar_position_y: number;
  bio: string | null;
  is_verified: number | boolean;
  role: 'user' | 'moderator' | 'admin';
  email_verified_at: string | null;
}

function getSessionUserId(request: NextRequest): number | null {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  if (!token) return null;
  const decoded = verifyToken(token);
  return decoded?.id ?? null;
}

// Verifying either credential re-marks users.email_verified_at, but the
// session cookie's JWT snapshots `ev` at issue time (see DecodedToken in
// lib/auth.ts) and middleware.ts only trusts that snapshot, not the DB - so
// a successful verify here must reissue the cookie via completeLogin the
// same way a role change would, or the user gets bounced right back to
// /verify-email on their next page load despite being verified.
async function reissueSession(userId: number, request: NextRequest): Promise<NextResponse> {
  const user = (await queryOne(
    `SELECT id, username, email, display_name, avatar_url, avatar_position_x,
            avatar_position_y, bio, is_verified, role, email_verified_at
     FROM users WHERE id = ?`,
    [userId]
  )) as FullUserRow | null;
  if (!user) {
    return NextResponse.json({ error: 'Account not found' }, { status: 404 });
  }
  return completeLogin(user, request);
}

// POST: consume a verification credential.
//  - { id, token } - from the email's "Verify email" button, no session needed.
//  - { id, code }  - from the 6-digit form, requires the caller to be logged
//    in as the account the code belongs to (verifyByCode checks ownership).
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const id = (body.id ?? '').trim();
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const code = typeof body.code === 'string' ? body.code.trim() : '';

    if (!token && !code) {
      return NextResponse.json({ error: 'Missing verification code or token' }, { status: 400 });
    }
    // Link-token flow always needs an id (it comes straight from the
    // emailed URL). The typed-code flow doesn't: if the client has no rid
    // (e.g. this tab never had the email link opened in it), fall back to
    // resolving the newest open verification row for the logged-in user
    // server-side instead of making the client resend just to get one.
    if (token && !id) {
      return NextResponse.json({ error: 'Missing verification id' }, { status: 400 });
    }

    if (token) {
      const result = await verifyByLinkToken(id, token);
      if (!result.ok) {
        return NextResponse.json(
          { error: REASON_MESSAGES[result.reason] ?? 'Invalid verification link' },
          { status: 400 }
        );
      }
      return reissueSession(result.userId, request);
    }

    const userId = getSessionUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Please log in to verify your account' }, { status: 401 });
    }

    const result = id
      ? await verifyByCode(id, userId, code)
      : await verifyLatestCodeForUser(userId, code);
    if (!result.ok) {
      return NextResponse.json(
        { error: REASON_MESSAGES[result.reason] ?? 'Invalid code' },
        { status: 400 }
      );
    }
    return reissueSession(userId, request);
  } catch (error) {
    console.error('Verify-email error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}

// PUT: resend a fresh code/link to the logged-in (but not yet verified) user.
export async function PUT(request: NextRequest) {
  try {
    const userId = getSessionUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Please log in to resend a verification email' }, { status: 401 });
    }

    const user = (await queryOne(
      `SELECT id, email, display_name, email_verified_at FROM users WHERE id = ?`,
      [userId]
    )) as { id: number; email: string; display_name: string; email_verified_at: string | null } | null;
    if (!user) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }
    if (user.email_verified_at) {
      return NextResponse.json({ message: 'Your email is already verified' });
    }

    const count = await recentRequestCount(userId);
    if (count >= MAX_REQUESTS_PER_HOUR) {
      return NextResponse.json(
        { error: 'Too many verification emails requested. Please try again later.' },
        { status: 429 }
      );
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      null;

    const { id: verificationId, code, linkToken } = await createEmailVerification(userId, ip);
    const verifyUrl = `${APP_URL}/verify-email?rid=${verificationId}&token=${linkToken}`;

    const { subject, html, text } = verifyEmailEmail({
      displayName: user.display_name,
      email: user.email,
      code,
      verifyUrl,
    });

    try {
      await sendMail({ to: user.email, subject, html, text });
    } catch (mailErr: any) {
      console.error('Failed to send verification email:', mailErr?.message || mailErr);
      return NextResponse.json({ error: 'Could not send verification email. Please try again shortly.' }, { status: 502 });
    }

    return NextResponse.json({ message: 'Verification email sent', rid: verificationId });
  } catch (error) {
    console.error('Resend verify-email error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}