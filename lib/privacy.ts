import { query, queryOne } from './db';

export type Audience = 'public' | 'friends' | 'only_me';

export interface PrivacyProfile {
  id: number;
  is_private: number | boolean;
  role?: string;
  avatar_privacy?: Audience;
  cover_privacy?: Audience;
  bio_privacy?: Audience;
  friends_list_privacy?: Audience;
  friend_request_privacy?: 'everyone' | 'friends_of_friends' | 'no_one';
  accept_follow_requests?: number | boolean;
}

const FIELD_PRIVACY_KEYS = ['avatar', 'cover', 'bio', 'friends_list'] as const;
type FieldKey = (typeof FIELD_PRIVACY_KEYS)[number];

export function isPrivate(profile: PrivacyProfile): boolean {
  return !!profile.is_private;
}

/**
 * A block can be scoped:
 *  - 'full'    (set from the Profile / "..." menu): the blocked person
 *              can't see the profile, its posts, or message/comment - a
 *              direct profile link should read as "not available".
 *  - 'message' (set from Messenger): only messaging + commenting are
 *              blocked. Profile and posts (and reacting to them) still
 *              work normally in both directions.
 * Returns the strictest scope in effect between the two users (checking
 * both directions), or null if neither has blocked the other.
 */
export async function getBlockScope(userAId: number, userBId: number): Promise<'full' | 'message' | null> {
  if (!userAId || !userBId || userAId === userBId) return null;
  const rows = (await query(
    `SELECT scope FROM blocks
     WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`,
    [userAId, userBId, userBId, userAId]
  )) as { scope: 'full' | 'message' }[];
  if (rows.some((r) => r.scope === 'full')) return 'full';
  if (rows.length > 0) return 'message';
  return null;
}

/** Profile, posts, comments, and messaging are all off-limits. */
export async function isFullyBlocked(userAId: number, userBId: number): Promise<boolean> {
  return (await getBlockScope(userAId, userBId)) === 'full';
}

/** Messaging and commenting are off-limits (true for either a 'message'
 *  or a 'full' block) - profile/posts/reactions are unaffected by this
 *  check alone; pair it with isFullyBlocked() wherever a full block
 *  should also hide the content itself. */
export async function isMessageBlocked(userAId: number, userBId: number): Promise<boolean> {
  return (await getBlockScope(userAId, userBId)) !== null;
}

/** Mirrors FriendRequest::areFriends() — an accepted row either direction. */
export async function areFriends(viewerId: number, profileId: number): Promise<boolean> {
  if (!viewerId || viewerId === profileId) return viewerId === profileId;
  const row = await queryOne(
    `SELECT 1 AS x FROM friend_requests
     WHERE status = 'accepted' AND ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?))`,
    [viewerId, profileId, profileId, viewerId]
  );
  return !!row;
}

/** Mirrors FriendRequest::mutualFriendCount() > 0 used by canSendFriendRequest. */
export async function hasMutualFriend(viewerId: number, profileId: number): Promise<boolean> {
  const row = await queryOne(
    `SELECT COUNT(*) AS c FROM friend_requests fr1
     JOIN friend_requests fr2
       ON (fr2.sender_id = fr1.sender_id OR fr2.recipient_id = fr1.sender_id
           OR fr2.sender_id = fr1.recipient_id OR fr2.recipient_id = fr1.recipient_id)
     WHERE fr1.status = 'accepted' AND fr2.status = 'accepted'
       AND (fr1.sender_id = ? OR fr1.recipient_id = ?)
       AND (fr2.sender_id = ? OR fr2.recipient_id = ?)
       AND fr1.id != fr2.id`,
    [viewerId, viewerId, profileId, profileId]
  );
  return !!row && Number(row.c) > 0;
}

/**
 * Whether viewerId may see the whole profile (posts/counts). True for the
 * owner, true for public accounts, otherwise only accepted friends.
 */
export async function canViewFullProfile(viewerId: number, profile: PrivacyProfile): Promise<boolean> {
  if (viewerId === profile.id) return true;
  if (!isPrivate(profile)) return true;
  return areFriends(viewerId, profile.id);
}

/**
 * Facebook-style per-field audience for 'avatar' | 'cover' | 'bio' | 'friends_list'.
 * A locked account can never expose a field wider than "friends" even if the
 * field's own audience is "public".
 */
export async function canViewField(
  viewerId: number,
  profile: PrivacyProfile,
  field: FieldKey
): Promise<boolean> {
  if (viewerId === profile.id) return true;
  if (!FIELD_PRIVACY_KEYS.includes(field)) return true;

  let audience: Audience = (profile[`${field}_privacy` as keyof PrivacyProfile] as Audience) || 'public';
  if (!['public', 'friends', 'only_me'].includes(audience)) audience = 'public';
  if (isPrivate(profile) && audience === 'public') audience = 'friends';

  if (audience === 'only_me') return false;
  if (audience === 'friends') return areFriends(viewerId, profile.id);
  return true;
}

