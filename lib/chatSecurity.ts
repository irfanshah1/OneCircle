import bcryptjs from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from './db';
import { verifyToken, extractTokenFromHeader, DecodedToken } from './auth';

// -----------------------------------------------------------------------
// OneChat lock: a single 6-digit PIN per user (like Messenger's App Lock),
// gating access to messages. A device, once verified, stays trusted
// indefinitely - like Facebook's own session cookies - until the person
// logs out (which revokes trust for that device) or clears their
// browser's storage/cookies (which throws away the device id itself, so
// it simply won't match anything server-side anymore). This is
// independent of the normal JWT login - it only protects the messages
// surface.
// -----------------------------------------------------------------------

const TRUST_WINDOW_MS = 100 * 365 * 24 * 60 * 60 * 1000; // effectively forever
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  const real = request.headers.get('x-real-ip');
  if (real) return real.trim();
  return '0.0.0.0';
}

export function getDeviceId(request: NextRequest): string | null {
  const id = request.headers.get('x-device-id');
  if (!id || id.length < 8 || id.length > 64) return null;
  return id;
}

export async function hasChatPin(userId: number): Promise<boolean> {
  const row = await queryOne('SELECT user_id FROM user_chat_pins WHERE user_id = ?', [userId]);
  return !!row;
}

export async function isDeviceTrusted(
  userId: number,
  deviceId: string | null,
  ip: string
): Promise<boolean> {
  if (!deviceId) return false;
  // Trust is keyed on (user, device) only - the request IP is recorded for
  // reference but not required to match, since it legitimately changes
  // request-to-request behind Vercel's edge network and on mobile data.
  const row = await queryOne(
    `SELECT id FROM trusted_chat_devices
     WHERE user_id = ? AND device_id = ? AND trusted_until > NOW()`,
    [userId, deviceId]
  );
  return !!row;
}

export async function trustDevice(
  userId: number,
  deviceId: string,
  ip: string,
  userAgent: string | null
): Promise<void> {
  const trustedUntil = new Date(Date.now() + TRUST_WINDOW_MS);
  await query(
    `INSERT INTO trusted_chat_devices (user_id, device_id, ip_address, user_agent, trusted_until, last_verified_at)
     VALUES (?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE trusted_until = VALUES(trusted_until), last_verified_at = NOW(),
       ip_address = VALUES(ip_address), user_agent = VALUES(user_agent)`,
    [userId, deviceId, ip, userAgent?.slice(0, 255) || null, trustedUntil]
  );
}

/** Called on logout: this device must not stay trusted for the account
 *  once the person has signed out of it, so the next login (here or by
 *  anyone else on this browser) requires the PIN again. */
export async function revokeDeviceTrust(userId: number, deviceId: string): Promise<void> {
  await query('DELETE FROM trusted_chat_devices WHERE user_id = ? AND device_id = ?', [userId, deviceId]);
}

export async function setChatPin(userId: number, pin: string): Promise<void> {
  const hash = await bcryptjs.hash(pin, 10);
  await query(
    `INSERT INTO user_chat_pins (user_id, pin_hash) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE pin_hash = VALUES(pin_hash), failed_attempts = 0, locked_until = NULL`,
    [userId, hash]
  );
}

export interface PinCheckResult {
  ok: boolean;
  error?: string;
  lockedUntil?: string | null;
}

export async function verifyChatPin(userId: number, pin: string): Promise<PinCheckResult> {
  const row = await queryOne(
    'SELECT pin_hash, failed_attempts, locked_until FROM user_chat_pins WHERE user_id = ?',
    [userId]
  );
  if (!row) return { ok: false, error: 'No PIN has been set up yet' };

  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    return { ok: false, error: 'Too many attempts. Try again later.', lockedUntil: row.locked_until };
  }

  const valid = await bcryptjs.compare(pin, row.pin_hash);
  if (!valid) {
    const attempts = (row.failed_attempts || 0) + 1;
    const lock = attempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MS) : null;
    await query('UPDATE user_chat_pins SET failed_attempts = ?, locked_until = ? WHERE user_id = ?', [
      lock ? 0 : attempts,
      lock,
      userId,
    ]);
    return lock
      ? { ok: false, error: 'Too many attempts. Try again in 15 minutes.', lockedUntil: lock.toISOString() }
      : { ok: false, error: `Incorrect PIN (${MAX_ATTEMPTS - attempts} attempts left)` };
  }

  await query('UPDATE user_chat_pins SET failed_attempts = 0, locked_until = NULL WHERE user_id = ?', [userId]);
  return { ok: true };
}

// -----------------------------------------------------------------------
// Shared guard for every /api/conversations* and /api/messages* route:
// checks the normal JWT, then (if a PIN has been set up) requires this
// device/IP to be trusted. Returns the decoded token on success, or a
// ready-to-return NextResponse on failure - callers just do:
//
//   const auth = await requireChatAccess(request);
//   if (auth instanceof NextResponse) return auth;
//   const decoded = auth;
// -----------------------------------------------------------------------
export async function requireChatAccess(
  request: NextRequest
): Promise<DecodedToken | NextResponse> {
  const token = extractTokenFromHeader(request.headers.get('authorization') || '');
  const decoded = token ? verifyToken(token) : null;
  if (!decoded) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const pinIsSet = await hasChatPin(decoded.id);
  if (!pinIsSet) return decoded; // no PIN configured yet - nothing to gate on

  const deviceId = getDeviceId(request);
  const ip = getClientIp(request);
  const trusted = await isDeviceTrusted(decoded.id, deviceId, ip);
  if (!trusted) {
    return NextResponse.json({ error: 'PIN verification required', code: 'PIN_REQUIRED' }, { status: 428 });
  }

  return decoded;
}