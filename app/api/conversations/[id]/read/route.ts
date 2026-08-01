import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getConversationIdByPublicId } from '@/lib/conversations';

// POST { messageId? } - marks read up through messageId (or the latest
// message if omitted), clearing the unread badge and the "seen" state.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  const me = await queryOne(
    `SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ? AND left_at IS NULL`,
    [conversationId, decoded.id]
  );
  if (!me) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  let messageId = parseInt(body?.messageId);
  if (!messageId) {
    const latest = await queryOne(
      'SELECT MAX(id) AS id FROM messages WHERE conversation_id = ?',
      [conversationId]
    );
    messageId = latest?.id || 0;
  }

  await query(
    `UPDATE conversation_participants
     SET last_read_message_id = GREATEST(COALESCE(last_read_message_id, 0), ?), last_read_at = NOW(), manually_unread = 0
     WHERE conversation_id = ? AND user_id = ?`,
    [messageId, conversationId, decoded.id]
  );

  return NextResponse.json({ ok: true, lastReadMessageId: messageId });
}
