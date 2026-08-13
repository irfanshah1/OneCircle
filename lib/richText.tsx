'use client';

import React from 'react';
import Link from 'next/link';

// -----------------------------------------------------------------------
// Lightweight "rich text" for post/comment bodies.
//
// We deliberately don't ship a WYSIWYG/contentEditable editor or store raw
// HTML - that's a much bigger surface (sanitization, XSS) for a feature
// that just needs to answer "should Create Post have formatting options?".
// Instead the composer's toolbar inserts a small Markdown-like syntax into
// the plain <textarea> (same UX as GitHub/Slack's "type ** for bold"), and
// <FormattedText> below is the single renderer used everywhere a post/
// comment body is shown (feed, profile, permalink, lightbox, share
// preview) so formatting always looks the same and there's exactly one
// place that turns user text into DOM.
//
// Supported inline: **bold**, *italic*, __underline__, ~~strikethrough~~
// Supported block: "- " / "* " bullet lines, "1. " numbered lines
// Plus existing @mention and #circle handle linking.
// -----------------------------------------------------------------------

const INLINE_RE = /(\*\*.+?\*\*|__.+?__|~~.+?~~|\*.+?\*)/g;
const MENTION_RE = /(^|[^\w@])@([a-zA-Z0-9_.]{2,30})/g;

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(INLINE_RE).filter((p) => p !== '');
  const out: React.ReactNode[] = [];
  parts.forEach((part, i) => {
    const key = `${keyPrefix}-${i}`;
    let node: React.ReactNode = part;
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      node = <strong key={key}>{renderMentions(part.slice(2, -2), key)}</strong>;
    } else if (part.startsWith('__') && part.endsWith('__') && part.length >= 4) {
      node = <u key={key}>{renderMentions(part.slice(2, -2), key)}</u>;
    } else if (part.startsWith('~~') && part.endsWith('~~') && part.length >= 4) {
      node = <s key={key}>{renderMentions(part.slice(2, -2), key)}</s>;
    } else if (part.startsWith('*') && part.endsWith('*') && part.length >= 2 && !part.startsWith('**')) {
      node = <em key={key}>{renderMentions(part.slice(1, -1), key)}</em>;
    } else {
      return void out.push(<React.Fragment key={key}>{renderMentions(part, key)}</React.Fragment>);
    }
    out.push(node);
  });
  return out;
}

function renderMentions(text: string, keyPrefix: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  MENTION_RE.lastIndex = 0;
  while ((m = MENTION_RE.exec(text))) {
    const [full, pre, handle] = m;
    const start = m.index + pre.length;
    if (start > lastIndex) out.push(text.slice(lastIndex, start));
    out.push(
      <Link
        key={`${keyPrefix}-m-${i++}`}
        href={`/profile/${handle}`}
        className="font-semibold hover:underline"
        style={{ color: 'var(--oc-teal, #2563eb)' }}
        onClick={(e) => e.stopPropagation()}
      >
        @{handle}
      </Link>
    );
    lastIndex = start + 1 + handle.length;
  }
  if (lastIndex < text.length) out.push(text.slice(lastIndex));
  return out;
}

/** Renders a post/comment body with **bold**, *italic*, __underline__, ~~strike~~, lists and @mentions. */
export function FormattedText({ text, className, style }: { text: string; className?: string; style?: React.CSSProperties }) {
  if (!text) return null;
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuffer: { ordered: boolean; items: string[] } | null = null;

  const flushList = (key: string) => {
    if (!listBuffer) return;
    const Tag = listBuffer.ordered ? 'ol' : 'ul';
    blocks.push(
      <Tag key={key} className={listBuffer.ordered ? 'list-decimal ml-5 my-1' : 'list-disc ml-5 my-1'}>
        {listBuffer.items.map((item, i) => (
          <li key={i}>{renderInline(item, `${key}-li-${i}`)}</li>
        ))}
      </Tag>
    );
    listBuffer = null;
  };

  lines.forEach((line, idx) => {
    const bulletMatch = /^\s*[-*]\s+(.*)$/.exec(line);
    const numberedMatch = /^\s*\d+\.\s+(.*)$/.exec(line);
    if (bulletMatch) {
      if (!listBuffer || listBuffer.ordered) {
        flushList(`b${idx}`);
        listBuffer = { ordered: false, items: [] };
      }
      listBuffer.items.push(bulletMatch[1]);
      return;
    }
    if (numberedMatch) {
      if (!listBuffer || !listBuffer.ordered) {
        flushList(`n${idx}`);
        listBuffer = { ordered: true, items: [] };
      }
      listBuffer.items.push(numberedMatch[1]);
      return;
    }
    flushList(`f${idx}`);
    if (line === '') {
      blocks.push(<br key={`br${idx}`} />);
    } else {
      blocks.push(
        <React.Fragment key={`l${idx}`}>
          {renderInline(line, `l${idx}`)}
          {idx < lines.length - 1 && <br />}
        </React.Fragment>
      );
    }
  });
  flushList('end');

  return <div className={className || 'whitespace-pre-wrap break-words'} style={style}>{blocks}</div>;
}

export type FormatMarker = 'bold' | 'italic' | 'underline' | 'strike' | 'bullet' | 'numbered';

const WRAP: Record<'bold' | 'italic' | 'underline' | 'strike', string> = {
  bold: '**',
  italic: '*',
  underline: '__',
  strike: '~~',
};

/**
 * Applies a formatting marker to the current selection in `textarea` and
 * returns the new full value + where the caret should land. Mutates
 * nothing itself (React owns the value) - caller is expected to do
 * setValue(result.value) then restore selection with result.selStart/End.
 */
export function applyFormatting(
  textarea: HTMLTextAreaElement,
  marker: FormatMarker
): { value: string; selStart: number; selEnd: number } {
  const { value, selectionStart, selectionEnd } = textarea;
  const selected = value.slice(selectionStart, selectionEnd);

  if (marker === 'bullet' || marker === 'numbered') {
    const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
    const prefix = marker === 'bullet' ? '- ' : '1. ';
    const newValue = value.slice(0, lineStart) + prefix + value.slice(lineStart);
    const shift = prefix.length;
    return { value: newValue, selStart: selectionStart + shift, selEnd: selectionEnd + shift };
  }

  const token = WRAP[marker];
  const placeholder = selected || 'text';
  const newValue = value.slice(0, selectionStart) + token + placeholder + token + value.slice(selectionEnd);
  const selStart = selectionStart + token.length;
  const selEnd = selStart + placeholder.length;
  return { value: newValue, selStart, selEnd };
}
