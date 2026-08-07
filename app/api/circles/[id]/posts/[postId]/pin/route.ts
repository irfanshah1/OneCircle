import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { isStaffRole } from '@/lib/circles';

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string; postId: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const circleId = parseInt(params.id);
    const postId = parseInt(params.postId);

    const membership = await queryOne(
      'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, decoded.id]
    );
    if (!membership || membership.status !== 'active' || !isStaffRole(membership.role)) {
      return NextResponse.json({ error: 'Only circle staff can pin announcements' }, { status: 403 });
    }

    const post = await queryOne('SELECT id, is_pinned FROM posts WHERE id = ? AND circle_id = ?', [
      postId,
      circleId,
    ]);
    if (!post) return NextResponse.json({ error: 'Post not found in this circle' }, { status: 404 });

    const nextPinned = post.is_pinned ? 0 : 1;
    await query('UPDATE posts SET is_pinned = ? WHERE id = ?', [nextPinned, postId]);

    return NextResponse.json({ message: nextPinned ? 'Pinned as announcement' : 'Unpinned', isPinned: !!nextPinned });
  } catch (error) {
    console.error('Pin circle post error:', error);
    return NextResponse.json({ error: 'Failed to update pin' }, { status: 500 });
  }
}
