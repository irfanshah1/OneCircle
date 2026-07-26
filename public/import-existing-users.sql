-- ============================================
-- OneCircle - Import Existing Users
-- ============================================
-- This file contains the SQL to import existing users from your previous database
-- Run this AFTER the main schema (onecircle-schema.sql) has been imported
-- 
-- Steps:
-- 1. Go to phpmyadmin
-- 2. Select your database (if0_40961944_onecircle)
-- 3. Go to SQL tab
-- 4. Paste this entire content and execute
-- ============================================

-- Clear existing users if needed (optional - comment out if you want to keep them)
-- TRUNCATE TABLE users;
-- TRUNCATE TABLE posts;
-- TRUNCATE TABLE comments;

-- ============================================
-- EXISTING USERS (From your previous database)
-- ============================================

INSERT INTO `users` (`id`, `username`, `email`, `password_hash`, `display_name`, `bio`, `avatar_url`, `avatar_position_x`, `avatar_position_y`, `cover_url`, `cover_position_x`, `cover_position_y`, `pinned_post_id`, `role`, `status`, `is_private`, `friend_request_privacy`, `avatar_privacy`, `cover_privacy`, `bio_privacy`, `friends_list_privacy`, `accept_follow_requests`, `is_verified`, `verified_at`, `message_privacy`, `email_verified_at`, `last_login_at`, `last_active_at`, `created_at`, `updated_at`) VALUES
(1, 'admin', 'irfanurrahman096@gmail.com', '$2y$10$v6ZXiSdnUKuDH2Ued88yf.yG9dEXDOS2MpB4XQxCdNF03Ht/vqxtO', 'OneCircle Admin', 'Keeping the circle running smoothly.', '/uploads/avatars/8ec8af41b9767423cb4bd9cdde0c9a7c.jpg', '50.00', '50.00', '/uploads/covers/3ec50bfefd112f1c471763c3bdafa0c3.png', '50.00', '79.53', NULL, 'admin', 'active', 0, 'everyone', 'public', 'public', 'public', 'public', 0, 1, '2026-07-25 05:11:39', 'everyone', '2026-07-24 09:15:58', '2026-07-25 16:40:59', '2026-07-25 19:09:13', '2026-07-24 09:15:58', '2026-07-25 19:09:13'),
(6, 'tanhatahsin06', 'tanhatahsin06@gmail.com', '$2y$10$wSZaa9o3QEkOe7lqK63zzekWqzhMhhCLn5aEp/yTMRs5yfUwwGndO', 'Tanha Tahsin Rodoshi', NULL, NULL, '50.00', '50.00', NULL, '50.00', '50.00', NULL, 'user', 'active', 0, 'everyone', 'public', 'public', 'public', 'public', 0, 0, NULL, 'everyone', NULL, '2026-07-25 17:52:22', '2026-07-25 17:53:25', '2026-07-24 11:12:18', '2026-07-25 17:53:25'),
(7, 'irfan.shah', 'irfanroman096@gmail.com', '$2y$10$etLtdiZ5QPlWmbgz6MxQSughkUl0pZEP38fVXpSNrx7naCOL0z9AS', 'Shah Md Irfanur Rahman', 'CSE - 24 (MIST)\r\nACC - 23\r\nBAFSK - 21', '/uploads/avatars/e892ac678d5860ef88b3e7f31beac046.jpg', '50.00', '50.00', NULL, '50.00', '50.00', NULL, 'user', 'active', 1, 'friends_of_friends', 'public', 'public', 'public', 'friends', 0, 1, '2026-07-25 05:42:57', 'friends_of_friends', NULL, '2026-07-25 18:57:04', '2026-07-25 19:01:24', '2026-07-24 11:13:05', '2026-07-25 19:01:24'),
(8, 'bayezidirfan', 'bayezidirfan@gmail.com', '$2y$10$yfoHprnhmczvOidywUwgueJNG55/BGoayEHjqV0iTVB0H1RCHFyTO', 'Bayezid', NULL, NULL, '50.00', '50.00', NULL, '50.00', '50.00', NULL, 'user', 'active', 0, 'everyone', 'public', 'public', 'public', 'public', 0, 0, NULL, 'everyone', NULL, '2026-07-25 09:17:34', '2026-07-25 09:17:34', '2026-07-25 05:45:10', '2026-07-25 09:17:34');

-- ============================================
-- Verify Import
-- ============================================

-- Check how many users were imported
SELECT COUNT(*) as total_users FROM users;

-- List all imported users
SELECT id, username, email, display_name, role FROM users ORDER BY id;

-- ============================================
-- Notes:
-- ============================================
-- 1. Passwords are already hashed (bcrypt format)
-- 2. Users can login with their existing credentials
-- 3. All user data (bio, avatar, settings) is preserved
-- 4. You can add more users using the INSERT statement format above
-- 5. Make sure email addresses are unique
-- ============================================
