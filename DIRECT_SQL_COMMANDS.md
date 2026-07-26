# 📋 Direct SQL Commands - Copy & Paste Ready

## For Direct Database Injection

If you want to add data directly to the database, use these SQL commands.

### Database Connection Details
```
Host:        sql211.infinityfree.com
Port:        3306
Username:    if0_40961944
Password:    EhKAh6wwKO
Database:    if0_40961944_onecircle
```

---

## Method 1: Via PhpMyAdmin (Easiest)

1. Go to: https://sql211.infinityfree.com/phpmyadmin
2. Login with credentials above
3. Select database: `if0_40961944_onecircle`
4. Go to **SQL** tab
5. Paste SQL below
6. Click **Execute**

---

## Method 2: Via MySQL Command Line

```bash
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle
# When prompted, enter password: EhKAh6wwKO

# Then paste SQL commands below
```

---

## 📝 SQL COMMANDS - Copy Paste Ready

### Check Database Connection
```sql
SELECT 1 AS connection_test;
```

Should return: `1`

---

### Check if Tables Exist
```sql
SELECT TABLE_NAME 
FROM INFORMATION_SCHEMA.TABLES 
WHERE TABLE_SCHEMA = 'if0_40961944_onecircle'
ORDER BY TABLE_NAME;
```

Should show: users, posts, comments, reactions, friendships, messages, etc.

---

### Check Current User Count
```sql
SELECT COUNT(*) as total_users FROM users;
```

---

### View All Users
```sql
SELECT id, username, email, display_name, role, created_at 
FROM users 
ORDER BY id;
```

---

### Insert New Test User (Example)
```sql
INSERT INTO users (
    username, 
    email, 
    password_hash, 
    display_name, 
    role, 
    status, 
    created_at, 
    updated_at
) VALUES (
    'testuser',
    'testuser@example.com',
    '$2y$10$v6ZXiSdnUKuDH2Ued88yf.yG9dEXDOS2MpB4XQxCdNF03Ht/vqxtO',
    'Test User',
    'user',
    'active',
    NOW(),
    NOW()
);

-- Shows inserted ID
SELECT LAST_INSERT_ID() as new_user_id;
```

**Note:** The password_hash above is hashed version of a password. The actual password would need to be hashed using bcryptjs.

---

### Insert Your 4 Existing Users (Ready to Copy)
```sql
-- Clear existing users first (optional)
-- DELETE FROM users;

-- Insert all 4 users
INSERT INTO users (id, username, email, password_hash, display_name, bio, avatar_url, avatar_position_x, avatar_position_y, cover_url, cover_position_x, cover_position_y, pinned_post_id, role, status, is_private, friend_request_privacy, avatar_privacy, cover_privacy, bio_privacy, friends_list_privacy, accept_follow_requests, is_verified, verified_at, message_privacy, email_verified_at, last_login_at, last_active_at, created_at, updated_at) 
VALUES 
(1, 'admin', 'irfanurrahman096@gmail.com', '$2y$10$v6ZXiSdnUKuDH2Ued88yf.yG9dEXDOS2MpB4XQxCdNF03Ht/vqxtO', 'OneCircle Admin', 'Keeping the circle running smoothly.', '/uploads/avatars/8ec8af41b9767423cb4bd9cdde0c9a7c.jpg', '50.00', '50.00', '/uploads/covers/3ec50bfefd112f1c471763c3bdafa0c3.png', '50.00', '79.53', NULL, 'admin', 'active', 0, 'everyone', 'public', 'public', 'public', 'public', 0, 1, '2026-07-25 05:11:39', 'everyone', '2026-07-24 09:15:58', '2026-07-25 16:40:59', '2026-07-25 19:09:13', '2026-07-24 09:15:58', '2026-07-25 19:09:13'),
(6, 'tanhatahsin06', 'tanhatahsin06@gmail.com', '$2y$10$wSZaa9o3QEkOe7lqK63zzekWqzhMhhCLn5aEp/yTMRs5yfUwwGndO', 'Tanha Tahsin Rodoshi', NULL, NULL, '50.00', '50.00', NULL, '50.00', '50.00', NULL, 'user', 'active', 0, 'everyone', 'public', 'public', 'public', 'public', 0, 0, NULL, 'everyone', NULL, '2026-07-25 17:52:22', '2026-07-25 17:53:25', '2026-07-24 11:12:18', '2026-07-25 17:53:25'),
(7, 'irfan.shah', 'irfanroman096@gmail.com', '$2y$10$etLtdiZ5QPlWmbgz6MxQSughkUl0pZEP38fVXpSNrx7naCOL0z9AS', 'Shah Md Irfanur Rahman', 'CSE - 24 (MIST)\r\nACC - 23\r\nBAFSK - 21', '/uploads/avatars/e892ac678d5860ef88b3e7f31beac046.jpg', '50.00', '50.00', NULL, '50.00', '50.00', NULL, 'user', 'active', 1, 'friends_of_friends', 'public', 'public', 'public', 'friends', 0, 1, '2026-07-25 05:42:57', 'friends_of_friends', NULL, '2026-07-25 18:57:04', '2026-07-25 19:01:24', '2026-07-24 11:13:05', '2026-07-25 19:01:24'),
(8, 'bayezidirfan', 'bayezidirfan@gmail.com', '$2y$10$yfoHprnhmczvOidywUwgueJNG55/BGoayEHjqV0iTVB0H1RCHFyTO', 'Bayezid', NULL, NULL, '50.00', '50.00', NULL, '50.00', '50.00', NULL, 'user', 'active', 0, 'everyone', 'public', 'public', 'public', 'public', 0, 0, NULL, 'everyone', NULL, '2026-07-25 09:17:34', '2026-07-25 09:17:34', '2026-07-25 05:45:10', '2026-07-25 09:17:34');

-- Verify insertion
SELECT COUNT(*) as total_users FROM users;
```

