import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { refreshMemberCount } from '@/lib/circles';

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

    const membership = await queryOne(
      'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, decoded.id]
    );
    if (!membership || membership.status !== 'active') {
      return NextResponse.json({ error: 'You are not a member of this circle' }, { status: 400 });
    }
    if (membership.role === 'owner') {
      return NextResponse.json(
        { error: 'Transfer ownership before leaving, or delete the circle instead' },
        { status: 400 }
      );
    }

    await query('DELETE FROM circle_members WHERE circle_id = ? AND user_id = ?', [circleId, decoded.id]);
    await refreshMemberCount(circleId);

    return NextResponse.json({ message: 'Left circle' });
  } catch (error) {
    console.error('Leave circle error:', error);
    return NextResponse.json({ error: 'Failed to leave circle' }, { status: 500 });
  }
}
