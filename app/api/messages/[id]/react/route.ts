import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { createNotification } from '@/lib/notifications';

const ALLOWED_EMOJI = ['❤️', '😂', '😮', '😢', '👍', '👎'];

async function assertAccess(messageId: number, userId: number) {
  return queryOne(
    `SELECT m.id, m.conversation_id, m.sender_id FROM messages m
     JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ? AND cp.left_at IS NULL
     WHERE m.id = ? AND m.is_deleted = 0`,
    [userId, messageId]
  );
}

// POST { emoji } - sets (replacing any prior) reaction from this user.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const messageId = parseInt((await params).id);
  const msg = await assertAccess(messageId, decoded.id);
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });

  const { emoji } = await request.json().catch(() => ({}));
  if (!ALLOWED_EMOJI.includes(emoji)) {
    return NextResponse.json({ error: 'Unsupported reaction' }, { status: 400 });
  }

  await query('DELETE FROM message_reactions WHERE message_id = ? AND user_id = ?', [messageId, decoded.id]);
  await query('INSERT INTO message_reactions (message_id, user_id, emoji, created_at) VALUES (?, ?, ?, NOW())', [
    messageId,
    decoded.id,
    emoji,
  ]);

  createNotification({
    recipientId: msg.sender_id,
    actorId: decoded.id,
    type: 'reaction',
    messageId,
  }).catch(() => {});

  return NextResponse.json({ ok: true });
}

// DELETE - remove my own reaction.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const messageId = parseInt((await params).id);
  await query('DELETE FROM message_reactions WHERE message_id = ? AND user_id = ?', [messageId, decoded.id]);

  return NextResponse.json({ ok: true });
}
