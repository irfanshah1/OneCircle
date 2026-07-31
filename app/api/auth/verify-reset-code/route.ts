import { NextRequest, NextResponse } from 'next/server';
import { verifyCode } from '@/lib/passwordResets';

const REASON_MESSAGES: Record<string, string> = {
  not_found: 'This reset request is invalid. Please request a new one.',
  expired: 'This code has expired. Please request a new one.',
  used: 'This reset request has already been used.',
  locked: 'Too many incorrect attempts. Please request a new code.',
  invalid_code: 'Incorrect code. Please try again.',
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rid = (body.rid ?? '').trim();
    const code = (body.code ?? '').trim();

    if (!rid || !code) {
      return NextResponse.json({ error: 'Reset id and code are required' }, { status: 400 });
    }

    const result = await verifyCode(rid, code);
    if (!result.ok) {
      return NextResponse.json(
        { error: REASON_MESSAGES[result.reason] ?? 'Invalid code' },
        { status: 400 }
      );
    }

    return NextResponse.json({ message: 'Code verified' });
  } catch (error) {
    console.error('Verify-reset-code error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
