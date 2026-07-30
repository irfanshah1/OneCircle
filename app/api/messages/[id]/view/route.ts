import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';

// POST - the recipient just opened a view-once photo/video. Records the
// open time so it renders as "opened" from then on (unless allow_replay).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const messageId = parseInt((await params).id);
  const msg = await queryOne(
    `SELECT m.* FROM messages m
     JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ? AND cp.left_at IS NULL
     WHERE m.id = ?`,
    [decoded.id, messageId]
  );
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });
  if (!msg.is_view_once) return NextResponse.json({ error: 'Not a view-once message' }, { status: 400 });
  if (msg.sender_id === decoded.id) {
    return NextResponse.json({ error: "You can't open your own view-once media" }, { status: 403 });
  }
  if (msg.view_once_opened_at && !msg.allow_replay) {
    return NextResponse.json({ error: 'Already viewed' }, { status: 410 });
  }

  if (!msg.view_once_opened_at) {
    await query('UPDATE messages SET view_once_opened_at = NOW() WHERE id = ?', [messageId]);
  }

  return NextResponse.json({ imageUrl: msg.image_url, mediaUrl: msg.media_url, type: msg.message_type });
}
