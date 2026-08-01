// Lightweight, dependency-free URL detection for chat/notes text.
// Deliberately conservative (http/https + bare www./domain.tld forms) to
// avoid false positives on ordinary punctuation-heavy sentences.

const URL_RE = /((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)'"\]])/gi;

export interface TextSegment {
  type: 'text' | 'url';
  value: string;
}

/** Splits text into plain-text and URL segments, in order. */
export function splitLinkSegments(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  URL_RE.lastIndex = 0;
  while ((match = URL_RE.exec(text)) !== null) {
    if (match.index > lastIndex) segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    segments.push({ type: 'url', value: match[0] });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) segments.push({ type: 'text', value: text.slice(lastIndex) });
  return segments;
}

/** First URL found in text, normalized with a scheme, or null. */
export function extractFirstUrl(text: string | null | undefined): string | null {
  if (!text) return null;
  URL_RE.lastIndex = 0;
  const m = URL_RE.exec(text);
  if (!m) return null;
  return normalizeUrl(m[0]);
}

export function normalizeUrl(raw: string): string {
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

/** True if the profile/post path is internal to OneCircle, so links to our
 *  own content can navigate client-side instead of opening a new tab. */
export function internalPath(url: string): string | null {
  try {
    const u = new URL(normalizeUrl(url));
    if (typeof window !== 'undefined' && u.host === window.location.host) {
      return u.pathname + u.search + u.hash;
    }
  } catch {
    /* not a valid URL - ignore */
  }
  return null;
}
