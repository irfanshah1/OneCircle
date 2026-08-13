import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireAdmin } from '@/lib/adminAuth';

// PATCH /api/admin/verifications/:id  { status: 'approved'|'rejected'|'revoked', adminNote? }
// Approving is what actually grants the blue tick (users.is_verified);
// rejecting/revoking clears it if it had been granted.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const requestId = Number(id);
    if (!requestId) return NextResponse.json({ error: 'Invalid request id' }, { status: 400 });

    const body = await request.json();
    const status = body.status;
    const adminNote = typeof body.adminNote === 'string' ? body.adminNote.trim().slice(0, 500) : undefined;

    if (!['approved', 'rejected', 'revoked'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const existing = await queryOne(
      `SELECT id, user_id, status FROM verification_requests WHERE id = ?`,
      [requestId]
    );
    if (!existing) return NextResponse.json({ error: 'Verification request not found' }, { status: 404 });

    await query(
      `UPDATE verification_requests
       SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [status, adminNote ?? null, auth.adminId, requestId]
    );

    const userId = (existing as any).user_id;
    if (status === 'approved') {
      await query(`UPDATE users SET is_verified = 1, verified_at = NOW() WHERE id = ?`, [userId]);
    } else if (status === 'rejected' || status === 'revoked') {
      // Only actually pulls the tick if this specific request was the one
      // that had granted it - rejecting a stale/duplicate request doesn't
      // strip a tick some other approved request already earned.
      const stillApproved = await queryOne(
        `SELECT id FROM verification_requests WHERE user_id = ? AND status = 'approved' AND id != ?`,
        [userId, requestId]
      );
      if (!stillApproved) {
        await query(`UPDATE users SET is_verified = 0, verified_at = NULL WHERE id = ?`, [userId]);
      }
    }

    return NextResponse.json({ message: 'Verification request updated' });
  } catch (error) {
    console.error('Admin update verification error:', error);
    return NextResponse.json({ error: 'Failed to update verification request' }, { status: 500 });
  }
}
