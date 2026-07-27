import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    console.log('[v0] GET /api/posts - Starting');
    const page = parseInt(request.nextUrl.searchParams.get('page') || '1');
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '10');
    const offset = (page - 1) * limit;

    console.log('[v0] GET /api/posts - Page:', page, 'Limit:', limit, 'Offset:', offset);

    const posts = await query(
      `SELECT p.id, p.user_id, p.content, p.media_url, p.privacy, p.created_at, 
              u.first_name, u.last_name, u.avatar_url,
              (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
              (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comments_count
       FROM posts p
       JOIN users u ON p.user_id = u.id
       WHERE p.privacy = 'public'
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    console.log('[v0] GET /api/posts - Found:', posts?.length || 0, 'posts');
    return NextResponse.json(posts);
  } catch (error: any) {
    console.error('[v0] Get posts error:', error?.message);
    console.error('[v0] Get posts error full:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch posts' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const { content, mediaUrl, privacy } = await request.json();

    if (!content && !mediaUrl) {
      return NextResponse.json(
        { error: 'Content or media is required' },
        { status: 400 }
      );
    }

    const result = await query(
      `INSERT INTO posts (user_id, content, media_url, privacy) 
       VALUES (?, ?, ?, ?)`,
      [decoded.id, content, mediaUrl, privacy || 'public']
    );

    return NextResponse.json(
      {
        message: 'Post created successfully',
        postId: (result as any).insertId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create post error:', error);
    return NextResponse.json(
      { error: 'Failed to create post' },
      { status: 500 }
    );
  }
}
