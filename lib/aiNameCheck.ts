/**
 * Optional AI fallback for signup name screening.
 *
 * The rule-based checks in signupChecks.ts (blocklist/allowlist, gibberish
 * heuristics, fuzzy-match against a fixed celebrity/scientist/author list)
 * are fast, free, and catch the bulk of cases with zero network calls -
 * they run first and are authoritative on their own. This module is a
 * *second opinion* for the narrow band of names that are borderline: not
 * an exact/fuzzy hit against the known-names list, but not clearly a real
 * name either (unusual scripts, names of public figures too
 * obscure/regional for a static list, novel gibberish patterns the vowel
 * heuristic doesn't catch, etc).
 *
 * Design goals:
 *  - Fail OPEN. If there's no API key, the network call fails, or the
 *    response can't be parsed, this must never block a legitimate signup
 *    or throw - registration proceeds using only the rule-based result.
 *  - Cheap and fast: small model, short prompt, tiny max_tokens, forced
 *    JSON-only output, single request per signup attempt.
 *  - Only invoked for the ambiguous middle ground - never for names the
 *    rule-based checks already resolved with high confidence, to keep
 *    this off the hot path for the overwhelming majority of signups.
 */

export interface AiNameCheckResult {
  suspicious: boolean;
  reason: 'gibberish' | 'impersonation' | null;
  note?: string;
}

const MODEL = process.env.SIGNUP_AI_CHECK_MODEL || 'claude-haiku-4-5-20251001';
const TIMEOUT_MS = 4000;

/**
 * Asks a small/fast Claude model whether a display name looks like a real
 * person's own name, keyboard-mash gibberish, or an impersonation of a
 * specific well-known public figure. Returns null (meaning "no opinion,
 * fall back to rule-based result only") on any failure - missing key,
 * network error, timeout, or unparseable response.
 */
export async function checkNameWithAI(displayName: string): Promise<AiNameCheckResult | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || !displayName?.trim()) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 100,
        system:
          'You are a signup-abuse screening classifier for a social network. ' +
          'Given a display name a new user typed at signup, decide if it is ' +
          '(a) a plausible real personal name in any language/culture, ' +
          '(b) keyboard-mash or random-character gibberish, or ' +
          '(c) the name of a specific real, identifiable, well-known public figure ' +
          '(celebrity, politician, scientist, author, athlete, etc) being impersonated. ' +
          'Be lenient: unusual, regional, or uncommon real names must be classified as plausible. ' +
          'Only flag (c) if the name is unambiguously a known public figure\'s full name, not a common ' +
          'name that merely overlaps with one. Reply with ONLY a JSON object, no other text, no markdown: ' +
          '{"verdict":"real"|"gibberish"|"impersonation","who":string|null}',
        messages: [{ role: 'user', content: `Display name: ${displayName}` }],
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text: string | undefined = data?.content?.find((b: any) => b.type === 'text')?.text;
    if (!text) return null;

    const cleaned = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    if (parsed.verdict === 'gibberish') {
      return { suspicious: true, reason: 'gibberish' };
    }
    if (parsed.verdict === 'impersonation') {
      return { suspicious: true, reason: 'impersonation', note: parsed.who || undefined };
    }
    return { suspicious: false, reason: null };
  } catch {
    // Network error, abort/timeout, bad JSON, etc - fail open.
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
