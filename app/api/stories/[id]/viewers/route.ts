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

    // No correlated subqueries in the SELECT list - same reasoning as
    // GET /api/stories: batch the reaction and conversation lookups
    // separately instead, since that shape is known to be unreliable
    // against Aiven's managed MySQL over the prepared-statement protocol.
    const viewers = (await query(
      `SELECT sv.user_id, sv.viewed_at, u.username, u.display_name, u.avatar_url
       FROM story_views sv
       JOIN users u ON u.id = sv.user_id
       WHERE sv.story_id = ?
       ORDER BY sv.viewed_at DESC`,
      [storyId]
    )) as any[];

    let reactionByUser: Record<number, string> = {};
    let conversationByUser: Record<number, string> = {};
    if (viewers.length) {
      const viewerIds = viewers.map((v) => v.user_id);
      const placeholders = viewerIds.map(() => '?').join(',');
      const [reactionRows, conversationRows] = await Promise.all([
        query(
          `SELECT user_id, type FROM reactions WHERE story_id = ? AND user_id IN (${placeholders})`,
          [storyId, ...viewerIds]
        ) as Promise<any[]>,
        query(
          `SELECT public_id, direct_key FROM conversations
           WHERE type = 'direct' AND direct_key IN (${viewerIds.map(() => '?').join(',')})`,
          viewerIds.map((vid) => [decoded.id, vid].sort((a, b) => a - b).join('_'))
        ) as Promise<any[]>,
      ]);
      reactionByUser = Object.fromEntries(reactionRows.map((r) => [r.user_id, r.type]));
      const keyToViewer: Record<string, number> = {};
      for (const vid of viewerIds) {
        keyToViewer[[decoded.id, vid].sort((a, b) => a - b).join('_')] = vid;
      }
      for (const c of conversationRows) {
        const vid = keyToViewer[c.direct_key];
        if (vid) conversationByUser[vid] = c.public_id;
      }
    }

    return NextResponse.json({
      viewCount: story.view_count,
      viewers: viewers.map((v) => ({
        userId: v.user_id,
        username: v.username,
        displayName: v.display_name,
        avatarUrl: v.avatar_url,
        viewedAt: v.viewed_at,
        reaction: reactionByUser[v.user_id] || null,
        conversationPublicId: conversationByUser[v.user_id] || null,
      })),
    });
  } catch (error) {
    console.error('Get story viewers error:', error);
    return NextResponse.json({ error: 'Failed to fetch viewers' }, { status: 500 });
  }
}
