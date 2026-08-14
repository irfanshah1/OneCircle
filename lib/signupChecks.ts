/**
 * Best-effort signup-abuse heuristics: disposable/temp-mail domains and
 * suspicious display names (keyboard-mash garbage, or an impersonated
 * celebrity/scientist/author name). None of this is perfect - it's a
 * blocklist + a few cheap statistical signals, meant to catch the bulk of
 * low-effort bot signups without needing a third-party API. Framework-free
 * so it can be imported from the register API route (authoritative) and,
 * if useful later, from a client component for live hints.
 */

// Well-known disposable/temp-mail providers. Matches the domain and any
// subdomain of it (mail.yopmail.com etc. all route through the same
// service). Not exhaustive - new ones appear constantly - so this is one
// layer, not the only layer.
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.info', 'guerrillamail.biz',
  'guerrillamail.de', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamailblock.com',
  '10minutemail.com', '10minutemail.net', '10minutemail.co.za', '20minutemail.com',
  'tempmail.com', 'temp-mail.org', 'temp-mail.io', 'tempmailo.com', 'tempmail.net',
  'tempmail.dev', 'tempmailaddress.com', 'tempinbox.com', 'tempr.email',
  'throwawaymail.com', 'throwaway.email', 'trashmail.com', 'trashmail.net',
  'trashmail.me', 'trash-mail.com', 'dispostable.com', 'discard.email',
  'discardmail.com', 'fakeinbox.com', 'fakemailgenerator.com', 'getnada.com',
  'getairmail.com', 'mintemail.com', 'mohmal.com', 'moakt.com', 'moakt.cc',
  'yopmail.com', 'yopmail.fr', 'yopmail.net', 'sharklasers.com', 'maildrop.cc',
  'mailnesia.com', 'mailcatch.com', 'mailnull.com', 'emailondeck.com',
  'spamgourmet.com', 'spam4.me', 'burnermail.io', 'inboxbear.com',
  'crazymailing.com', 'anonaddy.com', 'tempail.com', 'luxusmail.org',
  'mytemp.email', 'temp-mail.com', 'byom.de', 'einrot.com', 'jetable.org',
  'harakirimail.com', 'no-spam.ws', 'spambox.us', '0-mail.com', '33mail.com',
  'fake-mail.net', 'fakeinbox.net', 'incognitomail.com', 'mailtemp.info',
  'mailsac.com', 'tafmail.com', 'tmpmail.org', 'tmpmail.net', 'tmail.ws',
  'tmpeml.com', 'emailtemporario.com.br', 'correotemporal.org', 'wegwerfmail.de',
  'wegwerfemail.de', 'wegwerfemail.net', 'armyspy.com', 'cuvox.de', 'dayrep.com',
  'einrot.de', 'fleckens.hu', 'gustr.com', 'jourrapide.com', 'rhyta.com',
  'superrito.com', 'teleworm.us',
]);

// Any of these substrings appearing in the domain is a strong tell even if
// the exact domain isn't in the list above - disposable-mail services
// churn new lookalike domains constantly, this catches the naming pattern.
const DISPOSABLE_HINTS = ['temp-mail', 'tempmail', 'temp_mail', 'disposable', 'throwaway', '10minutemail', 'guerrillamail', 'trashmail', 'fakemail', 'fakeinbox', 'mailinator', 'yopmail'];

export function isDisposableEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase().trim();
  if (!domain) return false;
  if (DISPOSABLE_DOMAINS.has(domain)) return true;
  // Subdomain of a known provider (e.g. abc.mailinator.com)
  for (const known of DISPOSABLE_DOMAINS) {
    if (domain.endsWith(`.${known}`)) return true;
  }
  return DISPOSABLE_HINTS.some((hint) => domain.includes(hint));
}

// -----------------------------------------------------------------------
// Allow-listed email providers. Rather than trying to keep up with every
// new disposable-mail domain that appears, signup is restricted to a
// closed set of well-known, legitimate consumer mail providers - this is
// a stronger guarantee than any blocklist and is the primary defense
// against temp-mail signups. The disposable-domain blocklist above is
// kept as a defense-in-depth / clearer-error-message layer.
// -----------------------------------------------------------------------
export const ALLOWED_EMAIL_DOMAINS = new Set([
  // Gmail
  'gmail.com',
  // Outlook / Hotmail / Live (Microsoft)
  'outlook.com', 'hotmail.com', 'live.com',
  // Yahoo Mail
  'yahoo.com',
  // iCloud Mail (Apple)
  'icloud.com', 'me.com', 'mac.com',
  // Proton Mail
  'proton.me', 'protonmail.com',
  // Zoho Mail
  'zohomail.com',
  // GMX
  'gmx.com',
  // AOL Mail
  'aol.com',
  // Mail.com and its sibling domains (all operated by the same provider)
  'mail.com', 'email.com', 'usa.com', 'europe.com', 'consultant.com',
  'myself.com', 'iname.com', 'writeme.com', 'workmail.com', 'engineer.com',
]);

