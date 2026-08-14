import { NextRequest, NextResponse } from 'next/server';
import {
  createUser,
  generateToken,
  getUserByEmailOrUsername,
  setSessionCookie,
  setDeviceCookie,
  generateDeviceSecret,
  hashDeviceSecret,
} from '@/lib/auth';
import { query } from '@/lib/db';
import { createEmailVerification } from '@/lib/emailVerifications';
import { sendMail } from '@/lib/mailer';
import { verifyEmailEmail } from '@/lib/emailTemplates';
import {
  isDisposableEmail,
  isAllowedEmailProvider,
  ALLOWED_EMAIL_PROVIDERS_LABEL,
  checkSuspiciousName,
} from '@/lib/signupChecks';
import { checkNameWithAI } from '@/lib/aiNameCheck';
import { checkPasswordStrength } from '@/lib/passwordPolicy';

const APP_URL = process.env.APP_URL || 'https://onecircle-mu.vercel.app';

const USERNAME_RE = /^[a-zA-Z0-9._]{3,30}$/;
const GENDER_VALUES = ['female', 'male', 'custom', 'prefer_not_to_say'];

export async function POST(request: NextRequest) {
  try {
    const { username, displayName, email, password, confirmPassword, birthday, gender } =
      await request.json();

    if (!username || !displayName || !email || !password) {
      return NextResponse.json(
        { error: 'All fields are required' },
        { status: 400 }
      );
    }

    if (!USERNAME_RE.test(username)) {
      return NextResponse.json(
        {
          error:
            'Username must be 3-30 characters and contain only letters, numbers, dots, or underscores',
        },
        { status: 400 }
      );
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return NextResponse.json(
        { error: 'Passwords do not match' },
        { status: 400 }
      );
    }

    // Hard password guideline: length + all character classes + not a
    // known-weak password + doesn't just embed the username/email. See
    // lib/passwordPolicy.ts for the full rule set (also drives the live
    // strength meter on the signup form, which nudges people toward this
    // before they ever hit submit).
    const strength = checkPasswordStrength(password, { username, email });
    if (!strength.valid) {
      return NextResponse.json({ error: strength.error || 'Password does not meet the requirements' }, { status: 400 });
    }

    // Email provider allow-list is the primary anti-abuse gate: signup is
    // restricted to well-known, legitimate consumer mail providers rather
    // than trying to keep a disposable-domain blocklist current. This
    // rejects temp-mail *and* obscure/self-hosted domains in one check.
    if (!isAllowedEmailProvider(email)) {
      return NextResponse.json(
        {
          error: `Please sign up with an email from a supported provider: ${ALLOWED_EMAIL_PROVIDERS_LABEL}.`,
        },
        { status: 400 }
      );
    }

    // Belt-and-suspenders: also run the disposable-domain blocklist. This
    // is redundant against the allow-list above for known providers, but
    // gives a clearer, more specific error message when it fires, and
    // stays useful as an extra layer if the allow-list is ever loosened.
    if (isDisposableEmail(email)) {
      return NextResponse.json(
        { error: 'Please use a permanent email address - temporary/disposable email providers are not allowed' },
        { status: 400 }
      );
    }

    // Best-effort abuse heuristics: keyboard-mash "garbage" names
    // (hhsss aaakk) and exact-or-fuzzy impersonation of a well-known
    // public figure. See lib/signupChecks.ts for what this does and
    // doesn't catch - it's one signal among several, not a guarantee.
    let nameCheck = checkSuspiciousName(displayName);

    // For the ambiguous middle ground the rule-based check doesn't
    // confidently resolve (unusual real names it might be misreading, or
    // gibberish/impersonation patterns it doesn't have a rule for),
    // consult a small/fast Claude model as a second opinion. This is
    // best-effort and fails open: no API key, a network hiccup, or a
    // bad response just means we fall back to the rule-based verdict
    // above, so it can never block someone from signing up on its own.
    if (!nameCheck.suspicious || nameCheck.confidence < 0.85) {
      const aiVerdict = await checkNameWithAI(displayName);
      if (aiVerdict?.suspicious) {
        nameCheck = { suspicious: true, reason: aiVerdict.reason, confidence: 0.6 };
      }
    }

    if (nameCheck.suspicious) {
      const message =
        nameCheck.reason === 'impersonation'
          ? "That name matches a well-known public figure. If it's genuinely your legal name, please contact support to verify your account."
          : 'Please enter your real first and last name rather than random characters.';
      return NextResponse.json({ error: message }, { status: 400 });
    }

    // Optional, Facebook-style onboarding fields — both live in
    // user_profile_details, not on users itself.
    const cleanBirthday = birthday && /^\d{4}-\d{2}-\d{2}$/.test(birthday) ? birthday : null;
    const cleanGender = GENDER_VALUES.includes(gender) ? gender : null;

    const existing = await getUserByEmailOrUsername(email, username);
    if (existing) {
      return NextResponse.json(
        { error: 'Email or username already registered' },
        { status: 400 }
      );
    }

    const userId = await createUser({ username, displayName, email, password });

    if (cleanBirthday || cleanGender) {
      await query(
        `INSERT INTO user_profile_details (user_id, birthday, gender)
         VALUES (?, ?, ?)`,
        [userId, cleanBirthday, cleanGender]
      );
    }

    // Mandatory signup email verification: the account exists and can log
    // in right away (matches the old flow), but users.email_verified_at
    // stays NULL until they confirm - the `ev: false` claim below is what
    // sends them to /verify-email instead of the feed until they do.
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      null;
    try {
      const { id: verificationId, code, linkToken } = await createEmailVerification(userId, ip);
      const verifyUrl = `${APP_URL}/verify-email?rid=${verificationId}&token=${linkToken}`;
      const { subject, html, text } = verifyEmailEmail({
        displayName,
        email,
        code,
        verifyUrl,
      });
      await sendMail({ to: email, subject, html, text });
    } catch (mailErr: any) {
      // Don't fail registration over a flaky SMTP send - the user can
      // always hit "resend" from /verify-email. Log so it's visible.
      console.error('Failed to send verification email:', mailErr?.message || mailErr);
    }

    const deviceSecret = generateDeviceSecret();
    const token = generateToken(userId, email, username, hashDeviceSecret(deviceSecret), 'user', false);

    const response = NextResponse.json(
      {
        message: 'Registration successful',
        user: {
          id: userId,
          username,
          displayName,
          email,
          avatarUrl: null,
          avatarPositionX: 50,
          avatarPositionY: 50,
          bio: null,
          isVerified: false,
          emailVerified: false,
          role: 'user',
        },
      },
      { status: 201 }
    );
    setSessionCookie(response, token);
    setDeviceCookie(response, deviceSecret);
    return response;
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json(
      { error: 'Registration failed' },
      { status: 500 }
    );
  }
}