import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { notifyFriendsOfNewStory } from '@/lib/notifications';
import { canViewStory, saveStoryAudience, storyVisibilitySqlForViewer, type StoryAudienceType } from '@/lib/storyAudience';

export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    const { where, params } = storyVisibilitySqlForViewer(viewerId);

    // Only stories that haven't expired yet (24h expiry). Privacy is
    // prefiltered by storyVisibilitySqlForViewer (public/friends/own),
    // with 'specific'/'except' rows passed through for a per-row check
    // below, same two-stage pattern the posts feed uses.
    const rows = (await query(
      `SELECT s.id, s.user_id, s.media_url, s.caption, s.visibility, s.view_count, s.expires_at,
              s.created_at, u.username, u.display_name, u.avatar_url,
              EXISTS(
                SELECT 1 FROM story_views sv WHERE sv.story_id = s.id AND sv.user_id = ?
              ) AS viewed_by_me,
              (SELECT r.type FROM reactions r WHERE r.story_id = s.id AND r.user_id = ?) AS my_reaction
       FROM stories s
       JOIN users u ON s.user_id = u.id
       WHERE s.expires_at > NOW() AND ${where}
       ORDER BY s.created_at DESC`,
      [viewerId, viewerId, ...params]
    )) as any[];

    const visible: any[] = [];
    for (const s of rows) {
      if (s.visibility === 'specific' || s.visibility === 'except') {
        if (!(await canViewStory(viewerId, s.user_id, s.id, s.visibility))) continue;
      }
      visible.push(s);
    }

    // Group into one "tray item" per user (matches the old story-tray.php partial)
    const grouped: Record<number, any> = {};
    for (const s of visible) {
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
      grouped[s.user_id].stories.push({
        id: s.id,
        media_url: s.media_url,
        caption: s.caption,
        visibility: s.visibility,
        view_count: s.view_count,
        created_at: s.created_at,
        expires_at: s.expires_at,
        viewed_by_me: !!s.viewed_by_me,
        my_reaction: s.my_reaction || null,
      });
      if (!s.viewed_by_me) grouped[s.user_id].has_unseen = true;
    }

    // Own stories (if any) always come first, same as the FB tray putting
    // "Your story" before everyone else's - the client then sorts the rest
    // by unseen-first, but doing the "mine first" split here keeps the
    // ordering identical everywhere /api/stories is consumed.
    const groups = Object.values(grouped) as any[];
    groups.sort((a, b) => {
      if (a.user_id === viewerId) return -1;
      if (b.user_id === viewerId) return 1;
      return a.has_unseen === b.has_unseen ? 0 : a.has_unseen ? -1 : 1;
    });

    return NextResponse.json(groups);
  } catch (error) {
    console.error('Get stories error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch stories' },
      { status: 500 }
    );
  }
}

const VALID_VISIBILITY: StoryAudienceType[] = ['public', 'friends', 'only_me', 'specific', 'except'];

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

    const { mediaUrl, caption, visibility, userIds, listIds } = await request.json();
    if (!mediaUrl) {
      return NextResponse.json({ error: 'Media is required' }, { status: 400 });
    }

    const resolvedVisibility: StoryAudienceType = VALID_VISIBILITY.includes(visibility)
      ? visibility
      : 'friends';

    const result = await query(
      `INSERT INTO stories (user_id, media_url, caption, visibility, expires_at)
       VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR))`,
      [decoded.id, mediaUrl, caption || null, resolvedVisibility]
    );

    const storyId = (result as any).insertId;

    if (resolvedVisibility === 'specific' || resolvedVisibility === 'except') {
      await saveStoryAudience(storyId, {
        visibility: resolvedVisibility,
        userIds: Array.isArray(userIds) ? userIds.map((n: any) => parseInt(n)).filter(Boolean) : [],
        listIds: Array.isArray(listIds) ? listIds.map((n: any) => parseInt(n)).filter(Boolean) : [],
      });
    }

    // Remember this as the default for next time, same as Facebook's
    // "last used audience" behavior on the composer.
    await query('UPDATE users SET default_story_privacy = ? WHERE id = ?', [
      resolvedVisibility,
      decoded.id,
    ]);

    notifyFriendsOfNewStory(decoded.id, storyId).catch(() => {});

    return NextResponse.json(
      { message: 'Story created', storyId, visibility: resolvedVisibility },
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
