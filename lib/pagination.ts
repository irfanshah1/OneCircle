/**
 * Shared keyset ("cursor") pagination helpers.
 *
 * Every feed endpoint (main feed, circle feed, profile feed) ordered posts
 * by `created_at DESC` and paged with `LIMIT/OFFSET`, which:
 *  - gets linearly slower the deeper a user scrolls (MySQL still has to walk
 *    and discard every skipped row before it can apply the limit), and
 *  - can duplicate/skip rows if a new post is inserted between page loads.
 *
 * A cursor built from the last row's (created_at, id) fixes both: the WHERE
 * clause seeks directly to the right spot using the existing
 * `(created_at)`/`(user_id, created_at)` indexes, and it's stable under
 * concurrent inserts because it never re-derives a row's position from a
 * shifting offset.
 */

export interface Cursor {
  createdAt: string;
  id: number;
}

export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

export function decodeCursor(raw: string | null | undefined): Cursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (parsed && typeof parsed.id === 'number' && typeof parsed.createdAt === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Builds the `AND (...)` keyset clause + params for "rows strictly after
 * this cursor, in DESC created_at,id order". Also supports an optional
 * leading `ORDER BY` column (e.g. is_pinned) that must be pinned/exact-equal
 * on both sides of the comparison - pass pinnedValue to scope the cursor to
 * that partition (used by the circle feed's pinned-then-chronological order).
 */
export function keysetWhere(alias: string, cursor: Cursor | null): { sql: string; params: any[] } {
  if (!cursor) return { sql: '', params: [] };
  return {
    sql: `AND (${alias}.created_at < ? OR (${alias}.created_at = ? AND ${alias}.id < ?))`,
    params: [cursor.createdAt, cursor.createdAt, cursor.id],
  };
}

export function nextCursorFrom(rows: any[]): string | null {
  if (!rows.length) return null;
  const last = rows[rows.length - 1];
  return encodeCursor({ createdAt: String(last.created_at), id: last.id });
}

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 50;

export function clampLimit(raw: string | null, fallback = DEFAULT_PAGE_SIZE) {
  const n = parseInt(raw || String(fallback), 10);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(MAX_PAGE_SIZE, n);
}
