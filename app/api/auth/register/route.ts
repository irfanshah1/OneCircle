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

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters' },
        { status: 400 }
      );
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

    const deviceSecret = generateDeviceSecret();
    const token = generateToken(userId, email, username, hashDeviceSecret(deviceSecret));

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