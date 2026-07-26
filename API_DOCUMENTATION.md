# OneCircle API Documentation

Complete API reference for OneCircle Social Media Platform.

## Base URL
```
http://localhost:3000/api
# or
https://yourdomain.com/api
```

## Authentication

All protected endpoints require a JWT token in the Authorization header:

```
Authorization: Bearer <JWT_TOKEN>
```

The token is obtained from login/register endpoints and should be stored in localStorage.

---

## Authentication Endpoints

### 1. Register User

**Endpoint:** `POST /auth/register`

**Public:** Yes

**Request Body:**
```json
{
  "firstName": "John",
  "lastName": "Doe",
  "email": "john@example.com",
  "password": "password123",
  "confirmPassword": "password123"
}
```

**Success Response (201):**
```json
{
  "message": "Registration successful",
  "token": "eyJhbGc...",
  "user": {
    "id": 1,
    "firstName": "John",
    "lastName": "Doe",
    "email": "john@example.com"
  }
}
```

**Error Responses:**
- `400` - Validation error
- `500` - Server error

---

### 2. Login User

**Endpoint:** `POST /auth/login`

**Public:** Yes

**Request Body:**
```json
{
  "email": "john@example.com",
  "password": "password123"
}
```

**Success Response (200):**
```json
{
  "message": "Login successful",
  "token": "eyJhbGc...",
  "user": {
    "id": 1,
    "firstName": "John",
    "lastName": "Doe",
    "email": "john@example.com"
  }
}
```

**Error Responses:**
- `401` - Invalid credentials
- `500` - Server error

---

## Post Endpoints

### 3. Get All Posts

**Endpoint:** `GET /posts`

**Public:** Yes

**Query Parameters:**
- `page` (optional, default: 1) - Page number
- `limit` (optional, default: 10) - Posts per page

**Success Response (200):**
```json
[
  {
    "id": 1,
    "user_id": 1,
    "content": "This is my first post!",
    "media_url": "https://example.com/image.jpg",
    "privacy": "public",
    "likes_count": 5,
    "comments_count": 2,
    "first_name": "John",
    "last_name": "Doe",
    "avatar_url": "https://example.com/avatar.jpg",
    "created_at": "2026-07-26T10:00:00Z"
  }
]
```

---

### 4. Create Post

**Endpoint:** `POST /posts`

**Protected:** Yes (requires auth token)

**Request Body:**
```json
{
  "content": "This is my first post!",
  "mediaUrl": "https://example.com/image.jpg",
  "privacy": "public"
}
```

**Success Response (201):**
```json
{
  "message": "Post created successfully",
  "postId": 1
}
```

**Error Responses:**
- `400` - Missing required fields
- `401` - Unauthorized
- `500` - Server error

---

### 5. Like a Post

**Endpoint:** `POST /posts/{id}/like`

**Protected:** Yes

**Request Body:**
```json
{
  "reactionType": "like"
}
```

**Reaction Types:**
- `like`
- `love`
- `haha`
- `wow`
- `sad`
- `angry`

**Success Response (201 or 200):**
```json
{
  "message": "Post liked"
}
```

---

### 6. Get Post Likes

**Endpoint:** `GET /posts/{id}/like`

**Public:** Yes

**Success Response (200):**
```json
[
  {
    "id": 1,
    "post_id": 1,
    "user_id": 1,
    "reaction_type": "like",
    "first_name": "John",
    "last_name": "Doe",
    "avatar_url": "https://example.com/avatar.jpg",
    "created_at": "2026-07-26T10:00:00Z"
  }
]
```

---

## Comment Endpoints

### 7. Get Post Comments

**Endpoint:** `GET /posts/{id}/comments`

**Public:** Yes

**Success Response (200):**
```json
[
  {
    "id": 1,
    "post_id": 1,
    "user_id": 1,
    "content": "Great post!",
    "media_url": null,
    "parent_comment_id": null,
    "likes_count": 2,
    "first_name": "Jane",
    "last_name": "Smith",
    "avatar_url": "https://example.com/avatar2.jpg",
    "created_at": "2026-07-26T10:05:00Z"
  }
]
```

---

### 8. Create Comment

**Endpoint:** `POST /posts/{id}/comments`

