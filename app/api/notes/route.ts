import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { filterLastActive } from '@/lib/activeStatusPrivacy';

const NOTE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_NOTE_LEN = 60;

// GET /api/notes - your own live note (if any) plus your friends' live
// notes, most-recently-posted first. Same 24h-disappearing idea as
// Instagram's note above the DM inbox.
export async function GET(request: NextRequest) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const rows = (await query(
    `SELECT n.id, n.user_id, n.text, n.emoji, n.expires_at, n.created_at,
            u.username, u.display_name, u.avatar_url, u.last_active_at
     FROM notes n
     JOIN users u ON u.id = n.user_id
     WHERE n.expires_at > NOW()
       AND (
         n.user_id = ?
         OR n.user_id IN (
           SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END
           FROM friend_requests
           WHERE status = 'accepted' AND (sender_id = ? OR recipient_id = ?)
         )
       )
     ORDER BY n.user_id = ? DESC, n.created_at DESC
     LIMIT 50`,
    [decoded.id, decoded.id, decoded.id, decoded.id, decoded.id]
  )) as any[];

  // Note authors here are all friends (or the viewer themself) by
  // construction, but a friend's active_status_privacy might still be
  // 'off', 'some_friends', or 'except_friends' - same gate as everywhere
  // else, not just a blanket "they're a friend so show it".
  const visibleRows = await filterLastActive(decoded.id, rows, { idKey: 'user_id' });

  return NextResponse.json(
    visibleRows.map((r) => ({
      id: r.id,
      text: r.text,
      emoji: r.emoji,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
      isMine: r.user_id === decoded.id,
      user: {
        id: r.user_id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: r.avatar_url,
        lastActiveAt: r.last_active_at,
      },
    }))
  );
}

// POST /api/notes { text, emoji? } - replaces your current note (one live
// note per person, like Instagram - posting a new one clears the old one).
export async function POST(request: NextRequest) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const body = await request.json().catch(() => ({}));
  const text = String(body.text || '').trim().slice(0, MAX_NOTE_LEN);
  const emoji = body.emoji ? String(body.emoji).slice(0, 8) : null;
  if (!text) return NextResponse.json({ error: 'Note text is required' }, { status: 400 });

  const expiresAt = new Date(Date.now() + NOTE_TTL_MS);
  await query(
    `INSERT INTO notes (user_id, text, emoji, expires_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE text = VALUES(text), emoji = VALUES(emoji),
       expires_at = VALUES(expires_at), created_at = NOW(), updated_at = NOW()`,
    [decoded.id, text, emoji, expiresAt]
  );

  const mine = await queryOne('SELECT id, text, emoji, expires_at, created_at FROM notes WHERE user_id = ?', [decoded.id]);
  return NextResponse.json({
    id: mine.id,
    text: mine.text,
    emoji: mine.emoji,
    createdAt: mine.created_at,
    expiresAt: mine.expires_at,
    isMine: true,
  }, { status: 201 });
}

// DELETE /api/notes - remove your current note early.
export async function DELETE(request: NextRequest) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  await query('DELETE FROM notes WHERE user_id = ?', [decoded.id]);
  return NextResponse.json({ ok: true });
}
