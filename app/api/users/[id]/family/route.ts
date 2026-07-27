import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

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

    return NextResponse.json(
      { id: (result as any).insertId, status, message: 'Family member added' },
      { status: 201 }
    );
  } catch (error) {
    console.error('Add family member error:', error);
    return NextResponse.json({ error: 'Failed to add family member' }, { status: 500 });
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

    await query('DELETE FROM user_family_members WHERE id = ? AND user_id = ?', [memberId, userId]);
    return NextResponse.json({ message: 'Removed' });
  } catch (error) {
    console.error('Remove family member error:', error);
    return NextResponse.json({ error: 'Failed to remove family member' }, { status: 500 });
  }
}
