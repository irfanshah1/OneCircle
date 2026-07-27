import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '20');
    const unread = request.nextUrl.searchParams.get('unread') === 'true';

    let sql = `SELECT n.*, u.username, u.display_name, u.avatar_url
               FROM notifications n
               JOIN users u ON n.actor_id = u.id
               WHERE n.recipient_id = ?`;
    const params: any[] = [decoded.id];

    if (unread) {
      sql += ' AND n.is_read = 0';
    }

    sql += ` ORDER BY n.created_at DESC LIMIT ${Math.min(100, limit)}`;

    const notifications = await query(sql, params);
    return NextResponse.json(notifications);
  } catch (error) {
    console.error('Get notifications error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch notifications' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const { notificationId, markAll } = await request.json();

    if (markAll) {
      await query(
        `UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0`,
        [decoded.id]
      );
      return NextResponse.json({ message: 'All notifications marked as read' });
    }

    if (!notificationId) {
      return NextResponse.json(
        { error: 'Notification ID is required' },
        { status: 400 }
      );
    }

    await query(
      `UPDATE notifications SET is_read = 1
       WHERE id = ? AND recipient_id = ?`,
      [notificationId, decoded.id]
    );

    return NextResponse.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Update notification error:', error);
    return NextResponse.json(
      { error: 'Failed to update notification' },
      { status: 500 }
    );
  }
}

// DELETE /api/notifications?notificationId=123 -> dismiss a single notification
export async function DELETE(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const notificationId = request.nextUrl.searchParams.get('notificationId');
    if (!notificationId) {
      return NextResponse.json(
        { error: 'Notification ID is required' },
        { status: 400 }
      );
    }

    await query('DELETE FROM notifications WHERE id = ? AND recipient_id = ?', [
      notificationId,
      decoded.id,
    ]);

    return NextResponse.json({ message: 'Notification dismissed' });
  } catch (error) {
    console.error('Delete notification error:', error);
    return NextResponse.json(
      { error: 'Failed to delete notification' },
      { status: 500 }
    );
  }
}
