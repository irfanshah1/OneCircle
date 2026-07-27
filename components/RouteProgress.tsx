'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Next's App Router already keeps the current page mounted and streams in
 * the next one - there's no full reload - but a route/data change with
 * nothing on screen still *feels* slow. This renders a thin animated bar at
 * the very top of the viewport the instant navigation starts, and clears it
 * as soon as the new route has painted, so there's always immediate visual
 * feedback instead of a dead screen.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstRun = useRef(true);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    setVisible(true);
    setWidth(30);
    const t1 = setTimeout(() => setWidth(70), 80);
    const t2 = setTimeout(() => setWidth(90), 220);
    timer.current = setTimeout(() => {
      setWidth(100);
      setTimeout(() => setVisible(false), 200);
    }, 350);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  if (!visible) return null;

  return (
    <div
      aria-hidden
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        height: 2.5,
        width: `${width}%`,
        background: 'var(--oc-violet)',
        boxShadow: '0 0 8px var(--oc-violet)',
        transition: 'width 180ms ease-out, opacity 200ms ease-out',
        zIndex: 9999,
        opacity: visible ? 1 : 0,
      }}
    />
  );
}
