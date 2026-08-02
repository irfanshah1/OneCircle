declare module 'twemoji' {
  interface TwemojiParseOptions {
    folder?: string;
    ext?: string;
    className?: string;
    base?: string;
    size?: string | number;
    attributes?: (icon: string, variant: string) => Record<string, string>;
  }
  function parse(text: string, options?: TwemojiParseOptions): string;
  const twemoji: { parse: typeof parse };
  export default twemoji;
}
