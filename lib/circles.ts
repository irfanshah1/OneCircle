import { query, queryOne } from './db';

export type CircleType = 'community' | 'educational' | 'business';
export type CirclePrivacy = 'public' | 'private' | 'secret';
export type CircleRole = 'owner' | 'admin' | 'moderator' | 'member';
export type MemberStatus = 'active' | 'pending' | 'banned';

export interface Membership {
  role: CircleRole;
  status: MemberStatus;
}

/** Active membership row for a user in a circle, or null if none/not active. */
export async function getMembership(circleId: number, userId: number): Promise<Membership | null> {
  if (!userId) return null;
  const row = await queryOne(
    'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
    [circleId, userId]
  );
  return row ? { role: row.role, status: row.status } : null;
}

export function isStaffRole(role: CircleRole | undefined | null) {
  return role === 'owner' || role === 'admin' || role === 'moderator';
}

export function isAdminRole(role: CircleRole | undefined | null) {
  return role === 'owner' || role === 'admin';
}

/** Can this user see the circle exists / view its About, member list, etc. */
export async function canViewCircle(circleId: number, viewerId: number) {
  const circle = await queryOne(
    'SELECT id, privacy FROM circles WHERE id = ? AND is_deleted = 0',
    [circleId]
  );
  if (!circle) return { allowed: false, circle: null, membership: null };
  const membership = await getMembership(circleId, viewerId);
  const activeMember = !!membership && membership.status === 'active';

  if (circle.privacy === 'public' || circle.privacy === 'private') {
    return { allowed: true, circle, membership };
  }
  // secret: only active members can see it at all
  return { allowed: activeMember, circle, membership };
}

/** Can this user view posts inside the circle. */
export async function canViewCirclePosts(circle: { privacy: CirclePrivacy }, membership: Membership | null) {
  if (circle.privacy === 'public') return true;
  return !!membership && membership.status === 'active';
}

/** Recomputes and persists circles.member_count from circle_members. */
export async function refreshMemberCount(circleId: number) {
  await query(
    `UPDATE circles SET member_count = (
       SELECT COUNT(*) FROM circle_members WHERE circle_id = ? AND status = 'active'
     ) WHERE id = ?`,
    [circleId, circleId]
  );
}

export async function logActivity(
  circleId: number,
  userId: number,
  activityType: string,
  refType?: string,
  refId?: number
) {
  try {
    await query(
      'INSERT INTO circle_activity (circle_id, user_id, activity_type, ref_type, ref_id) VALUES (?, ?, ?, ?, ?)',
      [circleId, userId, activityType, refType || null, refId || null]
    );
  } catch {
    // never block the caller's main action on an activity-log failure
  }
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 100) || 'circle'
  );
}

export async function uniqueSlug(base: string): Promise<string> {
  let slug = slugify(base);
  let i = 0;
  // small bounded loop - collisions on a random slug are rare
  while (await queryOne('SELECT id FROM circles WHERE slug = ?', [slug])) {
    i += 1;
    slug = `${slugify(base)}-${i}`;
    if (i > 50) {
      slug = `${slugify(base)}-${Date.now()}`;
      break;
    }
  }
  return slug;
}
