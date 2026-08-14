import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

function getViewer(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  return decoded?.id ?? null;
}

/** GET /api/events?scope=upcoming|past
 *  Events the viewer hosts or has an event_responses row for (invited/
 *  going/interested), split by whether start_time has passed. */
export async function GET(request: NextRequest) {
  try {
    const viewerId = getViewer(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const scope = request.nextUrl.searchParams.get('scope') === 'past' ? 'past' : 'upcoming';
    const timeClause = scope === 'past' ? 'e.start_time < NOW()' : 'e.start_time >= NOW()';
    const order = scope === 'past' ? 'e.start_time DESC' : 'e.start_time ASC';

    const events = (await query(
      `SELECT e.id, e.host_user_id, e.title, e.description, e.cover_image_url, e.location,
              e.is_online, e.online_link, e.start_time, e.end_time, e.privacy, e.created_at,
              u.username AS host_username, u.display_name AS host_display_name, u.avatar_url AS host_avatar_url,
              er.response AS my_response,
              (SELECT COUNT(*) FROM event_responses WHERE event_id = e.id AND response = 'going') AS going_count,
              (SELECT COUNT(*) FROM event_responses WHERE event_id = e.id AND response = 'interested') AS interested_count
       FROM events e
       JOIN users u ON u.id = e.host_user_id
       LEFT JOIN event_responses er ON er.event_id = e.id AND er.user_id = ?
       WHERE ${timeClause} AND (e.host_user_id = ? OR er.id IS NOT NULL)
       ORDER BY ${order}
       LIMIT 100`,
      [viewerId, viewerId]
    )) as any[];

    return NextResponse.json({ events });
  } catch (error: any) {
    console.error('Get events error:', error);
    return NextResponse.json({ error: 'Failed to fetch events' }, { status: 500 });
  }
}

/** POST /api/events - create an event; the host is auto-marked 'going'. */
export async function POST(request: NextRequest) {
  try {
    const viewerId = getViewer(request);
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const { title, description, coverImageUrl, location, isOnline, onlineLink, startTime, endTime, privacy } = body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }
    if (!startTime) {
      return NextResponse.json({ error: 'Start time is required' }, { status: 400 });
    }
    const validPrivacy = ['public', 'friends', 'only_me'].includes(privacy) ? privacy : 'friends';

    const result = await query(
      `INSERT INTO events (host_user_id, title, description, cover_image_url, location, is_online, online_link, start_time, end_time, privacy)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        viewerId,
        title.trim(),
        description || null,
        coverImageUrl || null,
        location || null,
        isOnline ? 1 : 0,
        onlineLink || null,
        startTime,
        endTime || null,
        validPrivacy,
      ]
    );
    const eventId = (result as any).insertId;

    await query(
      `INSERT INTO event_responses (event_id, user_id, response, responded_at) VALUES (?, ?, 'going', NOW())`,
      [eventId, viewerId]
    );

    return NextResponse.json({ eventId }, { status: 201 });
  } catch (error: any) {
    console.error('Create event error:', error);
    return NextResponse.json({ error: 'Failed to create event' }, { status: 500 });
  }
}
