import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { saveAudience, getAudience, canViewPost, AudienceType } from '@/lib/audience';

const VALID_VISIBILITY: AudienceType[] = ['public', 'friends', 'only_me', 'specific', 'except'];

function auth(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  return token ? verifyToken(token) : null;
}

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const postId = parseInt(params.id);
    const decoded = auth(request);
    const viewerId = decoded?.id ?? 0;

    const post = await queryOne(
      `SELECT p.id, p.uuid, p.user_id, p.body AS content, p.image_url AS media_url,
              p.post_type, p.visibility AS privacy, p.reaction_count AS likes_count,
              p.comment_count AS comments_count, p.share_count, p.shared_post_id,
              p.is_edited, p.edited_at, p.is_deleted, p.created_at,
              u.username, u.display_name, u.avatar_url
       FROM posts p JOIN users u ON p.user_id = u.id WHERE p.id = ?`,
      [postId]
    );
    if (!post || post.is_deleted) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }
    if (!(await canViewPost(viewerId, post.user_id, post.id, post.privacy))) {
      return NextResponse.json({ error: 'Not allowed to view this post' }, { status: 403 });
    }
    if (post.privacy === 'specific' || post.privacy === 'except') {
      post.audience = await getAudience(post.id);
    }
    return NextResponse.json(post);
  } catch (error) {
    console.error('Get post error:', error);
    return NextResponse.json({ error: 'Failed to fetch post' }, { status: 500 });
  }
}

// Edit caption / media / audience of an existing post (owner only).
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const decoded = auth(request);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const postId = parseInt(params.id);
    const post = await queryOne('SELECT id, user_id, is_deleted FROM posts WHERE id = ?', [postId]);
    if (!post || post.is_deleted) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }
    if (post.user_id !== decoded.id) {
      return NextResponse.json({ error: 'You can only edit your own posts' }, { status: 403 });
    }

    const body = await request.json();
    const updates: string[] = [];
    const values: any[] = [];

    if (typeof body.content === 'string') {
      updates.push('body = ?');
      values.push(body.content.trim() || null);
    }
    if (typeof body.mediaUrl === 'string' || body.mediaUrl === null) {
      updates.push('image_url = ?');
      values.push(body.mediaUrl || null);
    }
    let privacy: AudienceType | undefined;
    if (body.privacy && VALID_VISIBILITY.includes(body.privacy)) {
      privacy = body.privacy;
      updates.push('visibility = ?');
      values.push(privacy);
      if (
        (privacy === 'specific' || privacy === 'except') &&
        !body.audienceUserIds?.length &&
        !body.audienceListIds?.length
      ) {
        return NextResponse.json(
          { error: 'Select at least one friend or list for this audience' },
          { status: 400 }
        );
      }
    }

    if (updates.length === 0 && !privacy) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    updates.push('is_edited = 1', 'edited_at = NOW()');
    values.push(postId);

    await query(`UPDATE posts SET ${updates.join(', ')} WHERE id = ?`, values);

    if (privacy) {
      await saveAudience(postId, {
        visibility: privacy,
        userIds: body.audienceUserIds,
        listIds: body.audienceListIds,
      });
    }

    return NextResponse.json({ message: 'Post updated successfully' });
  } catch (error) {
    console.error('Edit post error:', error);
    return NextResponse.json({ error: 'Failed to update post' }, { status: 500 });
  }
}

// Soft-delete a post (owner only).
export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const decoded = auth(request);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const postId = parseInt(params.id);
    const post = await queryOne('SELECT id, user_id FROM posts WHERE id = ?', [postId]);
    if (!post) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    if (post.user_id !== decoded.id) {
      return NextResponse.json({ error: 'You can only delete your own posts' }, { status: 403 });
    }

    await query('UPDATE posts SET is_deleted = 1 WHERE id = ?', [postId]);
    return NextResponse.json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error('Delete post error:', error);
    return NextResponse.json({ error: 'Failed to delete post' }, { status: 500 });
  }
}
