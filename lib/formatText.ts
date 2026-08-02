// Lightweight markdown-lite used in chat messages.
// Supported: **bold**, *italic* (or _italic_), ~~strike~~, `code`.
// Deliberately tiny - no nesting, no block-level parsing - so it stays
// predictable both while typing (the composer's slash menu) and when
// rendering a sent message (MessageBubble via FormattedText).

export type FormatRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
};

// Order matters: bold (**) must be tried before single-star italic.
const TOKEN_RE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_)/g;

export function parseFormatting(input: string): FormatRun[] {
  if (!input) return [];
  const runs: FormatRun[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  TOKEN_RE.lastIndex = 0;
  while ((match = TOKEN_RE.exec(input))) {
    if (match.index > lastIndex) runs.push({ text: input.slice(lastIndex, match.index) });
    const tok = match[0];
    if (tok.startsWith('**') || tok.startsWith('__')) runs.push({ text: tok.slice(2, -2), bold: true });
    else if (tok.startsWith('~~')) runs.push({ text: tok.slice(2, -2), strike: true });
    else if (tok.startsWith('`')) runs.push({ text: tok.slice(1, -1), code: true });
    else runs.push({ text: tok.slice(1, -1), italic: true });
    lastIndex = match.index + tok.length;
  }
  if (lastIndex < input.length) runs.push({ text: input.slice(lastIndex) });
  return runs;
}

export const FORMAT_COMMANDS = [
  { cmd: '/bold', label: 'Bold', example: '**text**', wrap: ['**', '**'] as [string, string] },
  { cmd: '/italic', label: 'Italic', example: '*text*', wrap: ['*', '*'] as [string, string] },
  { cmd: '/strike', label: 'Strikethrough', example: '~~text~~', wrap: ['~~', '~~'] as [string, string] },
  { cmd: '/code', label: 'Code', example: '`text`', wrap: ['`', '`'] as [string, string] },
];
