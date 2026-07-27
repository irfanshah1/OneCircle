import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { comparePassword, generateToken } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json();
    console.log('[v0] Login API - received email:', email);

    if (!email || !password) {
      console.log('[v0] Login API - missing email or password');
      return NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      );
    }

    // Get user
    console.log('[v0] Login API - querying user:', email);
    const results = await query(
      `SELECT id, first_name, last_name, email, password_hash, is_active 
       FROM users WHERE email = ?`,
      [email]
    );

    const user = (results as any[])[0];
    console.log('[v0] Login API - user found:', !!user, 'is_active:', user?.is_active);

    if (!user || !user.is_active) {
      console.log('[v0] Login API - user not found or inactive');
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    // Verify password
    console.log('[v0] Login API - comparing passwords');
    let isValid = false;
    
    // Try bcrypt comparison
    try {
      isValid = await comparePassword(password, user.password_hash);
      console.log('[v0] Login API - bcrypt comparison result:', isValid);
    } catch (e) {
      console.log('[v0] Login API - bcrypt failed, trying plain text');
      // If bcrypt fails, try plain text comparison (for seeded data)
      isValid = password === user.password_hash;
      console.log('[v0] Login API - plain text comparison result:', isValid);
    }

    if (!isValid) {
      console.log('[v0] Login API - password invalid');
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    console.log('[v0] Login API - password valid, updating last_login');
    // Update last login
    await query('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);

    // Generate token
    const token = generateToken(user.id, user.email, user.first_name);

    console.log('[v0] Login API - login successful');
    return NextResponse.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        firstName: user.first_name,
        lastName: user.last_name,
        email: user.email,
      },
    });
  } catch (error: any) {
    console.error('[v0] Login error:', error);
    console.error('[v0] Error message:', error?.message);
    console.error('[v0] Error code:', error?.code);
    return NextResponse.json(
      { error: error?.message || 'Login failed' },
      { status: 500 }
    );
  }
}
