import { query, queryOne } from './db';
import { canMessageUser } from './privacy';

export class ChatError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Returns the direct conversation id between viewerId and targetId,
 *  creating it (and checking message_privacy) if it doesn't exist yet. */
export async function getOrCreateDirectConversation(viewerId: number, targetId: number): Promise<number> {
  if (!targetId || targetId === viewerId) {
    throw new ChatError('A valid target user is required');
  }

  const target = await queryOne('SELECT id, message_privacy, status FROM users WHERE id = ?', [targetId]);
  if (!target || target.status !== 'active') throw new ChatError('User not found', 404);

  const allowed = await canMessageUser(viewerId, targetId, target.message_privacy || 'everyone');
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
      `INSERT INTO conversation_participants (conversation_id, user_id, role, joined_at) VALUES
       (?, ?, 'member', NOW()), (?, ?, 'member', NOW())`,
      [convoId, viewerId, convoId, targetId]
    );
    return convoId;
  }

  await query(`UPDATE conversation_participants SET left_at = NULL WHERE conversation_id = ? AND user_id IN (?, ?)`, [
    convo.id,
    viewerId,
    targetId,
  ]);
  return convo.id;
}
