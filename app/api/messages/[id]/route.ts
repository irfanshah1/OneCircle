import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';

const EDIT_WINDOW_MINUTES = 3;
const UNSEND_WINDOW_MINUTES = 3;

async function loadOwnedMessage(messageId: number, userId: number) {
  return queryOne(
    `SELECT m.*, cp.user_id AS participant_check
     FROM messages m
     JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ? AND cp.left_at IS NULL
     WHERE m.id = ?`,
    [userId, messageId]
  );
}

// PATCH { body } - edit within the allowed time window, text messages only.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const messageId = parseInt((await params).id);
  const msg = await loadOwnedMessage(messageId, decoded.id);
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });
  if (msg.sender_id !== decoded.id) {
    return NextResponse.json({ error: 'You can only edit your own messages' }, { status: 403 });
  }
  if (msg.is_deleted) return NextResponse.json({ error: 'Message was deleted' }, { status: 400 });
  if (msg.message_type !== 'text') {
    return NextResponse.json({ error: 'Only text messages can be edited' }, { status: 400 });
  }

  const ageMinutes = (Date.now() - new Date(msg.created_at).getTime()) / 60000;
  if (ageMinutes > EDIT_WINDOW_MINUTES) {
    return NextResponse.json(
      { error: `Messages can only be edited within ${EDIT_WINDOW_MINUTES} minutes of sending` },
      { status: 403 }
    );
  }

  const { body: newBody } = await request.json().catch(() => ({}));
  if (!newBody?.trim()) return NextResponse.json({ error: 'Message text is required' }, { status: 400 });

  await query('UPDATE messages SET body = ?, edited_at = NOW() WHERE id = ?', [newBody.trim(), messageId]);

  return NextResponse.json({ ok: true, body: newBody.trim() });
}

// DELETE ?scope=me|everyone
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const messageId = parseInt((await params).id);
  const msg = await loadOwnedMessage(messageId, decoded.id);
  if (!msg) return NextResponse.json({ error: 'Message not found' }, { status: 404 });

  const scope = request.nextUrl.searchParams.get('scope') === 'everyone' ? 'everyone' : 'me';

  if (scope === 'everyone') {
    if (msg.sender_id !== decoded.id) {
      return NextResponse.json({ error: 'Only the sender can delete for everyone' }, { status: 403 });
    }

    const ageMinutes = (Date.now() - new Date(msg.created_at).getTime()) / 60000;
    if (ageMinutes > UNSEND_WINDOW_MINUTES) {
      return NextResponse.json(
        { error: `Messages can only be unsent within ${UNSEND_WINDOW_MINUTES} minutes of sending` },
        { status: 403 }
      );
    }

    const seenByOther = await queryOne(
      `SELECT 1 FROM conversation_participants
       WHERE conversation_id = ? AND user_id != ? AND left_at IS NULL AND last_read_message_id >= ?`,
      [msg.conversation_id, decoded.id, messageId]
    );
    if (seenByOther) {
      return NextResponse.json(
        { error: 'This message has already been seen and can no longer be unsent - you can still edit it' },
        { status: 403 }
      );
    }

    await query(
      `UPDATE messages SET is_deleted = 1, body = NULL, image_url = NULL, media_url = NULL WHERE id = ?`,
      [messageId]
    );
  } else {
    await query(
      `INSERT INTO message_deletes (message_id, user_id, deleted_at) VALUES (?, ?, NOW())
       ON DUPLICATE KEY UPDATE deleted_at = NOW()`,
      [messageId, decoded.id]
    ).catch(async () => {
      await query('DELETE FROM message_deletes WHERE message_id = ? AND user_id = ?', [messageId, decoded.id]);
      await query('INSERT INTO message_deletes (message_id, user_id, deleted_at) VALUES (?, ?, NOW())', [
        messageId,
        decoded.id,
      ]);
    });
  }

  return NextResponse.json({ ok: true, scope });
}
