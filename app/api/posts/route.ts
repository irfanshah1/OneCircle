import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { notifyMentions, notifyCircleMentions, notifyTaggedUsers, createNotification } from '@/lib/notifications';
import { saveAudience, canViewPost, AudienceType } from '@/lib/audience';
import { clampAudienceForLockedUser } from '@/lib/privacy';
import { getGlobalFeed, invalidateFeedCaches } from '@/lib/feedQueries';
import { decodeCursor, clampLimit } from '@/lib/pagination';
import { generatePostPublicId } from '@/lib/posts';

const VALID_VISIBILITY: AudienceType[] = ['public', 'friends', 'only_me', 'specific', 'except'];

export async function GET(request: NextRequest) {
  try {
    const limit = clampLimit(request.nextUrl.searchParams.get('limit'));
    const cursor = decodeCursor(request.nextUrl.searchParams.get('cursor'));

    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    const { posts, nextCursor } = await getGlobalFeed({ viewerId, cursor, limit });

    // `posts` (bare array) kept for older callers; `items`/`nextCursor` is
    // the shape the paginated client hooks read. Same payload either way.
    return NextResponse.json({ posts, items: posts, nextCursor });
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
    const {
      content,
      mediaUrl,
      extraMedia,
      audienceUserIds,
      audienceListIds,
      sharePostId,
      shareCaption,
      linkUrl,
      linkTitle,
      linkDescription,
      linkImage,
      linkSiteName,
      taggedUserIds,
    } = body;
    let privacy: AudienceType = VALID_VISIBILITY.includes(body.privacy) ? body.privacy : 'public';

    // Locked accounts can't post Public - clamp regardless of what the
    // client sent (the composer already disables the option, but this is
    // the enforcement layer that actually matters).
    const author = await queryOne('SELECT is_private FROM users WHERE id = ?', [decoded.id]);
    privacy = clampAudienceForLockedUser(!!author?.is_private, privacy);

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
        `INSERT INTO posts (user_id, body, post_type, visibility, shared_post_id, public_id)
         VALUES (?, ?, 'share', ?, ?, ?)`,
        [decoded.id, shareCaption || null, privacy, sharePostId, generatePostPublicId()]
      );
      const postId = (result as any).insertId;
      await saveAudience(postId, { visibility: privacy, userIds: audienceUserIds, listIds: audienceListIds });
      await query(
        'INSERT INTO post_shares (original_post_id, user_id, share_post_id, caption) VALUES (?, ?, ?, ?)',
        [sharePostId, decoded.id, postId, shareCaption || null]
      );
      await query('UPDATE posts SET share_count = share_count + 1 WHERE id = ?', [sharePostId]);
      invalidateFeedCaches();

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

    const mediaCount = (extraMedia?.length || 0) + (mediaUrl ? 1 : 0);
    const singleType =
      extraMedia?.length === 1 ? extraMedia[0].type : mediaUrl && !extraMedia?.length ? 'image' : null;
    const postType =
      mediaCount > 1
        ? 'album'
        : mediaCount === 1
        ? singleType === 'video'
          ? 'video'
          : 'photo'
        : linkUrl
        ? 'link'
        : 'text';

    const result = await query(
      `INSERT INTO posts
         (user_id, body, image_url, post_type, visibility, link_url, link_title, link_description, link_image, link_site_name, public_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        decoded.id,
        content || null,
        mediaUrl || null,
        postType,
        privacy,
        linkUrl || null,
        linkTitle || null,
        linkDescription || null,
        linkImage || null,
        linkSiteName || null,
        generatePostPublicId(),
      ]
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

    if (Array.isArray(taggedUserIds) && taggedUserIds.length) {
      notifyTaggedUsers({ postId, actorId: decoded.id, taggedUserIds }).catch(() => {});
    }

    invalidateFeedCaches();

    if (content) {
      notifyMentions({ text: content, actorId: decoded.id, type: 'mention', postId }).catch(() => {});
      notifyCircleMentions({ text: content, actorId: decoded.id, postId }).catch(() => {});
    }

    return NextResponse.json({ message: 'Post created successfully', postId }, { status: 201 });
  } catch (error) {
    console.error('Create post error:', error);
    return NextResponse.json({ error: 'Failed to create post' }, { status: 500 });
  }
}
