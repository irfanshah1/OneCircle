import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { createNotification } from '@/lib/notifications';
import { canViewStory } from '@/lib/storyAudience';
import { getOrCreateDirectConversation, ChatError } from '@/lib/conversations';
import { resolveStoryId } from '@/lib/storyId';

// POST /api/stories/[id]/reply { text } — same "reply to a story" flow as
// Instagram/Facebook: the reply doesn't live on the story itself, it lands
// as a share-card message in a DM thread with the story owner (creating
// the thread if one doesn't exist yet), carrying a snapshot of the story
// so the card still renders even after the story expires.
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
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 2000) : '';
    if (!text) return NextResponse.json({ error: 'Reply text is required' }, { status: 400 });

    const story = await queryOne(
      `SELECT s.id, s.user_id, s.media_url, s.caption, s.visibility
       FROM stories s WHERE s.id = ? AND s.expires_at > NOW()`,
      [storyId]
    );
    if (!story) return NextResponse.json({ error: 'Story not found or expired' }, { status: 404 });
    if (!(await canViewStory(decoded.id, story.user_id, story.id, story.visibility))) {
      return NextResponse.json({ error: 'Not allowed to reply to this story' }, { status: 403 });
    }
    if (story.user_id === decoded.id) {
      return NextResponse.json({ error: "You can't reply to your own story" }, { status: 400 });
    }

    let convo;
    try {
      convo = await getOrCreateDirectConversation(decoded.id, story.user_id);
    } catch (e) {
      if (e instanceof ChatError) {
        return NextResponse.json({ error: e.message }, { status: e.status });
      }
      throw e;
    }

    const shareMeta = JSON.stringify({
      mediaUrl: story.media_url,
      caption: story.caption || null,
    }).slice(0, 60000);

    const result = await query(
      `INSERT INTO messages (conversation_id, sender_id, body, message_type, share_type, share_ref_id, share_meta, created_at)
       VALUES (?, ?, ?, 'share', 'story', ?, ?, NOW())`,
      [convo.id, decoded.id, text, storyId, shareMeta]
    );
    const messageId = (result as any).insertId;

    await query('UPDATE conversations SET last_message_at = NOW(), updated_at = NOW() WHERE id = ?', [convo.id]);
    await query(
      `UPDATE conversation_participants SET last_read_message_id = ?, last_read_at = NOW()
       WHERE conversation_id = ? AND user_id = ?`,
      [messageId, convo.id, decoded.id]
    );

    createNotification({
      recipientId: story.user_id,
      actorId: decoded.id,
      type: 'reply',
      storyId,
      messageId,
    }).catch(() => {});

    return NextResponse.json(
      { message: 'Reply sent', conversationPublicId: convo.publicId, messageId },
      { status: 201 }
    );
  } catch (error) {
    console.error('Reply to story error:', error);
    return NextResponse.json({ error: 'Failed to send reply' }, { status: 500 });
  }
}
