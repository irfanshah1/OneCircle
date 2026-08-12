import { query, queryOne } from './db';
import { areFriends, isFullyBlocked } from './privacy';

export type AudienceType = 'public' | 'friends' | 'only_me' | 'specific' | 'except';

export interface AudienceInput {
  visibility: AudienceType;
  /** Ad-hoc user ids for 'specific' (only these can see) or 'except' (everyone but these) */
  userIds?: number[];
  /** Saved friend_lists ids — used for 'specific' (custom list) or 'except' */
  listIds?: number[];
}

/** Persist the audience rows for a post (called after INSERT/UPDATE posts). */
export async function saveAudience(postId: number, input: AudienceInput) {
  await query('DELETE FROM post_audience_users WHERE post_id = ?', [postId]);
  await query('DELETE FROM post_audience_lists WHERE post_id = ?', [postId]);

  if (input.visibility !== 'specific' && input.visibility !== 'except') return;

  const userIds = Array.from(new Set(input.userIds || []));
  for (const uid of userIds) {
    await query('INSERT IGNORE INTO post_audience_users (post_id, user_id) VALUES (?, ?)', [
      postId,
      uid,
    ]);
  }
  const listIds = Array.from(new Set(input.listIds || []));
  for (const lid of listIds) {
    await query('INSERT INTO post_audience_lists (post_id, list_id) VALUES (?, ?)', [
      postId,
      lid,
    ]);
  }
}

export async function getAudience(postId: number) {
  const users = (await query('SELECT user_id FROM post_audience_users WHERE post_id = ?', [
    postId,
  ])) as any[];
  const lists = (await query(
    `SELECT pal.list_id, fl.name FROM post_audience_lists pal
     JOIN friend_lists fl ON fl.id = pal.list_id WHERE pal.post_id = ?`,
    [postId]
  )) as any[];
  return {
    userIds: users.map((u) => u.user_id),
    lists: lists.map((l) => ({ id: l.list_id, name: l.name })),
  };
}

/** Resolve every user_id referenced by a post's specific/except lists into a flat set. */
async function resolveListedUserIds(postId: number): Promise<Set<number>> {
  const ids = new Set<number>();
  const direct = (await query('SELECT user_id FROM post_audience_users WHERE post_id = ?', [
    postId,
  ])) as any[];
  direct.forEach((r) => ids.add(r.user_id));

  const lists = (await query('SELECT list_id FROM post_audience_lists WHERE post_id = ?', [
    postId,
  ])) as any[];
  if (lists.length) {
    const listIds = lists.map((l) => l.list_id);
    const placeholders = listIds.map(() => '?').join(',');
    const members = (await query(
      `SELECT member_user_id FROM friend_list_members WHERE list_id IN (${placeholders})`,
      listIds
    )) as any[];
    members.forEach((m) => ids.add(m.member_user_id));
  }
  return ids;
}

/** Is `userId` a (confirmed) tagged person on this post? Tagged users can
 * always view + share the post regardless of its audience - same as
 * Facebook's actual behavior for "tag people in a post". */
export async function isTaggedInPost(userId: number, postId: number): Promise<boolean> {
  if (!userId) return false;
  const row = await queryOne(
    `SELECT id FROM photo_tags
     WHERE media_type = 'post' AND media_id = ? AND tagged_user_id = ? AND status = 'confirmed'
     LIMIT 1`,
    [postId, userId]
  );
  return !!row;
}

/**
 * Can viewerId see postOwnerId's post with the given visibility/id?
 * Mirrors Facebook semantics: public = anyone, friends = accepted friends
 * only, only_me = owner only, specific = only listed users, except =
 * friends minus the listed users. A person tagged in the post can always
 * view (and share) it, regardless of audience - that override is checked
 * first so it isn't shadowed by a stricter visibility below.
 */
export async function canViewPost(
  viewerId: number,
  postOwnerId: number,
  postId: number,
  visibility: AudienceType
): Promise<boolean> {
  if (viewerId === postOwnerId) return true;

  // A block hides content in both directions - the blocker shouldn't see
  // the blocked user's posts either. This ran a fraction of a second before
  // any visibility check below, which was previously skipped entirely: a
  // block only affected search/suggestions, not post visibility.
  if (await isFullyBlocked(viewerId, postOwnerId)) return false;

  if (await isTaggedInPost(viewerId, postId)) return true;

  switch (visibility) {
    case 'public':
      return true;
    case 'only_me':
      return false;
    case 'friends':
      return areFriends(viewerId, postOwnerId);
    case 'specific': {
      const ids = await resolveListedUserIds(postId);
      return ids.has(viewerId);
    }
    case 'except': {
      if (!(await areFriends(viewerId, postOwnerId))) return false;
      const ids = await resolveListedUserIds(postId);
      return !ids.has(viewerId);
    }
    default:
      return false;
  }
}

/**
 * SQL fragment usable inside a WHERE clause to pre-filter posts a viewer is
 * allowed to see, for the common feed/profile cases (public + friends).
 * 'specific'/'except' posts still need a per-row canViewPost() check since
 * they depend on list membership — callers should filter those afterward.
 */
export function visibilitySqlForViewer(viewerId: number) {
  // public always visible; friends visible only if areFriends (checked via EXISTS);
  // only_me visible only to owner; specific/except are included here so the
  // caller can run canViewPost() on just those rows instead of everyone.
  // A block (either direction) hides the post from the feed entirely, same
  // as canViewPost() enforces on a direct GET /api/posts/[id] fetch - this
  // SQL prefilter previously had no such exclusion, so a blocked user's
  // public/friends posts still showed up in the main feed query below.
  return {
    where: `(
      p.user_id = ?
      OR NOT EXISTS (
        SELECT 1 FROM blocks bl
        WHERE bl.scope = 'full'
          AND ((bl.blocker_id = ? AND bl.blocked_id = p.user_id)
           OR (bl.blocker_id = p.user_id AND bl.blocked_id = ?))
      )
    ) AND (
      p.visibility = 'public'
      OR p.user_id = ?
      OR (p.visibility = 'friends' AND EXISTS (
            SELECT 1 FROM friend_requests fr
            WHERE fr.status = 'accepted'
              AND ((fr.sender_id = ? AND fr.recipient_id = p.user_id)
                OR (fr.sender_id = p.user_id AND fr.recipient_id = ?))
          ))
      OR p.visibility IN ('specific','except')
      OR EXISTS (
            SELECT 1 FROM photo_tags pt
            WHERE pt.media_type = 'post' AND pt.media_id = p.id
              AND pt.tagged_user_id = ? AND pt.status = 'confirmed'
          )
    )`,
    params: [viewerId, viewerId, viewerId, viewerId, viewerId, viewerId, viewerId] as any[],
  };
}
