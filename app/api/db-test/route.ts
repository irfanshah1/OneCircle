import { NextResponse } from 'next/server';
import pool, { query } from '@/lib/db';

export async function GET() {
  try {
    console.log('[v0] DB Test - Starting database connection test');

    // Test 1: Check pool exists
    if (!pool) {
      console.log('[v0] DB Test - Pool is null');
      return NextResponse.json(
        { error: 'Database pool not initialized', status: 'FAILED' },
        { status: 500 }
      );
    }
    console.log('[v0] DB Test - Pool exists');

    // Test 2: Try simple query
    console.log('[v0] DB Test - Running test query');
    const result = await query('SELECT 1 as test');
    console.log('[v0] DB Test - Query result:', result);

    // Test 3: Check users table
    console.log('[v0] DB Test - Checking users table');
    const userCount = await query('SELECT COUNT(*) as count FROM users');
    console.log('[v0] DB Test - User count result:', userCount);

    // Test 4: List first user
    console.log('[v0] DB Test - Getting first user');
    const firstUser = await query('SELECT id, email, first_name FROM users LIMIT 1');
    console.log('[v0] DB Test - First user:', firstUser);

    return NextResponse.json({
      status: 'SUCCESS',
      message: 'Database connection successful',
      tests: {
        poolExists: true,
        simpleQuery: true,
        userCount: (userCount as any[])[0]?.count || 0,
        firstUser: (firstUser as any[])[0] || null,
      },
    });
  } catch (error: any) {
    console.error('[v0] DB Test Error:', error);
    return NextResponse.json(
      {
        status: 'FAILED',
        error: error?.message || 'Database test failed',
        code: error?.code,
        errno: error?.errno,
      },
      { status: 500 }
    );
  }
}
