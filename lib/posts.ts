import crypto from 'crypto';
import { query, queryOne } from './db';

// -----------------------------------------------------------------------
// Public-facing post ids.
//
// Posts are still stored and joined internally by their numeric `id` (every
// FK - reactions, comments, post_media, notifications, reports, etc. -
// references that), but the id exposed in URLs/links is a 20-character
// lowercase hex string instead, so post numbers aren't sequentially
// guessable/enumerable from the outside. Format: 4 hex groups of 5-4-4-4
// chars joined by hyphens, e.g. "3fa9c-8b21-004e-91ad" (17 hex chars + 3
// hyphens = 20 chars).
// -----------------------------------------------------------------------

const PUBLIC_ID_RE = /^[a-f0-9]{5}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}$/;

export function generatePostPublicId(): string {
  const hex = crypto.randomBytes(9).toString('hex').slice(0, 17);
  return `${hex.slice(0, 5)}-${hex.slice(5, 9)}-${hex.slice(9, 13)}-${hex.slice(13, 17)}`;
}

export function isPostPublicId(value: string): boolean {
  return PUBLIC_ID_RE.test(value);
}

/**
 * Resolves a post's internal numeric id from a route param that may be
 * either its public hex id (the normal case going forward) or a bare
 * numeric id (old links/bookmarks made before this migration). Lazily
 * backfills public_id on any row that predates this column so every post
 * ends up with one the first time it's touched, without needing a bulk
 * migration script.
 */
export async function resolvePostId(idParam: string): Promise<number | null> {
  if (isPostPublicId(idParam)) {
    const row = await queryOne(`SELECT id FROM posts WHERE public_id = ?`, [idParam]);
    return row?.id ?? null;
  }
  const numeric = Number(idParam);
  if (!Number.isInteger(numeric) || numeric <= 0) return null;
  const row = await queryOne(`SELECT id, public_id FROM posts WHERE id = ?`, [numeric]);
  if (!row) return null;
  if (!row.public_id) await ensurePostPublicId(numeric);
  return row.id;
}

/** Backfills public_id for a legacy row that doesn't have one yet. Retries
 *  once on a (astronomically unlikely) collision with the unique index. */
export async function ensurePostPublicId(postId: number): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const candidate = generatePostPublicId();
    try {
      await query(`UPDATE posts SET public_id = ? WHERE id = ? AND public_id IS NULL`, [candidate, postId]);
    } catch {
      continue; // unique collision - try once more
    }
    const row = await queryOne(`SELECT public_id FROM posts WHERE id = ?`, [postId]);
    if (row?.public_id) return row.public_id;
  }
  const row = await queryOne(`SELECT public_id FROM posts WHERE id = ?`, [postId]);
  return row?.public_id;
}
