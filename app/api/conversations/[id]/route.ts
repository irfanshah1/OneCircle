import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getConversationIdByPublicId, applySharedChatTheme, applyChatNickname } from '@/lib/conversations';
import { filterLastActive } from '@/lib/activeStatusPrivacy';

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

  // Same friends-only active-status gate as everywhere else in OneCircle -
  // group members and the other DM participant are only shown a live
  // last_active_at if the viewer is actually allowed to see it.
  const visibleParticipants = await filterLastActive(decoded.id, participants);

  const other = convo.type === 'direct' ? visibleParticipants.find((p) => p.id !== decoded.id) : null;
  const shapeUser = (u: any) => u && {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    avatarUrl: u.avatar_url,
    lastActiveAt: u.last_active_at,
    role: u.role,
  };
  const otherShaped = shapeUser(other);

  // Nicknames: each participant row holds "this user's nickname in the
  // chat" - settable by either side - and both are visible to both
  // participants (unlike the old "private label I gave you" model).
  const otherRow = convo.type === 'direct' ? await assertParticipant(conversationId, other?.id) : null;

  return NextResponse.json({
    id: convo.public_id,
    type: convo.type,
    title: convo.type === 'direct' ? (otherRow?.nickname || otherShaped?.displayName) : convo.title,
    avatarUrl: convo.type === 'direct' ? otherShaped?.avatarUrl : convo.avatar_url,
    otherUser: otherShaped,
    participants: visibleParticipants.map(shapeUser),
    settings: {
      isMuted: !!me.is_muted && (!me.muted_until || new Date(me.muted_until).getTime() > Date.now()),
      mutedUntil: me.is_muted ? me.muted_until : null,
      isArchived: !!me.is_archived,
      isPinned: !!me.is_pinned,
    },
    // My own nickname in this chat, and the other participant's - both
    // visible to both people, both editable by either person.
    myNickname: me.nickname || null,
    otherNickname: otherRow?.nickname || null,
    // Kept for backward compatibility with older clients: what shows next
    // to the other person's name is now their own nickname, if they (or I)
    // set one for them.
    nickname: otherRow?.nickname || null,
    // Theme is shared for the whole conversation now - whoever changes it
    // changes it for both sides.
    chatTheme: convo.chat_theme || null,
    chatThemeType: convo.chat_theme_type || 'color',
    chatBackgroundUrl: convo.chat_background_url || null,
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
  if (updates.length > 0) {
    values.push(conversationId, decoded.id);
    await query(
      `UPDATE conversation_participants SET ${updates.join(', ')} WHERE conversation_id = ? AND user_id = ?`,
      values
    );
  }

  // Nickname: `nicknameFor` picks whose nickname is being changed - 'me'
  // (default) for the actor's own nickname, or 'other' for the other
  // participant's. Either participant may set either one; both sides get
  // notified either way.
  let nicknameHandled = false;
  if (typeof body.nickname === 'string' || body.nickname === null) {
    nicknameHandled = true;
    const convo = await queryOne('SELECT type FROM conversations WHERE id = ?', [conversationId]);
    if (convo?.type === 'direct') {
      const other = await queryOne(
        `SELECT user_id FROM conversation_participants WHERE conversation_id = ? AND user_id != ? AND left_at IS NULL LIMIT 1`,
        [conversationId, decoded.id]
      );
      if (other) {
        const targetUserId = body.nicknameFor === 'other' ? other.user_id : decoded.id;
        const trimmed = typeof body.nickname === 'string' ? body.nickname.trim().slice(0, 50) || null : null;
        await applyChatNickname(conversationId, decoded.id, targetUserId, trimmed);
      }
    }
  }

  // Theme is shared across the whole conversation now - either participant
  // can change it, and the change (and the notice about it) applies to
  // both sides.
  const themeTouched =
    typeof body.chatTheme === 'string' ||
    body.chatTheme === null ||
    typeof body.chatThemeType === 'string' ||
    typeof body.chatBackgroundUrl === 'string' ||
    body.chatBackgroundUrl === null;
  if (themeTouched) {
    const convo = await queryOne('SELECT type FROM conversations WHERE id = ?', [conversationId]);
    if (convo?.type === 'direct') {
      await applySharedChatTheme(conversationId, decoded.id, {
        chatTheme: typeof body.chatTheme === 'string' ? body.chatTheme || null : body.chatTheme === null ? null : undefined,
        chatThemeType: ['color', 'scenery', 'custom'].includes(body.chatThemeType) ? body.chatThemeType : undefined,
        chatBackgroundUrl:
          typeof body.chatBackgroundUrl === 'string'
            ? body.chatBackgroundUrl || null
            : body.chatBackgroundUrl === null
              ? null
              : undefined,
      });
    }
  }

  if (updates.length === 0 && !nicknameHandled && !themeTouched) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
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
