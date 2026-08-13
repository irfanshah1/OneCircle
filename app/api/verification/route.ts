import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { extractTokenFromHeader, verifyToken } from '@/lib/auth';

const DOCUMENT_TYPES = ['nid', 'birth_certificate', 'driving_license'];

// Verified-badge (blue tick) flow: entirely optional, skippable at signup
// and any time after. A user submits an NID/birth-certificate scan here,
// it lands in verification_requests as 'pending', and an admin
// approves/rejects it from /admin/verifications (see
// app/api/admin/verifications/route.ts), which is what actually flips
// users.is_verified.

// GET: the current user's own verification status/history.
export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const user = await queryOne(`SELECT is_verified, verified_at FROM users WHERE id = ?`, [decoded.id]);
    const latest = await queryOne(
      `SELECT id, document_type, status, admin_note, created_at, reviewed_at
       FROM verification_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
      [decoded.id]
    );

    return NextResponse.json({
      isVerified: !!(user as any)?.is_verified,
      verifiedAt: (user as any)?.verified_at || null,
      latestRequest: latest || null,
    });
  } catch (error) {
    console.error('Get verification status error:', error);
    return NextResponse.json({ error: 'Failed to load verification status' }, { status: 500 });
  }
}

// POST: submit (or re-submit after a rejection) an NID/birth-certificate
// for review. Entirely optional - the client only calls this if the user
// chose to verify instead of skipping.
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const body = await request.json();
    const documentType = body.documentType;
    const frontUrl = (body.frontUrl || '').trim();
    const backUrl = (body.backUrl || '').trim();
    const fullName = (body.fullName || '').trim();

    if (!DOCUMENT_TYPES.includes(documentType)) {
      return NextResponse.json({ error: 'Invalid document type' }, { status: 400 });
    }
    if (!frontUrl) {
      return NextResponse.json({ error: 'Please upload the front of your document' }, { status: 400 });
    }
    if (!fullName) {
      return NextResponse.json({ error: 'Enter the full name exactly as printed on the document' }, { status: 400 });
    }

    const user = await queryOne(`SELECT is_verified FROM users WHERE id = ?`, [decoded.id]);
    if ((user as any)?.is_verified) {
      return NextResponse.json({ error: 'Your account is already verified' }, { status: 400 });
    }

    const pending = await queryOne(
      `SELECT id FROM verification_requests WHERE user_id = ? AND status = 'pending'`,
      [decoded.id]
    );
    if (pending) {
      return NextResponse.json(
        { error: 'You already have a verification request pending review' },
        { status: 400 }
      );
    }

    // document_back_url is NOT NULL in the schema (some documents, like a
    // driving license, always have two sides); a single-sided document
    // (e.g. a one-page birth certificate) just reuses the front URL.
    const result = await query(
      `INSERT INTO verification_requests
         (user_id, document_type, document_front_url, document_back_url, full_name_on_document, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [decoded.id, documentType, frontUrl, backUrl || frontUrl, fullName]
    );

    return NextResponse.json(
      { message: 'Submitted for review', requestId: (result as any).insertId },
      { status: 201 }
    );
  } catch (error) {
    console.error('Submit verification error:', error);
    return NextResponse.json({ error: 'Failed to submit verification request' }, { status: 500 });
  }
}
