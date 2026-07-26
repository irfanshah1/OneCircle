import mysql from 'mysql2/promise';

interface CheckResult {
  connected: boolean;
  message: string;
  dbVersion?: string;
  tables?: string[];
  error?: string;
  details?: Record<string, any>;
}

export async function checkDatabaseConnection(): Promise<CheckResult> {
  try {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      port: parseInt(process.env.DB_PORT || '3306'),
      waitForConnections: true,
      connectionLimit: 1,
      queueLimit: 0,
      ssl: {
        rejectUnauthorized: false,
      },
    });

    // Test the connection
    await connection.ping();

    // Get database version
    const [versionResult] = await connection.query('SELECT VERSION() as version');
    const dbVersion = (versionResult as any)[0]?.version || 'Unknown';

    // Get list of tables
    const [tables] = await connection.query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ?`,
      [process.env.DB_NAME]
    );
    const tableNames = (tables as any).map((t: any) => t.TABLE_NAME);

    // Check critical tables
    const criticalTables = ['users', 'posts', 'comments'];
    const missingTables = criticalTables.filter(
      (t) => !tableNames.includes(t)
    );

    await connection.end();

    return {
      connected: true,
      message: 'Database connection successful',
      dbVersion,
      tables: tableNames,
      details: {
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        totalTables: tableNames.length,
        criticalTablesOK: missingTables.length === 0,
        missingTables: missingTables.length > 0 ? missingTables : [],
      },
    };
  } catch (error: any) {
    console.error('[DB Checker] Connection failed:', error.message);
    return {
      connected: false,
      message: 'Database connection failed',
      error: error.message,
      details: {
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        port: process.env.DB_PORT || '3306',
      },
    };
  }
}

export async function testDatabaseOperations(): Promise<CheckResult> {
  try {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      port: parseInt(process.env.DB_PORT || '3306'),
      ssl: {
        rejectUnauthorized: false,
      },
    });

    // Test read
    const [users] = await connection.query('SELECT COUNT(*) as count FROM users');
    const userCount = (users as any)[0]?.count || 0;

    const [posts] = await connection.query('SELECT COUNT(*) as count FROM posts');
    const postCount = (posts as any)[0]?.count || 0;

    const [comments] = await connection.query('SELECT COUNT(*) as count FROM comments');
    const commentCount = (comments as any)[0]?.count || 0;

    await connection.end();

    return {
      connected: true,
      message: 'Database operations test successful',
      details: {
        users: userCount,
        posts: postCount,
        comments: commentCount,
      },
    };
  } catch (error: any) {
    return {
      connected: false,
      message: 'Database operations test failed',
      error: error.message,
    };
  }
}
