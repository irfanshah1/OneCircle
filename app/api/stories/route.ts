import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { notifyFriendsOfNewStory } from '@/lib/notifications';
import { clampAudienceForLockedUser } from '@/lib/privacy';
import { canViewStory, saveStoryAudience, storyVisibilitySqlForViewer, type StoryAudienceType } from '@/lib/storyAudience';
import { generateStoryPublicId, ensureStoryPublicId } from '@/lib/storyId';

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
    //
    // viewed_by_me/my_reaction are deliberately NOT correlated subqueries
    // in the SELECT list here - that shape (EXISTS(...)/scalar subquery
    // per row) is exactly the pattern lib/feedQueries.ts avoids for posts,
    // because Aiven's managed MySQL can fail prepared-statement execution
    // on it. Batched separately below instead, same as reaction_counts in
    // attachMediaAndShares().
    const rows = (await query(
      `SELECT s.id, s.public_id, s.user_id, s.media_url, s.caption, s.visibility, s.view_count, s.expires_at,
              s.created_at, u.username, u.display_name, u.avatar_url
       FROM stories s
       JOIN users u ON s.user_id = u.id
       WHERE s.expires_at > NOW() AND ${where}
       ORDER BY s.created_at DESC`,
      [...params]
    )) as any[];

    const visible: any[] = [];
    for (const s of rows) {
      if (s.visibility === 'specific' || s.visibility === 'except') {
        if (!(await canViewStory(viewerId, s.user_id, s.id, s.visibility))) continue;
      }
      // Legacy rows created before the public_id migration - backfill lazily.
      if (!s.public_id) s.public_id = await ensureStoryPublicId(s.id);
      visible.push(s);
    }

    // Batched viewed-by-me / my-reaction lookups for the visible page,
    // instead of a correlated subquery per row (see comment above).
    if (visible.length && viewerId) {
      const ids = visible.map((s) => s.id);
      const placeholders = ids.map(() => '?').join(',');
      const [viewedRows, reactionRows] = await Promise.all([
        query(
          `SELECT story_id FROM story_views WHERE user_id = ? AND story_id IN (${placeholders})`,
          [viewerId, ...ids]
        ) as Promise<any[]>,
        query(
          `SELECT story_id, type FROM reactions WHERE user_id = ? AND story_id IN (${placeholders})`,
          [viewerId, ...ids]
        ) as Promise<any[]>,
      ]);
      const viewedSet = new Set(viewedRows.map((r) => r.story_id));
      const reactionByStory: Record<number, string> = {};
      for (const r of reactionRows) reactionByStory[r.story_id] = r.type;
      for (const s of visible) {
        s.viewed_by_me = viewedSet.has(s.id);
        s.my_reaction = reactionByStory[s.id] || null;
      }
    } else {
      for (const s of visible) {
        s.viewed_by_me = false;
        s.my_reaction = null;
      }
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
        id: s.public_id,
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

    let resolvedVisibility: StoryAudienceType = VALID_VISIBILITY.includes(visibility)
      ? visibility
      : 'friends';

    // Locked accounts can't story Public - same enforcement as posts.
    const author = await queryOne('SELECT is_private FROM users WHERE id = ?', [decoded.id]);
    resolvedVisibility = clampAudienceForLockedUser(!!author?.is_private, resolvedVisibility);

    let publicId = generateStoryPublicId();
    let result;
    try {
      result = await query(
        `INSERT INTO stories (user_id, media_url, caption, visibility, expires_at, public_id)
         VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR), ?)`,
        [decoded.id, mediaUrl, caption || null, resolvedVisibility, publicId]
      );
    } catch {
      // Astronomically unlikely unique-index collision - retry once with a fresh id.
      publicId = generateStoryPublicId();
      result = await query(
        `INSERT INTO stories (user_id, media_url, caption, visibility, expires_at, public_id)
         VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR), ?)`,
        [decoded.id, mediaUrl, caption || null, resolvedVisibility, publicId]
      );
    }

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
      { message: 'Story created', storyId: publicId, visibility: resolvedVisibility },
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
