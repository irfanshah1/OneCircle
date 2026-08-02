'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { splitLinkSegments, internalPath, normalizeUrl } from '@/lib/linkify';
import { Emoji } from '@/components/Emoji';

export function LinkifiedText({ text, linkClassName, linkStyle }: {
  text: string;
  linkClassName?: string;
  linkStyle?: React.CSSProperties;
}) {
  const router = useRouter();
  const segments = splitLinkSegments(text);
  if (segments.length === 0) return null;

  return (
    <>
      {segments.map((seg, i) => {
        if (seg.type === 'text') return <Emoji key={i} as="span" text={seg.value} />;
        const internal = internalPath(seg.value);
        const className = linkClassName ?? 'underline underline-offset-2';
        if (internal) {
          return (
            <a
              key={i}
              href={internal}
              onClick={(e) => {
                e.preventDefault();
                router.push(internal);
              }}
              className={className}
              style={linkStyle}
            >
              {seg.value}
            </a>
          );
        }
        return (
          <a
            key={i}
            href={normalizeUrl(seg.value)}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={className}
            style={linkStyle}
            onClick={(e) => e.stopPropagation()}
          >
            {seg.value}
          </a>
        );
      })}
    </>
  );
}
