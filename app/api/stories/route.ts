import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { notifyFriendsOfNewStory } from '@/lib/notifications';

export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    // Only stories that haven't expired yet (old site: 24h expiry), and only
    // from the viewer themself or an accepted friend - friend_requests is
    // bidirectional (sender/recipient), so check both directions.
    const stories = await query(
      `SELECT s.id, s.user_id, s.media_url, s.caption, s.view_count, s.expires_at,
              s.created_at, u.username, u.display_name, u.avatar_url,
              EXISTS(
                SELECT 1 FROM story_views sv WHERE sv.story_id = s.id AND sv.user_id = ?
              ) AS viewed_by_me
       FROM stories s
       JOIN users u ON s.user_id = u.id
       WHERE s.expires_at > NOW()
         AND (
           s.user_id = ?
           OR EXISTS(
             SELECT 1 FROM friend_requests fr
             WHERE fr.status = 'accepted'
               AND (
                 (fr.sender_id = ? AND fr.recipient_id = s.user_id)
                 OR (fr.recipient_id = ? AND fr.sender_id = s.user_id)
               )
           )
         )
       ORDER BY s.created_at DESC`,
      [viewerId, viewerId, viewerId, viewerId]
    );

    // Group into one "tray item" per user (matches the old story-tray.php partial)
    const grouped: Record<number, any> = {};
    for (const s of stories as any[]) {
      if (!grouped[s.user_id]) {
        grouped[s.user_id] = {
          user_id: s.user_id,
          username: s.username,
          display_name: s.display_name,
          avatar_url: s.avatar_url,
          has_unseen: false,
          stories: [],
        };
      }
      grouped[s.user_id].stories.push(s);
      if (!s.viewed_by_me) grouped[s.user_id].has_unseen = true;
    }

    return NextResponse.json(Object.values(grouped));
  } catch (error) {
    console.error('Get stories error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch stories' },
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

    const { mediaUrl, caption } = await request.json();
    if (!mediaUrl) {
      return NextResponse.json({ error: 'Media is required' }, { status: 400 });
    }

    const result = await query(
      `INSERT INTO stories (user_id, media_url, caption, expires_at)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR))`,
      [decoded.id, mediaUrl, caption || null]
    );

    const storyId = (result as any).insertId;
    notifyFriendsOfNewStory(decoded.id, storyId).catch(() => {});

    return NextResponse.json(
      { message: 'Story created', storyId },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create story error:', error);
    return NextResponse.json(
      { error: 'Failed to create story' },
      { status: 500 }
    );
  }
}
