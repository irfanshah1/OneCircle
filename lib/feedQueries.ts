import { query } from '@/lib/db';
import { cached, invalidateTag } from '@/lib/cache';
import { keysetWhere, nextCursorFrom, Cursor } from '@/lib/pagination';
import { visibilitySqlForViewer, canViewPost, AudienceType } from '@/lib/audience';

/**
 * All three "feed" surfaces (global feed, a circle's feed, a profile's
 * timeline) used to hand-roll their own copy of: select posts -> attach
 * post_media -> attach shared_post. That triplicated logic had already
 * drifted (e.g. only the global feed resolved shared_post, the other two
 * silently dropped it). This is the one place that logic lives now - fix a
 * bug/add a field here and all three surfaces get it identically.
 */

export interface FeedPost {
  id: number;
  [key: string]: any;
}

export interface FeedResult {
  posts: FeedPost[];
  nextCursor: string | null;
}

export async function attachMediaAndShares(posts: any[]) {
  if (!posts.length) return;
  const ids = posts.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  const media = (await query(
    `SELECT post_id, media_url, media_type FROM post_media WHERE post_id IN (${placeholders}) ORDER BY position ASC`,
    ids
  )) as any[];
  const mediaByPost: Record<number, any[]> = {};
  for (const m of media) (mediaByPost[m.post_id] ||= []).push(m);
  for (const p of posts) p.extra_media = mediaByPost[p.id] || [];

  // Tagged people ("with X and Y") - confirmed post tags only, one shared
  // batch query same pattern as media above so every feed surface gets it.
  const tags = (await query(
    `SELECT pt.media_id AS post_id, u.id, u.username, u.display_name
     FROM photo_tags pt JOIN users u ON u.id = pt.tagged_user_id
     WHERE pt.media_type = 'post' AND pt.status = 'confirmed' AND pt.media_id IN (${placeholders})
     ORDER BY pt.created_at ASC`,
    ids
  )) as any[];
  const tagsByPost: Record<number, any[]> = {};
  for (const t of tags) (tagsByPost[t.post_id] ||= []).push({ id: t.id, username: t.username, display_name: t.display_name });
  for (const p of posts) p.tagged_users = tagsByPost[p.id] || [];

  const sharedIds = posts.map((p) => p.shared_post_id).filter(Boolean);
  if (sharedIds.length) {
    const sph = sharedIds.map(() => '?').join(',');
    const originals = (await query(
      `SELECT p.id, p.body AS content, p.image_url AS media_url, p.post_type, p.is_deleted,
              u.username, u.display_name, u.avatar_url
       FROM posts p JOIN users u ON p.user_id = u.id
       WHERE p.id IN (${sph})`,
      sharedIds
    )) as any[];
    const byId: Record<number, any> = {};
    originals.forEach((o) => (byId[o.id] = o));
    for (const p of posts) {
      if (p.shared_post_id) p.shared_post = byId[p.shared_post_id] || null;
    }
  }

  // Per-type reaction breakdown ({ like: 3, love: 1, ... }) so the feed can
  // show the top-3 reaction glyphs (Facebook-style) instead of a single
  // generic count. One batched GROUP BY for the whole page, same pattern as
  // media/tags above.
  const reactionRows = (await query(
    `SELECT post_id, type, COUNT(*) AS cnt
     FROM reactions
     WHERE post_id IN (${placeholders}) AND post_id IS NOT NULL
     GROUP BY post_id, type`,
    ids
  )) as any[];
  const reactionCountsByPost: Record<number, Record<string, number>> = {};
  for (const r of reactionRows) {
    (reactionCountsByPost[r.post_id] ||= {})[r.type] = Number(r.cnt);
  }
  for (const p of posts) p.reaction_counts = reactionCountsByPost[p.id] || {};
}

/** Global feed: public/friends posts not attached to a circle. */
export async function getGlobalFeed(opts: {
  viewerId: number;
  cursor: Cursor | null;
  limit: number;
}): Promise<FeedResult> {
  const { viewerId, cursor, limit } = opts;
  const vis = visibilitySqlForViewer(viewerId);
  const ks = keysetWhere('p', cursor);

  const run = async () => {
    // Over-fetch since 'specific'/'except' rows get filtered in JS below.
    const raw = (await query(
      `SELECT p.id, p.uuid, p.public_id, p.user_id, p.body AS content, p.image_url AS media_url,
              p.post_type, p.visibility AS privacy, p.reaction_count AS likes_count,
              p.comment_count AS comments_count, p.share_count, p.shared_post_id,
              p.link_url, p.link_title, p.link_description, p.link_image, p.link_site_name,
              p.is_edited, p.edited_at, p.created_at,
              u.username, u.display_name, u.avatar_url,
              r.type AS my_reaction, (si.id IS NOT NULL) AS is_saved
       FROM posts p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN reactions r ON r.post_id = p.id AND r.user_id = ?
       LEFT JOIN saved_items si ON si.item_type = 'post' AND si.item_id = p.id AND si.user_id = ?
       WHERE p.is_deleted = 0 AND p.circle_id IS NULL AND ${vis.where} ${ks.sql}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ${limit + 20}`,
      [viewerId, viewerId, ...vis.params, ...ks.params]
    )) as any[];

    const visible: any[] = [];
    for (const p of raw) {
      if (p.privacy === 'specific' || p.privacy === 'except') {
        if (!(await canViewPost(viewerId, p.user_id, p.id, p.privacy))) continue;
      }
      visible.push(p);
      if (visible.length >= limit) break;
    }
    await attachMediaAndShares(visible);
    return { posts: visible, nextCursor: nextCursorFrom(visible) };
  };

  // Only the anonymous/logged-out first page is cacheable (everything else
  // is viewer-specific because of privacy + my_reaction). Short TTL because
  // new posts should show up quickly.
  if (viewerId === 0 && !cursor) {
    return cached('feed:public:page1', 10_000, run, ['feed:global']);
  }
  return run();
}

