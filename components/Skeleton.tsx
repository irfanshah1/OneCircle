import React from 'react';

/**
 * A single shimmering placeholder block. Compose these into per-page
 * skeletons (see components/skeletons/*) that mirror the real layout, so
 * the page's shape is recognizable the instant it starts loading instead of
 * showing a blank curtain + spinner.
 */
export function Skeleton({
  className = '',
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return <div className={`oc-skeleton ${className}`} style={style} aria-hidden="true" />;
}
