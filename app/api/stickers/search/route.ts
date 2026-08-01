import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

// GET ?q=celebrate - GIPHY's sticker catalog (transparent-background WebP/GIF
// stickers), searched the same way as the GIF picker and using the same
// GIPHY_API_KEY. This replaces a small curated/local sticker set with the
// full open sticker library.
export async function GET(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const apiKey = process.env.GIPHY_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Sticker search isn\'t configured yet - add GIPHY_API_KEY to the environment.', needsApiKey: true, results: [] },
      { status: 200 }
    );
  }

  const q = request.nextUrl.searchParams.get('q')?.trim();
  const endpoint = q
    ? `https://api.giphy.com/v1/stickers/search?api_key=${apiKey}&q=${encodeURIComponent(q)}&limit=24&rating=pg-13`
    : `https://api.giphy.com/v1/stickers/trending?api_key=${apiKey}&limit=24&rating=pg-13`;

  try {
    const res = await fetch(endpoint);
    if (!res.ok) throw new Error(`GIPHY responded ${res.status}`);
    const data = await res.json();
    const results = (data.data || []).map((g: any) => ({
      id: g.id,
      previewUrl: g.images?.fixed_width_small?.url || g.images?.fixed_width?.url,
      url: g.images?.fixed_width?.url || g.images?.original?.url,
      title: g.title,
    }));
    return NextResponse.json({ results });
  } catch (error) {
    console.error('Sticker search error:', error);
    return NextResponse.json({ error: 'Sticker search failed', results: [] }, { status: 200 });
  }
}
