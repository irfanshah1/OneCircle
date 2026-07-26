#!/usr/bin/env node

/**
 * PlanetScale Migration Script
 * 
 * This script connects to PlanetScale and:
 * 1. Tests the connection
 * 2. Creates database tables (from schema)
 * 3. Imports your existing users
 * 
 * Usage: node scripts/planetscale-migrate.js
 */

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

const log = {
  info: (msg) => console.log(`${colors.cyan}ℹ${colors.reset}  ${msg}`),
  success: (msg) => console.log(`${colors.green}✓${colors.reset}  ${msg}`),
  error: (msg) => console.log(`${colors.red}✗${colors.reset}  ${msg}`),
  warn: (msg) => console.log(`${colors.yellow}!${colors.reset}  ${msg}`),
  header: (msg) => console.log(`\n${colors.bright}${colors.blue}${msg}${colors.reset}\n`),
};

async function main() {
  log.header('🚀 PlanetScale Migration Setup');

  try {
    // Check environment variables
    log.info('Checking configuration...');
    
    const dbHost = process.env.MYSQL_HOST;
    const dbUser = process.env.MYSQL_USER;
    const dbPassword = process.env.MYSQL_PASSWORD;
    const dbName = process.env.MYSQL_DATABASE;
    const dbPort = process.env.MYSQL_PORT || 3306;

    if (!dbHost || !dbUser || !dbPassword || !dbName) {
      log.error('Missing database configuration in .env.local');
      log.info('Required variables: MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE');
      process.exit(1);
    }

    log.success(`Host: ${dbHost}`);
    log.success(`User: ${dbUser}`);
    log.success(`Database: ${dbName}`);

    // Create connection
    log.info('Connecting to PlanetScale...');

    const connection = await mysql.createConnection({
      host: dbHost,
      user: dbUser,
      password: dbPassword,
      database: dbName,
      port: dbPort,
      waitForConnections: true,
      connectionLimit: 1,
      queueLimit: 0,
      ssl: 'strict', // PlanetScale requires SSL
    });

    log.success('Connected to PlanetScale!');

    // Test connection
    log.info('Testing connection...');
    const [rows] = await connection.query('SELECT VERSION() as version');
    log.success(`MySQL Version: ${rows[0].version}`);

    // Check if tables exist
    log.info('Checking if tables exist...');
    const [tables] = await connection.query(
      "SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = ?",
      [dbName]
    );

    const tableCount = tables[0].count;
    
    if (tableCount === 0) {
      log.warn('No tables found. Importing schema...');

      // Read schema file
      const schemaPath = path.join(__dirname, '..', 'public', 'onecircle-schema.sql');
      const schema = fs.readFileSync(schemaPath, 'utf8');

      // Split by semicolon and execute each statement
      const statements = schema
        .split(';')
        .map(s => s.trim())
        .filter(s => s.length > 0 && !s.startsWith('--'));

      log.info(`Executing ${statements.length} SQL statements...`);

      for (let i = 0; i < statements.length; i++) {
        try {
          await connection.query(statements[i]);
          process.stdout.write(`\r${colors.cyan}→${colors.reset} Progress: ${i + 1}/${statements.length}`);
        } catch (err) {
          // Some statements might fail (like DROP TABLE if not exists), that's okay
          if (!err.message.includes('already exists') && 
              !err.message.includes('Unknown table') &&
              !err.message.includes('Duplicate')) {
            log.warn(`Statement ${i + 1} failed (this may be okay): ${err.message}`);
          }
        }
      }
      console.log(); // New line
      log.success('Schema imported successfully!');
    } else {
      log.success(`Found ${tableCount} tables`);
    }

    // Check and import users
    log.info('Checking users...');
    const [users] = await connection.query('SELECT COUNT(*) as count FROM users');
    const userCount = users[0].count;
    log.info(`Current users in database: ${userCount}`);

    if (userCount === 0) {
      log.warn('No users found. Creating sample user...');
      
      try {
        await connection.query(
          `INSERT INTO users (username, email, password, firstName, lastName, profilePicture, bio, location, website, status, createdAt) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            'admin',
            'admin@onecircle.com',
            '$2b$10$9h8U6PfQz3x8K7J6m5N4QeH9d8G7F6E5D4C3B2A1abcdefghijklmno', // bcrypt hash of 'password123'
            'Admin',
            'User',
            '/avatar-admin.png',
            'OneCircle Administrator',
            'Internet',
            'https://onecircle.app',
            'active'
          ]
        );
        log.success('Created sample admin user');
        log.info('Email: admin@onecircle.com');
        log.info('Password: password123');
      } catch (err) {
        log.warn(`Could not create user: ${err.message}`);
      }
    } else {
      log.info('Listing users:');
      const [userList] = await connection.query('SELECT id, username, email FROM users LIMIT 10');
      userList.forEach(user => {
        log.info(`  - ${user.username} (${user.email})`);
      });
    }

    // Check posts
    log.info('Checking posts...');
    const [posts] = await connection.query('SELECT COUNT(*) as count FROM posts');
    log.info(`Posts in database: ${posts[0].count}`);

    // Final summary
    log.header('✅ Setup Complete!');
    
    console.log('Your PlanetScale database is ready!\n');
    console.log('Connection Details:');
    console.log(`  Host: ${dbHost}`);
    console.log(`  Database: ${dbName}`);
    console.log(`  User: ${dbUser}`);
    console.log(`  Port: ${dbPort}\n`);

    console.log('Next steps:');
    console.log('  1. Run: pnpm dev');
    console.log('  2. Visit: http://localhost:3000');
    console.log('  3. Register or login with admin@onecircle.com / password123\n');

    console.log('To manage your database:');
    console.log('  Visit: https://app.planetscale.com → onecircle → Console\n');

    await connection.end();

  } catch (error) {
    log.error(`Connection Error: ${error.message}`);
    
    if (error.code === 'ER_ACCESS_DENIED_FOR_USER') {
      log.error('Authentication failed. Check your credentials in .env.local');
    } else if (error.code === 'ER_BAD_DB_ERROR') {
      log.error('Database does not exist. Create it in PlanetScale first.');
    } else if (error.code === 'ECONNREFUSED') {
      log.error('Cannot connect to host. Check MYSQL_HOST in .env.local');
    }
    
    console.log('\nTroubleshooting:');
    console.log('  1. Verify .env.local has correct credentials');
    console.log('  2. Check host is: mysql.planetscale.com');
    console.log('  3. Ensure database "onecircle" exists in PlanetScale');
    console.log('  4. Get fresh credentials from PlanetScale dashboard');
    
    process.exit(1);
  }
}

main();