**Protected:** Yes

**Request Body:**
```json
{
  "content": "Great post!",
  "mediaUrl": null,
  "parentCommentId": null
}
```

**Success Response (201):**
```json
{
  "message": "Comment created successfully",
  "commentId": 1
}
```

---

## Friend Endpoints

### 9. Get Friends List

**Endpoint:** `GET /friends`

**Protected:** Yes

**Query Parameters:**
- `status` (optional, default: "accepted") - Filter by status: pending, accepted, blocked

**Success Response (200):**
```json
[
  {
    "id": 2,
    "first_name": "Jane",
    "last_name": "Smith",
    "avatar_url": "https://example.com/avatar2.jpg",
    "bio": "Hello world",
    "status": "accepted",
    "created_at": "2026-07-20T10:00:00Z"
  }
]
```

---

### 10. Send Friend Request

**Endpoint:** `POST /friends`

**Protected:** Yes

**Request Body:**
```json
{
  "friendId": 2
}
```

**Success Response (201):**
```json
{
  "message": "Friend request sent",
  "friendshipId": 1
}
```

**Error Responses:**
- `400` - Friendship already exists
- `401` - Unauthorized
- `500` - Server error

---

## User Endpoints

### 11. Get User Profile

**Endpoint:** `GET /users/{id}`

**Public:** Yes

**Success Response (200):**
```json
{
  "id": 1,
  "first_name": "John",
  "last_name": "Doe",
  "email": "john@example.com",
  "bio": "Software Developer",
  "avatar_url": "https://example.com/avatar.jpg",
  "cover_photo_url": "https://example.com/cover.jpg",
  "birth_date": "1990-01-15",
  "gender": "male",
  "phone": "+1234567890",
  "website": "https://johndoe.com",
  "location": "New York",
  "work": "Tech Company",
  "education": "University",
  "is_verified": false,
  "is_private": false,
  "created_at": "2026-01-01T00:00:00Z",
  "posts_count": 10,
  "friends_count": 50,
  "photos_count": 5
}
```

---

### 12. Update User Profile

**Endpoint:** `PUT /users/{id}`

**Protected:** Yes (must be own profile)

**Request Body:**
```json
{
  "bio": "Updated bio",
  "avatar_url": "https://example.com/new-avatar.jpg",
  "location": "San Francisco",
  "website": "https://newwebsite.com"
}
```

**Success Response (200):**
```json
{
  "message": "Profile updated successfully"
}
```

---

## Message Endpoints

### 13. Get Messages in Conversation

**Endpoint:** `GET /messages`

**Protected:** Yes

**Query Parameters:**
- `conversationId` (required) - ID of the conversation
- `limit` (optional, default: 20) - Number of messages to fetch

**Success Response (200):**
```json
[
  {
    "id": 1,
    "conversation_id": 1,
    "sender_id": 1,
    "content": "Hey, how are you?",
    "media_url": null,
    "is_read": true,
    "read_at": "2026-07-26T10:30:00Z",
    "first_name": "John",
    "last_name": "Doe",
    "avatar_url": "https://example.com/avatar.jpg",
    "created_at": "2026-07-26T10:25:00Z"
  }
]
```

---

### 14. Send Message

**Endpoint:** `POST /messages`

**Protected:** Yes

**Request Body:**
```json
{
  "conversationId": 1,
  "content": "Hey, how are you?",
  "mediaUrl": null,
  "mediaType": null
}
```

**Success Response (201):**
```json
{
  "message": "Message sent",
  "messageId": 1
}
```

---

## Notification Endpoints

### 15. Get Notifications

**Endpoint:** `GET /notifications`

**Protected:** Yes

**Query Parameters:**
- `limit` (optional, default: 20) - Number of notifications
- `unread` (optional) - If "true", only unread notifications

**Success Response (200):**
```json
[
  {
    "id": 1,
    "user_id": 1,
    "actor_id": 2,
    "type": "post_like",
    "content": "Jane liked your post",
    "is_read": false,
    "first_name": "Jane",
    "last_name": "Smith",
    "avatar_url": "https://example.com/avatar2.jpg",
    "created_at": "2026-07-26T10:00:00Z"
  }
]
```

