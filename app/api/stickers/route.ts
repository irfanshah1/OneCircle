import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  if (!token || !verifyToken(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rows = (await query('SELECT id, pack_name, emoji, label FROM stickers ORDER BY pack_name, position')) as any[];

  const packs: Record<string, { id: number; emoji: string; label: string }[]> = {};
  for (const r of rows) {
    packs[r.pack_name] = packs[r.pack_name] || [];
    packs[r.pack_name].push({ id: r.id, emoji: r.emoji, label: r.label });
  }

  return NextResponse.json(packs);
}
