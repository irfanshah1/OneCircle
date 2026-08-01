import { authenticator } from 'otplib';
import crypto from 'crypto';
import bcryptjs from 'bcryptjs';

const ISSUER = 'OneCircle';

export function generateSecret(): string {
  return authenticator.generateSecret();
}

export function otpauthUrl(email: string, secret: string): string {
  return authenticator.keyuri(email, ISSUER, secret);
}

export function verifyTotp(secret: string, code: string): boolean {
  try {
    return authenticator.check(code.replace(/\s+/g, ''), secret);
  } catch {
    return false;
  }
}

// 10 single-use recovery codes (xxxx-xxxx), for when the person loses
// access to their authenticator app. Only the bcrypt hashes are ever
// persisted — the plaintext codes are shown to the user exactly once,
// right after they enable 2FA.
export async function generateBackupCodes(count = 10): Promise<{ plain: string[]; hashed: string[] }> {
  const plain: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase(); // 10 hex chars
    plain.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`);
  }
  const hashed = await Promise.all(plain.map((code) => bcryptjs.hash(code, 10)));
  return { plain, hashed };
}

// Checks `code` against the stored hashed list and, if it matches, returns
// the remaining hashes with that one removed (each backup code works once).
export async function consumeBackupCode(
  hashedCodesJson: string | null,
  code: string
): Promise<{ ok: boolean; remaining: string[] }> {
  if (!hashedCodesJson) return { ok: false, remaining: [] };
  let hashes: string[] = [];
  try {
    hashes = JSON.parse(hashedCodesJson);
  } catch {
    return { ok: false, remaining: [] };
  }

  const normalized = code.trim().toUpperCase();
  for (let i = 0; i < hashes.length; i++) {
    if (await bcryptjs.compare(normalized, hashes[i])) {
      const remaining = [...hashes.slice(0, i), ...hashes.slice(i + 1)];
      return { ok: true, remaining };
    }
  }
  return { ok: false, remaining: hashes };
}
