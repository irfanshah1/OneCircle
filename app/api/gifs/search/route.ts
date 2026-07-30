import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

// GET ?q=celebrate - proxies GIPHY so the API key never reaches the
// browser. Needs GIPHY_API_KEY set in the environment (free tier key at
// https://developers.giphy.com/). Without it, returns a clear error the
// picker can show instead of failing silently.
export async function GET(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const apiKey = process.env.GIPHY_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'GIF search isn\'t configured yet - add GIPHY_API_KEY to the environment.', needsApiKey: true, results: [] },
      { status: 200 }
    );
  }

  const q = request.nextUrl.searchParams.get('q')?.trim();
  const endpoint = q
    ? `https://api.giphy.com/v1/gifs/search?api_key=${apiKey}&q=${encodeURIComponent(q)}&limit=24&rating=pg-13`
    : `https://api.giphy.com/v1/gifs/trending?api_key=${apiKey}&limit=24&rating=pg-13`;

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
    console.error('GIF search error:', error);
    return NextResponse.json({ error: 'GIF search failed', results: [] }, { status: 200 });
  }
}
