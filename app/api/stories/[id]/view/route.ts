import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewStory } from '@/lib/storyAudience';
import { resolveStoryId } from '@/lib/storyId';

// POST /api/stories/[id]/view — records that the current user watched this
// story. Idempotent (INSERT IGNORE on the (story_id, user_id) primary key),
// so the viewer can safely call it every time an item becomes visible.
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const storyId = await resolveStoryId(params.id);
    if (!storyId) return NextResponse.json({ error: 'Story not found or expired' }, { status: 404 });
    const story = await queryOne(
      'SELECT id, user_id, visibility FROM stories WHERE id = ? AND expires_at > NOW()',
      [storyId]
    );
    if (!story) return NextResponse.json({ error: 'Story not found or expired' }, { status: 404 });
    if (!(await canViewStory(decoded.id, story.user_id, story.id, story.visibility))) {
      return NextResponse.json({ error: 'Not allowed to view this story' }, { status: 403 });
    }

    // The owner viewing their own story never counts as a "view" - same as
    // Facebook, and the same rule the old count already implied by only
    // ever showing other people's avatars in the viewer list.
    if (story.user_id === decoded.id) {
      return NextResponse.json({ message: 'ok' });
    }

    const result = await query(
      'INSERT IGNORE INTO story_views (story_id, user_id) VALUES (?, ?)',
      [storyId, decoded.id]
    );
    if ((result as any).affectedRows > 0) {
      await query('UPDATE stories SET view_count = view_count + 1 WHERE id = ?', [storyId]);
    }

    return NextResponse.json({ message: 'ok' });
  } catch (error) {
    console.error('Mark story viewed error:', error);
    return NextResponse.json({ error: 'Failed to record view' }, { status: 500 });
  }
}
