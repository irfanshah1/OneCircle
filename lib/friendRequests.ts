import { query, queryOne } from './db';
import { isFullyBlocked } from './privacy';

export async function resolveUserId(idOrUsername: string): Promise<number | null> {
  if (/^\d+$/.test(idOrUsername)) return parseInt(idOrUsername, 10);
  const row = await queryOne('SELECT id FROM users WHERE username = ?', [idOrUsername]);
  return row ? row.id : null;
}

export type SendFriendRequestResult =
  | { ok: true; requestId: number; status: 'pending' }
  | { ok: false; error: string; status: 400 | 403 | 404 };

// Single source of truth for "send a friend request" - both
// POST /api/users/[id]/friend-request and POST /api/friends call this, so
// the two entry points (profile card vs. sidebar/suggestions) can never
// drift into different behavior again. Handles: block checks, re-sending
// after a prior cancel/decline (upsert, not a plain insert - the table has
// a UNIQUE KEY on (sender_id, recipient_id) so a plain insert throws on any
// row that already exists, even a stale cancelled one), and the
// notification that lets the recipient's pending list/bell pick it up.
export async function sendFriendRequest(
  senderId: number,
  targetId: number
): Promise<SendFriendRequestResult> {
  if (targetId === senderId) {
    return { ok: false, error: "You can't friend yourself", status: 400 };
  }

  if (await isFullyBlocked(senderId, targetId)) {
    return { ok: false, error: 'Unable to send friend request', status: 403 };
  }

  const existing = await queryOne(
    `SELECT id, status FROM friend_requests
     WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
     ORDER BY id DESC LIMIT 1`,
    [senderId, targetId, targetId, senderId]
  );

  if (existing && (existing.status === 'pending' || existing.status === 'accepted')) {
    return {
      ok: false,
      error: `A friend request already exists (${existing.status})`,
      status: 400,
    };
  }

  const result = await query(
    `INSERT INTO friend_requests (sender_id, recipient_id, status)
     VALUES (?, ?, 'pending')
     ON DUPLICATE KEY UPDATE status = 'pending', updated_at = NOW()`,
    [senderId, targetId]
  );

  await query(
    `INSERT INTO notifications (recipient_id, actor_id, type, created_at) VALUES (?, ?, 'friend_request', NOW())`,
    [targetId, senderId]
  ).catch(() => {});

  // With ON DUPLICATE KEY UPDATE, mysql2 only returns a non-zero insertId
  // when a brand-new row was created; when an existing (cancelled/declined)
  // row was revived instead, fall back to its known id.
  const requestId = (result as any).insertId || existing?.id;

  return { ok: true, requestId, status: 'pending' };
}
