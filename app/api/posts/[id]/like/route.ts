import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const postId = parseInt(params.id);
    const { reactionType } = await request.json();

    // Check if already liked
    const existing = await query(
      'SELECT id FROM post_likes WHERE post_id = ? AND user_id = ?',
      [postId, decoded.id]
    );

    if ((existing as any[]).length > 0) {
      // Unlike
      await query(
        'DELETE FROM post_likes WHERE post_id = ? AND user_id = ?',
        [postId, decoded.id]
      );
      return NextResponse.json({ message: 'Post unliked' });
    } else {
      // Like
      await query(
        `INSERT INTO post_likes (post_id, user_id, reaction_type) 
         VALUES (?, ?, ?)`,
        [postId, decoded.id, reactionType || 'like']
      );
      return NextResponse.json({ message: 'Post liked' }, { status: 201 });
    }
  } catch (error) {
    console.error('Like post error:', error);
    return NextResponse.json(
      { error: 'Failed to like post' },
      { status: 500 }
    );
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const postId = parseInt(params.id);
    const likes = await query(
      `SELECT pl.*, u.first_name, u.last_name, u.avatar_url
       FROM post_likes pl
       JOIN users u ON pl.user_id = u.id
       WHERE pl.post_id = ?
       ORDER BY pl.created_at DESC`,
      [postId]
    );

    return NextResponse.json(likes);
  } catch (error) {
    console.error('Get likes error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch likes' },
      { status: 500 }
    );
  }
}
