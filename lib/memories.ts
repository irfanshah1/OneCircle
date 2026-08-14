import { query } from '@/lib/db';
import { attachMediaAndShares } from '@/lib/feedQueries';

/**
 * "On This Day" memories: the viewer's own past posts whose calendar date
 * (month + day, any year) matches today, excluding this year and anything
 * they've dismissed. Computed live off `posts` rather than pre-populated
 * into the `memories` table by a cron job (there isn't one in this app) -
 * the `memories` table is instead used just to remember *dismissals*
 * (is_hidden), so hiding a memory sticks for that occasion.
 */
export async function getOnThisDayMemories(userId: number) {
  const posts = (await query(
    `SELECT p.id, p.uuid, p.public_id, p.user_id, p.body AS content, p.image_url AS media_url,
            p.post_type, p.visibility AS privacy, p.reaction_count AS likes_count,
            p.comment_count AS comments_count, p.share_count, p.shared_post_id,
            p.link_url, p.link_title, p.link_description, p.link_image, p.link_site_name,
            p.is_edited, p.edited_at, p.created_at,
            u.username, u.display_name, u.avatar_url,
            r.type AS my_reaction,
            TIMESTAMPDIFF(YEAR, p.created_at, CURDATE()) AS years_ago
     FROM posts p
     JOIN users u ON p.user_id = u.id
     LEFT JOIN reactions r ON r.post_id = p.id AND r.user_id = p.user_id
     LEFT JOIN memories m ON m.user_id = p.user_id AND m.memory_type = 'on_this_day'
            AND m.ref_type = 'post' AND m.ref_id = p.id AND m.occasion_date = CURDATE() AND m.is_hidden = 1
     WHERE p.user_id = ? AND p.is_deleted = 0 AND p.circle_id IS NULL
       AND DATE_FORMAT(p.created_at, '%m-%d') = DATE_FORMAT(CURDATE(), '%m-%d')
       AND YEAR(p.created_at) < YEAR(CURDATE())
       AND m.id IS NULL
     ORDER BY p.created_at ASC`,
    [userId]
  )) as any[];

  await attachMediaAndShares(posts);
  return posts;
}

/** Mark a memory dismissed for its specific occasion (today) so it stops
 *  resurfacing this year, without touching future years' resurfacing. */
export async function hideMemory(userId: number, postId: number) {
  const existing = (await query(
    `SELECT id FROM memories WHERE user_id = ? AND memory_type = 'on_this_day' AND ref_type = 'post' AND ref_id = ? AND occasion_date = CURDATE()`,
    [userId, postId]
  )) as any[];
  if (existing[0]) {
    await query('UPDATE memories SET is_hidden = 1 WHERE id = ?', [existing[0].id]);
  } else {
    await query(
      `INSERT INTO memories (user_id, memory_type, ref_type, ref_id, occasion_date, is_hidden) VALUES (?, 'on_this_day', 'post', ?, CURDATE(), 1)`,
      [userId, postId]
    );
  }
}
