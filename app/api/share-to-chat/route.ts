import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getOrCreateDirectConversation, getConversationIdByPublicId, ChatError } from '@/lib/conversations';

const SHARE_TYPES = ['post', 'reel', 'story', 'highlight', 'note', 'profile', 'event', 'circle', 'link'];

// POST { conversationIds?: string[], userIds?: number[], shareType, shareRefId?, shareMeta, caption? }
// Sends a "share card" message into each target thread (creating a direct
// thread for any userId that doesn't have one yet). conversationIds are
// the opaque public ids shown in the UI, not the internal numeric ones.
export async function POST(request: NextRequest) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const body = await request.json().catch(() => ({}));
  const { conversationIds = [], userIds = [], shareType, shareRefId, shareMeta, caption } = body || {};

  if (!SHARE_TYPES.includes(shareType)) {
    return NextResponse.json({ error: 'Invalid share type' }, { status: 400 });
  }
  if (conversationIds.length === 0 && userIds.length === 0) {
    return NextResponse.json({ error: 'Pick at least one chat or person to share with' }, { status: 400 });
  }

  const targetConversationIds = new Set<number>();
  for (const publicId of conversationIds) {
    const resolved = await getConversationIdByPublicId(String(publicId));
    if (resolved) targetConversationIds.add(resolved);
  }

  for (const uid of userIds) {
    try {
      const convo = await getOrCreateDirectConversation(decoded.id, parseInt(uid));
      targetConversationIds.add(convo.id);
    } catch (e) {
      // Skip a person we're not allowed to message rather than failing the
      // whole share to everyone else selected.
      if (!(e instanceof ChatError)) console.error('share-to-chat getOrCreate error:', e);
    }
  }

  const sentTo: number[] = [];
  for (const conversationId of targetConversationIds) {
    const participant = await queryOne(
      `SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ? AND left_at IS NULL`,
      [conversationId, decoded.id]
    );
    if (!participant) continue;

    const result = await query(
      `INSERT INTO messages (conversation_id, sender_id, body, message_type, share_type, share_ref_id, share_meta, created_at)
       VALUES (?, ?, ?, 'share', ?, ?, ?, NOW())`,
      [
        conversationId,
        decoded.id,
        caption?.trim() || null,
        shareType,
        shareRefId ? parseInt(shareRefId) : null,
        shareMeta ? JSON.stringify(shareMeta).slice(0, 60000) : null,
      ]
    );
    const messageId = (result as any).insertId;

    await query(
      `UPDATE conversations SET last_message_at = NOW(), updated_at = NOW() WHERE id = ?`,
      [conversationId]
    );
    await query(
      `UPDATE conversation_participants SET last_read_message_id = ?, last_read_at = NOW()
       WHERE conversation_id = ? AND user_id = ?`,
      [messageId, conversationId, decoded.id]
    );

    sentTo.push(conversationId);
  }

  if (sentTo.length === 0) {
    return NextResponse.json({ error: 'Could not share to any of the selected chats' }, { status: 400 });
  }

  const sentToPublicIds = (
    (await query(
      `SELECT public_id FROM conversations WHERE id IN (${sentTo.map(() => '?').join(',')})`,
      sentTo
    )) as any[]
  ).map((r) => r.public_id);

  return NextResponse.json({ ok: true, sentTo: sentToPublicIds }, { status: 201 });
}
