import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getConversationIdByPublicId } from '@/lib/conversations';

async function assertParticipant(conversationId: number, userId: number) {
  return queryOne(
    `SELECT * FROM conversation_participants WHERE conversation_id = ? AND user_id = ? AND left_at IS NULL`,
    [conversationId, userId]
  );
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  // These four don't depend on each other - only assertParticipant's
  // result actually needs checking before the response goes out. Running
  // them together instead of one-after-another turns what used to be four
  // sequential DB round trips (on a route the client re-polls every 5s)
  // into one.
  const [me, convo, participants, pinnedMessages] = await Promise.all([
    assertParticipant(conversationId, decoded.id),
    queryOne('SELECT * FROM conversations WHERE id = ?', [conversationId]),
    query(
      `SELECT u.id, u.username, u.display_name, u.avatar_url, u.last_active_at, cp.role
       FROM conversation_participants cp JOIN users u ON u.id = cp.user_id
       WHERE cp.conversation_id = ? AND cp.left_at IS NULL`,
      [conversationId]
    ) as Promise<any[]>,
    query(
      `SELECT m.id, m.body, m.message_type, m.sender_id, m.pinned_at, m.pinned_by
       FROM messages m WHERE m.conversation_id = ? AND m.pinned_at IS NOT NULL AND m.is_deleted = 0
       ORDER BY m.pinned_at DESC`,
      [conversationId]
    ) as Promise<any[]>,
  ]);
  if (!me) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  const other = convo.type === 'direct' ? participants.find((p) => p.id !== decoded.id) : null;
  const shapeUser = (u: any) => u && {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    avatarUrl: u.avatar_url,
    lastActiveAt: u.last_active_at,
    role: u.role,
  };
  const otherShaped = shapeUser(other);

  return NextResponse.json({
    id: convo.public_id,
    type: convo.type,
    title: convo.type === 'direct' ? otherShaped?.displayName : convo.title,
    avatarUrl: convo.type === 'direct' ? otherShaped?.avatarUrl : convo.avatar_url,
    otherUser: otherShaped,
    participants: participants.map(shapeUser),
    settings: {
      isMuted: !!me.is_muted && (!me.muted_until || new Date(me.muted_until).getTime() > Date.now()),
      mutedUntil: me.is_muted ? me.muted_until : null,
      isArchived: !!me.is_archived,
      isPinned: !!me.is_pinned,
    },
    // Private, per-viewer only - a nickname I set for the other person and
    // a bubble theme I picked for this thread. Never visible to them.
    nickname: me.nickname || null,
    chatTheme: me.chat_theme || null,
    chatThemeType: me.chat_theme_type || 'color',
    chatBackgroundUrl: me.chat_background_url || null,
    pinnedMessages,
  });
}

