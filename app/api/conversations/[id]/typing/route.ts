import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getConversationIdByPublicId } from '@/lib/conversations';

// Someone is "typing" if their ping is fresher than this.
const TYPING_WINDOW_SECONDS = 6;

async function assertParticipant(conversationId: number, userId: number) {
  return queryOne(
    `SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ? AND left_at IS NULL`,
    [conversationId, userId]
  );
}

// POST - "I'm typing right now" ping (call every ~3s while composing).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  if (!(await assertParticipant(conversationId, decoded.id))) {
    return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  }

  await query(
    `INSERT INTO typing_status (conversation_id, user_id, updated_at) VALUES (?, ?, NOW())
     ON DUPLICATE KEY UPDATE updated_at = NOW()`,
    [conversationId, decoded.id]
  ).catch(async () => {
    // typing_status has no unique key in the base schema - fall back to
    // delete+insert so this still works without a migration touching it.
    await query('DELETE FROM typing_status WHERE conversation_id = ? AND user_id = ?', [
      conversationId,
      decoded.id,
    ]);
    await query('INSERT INTO typing_status (conversation_id, user_id, updated_at) VALUES (?, ?, NOW())', [
      conversationId,
      decoded.id,
    ]);
  });

  return NextResponse.json({ ok: true });
}

// GET - who else is currently typing in this thread.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  if (!(await assertParticipant(conversationId, decoded.id))) {
    return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  }

  const rows = (await query(
    `SELECT ts.user_id, u.display_name FROM typing_status ts
     JOIN users u ON u.id = ts.user_id
     WHERE ts.conversation_id = ? AND ts.user_id != ?
       AND ts.updated_at > DATE_SUB(NOW(), INTERVAL ${TYPING_WINDOW_SECONDS} SECOND)`,
    [conversationId, decoded.id]
  )) as any[];

  return NextResponse.json(rows.map((r) => ({ userId: r.user_id, displayName: r.display_name })));
}
