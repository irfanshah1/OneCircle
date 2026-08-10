import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireChatAccess } from '@/lib/chatSecurity';
import { canMessageUser, stripPrivateAvatars } from '@/lib/privacy';

// GET /api/conversations/search-users?q=
//
// Powers the "start a new chat" part of the messages page search bar.
// This is deliberately NOT the same as the general people-search
// (/api/search) - that one is for finding a profile to visit, and finding
// someone there says nothing about whether you're allowed to message
// them. This endpoint only ever returns people who pass the exact same
// check getOrCreateDirectConversation() enforces when a thread is
// actually created (friends, or anyone whose message_privacy setting
// permits it), so the search results themselves can never imply
// permission that doesn't exist - there's no bypass path where showing
// up in this list lets you start a conversation you otherwise couldn't.
export async function GET(request: NextRequest) {
  const auth = await requireChatAccess(request);
  if (auth instanceof NextResponse) return auth;
  const decoded = auth;

  const q = (request.nextUrl.searchParams.get('q') || '').trim();
  if (q.length < 1) return NextResponse.json([]);

  const like = `%${q}%`;
  const startsWith = `${q}%`;

  const candidates = (await query(
    `SELECT u.id, u.username, u.display_name, u.avatar_url, u.is_private, u.avatar_privacy,
            u.message_privacy,
            EXISTS (
              SELECT 1 FROM friend_requests fr WHERE fr.status = 'accepted'
                AND ((fr.sender_id = ? AND fr.recipient_id = u.id) OR (fr.sender_id = u.id AND fr.recipient_id = ?))
            ) AS is_friend
     FROM users u
     WHERE u.status = 'active'
       AND u.id != ?
       AND (u.username LIKE ? OR u.display_name LIKE ?)
       AND NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = ? AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ?)
       )
     ORDER BY (u.username LIKE ? OR u.display_name LIKE ?) DESC, CHAR_LENGTH(u.display_name) ASC
     LIMIT 40`,
    [decoded.id, decoded.id, decoded.id, like, like, decoded.id, decoded.id, startsWith, startsWith]
  )) as any[];

  // Friends always pass without a further lookup (canMessageUser would
  // just confirm the same thing at the cost of another query); everyone
  // else needs their own message_privacy checked - the search box only
  // ever surfaces someone if a thread with them could actually be opened.
  const allowed: any[] = [];
  for (const c of candidates) {
    if (c.is_friend || (await canMessageUser(decoded.id, c.id, c.message_privacy || 'everyone'))) {
      allowed.push(c);
    }
    if (allowed.length >= 20) break;
  }

  await stripPrivateAvatars(decoded.id, allowed);

  return NextResponse.json(
    allowed.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      isFriend: !!r.is_friend,
    }))
  );
}
