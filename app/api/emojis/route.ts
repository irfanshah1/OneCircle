import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

// emoji-api.com's free tier is rate-limited (a few hundred calls/day), so
// the full catalog is fetched once and cached in memory for the life of
// this server instance rather than re-fetched per request.
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h
let cache: { at: number; groups: Record<string, EmojiEntry[]> } | null = null;

interface EmojiEntry {
  character: string;
  unicodeName: string;
  slug: string;
  group: string;
  subGroup: string;
}

// Small built-in fallback so the picker still works if EMOJI_API_KEY is
// missing, invalid, or the day's free-tier quota is used up.
const FALLBACK: EmojiEntry[] = [
  '😀','😂','😍','😊','😉','😢','😭','😡','🥰','😴','🤔','😮','🥳','😎','🙄','😇',
  '👍','👎','👏','🙏','💪','🤝','👀','🙌',
  '❤️','🔥','🎉','💯','✨','⭐','💔','💕',
  '🐶','🐱','🐼','🦄','🌸','🌞','🌧️','🌈',
  '🍕','🍔','☕','🍰','🍎','🍺',
  '⚽','🎮','🎵','📚','✈️','🚗',
].map((c) => ({ character: c, unicodeName: c, slug: c, group: 'Frequently used', subGroup: '' }));

async function fetchFromEmojiApi(): Promise<EmojiEntry[] | null> {
  const key = process.env.EMOJI_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`https://emoji-api.com/emojis?access_key=${key}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data)) return null;
    return data.map((e: any) => ({
      character: e.character,
      unicodeName: e.unicodeName,
      slug: e.slug,
      group: e.group || 'Other',
      subGroup: e.subGroup || '',
    }));
  } catch (error) {
    console.error('emoji-api fetch failed:', error);
    return null;
  }
}

export async function GET(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!cache || Date.now() - cache.at > CACHE_TTL_MS) {
    const list = (await fetchFromEmojiApi()) || FALLBACK;
    const groups: Record<string, EmojiEntry[]> = {};
    for (const e of list) {
      groups[e.group] = groups[e.group] || [];
      groups[e.group].push(e);
    }
    cache = { at: Date.now(), groups };
  }

  return NextResponse.json({ groups: cache.groups, source: process.env.EMOJI_API_KEY ? 'emoji-api.com' : 'fallback' });
}
