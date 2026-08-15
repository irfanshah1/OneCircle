import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { resolveStoryId } from '@/lib/storyId';

// GET /api/stories/[id]/viewers — owner-only. Lists everyone who has
// watched this story (most recent first), each with their reaction (if
// any) and, when a DM thread already exists between the owner and that
// viewer, the conversation's public id so the client can deep-link
// straight into "message them" from the viewers sheet. We never create a
// conversation here — this is a read, not a "start chatting" action — so
// viewers with no existing thread simply come back with conversationId: null.
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const storyId = await resolveStoryId(params.id);
    if (!storyId) return NextResponse.json({ error: 'Story not found' }, { status: 404 });
    const story = await queryOne('SELECT id, user_id, view_count FROM stories WHERE id = ?', [storyId]);
    if (!story) return NextResponse.json({ error: 'Story not found' }, { status: 404 });
    if (story.user_id !== decoded.id) {
      return NextResponse.json({ error: 'Only the story owner can see viewers' }, { status: 403 });
    }

    const viewers = (await query(
      `SELECT sv.user_id, sv.viewed_at, u.username, u.display_name, u.avatar_url,
              (SELECT r.type FROM reactions r WHERE r.story_id = sv.story_id AND r.user_id = sv.user_id) AS reaction,
              (SELECT c.public_id FROM conversations c
                 WHERE c.type = 'direct'
                   AND c.direct_key = CONCAT(LEAST(sv.user_id, ?), '_', GREATEST(sv.user_id, ?))
               LIMIT 1) AS conversation_public_id
       FROM story_views sv
       JOIN users u ON u.id = sv.user_id
       WHERE sv.story_id = ?
       ORDER BY sv.viewed_at DESC`,
      [decoded.id, decoded.id, storyId]
    )) as any[];

    return NextResponse.json({
      viewCount: story.view_count,
      viewers: viewers.map((v) => ({
        userId: v.user_id,
        username: v.username,
        displayName: v.display_name,
        avatarUrl: v.avatar_url,
        viewedAt: v.viewed_at,
        reaction: v.reaction || null,
        conversationPublicId: v.conversation_public_id || null,
      })),
    });
  } catch (error) {
    console.error('Get story viewers error:', error);
    return NextResponse.json({ error: 'Failed to fetch viewers' }, { status: 500 });
  }
}
