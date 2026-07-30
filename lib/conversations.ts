import { query, queryOne } from './db';
import { areFriends, canMessageUser } from './privacy';

export class ChatError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Returns the direct conversation id between viewerId and targetId,
 *  creating it (and checking message_privacy) if it doesn't exist yet.
 *  When the pair aren't friends yet (message_privacy allowed it via
 *  'everyone' or 'friends_of_friends'), the *recipient's* row is flagged
 *  as a pending message request until they accept it or reply. */
export async function getOrCreateDirectConversation(viewerId: number, targetId: number): Promise<number> {
  if (!targetId || targetId === viewerId) {
    throw new ChatError('A valid target user is required');
  }

  const target = await queryOne('SELECT id, message_privacy, status FROM users WHERE id = ?', [targetId]);
  if (!target || target.status !== 'active') throw new ChatError('User not found', 404);

  const isFriend = await areFriends(viewerId, targetId);
  const allowed = isFriend || (await canMessageUser(viewerId, targetId, target.message_privacy || 'everyone'));
  if (!allowed) throw new ChatError('This person is not accepting messages from you', 403);

  const directKey = [viewerId, targetId].sort((a, b) => a - b).join('_');
  let convo = await queryOne(`SELECT id FROM conversations WHERE type = 'direct' AND direct_key = ?`, [directKey]);

  if (!convo) {
    const uuid = `${Math.random().toString(16).slice(2, 6)}-${Math.random()
      .toString(16)
      .slice(2, 8)}-${Math.random().toString(16).slice(2, 9)}`;
    const result = await query(
      `INSERT INTO conversations (uuid, type, direct_key, created_by, created_at, updated_at)
       VALUES (?, 'direct', ?, ?, NOW(), NOW())`,
      [uuid, directKey, viewerId]
    );
    const convoId = (result as any).insertId;
    await query(
      `INSERT INTO conversation_participants (conversation_id, user_id, role, is_request, joined_at) VALUES
       (?, ?, 'member', 0, NOW()), (?, ?, 'member', ?, NOW())`,
      [convoId, viewerId, convoId, targetId, isFriend ? 0 : 1]
    );
    return convoId;
  }

  // Reopening an existing thread (e.g. after a soft-delete) never re-flags
  // it as a request; becoming friends since it was created also clears any
  // stale pending flag left on either side.
  await query(
    `UPDATE conversation_participants SET left_at = NULL${isFriend ? ', is_request = 0' : ''}
     WHERE conversation_id = ? AND user_id IN (?, ?)`,
    [convo.id, viewerId, targetId]
  );
  return convo.id;
}