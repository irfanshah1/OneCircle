import { NextRequest, NextResponse } from 'next/server';

// Deliberately NOT imported from lib/auth.ts: that module also pulls in
// jsonwebtoken and bcryptjs, which use Node APIs unavailable in the Edge
// runtime middleware runs in - importing them here crashes every request
// with MIDDLEWARE_INVOCATION_FAILED. Keep these two constants in sync with
// SESSION_COOKIE / DEVICE_COOKIE in lib/auth.ts by hand.
const SESSION_COOKIE = 'oc_session';
const DEVICE_COOKIE = 'oc_device';

// A JWT's payload is only base64-encoded, not encrypted - anyone holding
// the token can read every claim in it without a secret. So this decode is
// NOT a trust boundary by itself: it only reads the `dsh` (device secret
// hash) claim to compare against the oc_device cookie below. The actual
// cryptographic signature check still happens downstream in the Node
// route handlers via verifyToken() (which needs Node's crypto and can't
// run here on the Edge runtime).
function decodeJwtPayloadUnsafe(
  token: string
): { dsh?: string; role?: string; ev?: boolean } | null {
  try {
    const [, payloadB64] = token.split('.');
    if (!payloadB64) return null;
    const base64 = payloadB64.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function clearAuthCookies(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  response.cookies.set(DEVICE_COOKIE, '', { path: '/', maxAge: 0 });
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // API routes: every handler reads the caller's identity via
  // extractTokenFromHeader(request.headers.get('authorization')). The
  // actual session token lives only in an httpOnly cookie (set by
  // /api/auth/login and /api/auth/register, cleared by /api/auth/logout) -
  // client JS never sees it, so it can't attach it as a header itself.
  // This is the one place that bridges the two: lift the cookie into a
  // real Authorization header before the request reaches any route
  // handler, so none of those ~40 routes need to change. This has to run
  // for every /api/ path - including /api/auth/me, which needs it - before
  // any "public route" short-circuit below.
  if (pathname.startsWith('/api/')) {
    const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
    const deviceSecret = request.cookies.get(DEVICE_COOKIE)?.value;

    if (sessionToken && !request.headers.get('authorization')) {
      const payload = decodeJwtPayloadUnsafe(sessionToken);
      const deviceMatches =
        !!payload?.dsh && !!deviceSecret && (await sha256Hex(deviceSecret)) === payload.dsh;

      if (deviceMatches) {
        const headers = new Headers(request.headers);
        headers.set('authorization', `Bearer ${sessionToken}`);
        return NextResponse.next({ request: { headers } });
      }

      // oc_session was presented without its matching oc_device cookie -
      // exactly what happens when someone copies just the session cookie
      // into a different browser. Don't forward an Authorization header at
      // all, so every downstream route treats this as unauthenticated, and
      // proactively clear both cookies so the client is bounced back to a
      // real login (password required) instead of silently retrying -
      // mirroring Facebook's "new device" checkpoint.
      const res = NextResponse.next();
      clearAuthCookies(res);
      return res;
    }
    return NextResponse.next();
  }

  // Public page routes that don't require authentication
  const publicRoutes = ['/', '/login', '/register', '/verify-email', '/forgot-password', '/reset-password'];
  const isPublicRoute = publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(route)
  );

  // Decode (not cryptographically verify - that still happens per-route in
  // Node) the session cookie just far enough to read `role`/`ev`, mirroring
  // the device-binding check above. This is a UX-level redirect only; every
  // /api/admin/* route still independently checks role server-side before
  // touching data, so a forged/edited cookie can get someone redirected to
  // an admin *page* but not past any real admin API call.
  const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
  const deviceSecret = request.cookies.get(DEVICE_COOKIE)?.value;
  let payload: { dsh?: string; role?: string; ev?: boolean } | null = null;
  if (sessionToken) {
    const decoded = decodeJwtPayloadUnsafe(sessionToken);
    const deviceMatches =
      !!decoded?.dsh && !!deviceSecret && (await sha256Hex(deviceSecret)) === decoded.dsh;
    if (deviceMatches) payload = decoded;
  }

  // /admin/* pages: only role === 'admin' gets past this. Logged-out or
  // non-admin users are sent to /feed (already-logged-in) or /login.
  if (pathname.startsWith('/admin')) {
    if (!payload) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    if (payload.role !== 'admin') {
      return NextResponse.redirect(new URL('/feed', request.url));
    }
    return NextResponse.next();
  }

  // Mandatory email verification: a logged-in user whose token says
  // `ev: false` is bounced to /verify-email for every page except the
  // handful that must stay reachable while unverified (verify-email
  // itself, login/register so they can switch accounts, and the public
  // marketing routes above).
  if (payload && payload.ev === false && pathname !== '/verify-email') {
    return NextResponse.redirect(new URL('/verify-email', request.url));
  }

  // Root path doubles as both the logged-out marketing/login page and the
  // entry point for anyone who just types the bare domain in. Previously
  // that page shipped its full landing markup to the client, hydrated, then
  // *client-side* pinged /api/auth/me and only redirected once that
  // resolved - so a logged-in user would see a flash of the landing page
  // and wait a beat before landing on /feed. Since the session is already
  // decoded above, send them straight there with a server redirect instead
  // - no landing markup ever ships, no round trip, no flash.
  if (pathname === '/' && payload) {
    return NextResponse.redirect(new URL('/feed', request.url));
  }

  if (isPublicRoute) {
    return NextResponse.next();
  }

  // Other page routes (e.g. /feed) are guarded client-side in Feed.tsx via
  // useAuth(), which calls /api/auth/me - the browser sends the httpOnly
  // cookies automatically, so that check works without middleware needing
  // to read them here too.
  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};