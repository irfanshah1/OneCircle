import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewCircle, isAdminRole, isStaffRole, refreshMemberCount, logActivity } from '@/lib/circles';
import { createNotification } from '@/lib/notifications';
import { stripPrivateAvatars } from '@/lib/privacy';

function getViewerId(request: NextRequest): number {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? 0;
}

// GET /api/circles/[id]/members?role=&page=
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    const circleId = parseInt(params.id);
    const { allowed, circle, membership } = await canViewCircle(circleId, viewerId);
    if (!allowed || !circle) return NextResponse.json({ error: 'Circle not found' }, { status: 404 });

    const role = request.nextUrl.searchParams.get('role');
    const page = Math.max(1, parseInt(request.nextUrl.searchParams.get('page') || '1'));
    const limit = Math.min(100, parseInt(request.nextUrl.searchParams.get('limit') || '30'));
    const offset = (page - 1) * limit;

    const q = (request.nextUrl.searchParams.get('q') || '').trim();
    let where = "cm.circle_id = ? AND cm.status = 'active'";
    const p: any[] = [circleId];
    if (role) {
      where += ' AND cm.role = ?';
      p.push(role);
    }
    if (q) {
      where += ' AND (u.username LIKE ? OR u.display_name LIKE ?)';
      p.push(`%${q}%`, `%${q}%`);
    }

    const members = (await query(
      `SELECT cm.user_id, cm.role, cm.joined_at, u.id, u.username, u.display_name, u.avatar_url,
              u.is_private, u.avatar_privacy
       FROM circle_members cm JOIN users u ON u.id = cm.user_id
       WHERE ${where}
       ORDER BY FIELD(cm.role,'owner','admin','moderator','member'), cm.joined_at ASC
       LIMIT ${limit} OFFSET ${offset}`,
      p
    )) as any[];
    // Being in the same circle doesn't imply friendship, so a member's
    // avatar privacy setting still applies to this list exactly like it
    // would on their profile.
    await stripPrivateAvatars(viewerId, members);

    return NextResponse.json(members);
  } catch (error) {
    console.error('List members error:', error);
    return NextResponse.json({ error: 'Failed to load members' }, { status: 500 });
  }
}

// PATCH /api/circles/[id]/members  { userId, role }  - promote/demote
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const circleId = parseInt(params.id);
    const body = await request.json();
    const targetUserId = parseInt(body.userId);
    const newRole = body.role;

    if (!['admin', 'moderator', 'member'].includes(newRole)) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
    }

    const actor = await queryOne(
      'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, viewerId]
    );
    if (!actor || actor.status !== 'active' || !isAdminRole(actor.role)) {
      return NextResponse.json({ error: 'Only admins can change roles' }, { status: 403 });
    }

    const target = await queryOne(
      'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, targetUserId]
    );
    if (!target || target.status !== 'active') {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 });
    }
    if (target.role === 'owner') {
      return NextResponse.json({ error: "Owner's role can't be changed" }, { status: 400 });
    }
    // only the owner can promote someone to admin
    if (newRole === 'admin' && actor.role !== 'owner') {
      return NextResponse.json({ error: 'Only the owner can appoint admins' }, { status: 403 });
    }

    await query('UPDATE circle_members SET role = ? WHERE circle_id = ? AND user_id = ?', [
      newRole,
      circleId,
      targetUserId,
    ]);
    await logActivity(circleId, viewerId, 'role_changed', 'user', targetUserId);
    createNotification({
      recipientId: targetUserId,
      actorId: viewerId,
      type: 'circle_role_change',
      circleId,
    }).catch(() => {});

    return NextResponse.json({ message: 'Role updated' });
  } catch (error) {
    console.error('Update member role error:', error);
    return NextResponse.json({ error: 'Failed to update role' }, { status: 500 });
  }
}

// DELETE /api/circles/[id]/members?userId=&ban=true  - remove or ban a member
export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const circleId = parseInt(params.id);
    const targetUserId = parseInt(request.nextUrl.searchParams.get('userId') || '0');
    const ban = request.nextUrl.searchParams.get('ban') === 'true';
    if (!targetUserId) return NextResponse.json({ error: 'userId is required' }, { status: 400 });

    const actor = await queryOne(
      'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, viewerId]
    );
    const isSelf = targetUserId === viewerId;
    if (!isSelf && (!actor || actor.status !== 'active' || !isStaffRole(actor.role))) {
      return NextResponse.json({ error: 'Only staff can remove members' }, { status: 403 });
    }

    const target = await queryOne(
      'SELECT role FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, targetUserId]
    );
    if (target?.role === 'owner') {
      return NextResponse.json({ error: 'The owner cannot be removed' }, { status: 400 });
    }
    // moderators can only remove plain members, not other staff
    if (!isSelf && actor.role === 'moderator' && target?.role !== 'member') {
      return NextResponse.json({ error: 'Moderators can only remove regular members' }, { status: 403 });
    }

    if (ban && !isSelf) {
      await query(
        `UPDATE circle_members SET status = 'banned' WHERE circle_id = ? AND user_id = ?`,
        [circleId, targetUserId]
      );
    } else {
      await query('DELETE FROM circle_members WHERE circle_id = ? AND user_id = ?', [circleId, targetUserId]);
    }
    await refreshMemberCount(circleId);

    return NextResponse.json({ message: ban ? 'Member banned' : 'Member removed' });
  } catch (error) {
    console.error('Remove member error:', error);
    return NextResponse.json({ error: 'Failed to remove member' }, { status: 500 });
  }
}