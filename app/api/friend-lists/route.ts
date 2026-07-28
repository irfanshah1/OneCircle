import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

function auth(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  return token ? verifyToken(token) : null;
}

// GET /api/friend-lists — the caller's saved lists with member ids, for the
// audience picker's "Custom Lists" option.
export async function GET(request: NextRequest) {
  try {
    const decoded = auth(request);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const lists = (await query(
      `SELECT id, name, list_type, created_at FROM friend_lists WHERE user_id = ? ORDER BY created_at DESC`,
      [decoded.id]
    )) as any[];

    if (lists.length) {
      const ids = lists.map((l) => l.id);
      const placeholders = ids.map(() => '?').join(',');
      const members = (await query(
        `SELECT flm.list_id, u.id, u.username, u.display_name, u.avatar_url
         FROM friend_list_members flm JOIN users u ON u.id = flm.member_user_id
         WHERE flm.list_id IN (${placeholders})`,
        ids
      )) as any[];
      const byList: Record<number, any[]> = {};
      for (const m of members) (byList[m.list_id] ||= []).push(m);
      for (const l of lists) l.members = byList[l.id] || [];
    }

    return NextResponse.json(lists);
  } catch (error) {
    console.error('Get friend lists error:', error);
    return NextResponse.json({ error: 'Failed to fetch friend lists' }, { status: 500 });
  }
}

// POST /api/friend-lists  { name, memberIds: number[] }
export async function POST(request: NextRequest) {
  try {
    const decoded = auth(request);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { name, memberIds } = await request.json();
    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'List name is required' }, { status: 400 });
    }

    const result = await query('INSERT INTO friend_lists (user_id, name, list_type) VALUES (?, ?, ?)', [
      decoded.id,
      name.trim(),
      'custom',
    ]);
    const listId = (result as any).insertId;

    for (const uid of Array.from(new Set(memberIds || []))) {
      await query('INSERT INTO friend_list_members (list_id, member_user_id) VALUES (?, ?)', [
        listId,
        uid,
      ]);
    }

    return NextResponse.json({ message: 'List created successfully', listId }, { status: 201 });
  } catch (error) {
    console.error('Create friend list error:', error);
    return NextResponse.json({ error: 'Failed to create friend list' }, { status: 500 });
  }
}
