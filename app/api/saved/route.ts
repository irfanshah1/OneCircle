import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewPost } from '@/lib/audience';
import { attachMediaAndShares } from '@/lib/feedQueries';

function getViewer(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? null;
}

const VALID_ITEM_TYPES = ['post', 'album', 'video', 'reel', 'story'];

/** GET /api/saved - everything the viewer has bookmarked, newest first.
 *  Only 'post' is fully resolved into rich cards today (the only saveable
 *  content type the app currently has); other item_types round-trip
 *  through the table fine but render as a minimal placeholder row until
 *  reels/albums/videos get their own detail fetch here. */
export async function GET(request: NextRequest) {
  try {
    const viewerId = getViewer(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const saved = (await query(
      `SELECT id, item_type, item_id, created_at FROM saved_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 200`,
      [viewerId]
    )) as any[];

    const postIds = saved.filter((s) => s.item_type === 'post').map((s) => s.item_id);
    let postsById: Record<number, any> = {};
    if (postIds.length) {
      const placeholders = postIds.map(() => '?').join(',');
      const posts = (await query(
        `SELECT p.id, p.uuid, p.public_id, p.user_id, p.body AS content, p.image_url AS media_url,
                p.post_type, p.visibility AS privacy, p.reaction_count AS likes_count,
                p.comment_count AS comments_count, p.share_count, p.shared_post_id,
                p.link_url, p.link_title, p.link_description, p.link_image, p.link_site_name,
                p.is_edited, p.edited_at, p.created_at, p.is_deleted,
                u.username, u.display_name, u.avatar_url,
                r.type AS my_reaction, 1 AS is_saved
         FROM posts p
         JOIN users u ON p.user_id = u.id
         LEFT JOIN reactions r ON r.post_id = p.id AND r.user_id = ?
         WHERE p.id IN (${placeholders})`,
        [viewerId, ...postIds]
      )) as any[];
      await attachMediaAndShares(posts);

      // Saved posts can outlive the saver's permission to view them (the
      // author later tightened privacy, unfriended, etc.) - filter those
      // out rather than leaking content, same rule the feed itself uses.
      const visible: any[] = [];
      for (const p of posts) {
        if (p.is_deleted) continue;
        if (!(await canViewPost(viewerId, p.user_id, p.id, p.privacy))) continue;
        visible.push(p);
      }
      postsById = Object.fromEntries(visible.map((p) => [p.id, p]));
    }

    const items = saved
      .map((s) => {
        if (s.item_type === 'post') {
          const post = postsById[s.item_id];
          if (!post) return null; // deleted or no longer viewable - drop silently
          return { savedId: s.id, itemType: 'post', savedAt: s.created_at, post };
        }
        // Placeholder for item types without a detail fetch yet.
        return { savedId: s.id, itemType: s.item_type, itemId: s.item_id, savedAt: s.created_at };
      })
      .filter(Boolean);

    return NextResponse.json({ items });
  } catch (error: any) {
    console.error('Get saved items error:', error);
    return NextResponse.json({ error: 'Failed to fetch saved items' }, { status: 500 });
  }
}

/** POST /api/saved { itemType, itemId } - bookmark something. Idempotent:
 *  saved_items has a UNIQUE (user_id, item_type, item_id) key, so re-saving
 *  something already saved is a harmless no-op instead of a duplicate row. */
export async function POST(request: NextRequest) {
  try {
    const viewerId = getViewer(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { itemType, itemId } = await request.json();
    if (!VALID_ITEM_TYPES.includes(itemType) || !itemId) {
      return NextResponse.json({ error: 'Invalid item' }, { status: 400 });
    }

    if (itemType === 'post') {
      const post = (await query('SELECT id, user_id, visibility, is_deleted FROM posts WHERE id = ?', [itemId])) as any[];
      if (!post[0] || post[0].is_deleted) {
        return NextResponse.json({ error: 'Post not found' }, { status: 404 });
      }
      if (!(await canViewPost(viewerId, post[0].user_id, post[0].id, post[0].visibility))) {
        return NextResponse.json({ error: 'You cannot save this post' }, { status: 403 });
      }
    }

    await query(
      `INSERT INTO saved_items (user_id, item_type, item_id) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE created_at = created_at`,
      [viewerId, itemType, itemId]
    );

    return NextResponse.json({ saved: true });
  } catch (error: any) {
    console.error('Save item error:', error);
    return NextResponse.json({ error: 'Failed to save item' }, { status: 500 });
  }
}

/** DELETE /api/saved { itemType, itemId } - unsave. */
export async function DELETE(request: NextRequest) {
  try {
    const viewerId = getViewer(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { itemType, itemId } = await request.json();
    if (!VALID_ITEM_TYPES.includes(itemType) || !itemId) {
      return NextResponse.json({ error: 'Invalid item' }, { status: 400 });
    }

    await query('DELETE FROM saved_items WHERE user_id = ? AND item_type = ? AND item_id = ?', [
      viewerId,
      itemType,
      itemId,
    ]);

    return NextResponse.json({ saved: false });
  } catch (error: any) {
    console.error('Unsave item error:', error);
    return NextResponse.json({ error: 'Failed to unsave item' }, { status: 500 });
  }
}
