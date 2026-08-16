import { NextRequest, NextResponse } from 'next/server';

// This endpoint used to revoke chat-PIN device trust on logout, so the
// next login on this browser would re-demand the PIN - mirroring what
// clearing Facebook's own session cookies does. Per product decision,
// OneChat's device trust should instead behave like Facebook's "remember
// this browser": once verified, a browser stays trusted across
// login/logout cycles on the same account, and only clearing the
// browser's own storage (which throws away the device id) or an explicit
// "log out on all devices"-style action should reset it. Nothing calls
// this route anymore (see hooks/useAuth.ts), but it's left as a no-op
// rather than deleted in case anything still references it.
export async function POST(_request: NextRequest) {
  return NextResponse.json({ ok: true });
}