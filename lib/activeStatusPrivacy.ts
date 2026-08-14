import { query } from './db';
import { areFriends } from './privacy';

// Active status has exactly four states - there is deliberately no
// "everyone" option. It defaults to friends-only for every account (not
// off, and never public), and can only be narrowed from there:
//   - 'friends'        (default) visible to all friends
//   - 'some_friends'    visible only to the friends picked in the exception list
//   - 'except_friends'  visible to all friends EXCEPT the picked exceptions
//   - 'off'             hidden from everyone, including all friends
export type ActiveStatusPrivacy = 'off' | 'friends' | 'some_friends' | 'except_friends';

/** The default every account gets until they explicitly change it in
 *  Settings > Privacy. Friends-only, never public. */
export const DEFAULT_ACTIVE_STATUS_PRIVACY: ActiveStatusPrivacy = 'friends';

/**
 * Whether `viewerId` is allowed to see `ownerId`'s last_active_at / online
 * dot, given `ownerId`'s active_status_privacy setting. Non-friends never
 * see it, no matter the setting - there is no public/"everyone" mode.
 * Owners always see their own.
 *
 * Use this for single-profile lookups; prefer `filterLastActive` below for
 * lists so you're not doing N separate friendship + exception queries.
 */
export async function canViewActiveStatus(
  viewerId: number,
  ownerId: number,
  privacy: ActiveStatusPrivacy | null | undefined
): Promise<boolean> {
  if (!viewerId || !ownerId) return false;
  if (viewerId === ownerId) return true;
  const mode = privacy || DEFAULT_ACTIVE_STATUS_PRIVACY;
  if (mode === 'off') return false;
  if (!(await areFriends(viewerId, ownerId))) return false;
  if (mode === 'friends') return true;

  const row = await query(
    'SELECT 1 AS x FROM active_status_exceptions WHERE user_id = ? AND target_id = ?',
    [ownerId, viewerId]
  ) as any[];
  const inList = row.length > 0;
  return mode === 'some_friends' ? inList : !inList; // except_friends
}

interface HasLastActive {
  id?: number;
  [key: string]: any;
}

/**
 * Batch-nulls out a `last_active_at`-shaped field on every row the viewer
 * isn't allowed to see, in a constant number of queries regardless of list
 * size. Rows must carry the owning user's id under `idKey` (default 'id')
 * and the raw timestamp under `activeKey` (default 'last_active_at').
 *
 * Pass `privacyKey` if the row already carries the owner's
 * active_status_privacy (saves a query); otherwise it's looked up here.
 */
export async function filterLastActive<T extends HasLastActive>(
  viewerId: number,
  rows: T[],
  opts: { idKey?: string; activeKey?: string; privacyKey?: string } = {}
): Promise<T[]> {
  const idKey = opts.idKey || 'id';
  const activeKey = opts.activeKey || 'last_active_at';
  if (!rows.length) return rows;

  const ownerIds = Array.from(
    new Set(rows.map((r) => r[idKey]).filter((v) => v != null && v !== viewerId))
  );
  if (!ownerIds.length) return rows;

  let privacyMap = new Map<number, ActiveStatusPrivacy>();
  if (opts.privacyKey) {
    for (const r of rows) {
      if (r[idKey] != null) privacyMap.set(r[idKey], (r[opts.privacyKey!] || DEFAULT_ACTIVE_STATUS_PRIVACY) as ActiveStatusPrivacy);
    }
  } else {
    const placeholders = ownerIds.map(() => '?').join(',');
    const privRows = (await query(
      `SELECT id, active_status_privacy FROM users WHERE id IN (${placeholders})`,
      ownerIds
    )) as any[];
    privacyMap = new Map(privRows.map((r) => [r.id, (r.active_status_privacy || DEFAULT_ACTIVE_STATUS_PRIVACY) as ActiveStatusPrivacy]));
  }

  // Only bother with friendship/exception lookups for owners who have the
  // setting turned all the way off - everything else ('friends',
  // 'some_friends', 'except_friends') needs the friendship/exception check.
  const candidateIds = ownerIds.filter((id) => (privacyMap.get(id) || DEFAULT_ACTIVE_STATUS_PRIVACY) !== 'off');
  const friendSet = new Set<number>();
  const exceptionSet = new Set<number>();

  if (viewerId && candidateIds.length) {
    const placeholders = candidateIds.map(() => '?').join(',');
    const friendRows = (await query(
      `SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS other_id
       FROM friend_requests
       WHERE status = 'accepted'
         AND ((sender_id = ? AND recipient_id IN (${placeholders}))
           OR (recipient_id = ? AND sender_id IN (${placeholders})))`,
      [viewerId, viewerId, ...candidateIds, viewerId, ...candidateIds]
    )) as any[];
    for (const r of friendRows) friendSet.add(r.other_id);

    const exceptionRows = (await query(
      `SELECT user_id FROM active_status_exceptions WHERE target_id = ? AND user_id IN (${placeholders})`,
      [viewerId, ...candidateIds]
    )) as any[];
    for (const r of exceptionRows) exceptionSet.add(r.user_id);
  }

  return rows.map((r) => {
    const ownerId = r[idKey];
    if (ownerId == null || ownerId === viewerId) return r;
    const mode = privacyMap.get(ownerId) || DEFAULT_ACTIVE_STATUS_PRIVACY;
    let visible = false;
    if (mode !== 'off' && friendSet.has(ownerId)) {
      if (mode === 'friends') visible = true;
      else if (mode === 'some_friends') visible = exceptionSet.has(ownerId);
      else if (mode === 'except_friends') visible = !exceptionSet.has(ownerId);
    }
    return visible ? r : { ...r, [activeKey]: null };
  });
}
