import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';

// GET /api/conversations/unread-count
// Lightweight badge feed for the Messages icon (nav rail / header): how
// many threads currently have something new to see, so the icon can show
// a bold count instead of the person having to open OneChat to find out.
// Deliberately excludes archived and requests, same as the primary inbox
// tab - those aren't "new chats" in the everyday sense.
export async function GET(request: NextRequest) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const rows = (await query(
    `SELECT
        cp.conversation_id, cp.manually_unread,
        (
          SELECT COUNT(*) FROM messages m2
          WHERE m2.conversation_id = cp.conversation_id AND m2.is_deleted = 0
            AND m2.message_type != 'system'
            AND m2.id > COALESCE(cp.last_read_message_id, 0)
            AND m2.sender_id != ?
            AND (cp.cleared_at IS NULL OR m2.created_at > cp.cleared_at)
            AND (m2.visible_to_user_id IS NULL OR m2.visible_to_user_id = ?)
            AND NOT EXISTS (SELECT 1 FROM message_deletes md WHERE md.message_id = m2.id AND md.user_id = ?)
        ) AS unread_count
      FROM conversation_participants cp
      WHERE cp.user_id = ? AND cp.left_at IS NULL
        AND cp.is_archived = 0 AND cp.is_request = 0`,
    [decoded.id, decoded.id, decoded.id, decoded.id]
  )) as any[];

  // A thread counts toward the badge if it has genuinely unread messages,
  // OR was manually marked unread - either way it's "new" from the
  // person's point of view, same rule ConversationList uses for bolding.
  const conversationsWithUnread = rows.filter((r) => Number(r.unread_count) > 0 || !!r.manually_unread).length;
  const totalUnreadMessages = rows.reduce((sum, r) => sum + Number(r.unread_count || 0), 0);

  return NextResponse.json({ conversationsWithUnread, totalUnreadMessages });
}
