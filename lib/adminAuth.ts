import { NextRequest, NextResponse } from 'next/server';
import { extractTokenFromHeader, verifyToken } from './auth';
import { queryOne } from './db';

// Every /api/admin/* route calls this first. middleware.ts already keeps
// non-admins off the /admin/* *pages* using the role claim baked into the
// JWT at login time, but that claim goes stale the moment someone's role
// changes mid-session - so any route that actually reads/writes admin data
// re-checks the live `role` column here rather than trusting the token.
export async function requireAdmin(
  request: NextRequest
): Promise<{ ok: true; adminId: number } | { ok: false; response: NextResponse }> {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  if (!token) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  const decoded = verifyToken(token);
  if (!decoded) {
    return { ok: false, response: NextResponse.json({ error: 'Invalid token' }, { status: 401 }) };
  }

  const user = await queryOne(`SELECT role, status FROM users WHERE id = ?`, [decoded.id]);
  if (!user || (user as any).status !== 'active' || (user as any).role !== 'admin') {
    return { ok: false, response: NextResponse.json({ error: 'Admin access required' }, { status: 403 }) };
  }

  return { ok: true, adminId: decoded.id };
}
