import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get('q');
    const type = request.nextUrl.searchParams.get('type') || 'users';
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '10');

    if (!q || q.length < 2) {
      return NextResponse.json(
        { error: 'Search query must be at least 2 characters' },
        { status: 400 }
      );
    }

    const searchTerm = `%${q}%`;

    let results: any[] = [];

    const safeLimit = Math.min(100, limit);

    if (type === 'users' || type === 'all') {
      const users = await query(
        `SELECT id, first_name, last_name, avatar_url, bio 
         FROM users 
         WHERE first_name LIKE ? OR last_name LIKE ? OR email LIKE ?
         LIMIT ${safeLimit}`,
        [searchTerm, searchTerm, searchTerm]
      );
      results = users;
    }

    if (type === 'posts' || type === 'all') {
      const posts = await query(
        `SELECT p.id, p.content, p.media_url, p.created_at, 
                u.id as user_id, u.first_name, u.last_name, u.avatar_url
         FROM posts p
         JOIN users u ON p.user_id = u.id
         WHERE p.content LIKE ? AND p.privacy = 'public'
         ORDER BY p.created_at DESC
         LIMIT ${safeLimit}`,
        [searchTerm]
      );
      results = type === 'all' ? [...results, ...posts] : posts;
    }

    if (type === 'hashtags' || type === 'all') {
      const hashtags = await query(
        `SELECT id, tag, usage_count 
         FROM hashtags 
         WHERE tag LIKE ?
         ORDER BY usage_count DESC
         LIMIT ${safeLimit}`,
        [searchTerm]
      );
      results = type === 'all' ? [...results, ...hashtags] : hashtags;
    }

    return NextResponse.json({
      query: q,
      type,
      count: results.length,
      results,
    });
  } catch (error) {
    console.error('Search error:', error);
    return NextResponse.json(
      { error: 'Search failed' },
      { status: 500 }
    );
  }
}
