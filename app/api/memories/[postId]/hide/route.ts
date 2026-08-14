import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { hideMemory } from '@/lib/memories';

export async function POST(request: NextRequest, { params }: { params: Promise<{ postId: string }> }) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { postId } = await params;
    await hideMemory(decoded.id, Number(postId));
    return NextResponse.json({ hidden: true });
  } catch (error: any) {
    console.error('Hide memory error:', error);
    return NextResponse.json({ error: 'Failed to hide memory' }, { status: 500 });
  }
}
