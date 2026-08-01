import { NextRequest, NextResponse } from 'next/server';
import { comparePassword, getUserByIdentifier, generatePreAuthToken } from '@/lib/auth';
import { completeLogin } from '@/lib/loginSession';

export async function POST(request: NextRequest) {
  try {
    // Old site accepted username OR email in one "identifier" field.
    // We also accept a legacy { email, password } body for backward compatibility.
    const body = await request.json();
    const identifier = (body.identifier ?? body.email ?? '').trim();
    const password = body.password ?? '';

    if (!identifier || !password) {
      return NextResponse.json(
        { error: 'Username/email and password are required' },
        { status: 400 }
      );
    }

    const user = await getUserByIdentifier(identifier);

    if (!user || user.status !== 'active') {
      return NextResponse.json(
        { error: 'Incorrect username/email or password' },
        { status: 401 }
      );
    }

    let isValid = false;
    try {
      isValid = await comparePassword(password, user.password_hash);
    } catch (e) {
      console.error('Password comparison error:', e);
      return NextResponse.json({ error: 'Login failed' }, { status: 500 });
    }

    if (!isValid) {
      return NextResponse.json(
        { error: 'Incorrect username/email or password' },
        { status: 401 }
      );
    }

    // Password's correct, but if this account has 2FA turned on we stop
    // here: no session cookie yet, just a short-lived pre-auth token that
    // only /api/auth/login/verify-2fa will accept. The client shows the
    // "enter your code" step and calls that route to finish logging in.
    if (user.two_factor_enabled) {
      return NextResponse.json({
        requires2FA: true,
        preauthToken: generatePreAuthToken(user.id),
      });
    }

    return completeLogin(user, request);
  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Login failed' }, { status: 500 });
  }
}
