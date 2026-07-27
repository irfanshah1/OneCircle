import jwt from 'jsonwebtoken';
import bcryptjs from 'bcryptjs';
import { query, queryOne } from './db';

const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-change-me';

export interface DecodedToken {
  id: number;
  email: string;
  username: string;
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

export function generateToken(userId: number, email: string, username: string): string {
  return jwt.sign(
    { id: userId, email, username },
    JWT_SECRET,
    { expiresIn: '7d' }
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
            avatar_url, avatar_position_x, avatar_position_y, bio, is_verified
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