/** True if the email's domain is on the allow-list of legitimate,
 *  well-known consumer mail providers. This is the primary signup gate -
 *  it rejects disposable mail *and* any lesser-known/self-hosted domain
 *  in one shot, since only recognized providers are accepted. */
export function isAllowedEmailProvider(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase().trim();
  if (!domain) return false;
  return ALLOWED_EMAIL_DOMAINS.has(domain);
}

/** Human-readable list for error messages / UI hints. */
export const ALLOWED_EMAIL_PROVIDERS_LABEL =
  'Gmail, Outlook/Hotmail/Live, Yahoo, iCloud, Proton Mail, Zoho Mail, GMX, AOL, or Mail.com';

// A representative set of the names most commonly used for impersonation
// signups: history's most-searched scientists, classic and modern authors,
// and top-tier celebrities/public figures. Matched as a normalized
// full-name (case/whitespace-insensitive), not a substring, so it doesn't
// false-positive on someone who genuinely shares a first or last name.
const FAMOUS_NAMES = new Set(
  [
    // Scientists
    'albert einstein', 'isaac newton', 'nikola tesla', 'marie curie', 'charles darwin',
    'stephen hawking', 'galileo galilei', 'niels bohr', 'richard feynman', 'carl sagan',
    'alan turing', 'ada lovelace', 'rosalind franklin', 'james watson', 'francis crick',
    'louis pasteur', 'gregor mendel', 'werner heisenberg', 'max planck', 'erwin schrodinger',
    'michael faraday', 'james clerk maxwell', 'archimedes', 'aristotle', 'pythagoras',
    // Writers
    'william shakespeare', 'jane austen', 'charles dickens', 'mark twain', 'ernest hemingway',
    'george orwell', 'leo tolstoy', 'fyodor dostoevsky', 'franz kafka', 'virginia woolf',
    'j k rowling', 'jk rowling', 'stephen king', 'agatha christie', 'edgar allan poe',
    'oscar wilde', 'homer', 'dante alighieri', 'victor hugo', 'gabriel garcia marquez',
    'toni morrison', 'maya angelou', 'j r r tolkien', 'jrr tolkien', 'george rr martin',
    'george r r martin',
    // Historical / political figures
    'abraham lincoln', 'george washington', 'napoleon bonaparte', 'winston churchill',
    'mahatma gandhi', 'nelson mandela', 'martin luther king', 'julius caesar',
    'cleopatra', 'genghis khan', 'alexander the great', 'queen elizabeth', 'barack obama',
    // Celebrities / musicians / actors
    'elon musk', 'bill gates', 'steve jobs', 'mark zuckerberg', 'jeff bezos',
    'taylor swift', 'beyonce', 'rihanna', 'justin bieber', 'ariana grande',
    'michael jackson', 'elvis presley', 'the weeknd', 'billie eilish', 'drake',
    'kanye west', 'ye', 'lady gaga', 'adele', 'ed sheeran', 'dua lipa',
    'tom cruise', 'brad pitt', 'leonardo dicaprio', 'johnny depp', 'will smith',
    'dwayne johnson', 'the rock', 'robert downey jr', 'scarlett johansson',
    'angelina jolie', 'jennifer lawrence', 'tom hanks', 'morgan freeman',
    'keanu reeves', 'chris hemsworth', 'chris evans', 'ryan reynolds',
    'cristiano ronaldo', 'lionel messi', 'lebron james', 'michael jordan',
    'muhammad ali', 'serena williams', 'usain bolt', 'roger federer',
    'rafael nadal', 'novak djokovic', 'kylie jenner', 'kim kardashian',
    'selena gomez', 'zendaya', 'timothee chalamet', 'tom holland',
    'emma watson', 'natalie portman', 'meryl streep', 'oprah winfrey',
    'snoop dogg', 'eminem', 'jay z', 'rihanna fenty', 'shakira',
    'bruno mars', 'harry styles', 'olivia rodrigo', 'sabrina carpenter',
    'donald trump', 'joe biden', 'kamala harris', 'vladimir putin',
    'xi jinping', 'narendra modi', 'sam altman', 'satya nadella',
    'sundar pichai', 'tim cook', 'warren buffett', 'jack ma',
    // Bangladesh-relevant public figures (platform is Bangladesh-focused,
    // so impersonation of local celebrities/leaders is just as likely as
    // global ones)
    'sheikh hasina', 'sheikh mujibur rahman', 'khaleda zia', 'shakib al hasan',
    'tamim iqbal', 'mushfiqur rahim', 'mashrafe mortaza', 'kazi nazrul islam',
    'rabindranath tagore', 'humayun ahmed', 'zafar iqbal', 'a p j abdul kalam',
    'apj abdul kalam',
  ].map((n) => n.toLowerCase())
);

