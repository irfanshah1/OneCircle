import { NextRequest, NextResponse } from 'next/server';
import { query } from './db';
import {
  generateToken,
  setSessionCookie,
  setDeviceCookie,
  generateDeviceSecret,
  hashDeviceSecret,
} from './auth';
import { createSession } from './sessions';

interface LoginUser {
  id: number;
  username: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  avatar_position_x: number;
  avatar_position_y: number;
  bio: string | null;
  is_verified: number | boolean;
  role?: 'user' | 'moderator' | 'admin';
  email_verified_at?: string | null;
}

// Used by both the plain-password login route and the 2FA-verify route so
// "record last_login_at, mint the session/device cookies, add a row to
// user_sessions" only exists in one place.
export async function completeLogin(user: LoginUser, request: NextRequest): Promise<NextResponse> {
  await query('UPDATE users SET last_login_at = NOW(), last_active_at = NOW() WHERE id = ?', [user.id]);

  const deviceSecret = generateDeviceSecret();
  const deviceSecretHash = hashDeviceSecret(deviceSecret);
  const role = user.role || 'user';
  const emailVerified = !!user.email_verified_at;
  const token = generateToken(user.id, user.email, user.username, deviceSecretHash, role, emailVerified);

  const userAgent = request.headers.get('user-agent');
  const ipAddress =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    null;
  await createSession(user.id, deviceSecretHash, userAgent, ipAddress);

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
      emailVerified,
      role,
    },
  });
  setSessionCookie(response, token);
  setDeviceCookie(response, deviceSecret);
  return response;
}
