import { cookies } from 'next/headers';
import { Feed } from '@/components/Feed';
import { verifyToken, SESSION_COOKIE } from '@/lib/auth';
import { getGlobalFeed } from '@/lib/feedQueries';
import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';

/**
 * Previously this page was a client-only shell: mount -> useAuth() asks
 * /api/auth/me who the cookie belongs to -> only then fetch /api/posts ->
 * only then render anything but a skeleton. That's three sequential
 * round-trips before the first post paints.
 *
 * As a Server Component this runs on the server, where the session cookie
 * is already available synchronously - so it can fetch the first page of
 * posts directly from the DB (via the exact same lib/feedQueries.ts used by
 * the /api/posts route) and stream it down as part of the initial HTML.
 * The client Feed component still re-hydrates via useAuth/React Query as
 * before (for logout, real-time updates, infinite scroll past page 1), but
 * it no longer has to wait on a network round trip to show the first 10 posts.
 */
export default async function FeedPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const decoded = token ? verifyToken(token) : null;

  let initialPosts: any[] = [];
  if (decoded?.id) {
    try {
      const { posts } = await getGlobalFeed({
        viewerId: decoded.id,
        cursor: null,
        limit: DEFAULT_PAGE_SIZE,
      });
      initialPosts = posts;
    } catch {
      // Fall through to an empty initial list - the client will fetch
      // normally. A DB hiccup during SSR shouldn't take down the page.
    }
  }

  return <Feed initialPosts={initialPosts} />;
}
