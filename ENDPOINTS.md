# OneCircle - Complete API Endpoints Reference

## Quick Reference

### Base URL
- Development: `http://localhost:3000/api`
- Production: `https://yourdomain.com/api`

### Authentication Header (Protected Routes)
```
Authorization: Bearer <JWT_TOKEN>
```

---

## 📋 All Endpoints

### Authentication (2 endpoints)

| Method | Endpoint | Protected | Description |
|--------|----------|-----------|-------------|
| `POST` | `/auth/register` | ❌ | Register new user |
| `POST` | `/auth/login` | ❌ | Login user |

### Posts (5 endpoints)

| Method | Endpoint | Protected | Description |
|--------|----------|-----------|-------------|
| `GET` | `/posts` | ❌ | Get all public posts |
| `POST` | `/posts` | ✅ | Create new post |
| `POST` | `/posts/{id}/like` | ✅ | Like/unlike post |
| `GET` | `/posts/{id}/like` | ❌ | Get post likes |
| `GET` | `/posts/{id}/comments` | ❌ | Get post comments |

### Comments (1 endpoint)

| Method | Endpoint | Protected | Description |
|--------|----------|-----------|-------------|
| `POST` | `/posts/{id}/comments` | ✅ | Add comment to post |

### Friends (2 endpoints)

| Method | Endpoint | Protected | Description |
|--------|----------|-----------|-------------|
| `GET` | `/friends` | ✅ | Get friends list |
| `POST` | `/friends` | ✅ | Send friend request |

### Users (2 endpoints)

| Method | Endpoint | Protected | Description |
|--------|----------|-----------|-------------|
| `GET` | `/users/{id}` | ❌ | Get user profile |
| `PUT` | `/users/{id}` | ✅ | Update user profile |

### Messages (2 endpoints)

| Method | Endpoint | Protected | Description |
|--------|----------|-----------|-------------|
| `GET` | `/messages` | ✅ | Get conversation messages |
| `POST` | `/messages` | ✅ | Send message |

### Notifications (2 endpoints)

| Method | Endpoint | Protected | Description |
|--------|----------|-----------|-------------|
| `GET` | `/notifications` | ✅ | Get notifications |
| `PUT` | `/notifications` | ✅ | Mark notification as read |

### Search (1 endpoint)

| Method | Endpoint | Protected | Description |
|--------|----------|-----------|-------------|
| `GET` | `/search` | ❌ | Search users/posts/hashtags |

---

## 📊 Total Endpoints: 18

### By Category
- Authentication: 2
- Posts: 5
- Comments: 1
- Friends: 2
- Users: 2
- Messages: 2
- Notifications: 2
- Search: 1

### By Protection
- Public: 10
- Protected: 8

---

## 🔄 Common Query Parameters

### Pagination
```
?page=1&limit=10
```

### Filtering
```
?status=pending
?type=users
?unread=true
```

### Search
```
?q=search_term&type=users&limit=10
```

---

## 📝 Example Usage

### cURL
```bash
# Register
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"firstName":"John","lastName":"Doe","email":"john@example.com","password":"pass123","confirmPassword":"pass123"}'

# Get Posts
curl http://localhost:3000/api/posts?page=1&limit=10

# Create Post (Protected)
curl -X POST http://localhost:3000/api/posts \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"content":"Hello world!","privacy":"public"}'

# Search
curl "http://localhost:3000/api/search?q=john&type=users"
```

### JavaScript/Fetch
```javascript
// Login
const loginRes = await fetch('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'john@example.com', password: 'pass123' })
});
const { token } = await loginRes.json();

// Get Posts
const postsRes = await fetch('/api/posts');
const posts = await postsRes.json();

// Create Post
const postRes = await fetch('/api/posts', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  },
  body: JSON.stringify({ content: 'Hello!', privacy: 'public' })
});
```

---

## 🚀 Deployment Endpoints

When deployed, update base URL:

```
Production: https://yourdomain.com/api

Environment Variable:
NEXT_PUBLIC_API_URL=https://yourdomain.com
```

---

## 📚 Full Documentation

See `API_DOCUMENTATION.md` for:
- Detailed endpoint specifications
- Request/response examples
- Error handling
- Data types
- Rate limiting info

---

## ✅ Quick Health Check

```bash
# Check if API is running
curl http://localhost:3000/api/posts

# Should return posts array (possibly empty on new install)
# If you see an error, check:
# 1. Server is running (pnpm dev)
# 2. Database is connected
# 3. .env.local has correct credentials
```

---

Last Updated: July 26, 2026
Total Routes: 18
Status: Production Ready ✅
