import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireAdmin } from '@/lib/adminAuth';

// GET /api/admin/stats - overview numbers for the admin dashboard landing
// page. Deliberately small and easy to extend as more admin tools land
// (each new section can just add a row here rather than its own endpoint).
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const [users] = (await query(
      `SELECT COUNT(*) as total,
              SUM(status = 'active') as active,
              SUM(status = 'suspended') as suspended,
              SUM(is_verified = 1) as verified
       FROM users`
    )) as any[];

    const [reports] = (await query(
      `SELECT COUNT(*) as total, SUM(status = 'pending') as pending FROM reports`
    )) as any[];

    const [verifications] = (await query(
      `SELECT COUNT(*) as total, SUM(status = 'pending') as pending FROM verification_requests`
    )) as any[];

    const [signupsToday] = (await query(
      `SELECT COUNT(*) as cnt FROM users WHERE created_at >= CURDATE()`
    )) as any[];

    return NextResponse.json({
      users: {
        total: Number(users?.total || 0),
        active: Number(users?.active || 0),
        suspended: Number(users?.suspended || 0),
        verified: Number(users?.verified || 0),
        newToday: Number(signupsToday?.cnt || 0),
      },
      reports: {
        total: Number(reports?.total || 0),
        pending: Number(reports?.pending || 0),
      },
      verifications: {
        total: Number(verifications?.total || 0),
        pending: Number(verifications?.pending || 0),
      },
    });
  } catch (error) {
    console.error('Admin stats error:', error);
    return NextResponse.json({ error: 'Failed to load admin stats' }, { status: 500 });
  }
}
