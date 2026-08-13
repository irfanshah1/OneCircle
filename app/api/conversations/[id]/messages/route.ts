import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getConversationIdByPublicId } from '@/lib/conversations';
import { notifyMentions } from '@/lib/notifications';
import { isMessageBlocked } from '@/lib/privacy';

const MEDIA_TYPES = ['image', 'video', 'voice', 'gif', 'sticker'];
const SHARE_TYPES = ['post', 'reel', 'story', 'highlight', 'note', 'profile', 'event', 'circle', 'link'];

async function assertParticipant(conversationId: number, userId: number) {
  return queryOne(
    `SELECT * FROM conversation_participants WHERE conversation_id = ? AND user_id = ? AND left_at IS NULL`,
    [conversationId, userId]
  );
}

function shapeMessage(m: any, viewerId: number) {
  const isMine = m.sender_id === viewerId;
  // View-once media disappears once the recipient has opened it, unless
  // the sender allowed a replay - the sender always keeps seeing it as a
  // "you sent a view once photo" placeholder once it's been opened.
  const viewOnceLocked = m.is_view_once && m.view_once_opened_at && !m.allow_replay && !isMine;

  return {
    id: m.id,
    conversationId: m.conversation_id,
    senderId: m.sender_id,
    type: m.message_type,
    body: m.is_deleted ? null : m.body,
    imageUrl: m.is_deleted || viewOnceLocked ? null : m.image_url,
    mediaUrl: m.is_deleted || viewOnceLocked ? null : m.media_url,
    mediaDurationSeconds: m.media_duration_seconds,
    isViewOnce: !!m.is_view_once,
    allowReplay: !!m.allow_replay,
    viewOnceOpened: !!m.view_once_opened_at,
    shareType: m.share_type,
    shareRefId: m.share_ref_id,
    shareMeta: m.share_meta ? JSON.parse(m.share_meta) : null,
    isForwarded: !!m.is_forwarded,
    forwardedFromMessageId: m.forwarded_from_message_id,
    isDeleted: !!m.is_deleted,
    isEdited: !!m.edited_at,
    editedAt: m.edited_at,
    isPinned: !!m.pinned_at,
    replyTo: m.reply_id
      ? {
          id: m.reply_id,
          senderId: m.reply_sender_id,
          body: m.reply_deleted ? null : m.reply_body,
          type: m.reply_type,
          isDeleted: !!m.reply_deleted,
        }
      : null,
    reactions: m.reactions_json ? JSON.parse(`[${m.reactions_json}]`) : [],
    isMine,
    isRead: !!m.is_read_by_other,
    createdAt: m.created_at,
    media: m.media_items_json ? JSON.parse(`[${m.media_items_json}]`) : [],
  };
}

// Private, view-scoped notices (currently just "you changed X's nickname
// to Y") - never sent to the other participant, since the nickname itself
// is private to the person who set it.

