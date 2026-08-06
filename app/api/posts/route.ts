import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { notifyMentions, createNotification } from '@/lib/notifications';
import { saveAudience, canViewPost, visibilitySqlForViewer, AudienceType } from '@/lib/audience';

const VALID_VISIBILITY: AudienceType[] = ['public', 'friends', 'only_me', 'specific', 'except'];

export async function GET(request: NextRequest) {
  try {
    const page = Math.max(1, parseInt(request.nextUrl.searchParams.get('page') || '1'));
    const limit = Math.min(100, parseInt(request.nextUrl.searchParams.get('limit') || '10'));
    const offset = (page - 1) * limit;

    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    const vis = visibilitySqlForViewer(viewerId);

    // Over-fetch a bit since 'specific'/'except' rows get filtered in JS below.
    const posts = (await query(
      `SELECT p.id, p.uuid, p.user_id, p.body AS content, p.image_url AS media_url,
              p.post_type, p.visibility AS privacy, p.reaction_count AS likes_count,
              p.comment_count AS comments_count, p.share_count, p.shared_post_id,
              p.is_edited, p.edited_at, p.created_at,
              u.username, u.display_name, u.avatar_url,
              r.type AS my_reaction
       FROM posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN reactions r ON r.post_id = p.id AND r.user_id = ?
       WHERE p.is_deleted = 0 AND p.circle_id IS NULL AND ${vis.where}
       ORDER BY p.created_at DESC
       LIMIT ${limit + 20} OFFSET ${offset}`,
      [viewerId, ...vis.params]
    )) as any[];

    const visible: any[] = [];
    for (const p of posts) {
      if (p.privacy === 'specific' || p.privacy === 'except') {
        if (!(await canViewPost(viewerId, p.user_id, p.id, p.privacy))) continue;
      }
      visible.push(p);
      if (visible.length >= limit) break;
    }

    if (visible.length > 0) {
      const ids = visible.map((p) => p.id);
      const placeholders = ids.map(() => '?').join(',');
      const media = (await query(
        `SELECT post_id, media_url, media_type
         FROM post_media WHERE post_id IN (${placeholders})
         ORDER BY position ASC`,
        ids
      )) as any[];
      const mediaByPost: Record<number, any[]> = {};
      for (const m of media) (mediaByPost[m.post_id] ||= []).push(m);
      for (const p of visible) p.extra_media = mediaByPost[p.id] || [];

      const sharedIds = visible.map((p) => p.shared_post_id).filter(Boolean);
      if (sharedIds.length) {
        const sph = sharedIds.map(() => '?').join(',');
        const originals = (await query(
          `SELECT p.id, p.body AS content, p.image_url AS media_url, p.post_type,
                  p.is_deleted, u.username, u.display_name, u.avatar_url
           FROM posts p JOIN users u ON p.user_id = u.id
           WHERE p.id IN (${sph})`,
          sharedIds
        )) as any[];
        const byId: Record<number, any> = {};
        originals.forEach((o) => (byId[o.id] = o));
        for (const p of visible) {
          if (p.shared_post_id) p.shared_post = byId[p.shared_post_id] || null;
        }
      }
    }

    return NextResponse.json(visible);
  } catch (error: any) {
    console.error('Get posts error:', error);
    return NextResponse.json({ error: 'Failed to fetch posts' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const body = await request.json();
    const { content, mediaUrl, extraMedia, audienceUserIds, audienceListIds, sharePostId, shareCaption } =
      body;
    let privacy: AudienceType = VALID_VISIBILITY.includes(body.privacy) ? body.privacy : 'public';

    // --- Share flow: create a lightweight "share" post pointing at the original ---
    if (sharePostId) {
      const original = await queryOne(
        'SELECT id, user_id, visibility, is_deleted FROM posts WHERE id = ?',
        [sharePostId]
      );
      if (!original || original.is_deleted) {
        return NextResponse.json({ error: 'Original post not found' }, { status: 404 });
      }
      if (!(await canViewPost(decoded.id, original.user_id, original.id, original.visibility))) {
        return NextResponse.json({ error: 'You cannot share this post' }, { status: 403 });
      }

      const result = await query(
        `INSERT INTO posts (user_id, body, post_type, visibility, shared_post_id)
         VALUES (?, ?, 'share', ?, ?)`,
        [decoded.id, shareCaption || null, privacy, sharePostId]
      );
      const postId = (result as any).insertId;
      await saveAudience(postId, { visibility: privacy, userIds: audienceUserIds, listIds: audienceListIds });
      await query(
        'INSERT INTO post_shares (original_post_id, user_id, share_post_id, caption) VALUES (?, ?, ?, ?)',
        [sharePostId, decoded.id, postId, shareCaption || null]
      );
      await query('UPDATE posts SET share_count = share_count + 1 WHERE id = ?', [sharePostId]);

      if (original.user_id !== decoded.id) {
        createNotification({
          recipientId: original.user_id,
          actorId: decoded.id,
          type: 'share',
          postId: sharePostId,
        }).catch(() => {});
      }

      return NextResponse.json({ message: 'Post shared successfully', postId }, { status: 201 });
    }

    // --- Normal create flow ---
    if (!content && !mediaUrl && !(extraMedia && extraMedia.length)) {
      return NextResponse.json({ error: 'Content or media is required' }, { status: 400 });
    }
    if ((privacy === 'specific' || privacy === 'except') && !audienceUserIds?.length && !audienceListIds?.length) {
      return NextResponse.json(
        { error: 'Select at least one friend or list for this audience' },
        { status: 400 }
      );
    }

    const postType = extraMedia?.length ? 'album' : mediaUrl ? 'photo' : 'text';

    const result = await query(
      `INSERT INTO posts (user_id, body, image_url, post_type, visibility)
       VALUES (?, ?, ?, ?, ?)`,
      [decoded.id, content || null, mediaUrl || null, postType, privacy]
    );
    const postId = (result as any).insertId;

    if (extraMedia?.length) {
      for (let i = 0; i < extraMedia.length; i++) {
        await query(
          'INSERT INTO post_media (post_id, media_url, media_type, position) VALUES (?, ?, ?, ?)',
          [postId, extraMedia[i].url, extraMedia[i].type || 'image', i]
        );
      }
    }

    await saveAudience(postId, { visibility: privacy, userIds: audienceUserIds, listIds: audienceListIds });

    if (content) {
      notifyMentions({ text: content, actorId: decoded.id, type: 'mention', postId }).catch(() => {});
    }

    return NextResponse.json({ message: 'Post created successfully', postId }, { status: 201 });
  } catch (error) {
    console.error('Create post error:', error);
    return NextResponse.json({ error: 'Failed to create post' }, { status: 500 });
  }
}
