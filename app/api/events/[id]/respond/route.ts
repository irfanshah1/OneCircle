import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

const VALID_RESPONSES = ['going', 'interested', 'not_going'];

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const { response } = await request.json();
    if (!VALID_RESPONSES.includes(response)) {
      return NextResponse.json({ error: 'Invalid response' }, { status: 400 });
    }

    const event = (await query('SELECT id FROM events WHERE id = ?', [id])) as any[];
    if (!event[0]) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

    // event_responses has a UNIQUE (event_id, user_id) key, so this upserts
    // cleanly whether the viewer already had a row (invited/going/etc) or not.
    await query(
      `INSERT INTO event_responses (event_id, user_id, response, responded_at) VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE response = VALUES(response), responded_at = NOW()`,
      [id, decoded.id, response]
    );

    return NextResponse.json({ response });
  } catch (error: any) {
    console.error('Respond to event error:', error);
    return NextResponse.json({ error: 'Failed to respond to event' }, { status: 500 });
  }
}
