import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

function pickMeta(html: string, prop: string): string | null {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`,
    'i'
  );
  const alt = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`,
    'i'
  );
  return html.match(re)?.[1] || html.match(alt)?.[1] || null;
}

// GET ?url=https://... - lightweight OG-tag scrape, no headless browser.
export async function GET(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = request.nextUrl.searchParams.get('url');
  if (!url || !/^https?:\/\//i.test(url)) {
    return NextResponse.json({ error: 'A valid http(s) url is required' }, { status: 400 });
  }

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OneChatLinkPreview/1.0)' },
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
    });
    const html = (await res.text()).slice(0, 200_000);

    const title = pickMeta(html, 'og:title') || html.match(/<title>([^<]*)<\/title>/i)?.[1] || url;
    const description = pickMeta(html, 'og:description') || pickMeta(html, 'description');
    const image = pickMeta(html, 'og:image');
    const siteName = pickMeta(html, 'og:site_name') || new URL(url).hostname;

    return NextResponse.json({ url, title: title.trim(), description, image, siteName });
  } catch (error) {
    return NextResponse.json({ url, title: url, description: null, image: null, siteName: new URL(url).hostname });
  }
}
