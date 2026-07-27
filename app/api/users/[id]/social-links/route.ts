import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

async function resolveUserId(idOrUsername: string): Promise<number | null> {
  if (/^\d+$/.test(idOrUsername)) return parseInt(idOrUsername, 10);
  const row = await queryOne('SELECT id FROM users WHERE username = ?', [idOrUsername]);
  return row ? row.id : null;
}

const PLATFORMS = [
  'instagram', 'x_twitter', 'youtube', 'linkedin', 'tiktok', 'github', 'facebook', 'website', 'other',
];

// POST /api/users/:id/social-links -> add a link (owner only)
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    const userId = await resolveUserId(params.id);
    if (!decoded || !userId || decoded.id !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const platform = PLATFORMS.includes(body.platform) ? body.platform : 'other';
    let url = String(body.url || '').trim();
    if (!url) return NextResponse.json({ error: 'A URL is required' }, { status: 400 });
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;

    const countRow = await queryOne(
      'SELECT COUNT(*) AS c, COALESCE(MAX(position), -1) AS maxPos FROM user_social_links WHERE user_id = ?',
      [userId]
    );
    if (countRow && Number(countRow.c) >= 10) {
      return NextResponse.json({ error: 'Maximum of 10 social links' }, { status: 400 });
    }

    const result = await query(
      `INSERT INTO user_social_links (user_id, platform, url, position) VALUES (?, ?, ?, ?)`,
      [userId, platform, url, (countRow?.maxPos ?? -1) + 1]
    );

    return NextResponse.json(
      { id: (result as any).insertId, platform, url, message: 'Link added' },
      { status: 201 }
    );
  } catch (error) {
    console.error('Add social link error:', error);
    return NextResponse.json({ error: 'Failed to add link' }, { status: 500 });
  }
}

// DELETE /api/users/:id/social-links?linkId=123 -> remove a link (owner only)
export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    const userId = await resolveUserId(params.id);
    if (!decoded || !userId || decoded.id !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const linkId = request.nextUrl.searchParams.get('linkId');
    if (!linkId) return NextResponse.json({ error: 'linkId is required' }, { status: 400 });

    await query('DELETE FROM user_social_links WHERE id = ? AND user_id = ?', [linkId, userId]);
    return NextResponse.json({ message: 'Removed' });
  } catch (error) {
    console.error('Remove social link error:', error);
    return NextResponse.json({ error: 'Failed to remove link' }, { status: 500 });
  }
}