/** Standard Levenshtein edit distance - used to catch typo/lookalike
 *  impersonation ("Elonn Musk", "Barak Obama") that an exact-match set
 *  would miss, without being so loose it flags unrelated real names. */
function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = a[i - 1] === b[j - 1]
        ? prev[j - 1]
        : 1 + Math.min(prev[j - 1], prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[n];
}

/** Fuzzy impersonation check: is `normalized` a near-miss typo of a known
 *  public figure's name? Threshold scales with name length so short names
 *  (where a distance-1 typo would change too much) aren't over-matched. */
function findFuzzyFamousMatch(normalized: string): string | null {
  const maxDist = normalized.length >= 12 ? 2 : normalized.length >= 6 ? 1 : 0;
  if (maxDist === 0) return null;
  for (const famous of FAMOUS_NAMES) {
    if (Math.abs(famous.length - normalized.length) > maxDist) continue;
    if (levenshtein(normalized, famous) <= maxDist) return famous;
  }
  return null;
}

// Common keyboard-row runs, checked as substrings against the *unspaced*
// name - catches "asdf ghjk" / "qwerty zxcvb" style garbage that the
// vowel-ratio heuristic alone can miss (these have real vowels/consonant
// mixes in places, so they don't always trip the gibberish ratio check).
const KEYBOARD_RUNS = ['qwert', 'werty', 'ertyu', 'asdfg', 'sdfgh', 'zxcvb', 'xcvbn', 'qazwsx', 'poiuy', 'lkjhg', 'mnbvc'];

function hasKeyboardRun(word: string): boolean {
  const w = word.toLowerCase();
  return KEYBOARD_RUNS.some((run) => w.includes(run));
}

function normalizeName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^a-z\s]/g, '');
}

/** Ratio of vowels to letters - real names/words very rarely fall near
 *  zero (no vowels at all in a run of letters) or run of 5+ consonants,
 *  which is the classic keyboard-mash pattern ("hhsss", "qwrtzx"). */
function looksLikeGibberish(word: string): boolean {
  const letters = word.replace(/[^a-z]/gi, '');
  if (letters.length < 3) return false;
  if (/([a-z])\1{2,}/i.test(letters)) return true; // aaa, sss, 3+ repeat run
  if (/[^aeiou]{5,}/i.test(letters)) return true; // 5+ consonants in a row
  if (!/[aeiou]/i.test(letters) && letters.length >= 4) return true; // no vowel at all
  const vowels = (letters.match(/[aeiou]/gi) || []).length;
  const ratio = vowels / letters.length;
  if (letters.length >= 5 && (ratio < 0.15 || ratio > 0.85)) return true;
  return false;
}

export interface NameCheckResult {
  suspicious: boolean;
  reason: 'gibberish' | 'impersonation' | null;
  /** For 'impersonation': the matched public figure name (useful for logs/AI fallback). */
  matched?: string;
  /** True if this was a fuzzy/typo match rather than an exact one - lower confidence. */
  fuzzy?: boolean;
  /** Rough confidence 0-1, used to decide whether the AI fallback should be consulted. */
  confidence: number;
}

/** Flags a display name that's either keyboard-mash garbage ("hhsss aaakk")
 *  or an impersonation (exact or near-typo) of a well-known public figure.
 *  Doesn't flag ordinary names that happen to share a word with someone
 *  famous - the impersonation check requires the *whole* name to match. */
export function checkSuspiciousName(displayName: string): NameCheckResult {
  const normalized = normalizeName(displayName);
  if (!normalized) return { suspicious: false, reason: null, confidence: 0 };

  if (FAMOUS_NAMES.has(normalized)) {
    return { suspicious: true, reason: 'impersonation', matched: normalized, confidence: 1 };
  }

  const withoutSpaces = normalized.replace(/\s+/g, '');
  const fuzzyMatch = findFuzzyFamousMatch(normalized);
  if (fuzzyMatch) {
    return { suspicious: true, reason: 'impersonation', matched: fuzzyMatch, fuzzy: true, confidence: 0.7 };
  }

  const words = normalized.split(' ').filter(Boolean);
  if (words.length === 0) return { suspicious: false, reason: null, confidence: 0 };

  if (hasKeyboardRun(withoutSpaces)) {
    return { suspicious: true, reason: 'gibberish', confidence: 0.9 };
  }

  const gibberishWords = words.filter(looksLikeGibberish).length;
  // Flag if any single word is gibberish for a one-word name, or if at
  // least half the words are for a multi-word name (so "Jean Aakk" - one
  // real word, one mashed - still gets caught).
  if (words.length === 1 ? gibberishWords >= 1 : gibberishWords / words.length >= 0.5) {
    return { suspicious: true, reason: 'gibberish', confidence: 0.85 };
  }

  return { suspicious: false, reason: null, confidence: 0 };
}
