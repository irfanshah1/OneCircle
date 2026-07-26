# 🗄️ OneCircle - Database Setup Guide

## Quick Overview

Your database is configured and ready to use. Here's what you need to do:

### Database Credentials (Pre-configured in `.env.local`)
```
Host:        sql211.infinityfree.com
Port:        3306
Username:    if0_40961944
Password:    EhKAh6wwKO
Database:    if0_40961944_onecircle
```

---

## Step 1: Test Database Connection

Before anything else, verify your database is accessible:

### Option A: Using the API (Easiest)
```bash
# Start your dev server first
pnpm dev

# In another terminal, test the connection
curl http://localhost:3000/api/health/check
```

You should see JSON output like:
```json
{
  "status": "healthy",
  "database": {
    "connected": true,
    "message": "Database connection successful",
    "dbVersion": "11.4.12-MariaDB",
    "tables": ["users", "posts", "comments", ...],
    "details": {
      "host": "sql211.infinityfree.com",
      "database": "if0_40961944_onecircle",
      "totalTables": 30
    }
  }
}
```

### Option B: Using the Verification Script
```bash
# Run the verification script
node verify-setup.js
```

### Option C: Using PHP MyAdmin (Manual)
1. Go to: https://sql211.infinityfree.com/phpmyadmin
2. Login with:
   - Username: `if0_40961944`
   - Password: `EhKAh6wwKO`
3. Select database `if0_40961944_onecircle`
4. You should see tables listed

---

## Step 2: Import Database Schema

**Only if tables don't exist** (run verification first!)

### Via PHP MyAdmin (Easiest)
1. Login to https://sql211.infinityfree.com/phpmyadmin
2. Select database `if0_40961944_onecircle`
3. Click **Import** tab
4. Click **Choose File**
5. Select: `public/onecircle-schema.sql`
6. Click **Import**

**Wait for completion** - It will import ~30 tables.

### Via MySQL Command Line
```bash
mysql -h sql211.infinityfree.com \
       -u if0_40961944 \
       -p if0_40961944_onecircle \
       < public/onecircle-schema.sql
```

Then enter password: `EhKAh6wwKO`

---

## Step 3: Import Existing Users

Your existing users from the previous database are ready to import.

### Option A: Using Migration Script (Recommended)
```bash
# Make the script executable
chmod +x scripts/migrate-users.js

# Run the migration
node scripts/migrate-users.js
```

You'll see output like:
```
🔄 Starting user migration...

📡 Connecting to database...
✅ Connected to database

✅ Users table exists

📊 Current users in database: 0

📝 Inserting users...

✅ Imported user: admin (irfanurrahman096@gmail.com)
✅ Imported user: tanhatahsin06 (tanhatahsin06@gmail.com)
✅ Imported user: irfan.shah (irfanroman096@gmail.com)
✅ Imported user: bayezidirfan (bayezidirfan@gmail.com)

✅ Migration complete! Total users: 4
```

### Option B: Using PHP MyAdmin SQL
1. Login to phpmyadmin
2. Select database `if0_40961944_onecircle`
3. Click **SQL** tab
4. Open file: `public/import-existing-users.sql`
5. Copy all content
6. Paste into SQL editor
7. Click **Execute**

---

## Verification Checklist

After following the steps above, verify everything:

```bash
# 1. Start dev server
pnpm dev

# 2. Test API in another terminal
curl http://localhost:3000/api/health/check

# 3. Check the output for:
# ✅ status: "healthy"
# ✅ database.connected: true
# ✅ tables count > 25
# ✅ details.criticalTablesOK: true

# 4. Open browser
# Visit: http://localhost:3000

# 5. Try logging in with existing user:
# Email:    irfanroman096@gmail.com
# Username: irfan.shah
# Password: (from your previous database)
```

---

## Troubleshooting

### ❌ "Connection refused" or "Cannot connect to MySQL server"

**Check:**
1. Verify credentials in `.env.local`:
   ```env
   DB_HOST=sql211.infinityfree.com
   DB_PORT=3306
   DB_USER=if0_40961944
   DB_PASSWORD=EhKAh6wwKO
   DB_NAME=if0_40961944_onecircle
   ```

