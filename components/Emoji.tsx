import React from 'react';
import twemoji from 'twemoji';

/**
 * Twemoji renders every emoji as the same flat-design SVG artwork on every
 * platform/browser (the same set Facebook/Messenger, Twitter/X, Discord,
 * Slack etc. use), instead of relying on whatever emoji font the visitor's
 * OS happens to ship. That's why "the same emoji looks different" between
 * this site and Messenger - two different native emoji fonts were being
 * used. This makes it consistent everywhere.
 */

function escapeHtml(str: string) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Turns raw text into HTML with emoji replaced by <img> tags pointing at
 * Twitter's jsdelivr-hosted Twemoji SVGs. Text is HTML-escaped first so this
 * is safe to use with dangerouslySetInnerHTML even for user-generated text.
 */
export function emojifyHtml(text: string, className = 'oc-emoji') {
  const escaped = escapeHtml(text ?? '');
  return twemoji.parse(escaped, {
    folder: 'svg',
    ext: '.svg',
    className,
    base: 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/',
  });
}

export function Emoji({
  text,
  as: Tag = 'span',
  className,
  emojiClassName,
}: {
  text: string;
  as?: keyof React.JSX.IntrinsicElements;
  className?: string;
  emojiClassName?: string;
}) {
  return React.createElement(Tag, {
    className,
    dangerouslySetInnerHTML: { __html: emojifyHtml(text, emojiClassName) },
  });
}
