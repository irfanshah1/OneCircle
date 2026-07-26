#!/usr/bin/env node

/**
 * OneCircle - Database Migration Script
 * This script imports existing users from your previous database
 * 
 * Usage: node scripts/migrate-users.js
 */

require('dotenv').config({ path: '.env.local' });
const mysql = require('mysql2/promise');

const USERS_DATA = [
  {
    id: 1,
    username: 'admin',
    email: 'irfanurrahman096@gmail.com',
    password_hash: '$2y$10$v6ZXiSdnUKuDH2Ued88yf.yG9dEXDOS2MpB4XQxCdNF03Ht/vqxtO',
    display_name: 'OneCircle Admin',
    bio: 'Keeping the circle running smoothly.',
    avatar_url: '/uploads/avatars/8ec8af41b9767423cb4bd9cdde0c9a7c.jpg',
    cover_url: '/uploads/covers/3ec50bfefd112f1c471763c3bdafa0c3.png',
    role: 'admin',
    status: 'active',
    is_verified: 1,
    created_at: '2026-07-24 09:15:58',
  },
  {
    id: 6,
    username: 'tanhatahsin06',
    email: 'tanhatahsin06@gmail.com',
    password_hash: '$2y$10$wSZaa9o3QEkOe7lqK63zzekWqzhMhhCLn5aEp/yTMRs5yfUwwGndO',
    display_name: 'Tanha Tahsin Rodoshi',
    bio: null,
    avatar_url: null,
    cover_url: null,
    role: 'user',
    status: 'active',
    is_verified: 0,
    created_at: '2026-07-24 11:12:18',
  },
  {
    id: 7,
    username: 'irfan.shah',
    email: 'irfanroman096@gmail.com',
    password_hash: '$2y$10$etLtdiZ5QPlWmbgz6MxQSughkUl0pZEP38fVXpSNrx7naCOL0z9AS',
    display_name: 'Shah Md Irfanur Rahman',
    bio: 'CSE - 24 (MIST)\r\nACC - 23\r\nBAFSK - 21',
    avatar_url: '/uploads/avatars/e892ac678d5860ef88b3e7f31beac046.jpg',
    cover_url: null,
    role: 'user',
    status: 'active',
    is_verified: 1,
    created_at: '2026-07-24 11:13:05',
  },
  {
    id: 8,
    username: 'bayezidirfan',
    email: 'bayezidirfan@gmail.com',
    password_hash: '$2y$10$yfoHprnhmczvOidywUwgueJNG55/BGoayEHjqV0iTVB0H1RCHFyTO',
    display_name: 'Bayezid',
    bio: null,
    avatar_url: null,
    cover_url: null,
    role: 'user',
    status: 'active',
    is_verified: 0,
    created_at: '2026-07-25 05:45:10',
  },
];

async function migrateUsers() {
  console.log('🔄 Starting user migration...\n');

  let connection;

  try {
    // Connect to database
    console.log('📡 Connecting to database...');
    connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      port: parseInt(process.env.DB_PORT || '3306'),
    });

    console.log('✅ Connected to database\n');

    // Check if users table exists
    const [tables] = await connection.query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users'`,
      [process.env.DB_NAME]
    );

    if (tables.length === 0) {
      console.error('❌ Error: users table not found!');
      console.log('💡 Hint: Run the schema import first using public/onecircle-schema.sql');
      process.exit(1);
    }

    console.log('✅ Users table exists\n');

    // Get existing user count
    const [existingCount] = await connection.query(
      'SELECT COUNT(*) as count FROM users'
    );
    console.log(`📊 Current users in database: ${existingCount[0].count}\n`);

    // Insert each user
    console.log('📝 Inserting users...\n');

    for (const user of USERS_DATA) {
      try {
        // Check if user already exists
        const [existing] = await connection.query(
          'SELECT id FROM users WHERE email = ? OR username = ?',
          [user.email, user.username]
        );

        if (existing.length > 0) {
          console.log(`⚠️  User '${user.username}' already exists, skipping...`);
          continue;
        }

        // Insert user
        await connection.query(
          `INSERT INTO users (id, username, email, password_hash, display_name, bio, avatar_url, cover_url, role, status, is_verified, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            user.id,
            user.username,
            user.email,
            user.password_hash,
            user.display_name,
            user.bio,
            user.avatar_url,
            user.cover_url,
            user.role,
            user.status,
            user.is_verified,
            user.created_at,
          ]
        );

        console.log(`✅ Imported user: ${user.username} (${user.email})`);
      } catch (error) {
        console.error(`❌ Error importing ${user.username}:`, error.message);
      }
    }

    // Show final count
    const [finalCount] = await connection.query(
      'SELECT COUNT(*) as count FROM users'
    );
    console.log(`\n✅ Migration complete! Total users: ${finalCount[0].count}`);

    // List all users
    const [allUsers] = await connection.query(
      'SELECT id, username, email, display_name, role FROM users ORDER BY id'
    );
    console.log('\n📋 Current users in database:');
    console.table(allUsers);

    // Show login credentials
    console.log('\n🔐 Login Credentials:');
    console.log('   Username: admin');
    console.log('   Password: (use the one from your previous database)');
    console.log('\n   Other users can login with their existing credentials');
  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error('\n💡 Troubleshooting:');
    console.error('   1. Check .env.local file for correct database credentials');
    console.error('   2. Verify database host, user, password, and name');
    console.error('   3. Ensure you have imported the schema first');
    console.error('   4. Check if MySQL server is running');
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

// Run migration
migrateUsers();
