import { query } from './db';

// -----------------------------------------------------------------------
// OneCircle notifications
//
// Single place that writes to the `notifications` table so every trigger
// (reaction, comment, mention, friend request/accept, follow, story,
// message mention) goes through the same guardrails: never notify someone
// about their own action, and never let a notification failure break the
// request that triggered it (posting, commenting, reacting, etc. must
// always succeed even if this insert fails).
//
// Delivery to the client is polling-based, same pattern as the active-status
// system in lib/activeStatus.ts: components subscribe to the shared
// `useActiveStatusPolling` clock and re-fetch /api/notifications on the same
// 5s tick, so badges/dropdowns/the notifications page all update live
// without a websocket.
// -----------------------------------------------------------------------

export type NotificationType =
  | 'follow'
  | 'reaction'
  | 'comment'
  | 'mention'
  | 'friend_request'
  | 'friend_accept'
  | 'message_mention'
  | 'story'
  | 'share'
  | 'reply'
  | 'comment_reaction'
  | 'circle_invite'
  | 'circle_join_request'
  | 'circle_request_approved'
  | 'circle_post'
  | 'circle_role_change'
  | 'family_request'
  | 'family_accept'
  | 'tag'
  | 'circle_mention'
  | 'report_post_removed'
  | 'report_action_taken'
  | 'report_no_action'
  | 'account_restricted'
  | 'report_comment_removed'
  | 'account_suspended'
  | 'report_circle_removed';

interface CreateNotificationInput {
  recipientId: number | null | undefined;
  actorId: number;
  type: NotificationType;
  postId?: number | null;
  commentId?: number | null;
  messageId?: number | null;
  storyId?: number | null;
  circleId?: number | null;
}

/**
 * Inserts one notification row. No-ops (rather than throws) when the
 * recipient is missing or is the actor themself, and swallows DB errors -
 * callers fire this alongside their main write and should never have that
 * write rolled back just because a notification couldn't be recorded.
 */
