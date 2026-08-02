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
