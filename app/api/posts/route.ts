import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { notifyMentions } from '@/lib/notifications';

export async function GET(request: NextRequest) {
  try {
    const page = Math.max(1, parseInt(request.nextUrl.searchParams.get('page') || '1'));
    const limit = Math.min(100, parseInt(request.nextUrl.searchParams.get('limit') || '10'));
    const offset = (page - 1) * limit;

    // Figure out the caller (if any) so we can flag which reaction, if any,
    // they've already left on each post — same as the old feed.php did.
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    const posts = await query(
      `SELECT p.id, p.uuid, p.user_id, p.body AS content, p.image_url AS media_url,
              p.post_type, p.visibility AS privacy, p.reaction_count AS likes_count,
              p.comment_count AS comments_count, p.created_at,
              u.username, u.display_name, u.avatar_url,
              r.type AS my_reaction
       FROM posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN reactions r ON r.post_id = p.id AND r.user_id = ?
       WHERE p.visibility = 'public' AND p.is_deleted = 0
       ORDER BY p.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [viewerId]
    );

    const postList = posts as any[];

    // Attach any extra gallery images (album posts) in one batched query.
    if (postList.length > 0) {
      const ids = postList.map((p) => p.id);
      const placeholders = ids.map(() => '?').join(',');
      const media = (await query(
        `SELECT post_id, media_url, media_type
         FROM post_media WHERE post_id IN (${placeholders})
         ORDER BY position ASC`,
        ids
      )) as any[];

      const mediaByPost: Record<number, any[]> = {};
      for (const m of media) {
        (mediaByPost[m.post_id] ||= []).push(m);
      }
      for (const p of postList) {
        p.extra_media = mediaByPost[p.id] || [];
      }
    }

    return NextResponse.json(postList);
  } catch (error: any) {
    console.error('Get posts error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch posts' },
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

    const postType = mediaUrl ? 'photo' : 'text';
    const visibility = privacy || 'public';

    const result = await query(
      `INSERT INTO posts (user_id, body, image_url, post_type, visibility)
       VALUES (?, ?, ?, ?, ?)`,
      [decoded.id, content || null, mediaUrl || null, postType, visibility]
    );

    const postId = (result as any).insertId;

    if (content) {
      notifyMentions({ text: content, actorId: decoded.id, type: 'mention', postId }).catch(() => {});
    }

    return NextResponse.json(
      {
        message: 'Post created successfully',
        postId,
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