export async function createNotification({
  recipientId,
  actorId,
  type,
  postId = null,
  commentId = null,
  messageId = null,
  storyId = null,
  circleId = null,
}: CreateNotificationInput): Promise<void> {
  if (!recipientId || recipientId === actorId) return;
  try {
    await query(
      `INSERT INTO notifications
         (recipient_id, actor_id, type, post_id, comment_id, message_id, story_id, circle_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [recipientId, actorId, type, postId, commentId, messageId, storyId, circleId]
    );
  } catch (error) {
    console.error('createNotification failed:', error);
  }
}

// Matches "@handle" - a leading char that isn't part of a larger word/handle,
// then 2-30 chars of username-safe characters.
const MENTION_RE = /(?:^|[^\w@])@([a-zA-Z0-9_.]{2,30})/g;

/** Pulls unique @username handles out of free text (post/comment/message body). */
export function extractMentionedUsernames(text: string | null | undefined): string[] {
  if (!text) return [];
  const found = new Set<string>();
  MENTION_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = MENTION_RE.exec(text))) {
    found.add(m[1].toLowerCase());
  }
  return [...found];
}

interface NotifyMentionsInput {
  text: string | null | undefined;
  actorId: number;
  type: 'mention' | 'message_mention';
  postId?: number | null;
  commentId?: number | null;
  messageId?: number | null;
  /** Restrict eligible mentions to this set of user ids, e.g. conversation participants. */
  allowedUserIds?: number[];
  /** Extra user ids to skip beyond the actor (e.g. the post owner, already notified via 'comment'). */
  exclude?: number[];
}

/**
 * Resolves @mentions in `text` to real users and fires a notification for
 * each one found (subject to `allowedUserIds` / `exclude`). Best-effort:
 * never throws.
 */
export async function notifyMentions({
  text,
  actorId,
  type,
  postId = null,
  commentId = null,
  messageId = null,
  allowedUserIds,
  exclude = [],
}: NotifyMentionsInput): Promise<void> {
  try {
    const usernames = extractMentionedUsernames(text);
    if (usernames.length === 0) return;

    const placeholders = usernames.map(() => '?').join(',');
    const rows = (await query(
      `SELECT id, username FROM users WHERE LOWER(username) IN (${placeholders})`,
      usernames
    )) as { id: number; username: string }[];

    if (rows.length === 0) return;

    const excludeSet = new Set([actorId, ...exclude]);
    const allowedSet = allowedUserIds ? new Set(allowedUserIds) : null;

    for (const row of rows) {
      if (excludeSet.has(row.id)) continue;
      if (allowedSet && !allowedSet.has(row.id)) continue;
      await createNotification({ recipientId: row.id, actorId, type, postId, commentId, messageId });
    }
  } catch (error) {
    console.error('notifyMentions failed:', error);
  }
}

// Matches "#circlename" - kept as its own token (distinct char, '#' vs '@')
// specifically so "#circlename" and "@username" can never collide/ambiguate
// even if a circle slug and a username happened to match.
const CIRCLE_MENTION_RE = /(?:^|[^\w#])#([a-zA-Z0-9_-]{2,60})/g;

/** Pulls unique #circleslug handles out of free text (post/comment body). */
export function extractMentionedCircleSlugs(text: string | null | undefined): string[] {
  if (!text) return [];
  const found = new Set<string>();
  CIRCLE_MENTION_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CIRCLE_MENTION_RE.exec(text))) {
    found.add(m[1].toLowerCase());
  }
  return [...found];
}

interface NotifyCircleMentionsInput {
  text: string | null | undefined;
  actorId: number;
  postId?: number | null;
  commentId?: number | null;
  /** Extra user ids to skip beyond the actor. */
  exclude?: number[];
}

/**
 * Resolves #circle mentions in `text` to real circles and notifies every
 * member of each matched circle (the actor and any `exclude`d ids are
 * skipped). Best-effort: never throws.
 */
export async function notifyCircleMentions({
  text,
  actorId,
  postId = null,
  commentId = null,
  exclude = [],
}: NotifyCircleMentionsInput): Promise<void> {
  try {
    const slugs = extractMentionedCircleSlugs(text);
    if (slugs.length === 0) return;

    const placeholders = slugs.map(() => '?').join(',');
    const circles = (await query(
      `SELECT id, slug FROM circles WHERE is_deleted = 0 AND LOWER(slug) IN (${placeholders})`,
      slugs
    )) as { id: number; slug: string }[];
    if (circles.length === 0) return;

    const excludeSet = new Set([actorId, ...exclude]);

    for (const circle of circles) {
      const members = (await query(
        `SELECT user_id FROM circle_members WHERE circle_id = ? AND status = 'active'`,
        [circle.id]
      )) as { user_id: number }[];
      for (const m of members) {
        if (excludeSet.has(m.user_id)) continue;
        await createNotification({
          recipientId: m.user_id,
          actorId,
          type: 'circle_mention',
          postId,
          commentId,
          circleId: circle.id,
        });
      }
    }
  } catch (error) {
    console.error('notifyCircleMentions failed:', error);
  }
}

interface NotifyTaggedUsersInput {
  postId: number;
  actorId: number;
  taggedUserIds: number[];
}

/**
 * Records "tag people in a post" rows and notifies each tagged person.
 * Tags are inserted as 'confirmed' immediately (Facebook-style: no approval
 * step) so `canViewPost`'s tagged-user override takes effect right away.
 * Best-effort: never throws.
 */
export async function notifyTaggedUsers({ postId, actorId, taggedUserIds }: NotifyTaggedUsersInput): Promise<void> {
  try {
    const uniqueIds = Array.from(new Set(taggedUserIds)).filter((id) => id && id !== actorId);
    if (uniqueIds.length === 0) return;

    for (const userId of uniqueIds) {
      await query(
        `INSERT INTO photo_tags (media_type, media_id, tagged_user_id, status)
         VALUES ('post', ?, ?, 'confirmed')`,
        [postId, userId]
      );
      await createNotification({ recipientId: userId, actorId, type: 'tag', postId });
    }
  } catch (error) {
    console.error('notifyTaggedUsers failed:', error);
  }
}

/**
 * Fans a freshly-posted story out to the poster's accepted friends as a
 * 'story' notification (the "friend's story share" case).
 */
export async function notifyFriendsOfNewStory(actorId: number, storyId: number): Promise<void> {
  try {
    const friends = (await query(
      `SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS friend_id
       FROM friend_requests
       WHERE status = 'accepted' AND (sender_id = ? OR recipient_id = ?)`,
      [actorId, actorId, actorId]
    )) as { friend_id: number }[];

    for (const { friend_id } of friends) {
      await createNotification({ recipientId: friend_id, actorId, type: 'story', storyId });
    }
  } catch (error) {
    console.error('notifyFriendsOfNewStory failed:', error);
  }
}
