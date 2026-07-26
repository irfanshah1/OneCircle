import { NextResponse } from 'next/server';
import { checkDatabaseConnection, testDatabaseOperations } from '@/lib/db-checker';

export async function GET() {
  try {
    // Check connection
    const connectionCheck = await checkDatabaseConnection();

    // If connected, test operations
    let operationsCheck = {
      connected: false,
      message: 'Skipped',
      details: {},
    };

    if (connectionCheck.connected) {
      operationsCheck = await testDatabaseOperations();
    }

    return NextResponse.json(
      {
        status: connectionCheck.connected ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
        database: connectionCheck,
        operations: operationsCheck,
        environment: {
          NODE_ENV: process.env.NODE_ENV,
          DB_HOST: process.env.DB_HOST,
          DB_NAME: process.env.DB_NAME,
        },
      },
      {
        status: connectionCheck.connected ? 200 : 503,
      }
    );
  } catch (error: any) {
    return NextResponse.json(
      {
        status: 'error',
        message: error.message,
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
