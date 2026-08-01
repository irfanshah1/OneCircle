'use client';

import { useEffect } from 'react';

/** Some mobile browsers (older iOS Safari especially) don't shrink the
 *  layout viewport when the on-screen keyboard opens, even with
 *  `interactiveWidget: resizes-content` set - the page just gets covered.
 *  This tracks the real visible height via the VisualViewport API and
 *  exposes it as `--app-vh`, which the chat page uses instead of a plain
 *  100dvh so the composer always stays above the keyboard. */
export function useAppViewportHeight() {
  useEffect(() => {
    const vv = window.visualViewport;
    const setHeight = () => {
      const height = vv ? vv.height : window.innerHeight;
      document.documentElement.style.setProperty('--app-vh', `${height}px`);
    };
    setHeight();
    vv?.addEventListener('resize', setHeight);
    window.addEventListener('resize', setHeight);
    window.addEventListener('orientationchange', setHeight);
    return () => {
      vv?.removeEventListener('resize', setHeight);
      window.removeEventListener('resize', setHeight);
      window.removeEventListener('orientationchange', setHeight);
    };
  }, []);
}
