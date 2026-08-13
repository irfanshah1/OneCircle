import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { extractTokenFromHeader, verifyToken } from '@/lib/auth';

const TARGET_TYPES = ['post', 'comment', 'user', 'message', 'circle'];
const REASONS = [
  'spam',
  'harassment',
  'hate_speech',
  'nudity',
  'violence',
  'misinformation',
  'impersonation',
  'self_harm',
  'other',
];

// POST: any logged-in user reports a post/comment/user/message/circle.
// Lands in `reports` as 'pending' for an admin to triage from
// /admin/reports (see app/api/admin/reports/route.ts).
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const body = await request.json();
    const targetType = body.targetType;
    const targetId = Number(body.targetId);
    const reason = body.reason;
    const details = (body.details || '').trim().slice(0, 500) || null;

    if (!TARGET_TYPES.includes(targetType)) {
      return NextResponse.json({ error: 'Invalid report target' }, { status: 400 });
    }
    if (!targetId || Number.isNaN(targetId)) {
      return NextResponse.json({ error: 'Invalid report target' }, { status: 400 });
    }
    if (!REASONS.includes(reason)) {
      return NextResponse.json({ error: 'Invalid report reason' }, { status: 400 });
    }

    // Don't let the same person spam-report the same thing over and over.
    const existing = await queryOne(
      `SELECT id FROM reports
       WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'pending'`,
      [decoded.id, targetType, targetId]
    );
    if (existing) {
      return NextResponse.json({ message: "You've already reported this - our team will review it." });
    }

    const result = await query(
      `INSERT INTO reports (reporter_id, target_type, target_id, reason, details, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [decoded.id, targetType, targetId, reason, details]
    );

    return NextResponse.json(
      { message: 'Thanks - our team will review this.', reportId: (result as any).insertId },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create report error:', error);
    return NextResponse.json({ error: 'Failed to submit report' }, { status: 500 });
  }
}
