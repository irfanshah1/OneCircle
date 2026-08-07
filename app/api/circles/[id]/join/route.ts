import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { refreshMemberCount, logActivity, isAdminRole } from '@/lib/circles';
import { createNotification } from '@/lib/notifications';

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    const circleId = parseInt(params.id);

    const circle = await queryOne('SELECT id, privacy, is_deleted FROM circles WHERE id = ?', [circleId]);
    if (!circle || circle.is_deleted) return NextResponse.json({ error: 'Circle not found' }, { status: 404 });
    if (circle.privacy === 'secret') {
      return NextResponse.json({ error: 'This circle is invite-only' }, { status: 403 });
    }

    const existing = await queryOne(
      'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, decoded.id]
    );
    if (existing?.status === 'active') {
      return NextResponse.json({ message: 'Already a member', status: 'active' });
    }
    if (existing?.status === 'pending') {
      return NextResponse.json({ message: 'Join request already pending', status: 'pending' });
    }
    if (existing?.status === 'banned') {
      return NextResponse.json({ error: 'You have been removed from this circle' }, { status: 403 });
    }

    const status = circle.privacy === 'public' ? 'active' : 'pending';

    await query(
      `INSERT INTO circle_members (circle_id, user_id, role, status) VALUES (?, ?, 'member', ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status)`,
      [circleId, decoded.id, status]
    );

    if (status === 'active') {
      await refreshMemberCount(circleId);
      await logActivity(circleId, decoded.id, 'joined');
    } else {
      // notify admins/owner of the pending request
      const staff = (await query(
        `SELECT user_id FROM circle_members WHERE circle_id = ? AND status = 'active' AND role IN ('owner','admin')`,
        [circleId]
      )) as any[];
      for (const s of staff) {
        createNotification({
          recipientId: s.user_id,
          actorId: decoded.id,
          type: 'circle_join_request',
          circleId,
        }).catch(() => {});
      }
    }

    return NextResponse.json({ message: status === 'active' ? 'Joined circle' : 'Join request sent', status });
  } catch (error) {
    console.error('Join circle error:', error);
    return NextResponse.json({ error: 'Failed to join circle' }, { status: 500 });
  }
}
