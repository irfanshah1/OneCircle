import jwt from 'jsonwebtoken';
import bcryptjs from 'bcryptjs';
import crypto from 'crypto';
import type { NextResponse } from 'next/server';
import { query, queryOne } from './db';

const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-change-me';

// The session token itself now lives only in an httpOnly cookie - never in
// localStorage, never in a JSON response body - so client-side JS (and by
// extension, an XSS payload) can't read it at all, the same way Facebook's
// real `xs` cookie works. middleware.ts reads this cookie on every request
// and re-exposes it to route handlers as a normal Authorization header, so
// nothing below this file needs to change.
export const SESSION_COOKIE = 'oc_session';
// Facebook-style persistent login: a session survives closing the browser
// and lasts until the person actually logs out (or the browser's own
// cookie storage is cleared). 400 days is the practical ceiling here -
// Chrome silently caps any cookie's Max-Age at 400 days and clamps longer
// values down to it, so setting something like "10 years" wouldn't do
// anything a browser actually honors; 400 days is effectively "forever,
// re-upped on every fresh login" for a person who's still using the app.
const SESSION_MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // ~400 days, matches the JWT's own expiry

// Device binding: `oc_session` alone must NOT be enough to log in from a
// different browser (that's exactly what copying the cookie into a fresh
// browser tests). A JWT's payload is only base64-encoded, not encrypted -
// anyone holding the token can read every claim in it - so we can't just
// stash a device secret as a plain claim; whoever steals the cookie would
// read it out and forge the matching cookie too.
//
// So instead: at login we mint a random `deviceSecret`, put it in ITS OWN
// separate httpOnly cookie (oc_device), and embed only its SHA-256 HASH
// (`dsh`) in the JWT. middleware.ts re-hashes whatever `oc_device` cookie
// came in and checks it against `dsh` before it'll treat the request as
// authenticated. Stealing `oc_session` alone gives an attacker the hash,
// not the secret that hashes to it - so a copy-paste into a fresh browser
// (which has no matching oc_device cookie) now fails, forcing a real
// login instead - the same outcome as Facebook's "new device" challenge.
export const DEVICE_COOKIE = 'oc_device';

export function generateDeviceSecret(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashDeviceSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export function setDeviceCookie(response: NextResponse, deviceSecret: string) {
  response.cookies.set(DEVICE_COOKIE, deviceSecret, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearDeviceCookie(response: NextResponse) {
  response.cookies.set(DEVICE_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export interface DecodedToken {
  id: number;
  email: string;
  username: string;
  dsh: string;
  // Snapshotted at login/register time so middleware (Edge runtime, no DB
  // access) can gate routes on role/verification without a query. Both go
  // stale if changed mid-session - anywhere that changes them (email
  // verification, an admin promoting/demoting a role) re-issues a fresh
  // token via completeLogin-style cookie replacement instead of relying on
  // the old one to update itself.
  role: 'user' | 'moderator' | 'admin';
  ev: boolean;
  iat: number;
  exp: number;
}

export async function hashPassword(password: string): Promise<string> {
  return bcryptjs.hash(password, 10);
}

export async function comparePassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcryptjs.compare(password, hash);
}

export function generateToken(
  userId: number,
  email: string,
  username: string,
  deviceSecretHash: string,
  role: 'user' | 'moderator' | 'admin' = 'user',
  emailVerified: boolean = false
): string {
  return jwt.sign(
    { id: userId, email, username, dsh: deviceSecretHash, role, ev: emailVerified },
    JWT_SECRET,
    { expiresIn: '400d' }
  );
}

export function verifyToken(token: string): DecodedToken | null {
  try {
    return jwt.verify(token, JWT_SECRET) as DecodedToken;
  } catch {
    return null;
  }
}

// Public-safe user shape used across the app (feed, headers, profile cards)
export async function getUserById(userId: number) {
  return queryOne(
    `SELECT id, username, display_name, email, bio, avatar_url, cover_url,
            is_verified, is_private, role, created_at
     FROM users WHERE id = ?`,
    [userId]
  );
}

// Old site allowed logging in with either username or email in one field.
export async function getUserByIdentifier(identifier: string) {
  return queryOne(
    `SELECT id, username, display_name, email, password_hash, status,
            avatar_url, avatar_position_x, avatar_position_y, bio, is_verified,
            two_factor_enabled, role, email_verified_at
     FROM users WHERE email = ? OR username = ?`,
    [identifier, identifier]
  );
}

export async function getUserByEmailOrUsername(email: string, username: string) {
  return queryOne(
    `SELECT id FROM users WHERE email = ? OR username = ?`,
    [email, username]
  );
}

export async function createUser(userData: {
  username: string;
  displayName: string;
  email: string;
  password: string;
}) {
  const passwordHash = await hashPassword(userData.password);
  const result = await query(
    `INSERT INTO users (username, email, password_hash, display_name, status)
     VALUES (?, ?, ?, ?, 'active')`,
    [userData.username, userData.email, passwordHash, userData.displayName]
  );
  return (result as any).insertId;
}

export async function updateUser(userId: number, updates: Record<string, any>) {
  const fields = Object.keys(updates)
    .map((key) => `${key} = ?`)
    .join(', ');
  const values = Object.values(updates);

  await query(`UPDATE users SET ${fields} WHERE id = ?`, [...values, userId]);
}

export function extractTokenFromHeader(authHeader: string): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.substring(7);
}

// Short-lived token issued after a correct password when the account has
// 2FA enabled. It proves "password already checked" without being a full
// session — it carries no device-secret hash and expires in 5 minutes, so
// on its own it can't be used to call any authenticated route; only
// /api/auth/login/verify-2fa accepts it, and only alongside a valid code.
export interface PreAuthToken {
  id: number;
  purpose: '2fa';
  iat: number;
  exp: number;
}

export function generatePreAuthToken(userId: number): string {
  return jwt.sign({ id: userId, purpose: '2fa' }, JWT_SECRET, { expiresIn: '5m' });
}

export function verifyPreAuthToken(token: string): PreAuthToken | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as PreAuthToken;
    if (decoded.purpose !== '2fa') return null;
    return decoded;
  } catch {
    return null;
  }
}