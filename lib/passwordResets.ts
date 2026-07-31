import crypto from 'crypto';
import bcryptjs from 'bcryptjs';
import { query, queryOne } from './db';

// -----------------------------------------------------------------------
// OneCircle forgot-password flow
//
// Two credentials are issued per request, both stored only as hashes
// (see migration-password-resets.sql):
//   - a 6-digit `code` shown in the email, hashed with bcrypt
//   - an opaque `linkToken` embedded in the "Change password" button href,
//     hashed with sha256 (same idea as oc_device in lib/auth.ts - a long
//     random secret is safe to hash cheaply, a short human-typed code
//     needs bcrypt's deliberate slowness so it can't be brute-forced
//     offline if the hash ever leaked)
//
// Either one, once verified, unlocks the "set a new password" step. Both
// point at the same row so using one invalidates the other.
// -----------------------------------------------------------------------

export const CODE_TTL_MINUTES = 15;
export const MAX_CODE_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;
export const MAX_REQUESTS_PER_HOUR = 3;

export interface PasswordResetRow {
  id: string;
  user_id: number;
  code_hash: string;
  link_token_hash: string;
  failed_attempts: number;
  locked_until: string | null;
  verified_at: string | null;
  used_at: string | null;
  expires_at: string;
  ip_address: string | null;
  created_at: string;
}

function generateId(): string {
  return crypto.randomBytes(16).toString('hex'); // 32 hex chars, matches CHAR(32)
}

function generateCode(): string {
  // 6-digit, zero-padded, avoids using Math.random (not CSPRNG)
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

function generateLinkToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// How many reset requests this user has made in the last hour, so a script
// can't spam someone's inbox or hammer bcrypt-hashing on our server.
export async function recentRequestCount(userId: number): Promise<number> {
  const row = await queryOne(
    `SELECT COUNT(*) as cnt FROM password_resets
     WHERE user_id = ? AND created_at > (NOW() - INTERVAL 1 HOUR)`,
    [userId]
  );
  return row ? Number((row as any).cnt) : 0;
}

// Creates a fresh reset row and returns the PLAINTEXT code/token - these
// exist only in memory long enough to build the email, then are gone.
export async function createPasswordReset(
  userId: number,
  ipAddress: string | null
): Promise<{ id: string; code: string; linkToken: string }> {
  const id = generateId();
  const code = generateCode();
  const linkToken = generateLinkToken();

  const codeHash = await bcryptjs.hash(code, 10);
  const linkTokenHash = sha256(linkToken);

  await query(
    `INSERT INTO password_resets
       (id, user_id, code_hash, link_token_hash, expires_at, ip_address)
     VALUES (?, ?, ?, ?, NOW() + INTERVAL ? MINUTE, ?)`,
    [id, userId, codeHash, linkTokenHash, CODE_TTL_MINUTES, ipAddress]
  );

  return { id, code, linkToken };
}

export async function getResetById(id: string): Promise<PasswordResetRow | null> {
  return queryOne(`SELECT * FROM password_resets WHERE id = ?`, [id]);
}

type CheckResult =
  | { ok: true; reset: PasswordResetRow }
  | { ok: false; reason: 'not_found' | 'expired' | 'used' | 'locked' };

function baseChecks(reset: PasswordResetRow | null): CheckResult {
  if (!reset) return { ok: false, reason: 'not_found' };
  if (reset.used_at) return { ok: false, reason: 'used' };
  if (new Date(reset.expires_at).getTime() < Date.now()) return { ok: false, reason: 'expired' };
  if (reset.locked_until && new Date(reset.locked_until).getTime() > Date.now()) {
    return { ok: false, reason: 'locked' };
  }
  return { ok: true, reset };
}

// Verifies the 6-digit code, with attempt counting + temporary lockout so
// it can't be brute-forced (1,000,000 possibilities, 15min window - a
// 5-attempt lockout closes that off completely).
export async function verifyCode(
  id: string,
  code: string
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const reset = await getResetById(id);
  const check = baseChecks(reset);
  if (!check.ok) return { ok: false, reason: check.reason };

  const matches = await bcryptjs.compare(code, check.reset.code_hash);

  if (!matches) {
    const attempts = check.reset.failed_attempts + 1;
    const shouldLock = attempts >= MAX_CODE_ATTEMPTS;
    await query(
      `UPDATE password_resets
       SET failed_attempts = ?, locked_until = ${shouldLock ? 'NOW() + INTERVAL ? MINUTE' : 'locked_until'}
       WHERE id = ?`,
      shouldLock ? [attempts, LOCKOUT_MINUTES, id] : [attempts, id]
    );
    return { ok: false, reason: shouldLock ? 'locked' : 'invalid_code' };
  }

  await query(
    `UPDATE password_resets SET verified_at = NOW(), failed_attempts = 0 WHERE id = ?`,
    [id]
  );
  return { ok: true };
}

// Verifies the opaque link token from the "Change password" email button.
// sha256 + timingSafeEqual (not bcrypt) is fine here - the token is 256
// bits of CSPRNG output, not a guessable human code, so there's nothing
// for bcrypt's slowness to defend against; a fast constant-time compare
// is the correct tool.
export async function verifyLinkToken(
  id: string,
  token: string
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const reset = await getResetById(id);
  const check = baseChecks(reset);
  if (!check.ok) return { ok: false, reason: check.reason };

  const candidateHash = sha256(token);
  if (!timingSafeEqualHex(candidateHash, check.reset.link_token_hash)) {
    const attempts = check.reset.failed_attempts + 1;
    const shouldLock = attempts >= MAX_CODE_ATTEMPTS;
    await query(
      `UPDATE password_resets
       SET failed_attempts = ?, locked_until = ${shouldLock ? 'NOW() + INTERVAL ? MINUTE' : 'locked_until'}
       WHERE id = ?`,
      shouldLock ? [attempts, LOCKOUT_MINUTES, id] : [attempts, id]
    );
    return { ok: false, reason: shouldLock ? 'locked' : 'invalid_token' };
  }

  await query(
    `UPDATE password_resets SET verified_at = NOW(), failed_attempts = 0 WHERE id = ?`,
    [id]
  );
  return { ok: true };
}

// Final step: only allowed once verified_at is set (via code OR link) and
// the row hasn't already been spent. Also burns every other still-open
// reset request for this user, so an old, forgotten email link can't be
// used to hijack the account later.
export async function consumeAndSetPassword(
  id: string,
  userId: number,
  newPasswordHash: string
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const reset = await getResetById(id);
  const check = baseChecks(reset);
  if (!check.ok) return { ok: false, reason: check.reason };
  if (check.reset.user_id !== userId) return { ok: false, reason: 'not_found' };
  if (!check.reset.verified_at) return { ok: false, reason: 'not_verified' };

  await query(`UPDATE users SET password_hash = ? WHERE id = ?`, [newPasswordHash, userId]);
  await query(`UPDATE password_resets SET used_at = NOW() WHERE id = ?`, [id]);
  // Invalidate any other still-live requests for this account.
  await query(
    `UPDATE password_resets SET used_at = NOW()
     WHERE user_id = ? AND id != ? AND used_at IS NULL`,
    [userId, id]
  );

  return { ok: true };
}