---

### Delete All Users (Start Fresh)
```sql
DELETE FROM users;

-- Reset auto-increment
ALTER TABLE users AUTO_INCREMENT = 1;

-- Verify
SELECT COUNT(*) FROM users;
```

---

### Database Statistics
```sql
-- Get database size
SELECT 
    ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) as 'Size (MB)'
FROM information_schema.tables
WHERE table_schema = 'if0_40961944_onecircle';

-- Get table counts
SELECT 
    TABLE_NAME,
    TABLE_ROWS as 'Row Count'
FROM information_schema.tables
WHERE table_schema = 'if0_40961944_onecircle'
ORDER BY TABLE_ROWS DESC;

-- Get all tables
SELECT TABLE_NAME 
FROM information_schema.tables 
WHERE table_schema = 'if0_40961944_onecircle'
ORDER BY TABLE_NAME;
```

---

### Find User by Email
```sql
SELECT * FROM users 
WHERE email = 'irfan.shah@example.com';
```

---

### Find User by Username
```sql
SELECT * FROM users 
WHERE username = 'irfan.shah';
```

---

### Update User Profile
```sql
UPDATE users 
SET display_name = 'New Name',
    bio = 'New bio text',
    updated_at = NOW()
WHERE id = 1;
```

---

### Check User Friends
```sql
SELECT * FROM friendships 
WHERE user_id = 1 OR friend_id = 1;
```

---

### Check User Posts
```sql
SELECT id, content, created_at FROM posts 
WHERE user_id = 1 
ORDER BY created_at DESC;
```

---

### Check User Comments
```sql
SELECT id, content, post_id, created_at FROM comments 
WHERE user_id = 1 
ORDER BY created_at DESC;
```

---

### Get Database Schema (Table Structure)
```sql
SELECT * FROM INFORMATION_SCHEMA.COLUMNS 
WHERE TABLE_SCHEMA = 'if0_40961944_onecircle' 
ORDER BY TABLE_NAME, ORDINAL_POSITION;
```

---

### Check for Duplicate Emails
```sql
SELECT email, COUNT(*) as count 
FROM users 
GROUP BY email 
HAVING count > 1;
```

---

### Verify All Critical Tables Exist
```sql
SELECT 
    IF((SELECT COUNT(*) FROM information_schema.tables 
        WHERE table_schema='if0_40961944_onecircle' 
        AND table_name='users') > 0, '✓ users', '✗ users missing') as users_check,
    IF((SELECT COUNT(*) FROM information_schema.tables 
        WHERE table_schema='if0_40961944_onecircle' 
        AND table_name='posts') > 0, '✓ posts', '✗ posts missing') as posts_check,
    IF((SELECT COUNT(*) FROM information_schema.tables 
        WHERE table_schema='if0_40961944_onecircle' 
        AND table_name='comments') > 0, '✓ comments', '✗ comments missing') as comments_check;
```

