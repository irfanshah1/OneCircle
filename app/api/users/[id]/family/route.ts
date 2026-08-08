import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { createNotification } from '@/lib/notifications';

async function resolveUserId(idOrUsername: string): Promise<number | null> {
  if (/^\d+$/.test(idOrUsername)) return parseInt(idOrUsername, 10);
  const row = await queryOne('SELECT id FROM users WHERE username = ?', [idOrUsername]);
  return row ? row.id : null;
}

const RELATIONSHIP_TYPES = [
  'father', 'mother', 'parent', 'sibling', 'brother', 'sister', 'spouse',
  'husband', 'wife', 'partner', 'child', 'son', 'daughter', 'cousin',
  'grandparent', 'grandchild', 'uncle', 'aunt', 'nephew', 'niece', 'other',
];

// POST /api/users/:id/family -> add a family member (owner only)
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    const userId = await resolveUserId(params.id);
    if (!decoded || !userId || decoded.id !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const relationshipType = String(body.relationshipType || '').toLowerCase();
    const displayName = body.displayName ? String(body.displayName).slice(0, 100) : null;
    const relatedUsername = body.relatedUsername ? String(body.relatedUsername) : null;

    if (!RELATIONSHIP_TYPES.includes(relationshipType)) {
      return NextResponse.json({ error: 'Invalid relationship type' }, { status: 400 });
    }
    if (!displayName && !relatedUsername) {
      return NextResponse.json({ error: 'Provide a name or a username' }, { status: 400 });
    }

    let relatedUserId: number | null = null;
    if (relatedUsername) {
      const related = await queryOne('SELECT id FROM users WHERE username = ?', [relatedUsername]);
      if (!related) {
        return NextResponse.json({ error: 'No account found with that username' }, { status: 404 });
      }
      relatedUserId = related.id;
    }

    // Linking to a real account starts as "pending" (mirrors friend requests);
    // a plain name-only entry is confirmed immediately since no one needs to approve it.
    const status = relatedUserId ? 'pending' : 'confirmed';

    const result = await query(
      `INSERT INTO user_family_members (user_id, related_user_id, relationship_type, display_name, status)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, relatedUserId, relationshipType, displayName, status]
    );

    // Linking to a real account needs that account's OK before it's a real
    // relationship - notify them so there's actually a way to find and
    // accept the request (previously nothing ever told them it existed).
    if (relatedUserId && status === 'pending') {
      createNotification({
        recipientId: relatedUserId,
        actorId: userId,
        type: 'family_request',
      }).catch(() => {});
    }

    return NextResponse.json(
      { id: (result as any).insertId, status, message: 'Family member added' },
      { status: 201 }
    );
  } catch (error) {
    console.error('Add family member error:', error);
    return NextResponse.json({ error: 'Failed to add family member' }, { status: 500 });
  }
}

// PATCH /api/users/:id/family  { memberId, action: 'accept'|'reject' }
// Only the person being linked (related_user_id) can respond - :id here is
// that person, mirroring how friend-request responses work.
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    const userId = await resolveUserId(params.id);
    if (!decoded || !userId || decoded.id !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const action = body.action;
    if (!['accept', 'reject'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    // Accept either the family_members row id directly, or the id of the
    // person who sent the request (requesterId) - the notification itself
    // only knows who the actor was, not the row id, so this lets the
    // notification's Accept/Decline buttons work without an extra lookup.
    let record: any = null;
    if (body.memberId != null) {
      const memberId = parseInt(body.memberId);
      record = await queryOne(
        `SELECT * FROM user_family_members WHERE id = ? AND related_user_id = ? AND status = 'pending'`,
        [memberId, userId]
      );
    } else if (body.requesterId != null) {
      const requesterId = parseInt(body.requesterId);
      record = await queryOne(
        `SELECT * FROM user_family_members WHERE user_id = ? AND related_user_id = ? AND status = 'pending'
         ORDER BY id DESC LIMIT 1`,
        [requesterId, userId]
      );
    }
    if (!record) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    const memberId = record.id;

    if (action === 'accept') {
      // 'status' only has 'pending'/'confirmed' - there's no 'rejected' value,
      // so declining just removes the row, same as a friend-request decline.
      await query(`UPDATE user_family_members SET status = 'confirmed' WHERE id = ?`, [memberId]);
      createNotification({
        recipientId: record.user_id,
        actorId: userId,
        type: 'family_accept',
      }).catch(() => {});
      return NextResponse.json({ message: 'Family connection confirmed' });
    }

    await query('DELETE FROM user_family_members WHERE id = ?', [memberId]);
    return NextResponse.json({ message: 'Request declined' });
  } catch (error) {
    console.error('Respond to family request error:', error);
    return NextResponse.json({ error: 'Failed to respond to request' }, { status: 500 });
  }
}

// DELETE /api/users/:id/family?memberId=123 -> remove a family member (owner only)
export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    const userId = await resolveUserId(params.id);
    if (!decoded || !userId || decoded.id !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const memberId = request.nextUrl.searchParams.get('memberId');
    if (!memberId) return NextResponse.json({ error: 'memberId is required' }, { status: 400 });

    // Either side of a confirmed link can remove it; only the original
    // adder can cancel while it's still pending.
    await query(
      `DELETE FROM user_family_members
       WHERE id = ? AND (user_id = ? OR (related_user_id = ? AND status = 'confirmed'))`,
      [memberId, userId, userId]
    );
    return NextResponse.json({ message: 'Removed' });
  } catch (error) {
    console.error('Remove family member error:', error);
    return NextResponse.json({ error: 'Failed to remove family member' }, { status: 500 });
  }
}
