'use client';

import Image from 'next/image';
import { useState } from 'react';
import type React from 'react';

/**
 * Every screen was rendering user-uploaded media with a raw <img src=...>,
 * which (combined with `images.unoptimized: true` in next.config.mjs)
 * meant a full-resolution upload got downloaded even when it rendered as a
 * 40px avatar, with no lazy-loading below the fold. This wraps next/image
 * with the defaults every call site in this app actually wants:
 *  - fills its parent (parent must be `position: relative` + sized, which
 *    is already true of every avatar/thumbnail wrapper in this codebase)
 *  - lazy-loads automatically unless `priority` is passed (above-the-fold
 *    images: the first post's media, the composer preview)
 *  - falls back to the placeholder avatar on a broken/expired URL instead
 *    of showing a broken-image icon
 *
 * Use this instead of <img> for any user-uploaded photo/avatar. Plain
 * decorative icons/SVGs can stay as <img> or become inline SVG.
 */
export function OptimizedImage({
  src,
  alt,
  className,
  sizes = '(max-width: 768px) 100vw, 600px',
  priority = false,
  fallback = '/placeholder-user.svg',
  onClick,
  style,
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  fallback?: string;
  onClick?: () => void;
  style?: React.CSSProperties;
}) {
  const [errored, setErrored] = useState(false);
  return (
    <Image
      src={errored || !src ? fallback : src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className={className}
      onClick={onClick}
      style={style}
      onError={() => setErrored(true)}
    />
  );
}
