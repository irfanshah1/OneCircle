import { NextResponse } from 'next/server';
import { clearSessionCookie, clearDeviceCookie } from '@/lib/auth';

export async function POST() {
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  clearDeviceCookie(response);
  return response;
}