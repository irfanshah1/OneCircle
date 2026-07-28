import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const postId = parseInt(params.id);
    const reactions = await query(
      `SELECT r.type, u.id AS user_id, u.username, u.display_name, u.avatar_url, r.created_at
       FROM reactions r JOIN users u ON r.user_id = u.id
       WHERE r.post_id = ? ORDER BY r.created_at DESC`,
      [postId]
    );
    return NextResponse.json(reactions);
  } catch (error) {
    console.error('Get post reactions error:', error);
    return NextResponse.json({ error: 'Failed to fetch reactions' }, { status: 500 });
  }
}
