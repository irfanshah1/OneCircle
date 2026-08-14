/**
 * Password policy used by both the signup form (live strength meter /
 * client-side hints) and the register API route (authoritative check -
 * never trust the client). Keep this module framework-free (no 'use
 * client', no Node-only APIs) so it can be imported from either side.
 */

export interface PasswordCheck {
  id: string;
  label: string;
  pass: boolean;
}

export interface PasswordStrengthResult {
  valid: boolean;
  /** First failing requirement's message, for a single-line form error. */
  error: string | null;
  checks: PasswordCheck[];
  /** 0-4, for a strength meter bar. */
  score: number;
  label: 'Very weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
}

const SPECIAL_CHARS = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/;

// Top of every "most common passwords" breach list, year after year -
// blocking these catches the laziest attempts even when they technically
// satisfy the character-class rules below (e.g. "Password1!").
const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', 'passw0rd', 'p@ssword', 'p@ssw0rd',
  '12345678', '123456789', '1234567890', 'qwertyuiop', 'qwerty123',
  'letmein', 'letmein123', 'welcome', 'welcome123', 'admin123',
  'iloveyou', 'monkey123', 'dragon123', 'football', 'baseball',
  'sunshine', 'princess', 'trustno1', 'abc123456', 'abcd1234',
  '11111111', '00000000', 'changeme', 'default1',
]);

function hasSequentialRun(lower: string, len = 4): boolean {
  const seqs = ['abcdefghijklmnopqrstuvwxyz', '0123456789', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  for (const seq of seqs) {
    for (let i = 0; i <= seq.length - len; i++) {
      const chunk = seq.slice(i, i + len);
      if (lower.includes(chunk) || lower.includes([...chunk].reverse().join(''))) return true;
    }
  }
  return false;
}

function hasRepeatedRun(s: string, len = 4): boolean {
  for (let i = 0; i <= s.length - len; i++) {
    if (new Set(s.slice(i, i + len)).size === 1) return true;
  }
  return false;
}

/**
 * Checks a password against the "hard" guideline: length + all four
 * character classes + not a known-weak password + doesn't just embed the
 * account's own username/email. Returns every individual check (for a
 * live checklist UI) plus a single `error` for a simple inline message.
 */
export function checkPasswordStrength(
  password: string,
  context: { username?: string; email?: string } = {}
): PasswordStrengthResult {
  const pw = password || '';
  const lower = pw.toLowerCase();

  const checks: PasswordCheck[] = [
    { id: 'length', label: 'At least 8 characters (12+ recommended)', pass: pw.length >= 8 },
    { id: 'upper', label: 'An uppercase letter (A-Z)', pass: /[A-Z]/.test(pw) },
    { id: 'lower', label: 'A lowercase letter (a-z)', pass: /[a-z]/.test(pw) },
    { id: 'number', label: 'A number (0-9)', pass: /[0-9]/.test(pw) },
    { id: 'special', label: 'A special character (!@#$%…)', pass: SPECIAL_CHARS.test(pw) },
    {
      id: 'notCommon',
      label: 'Not a commonly used password',
      pass: pw.length > 0 && !COMMON_PASSWORDS.has(lower) && !hasSequentialRun(lower) && !hasRepeatedRun(lower),
    },
    {
      id: 'notPersonal',
      label: "Doesn't contain your username or email",
      pass: (() => {
        if (pw.length === 0) return false;
        const localPart = context.email?.split('@')[0]?.toLowerCase();
        const uname = context.username?.toLowerCase();
        if (uname && uname.length >= 3 && lower.includes(uname)) return false;
        if (localPart && localPart.length >= 3 && lower.includes(localPart)) return false;
        return true;
      })(),
    },
  ];

  const passedCount = checks.filter((c) => c.pass).length;
  const valid = checks.every((c) => c.pass);
  const firstFailure = checks.find((c) => !c.pass);

  const score = Math.max(0, Math.min(4, passedCount - 3)); // 7 checks -> 0..4
  const labels: PasswordStrengthResult['label'][] = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];

  return {
    valid,
    error: firstFailure ? `Password needs: ${firstFailure.label.toLowerCase()}` : null,
    checks,
    score,
    label: labels[score],
  };
}
