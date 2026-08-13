import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, queryUnprepared } from '@/lib/db';
import { requireAdmin } from '@/lib/adminAuth';
import { ensurePostPublicId } from '@/lib/posts';

const STATUSES = ['pending', 'reviewed', 'resolved', 'dismissed'];

// GET /api/admin/reports?status=pending&targetType=post&page=1
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const targetType = searchParams.get('targetType');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = 25;
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: any[] = [];
    if (status && STATUSES.includes(status)) {
      where.push('r.status = ?');
      params.push(status);
    }
    if (targetType) {
      where.push('r.target_type = ?');
      params.push(targetType);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    // LIMIT/OFFSET as bound params trips up execute()'s prepared/binary
    // protocol against some managed MySQL providers (ER_WRONG_ARGUMENTS) -
    // use the unprepared text-protocol path for this one, like the other
    // paginated admin listing.
    const rows = await queryUnprepared(
      `SELECT r.id, r.target_type, r.target_id, r.reason, r.details, r.status,
              r.admin_note, r.action_taken, r.reviewed_at, r.created_at,
              reporter.id as reporter_id, reporter.username as reporter_username,
              reporter.display_name as reporter_display_name, reporter.avatar_url as reporter_avatar_url,
              reviewer.username as reviewer_username,
              -- post reports: the post's hex public id + whether it's already gone
              p.public_id as post_public_id, p.is_deleted as post_is_deleted,
              p.body as post_body, p.user_id as post_owner_id,
              powner.username as post_owner_username, powner.display_name as post_owner_display_name,
              -- message reports: enough context to review without a "view" link,
              -- since a single message isn't its own routable page
              m.body as message_body, m.message_type as message_type, m.is_deleted as message_is_deleted,
              m.sender_id as message_sender_id, msender.username as message_sender_username,
              msender.display_name as message_sender_display_name, c.public_id as conversation_public_id
       FROM reports r
       JOIN users reporter ON reporter.id = r.reporter_id
       LEFT JOIN users reviewer ON reviewer.id = r.reviewed_by
       LEFT JOIN posts p ON r.target_type = 'post' AND p.id = r.target_id
       LEFT JOIN users powner ON powner.id = p.user_id
       LEFT JOIN messages m ON r.target_type = 'message' AND m.id = r.target_id
       LEFT JOIN users msender ON msender.id = m.sender_id
       LEFT JOIN conversations c ON c.id = m.conversation_id
       ${whereSql}
       ORDER BY (r.status = 'pending') DESC, r.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    // Legacy posts predating the public_id column: backfill on first sight
    // so the "View post" link always has one to point at.
    for (const row of rows as any[]) {
      if (row.target_type === 'post' && row.post_owner_id && !row.post_public_id) {
        row.post_public_id = await ensurePostPublicId(row.target_id);
      }
    }

    const countRow = await queryOne(
      `SELECT COUNT(*) as cnt FROM reports r ${whereSql}`,
      params
    );
    const counts = await query(
      `SELECT status, COUNT(*) as cnt FROM reports GROUP BY status`
    );

    return NextResponse.json({
      reports: rows,
      total: Number((countRow as any)?.cnt || 0),
      page,
      limit,
      counts: Object.fromEntries((counts as any[]).map((c) => [c.status, Number(c.cnt)])),
    });
  } catch (error) {
    console.error('Admin list reports error:', error);
    return NextResponse.json({ error: 'Failed to load reports' }, { status: 500 });
  }
}