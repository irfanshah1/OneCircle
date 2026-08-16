import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewStory } from '@/lib/storyAudience';
import { resolveStoryId } from '@/lib/storyId';

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const storyId = await resolveStoryId(params.id);
    if (!storyId) return NextResponse.json({ error: 'Story not found or expired' }, { status: 404 });
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    const story = await queryOne(
      `SELECT s.id, s.public_id, s.user_id, s.media_url, s.caption, s.visibility, s.view_count, s.expires_at,
              s.created_at, u.username, u.display_name, u.avatar_url
       FROM stories s JOIN users u ON s.user_id = u.id
       WHERE s.id = ? AND s.expires_at > NOW()`,
      [storyId]
    );
    if (!story) {
      return NextResponse.json({ error: 'Story not found or expired' }, { status: 404 });
    }
    if (!(await canViewStory(viewerId, story.user_id, story.id, story.visibility))) {
      return NextResponse.json({ error: 'Not allowed to view this story' }, { status: 403 });
    }

    // Two small follow-up lookups instead of correlated subqueries in the
    // SELECT above - see the comment in GET /api/stories for why.
    let viewedByMe = false;
    let myReaction: string | null = null;
    if (viewerId) {
      const [viewedRow, reactionRow] = await Promise.all([
        queryOne('SELECT 1 AS x FROM story_views WHERE story_id = ? AND user_id = ?', [story.id, viewerId]),
        queryOne('SELECT type FROM reactions WHERE story_id = ? AND user_id = ?', [story.id, viewerId]),
      ]);
      viewedByMe = !!viewedRow;
      myReaction = reactionRow?.type || null;
    }

    const { id: _internalId, ...rest } = story;
    return NextResponse.json({
      ...rest,
      id: story.public_id,
      viewed_by_me: viewedByMe,
      my_reaction: myReaction,
    });
  } catch (error) {
    console.error('Get story error:', error);
    return NextResponse.json({ error: 'Failed to fetch story' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const storyId = await resolveStoryId(params.id);
    if (!storyId) return NextResponse.json({ error: 'Story not found' }, { status: 404 });
    const story = await queryOne('SELECT id, user_id FROM stories WHERE id = ?', [storyId]);
    if (!story) return NextResponse.json({ error: 'Story not found' }, { status: 404 });
    if (story.user_id !== decoded.id) {
      return NextResponse.json({ error: 'Not allowed to delete this story' }, { status: 403 });
    }

    await query('DELETE FROM stories WHERE id = ?', [storyId]);
    return NextResponse.json({ message: 'Story deleted' });
  } catch (error) {
    console.error('Delete story error:', error);
    return NextResponse.json({ error: 'Failed to delete story' }, { status: 500 });
  }
}
