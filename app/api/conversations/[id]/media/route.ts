import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { getConversationIdByPublicId } from '@/lib/conversations';

// GET ?kind=media|files|links - powers the Details panel's "Media, files
// & links" drawer.
//   media = photos, videos, GIFs, stickers
//   files = voice notes (the only "file" attachment this app has)
//   links = messages with a URL in them, plus shared link cards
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

  const kindParam = request.nextUrl.searchParams.get('kind');
  const kind = kindParam === 'files' ? 'files' : kindParam === 'links' ? 'links' : 'media';

  let where = 'm.conversation_id = ? AND m.is_deleted = 0';
  const values: any[] = [conversationId];
  if (me.cleared_at) {
    where += ' AND m.created_at > ?';
    values.push(me.cleared_at);
  }
  // Same visibility rule as the thread itself - a private system notice
  // (nickname changes, etc.) never belongs in a shared media/files/links
  // drawer, and one addressed to someone else must never leak into mine.
  where += ' AND (m.visible_to_user_id IS NULL OR m.visible_to_user_id = ?)';
  values.push(decoded.id);
  where += ` AND NOT EXISTS (SELECT 1 FROM message_deletes md WHERE md.message_id = m.id AND md.user_id = ?)`;
  values.push(decoded.id);

  if (kind === 'files') {
    where += ` AND m.message_type = 'voice'`;
  } else if (kind === 'media') {
    where += ` AND m.message_type IN ('image','video','gif','sticker')`;
  } else {
    // links: a plain text message containing a URL, or a shared link card.
    where += ` AND ((m.message_type = 'text' AND m.body REGEXP '(https?://|www\\\\.)[^ ]+')
                  OR (m.message_type IN ('share','link') AND (m.share_type = 'link' OR m.share_type IS NULL)))`;
  }
  // Skip view-once media the viewer hasn't (or can't) reopen - it isn't
  // meant to linger in a browsable drawer.
  where += ` AND m.is_view_once = 0`;

  const rows = (await query(
    `SELECT m.id, m.message_type, m.body, m.image_url, m.media_url, m.share_meta, m.created_at
     FROM messages m WHERE ${where}
     ORDER BY m.id DESC LIMIT 100`,
    values
  )) as any[];

  return NextResponse.json(
    rows.map((r) => {
      const shareMeta = r.share_meta ? JSON.parse(r.share_meta) : null;
      return {
        id: r.id,
        type: r.message_type,
        url: r.image_url || r.media_url || shareMeta?.url || extractUrl(r.body),
        title: shareMeta?.title || null,
        body: r.message_type === 'text' ? r.body : null,
        createdAt: r.created_at,
      };
    })
  );
}

// Kept intentionally simple (conservative http/https + www. forms only) -
// matches what the composer already linkifies, so what shows up here is
// exactly what renders as a tappable link in the thread.
const URL_RE = /((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)'"\]])/i;
function extractUrl(text: string | null): string | null {
  if (!text) return null;
  const m = URL_RE.exec(text);
  if (!m) return null;
  return /^https?:\/\//i.test(m[0]) ? m[0] : `https://${m[0]}`;
}
