import { query, queryOne } from './db';
import { areFriends, isFullyBlocked } from './privacy';

// Stories use the exact same audience model as posts (see lib/audience.ts):
// public / friends / only_me / specific (custom list or hand-picked people)
// / except (friends minus hand-picked people or a saved list). This file is
// the story-scoped mirror of that logic so both features share one set of
// privacy semantics across the app instead of drifting apart.

export type StoryAudienceType = 'public' | 'friends' | 'only_me' | 'specific' | 'except';

export interface StoryAudienceInput {
  visibility: StoryAudienceType;
  userIds?: number[];
  listIds?: number[];
}

export async function saveStoryAudience(storyId: number, input: StoryAudienceInput) {
  await query('DELETE FROM story_audience_users WHERE story_id = ?', [storyId]);
  await query('DELETE FROM story_audience_lists WHERE story_id = ?', [storyId]);

  if (input.visibility !== 'specific' && input.visibility !== 'except') return;

  const userIds = Array.from(new Set(input.userIds || []));
  for (const uid of userIds) {
    await query('INSERT IGNORE INTO story_audience_users (story_id, user_id) VALUES (?, ?)', [
      storyId,
      uid,
    ]);
  }
  const listIds = Array.from(new Set(input.listIds || []));
  for (const lid of listIds) {
    await query('INSERT INTO story_audience_lists (story_id, list_id) VALUES (?, ?)', [
      storyId,
      lid,
    ]);
  }
}

export async function getStoryAudience(storyId: number) {
  const users = (await query('SELECT user_id FROM story_audience_users WHERE story_id = ?', [
    storyId,
  ])) as any[];
  const lists = (await query(
    `SELECT sal.list_id, fl.name FROM story_audience_lists sal
     JOIN friend_lists fl ON fl.id = sal.list_id WHERE sal.story_id = ?`,
    [storyId]
  )) as any[];
  return {
    userIds: users.map((u) => u.user_id),
    lists: lists.map((l) => ({ id: l.list_id, name: l.name })),
  };
}

async function resolveListedUserIds(storyId: number): Promise<Set<number>> {
  const ids = new Set<number>();
  const direct = (await query('SELECT user_id FROM story_audience_users WHERE story_id = ?', [
    storyId,
  ])) as any[];
  direct.forEach((r) => ids.add(r.user_id));

  const lists = (await query('SELECT list_id FROM story_audience_lists WHERE story_id = ?', [
    storyId,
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

/**
 * Can viewerId see ownerId's story with the given visibility/id? Same
 * semantics as canViewPost() in lib/audience.ts, minus the "tagged in it"
 * override (stories aren't taggable).
 */
export async function canViewStory(
  viewerId: number,
  ownerId: number,
  storyId: number,
  visibility: StoryAudienceType
): Promise<boolean> {
  if (viewerId === ownerId) return true;
  if (await isFullyBlocked(viewerId, ownerId)) return false;

  switch (visibility) {
    case 'public':
      return true;
    case 'only_me':
      return false;
    case 'friends':
      return areFriends(viewerId, ownerId);
    case 'specific': {
      const ids = await resolveListedUserIds(storyId);
      return ids.has(viewerId);
    }
    case 'except': {
      if (!(await areFriends(viewerId, ownerId))) return false;
      const ids = await resolveListedUserIds(storyId);
      return !ids.has(viewerId);
    }
    default:
      return false;
  }
}

/**
 * SQL prefilter for the stories tray/feed query, same shape as
 * visibilitySqlForViewer() in lib/audience.ts. 'specific'/'except' rows are
 * passed through here and must be checked per-row with canViewStory()
 * afterward since list membership can't be expressed as a flat WHERE.
 */
export function storyVisibilitySqlForViewer(viewerId: number) {
  return {
    where: `(
      s.user_id = ?
      OR NOT EXISTS (
        SELECT 1 FROM blocks bl
        WHERE bl.scope = 'full'
          AND ((bl.blocker_id = ? AND bl.blocked_id = s.user_id)
           OR (bl.blocker_id = s.user_id AND bl.blocked_id = ?))
      )
    ) AND (
      s.visibility = 'public'
      OR s.user_id = ?
      OR (s.visibility = 'friends' AND EXISTS (
            SELECT 1 FROM friend_requests fr
            WHERE fr.status = 'accepted'
              AND ((fr.sender_id = ? AND fr.recipient_id = s.user_id)
                OR (fr.sender_id = s.user_id AND fr.recipient_id = ?))
          ))
      OR s.visibility IN ('specific','except')
    )`,
    params: [viewerId, viewerId, viewerId, viewerId, viewerId, viewerId] as any[],
  };
}
