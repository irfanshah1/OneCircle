import mysql from 'mysql2/promise';

let pool: any = null;
let poolInitialized = false;

function createPool() {
  if (poolInitialized) return pool;
  poolInitialized = true;

  // Skip pool creation during build
  if (process.env.NODE_ENV === 'production' && !process.env.DB_HOST) {
    console.log('[v0] Skipping database pool during build');
    return null;
  }

  if (!process.env.DB_HOST) {
    console.log('[v0] Database environment variables not set');
    return null;
  }

  const dbConfig: any = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'defaultdb',
    port: parseInt(process.env.DB_PORT || '3306'),
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0,
  };

  // Enable SSL for remote connections (but not as a string profile)
  if (dbConfig.host !== 'localhost' && dbConfig.host !== '127.0.0.1') {
    dbConfig.ssl = {
      rejectUnauthorized: false,
    };
  }

  try {
    pool = mysql.createPool(dbConfig);
    console.log('[v0] Database pool created');
    return pool;
  } catch (error) {
    console.error('[v0] Database pool error:', error);
    pool = null;
    return null;
  }
}

export async function query(sql: string, values?: any[]) {
  try {
    const currentPool = pool || createPool();
    if (!currentPool) {
      throw new Error('Database pool not available');
    }
    const connection = await currentPool.getConnection();
    const [results] = await connection.execute(sql, values || []);
    connection.release();
    return results;
  } catch (error: any) {
    console.error('[v0] Database query error:', error?.message);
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
