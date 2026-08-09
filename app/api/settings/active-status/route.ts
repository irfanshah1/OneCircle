import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

// Backs the "Active status" privacy customization in Settings -> Privacy:
//   GET    -> the caller's current exception list (who's in it, shaped for
//             display - meaning depends on their active_status_privacy:
//             the "only these friends can see it" list in 'some_friends'
//             mode, or the "hide it from these friends" list in
//             'except_friends' mode).
//   POST   { targetId } -> add a friend to the list
//   DELETE { targetId } -> remove a friend from the list
//
// The list itself is mode-agnostic storage (see migrations/2026-08-09_*);
// switching modes in Settings re-interprets the same rows rather than
// wiping them, same as Facebook's Active Status exceptions behave.

async function getAuthedUserId(request: NextRequest): Promise<number | null> {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  if (!token) return null;
  const decoded = verifyToken(token);
  return decoded?.id ?? null;
}

export async function GET(request: NextRequest) {
  const userId = await getAuthedUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rows = (await query(
    `SELECT u.id, u.username, u.display_name, u.avatar_url
     FROM active_status_exceptions ase
     JOIN users u ON u.id = ase.target_id
     WHERE ase.user_id = ?
     ORDER BY u.display_name ASC`,
    [userId]
  )) as any[];

  return NextResponse.json({ users: rows });
}

export async function POST(request: NextRequest) {
  const userId = await getAuthedUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const targetId = Number(body.targetId);
  if (!targetId || targetId === userId) {
    return NextResponse.json({ error: 'A valid targetId is required' }, { status: 400 });
  }

  // Only friends are meaningful here - the whole feature is friends-only,
  // so a non-friend id can't do anything either way, but keep the list
  // clean rather than silently accepting garbage.
  const isFriend = await query(
    `SELECT 1 AS x FROM friend_requests
     WHERE status = 'accepted' AND ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?))`,
    [userId, targetId, targetId, userId]
  ) as any[];
  if (!isFriend.length) {
    return NextResponse.json({ error: 'You can only pick from your friends list' }, { status: 400 });
  }

  await query(
    'INSERT IGNORE INTO active_status_exceptions (user_id, target_id) VALUES (?, ?)',
    [userId, targetId]
  );

  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const userId = await getAuthedUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const targetId = Number(body.targetId);
  if (!targetId) return NextResponse.json({ error: 'A valid targetId is required' }, { status: 400 });

  await query('DELETE FROM active_status_exceptions WHERE user_id = ? AND target_id = ?', [userId, targetId]);

  return NextResponse.json({ ok: true });
}
