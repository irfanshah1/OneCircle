import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getConversationIdByPublicId } from '@/lib/conversations';

// GET ?kind=media|files - powers the Details panel's media drawer.
// media = images/videos/gifs shared in the thread; files = voice notes
// (the only "file" attachment type this app currently supports).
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

  const kind = request.nextUrl.searchParams.get('kind') === 'files' ? 'files' : 'media';

  let where = 'm.conversation_id = ? AND m.is_deleted = 0';
  const values: any[] = [conversationId];
  if (me.cleared_at) {
    where += ' AND m.created_at > ?';
    values.push(me.cleared_at);
  }
  where += ` AND NOT EXISTS (SELECT 1 FROM message_deletes md WHERE md.message_id = m.id AND md.user_id = ?)`;
  values.push(decoded.id);
  where += kind === 'files' ? ` AND m.message_type = 'voice'` : ` AND m.message_type IN ('image','video','gif')`;
  // Skip view-once media the viewer hasn't (or can't) reopen - it isn't
  // meant to linger in a browsable drawer.
  where += ` AND m.is_view_once = 0`;

  const rows = (await query(
    `SELECT m.id, m.message_type, m.image_url, m.media_url, m.created_at
     FROM messages m WHERE ${where}
     ORDER BY m.id DESC LIMIT 100`,
    values
  )) as any[];

  return NextResponse.json(
    rows.map((r) => ({
      id: r.id,
      type: r.message_type,
      url: r.image_url || r.media_url,
      createdAt: r.created_at,
    }))
  );
}
