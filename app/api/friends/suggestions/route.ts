import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { getFriendSuggestions } from '@/lib/friendSuggestions';

// GET /api/friends/suggestions?limit=10 -> "People you may know", ranked by
// mutual friend count (friends-of-friends who aren't already connected).
export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const limitParam = parseInt(request.nextUrl.searchParams.get('limit') || '10', 10);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 30) : 10;

    const suggestions = await getFriendSuggestions(decoded.id, limit);
    return NextResponse.json(suggestions);
  } catch (error) {
    console.error('Get friend suggestions error:', error);
    return NextResponse.json({ error: 'Failed to fetch friend suggestions' }, { status: 500 });
  }
}
