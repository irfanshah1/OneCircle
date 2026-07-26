import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const userId = parseInt(params.id);
    const user = await query(
      `SELECT id, first_name, last_name, email, bio, avatar_url, cover_photo_url,
              birth_date, gender, phone, website, location, work, education,
              is_verified, is_private, created_at FROM users WHERE id = ?`,
      [userId]
    );

    if ((user as any[]).length === 0) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Get stats
    const stats = await query(
      `SELECT 
        (SELECT COUNT(*) FROM posts WHERE user_id = ?) as posts_count,
        (SELECT COUNT(*) FROM friendships WHERE (user_id = ? OR friend_id = ?) AND status = 'accepted') as friends_count,
        (SELECT COUNT(*) FROM photos WHERE user_id = ?) as photos_count`,
      [userId, userId, userId, userId]
    );

    return NextResponse.json({
      ...(user as any[])[0],
      ...(stats as any[])[0],
    });
  } catch (error) {
    console.error('Get user error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded || decoded.id !== parseInt(params.id)) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const updates = await request.json();
    const userId = parseInt(params.id);

    // Build update query
    const fields = Object.keys(updates)
      .filter((key) => !['id', 'email', 'password_hash'].includes(key))
      .map((key) => `${key} = ?`)
      .join(', ');

    const values = Object.keys(updates)
      .filter((key) => !['id', 'email', 'password_hash'].includes(key))
      .map((key) => updates[key]);

    if (fields) {
      await query(
        `UPDATE users SET ${fields}, updated_at = NOW() WHERE id = ?`,
        [...values, userId]
      );
    }

    return NextResponse.json({ message: 'Profile updated successfully' });
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json(
      { error: 'Failed to update profile' },
      { status: 500 }
    );
  }
}
