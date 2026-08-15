import crypto from 'crypto';
import { query, queryOne } from './db';

// -----------------------------------------------------------------------
// Public-facing story ids.
//
// Stories are still stored and joined internally by their numeric `id`
// (story_views, reactions, notifications, messages.share_ref_id all
// reference that), but the id exposed in URLs/links (?story=...) is a
// 20-character lowercase hex string instead, so story numbers aren't
// sequentially guessable/enumerable from the outside - same scheme as
// generatePostPublicId() in lib/posts.ts. Format: 4 hex groups of
// 5-4-4-4 chars joined by hyphens, e.g. "3fa9c-8b21-004e-91ad" (17 hex
// chars + 3 hyphens = 20 chars).
// -----------------------------------------------------------------------

const PUBLIC_ID_RE = /^[a-f0-9]{5}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}$/;

export function generateStoryPublicId(): string {
  const hex = crypto.randomBytes(9).toString('hex').slice(0, 17);
  return `${hex.slice(0, 5)}-${hex.slice(5, 9)}-${hex.slice(9, 13)}-${hex.slice(13, 17)}`;
}

export function isStoryPublicId(value: string): boolean {
  return PUBLIC_ID_RE.test(value);
}

/**
 * Resolves a story's internal numeric id from a route param that may be
 * either its public hex id (the normal case going forward) or a bare
 * numeric id (old links/bookmarks made before this migration). Lazily
 * backfills public_id on any row that predates this column so every
 * story ends up with one the first time it's touched.
 */
export async function resolveStoryId(idParam: string): Promise<number | null> {
  if (isStoryPublicId(idParam)) {
    const row = await queryOne(`SELECT id FROM stories WHERE public_id = ?`, [idParam]);
    return row?.id ?? null;
  }
  const numeric = Number(idParam);
  if (!Number.isInteger(numeric) || numeric <= 0) return null;
  const row = await queryOne(`SELECT id, public_id FROM stories WHERE id = ?`, [numeric]);
  if (!row) return null;
  if (!row.public_id) await ensureStoryPublicId(numeric);
  return row.id;
}

/** Backfills public_id for a legacy row that doesn't have one yet. Retries
 *  once on a (astronomically unlikely) collision with the unique index. */
export async function ensureStoryPublicId(storyId: number): Promise<string | undefined> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const candidate = generateStoryPublicId();
    try {
      await query(`UPDATE stories SET public_id = ? WHERE id = ? AND public_id IS NULL`, [
        candidate,
        storyId,
      ]);
    } catch {
      continue; // unique collision - try once more
    }
    const row = await queryOne(`SELECT public_id FROM stories WHERE id = ?`, [storyId]);
    if (row?.public_id) return row.public_id;
  }
  const row = await queryOne(`SELECT public_id FROM stories WHERE id = ?`, [storyId]);
  return row?.public_id;
}
