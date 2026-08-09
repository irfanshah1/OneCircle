import mysql from 'mysql2/promise';

let pool: any = null;
let poolInitialized = false;

function createPool() {
  if (poolInitialized) return pool;
  poolInitialized = true;

  if (!process.env.DB_HOST) {
    return null;
  }

  const dbConfig: any = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'defaultdb',
    port: parseInt(process.env.DB_PORT || '3306'),
    waitForConnections: true,
    // 5 was a hard ceiling on concurrent requests: with 10 people loading
    // the feed at once, request #6 queued behind whichever of the first 5
    // finished first. Raised to a value that comfortably covers a single
    // server instance's concurrency without overwhelming a small managed
    // MySQL plan; override with DB_POOL_SIZE if your plan's connection
    // limit is smaller.
    connectionLimit: parseInt(process.env.DB_POOL_SIZE || '20'),
    queueLimit: 0,
  };

  if (dbConfig.host !== 'localhost' && dbConfig.host !== '127.0.0.1') {
    dbConfig.ssl = {
      rejectUnauthorized: false,
    };
  }

  try {
    pool = mysql.createPool(dbConfig);
    return pool;
  } catch (error) {
    console.error('Database pool error:', error);
    pool = null;
    return null;
  }
}

export async function query(sql: string, values?: any[]) {
  if (values) {
    const badIdx = values.findIndex((v) => v === undefined);
    if (badIdx !== -1) {
      console.error('Query called with undefined bind param at index', badIdx, '\nSQL:', sql, '\nvalues:', values);
      throw new Error(`Bind parameter at index ${badIdx} is undefined. SQL: ${sql.slice(0, 120)}...`);
    }
  }
  const startedAt = Date.now();
  try {
    const currentPool = pool || createPool();
    if (!currentPool) {
      throw new Error('Database pool not available');
    }
    const connection = await currentPool.getConnection();
    const [results] = await connection.execute(sql, values || []);
    connection.release();
    const ms = Date.now() - startedAt;
    if (ms > 200) {
      // Cheap early-warning system: a query that's fine at dev-data volume
      // can become the slowest thing on the page once a table has real
      // rows. This doesn't replace EXPLAIN, but it tells you where to point it.
      console.warn(`[slow query] ${ms}ms :: ${sql.replace(/\s+/g, ' ').slice(0, 200)}`);
    }
    return results;
  } catch (error) {
    console.error('Database query error:', error);
    throw error;
  }
}

// Same as query(), but uses mysql2's text protocol (connection.query()) instead
// of the prepared/binary protocol (connection.execute()) - values are escaped
// and inlined into the SQL client-side rather than bound server-side via
// COM_STMT_PREPARE/EXECUTE. Reach for this only when a query legitimately
// trips up the prepared-statement path (e.g. multi-CTE queries hitting
// "ER_WRONG_ARGUMENTS: Incorrect arguments to mysqld_stmt_execute" against
// managed MySQL providers with flaky prepared-statement support for WITH
// clauses) - execute() is the right default everywhere else.
export async function queryUnprepared(sql: string, values?: any[]) {
  if (values) {
    const badIdx = values.findIndex((v) => v === undefined);
    if (badIdx !== -1) {
      console.error('Query called with undefined bind param at index', badIdx, '\nSQL:', sql, '\nvalues:', values);
      throw new Error(`Bind parameter at index ${badIdx} is undefined. SQL: ${sql.slice(0, 120)}...`);
    }
  }
  const startedAt = Date.now();
  try {
    const currentPool = pool || createPool();
    if (!currentPool) {
      throw new Error('Database pool not available');
    }
    const connection = await currentPool.getConnection();
    const [results] = await connection.query(sql, values || []);
    connection.release();
    const ms = Date.now() - startedAt;
    if (ms > 200) {
      console.warn(`[slow query, unprepared] ${ms}ms :: ${sql.replace(/\s+/g, ' ').slice(0, 200)}`);
    }
    return results;
  } catch (error) {
    console.error('Database query error (unprepared):', error);
    throw error;
  }
}

export async function queryOne(sql: string, values?: any[]) {
  const results = await query(sql, values);
  return (results as any[])[0] || null;
}

export async function getConnection() {
  const currentPool = pool || createPool();
  if (!currentPool) {
    throw new Error('Database pool not available');
  }
  return currentPool.getConnection();
}

export { createPool };