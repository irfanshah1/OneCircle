import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { isAdminRole, refreshMemberCount, logActivity } from '@/lib/circles';
import { createNotification } from '@/lib/notifications';

function getViewerId(request: NextRequest): number {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? 0;
}

async function requireStaff(circleId: number, viewerId: number) {
  const m = await queryOne(
    'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
    [circleId, viewerId]
  );
  return m && m.status === 'active' && isAdminRole(m.role);
}

// GET /api/circles/[id]/requests - pending join requests (admins/owner only)
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    const circleId = parseInt(params.id);
    if (!viewerId || !(await requireStaff(circleId, viewerId))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const requests = await query(
      `SELECT cm.user_id, cm.joined_at AS requested_at, u.username, u.display_name, u.avatar_url
       FROM circle_members cm JOIN users u ON u.id = cm.user_id
       WHERE cm.circle_id = ? AND cm.status = 'pending'
       ORDER BY cm.joined_at ASC`,
      [circleId]
    );
    return NextResponse.json(requests);
  } catch (error) {
    console.error('List join requests error:', error);
    return NextResponse.json({ error: 'Failed to load requests' }, { status: 500 });
  }
}

// POST /api/circles/[id]/requests  { userId, action: 'approve'|'reject' }
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    const circleId = parseInt(params.id);
    if (!viewerId || !(await requireStaff(circleId, viewerId))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const targetUserId = parseInt(body.userId);
    const action = body.action;
    if (!['approve', 'reject'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const pending = await queryOne(
      `SELECT id FROM circle_members WHERE circle_id = ? AND user_id = ? AND status = 'pending'`,
      [circleId, targetUserId]
    );
    if (!pending) return NextResponse.json({ error: 'Request not found' }, { status: 404 });

    if (action === 'approve') {
      await query(`UPDATE circle_members SET status = 'active' WHERE id = ?`, [pending.id]);
      await refreshMemberCount(circleId);
      await logActivity(circleId, targetUserId, 'joined');
      createNotification({
        recipientId: targetUserId,
        actorId: viewerId,
        type: 'circle_request_approved',
        circleId,
      }).catch(() => {});
    } else {
      await query('DELETE FROM circle_members WHERE id = ?', [pending.id]);
    }

    return NextResponse.json({ message: action === 'approve' ? 'Request approved' : 'Request rejected' });
  } catch (error) {
    console.error('Handle join request error:', error);
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}
