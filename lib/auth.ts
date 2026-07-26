import jwt from 'jsonwebtoken';
import bcryptjs from 'bcryptjs';
import { query, queryOne } from './db';

const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-change-me';

export interface DecodedToken {
  id: number;
  email: string;
  firstName: string;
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

export function generateToken(userId: number, email: string, firstName: string): string {
  return jwt.sign(
    { id: userId, email, firstName },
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

export async function getUserById(userId: number) {
  return queryOne(
    `SELECT id, first_name, last_name, email, bio, avatar_url, cover_photo_url, 
            is_verified, is_private, created_at FROM users WHERE id = ?`,
    [userId]
  );
}

export async function getUserByEmail(email: string) {
  return queryOne(
    `SELECT id, first_name, last_name, email, password_hash, is_active 
     FROM users WHERE email = ?`,
    [email]
  );
}

export async function createUser(userData: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}) {
  const passwordHash = await hashPassword(userData.password);
  const result = await query(
    `INSERT INTO users (first_name, last_name, email, password_hash, is_active) 
     VALUES (?, ?, ?, ?, true)`,
    [userData.firstName, userData.lastName, userData.email, passwordHash]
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
