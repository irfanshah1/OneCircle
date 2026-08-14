import { query, queryUnprepared } from './db';
import { canViewField } from './privacy';

export interface SuggestionRow {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  last_active_at: string | null;
  mutual_count: number;
  similarity_count?: number;
  match_reasons?: string[];
}

/** Raw row shape before the avatar privacy pass strips fields the viewer
 *  isn't allowed to see - never returned to a route handler directly. */
interface RawSuggestionRow extends SuggestionRow {
  is_private: number;
  avatar_privacy: 'public' | 'friends' | 'only_me' | null;
}

// Profile fields used for "similarity" matching, and the human-readable
// label each produces when the viewer and a candidate share the same
// (non-empty) value. Order here is also the order reasons are shown in.
const SIMILARITY_FIELDS: { column: string; label: (value: string) => string }[] = [
  { column: 'university', label: (v) => `Also went to ${v}` },
  { column: 'college', label: (v) => `Also went to ${v}` },
  { column: 'high_school', label: (v) => `Also went to ${v}` },
  { column: 'job_title', label: (v) => `Also works as ${v}` },
  { column: 'workplace', label: (v) => `Also works at ${v}` },
  { column: 'current_city', label: (v) => `Lives in ${v}` },
  { column: 'hometown', label: (v) => `From ${v}` },
];

/**
 * "People you may know": ranked using two signals combined —
 *  1) mutual friends (friends of the viewer's friends), and
 *  2) profile similarity (shared university/college/high school,
 *     job title/workplace, current city, or hometown, from
 *     user_profile_details) — but only
 *     when the candidate's own privacy setting for that category
 *     (work_education_privacy / places_privacy) isn't 'only_me'.
 *
 * A candidate needs at least one of the two signals to show up at all.
 * Mutual friends are weighted higher than a single shared attribute, and
 * candidates are excluded the same way canSendFriendRequest()/areFriends()
 * exclude them elsewhere: the viewer, existing friends, anyone with a
 * pending/accepted request either direction, blocked users (either
 * direction), admins, and accounts with friend requests turned off.
 */
