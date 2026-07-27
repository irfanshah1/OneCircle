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
    connectionLimit: 5,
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
  try {
    const currentPool = pool || createPool();
    if (!currentPool) {
      throw new Error('Database pool not available');
    }
    const connection = await currentPool.getConnection();
    const [results] = await connection.execute(sql, values || []);
    connection.release();
    return results;
  } catch (error) {
    console.error('Database query error:', error);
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
