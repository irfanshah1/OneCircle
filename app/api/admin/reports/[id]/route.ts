import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireAdmin } from '@/lib/adminAuth';

const STATUSES = ['pending', 'reviewed', 'resolved', 'dismissed'];

// PATCH /api/admin/reports/:id  { status, adminNote? }
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const reportId = Number(id);
    if (!reportId) return NextResponse.json({ error: 'Invalid report id' }, { status: 400 });

    const body = await request.json();
    const status = body.status;
    const adminNote = typeof body.adminNote === 'string' ? body.adminNote.trim().slice(0, 500) : undefined;

    if (!STATUSES.includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const existing = await queryOne(`SELECT id FROM reports WHERE id = ?`, [reportId]);
    if (!existing) return NextResponse.json({ error: 'Report not found' }, { status: 404 });

    await query(
      `UPDATE reports
       SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [status, adminNote ?? null, auth.adminId, reportId]
    );

    return NextResponse.json({ message: 'Report updated' });
  } catch (error) {
    console.error('Admin update report error:', error);
    return NextResponse.json({ error: 'Failed to update report' }, { status: 500 });
  }
}
