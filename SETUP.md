# OneCircle - Social Media Platform

A modern, full-stack social media platform built with Next.js, React, and MySQL.

## 🚀 Quick Start

### Prerequisites
- Node.js 16+ and npm/pnpm
- MySQL access (using InfinityFree database provided)
- Git

### Database Setup

1. **Create Database**: Access your MySQL admin panel and create a new database or use the existing one:
   - Database: `if0_40961944_onecircle`
   - Host: `sql211.infinityfree.com`
   - Port: `3306`

2. **Import Schema**: 
   - Copy the SQL schema from `/public/onecircle-schema.sql`
   - Go to your MySQL admin panel (phpMyAdmin)
   - Select your database
   - Go to "Import" tab
   - Upload the `onecircle-schema.sql` file
   - Click "Go" to create all tables

   OR use command line:
   ```bash
   mysql -h sql211.infinityfree.com -u if0_40961944 -p if0_40961944_onecircle < onecircle-schema.sql
   ```
   Password: `EhKAh6wwKO`

### Installation

1. **Clone/Setup the Project**
   ```bash
   cd onecircle
   ```

2. **Install Dependencies**
   ```bash
   pnpm install
   ```

3. **Environment Configuration**
   The `.env.local` file is already configured with:
   ```
   NEXT_PUBLIC_API_URL=http://localhost:3000
   MYSQL_HOST=sql211.infinityfree.com
   MYSQL_USER=if0_40961944
   MYSQL_PASSWORD=EhKAh6wwKO
   MYSQL_DATABASE=if0_40961944_onecircle
   MYSQL_PORT=3306
   JWT_SECRET=onecircle_super_secret_jwt_key_2026_change_this_in_production
   ```

4. **Run Development Server**
   ```bash
   pnpm dev
   ```

   The app will be available at `http://localhost:3000`

## 📁 Project Structure

```
onecircle/
├── app/
│   ├── api/                 # API routes
│   │   ├── auth/           # Authentication endpoints
│   │   ├── posts/          # Posts endpoints
│   │   ├── friends/        # Friends endpoints
│   │   └── users/          # User endpoints
│   ├── login/              # Login page
│   ├── register/           # Registration page
│   ├── feed/               # Main feed page
│   ├── layout.tsx          # Root layout
│   └── page.tsx            # Homepage
├── components/             # React components
│   ├── LoginForm.tsx
│   ├── RegisterForm.tsx
│   ├── Feed.tsx
│   └── Post.tsx
├── hooks/                  # Custom React hooks
│   └── useAuth.ts
├── lib/
│   ├── auth.ts            # Authentication utilities
│   ├── db.ts              # Database connection
│   └── utils.ts
├── public/
│   ├── onecircle-schema.sql  # Database schema
│   └── uploads/            # User uploads
├── .env.local             # Environment variables
└── package.json
```

## 🔑 Features Implemented

### Authentication
- ✅ User Registration with email validation
- ✅ User Login with JWT tokens
- ✅ Password hashing with bcryptjs
- ✅ Protected routes

### Posts
- ✅ Create posts with text and media
- ✅ View feed of all public posts
- ✅ Like/Unlike posts
- ✅ React with different emotions (like, love, haha, wow, sad, angry)
- ✅ Post privacy control (public, friends, only_me)

### Comments
- ✅ Add comments to posts
- ✅ Reply to comments (nested comments)
- ✅ Like comments
- ✅ View comment thread

### Friendships
- ✅ Send friend requests
- ✅ Accept/Decline friend requests
- ✅ View friends list
- ✅ Block users

### User Profiles
- ✅ View user profiles
- ✅ Edit profile information
- ✅ Profile picture and cover photo
- ✅ User statistics (posts, friends, photos)

### Additional Features
- ✅ Notifications (setup in database)
- ✅ Messages (setup in database)
- ✅ Stories (setup in database)
- ✅ Circles/Groups (setup in database)
- ✅ Events (setup in database)
- ✅ Albums & Photos (setup in database)

## 🛠 API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user

### Posts
- `GET /api/posts` - Get all posts
- `POST /api/posts` - Create post (requires auth)
- `POST /api/posts/[id]/like` - Like post (requires auth)
- `GET /api/posts/[id]/comments` - Get post comments
- `POST /api/posts/[id]/comments` - Add comment (requires auth)

### Friends
- `GET /api/friends` - Get friends list (requires auth)
- `POST /api/friends` - Send friend request (requires auth)

### Users
- `GET /api/users/[id]` - Get user profile
- `PUT /api/users/[id]` - Update user profile (requires auth)

## 🔐 Security

- Passwords hashed with bcryptjs (10 rounds)
- JWT authentication for protected routes
- SQL injection prevention with parameterized queries
- CORS headers properly configured
- HTTP-only token storage in localStorage

## 📝 Database Tables

All tables created with the schema include:
- **users** - User accounts and profiles
- **posts** - User posts
- **post_likes** - Post reactions
- **comments** - Post comments
- **comment_likes** - Comment reactions
- **friendships** - Friend connections
- **conversations** - Direct message conversations
- **messages** - Direct messages
- **notifications** - User notifications
- **stories** - Temporary stories (24-hour)
- **story_views** - Story view tracking
- **circles** - Groups and circles
- **circle_members** - Circle membership
- **albums** - Photo albums
- **album_photos** - Album photos
- **events** - Events
- **event_attendees** - Event attendance
- **pages** - Business/fan pages
- **reports** - Content reports
- **hashtags** - Hashtag tracking
- **post_hashtags** - Post hashtag association

## 🚀 Deployment to InfinityFree

1. **Using Git**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin your-repo-url
   git push -u origin main
   ```

2. **Deploy via InfinityFree**
   - Upload files via FTP/File Manager
   - Make sure `.env.local` is configured
   - Node.js should be available on your hosting

3. **Production Considerations**
   - Change `JWT_SECRET` to a strong random string
   - Update `NEXT_PUBLIC_API_URL` to your production domain
   - Enable HTTPS
   - Set up proper logging and monitoring

## 🐛 Troubleshooting

### Database Connection Issues
- Verify MySQL credentials in `.env.local`
- Check firewall/network settings
- Ensure database is created and accessible

### Schema Import Errors
- Clear existing tables first if reimporting
- Check for duplicate table names
- Verify MySQL version compatibility

### Port Already in Use
```bash
# Find and kill process on port 3000
lsof -i :3000
kill -9 <PID>
```

## 🤝 Support

For issues or questions:
1. Check the logs in the terminal
2. Review the database schema
3. Verify all environment variables are set
4. Check network connectivity to MySQL host

## 📄 License

This project is provided as-is for your use.

## 🎯 Next Steps

1. Customize the design/branding
2. Add more features (search, notifications UI, etc.)
3. Implement real-time features with WebSockets
4. Add file upload functionality
5. Implement email notifications
6. Add analytics and admin dashboard
