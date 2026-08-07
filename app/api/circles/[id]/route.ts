import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewCircle, isAdminRole } from '@/lib/circles';

function getViewerId(request: NextRequest): number {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? 0;
}

async function resolveCircleId(idOrSlug: string) {
  if (/^\d+$/.test(idOrSlug)) return parseInt(idOrSlug);
  const row = await queryOne('SELECT id FROM circles WHERE slug = ?', [idOrSlug]);
  return row?.id ?? null;
}

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    const circleId = await resolveCircleId(params.id);
    if (!circleId) return NextResponse.json({ error: 'Circle not found' }, { status: 404 });

    const { allowed, circle, membership } = await canViewCircle(circleId, viewerId);
    if (!allowed || !circle) return NextResponse.json({ error: 'Circle not found' }, { status: 404 });

    const full = await queryOne(
      `SELECT c.*, u.username AS owner_username, u.display_name AS owner_display_name
       FROM circles c JOIN users u ON u.id = c.owner_id WHERE c.id = ?`,
      [circleId]
    );
    const rules = await query(
      'SELECT id, title, description FROM circle_rules WHERE circle_id = ? ORDER BY position ASC',
      [circleId]
    );
    const pendingRequestCount =
      membership && isAdminRole(membership.role)
        ? (
            (await queryOne(
              `SELECT COUNT(*) AS c FROM circle_members WHERE circle_id = ? AND status = 'pending'`,
              [circleId]
            )) as any
          )?.c || 0
        : 0;

    return NextResponse.json({
      ...full,
      rules,
      myRole: membership?.role || null,
      myStatus: membership?.status || null,
      pendingRequestCount,
    });
  } catch (error) {
    console.error('Get circle error:', error);
    return NextResponse.json({ error: 'Failed to load circle' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const circleId = await resolveCircleId(params.id);
    if (!circleId) return NextResponse.json({ error: 'Circle not found' }, { status: 404 });

    const membership = await queryOne(
      'SELECT role, status FROM circle_members WHERE circle_id = ? AND user_id = ?',
      [circleId, viewerId]
    );
    if (!membership || membership.status !== 'active' || !isAdminRole(membership.role)) {
      return NextResponse.json({ error: 'Only circle admins can edit settings' }, { status: 403 });
    }

    const body = await request.json();
    const fields: string[] = [];
    const values: any[] = [];

    if (typeof body.name === 'string' && body.name.trim().length >= 3) {
      fields.push('name = ?');
      values.push(body.name.trim().slice(0, 100));
    }
    if (typeof body.description === 'string') {
      fields.push('description = ?');
      values.push(body.description.trim().slice(0, 2000) || null);
    }
    if (typeof body.coverImageUrl === 'string') {
      fields.push('cover_image_url = ?');
      values.push(body.coverImageUrl || null);
    }
    if (['public', 'private', 'secret'].includes(body.privacy)) {
      fields.push('privacy = ?');
      values.push(body.privacy);
    }
    if (['community', 'educational', 'business'].includes(body.type) && membership.role === 'owner') {
      fields.push('type = ?');
      values.push(body.type);
    }

    if (fields.length) {
      values.push(circleId);
      await query(`UPDATE circles SET ${fields.join(', ')} WHERE id = ?`, values);
    }

    if (Array.isArray(body.rules)) {
      await query('DELETE FROM circle_rules WHERE circle_id = ?', [circleId]);
      for (let i = 0; i < body.rules.length; i++) {
        const r = body.rules[i];
        if (!r?.title) continue;
        await query(
          'INSERT INTO circle_rules (circle_id, position, title, description) VALUES (?, ?, ?, ?)',
          [circleId, i, String(r.title).slice(0, 120), r.description ? String(r.description).slice(0, 500) : null]
        );
      }
    }

    const updated = await queryOne('SELECT * FROM circles WHERE id = ?', [circleId]);
    return NextResponse.json({ message: 'Circle updated', circle: updated });
  } catch (error) {
    console.error('Update circle error:', error);
    return NextResponse.json({ error: 'Failed to update circle' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const viewerId = getViewerId(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const circleId = await resolveCircleId(params.id);
    if (!circleId) return NextResponse.json({ error: 'Circle not found' }, { status: 404 });

    const circle = await queryOne('SELECT owner_id FROM circles WHERE id = ?', [circleId]);
    if (!circle) return NextResponse.json({ error: 'Circle not found' }, { status: 404 });
    if (circle.owner_id !== viewerId) {
      return NextResponse.json({ error: 'Only the owner can delete this circle' }, { status: 403 });
    }

    await query('UPDATE circles SET is_deleted = 1 WHERE id = ?', [circleId]);
    return NextResponse.json({ message: 'Circle deleted' });
  } catch (error) {
    console.error('Delete circle error:', error);
    return NextResponse.json({ error: 'Failed to delete circle' }, { status: 500 });
  }
}
