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
      isMuted: !!me.is_muted,
      isArchived: !!me.is_archived,
      isPinned: !!me.is_pinned,
    },
    // Private, per-viewer only - a nickname I set for the other person and
    // a bubble theme I picked for this thread. Never visible to them.
    nickname: me.nickname || null,
    chatTheme: me.chat_theme || null,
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
  let nicknameNotice: { text: string } | null = null;
  if (typeof body.nickname === 'string') {
    const nextNickname = body.nickname.trim().slice(0, 50) || null;
    if (nextNickname !== (me.nickname || null)) {
      const convo = await queryOne('SELECT type FROM conversations WHERE id = ?', [conversationId]);
      if (convo?.type === 'direct') {
        const other = await queryOne(
          `SELECT u.display_name, u.username FROM conversation_participants cp
           JOIN users u ON u.id = cp.user_id
           WHERE cp.conversation_id = ? AND cp.user_id != ? AND cp.left_at IS NULL LIMIT 1`,
          [conversationId, decoded.id]
        );
        const otherName = other?.display_name || other?.username || 'them';
        nicknameNotice = {
          text: nextNickname
            ? `You changed ${otherName}'s nickname to "${nextNickname}"`
            : `You cleared ${otherName}'s nickname`,
        };
      }
    }
    updates.push('nickname = ?');
    values.push(nextNickname);
  }
  if (typeof body.chatTheme === 'string') {
    updates.push('chat_theme = ?');
    values.push(body.chatTheme.slice(0, 20) || null);
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
  }

  values.push(conversationId, decoded.id);
  await query(
    `UPDATE conversation_participants SET ${updates.join(', ')} WHERE conversation_id = ? AND user_id = ?`,
    values
  );

  // Drop a private "You changed X's nickname to Y" notice into the thread
  // - visible_to_user_id keeps it scoped to just the person who made the
  // change, same as the nickname itself.
  if (nicknameNotice) {
    await query(
      `INSERT INTO messages (conversation_id, sender_id, body, message_type, visible_to_user_id, created_at)
       VALUES (?, ?, ?, 'system', ?, NOW())`,
      [conversationId, decoded.id, nicknameNotice.text, decoded.id]
    );
  }

  return NextResponse.json({ ok: true });
}

// DELETE - "delete conversation" (account level, for me only): hides the
// thread from this user's inbox entirely and hides everything sent so far
// from their view of the thread. The other participant's copy - and the
// conversation row itself, including its public_id/link - is untouched,
// so if they start messaging this person again it's the exact same
// conversation/link, just with a clean history from this point forward.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  const me = await assertParticipant(conversationId, decoded.id);
  if (!me) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  // left_at is what actually drops it out of every inbox query (primary,
  // requests, archived - they all require left_at IS NULL). cleared_at is
  // what hides the old message history if/when the thread is reopened,
  // either by the other person messaging again or by this user restarting
  // it themselves via getOrCreateDirectConversation().
  await query(
    `UPDATE conversation_participants
     SET cleared_at = NOW(), left_at = NOW(), is_archived = 0, is_pinned = 0, manually_unread = 0, is_request = 0
     WHERE conversation_id = ? AND user_id = ?`,
    [conversationId, decoded.id]
  );

  return NextResponse.json({ ok: true });
}
