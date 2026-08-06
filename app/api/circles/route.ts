import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { uniqueSlug, logActivity } from '@/lib/circles';

const VALID_TYPES = ['community', 'educational', 'business'];
const VALID_PRIVACY = ['public', 'private', 'secret'];

function getViewerId(request: NextRequest): number {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? 0;
}

// GET /api/circles?scope=mine|discover&q=&type=
export async function GET(request: NextRequest) {
  try {
    const viewerId = getViewerId(request);
    const scope = request.nextUrl.searchParams.get('scope') || 'discover';
    const q = (request.nextUrl.searchParams.get('q') || '').trim();
    const type = request.nextUrl.searchParams.get('type');
    const page = Math.max(1, parseInt(request.nextUrl.searchParams.get('page') || '1'));
    const limit = Math.min(50, parseInt(request.nextUrl.searchParams.get('limit') || '20'));
    const offset = (page - 1) * limit;

    const params: any[] = [];
    let where = 'c.is_deleted = 0';

    if (scope === 'mine') {
      if (!viewerId) return NextResponse.json([]);
      where += ' AND cm.user_id = ? AND cm.status = "active"';
      params.push(viewerId);
    } else {
      // discover: public + private circles are listable; secret circles are hidden
      // unless the viewer is already an active member of them.
      where += ' AND (c.privacy IN ("public","private") OR cm.status = "active")';
    }

    if (type && VALID_TYPES.includes(type)) {
      where += ' AND c.type = ?';
      params.push(type);
    }
    if (q) {
      where += ' AND (c.name LIKE ? OR c.description LIKE ?)';
      params.push(`%${q}%`, `%${q}%`);
    }

    const rows = (await query(
      `SELECT c.id, c.name, c.slug, c.description, c.cover_image_url, c.privacy, c.type,
              c.owner_id, c.member_count, c.created_at,
              cm.role AS my_role, cm.status AS my_status
       FROM circles c
       LEFT JOIN circle_members cm ON cm.circle_id = c.id AND cm.user_id = ?
       WHERE ${where}
       ORDER BY c.member_count DESC, c.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [viewerId, ...params]
    )) as any[];

    return NextResponse.json(rows);
  } catch (error) {
    console.error('List circles error:', error);
    return NextResponse.json({ error: 'Failed to load circles' }, { status: 500 });
  }
}

// POST /api/circles - create a new circle
export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const body = await request.json();
    const name = (body.name || '').trim();
    const description = (body.description || '').trim() || null;
    const coverImageUrl = body.coverImageUrl || null;
    const type = VALID_TYPES.includes(body.type) ? body.type : 'community';
    const privacy = VALID_PRIVACY.includes(body.privacy) ? body.privacy : 'public';

    if (!name || name.length < 3) {
      return NextResponse.json({ error: 'Circle name must be at least 3 characters' }, { status: 400 });
    }
    if (name.length > 100) {
      return NextResponse.json({ error: 'Circle name is too long' }, { status: 400 });
    }

    const slug = await uniqueSlug(name);

    const result = await query(
      `INSERT INTO circles (name, slug, description, cover_image_url, privacy, type, owner_id, member_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [name, slug, description, coverImageUrl, privacy, type, decoded.id]
    );
    const circleId = (result as any).insertId;

    await query(
      `INSERT INTO circle_members (circle_id, user_id, role, status) VALUES (?, ?, 'owner', 'active')`,
      [circleId, decoded.id]
    );

    if (Array.isArray(body.rules)) {
      for (let i = 0; i < body.rules.length; i++) {
        const r = body.rules[i];
        if (!r?.title) continue;
        await query(
          'INSERT INTO circle_rules (circle_id, position, title, description) VALUES (?, ?, ?, ?)',
          [circleId, i, r.title.slice(0, 120), r.description ? String(r.description).slice(0, 500) : null]
        );
      }
    }

    await logActivity(circleId, decoded.id, 'created');

    const circle = await queryOne('SELECT * FROM circles WHERE id = ?', [circleId]);
    return NextResponse.json({ message: 'Circle created', circle }, { status: 201 });
  } catch (error) {
    console.error('Create circle error:', error);
    return NextResponse.json({ error: 'Failed to create circle' }, { status: 500 });
  }
}
