import { query } from './db';

export interface SuggestionRow {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  last_active_at: string | null;
  mutual_count: number;
}

/**
 * "People you may know": friends of the viewer's friends, ranked by how
 * many mutual friends they share with the viewer. Excludes the viewer,
 * existing friends, anyone with a pending/accepted request either
 * direction, blocked users (either direction), admins, and accounts that
 * have friend requests turned off entirely — mirrors the same exclusions
 * canSendFriendRequest()/areFriends() already enforce elsewhere.
 */
export async function getFriendSuggestions(userId: number, limit = 10): Promise<SuggestionRow[]> {
  const rows = (await query(
    `SELECT candidate.id, candidate.username, candidate.display_name, candidate.avatar_url,
            candidate.last_active_at, COUNT(*) AS mutual_count
     FROM (
       SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS friend_id
       FROM friend_requests
       WHERE status = 'accepted' AND (sender_id = ? OR recipient_id = ?)
     ) AS my_friends
     JOIN friend_requests fr2
       ON fr2.status = 'accepted'
       AND (fr2.sender_id = my_friends.friend_id OR fr2.recipient_id = my_friends.friend_id)
     JOIN users candidate
       ON candidate.id = CASE WHEN fr2.sender_id = my_friends.friend_id THEN fr2.recipient_id ELSE fr2.sender_id END
     WHERE candidate.id != ?
       AND candidate.status = 'active'
       AND candidate.role != 'admin'
       AND candidate.friend_request_privacy != 'no_one'
       AND NOT EXISTS (
         SELECT 1 FROM friend_requests fr3
         WHERE fr3.status IN ('pending', 'accepted')
           AND ((fr3.sender_id = ? AND fr3.recipient_id = candidate.id)
             OR (fr3.sender_id = candidate.id AND fr3.recipient_id = ?))
       )
       AND NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = ? AND b.blocked_id = candidate.id)
            OR (b.blocker_id = candidate.id AND b.blocked_id = ?)
       )
     GROUP BY candidate.id, candidate.username, candidate.display_name, candidate.avatar_url, candidate.last_active_at
     ORDER BY mutual_count DESC, candidate.last_active_at DESC
     LIMIT ?`,
    [userId, userId, userId, userId, userId, userId, userId, userId, limit]
  )) as any[];
  return rows;
}

/**
 * Batch mutual-friend counts between viewerId and each id in otherIds —
 * one query instead of N, for annotating a friend list or request list
 * with "X mutual friends" without a query per row.
 */
export async function getMutualCountsMap(
  viewerId: number,
  otherIds: number[]
): Promise<Record<number, number>> {
  if (!otherIds.length) return {};
  const placeholders = otherIds.map(() => '?').join(',');
  const rows = (await query(
    `SELECT other.id AS other_id, COUNT(*) AS mutual_count
     FROM (
       SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS friend_id
       FROM friend_requests WHERE status = 'accepted' AND (sender_id = ? OR recipient_id = ?)
     ) AS my_friends
     JOIN (SELECT id FROM users WHERE id IN (${placeholders})) AS other ON other.id != ?
     JOIN friend_requests fr2
       ON fr2.status = 'accepted'
       AND ((fr2.sender_id = my_friends.friend_id AND fr2.recipient_id = other.id)
         OR (fr2.recipient_id = my_friends.friend_id AND fr2.sender_id = other.id))
     GROUP BY other.id`,
    [viewerId, viewerId, viewerId, ...otherIds, viewerId]
  )) as any[];

  const map: Record<number, number> = {};
  for (const r of rows) map[r.other_id] = Number(r.mutual_count);
  return map;
}
