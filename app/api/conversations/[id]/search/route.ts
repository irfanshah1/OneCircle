import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getConversationIdByPublicId } from '@/lib/conversations';

// GET ?q=text&kind=text|media|files
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  const me = await queryOne(
    `SELECT cleared_at FROM conversation_participants WHERE conversation_id = ? AND user_id = ? AND left_at IS NULL`,
    [conversationId, decoded.id]
  );
  if (!me) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  const q = (request.nextUrl.searchParams.get('q') || '').trim();
  const kind = request.nextUrl.searchParams.get('kind') || 'text';

  let where = 'm.conversation_id = ? AND m.is_deleted = 0';
  const values: any[] = [conversationId];

  if (me.cleared_at) {
    where += ' AND m.created_at > ?';
    values.push(me.cleared_at);
  }
  where += ` AND NOT EXISTS (SELECT 1 FROM message_deletes md WHERE md.message_id = m.id AND md.user_id = ?)`;
  values.push(decoded.id);

  if (kind === 'media') {
    where += ` AND m.message_type IN ('image','video','gif')`;
  } else if (kind === 'files') {
    where += ` AND m.message_type = 'voice'`;
  } else if (q) {
    where += ' AND m.body LIKE ?';
    values.push(`%${q}%`);
  }

  const rows = (await query(
    `SELECT m.id, m.body, m.message_type, m.image_url, m.media_url, m.sender_id, m.created_at
     FROM messages m WHERE ${where}
     ORDER BY m.id DESC LIMIT 50`,
    values
  )) as any[];

  return NextResponse.json(
    rows.map((r) => ({
      id: r.id,
      body: r.body,
      type: r.message_type,
      imageUrl: r.image_url,
      mediaUrl: r.media_url,
      senderId: r.sender_id,
      createdAt: r.created_at,
    }))
  );
}