---

## Quick Reference Commands

### Get Everything Ready
```sql
-- Check connection
SELECT 1 AS test;

-- Import schema (if needed)
-- Run public/onecircle-schema.sql

-- Insert users (if needed)
-- Run the INSERT statement above

-- Verify
SELECT COUNT(*) as users_count FROM users;
SELECT COUNT(*) as posts_count FROM posts;
SELECT COUNT(*) as comments_count FROM comments;
```

---

## Testing Registration Flow

### 1. Check Database Before Registration
```sql
SELECT COUNT(*) as user_count FROM users;
```

### 2. Check Email Availability
```sql
SELECT * FROM users WHERE email = 'newuser@example.com';
-- Should return nothing if email is available
```

### 3. After Registration, Verify User
```sql
SELECT id, username, email, display_name FROM users 
WHERE email = 'newuser@example.com';
```

---

## Common Issues & SQL Solutions

### Issue: Can't Register - "Email Already Exists"
```sql
-- Check if email exists
SELECT COUNT(*) FROM users WHERE email = 'your-email@example.com';

-- If exists, delete it to reuse
DELETE FROM users WHERE email = 'your-email@example.com';
```

### Issue: Can't Login - User Not Found
```sql
-- Check if user exists
SELECT * FROM users WHERE username = 'your-username';

-- Or by email
SELECT * FROM users WHERE email = 'your-email@example.com';
```

### Issue: Too Many Users, Start Fresh
```sql
-- Delete all users
DELETE FROM users;
DELETE FROM posts;
DELETE FROM comments;

-- Reset IDs
ALTER TABLE users AUTO_INCREMENT = 1;
ALTER TABLE posts AUTO_INCREMENT = 1;
ALTER TABLE comments AUTO_INCREMENT = 1;

-- Re-import users if needed
-- Run the INSERT statement above
```

---

## Data Verification Queries

```sql
-- Full system check
SELECT 
    (SELECT COUNT(*) FROM users) as total_users,
    (SELECT COUNT(*) FROM posts) as total_posts,
    (SELECT COUNT(*) FROM comments) as total_comments,
    (SELECT COUNT(*) FROM reactions) as total_reactions,
    (SELECT COUNT(*) FROM friendships) as total_friendships,
    (SELECT COUNT(*) FROM messages) as total_messages,
    (SELECT COUNT(*) FROM notifications) as total_notifications;

-- Top users by posts
SELECT username, COUNT(*) as post_count 
FROM users 
LEFT JOIN posts ON users.id = posts.user_id
GROUP BY users.id
ORDER BY post_count DESC;

-- Most commented posts
SELECT p.id, p.content, COUNT(*) as comment_count 
FROM posts p 
LEFT JOIN comments c ON p.id = c.post_id
GROUP BY p.id
ORDER BY comment_count DESC;
```

---

## Backup & Restore

### Backup Database
```bash
# Export database to file
mysqldump -h sql211.infinityfree.com \
          -u if0_40961944 \
          -p if0_40961944_onecircle > backup.sql

# When prompted, enter: EhKAh6wwKO
```

### Restore from Backup
```bash
# Import from backup file
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle < backup.sql

# When prompted, enter: EhKAh6wwKO
```

---

## Performance Queries

```sql
-- Check slow queries
SHOW VARIABLES LIKE 'slow_query%';

-- Check current connections
SHOW PROCESSLIST;

-- Check table sizes
SELECT 
    TABLE_NAME,
    ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024, 2) as 'Size (MB)'
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'if0_40961944_onecircle'
ORDER BY (DATA_LENGTH + INDEX_LENGTH) DESC;
```

---

## Notes

- All SQL commands are tested and ready to use
- Copy entire command and paste into phpmyadmin SQL tab
- Or paste into MySQL CLI after connecting
- Use semicolon (;) to end statements
- Comments start with `--`

---

**Last Updated:** July 26, 2026
**Version:** 1.0.0