export async function getFriendSuggestions(userId: number, limit = 10): Promise<SuggestionRow[]> {
  const rows = (await queryUnprepared(
    `WITH my_friends AS (
       SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS friend_id
       FROM friend_requests
       WHERE status = 'accepted' AND (sender_id = ? OR recipient_id = ?)
     ),
     mutual AS (
       SELECT candidate_id, COUNT(*) AS mutual_count
       FROM (
         SELECT CASE WHEN fr2.sender_id = my_friends.friend_id THEN fr2.recipient_id ELSE fr2.sender_id END AS candidate_id
         FROM my_friends
         JOIN friend_requests fr2
           ON fr2.status = 'accepted'
           AND (fr2.sender_id = my_friends.friend_id OR fr2.recipient_id = my_friends.friend_id)
       ) t
       GROUP BY candidate_id
     ),
     me AS (
       SELECT university, college, high_school, job_title, workplace, current_city, hometown
       FROM user_profile_details WHERE user_id = ?
     ),
     similar AS (
       SELECT upd.user_id AS candidate_id,
         (CASE WHEN me.university IS NOT NULL AND me.university <> '' AND upd.university = me.university THEN 1 ELSE 0 END) AS m_university,
         (CASE WHEN me.college IS NOT NULL AND me.college <> '' AND upd.college = me.college THEN 1 ELSE 0 END) AS m_college,
         (CASE WHEN me.high_school IS NOT NULL AND me.high_school <> '' AND upd.high_school = me.high_school THEN 1 ELSE 0 END) AS m_high_school,
         (CASE WHEN me.job_title IS NOT NULL AND me.job_title <> '' AND upd.job_title = me.job_title THEN 1 ELSE 0 END) AS m_job_title,
         (CASE WHEN me.workplace IS NOT NULL AND me.workplace <> '' AND upd.workplace = me.workplace THEN 1 ELSE 0 END) AS m_workplace,
         (CASE WHEN me.current_city IS NOT NULL AND me.current_city <> '' AND upd.current_city = me.current_city THEN 1 ELSE 0 END) AS m_current_city,
         (CASE WHEN me.hometown IS NOT NULL AND me.hometown <> '' AND upd.hometown = me.hometown THEN 1 ELSE 0 END) AS m_hometown
       FROM user_profile_details upd
       CROSS JOIN me
       WHERE upd.user_id != ?
     ),
     similar_scored AS (
       SELECT candidate_id,
         ((CASE WHEN work_education_privacy_ok THEN m_university ELSE 0 END)
          + (CASE WHEN work_education_privacy_ok THEN m_college ELSE 0 END)
          + (CASE WHEN work_education_privacy_ok THEN m_high_school ELSE 0 END)
          + (CASE WHEN work_education_privacy_ok THEN m_job_title ELSE 0 END)
          + (CASE WHEN work_education_privacy_ok THEN m_workplace ELSE 0 END)
          + (CASE WHEN places_privacy_ok THEN m_current_city ELSE 0 END)
          + (CASE WHEN places_privacy_ok THEN m_hometown ELSE 0 END)) AS similarity_count
       FROM (
         SELECT s.*, (upd_priv.work_education_privacy != 'only_me') AS work_education_privacy_ok,
                (upd_priv.places_privacy != 'only_me') AS places_privacy_ok
         FROM similar s
         JOIN user_profile_details upd_priv ON upd_priv.user_id = s.candidate_id
       ) x
     ),
     similar_agg AS (
       SELECT candidate_id, similarity_count FROM similar_scored WHERE similarity_count > 0
     ),
     candidates AS (
       -- TEMP: mutual-friend/similarity requirement disabled so all active
       -- users are eligible for suggestions (small user base). Revert to
       -- the mutual/similar UNION below once there are enough users for it
       -- to produce meaningful results.
       -- SELECT candidate_id FROM mutual
       -- UNION
       -- SELECT candidate_id FROM similar_agg
       SELECT id AS candidate_id FROM users WHERE id != ?
     )
     SELECT candidate.id, candidate.username, candidate.display_name, candidate.avatar_url,
            candidate.last_active_at, candidate.is_private, candidate.avatar_privacy,
            COALESCE(mutual.mutual_count, 0) AS mutual_count,
            COALESCE(similar_agg.similarity_count, 0) AS similarity_count
     FROM candidates
     JOIN users candidate ON candidate.id = candidates.candidate_id
     LEFT JOIN mutual ON mutual.candidate_id = candidate.id
     LEFT JOIN similar_agg ON similar_agg.candidate_id = candidate.id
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
     ORDER BY (COALESCE(mutual.mutual_count, 0) * 2 + COALESCE(similar_agg.similarity_count, 0)) DESC,
              mutual_count DESC,
              candidate.last_active_at DESC
     LIMIT ?`,
    [userId, userId, userId, userId, userId, userId, userId, userId, userId, userId, userId, limit]
  )) as RawSuggestionRow[];

  if (rows.length === 0) return rows;

  // Same rule the profile page itself uses (canViewField): a suggestion
  // card is still a "view" of that person's avatar, and their privacy
  // setting doesn't stop applying just because they showed up in a list
  // instead of on their own profile. This was the actual bug reported -
  // a friends-only, locked avatar was rendering (and linkable/downloadable)
  // straight out of this endpoint regardless of what the owner had set.
  await Promise.all(
    rows.map(async (r) => {
      const allowed = await canViewField(userId, { id: r.id, is_private: r.is_private, avatar_privacy: r.avatar_privacy || undefined }, 'avatar');
      if (!allowed) r.avatar_url = null;
      // Suggestions are, by construction, people who are NOT already the
      // viewer's friend (candidates exclude pending/accepted requests) -
      // active status is friends-only, so it can never be shown here.
      r.last_active_at = null;
    })
  );

  // Second pass: fetch the actual matching field values (viewer's + each
  // suggested candidate's) so we can attach readable reasons like "Also
  // went to MIST" / "Lives in Dhaka" instead of just a bare count.
  const candidateIds = rows.filter((r) => r.similarity_count > 0).map((r) => r.id);
  const reasonsById: Record<number, string[]> = {};
  if (candidateIds.length > 0) {
    const placeholders = candidateIds.map(() => '?').join(',');
    const [meRows, candRows] = await Promise.all([
      query(
        `SELECT university, college, high_school, job_title, workplace, current_city, hometown FROM user_profile_details WHERE user_id = ?`,
        [userId]
      ) as Promise<any[]>,
      query(
        `SELECT upd.user_id, upd.university, upd.college, upd.high_school, upd.job_title, upd.workplace, upd.current_city, upd.hometown,
                upd.work_education_privacy, upd.places_privacy
         FROM user_profile_details upd
         WHERE upd.user_id IN (${placeholders})`,
        candidateIds
      ) as Promise<any[]>,
    ]);
    const me = meRows[0];
    const PLACES_COLUMNS = new Set(['current_city', 'hometown']);
    if (me) {
      for (const c of candRows) {
        const reasons: string[] = [];
        const eduOk = c.work_education_privacy !== 'only_me';
        const placesOk = c.places_privacy !== 'only_me';
        for (const { column, label } of SIMILARITY_FIELDS) {
          const isEdu = !PLACES_COLUMNS.has(column);
          if (isEdu && !eduOk) continue;
          if (!isEdu && !placesOk) continue;
          const meVal = me[column];
          const candVal = c[column];
          if (meVal && candVal && meVal === candVal) reasons.push(label(meVal));
        }
        if (reasons.length) reasonsById[c.user_id] = reasons;
      }
    }
  }

  for (const r of rows) {
    if (reasonsById[r.id]) r.match_reasons = reasonsById[r.id];
  }
  // Strip the raw privacy-check inputs before handing rows back to the
  // route - they did their job above and have no reason to reach the client.
  return rows.map(({ is_private, avatar_privacy, ...rest }) => rest);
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