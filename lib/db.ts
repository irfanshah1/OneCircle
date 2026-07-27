import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const dbConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: parseInt(process.env.DB_PORT || '3306'),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelayMs: 0,
  ssl: 'require' as any,
  authPlugins: {
    mysql_native_password: () => () => process.env.DB_PASSWORD,
  },
};

console.log('[v0] DB Config:', {
  host: dbConfig.host,
  user: dbConfig.user,
  database: dbConfig.database,
  port: dbConfig.port,
});

let pool: any;

try {
  pool = mysql.createPool(dbConfig);
  console.log('[v0] Database pool created successfully');
} catch (error) {
  console.error('[v0] Failed to create database pool:', error);
  throw error;
}

export async function query(sql: string, values?: any[]) {
  try {
    if (!pool) {
      throw new Error('Database pool not initialized');
    }
    const connection = await pool.getConnection();
    const [results] = await connection.execute(sql, values || []);
    connection.release();
    return results;
  } catch (error) {
    console.error('[v0] Database query error:', error);
    console.error('[v0] SQL:', sql);
    console.error('[v0] Values:', values);
    throw error;
  }
}

export async function queryOne(sql: string, values?: any[]) {
  const results = await query(sql, values);
  return (results as any[])[0] || null;
}

export async function getConnection() {
  if (!pool) {
    throw new Error('Database pool not initialized');
  }
  return pool.getConnection();
}

export default pool;
