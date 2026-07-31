import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  comparePassword,
  generateToken,
  getUserByIdentifier,
  setSessionCookie,
  setDeviceCookie,
  generateDeviceSecret,
  hashDeviceSecret,
} from '@/lib/auth';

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

    await query(
      'UPDATE users SET last_login_at = NOW(), last_active_at = NOW() WHERE id = ?',
      [user.id]
    );

    const deviceSecret = generateDeviceSecret();
    const token = generateToken(user.id, user.email, user.username, hashDeviceSecret(deviceSecret));

    const response = NextResponse.json({
      message: 'Login successful',
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        email: user.email,
        avatarUrl: user.avatar_url,
        avatarPositionX: user.avatar_position_x,
        avatarPositionY: user.avatar_position_y,
        bio: user.bio,
        isVerified: !!user.is_verified,
      },
    });
    // httpOnly - unreadable by client JS, unlike the old response.token /
    // localStorage approach, so an XSS bug can't just read this out.
    setSessionCookie(response, token);
    // Separate cookie, only its hash is inside the JWT above - stealing
    // just oc_session isn't enough to log in elsewhere (see lib/auth.ts).
    setDeviceCookie(response, deviceSecret);
    return response;
  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Login failed' }, { status: 500 });
  }
}