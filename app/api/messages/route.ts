import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { notifyMentions } from '@/lib/notifications';

export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const conversationId = request.nextUrl.searchParams.get('conversationId');
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '20');

    if (!conversationId) {
      return NextResponse.json(
        { error: 'Conversation ID is required' },
        { status: 400 }
      );
    }

    const messages = await query(
      `SELECT m.*, u.first_name, u.last_name, u.avatar_url
       FROM messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.conversation_id = ? AND m.is_deleted = false
       ORDER BY m.created_at DESC
       LIMIT ${Math.min(100, limit)}`,
      [parseInt(conversationId)]
    );

    return NextResponse.json(messages);
  } catch (error) {
    console.error('Get messages error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch messages' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const { conversationId, content, mediaUrl, mediaType } = await request.json();

    if (!conversationId || !content) {
      return NextResponse.json(
        { error: 'Conversation ID and content are required' },
        { status: 400 }
      );
    }

    const result = await query(
      `INSERT INTO messages (conversation_id, sender_id, content, media_url, media_type)
       VALUES (?, ?, ?, ?, ?)`,
      [conversationId, decoded.id, content, mediaUrl, mediaType]
    );

    const messageId = (result as any).insertId;

    // Only mentions of people actually in this conversation should notify -
    // resolve participants first so a stray "@name" can't ping a stranger.
    const participants = (await query(
      'SELECT user_id FROM conversation_participants WHERE conversation_id = ? AND left_at IS NULL',
      [conversationId]
    )) as { user_id: number }[];

    notifyMentions({
      text: content,
      actorId: decoded.id,
      type: 'message_mention',
      messageId,
      allowedUserIds: participants.map((p) => p.user_id),
    }).catch(() => {});

    return NextResponse.json(
      {
        message: 'Message sent',
        messageId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Send message error:', error);
    return NextResponse.json(
      { error: 'Failed to send message' },
      { status: 500 }
    );
  }
}
