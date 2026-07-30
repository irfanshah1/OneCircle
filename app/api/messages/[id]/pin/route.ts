import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';

async function assertAccess(messageId: number, userId: number) {
  return queryOne(
    `SELECT m.id, m.conversation_id FROM messages m
     JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ? AND cp.left_at IS NULL
     WHERE m.id = ? AND m.is_deleted = 0`,
    [userId, messageId]
  );
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const messageId = parseInt((await params).id);
  const msg = await assertAccess(messageId, decoded.id);
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });

  await query('UPDATE messages SET pinned_at = NOW(), pinned_by = ? WHERE id = ?', [decoded.id, messageId]);

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const messageId = parseInt((await params).id);
  const msg = await assertAccess(messageId, decoded.id);
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });

  await query('UPDATE messages SET pinned_at = NULL, pinned_by = NULL WHERE id = ?', [messageId]);

  return NextResponse.json({ ok: true });
}
