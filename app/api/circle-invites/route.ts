import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { refreshMemberCount, logActivity } from '@/lib/circles';

function getViewerId(request: NextRequest): number {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? 0;
}

// GET /api/circle-invites - my pending invites
export async function GET(request: NextRequest) {
  try {
    const viewerId = getViewerId(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const invites = await query(
      `SELECT ci.id, ci.circle_id, ci.created_at, c.name, c.slug, c.cover_image_url, c.type,
              u.username AS inviter_username, u.display_name AS inviter_display_name
       FROM circle_invites ci
       JOIN circles c ON c.id = ci.circle_id AND c.is_deleted = 0
       JOIN users u ON u.id = ci.inviter_id
       WHERE ci.invitee_id = ? AND ci.status = 'pending'
       ORDER BY ci.created_at DESC`,
      [viewerId]
    );
    return NextResponse.json(invites);
  } catch (error) {
    console.error('List my circle invites error:', error);
    return NextResponse.json({ error: 'Failed to load invites' }, { status: 500 });
  }
}

// POST /api/circle-invites  { inviteId, action: 'accept'|'decline' }
export async function POST(request: NextRequest) {
  try {
    const viewerId = getViewerId(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const inviteId = parseInt(body.inviteId);
    const action = body.action;
    if (!['accept', 'decline'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const invite = await queryOne(
      `SELECT * FROM circle_invites WHERE id = ? AND invitee_id = ? AND status = 'pending'`,
      [inviteId, viewerId]
    );
    if (!invite) return NextResponse.json({ error: 'Invite not found' }, { status: 404 });

    await query('UPDATE circle_invites SET status = ?, responded_at = NOW() WHERE id = ?', [
      action === 'accept' ? 'accepted' : 'declined',
      inviteId,
    ]);

    if (action === 'accept') {
      await query(
        `INSERT INTO circle_members (circle_id, user_id, role, status) VALUES (?, ?, 'member', 'active')
         ON DUPLICATE KEY UPDATE status = 'active'`,
        [invite.circle_id, viewerId]
      );
      await refreshMemberCount(invite.circle_id);
      await logActivity(invite.circle_id, viewerId, 'joined');
    }

    return NextResponse.json({ message: action === 'accept' ? 'Joined circle' : 'Invite declined' });
  } catch (error) {
    console.error('Respond to circle invite error:', error);
    return NextResponse.json({ error: 'Failed to respond to invite' }, { status: 500 });
  }
}