/**
 * Batch version of the avatar half of canViewField(), for lists of other
 * users (comment authors, reactors, circle members, search/suggestion
 * results, etc). A hover card or a reactor list is still a "view" of that
 * person exactly like visiting their profile is, so the same privacy
 * setting has to apply there too - this just does it in O(1) friend-lookup
 * queries for the whole list instead of one areFriends() round trip per
 * row, so it's cheap enough to use on any list endpoint.
 *
 * Rows must already carry `id`, `is_private`, and `avatar_privacy` (a
 * normal JOIN against users covers this). Returns the set of ids the
 * viewer is allowed to see the avatar of.
 */
export async function batchCanViewAvatar(
  viewerId: number,
  subjects: { id: number; is_private?: number | boolean | null; avatar_privacy?: string | null }[]
): Promise<Set<number>> {
  const allowed = new Set<number>();
  const needsFriendCheck: number[] = [];

  for (const s of subjects) {
    if (s.id === viewerId) {
      allowed.add(s.id);
      continue;
    }
    let audience: Audience = (s.avatar_privacy as Audience) || 'public';
    if (!['public', 'friends', 'only_me'].includes(audience)) audience = 'public';
    if (isPrivate({ id: s.id, is_private: s.is_private }) && audience === 'public') audience = 'friends';
    if (audience === 'only_me') continue;
    if (audience === 'public') {
      allowed.add(s.id);
      continue;
    }
    needsFriendCheck.push(s.id);
  }

  if (needsFriendCheck.length > 0) {
    const placeholders = needsFriendCheck.map(() => '?').join(',');
    const rows = (await query(
      `SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS other_id
       FROM friend_requests
       WHERE status = 'accepted'
         AND ((sender_id = ? AND recipient_id IN (${placeholders}))
           OR (recipient_id = ? AND sender_id IN (${placeholders})))`,
      [viewerId, viewerId, ...needsFriendCheck, viewerId, ...needsFriendCheck]
    )) as { other_id: number }[];
    for (const r of rows) allowed.add(r.other_id);
  }

  return allowed;
}

/**
 * Mutates `rows` in place: nulls out `avatarField` (default `avatar_url`)
 * on any row the viewer isn't allowed to see per batchCanViewAvatar, and
 * removes the raw `is_private`/`avatar_privacy` columns so they never
 * reach the client (they're only needed for this check).
 */
export async function stripPrivateAvatars<T extends { id: number; is_private?: any; avatar_privacy?: any; [k: string]: any }>(
  viewerId: number,
  rows: T[],
  avatarField: string = 'avatar_url'
): Promise<void> {
  if (rows.length === 0) return;
  const allowed = await batchCanViewAvatar(viewerId, rows);
  for (const r of rows) {
    const row = r as Record<string, any>;
    if (!allowed.has(row.id)) row[avatarField] = null;
    delete row.is_private;
    delete row.avatar_privacy;
  }
}
/**
 * Locked (private) accounts can't post/story Public - mirrors Facebook's
 * "You've locked your profile" gate. Downgrades a 'public' visibility to
 * 'friends' for a locked user; every other visibility passes through
 * untouched. This is the server-side source of truth - AudienceSelector's
 * `disablePublic` prop only mirrors it in the UI, so this must be called
 * from every post/story create (and edit) route regardless of what the
 * client sent.
 */
export function clampAudienceForLockedUser<V extends string>(isLocked: boolean, visibility: V): V {
  if (isLocked && (visibility as unknown as string) === 'public') {
    return 'friends' as unknown as V;
  }
  return visibility;
}

export function canShowFollowButton(profile: PrivacyProfile): boolean {
  if ((profile.role || 'user') === 'admin') return true;
  return !!profile.accept_follow_requests && !isPrivate(profile);
}

export async function canSendFriendRequest(viewerId: number, profile: PrivacyProfile): Promise<boolean> {
  if (viewerId === profile.id) return false;
  if ((profile.role || 'user') === 'admin') return false;
  const setting = profile.friend_request_privacy || 'everyone';
  if (setting === 'no_one') return false;
  if (setting === 'friends_of_friends') return hasMutualFriend(viewerId, profile.id);
  return true;
}

/** Whether viewerId is allowed to start a new DM thread with a user whose
 *  message_privacy is `setting`. Already-friends can always message each
 *  other regardless of setting. */
export async function canMessageUser(
  viewerId: number,
  targetId: number,
  setting: 'everyone' | 'friends_of_friends' | 'no_one'
): Promise<boolean> {
  if (viewerId === targetId) return false;
  if (await areFriends(viewerId, targetId)) return true;
  if (setting === 'everyone') return true;
  if (setting === 'friends_of_friends') return hasMutualFriend(viewerId, targetId);
  return false;
}
