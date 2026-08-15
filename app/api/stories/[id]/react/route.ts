import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { createNotification } from '@/lib/notifications';
import { canViewStory } from '@/lib/storyAudience';
import { resolveStoryId } from '@/lib/storyId';

const VALID_TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry', 'care'];

// POST /api/stories/[id]/react { reactionType } — same toggle/switch/remove
// semantics as POST /api/posts/[id]/like, reusing the shared `reactions`
// table (story_id column) so reactor UI and counts stay consistent with
// posts/comments across the app.
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const storyId = await resolveStoryId(params.id);
    if (!storyId) return NextResponse.json({ error: 'Story not found or expired' }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const reactionType = VALID_TYPES.includes(body.reactionType) ? body.reactionType : 'love';

    const story = await queryOne(
      'SELECT id, user_id, visibility FROM stories WHERE id = ? AND expires_at > NOW()',
      [storyId]
    );
    if (!story) return NextResponse.json({ error: 'Story not found or expired' }, { status: 404 });
    if (!(await canViewStory(decoded.id, story.user_id, story.id, story.visibility))) {
      return NextResponse.json({ error: 'Not allowed to react to this story' }, { status: 403 });
    }

    const existing = (await query(
      'SELECT id, type FROM reactions WHERE story_id = ? AND user_id = ?',
      [storyId, decoded.id]
    )) as any[];

    if (existing.length > 0 && existing[0].type === reactionType) {
      await query('DELETE FROM reactions WHERE id = ?', [existing[0].id]);
      return NextResponse.json({ message: 'Reaction removed', reaction: null });
    }

    if (existing.length > 0) {
      await query('UPDATE reactions SET type = ?, created_at = NOW() WHERE id = ?', [
        reactionType,
        existing[0].id,
      ]);
      return NextResponse.json({ message: 'Reaction updated', reaction: reactionType });
    }

    await query('INSERT INTO reactions (user_id, story_id, type) VALUES (?, ?, ?)', [
      decoded.id,
      storyId,
      reactionType,
    ]);

    if (story.user_id !== decoded.id) {
      createNotification({
        recipientId: story.user_id,
        actorId: decoded.id,
        type: 'reaction',
        storyId,
      }).catch(() => {});
    }

    return NextResponse.json({ message: 'Reaction added', reaction: reactionType }, { status: 201 });
  } catch (error) {
    console.error('React to story error:', error);
    return NextResponse.json({ error: 'Failed to react to story' }, { status: 500 });
  }
}
