import crypto from 'crypto';
import bcryptjs from 'bcryptjs';
import { query, queryOne } from './db';

// -----------------------------------------------------------------------
// OneCircle signup email verification - same two-credential shape as
// lib/passwordResets.ts (6-digit code shown in the email, bcrypt-hashed;
// opaque link token in the "Verify email" button, sha256-hashed).
// -----------------------------------------------------------------------

export const CODE_TTL_MINUTES = 30;
export const MAX_CODE_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;
export const MAX_REQUESTS_PER_HOUR = 5;

export interface EmailVerificationRow {
  id: string;
  user_id: number;
  code_hash: string;
  link_token_hash: string;
  failed_attempts: number;
  locked_until: string | null;
  used_at: string | null;
  expires_at: string;
  ip_address: string | null;
  created_at: string;
}

function generateId(): string {
  return crypto.randomBytes(16).toString('hex');
}

function generateCode(): string {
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

export async function recentRequestCount(userId: number): Promise<number> {
  const row = await queryOne(
    `SELECT COUNT(*) as cnt FROM email_verifications
     WHERE user_id = ? AND created_at > (NOW() - INTERVAL 1 HOUR)`,
    [userId]
  );
  return row ? Number((row as any).cnt) : 0;
}

export async function createEmailVerification(
  userId: number,
  ipAddress: string | null
): Promise<{ id: string; code: string; linkToken: string }> {
  const id = generateId();
  const code = generateCode();
  const linkToken = generateLinkToken();

  const codeHash = await bcryptjs.hash(code, 10);
  const linkTokenHash = sha256(linkToken);

  await query(
    `INSERT INTO email_verifications
       (id, user_id, code_hash, link_token_hash, expires_at, ip_address)
     VALUES (?, ?, ?, ?, NOW() + INTERVAL ? MINUTE, ?)`,
    [id, userId, codeHash, linkTokenHash, CODE_TTL_MINUTES, ipAddress]
  );

  return { id, code, linkToken };
}

export async function getVerificationById(id: string): Promise<EmailVerificationRow | null> {
  return queryOne(`SELECT * FROM email_verifications WHERE id = ?`, [id]);
}

// Typing the 6-digit code by hand (as opposed to clicking the emailed link)
// never puts an `rid` in the URL, so the client has no verification-row id
// to submit alongside the code. Fall back to whichever still-open row is
// newest for this user - there's normally exactly one, and a resend simply
// makes an older one lose this "latest" race, which is the right behavior.
export async function getLatestOpenVerification(userId: number): Promise<EmailVerificationRow | null> {
  return queryOne(
    `SELECT * FROM email_verifications
     WHERE user_id = ? AND used_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [userId]
  );
}

type CheckResult =
  | { ok: true; row: EmailVerificationRow }
  | { ok: false; reason: 'not_found' | 'expired' | 'used' | 'locked' };

function baseChecks(row: EmailVerificationRow | null): CheckResult {
  if (!row) return { ok: false, reason: 'not_found' };
  if (row.used_at) return { ok: false, reason: 'used' };
  if (new Date(row.expires_at).getTime() < Date.now()) return { ok: false, reason: 'expired' };
  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    return { ok: false, reason: 'locked' };
  }
  return { ok: true, row };
}

async function markVerified(id: string, userId: number) {
  await query(`UPDATE email_verifications SET used_at = NOW() WHERE id = ?`, [id]);
  await query(`UPDATE users SET email_verified_at = NOW() WHERE id = ?`, [userId]);
  // Burn any other still-open verification requests for this account.
  await query(
    `UPDATE email_verifications SET used_at = NOW()
     WHERE user_id = ? AND id != ? AND used_at IS NULL`,
    [userId, id]
  );
}

async function compareCodeAndMark(
  row: EmailVerificationRow,
  code: string
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const matches = await bcryptjs.compare(code, row.code_hash);
  if (!matches) {
    const attempts = row.failed_attempts + 1;
    const shouldLock = attempts >= MAX_CODE_ATTEMPTS;
    await query(
      `UPDATE email_verifications
       SET failed_attempts = ?, locked_until = ${shouldLock ? 'NOW() + INTERVAL ? MINUTE' : 'locked_until'}
       WHERE id = ?`,
      shouldLock ? [attempts, LOCKOUT_MINUTES, row.id] : [attempts, row.id]
    );
    return { ok: false, reason: shouldLock ? 'locked' : 'invalid_code' };
  }

  await markVerified(row.id, row.user_id);
  return { ok: true };
}

export async function verifyByCode(
  id: string,
  userId: number,
  code: string
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const row = await getVerificationById(id);
  const check = baseChecks(row);
  if (!check.ok) return { ok: false, reason: check.reason };
  if (check.row.user_id !== userId) return { ok: false, reason: 'not_found' };

  return compareCodeAndMark(check.row, code);
}

// Used when the client has no `rid` (typed the code by hand instead of
// clicking the emailed link) - resolves the row from the logged-in user
// instead of requiring the client to already know its id.
export async function verifyLatestCodeForUser(
  userId: number,
  code: string
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const row = await getLatestOpenVerification(userId);
  const check = baseChecks(row);
  if (!check.ok) return { ok: false, reason: check.reason };

  return compareCodeAndMark(check.row, code);
}

export async function verifyByLinkToken(
  id: string,
  token: string
): Promise<{ ok: true; userId: number } | { ok: false; reason: string }> {
  const row = await getVerificationById(id);
  const check = baseChecks(row);
  if (!check.ok) return { ok: false, reason: check.reason };

  const candidateHash = sha256(token);
  if (!timingSafeEqualHex(candidateHash, check.row.link_token_hash)) {
    const attempts = check.row.failed_attempts + 1;
    const shouldLock = attempts >= MAX_CODE_ATTEMPTS;
    await query(
      `UPDATE email_verifications
       SET failed_attempts = ?, locked_until = ${shouldLock ? 'NOW() + INTERVAL ? MINUTE' : 'locked_until'}
       WHERE id = ?`,
      shouldLock ? [attempts, LOCKOUT_MINUTES, id] : [attempts, id]
    );
    return { ok: false, reason: shouldLock ? 'locked' : 'invalid_token' };
  }

  await markVerified(id, check.row.user_id);
  return { ok: true, userId: check.row.user_id };
}