---

### 16. Mark Notification as Read

**Endpoint:** `PUT /notifications`

**Protected:** Yes

**Request Body:**
```json
{
  "notificationId": 1
}
```

**Success Response (200):**
```json
{
  "message": "Notification marked as read"
}
```

---

## Search Endpoints

### 17. Search

**Endpoint:** `GET /search`

**Public:** Yes

**Query Parameters:**
- `q` (required) - Search query (min 2 characters)
- `type` (optional, default: "users") - Filter: "users", "posts", "hashtags", "all"
- `limit` (optional, default: 10) - Results limit

**Success Response (200):**
```json
{
  "query": "john",
  "type": "users",
  "count": 3,
  "results": [
    {
      "id": 1,
      "first_name": "John",
      "last_name": "Doe",
      "avatar_url": "https://example.com/avatar.jpg",
      "bio": "Software Developer"
    }
  ]
}
```

---

## Error Responses

All endpoints return standard error responses:

**400 - Bad Request**
```json
{
  "error": "Invalid request parameters"
}
```

**401 - Unauthorized**
```json
{
  "error": "Invalid token"
}
```

**404 - Not Found**
```json
{
  "error": "Resource not found"
}
```

**500 - Internal Server Error**
```json
{
  "error": "Server error message"
}
```

---

## Rate Limiting

Currently not implemented. Consider adding:
- 100 requests per minute for authenticated users
- 20 requests per minute for unauthenticated users

---

## Pagination

Use `page` and `limit` query parameters for pagination:

```
GET /posts?page=2&limit=10
```

Default limit: 10
Maximum limit: 100

---

## Data Types

### User Object
```typescript
{
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  bio?: string;
  avatar_url?: string;
  cover_photo_url?: string;
  is_verified: boolean;
  is_private: boolean;
  created_at: ISO8601 datetime;
}
```

### Post Object
```typescript
{
  id: number;
  user_id: number;
  content: string;
  media_url?: string;
  media_type?: 'image' | 'video' | 'gif';
  privacy: 'public' | 'friends' | 'only_me';
  likes_count: number;
  comments_count: number;
  created_at: ISO8601 datetime;
}
```

### Comment Object
```typescript
{
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  parent_comment_id?: number;
  likes_count: number;
  created_at: ISO8601 datetime;
}
```

---

## HTTP Status Codes

- `200` - OK
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `404` - Not Found
- `500` - Internal Server Error

---

## Code Examples

### JavaScript/Fetch

```javascript
// Register
const registerResponse = await fetch('/api/auth/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    firstName: 'John',
    lastName: 'Doe',
    email: 'john@example.com',
    password: 'password123',
    confirmPassword: 'password123',
  }),
});

const { token } = await registerResponse.json();
localStorage.setItem('token', token);

// Get Posts
const postsResponse = await fetch('/api/posts?page=1&limit=10');
const posts = await postsResponse.json();

// Create Post (protected)
const createResponse = await fetch('/api/posts', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${localStorage.getItem('token')}`,
  },
  body: JSON.stringify({
    content: 'My new post',
    privacy: 'public',
  }),
});
```

### cURL

```bash
# Register
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "John",
    "lastName": "Doe",
    "email": "john@example.com",
    "password": "password123",
    "confirmPassword": "password123"
  }'

# Get Posts
curl http://localhost:3000/api/posts?page=1

# Create Post (with auth)
curl -X POST http://localhost:3000/api/posts \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "content": "My new post",
    "privacy": "public"
  }'
```

---

## Webhooks (Future)

Planned webhook events:
- `user.created`
- `post.created`
- `post.liked`
- `comment.created`
- `friendship.accepted`
- `message.sent`

---

## Rate Limiting (Future)

Plan to implement Redis-based rate limiting:
- Authenticated: 1000 requests/hour
- Unauthenticated: 100 requests/hour

---

## API Versioning

Current version: `v1`

Future versioning scheme:
- `GET /api/v1/posts`
- `GET /api/v2/posts` (planned)

---

## Support

For API support or questions:
1. Check documentation
2. Review error messages
3. Check database schema
4. Enable debug logging

Debug mode:
```env
DEBUG=onecircle:*
```
