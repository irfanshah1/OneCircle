import { query, queryOne } from './db';

export interface SessionRow {
  id: number;
  user_id: number;
  device_secret_hash: string;
  user_agent: string | null;
  ip_address: string | null;
  created_at: string;
  last_seen_at: string;
  revoked_at: string | null;
}

// Records a new device the first time someone completes a login (both the
// plain-password path and the 2FA-verified path funnel through here so
// neither one can accidentally skip creating a row).
export async function createSession(
  userId: number,
  deviceSecretHash: string,
  userAgent: string | null,
  ipAddress: string | null
) {
  await query(
    `INSERT INTO user_sessions (user_id, device_secret_hash, user_agent, ip_address, created_at, last_seen_at)
     VALUES (?, ?, ?, ?, NOW(), NOW())`,
    [userId, deviceSecretHash, userAgent, ipAddress]
  );
}

// Called from the heartbeat endpoint so "last active" on the sessions list
// reflects real usage, not just the moment of login.
export async function touchSession(userId: number, deviceSecretHash: string) {
  await query(
    `UPDATE user_sessions SET last_seen_at = NOW()
     WHERE user_id = ? AND device_secret_hash = ? AND revoked_at IS NULL`,
    [userId, deviceSecretHash]
  );
}

export async function listSessions(userId: number): Promise<SessionRow[]> {
  return (await query(
    `SELECT id, user_id, device_secret_hash, user_agent, ip_address, created_at, last_seen_at, revoked_at
     FROM user_sessions WHERE user_id = ? ORDER BY last_seen_at DESC`,
    [userId]
  )) as SessionRow[];
}

export async function getSession(userId: number, sessionId: number): Promise<SessionRow | null> {
  return queryOne(`SELECT * FROM user_sessions WHERE id = ? AND user_id = ?`, [sessionId, userId]);
}

// "Log out" a single device — mirrors Facebook's "Where you're logged in"
// per-row logout. If it's the caller's own current device, the route
// handler also clears their cookies so this tab ends the session too.
export async function revokeSession(userId: number, sessionId: number) {
  await query(
    `UPDATE user_sessions SET revoked_at = NOW() WHERE id = ? AND user_id = ? AND revoked_at IS NULL`,
    [sessionId, userId]
  );
}

export async function revokeSessionByDsh(userId: number, deviceSecretHash: string) {
  await query(
    `UPDATE user_sessions SET revoked_at = NOW()
     WHERE user_id = ? AND device_secret_hash = ? AND revoked_at IS NULL`,
    [userId, deviceSecretHash]
  );
}

// "Log out of all other sessions" — keeps the device the request came
// from active, revokes every other still-active device.
export async function revokeOtherSessions(userId: number, currentDeviceSecretHash: string) {
  await query(
    `UPDATE user_sessions SET revoked_at = NOW()
     WHERE user_id = ? AND device_secret_hash != ? AND revoked_at IS NULL`,
    [userId, currentDeviceSecretHash]
  );
}

// Best-effort, dependency-free UA parsing — good enough for a friendly
// "Chrome on Windows" / "Safari on iPhone" label without pulling in a full
// user-agent parsing library.
export function describeDevice(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';

  let browser = 'A browser';
  if (/edg\//i.test(userAgent)) browser = 'Edge';
  else if (/chrome\//i.test(userAgent) && !/chromium/i.test(userAgent)) browser = 'Chrome';
  else if (/crios\//i.test(userAgent)) browser = 'Chrome';
  else if (/fxios\//i.test(userAgent) || /firefox\//i.test(userAgent)) browser = 'Firefox';
  else if (/safari\//i.test(userAgent) && !/chrome\//i.test(userAgent)) browser = 'Safari';

  let os = 'an unknown device';
  if (/iphone/i.test(userAgent)) os = 'iPhone';
  else if (/ipad/i.test(userAgent)) os = 'iPad';
  else if (/android/i.test(userAgent)) os = 'Android';
  else if (/windows/i.test(userAgent)) os = 'Windows';
  else if (/mac os x/i.test(userAgent)) os = 'Mac';
  else if (/linux/i.test(userAgent)) os = 'Linux';

  return `${browser} on ${os}`;
}
