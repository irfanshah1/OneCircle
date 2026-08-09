'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

/**
 * One QueryClient per browser tab (created in useState so it survives
 * re-renders but not page reloads - React Query's recommended pattern for
 * the App Router, since a module-level singleton would leak data between
 * users on the server).
 *
 * Defaults tuned for a social feed: don't refetch just because the window
 * regained focus (annoying mid-scroll), but do treat data as stale quickly
 * so a "new post" shows up on the next natural refetch instead of being
 * cached for minutes.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
