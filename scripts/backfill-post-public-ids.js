#!/usr/bin/env node

/**
 * OneCircle - Backfill post.public_id
 *
 * Every post created through the app already gets a 20-char opaque hex
 * public_id at insert time (see lib/posts.ts). Rows created before that
 * migration are backfilled lazily, one at a time, the first time some
 * route happens to touch them (app/post/[id], admin/reports, notifications).
 * That's why the same post could show up as /post/11 on one screen and
 * /post/52bcc-431d-d823-30a7 on another - whichever screen touched it
 * first "won".
 *
 * This script closes that gap up front: it walks every post with a NULL
 * public_id and assigns one, so every surface agrees from the start
 * instead of racing to backfill on first view.
 *
 * Usage: node scripts/backfill-post-public-ids.js
 */

require('dotenv').config({ path: '.env.local' });
const mysql = require('mysql2/promise');
const crypto = require('crypto');

function generatePostPublicId() {
  const hex = crypto.randomBytes(9).toString('hex').slice(0, 17);
  return `${hex.slice(0, 5)}-${hex.slice(5, 9)}-${hex.slice(9, 13)}-${hex.slice(13, 17)}`;
}

async function main() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'false' ? undefined : { rejectUnauthorized: true },
  });

  try {
    const [rows] = await connection.execute(
      `SELECT id FROM posts WHERE public_id IS NULL`
    );

    console.log(`Found ${rows.length} post(s) missing public_id.`);

    let updated = 0;
    for (const row of rows) {
      let attempts = 0;
      while (attempts < 3) {
        attempts++;
        const candidate = generatePostPublicId();
        try {
          const [result] = await connection.execute(
            `UPDATE posts SET public_id = ? WHERE id = ? AND public_id IS NULL`,
            [candidate, row.id]
          );
          if (result.affectedRows > 0) {
            updated++;
            break;
          }
        } catch (err) {
          if (err && err.code === 'ER_DUP_ENTRY') continue; // collision, retry
          throw err;
        }
      }
    }

    console.log(`Backfilled ${updated} post(s).`);
  } finally {
    await connection.end();
  }
}

main().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