/** Circle feed. */
export async function getCircleFeed(opts: {
  circleId: number;
  viewerId: number;
  cursor: Cursor | null;
  limit: number;
  onlyPinned?: boolean;
  search?: string;
}): Promise<FeedResult> {
  const { circleId, viewerId, cursor, limit, onlyPinned, search } = opts;
  // Pinned posts sort first, so a plain keyset cursor on created_at would
  // skip/duplicate rows across the pinned/unpinned boundary. Cheap fix: once
  // paginating (cursor present) we've already passed the pinned section, so
  // drop it from ORDER BY/WHERE for pages after the first.
  const ks = keysetWhere('p', cursor);
  const orderPinned = cursor ? '' : 'p.is_pinned DESC,';

  const params: any[] = [viewerId, viewerId, circleId];
  let searchClause = '';
  if (search) {
    searchClause = 'AND p.body LIKE ?';
    params.push(`%${search}%`);
  }
  params.push(...ks.params);

  const posts = (await query(
    `SELECT p.id, p.uuid, p.public_id, p.user_id, p.body AS content, p.image_url AS media_url,
            p.post_type, p.is_pinned, p.reaction_count AS likes_count,
            p.comment_count AS comments_count, p.share_count, p.is_edited, p.created_at,
            p.link_url, p.link_title, p.link_description, p.link_image, p.link_site_name,
            u.username, u.display_name, u.avatar_url,
            r.type AS my_reaction, (si.id IS NOT NULL) AS is_saved
     FROM posts p
     JOIN users u ON p.user_id = u.id
     LEFT JOIN reactions r ON r.post_id = p.id AND r.user_id = ?
     LEFT JOIN saved_items si ON si.item_type = 'post' AND si.item_id = p.id AND si.user_id = ?
     WHERE p.circle_id = ? AND p.is_deleted = 0
       ${onlyPinned ? 'AND p.is_pinned = 1' : ''}
       ${searchClause} ${ks.sql}
     ORDER BY ${orderPinned} p.created_at DESC, p.id DESC
     LIMIT ${limit}`,
    params
  )) as any[];

  await attachMediaAndShares(posts);
  return { posts, nextCursor: nextCursorFrom(posts) };
}

/** Profile timeline. */
export async function getProfileFeed(opts: {
  profileUserId: number;
  viewerId: number;
  cursor: Cursor | null;
  limit: number;
}): Promise<FeedResult> {
  const { profileUserId, viewerId, cursor, limit } = opts;
  const ks = keysetWhere('p', cursor);

  const posts = (await query(
    `SELECT p.id, p.uuid, p.public_id, p.user_id, p.body AS content, p.image_url AS media_url,
            p.post_type, p.visibility AS privacy, p.reaction_count AS likes_count,
            p.comment_count AS comments_count, p.share_count, p.shared_post_id, p.created_at,
            p.link_url, p.link_title, p.link_description, p.link_image, p.link_site_name,
            u.username, u.display_name, u.avatar_url,
            r.type AS my_reaction, (si.id IS NOT NULL) AS is_saved
     FROM posts p
     JOIN users u ON p.user_id = u.id
     LEFT JOIN reactions r ON r.post_id = p.id AND r.user_id = ?
     LEFT JOIN saved_items si ON si.item_type = 'post' AND si.item_id = p.id AND si.user_id = ?
     WHERE p.user_id = ? AND p.is_deleted = 0 AND p.circle_id IS NULL ${ks.sql}
     ORDER BY p.created_at DESC, p.id DESC
     LIMIT ${limit}`,
    [viewerId, viewerId, profileUserId, ...ks.params]
  )) as any[];

  await attachMediaAndShares(posts);
  return { posts, nextCursor: nextCursorFrom(posts) };
}

export function invalidateFeedCaches() {
  invalidateTag('feed:global');
}