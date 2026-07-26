# OneCircle - Quick Start Guide

Get OneCircle running in 5 minutes!

## ⚡ Quick Setup

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Import Database Schema
- Go to: `sql211.infinityfree.com/phpmyadmin`
- Login with:
  - Username: `if0_40961944`
  - Password: `EhKAh6wwKO`
- Select database: `if0_40961944_onecircle`
- Import file: `public/onecircle-schema.sql`

### 3. Run Development Server
```bash
pnpm dev
```

Visit: `http://localhost:3000`

---

## 🎯 First Steps

### Sign Up
1. Click "Sign Up" button
2. Enter your details:
   - First Name
   - Last Name
   - Email
   - Password
3. Click "Sign Up Now"

### Create a Post
1. Type in the "What's on your mind" box
2. Click post action buttons (Photos, Feeling, Check in)
3. Click "Post" button

### Like a Post
1. See posts on your feed
2. Click the "❤️ Like" button
3. See the like count increase

### Add a Comment
1. Click "💬 Comment" on any post
2. Type your comment
3. Hit "Comment"

### Add a Friend
1. Go to search
2. Find a user
3. Click "Add Friend"
4. User receives friend request
5. Accept to become friends

---

## 📁 File Locations

| What | Where |
|------|-------|
| Database Config | `.env.local` |
| Database Schema | `public/onecircle-schema.sql` |
| Frontend Code | `components/`, `app/` |
| API Routes | `app/api/` |
| Authentication | `lib/auth.ts` |
| Database Connection | `lib/db.ts` |

---

## 🔑 Key Features

### ✅ Implemented
- User authentication (register/login)
- Create & view posts
- Like posts with reactions
- Comment on posts
- Friend requests
- User profiles
- Search (users, posts, hashtags)
- Messages (API ready)
- Notifications (API ready)

### 🔜 Coming Soon
- Real-time chat with WebSockets
- Story feature (24-hour posts)
- Groups/Circles
- Events
- Albums & Photos
- Admin dashboard

---

## 🔐 Database Info

**Host:** `sql211.infinityfree.com`
**Port:** `3306`
**Database:** `if0_40961944_onecircle`
**Username:** `if0_40961944`
**Password:** `EhKAh6wwKO`

### Main Tables
- `users` - User accounts
- `posts` - User posts
- `comments` - Post comments
- `post_likes` - Post reactions
- `friendships` - Friend connections
- `messages` - Direct messages
- `notifications` - User notifications

---

## 🚀 API Endpoints

### Public
```
POST   /api/auth/register
POST   /api/auth/login
GET    /api/posts
GET    /api/users/{id}
GET    /api/search
```

### Protected (require token)
```
POST   /api/posts
POST   /api/posts/{id}/like
POST   /api/posts/{id}/comments
GET    /api/friends
POST   /api/friends
GET    /api/messages
POST   /api/messages
```

---

## 🛠 Development Commands

```bash
# Start dev server
pnpm dev

# Build for production
pnpm build

# Start production build
pnpm start

# Run linting
pnpm lint

# Format code
pnpm format
```

---

## 📝 Create API Request

### Using Fetch
```javascript
const response = await fetch('/api/posts', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${localStorage.getItem('token')}`,
  },
  body: JSON.stringify({
    content: 'Hello world!',
    privacy: 'public',
  }),
});

const data = await response.json();
console.log(data);
```

### Using cURL
```bash
curl -X POST http://localhost:3000/api/posts \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"content":"Hello world!","privacy":"public"}'
```

---

## 🔍 Debug Tips

### Check Console
Open browser DevTools (F12) and look for errors

### View API Response
```javascript
// In browser console
const token = localStorage.getItem('token');
fetch('/api/posts/1', {
  headers: { 'Authorization': `Bearer ${token}` }
}).then(r => r.json()).then(d => console.log(d));
```

### Check Database
1. Go to `sql211.infinityfree.com/phpmyadmin`
2. Browse tables directly
3. View data in real-time

### View Server Logs
```bash
pnpm dev
# Logs appear in terminal
```

---

## 📱 Test Different Scenarios

### Create Multiple Accounts
1. Sign up with email 1
2. Logout
3. Sign up with email 2
4. Search for user 1
5. Send friend request

### Test Posts & Comments
1. Login with account 1
2. Create a post
3. Logout
4. Login with account 2
5. Like the post
6. Add a comment

### Test Friendships
1. Login with account 1
2. Go to friends (pending requests)
3. Logout
4. Login with account 2
5. Search for account 1
6. Send friend request
7. Logout
8. Login with account 1
9. Accept friend request

---

## 🎨 Customize

### Change Colors
Edit `app/globals.css`:
```css
:root {
  --primary: #2563eb; /* Blue */
  --secondary: #64748b; /* Gray */
}
```

### Change Branding
Edit `app/layout.tsx`:
```tsx
export const metadata = {
  title: 'OneCircle - Social Media',
  description: 'Connect with your circle',
};
```

### Add New Features
1. Create API route in `app/api/`
2. Create React component in `components/`
3. Use in pages under `app/`

---

## 📊 User Roles

- **Regular User** - Default role
- **Admin** - Can moderate content (future)
- **Verified** - Verified badge (future)

---

## 🔔 Notifications

Available notification types:
- `friend_request` - Friend request sent
- `post_like` - Someone liked your post
- `post_comment` - Someone commented
- `comment_like` - Someone liked your comment
- `message` - New direct message
- `follow` - Someone followed you

---

## 🚀 Deploy to InfinityFree

1. Build locally: `pnpm build`
2. Upload files via FTP to `/htdocs`
3. Update `.env.local` with production domain
4. Restart Node.js via control panel

See `DEPLOYMENT.md` for detailed instructions.

---

## 💡 Pro Tips

1. **Use incognito windows** for testing multiple accounts
2. **Check browser DevTools** for API errors
3. **Monitor terminal logs** for server errors
4. **Enable Redux DevTools** for state debugging
5. **Use Postman** to test API endpoints

---

## ❓ FAQ

**Q: How do I reset the database?**
A: Delete tables in phpMyAdmin and re-import the schema

**Q: How do I add a user manually?**
A: Use phpMyAdmin → Insert row in `users` table

**Q: How do I change the JWT secret?**
A: Update `JWT_SECRET` in `.env.local`

**Q: How do I enable debug logging?**
A: Add `DEBUG=*` to `.env.local` and restart

**Q: Can I use SQLite instead of MySQL?**
A: Not currently, MySQL is required for InfinityFree

---

## 📞 Need Help?

1. Check `API_DOCUMENTATION.md` for endpoints
2. Review `SETUP.md` for detailed setup
3. Check `DEPLOYMENT.md` for deployment
4. Look at error messages in terminal/console
5. Review database schema in `public/onecircle-schema.sql`

---

## 🎓 Next Steps

1. ✅ Setup complete
2. Create test accounts
3. Test all features
4. Customize branding
5. Add more features
6. Deploy to production
7. Monitor and maintain

Happy coding! 🚀
