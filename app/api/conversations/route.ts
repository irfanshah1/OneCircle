import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getOrCreateDirectConversation, ChatError } from '@/lib/conversations';
import { filterLastActive } from '@/lib/activeStatusPrivacy';

// GET /api/conversations?search=&filter=archived|pinned
export async function GET(request: NextRequest) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const search = (request.nextUrl.searchParams.get('search') || '').trim();
  const filter = request.nextUrl.searchParams.get('filter'); // 'archived' | 'requests' | undefined (primary inbox)

  const filterClause =
    filter === 'archived'
      ? 'AND cp.is_archived = 1 AND cp.is_request = 0'
      : filter === 'requests'
        ? 'AND cp.is_request = 1'
        : 'AND cp.is_archived = 0 AND cp.is_request = 0';

  const list = (await query(
    `SELECT
        c.id, c.public_id, c.type, c.title, c.avatar_url, c.last_message_at,
        cp.is_muted, cp.muted_until, cp.is_archived, cp.is_pinned, cp.manually_unread, cp.is_request,
        cp.last_read_message_id, cp.cleared_at, other_cp.nickname AS other_nickname,
        lm.id AS last_message_id, lm.body AS last_message_body, lm.message_type AS last_message_type,
        lm.sender_id AS last_message_sender_id, lm.is_deleted AS last_message_deleted,
        lm.created_at AS last_message_created_at,
        other.id AS other_user_id, other.username AS other_username,
        other.display_name AS other_display_name, other.avatar_url AS other_avatar_url,
        other.last_active_at AS other_last_active_at,
        (
          SELECT COUNT(*) FROM messages m2
          WHERE m2.conversation_id = c.id AND m2.is_deleted = 0
            AND m2.message_type != 'system'
            AND m2.id > COALESCE(cp.last_read_message_id, 0)
            AND m2.sender_id != ?
            AND (cp.cleared_at IS NULL OR m2.created_at > cp.cleared_at)
            AND (m2.visible_to_user_id IS NULL OR m2.visible_to_user_id = ?)
            AND NOT EXISTS (SELECT 1 FROM message_deletes md WHERE md.message_id = m2.id AND md.user_id = ?)
        ) AS unread_count
      FROM conversation_participants cp
      JOIN conversations c ON c.id = cp.conversation_id
      LEFT JOIN messages lm ON lm.id = (
        -- The inbox preview skips system notices (nickname changes, etc.)
        -- and anything private to someone else - it should only ever show
        -- the last message *this* viewer would actually see in the thread.
        SELECT MAX(id) FROM messages
        WHERE conversation_id = c.id AND message_type != 'system'
          AND (visible_to_user_id IS NULL OR visible_to_user_id = cp.user_id)
      )
      LEFT JOIN conversation_participants other_cp
        ON other_cp.conversation_id = c.id AND other_cp.user_id != ? AND c.type = 'direct'
      LEFT JOIN users other ON other.id = other_cp.user_id
      WHERE cp.user_id = ? AND cp.left_at IS NULL
        ${filterClause}
        ${search ? 'AND (other.display_name LIKE ? OR other.username LIKE ? OR c.title LIKE ?)' : ''}
      ORDER BY cp.is_pinned DESC, c.last_message_at DESC
      LIMIT 100`,
    search
      ? [decoded.id, decoded.id, decoded.id, decoded.id, decoded.id, `%${search}%`, `%${search}%`, `%${search}%`]
      : [decoded.id, decoded.id, decoded.id, decoded.id, decoded.id]
  )) as any[];

  return NextResponse.json(
    (await filterLastActive(decoded.id, list, { idKey: 'other_user_id', activeKey: 'other_last_active_at' })).map((r) => ({
      id: r.public_id,
      type: r.type,
      title: r.title,
      // The other person's own nickname in this chat, if either of us set
      // one for them - takes over from their display name in the inbox.
      // Nicknames are shared/visible to both participants now.
      nickname: r.other_nickname || null,
      avatarUrl: r.type === 'direct' ? r.other_avatar_url : r.avatar_url,
      // A mute with an expiry that's already passed reads as unmuted,
      // without needing a cron job to flip is_muted back to 0.
      isMuted: !!r.is_muted && (!r.muted_until || new Date(r.muted_until).getTime() > Date.now()),
      mutedUntil: r.is_muted ? r.muted_until : null,
      isArchived: !!r.is_archived,
      isPinned: !!r.is_pinned,
      isRequest: !!r.is_request,
      manuallyUnread: !!r.manually_unread,
      unreadCount: Number(r.unread_count || 0),
      lastMessageAt: r.last_message_at,
      lastMessage: r.last_message_id
        ? {
            id: r.last_message_id,
            body: r.last_message_body,
            type: r.last_message_type,
            senderId: r.last_message_sender_id,
            isDeleted: !!r.last_message_deleted,
            createdAt: r.last_message_created_at,
            isMine: r.last_message_sender_id === decoded.id,
          }
        : null,
      otherUser:
        r.type === 'direct' && r.other_user_id
          ? {
              id: r.other_user_id,
              username: r.other_username,
              displayName: r.other_display_name,
              avatarUrl: r.other_avatar_url,
              lastActiveAt: r.other_last_active_at,
            }
          : null,
    }))
  );
}

// POST /api/conversations  { userId }  -> get-or-create a direct thread
export async function POST(request: NextRequest) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const { userId } = await request.json().catch(() => ({}));
  const targetId = parseInt(userId);
  if (!targetId || targetId === decoded.id) {
    return NextResponse.json({ error: 'A valid userId is required' }, { status: 400 });
  }

  try {
    const convo = await getOrCreateDirectConversation(decoded.id, targetId);
    return NextResponse.json({ conversationId: convo.publicId }, { status: 201 });
  } catch (e) {
    if (e instanceof ChatError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error('create conversation error:', e);
    return NextResponse.json({ error: 'Failed to start conversation' }, { status: 500 });
  }
}
