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

/** Inserts a private, per-viewer "system" notice into a thread: one line
 *  of text for the actor, a differently-worded line for the other
 *  participant, both stamped now and both bumping last_message_at so the
 *  change surfaces at the top of the inbox. Used for both theme and
 *  nickname changes, which are the only two things in OneChat that always
 *  affect the other person's view of the thread and therefore always need
 *  to tell them about it. */
async function insertPairedSystemNotice(
  conversationId: number,
  actorId: number,
  otherId: number,
  forActor: string,
  forOther: string
) {
  await query(
    `INSERT INTO messages (conversation_id, sender_id, message_type, body, visible_to_user_id, created_at) VALUES
       (?, ?, 'system', ?, ?, NOW()),
       (?, ?, 'system', ?, ?, NOW())`,
    [conversationId, actorId, forActor, actorId, conversationId, actorId, forOther, otherId]
  );
  await query(`UPDATE conversations SET last_message_at = NOW(), updated_at = NOW() WHERE id = ?`, [conversationId]);
}

async function getOtherParticipant(conversationId: number, userId: number) {
  return queryOne(
    `SELECT u.id, u.username, u.display_name FROM conversation_participants cp
     JOIN users u ON u.id = cp.user_id
     WHERE cp.conversation_id = ? AND cp.user_id != ? AND cp.left_at IS NULL LIMIT 1`,
    [conversationId, userId]
  );
}

export interface ChatThemePatch {
  chatTheme?: string | null;
  chatThemeType?: 'color' | 'scenery' | 'custom';
  chatBackgroundUrl?: string | null;
}

/** Applies a theme change to the whole (direct) conversation - the theme
 *  is shared, so whichever participant changes it changes it for both,
 *  and the other side gets a system notice about it. Only meaningful for
 *  'direct' conversations; callers should already have confirmed the
 *  conversation type and that actorId is a live participant. */
export async function applySharedChatTheme(conversationId: number, actorId: number, patch: ChatThemePatch) {
  const updates: string[] = [];
  const values: any[] = [];
  if (patch.chatTheme !== undefined) {
    updates.push('chat_theme = ?');
    values.push(patch.chatTheme ? patch.chatTheme.slice(0, 20) : null);
  }
  if (patch.chatThemeType !== undefined && ['color', 'scenery', 'custom'].includes(patch.chatThemeType)) {
    updates.push('chat_theme_type = ?');
    values.push(patch.chatThemeType);
  }
  if (patch.chatBackgroundUrl !== undefined) {
    updates.push('chat_background_url = ?');
    values.push(patch.chatBackgroundUrl ? patch.chatBackgroundUrl.slice(0, 500) : null);
  }
  if (updates.length === 0) return;

  updates.push('theme_updated_by = ?', 'theme_updated_at = NOW()');
  values.push(actorId, conversationId);
  await query(`UPDATE conversations SET ${updates.join(', ')} WHERE id = ?`, values);

  const other = await getOtherParticipant(conversationId, actorId);
  if (!other) return;
  const actor = await queryOne('SELECT display_name, username FROM users WHERE id = ?', [actorId]);
  const actorName = actor?.display_name || actor?.username || 'Someone';

  // A "reset" is when everything's being cleared back to the default
  // violet/color theme, vs. picking an actual color/scenery/custom look.
  const isReset = !patch.chatTheme && !patch.chatBackgroundUrl && (!patch.chatThemeType || patch.chatThemeType === 'color');

  const forActor = isReset ? 'You reset the chat theme' : 'You changed the chat theme';
  const forOther = isReset ? `${actorName} reset the chat theme` : `${actorName} changed the chat theme`;
  await insertPairedSystemNotice(conversationId, actorId, other.id, forActor, forOther);
}

/** Sets a nickname within a direct chat. `targetUserId` is whose nickname
 *  is being set - either participant can set either side's nickname
 *  (their own, or the other person's), and both participants are always
 *  notified, worded relative to who they are (actor, or the person the
 *  nickname belongs to). */
export async function applyChatNickname(
  conversationId: number,
  actorId: number,
  targetUserId: number,
  nickname: string | null
) {
  await query(
    `UPDATE conversation_participants SET nickname = ?, nickname_updated_by = ?, nickname_updated_at = NOW()
     WHERE conversation_id = ? AND user_id = ?`,
    [nickname, actorId, conversationId, targetUserId]
  );

  const other = await getOtherParticipant(conversationId, actorId);
  if (!other) return;
  const actor = await queryOne('SELECT display_name, username FROM users WHERE id = ?', [actorId]);
  const actorName = actor?.display_name || actor?.username || 'Someone';

  const targetIsActor = targetUserId === actorId;
  const targetName = targetIsActor ? null : other.display_name || other.username;

  let forActor: string;
  let forOther: string;
  if (targetIsActor) {
    // Actor changed their own nickname.
    forActor = nickname ? `You changed your nickname to "${nickname}"` : 'You removed your nickname';
    forOther = nickname
      ? `${actorName} changed their nickname to "${nickname}"`
      : `${actorName} removed their nickname`;
  } else {
    // Actor changed the other participant's nickname.
    forActor = nickname ? `You changed ${targetName}'s nickname to "${nickname}"` : `You removed ${targetName}'s nickname`;
    forOther = nickname ? `${actorName} changed your nickname to "${nickname}"` : `${actorName} removed your nickname`;
  }

  await insertPairedSystemNotice(conversationId, actorId, other.id, forActor, forOther);
}