// GET ?before=<messageId>&limit=30
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  // Independent of each other - both only need conversationId - so run
  // together instead of one-after-another. This route is polled every
  // ~1.2s while a chat is open, so shaving a round trip off it here
  // matters far more than it would on a one-off request.
  const [me, otherParticipant] = await Promise.all([
    assertParticipant(conversationId, decoded.id),
    queryOne(
      `SELECT user_id, last_read_message_id FROM conversation_participants
       WHERE conversation_id = ? AND user_id != ? AND left_at IS NULL LIMIT 1`,
      [conversationId, decoded.id]
    ) as Promise<any>,
  ]);
  if (!me) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  const before = parseInt(request.nextUrl.searchParams.get('before') || '0');
  const limit = Math.min(100, parseInt(request.nextUrl.searchParams.get('limit') || '30'));

  const rows = (await query(
    `SELECT m.*,
        r.id AS reply_id, r.body AS reply_body, r.sender_id AS reply_sender_id,
        r.message_type AS reply_type, r.is_deleted AS reply_deleted,
        ${otherParticipant ? otherParticipant.last_read_message_id || 0 : 0} >= m.id AS is_read_by_other,
        (SELECT GROUP_CONCAT(JSON_OBJECT('userId', mr.user_id, 'emoji', mr.emoji) SEPARATOR ',')
           FROM message_reactions mr WHERE mr.message_id = m.id) AS reactions_json,
        (SELECT GROUP_CONCAT(JSON_OBJECT('url', mm.media_url, 'type', mm.media_type) ORDER BY mm.position SEPARATOR ',')
           FROM message_media mm WHERE mm.message_id = m.id) AS media_items_json
      FROM messages m
      LEFT JOIN messages r ON r.id = m.reply_to_id
      WHERE m.conversation_id = ?
        ${before ? 'AND m.id < ?' : ''}
        ${me.cleared_at ? 'AND m.created_at > ?' : ''}
        AND (m.visible_to_user_id IS NULL OR m.visible_to_user_id = ?)
        AND NOT EXISTS (SELECT 1 FROM message_deletes md WHERE md.message_id = m.id AND md.user_id = ?)
      ORDER BY m.id DESC
      LIMIT ${limit}`,
    [
      conversationId,
      ...(before ? [before] : []),
      ...(me.cleared_at ? [me.cleared_at] : []),
      decoded.id,
      decoded.id,
    ]
  )) as any[];

  return NextResponse.json(rows.reverse().map((r) => shapeMessage(r, decoded.id)));
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  // A moderator can restrict a user from OneChat for a period (e.g. after a
  // valid message report) via messaging_restricted_until - block sends
  // here rather than at the door, since the restriction can start mid-session.
  const restriction = await queryOne(
    `SELECT messaging_restricted_until FROM users WHERE id = ?`,
    [decoded.id]
  );
  if (restriction?.messaging_restricted_until && new Date(restriction.messaging_restricted_until) > new Date()) {
    return NextResponse.json(
      {
        error: `You're temporarily restricted from sending messages until ${new Date(
          restriction.messaging_restricted_until
        ).toLocaleString()} due to a reported violation.`,
        restrictedUntil: restriction.messaging_restricted_until,
      },
      { status: 403 }
    );
  }

  const conversationId = await getConversationIdByPublicId((await params).id);
  if (!conversationId) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  const me = await assertParticipant(conversationId, decoded.id);
  if (!me) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });

  // getOrCreateDirectConversation() only stops a *new* DM from being
  // created between blocked users - it never covered someone sending into
  // a thread that already existed before the block happened. For a direct
  // (1:1) conversation, re-check the block on every send.
  const convoType = (await queryOne('SELECT type FROM conversations WHERE id = ?', [conversationId]))?.type;
  if (convoType === 'direct') {
    const other = await queryOne(
      `SELECT user_id FROM conversation_participants WHERE conversation_id = ? AND user_id != ? AND left_at IS NULL LIMIT 1`,
      [conversationId, decoded.id]
    );
    if (other && (await isMessageBlocked(decoded.id, other.user_id))) {
      return NextResponse.json({ error: 'You cannot message this person' }, { status: 403 });
    }
  }

  const body = await request.json().catch(() => ({}));
  let {
    type = 'text',
    text,
    replyToId,
    forwardFromMessageId,
    imageUrl,
    mediaUrl,
    mediaDurationSeconds,
    isViewOnce,
    allowReplay,
    shareType,
    shareRefId,
    shareMeta,
    mediaItems, // extra photos/videos beyond the first
  } = body || {};

  if (forwardFromMessageId) {
    // Server decides the content for a forward - never trust the client's
    // body/media for this, so a forward can't be used to smuggle in
    // arbitrary content attributed to someone else's original message.
    const original = await queryOne(
      `SELECT m.* FROM messages m
       JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id
       WHERE m.id = ? AND cp.user_id = ? AND cp.left_at IS NULL AND m.is_deleted = 0`,
      [parseInt(forwardFromMessageId), decoded.id]
    );
    if (!original) {
      return NextResponse.json({ error: 'Original message not found or not accessible' }, { status: 404 });
    }
    type = original.message_type;
    text = original.body;
    imageUrl = original.image_url;
    mediaUrl = original.media_url;
    mediaDurationSeconds = original.media_duration_seconds;
    shareType = original.share_type;
    shareRefId = original.share_ref_id;
    shareMeta = original.share_meta ? JSON.parse(original.share_meta) : null;
    isViewOnce = false; // forwarding a view-once message doesn't carry the restriction over
  } else if (type !== 'text' && !MEDIA_TYPES.includes(type) && type !== 'share' && type !== 'link') {
    return NextResponse.json({ error: 'Invalid message type' }, { status: 400 });
  }

  if (type === 'share' && shareType && !SHARE_TYPES.includes(shareType)) {
    return NextResponse.json({ error: 'Invalid share type' }, { status: 400 });
  }

  if (type === 'text' && !text?.trim() && !imageUrl && !mediaUrl) {
    return NextResponse.json({ error: 'Message text is required' }, { status: 400 });
  }

  const result = await query(
    `INSERT INTO messages
       (conversation_id, sender_id, reply_to_id, body, image_url, message_type, media_url,
        media_duration_seconds, is_view_once, allow_replay, share_type, share_ref_id, share_meta,
        is_forwarded, forwarded_from_message_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      conversationId,
      decoded.id,
      replyToId ? parseInt(replyToId) : null,
      text?.trim() || null,
      type === 'image' ? imageUrl || null : null,
      type,
      type !== 'image' && type !== 'text' ? mediaUrl || null : null,
      mediaDurationSeconds || null,
      isViewOnce ? 1 : 0,
      allowReplay ? 1 : 0,
      type === 'share' || type === 'link' ? shareType || 'link' : null,
      shareRefId ? parseInt(shareRefId) : null,
      shareMeta ? JSON.stringify(shareMeta).slice(0, 60000) : null,
      forwardFromMessageId ? 1 : 0,
      forwardFromMessageId ? parseInt(forwardFromMessageId) : null,
    ]
  );

  const messageId = (result as any).insertId;

  if (Array.isArray(mediaItems) && mediaItems.length > 0) {
    for (let i = 0; i < mediaItems.length && i < 9; i++) {
      const item = mediaItems[i];
      if (!item?.url || !['image', 'video'].includes(item?.type)) continue;
      await query(
        `INSERT INTO message_media (message_id, media_url, media_type, position) VALUES (?, ?, ?, ?)`,
        [messageId, item.url, item.type, i]
      );
    }
  }

  await query(`UPDATE conversations SET last_message_at = NOW(), updated_at = NOW() WHERE id = ?`, [
    conversationId,
  ]);
  // Sending resets your own unread flag and read pointer; a fresh message
  // to everyone else should flip their thread back to "unread" only via
  // the natural unread_count query (manually_unread is a distinct, explicit
  // user action so we don't touch it here).
  await query(
    `UPDATE conversation_participants SET last_read_message_id = ?, last_read_at = NOW()
     WHERE conversation_id = ? AND user_id = ?`,
    [messageId, conversationId, decoded.id]
  );

  // If the recipient had fully "deleted" this conversation (left_at set),
  // a new incoming message needs to bring it back into their inbox - same
  // as any other messenger. Their cleared_at is untouched, so everything
  // before their delete point stays hidden; only this new message (and
  // anything after) becomes visible.
  await query(
    `UPDATE conversation_participants SET left_at = NULL
     WHERE conversation_id = ? AND user_id != ? AND left_at IS NOT NULL`,
    [conversationId, decoded.id]
  );

  const participants = (await query(
    'SELECT user_id FROM conversation_participants WHERE conversation_id = ? AND left_at IS NULL',
    [conversationId]
  )) as { user_id: number }[];

  notifyMentions({
    text,
    actorId: decoded.id,
    type: 'message_mention',
    messageId,
    allowedUserIds: participants.map((p) => p.user_id),
  }).catch(() => {});

  const row = await queryOne(
    `SELECT m.*,
        r.id AS reply_id, r.body AS reply_body, r.sender_id AS reply_sender_id,
        r.message_type AS reply_type, r.is_deleted AS reply_deleted,
        0 AS is_read_by_other, NULL AS reactions_json,
        (SELECT GROUP_CONCAT(JSON_OBJECT('url', mm.media_url, 'type', mm.media_type) ORDER BY mm.position SEPARATOR ',')
           FROM message_media mm WHERE mm.message_id = m.id) AS media_items_json
     FROM messages m LEFT JOIN messages r ON r.id = m.reply_to_id WHERE m.id = ?`,
    [messageId]
  );

  return NextResponse.json(shapeMessage(row, decoded.id), { status: 201 });
}
