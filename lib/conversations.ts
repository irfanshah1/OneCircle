import crypto from 'crypto';
import { query, queryOne } from './db';
import { canMessageUser, areFriends, isMessageBlocked } from './privacy';

export class ChatError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const PUBLIC_ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const PUBLIC_ID_LENGTH = 16;

/** Random 16-char lowercase-alphanumeric id used in conversation URLs
 *  instead of the sequential numeric primary key. */
function generatePublicId(): string {
  const bytes = crypto.randomBytes(PUBLIC_ID_LENGTH);
  let id = '';
  for (let i = 0; i < PUBLIC_ID_LENGTH; i++) {
    id += PUBLIC_ID_ALPHABET[bytes[i] % PUBLIC_ID_ALPHABET.length];
  }
  return id;
}

/** Resolves a conversation's internal numeric id from its public URL id.
 *  Returns null if it doesn't exist - callers should treat that as a 404,
 *  same as an unknown numeric id would have been. */
export async function getConversationIdByPublicId(publicId: string): Promise<number | null> {
  if (!publicId || !/^[a-z0-9]{16}$/.test(publicId)) return null;
  const row = await queryOne('SELECT id FROM conversations WHERE public_id = ?', [publicId]);
  return row?.id ?? null;
}

/** Returns the direct conversation's {id, publicId} between viewerId and
 *  targetId, creating it (and checking message_privacy) if it doesn't
 *  exist yet. */
export async function getOrCreateDirectConversation(
  viewerId: number,
  targetId: number
): Promise<{ id: number; publicId: string }> {
  if (!targetId || targetId === viewerId) {
    throw new ChatError('A valid target user is required');
  }

  const target = await queryOne('SELECT id, message_privacy, status FROM users WHERE id = ?', [targetId]);
  if (!target || target.status !== 'active') throw new ChatError('User not found', 404);

  // canMessageUser() only checks the target's message_privacy setting - it
  // had no idea a block existed, so a blocked user could still open a DM
  // thread (or the blocker could accidentally message someone who blocked
  // them) as long as message_privacy happened to allow it.
  if (await isMessageBlocked(viewerId, targetId)) {
    throw new ChatError('You cannot message this person', 403);
  }

  const allowed = await canMessageUser(viewerId, targetId, target.message_privacy || 'everyone');
  if (!allowed) throw new ChatError('This person is not accepting messages from you', 403);

  const directKey = [viewerId, targetId].sort((a, b) => a - b).join('_');
  let convo = await queryOne(`SELECT id, public_id FROM conversations WHERE type = 'direct' AND direct_key = ?`, [
    directKey,
  ]);

  if (!convo) {
    const uuid = `${Math.random().toString(16).slice(2, 6)}-${Math.random()
      .toString(16)
      .slice(2, 8)}-${Math.random().toString(16).slice(2, 9)}`;

    // Collisions at 16 chars from a 36-symbol alphabet are astronomically
    // unlikely, but the column is unique-indexed so retry a couple of
    // times rather than ever letting one crash the request.
    let publicId = generatePublicId();
    let insertId: number | null = null;
    for (let attempt = 0; attempt < 3 && insertId === null; attempt++) {
      try {
        const result = await query(
          `INSERT INTO conversations (uuid, public_id, type, direct_key, created_by, created_at, updated_at)
           VALUES (?, ?, 'direct', ?, ?, NOW(), NOW())`,
          [uuid, publicId, directKey, viewerId]
        );
        insertId = (result as any).insertId;
      } catch (e: any) {
        if (e?.code === 'ER_DUP_ENTRY' && attempt < 2) {
          publicId = generatePublicId();
          continue;
        }
        throw e;
      }
    }

    await query(
      `INSERT INTO conversation_participants (conversation_id, user_id, role, joined_at) VALUES
       (?, ?, 'member', NOW()), (?, ?, 'member', NOW())`,
      [insertId, viewerId, insertId, targetId]
    );

    // If they're not friends yet, this thread is a "message request" from
    // the target's point of view - it shows in their Requests tab until
    // they reply/accept, same as Instagram. The sender's own copy is never
    // a request for themselves.
    const alreadyFriends = await areFriends(viewerId, targetId);
    if (!alreadyFriends) {
      await query(
        `UPDATE conversation_participants SET is_request = 1 WHERE conversation_id = ? AND user_id = ?`,
        [insertId, targetId]
      );
    }

    return { id: insertId as number, publicId };
  }

  // Only the viewer's own row is revived here. If the viewer had fully
  // deleted this conversation (left_at set) and is now restarting it, that
  // must not silently un-delete the OTHER participant's copy too - they
  // never asked to see it again. Each side's delete/restart is independent;
  // the conversation row (and its public_id/link) is shared and never
  // touched, which is what keeps the URL stable across a delete+restart.
  await query(`UPDATE conversation_participants SET left_at = NULL WHERE conversation_id = ? AND user_id = ?`, [
    convo.id,
    viewerId,
  ]);
  return { id: convo.id, publicId: convo.public_id };
}