2. Test credentials on PHP MyAdmin: https://sql211.infinityfree.com/phpmyadmin

3. Check if MySQL server is running

4. Try connecting via MySQL CLI:
   ```bash
   mysql -h sql211.infinityfree.com -u if0_40961944 -p
   ```

### ❌ "Table 'users' doesn't exist"

**Solution:** Import the schema file

```bash
# Option 1: Using the API
node scripts/migrate-users.js
# This will check if tables exist and guide you

# Option 2: Manual import via phpmyadmin
# Import: public/onecircle-schema.sql
```

### ❌ "Duplicate entry for key 'PRIMARY'"

**This means users already exist.** This is fine!

If you want to start fresh:
```sql
-- Only if you want to delete everything and start over
TRUNCATE TABLE users;
TRUNCATE TABLE posts;
TRUNCATE TABLE comments;
-- Then re-import the SQL files
```

### ❌ Registration failing - "Email already exists"

**This is normal** if the user already exists in the database.

Try logging in instead:
- Go to: http://localhost:3000/login
- Use existing user credentials

---

## Database Tables Overview

Your database has 30+ tables:

### Core Tables
- `users` - User accounts and profiles
- `posts` - User posts/content
- `comments` - Comments on posts
- `reactions` - Likes and emoji reactions

### Social Features
- `friendships` - Friend connections
- `messages` - Direct messages
- `notifications` - User notifications
- `stories` - Ephemeral 24-hour stories

### Groups & Communities
- `circles` - Groups/circles (like Facebook Groups)
- `circle_members` - Circle membership
- `circle_posts` - Posts within circles

### Content Management
- `albums` - Photo albums
- `hashtags` - Hashtag tracking
- `content_reports` - Moderation reports

---

## Common SQL Queries

### View All Users
```sql
SELECT id, username, email, display_name, role, created_at FROM users;
```

### Check User Count
```sql
SELECT COUNT(*) as total_users FROM users;
```

### View All Posts
```sql
SELECT id, user_id, content, created_at FROM posts LIMIT 10;
```

### Check Database Size
```sql
SELECT 
    ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) as db_size_mb
FROM information_schema.tables
WHERE table_schema = 'if0_40961944_onecircle';
```

---

## Environment Variables

These are pre-configured in `.env.local`:

```env
# Database
DB_HOST=sql211.infinityfree.com
DB_PORT=3306
DB_USER=if0_40961944
DB_PASSWORD=EhKAh6wwKO
DB_NAME=if0_40961944_onecircle

# API
NEXT_PUBLIC_API_URL=http://localhost:3000

# JWT Secret (change this for production)
JWT_SECRET=your-secret-key-here-change-in-production

# App
NODE_ENV=development
```

---

## Next Steps

After database setup is complete:

1. ✅ Test database connection
2. ✅ Import schema (if needed)
3. ✅ Import users
4. ✅ Start dev server: `pnpm dev`
5. ✅ Open http://localhost:3000
6. ✅ Login with existing user
7. ✅ Create new posts, comments, likes, etc.

---

## Health Check API

Use the built-in health check endpoint to verify everything:

```bash
curl http://localhost:3000/api/health/check | jq
```

Response includes:
- Connection status
- Database version
- List of all tables
- Count of users, posts, comments
- Environment info

---

## Backup Your Database

### Before you start development, backup your data:

```bash
# Using mysqldump
mysqldump -h sql211.infinityfree.com \
          -u if0_40961944 \
          -p if0_40961944_onecircle > backup.sql

# When prompted, enter password: EhKAh6wwKO

# Restore from backup
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle < backup.sql
```

---

## Support

If you encounter issues:

1. Check **DATABASE_SETUP.md** (this file)
2. Run the health check: `curl http://localhost:3000/api/health/check`
3. Check `.env.local` for correct credentials
4. Verify database server status on InfinityFree

---

**Version:** 1.0.0  
**Created:** July 26, 2026  
**Status:** Ready to Use ✅
