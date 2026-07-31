import { NextRequest, NextResponse } from 'next/server';

// Deliberately NOT imported from lib/auth.ts: that module also pulls in
// jsonwebtoken and bcryptjs, which use Node APIs unavailable in the Edge
// runtime middleware runs in - importing them here crashes every request
// with MIDDLEWARE_INVOCATION_FAILED. Keep this string in sync with
// SESSION_COOKIE in lib/auth.ts by hand.
const SESSION_COOKIE = 'oc_session';

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // API routes: every handler reads the caller's identity via
  // extractTokenFromHeader(request.headers.get('authorization')). The
  // actual session token now lives only in an httpOnly cookie (set by
  // /api/auth/login and /api/auth/register, cleared by /api/auth/logout) -
  // client JS never sees it, so it can't attach it as a header itself.
  // This is the one place that bridges the two: lift the cookie into a
  // real Authorization header before the request reaches any route
  // handler, so none of those ~40 routes need to change. This has to run
  // for every /api/ path - including /api/auth/me, which needs it - before
  // any "public route" short-circuit below.
  if (pathname.startsWith('/api/')) {
    const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
    if (sessionToken && !request.headers.get('authorization')) {
      const headers = new Headers(request.headers);
      headers.set('authorization', `Bearer ${sessionToken}`);
      return NextResponse.next({ request: { headers } });
    }
    return NextResponse.next();
  }

  // Public page routes that don't require authentication
  const publicRoutes = ['/', '/login', '/register'];
  const isPublicRoute = publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(route)
  );
  if (isPublicRoute) {
    return NextResponse.next();
  }

  // Other page routes (e.g. /feed) are guarded client-side in Feed.tsx via
  // useAuth(), which calls /api/auth/me - the browser sends the httpOnly
  // cookie automatically, so that check works without middleware needing
  // to read it here too.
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