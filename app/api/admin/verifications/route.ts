import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, queryUnprepared } from '@/lib/db';
import { requireAdmin } from '@/lib/adminAuth';

// GET /api/admin/verifications?status=pending&page=1
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = 25;
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: any[] = [];
    if (status && ['pending', 'approved', 'rejected', 'revoked'].includes(status)) {
      where.push('v.status = ?');
      params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    // LIMIT/OFFSET as bound params trips up execute()'s prepared/binary
    // protocol against some managed MySQL providers (ER_WRONG_ARGUMENTS) -
    // use the unprepared text-protocol path for this one, like the reports
    // listing.
    const rows = await queryUnprepared(
      `SELECT v.id, v.user_id, v.document_type, v.document_front_url, v.document_back_url,
              v.full_name_on_document, v.status, v.payment_status, v.admin_note,
              v.reviewed_at, v.created_at,
              u.username, u.display_name, u.avatar_url, u.is_verified as user_is_verified,
              reviewer.username as reviewer_username
       FROM verification_requests v
       JOIN users u ON u.id = v.user_id
       LEFT JOIN users reviewer ON reviewer.id = v.reviewed_by
       ${whereSql}
       ORDER BY (v.status = 'pending') DESC, v.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const countRow = await queryOne(
      `SELECT COUNT(*) as cnt FROM verification_requests v ${whereSql}`,
      params
    );
    const counts = await query(
      `SELECT status, COUNT(*) as cnt FROM verification_requests GROUP BY status`
    );

    return NextResponse.json({
      requests: rows,
      total: Number((countRow as any)?.cnt || 0),
      page,
      limit,
      counts: Object.fromEntries((counts as any[]).map((c) => [c.status, Number(c.cnt)])),
    });
  } catch (error) {
    console.error('Admin list verifications error:', error);
    return NextResponse.json({ error: 'Failed to load verification requests' }, { status: 500 });
  }
}