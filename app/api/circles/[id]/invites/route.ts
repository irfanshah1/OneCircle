import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { createNotification } from '@/lib/notifications';

function getViewerId(request: NextRequest): number {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? 0;
}

// POST /api/circles/[id]/invites  { userIds: number[] }
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const circleId = parseInt(params.id);

    const membership = await queryOne(
      'SELECT status FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, viewerId]
    );
    if (!membership || membership.status !== 'active') {
      return NextResponse.json({ error: 'Only members can invite others' }, { status: 403 });
    }

    const body = await request.json();
    const userIds: number[] = Array.isArray(body.userIds) ? body.userIds.map((n: any) => parseInt(n)) : [];
    if (!userIds.length) return NextResponse.json({ error: 'userIds is required' }, { status: 400 });

    let sent = 0;
    for (const uid of userIds) {
      if (!uid || uid === viewerId) continue;
      const already = await queryOne(
        'SELECT status FROM circle_members WHERE circle_id = ? AND user_id = ?',
        [circleId, uid]
      );
      if (already?.status === 'active') continue;

      await query(
        `INSERT INTO circle_invites (circle_id, inviter_id, invitee_id, status)
         VALUES (?, ?, ?, 'pending')
         ON DUPLICATE KEY UPDATE status = 'pending', inviter_id = VALUES(inviter_id), responded_at = NULL`,
        [circleId, viewerId, uid]
      );
      createNotification({
        recipientId: uid,
        actorId: viewerId,
        type: 'circle_invite',
        circleId,
      }).catch(() => {});
      sent += 1;
    }

    return NextResponse.json({ message: `Invited ${sent} ${sent === 1 ? 'person' : 'people'}` });
  } catch (error) {
    console.error('Send circle invite error:', error);
    return NextResponse.json({ error: 'Failed to send invites' }, { status: 500 });
  }
}
