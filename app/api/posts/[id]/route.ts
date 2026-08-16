import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { saveAudience, getAudience, canViewPost, AudienceType } from '@/lib/audience';
import { notifyMentions, notifyCircleMentions, notifyTaggedUsers } from '@/lib/notifications';
import { invalidateFeedCaches } from '@/lib/feedQueries';
import { resolvePostId, ensurePostPublicId } from '@/lib/posts';
import { clampAudienceForLockedUser } from '@/lib/privacy';

const VALID_VISIBILITY: AudienceType[] = ['public', 'friends', 'only_me', 'specific', 'except'];

function auth(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  return token ? verifyToken(token) : null;
}

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const postId = await resolvePostId(params.id);
    if (!postId) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    const decoded = auth(request);
    const viewerId = decoded?.id ?? 0;

    const post = await queryOne(
      `SELECT p.id, p.uuid, p.public_id, p.user_id, p.body AS content, p.image_url AS media_url,
              p.post_type, p.visibility AS privacy, p.reaction_count AS likes_count,
              p.comment_count AS comments_count, p.share_count, p.shared_post_id,
              p.link_url, p.link_title, p.link_description, p.link_image, p.link_site_name,
              p.is_edited, p.edited_at, p.is_deleted, p.created_at,
              u.username, u.display_name, u.avatar_url
       FROM posts p JOIN users u ON p.user_id = u.id WHERE p.id = ?`,
      [postId]
    );
    if (!post || post.is_deleted) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }
    if (!post.public_id) post.public_id = await ensurePostPublicId(post.id);

    // Admins reviewing a reported post need to be able to open it even
    // when it's friends-only/private/audience-limited - the report queue
    // is the one legitimate reason to bypass normal visibility here.
    let isAdminViewer = false;
    if (viewerId) {
      const viewer = await queryOne(`SELECT role FROM users WHERE id = ?`, [viewerId]);
      isAdminViewer = viewer?.role === 'admin';
    }
    if (!isAdminViewer && !(await canViewPost(viewerId, post.user_id, post.id, post.privacy))) {
      return NextResponse.json({ error: 'Not allowed to view this post' }, { status: 403 });
    }
    if (post.privacy === 'specific' || post.privacy === 'except') {
      post.audience = await getAudience(post.id);
    }
    post.extra_media = await query('SELECT media_url, media_type FROM post_media WHERE post_id = ? ORDER BY position ASC', [
      postId,
    ]);
    post.tagged_users = await query(
      `SELECT u.id, u.username, u.display_name FROM photo_tags pt
       JOIN users u ON u.id = pt.tagged_user_id
       WHERE pt.media_type = 'post' AND pt.media_id = ? AND pt.status = 'confirmed'
       ORDER BY pt.created_at ASC`,
      [postId]
    );
    // Per-type reaction breakdown ({ like: 3, love: 1, ... }) so the
    // permalink page can show the top-3 reaction glyphs, same as the feed.
    const reactionRows = await query(
      'SELECT type, COUNT(*) AS cnt FROM reactions WHERE post_id = ? GROUP BY type',
      [postId]
    );
    post.reaction_counts = Object.fromEntries(
      (reactionRows as any[]).map((r) => [r.type, Number(r.cnt)])
    );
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

    const postId = await resolvePostId(params.id);
    if (!postId) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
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
    if ('linkUrl' in body) {
      updates.push('link_url = ?', 'link_title = ?', 'link_description = ?', 'link_image = ?', 'link_site_name = ?');
      values.push(
        body.linkUrl || null,
        body.linkTitle || null,
        body.linkDescription || null,
        body.linkImage || null,
        body.linkSiteName || null
      );
    }
    let privacy: AudienceType | undefined;
    if (body.privacy && VALID_VISIBILITY.includes(body.privacy)) {
      privacy = body.privacy;
      const author = await queryOne('SELECT is_private FROM users WHERE id = ?', [decoded.id]);
      privacy = clampAudienceForLockedUser(!!author?.is_private, privacy);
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

    const editingMedia = Array.isArray(body.extraMedia);
    if (updates.length === 0 && !privacy && !editingMedia) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
    }

    if (updates.length > 0) {
      updates.push('is_edited = 1', 'edited_at = NOW()');
      values.push(postId);
      await query(`UPDATE posts SET ${updates.join(', ')} WHERE id = ?`, values);
    }

    if (editingMedia) {
      await query('DELETE FROM post_media WHERE post_id = ?', [postId]);
      const extraMedia = body.extraMedia as { url: string; type?: string }[];
      for (let i = 0; i < extraMedia.length; i++) {
        await query('INSERT INTO post_media (post_id, media_url, media_type, position) VALUES (?, ?, ?, ?)', [
          postId,
          extraMedia[i].url,
          extraMedia[i].type || 'image',
          i,
        ]);
      }
      const postType = extraMedia.length > 1 ? 'album' : extraMedia.length === 1 ? (extraMedia[0].type === 'video' ? 'video' : 'photo') : undefined;
      if (postType) await query('UPDATE posts SET post_type = ? WHERE id = ?', [postType, postId]);
    }

    if (privacy) {
      await saveAudience(postId, {
        visibility: privacy,
        userIds: body.audienceUserIds,
        listIds: body.audienceListIds,
      });
    }

    if (typeof body.content === 'string' && body.content.trim()) {
      notifyMentions({ text: body.content, actorId: decoded.id, type: 'mention', postId }).catch(() => {});
      notifyCircleMentions({ text: body.content, actorId: decoded.id, postId }).catch(() => {});
    }

    if (Array.isArray(body.taggedUserIds)) {
      const nextIds: number[] = body.taggedUserIds;
      const existing = (await query(
        `SELECT tagged_user_id FROM photo_tags WHERE media_type = 'post' AND media_id = ? AND status = 'confirmed'`,
        [postId]
      )) as { tagged_user_id: number }[];
      const existingIds = new Set(existing.map((r) => r.tagged_user_id));
      const toAdd = nextIds.filter((id) => !existingIds.has(id));
      const toRemove = [...existingIds].filter((id) => !nextIds.includes(id));

      if (toRemove.length) {
        const placeholders = toRemove.map(() => '?').join(',');
        await query(
          `DELETE FROM photo_tags WHERE media_type = 'post' AND media_id = ? AND tagged_user_id IN (${placeholders})`,
          [postId, ...toRemove]
        );
      }
      if (toAdd.length) {
        notifyTaggedUsers({ postId, actorId: decoded.id, taggedUserIds: toAdd }).catch(() => {});
      }
    }

    invalidateFeedCaches();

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

    const postId = await resolvePostId(params.id);
    if (!postId) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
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