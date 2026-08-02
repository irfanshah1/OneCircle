'use client';

import React from 'react';
import { LinkifiedText } from '@/components/LinkifiedText';
import { parseFormatting } from '@/lib/formatText';

export function FormattedText({ text, linkStyle }: { text: string; linkStyle?: React.CSSProperties }) {
  const runs = parseFormatting(text);
  if (runs.length === 0) return null;
  return (
    <>
      {runs.map((run, i) => {
        let node: React.ReactNode = <LinkifiedText text={run.text} linkStyle={linkStyle} />;
        if (run.code) {
          node = (
            <code
              className="px-1 py-0.5 rounded text-[0.9em]"
              style={{ background: 'rgba(127,127,127,0.18)', fontFamily: 'ui-monospace, monospace' }}
            >
              {run.text}
            </code>
          );
        } else {
          if (run.bold) node = <strong>{node}</strong>;
          if (run.italic) node = <em>{node}</em>;
          if (run.strike) node = <span style={{ textDecoration: 'line-through' }}>{node}</span>;
        }
        return <React.Fragment key={i}>{node}</React.Fragment>;
      })}
    </>
  );
}
