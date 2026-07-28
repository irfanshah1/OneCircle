import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

function auth(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  return token ? verifyToken(token) : null;
}

// PATCH { name?, memberIds? } — memberIds, if present, fully replaces the list's members.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const decoded = auth(request);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const listId = parseInt(params.id);
    const list = await queryOne('SELECT id, user_id FROM friend_lists WHERE id = ?', [listId]);
    if (!list) return NextResponse.json({ error: 'List not found' }, { status: 404 });
    if (list.user_id !== decoded.id) {
      return NextResponse.json({ error: 'You can only edit your own lists' }, { status: 403 });
    }

    const { name, memberIds } = await request.json();
    if (name && name.trim()) {
      await query('UPDATE friend_lists SET name = ? WHERE id = ?', [name.trim(), listId]);
    }
    if (Array.isArray(memberIds)) {
      await query('DELETE FROM friend_list_members WHERE list_id = ?', [listId]);
      for (const uid of Array.from(new Set(memberIds))) {
        await query('INSERT INTO friend_list_members (list_id, member_user_id) VALUES (?, ?)', [
          listId,
          uid,
        ]);
      }
    }

    return NextResponse.json({ message: 'List updated successfully' });
  } catch (error) {
    console.error('Edit friend list error:', error);
    return NextResponse.json({ error: 'Failed to update friend list' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const decoded = auth(request);
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const listId = parseInt(params.id);
    const list = await queryOne('SELECT id, user_id FROM friend_lists WHERE id = ?', [listId]);
    if (!list) return NextResponse.json({ error: 'List not found' }, { status: 404 });
    if (list.user_id !== decoded.id) {
      return NextResponse.json({ error: 'You can only delete your own lists' }, { status: 403 });
    }

    await query('DELETE FROM friend_list_members WHERE list_id = ?', [listId]);
    await query('DELETE FROM post_audience_lists WHERE list_id = ?', [listId]);
    await query('DELETE FROM friend_lists WHERE id = ?', [listId]);

    return NextResponse.json({ message: 'List deleted successfully' });
  } catch (error) {
    console.error('Delete friend list error:', error);
    return NextResponse.json({ error: 'Failed to delete friend list' }, { status: 500 });
  }
}
