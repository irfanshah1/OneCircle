import { NextRequest, NextResponse } from 'next/server';
import { createUser, generateToken, getUserByEmailOrUsername } from '@/lib/auth';

const USERNAME_RE = /^[a-zA-Z0-9._]{3,30}$/;

export async function POST(request: NextRequest) {
  try {
    const { username, displayName, email, password, confirmPassword } =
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

    const existing = await getUserByEmailOrUsername(email, username);
    if (existing) {
      return NextResponse.json(
        { error: 'Email or username already registered' },
        { status: 400 }
      );
    }

    const userId = await createUser({ username, displayName, email, password });
    const token = generateToken(userId, email, username);

    return NextResponse.json(
      {
        message: 'Registration successful',
        token,
        user: {
          id: userId,
          username,
          displayName,
          email,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json(
      { error: 'Registration failed' },
      { status: 500 }
    );
  }
}