// PATCH { mute?, archive?, pinChat?, markUnread? } - each optional boolean
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  const me = await assertParticipant(conversationId, decoded.id);
  if (!me) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const updates: string[] = [];
  const values: any[] = [];

  if (typeof body.mute === 'boolean') {
    updates.push('is_muted = ?');
    values.push(body.mute ? 1 : 0);

    if (!body.mute) {
      // Unmuting always clears any pending expiry too.
      updates.push('muted_until = NULL');
    } else {
      // Three supported options, matching the "i" panel: mute for N hours,
      // mute for N days, or mute forever. `muteUnit` picks which; `muteHours`/
      // `muteDays` carry the amount for the timed options. Anything
      // unrecognized (or 'forever') falls back to muted_until = NULL, i.e.
      // muted indefinitely until manually unmuted.
      const unit = body.muteUnit;
      if (unit === 'hours' && Number.isFinite(body.muteHours) && body.muteHours > 0) {
        const hours = Math.min(Math.max(Math.round(body.muteHours), 1), 24 * 30);
        updates.push('muted_until = DATE_ADD(NOW(), INTERVAL ? HOUR)');
        values.push(hours);
      } else if (unit === 'days' && Number.isFinite(body.muteDays) && body.muteDays > 0) {
        const days = Math.min(Math.max(Math.round(body.muteDays), 1), 365);
        updates.push('muted_until = DATE_ADD(NOW(), INTERVAL ? DAY)');
        values.push(days);
      } else {
        updates.push('muted_until = NULL');
      }
    }
  }
  if (typeof body.archive === 'boolean') {
    updates.push('is_archived = ?');
    values.push(body.archive ? 1 : 0);
  }
  if (typeof body.pinChat === 'boolean') {
    updates.push('is_pinned = ?');
    values.push(body.pinChat ? 1 : 0);
  }
  if (typeof body.markUnread === 'boolean') {
    updates.push('manually_unread = ?');
    values.push(body.markUnread ? 1 : 0);
  }
  // Accepting a message request (Instagram-style): the thread simply moves
  // from the Requests tab to the primary inbox for this participant.
  if (body.acceptRequest === true) {
    updates.push('is_request = 0');
  }
  // undefined = nickname untouched this call; null/string = the new value,
  // only set once we know it actually differs from what's stored.
  let nextNickname: string | null | undefined;
  if (typeof body.nickname === 'string') {
    const trimmed = body.nickname.trim().slice(0, 50) || null;
    if (trimmed !== (me.nickname || null)) nextNickname = trimmed;
    updates.push('nickname = ?');
    values.push(trimmed);
  }
  if (typeof body.chatTheme === 'string') {
    updates.push('chat_theme = ?');
    values.push(body.chatTheme.slice(0, 20) || null);
  }
  if (typeof body.chatThemeType === 'string' && ['color', 'scenery', 'custom'].includes(body.chatThemeType)) {
    updates.push('chat_theme_type = ?');
    values.push(body.chatThemeType);
  }
  if (typeof body.chatBackgroundUrl === 'string' || body.chatBackgroundUrl === null) {
    updates.push('chat_background_url = ?');
    values.push(body.chatBackgroundUrl ? body.chatBackgroundUrl.slice(0, 500) : null);
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
  }

  values.push(conversationId, decoded.id);
  await query(
    `UPDATE conversation_participants SET ${updates.join(', ')} WHERE conversation_id = ? AND user_id = ?`,
    values
  );

  // A nickname only ever exists on a direct thread (it's "what I call the
  // other person"), so a change always concerns exactly the other
  // participant. Post it into the thread as two private, view-scoped
  // notices - one line for the person who set it, a different line for
  // the person it's about - instead of changing it silently.
  if (nextNickname !== undefined) {
    const convo = await queryOne('SELECT type FROM conversations WHERE id = ?', [conversationId]);
    const other = await queryOne(
      `SELECT u.id, u.username, u.display_name FROM conversation_participants cp
       JOIN users u ON u.id = cp.user_id
       WHERE cp.conversation_id = ? AND cp.user_id != ? AND cp.left_at IS NULL LIMIT 1`,
      [conversationId, decoded.id]
    );
    if (convo?.type === 'direct' && other) {
      const otherName = other.display_name || other.username;
      const meRow = await queryOne('SELECT display_name, username FROM users WHERE id = ?', [decoded.id]);
      const myName = meRow?.display_name || meRow?.username || 'Someone';

      const forActor = nextNickname
        ? `You changed ${otherName}'s nickname to "${nextNickname}"`
        : `You removed ${otherName}'s nickname`;
      const forTarget = nextNickname
        ? `${myName} changed your nickname to "${nextNickname}"`
        : `${myName} removed your nickname`;

      await query(
        `INSERT INTO messages (conversation_id, sender_id, message_type, body, visible_to_user_id, created_at) VALUES
           (?, ?, 'system', ?, ?, NOW()),
           (?, ?, 'system', ?, ?, NOW())`,
        [conversationId, decoded.id, forActor, decoded.id, conversationId, decoded.id, forTarget, other.id]
      );
      await query(`UPDATE conversations SET last_message_at = NOW(), updated_at = NOW() WHERE id = ?`, [conversationId]);
    }
  }

  return NextResponse.json({ ok: true });
}

// DELETE - "delete conversation" (account level, for me only): hides
// everything up to now from this user's inbox/thread. The other
// participant's copy is untouched.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  const me = await assertParticipant(conversationId, decoded.id);
  if (!me) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  await query(
    `UPDATE conversation_participants
     SET cleared_at = NOW(), is_archived = 0, is_pinned = 0, manually_unread = 0
     WHERE conversation_id = ? AND user_id = ?`,
    [conversationId, decoded.id]
  );

  return NextResponse.json({ ok: true });
}
