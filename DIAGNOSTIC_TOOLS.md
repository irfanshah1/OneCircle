# 🔧 Diagnostic Tools & Commands

## Quick Diagnostic Commands

### 1. Health Check (Fastest)
```bash
curl http://localhost:3000/api/health/check | jq
```
**Shows:** Database connection status, all tables, user/post/comment counts

---

### 2. Verify Setup Script
```bash
node verify-setup.js
```
**Shows:** Environment variables, database config, Node version, dependencies

---

### 3. Migrate Users Script
```bash
node scripts/migrate-users.js
```
**Shows:** All imported users, connection status, final user count

---

## Complete Diagnostic Toolkit

### A. Database Connection Tests

#### Test 1: API Health Check
```bash
curl http://localhost:3000/api/health/check | jq '.'
```

Expected output:
```json
{
  "status": "healthy",
  "database": {
    "connected": true,
    "message": "Database connection successful",
    "dbVersion": "11.4.12-MariaDB",
    "tables": [...],
    "details": {
      "criticalTablesOK": true
    }
  }
}
```

#### Test 2: Direct MySQL Connection
```bash
# Via MySQL CLI
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle \
      -e "SELECT 1;"

# When prompted, password: EhKAh6wwKO
```

Expected output: `1`

#### Test 3: Node Script Test
```bash
node scripts/migrate-users.js
```

If successful, shows: `✅ Connected to database`

---

### B. Database Structure Tests

#### Check All Tables
```sql
-- In phpmyadmin SQL tab or MySQL CLI:
SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES 
WHERE TABLE_SCHEMA = 'if0_40961944_onecircle';
```

#### Check Critical Tables
```sql
SELECT 
    TABLE_NAME,
    TABLE_ROWS as 'Row Count'
FROM INFORMATION_SCHEMA.TABLES 
WHERE TABLE_SCHEMA = 'if0_40961944_onecircle'
AND TABLE_NAME IN ('users', 'posts', 'comments');
```

#### Check Database Size
```sql
SELECT 
    ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) as 'Size (MB)'
FROM INFORMATION_SCHEMA.TABLES 
WHERE TABLE_SCHEMA = 'if0_40961944_onecircle';
```

---

### C. User & Data Tests

#### List All Users
```bash
# Via MySQL
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle \
      -e "SELECT id, username, email, role FROM users;"
```

#### Count Records
```bash
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle \
      -e "SELECT 
          (SELECT COUNT(*) FROM users) as users,
          (SELECT COUNT(*) FROM posts) as posts,
          (SELECT COUNT(*) FROM comments) as comments;"
```

#### Find User by Email
```bash
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle \
      -e "SELECT * FROM users WHERE email = 'irfan.shah';"
```

---

### D. API Endpoint Tests

#### Test Registration Endpoint
```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Test",
    "lastName": "User",
    "email": "test.diagnostic@example.com",
    "password": "TestPassword123",
    "confirmPassword": "TestPassword123"
  }' | jq
```

#### Test Login Endpoint
```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@example.com",
    "password": "AdminPassword123"
  }' | jq
```

#### Test Get Posts
```bash
curl http://localhost:3000/api/posts | jq
```

#### Test Search
```bash
curl "http://localhost:3000/api/search?q=admin&type=users" | jq
```

---

### E. Environment Diagnostic

#### Check .env.local
```bash
cat .env.local | grep -E "DB_|JWT_"
```

#### Check Node Version
```bash
node --version
npm --version
pnpm --version
```

#### Check Environment
```bash
echo "NODE_ENV: $NODE_ENV"
echo "Hostname: $(hostname)"
echo "Platform: $(uname -s)"
```

---

### F. Dev Server Diagnostic

#### Check if Server is Running
```bash
# Check port 3000
lsof -i :3000

# or
netstat -an | grep 3000

# or check process
ps aux | grep "pnpm dev"
```

#### Check Server Logs
```bash
# Run in terminal where pnpm dev is running
# Look for errors like:
# - ECONNREFUSED (can't connect to DB)
# - ENOTFOUND (DNS resolution failed)
# - Authentication failed
```

#### Restart Server
```bash
# Stop current server (Ctrl+C)
# Clear cache
rm -rf .next

# Restart
pnpm dev
```

---

### G. Complete Diagnostic Sequence

Run these in order:

```bash
# 1. Check environment
echo "=== Environment ==="
node --version
pnpm --version

# 2. Check configuration
echo -e "\n=== Configuration ==="
cat .env.local | grep DB_

# 3. Test database
echo -e "\n=== Database Connection ==="
curl -s http://localhost:3000/api/health/check | jq '.database'

# 4. Test operations
echo -e "\n=== Database Operations ==="
curl -s http://localhost:3000/api/health/check | jq '.operations'

# 5. Test API
echo -e "\n=== API Tests ==="
curl -s http://localhost:3000/api/posts | jq '.' | head -20

# 6. Test registration
echo -e "\n=== Registration Test ==="
curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d "{
    \"firstName\": \"Diagnostic\",
    \"lastName\": \"Test\",
    \"email\": \"diag-$(date +%s)@test.com\",
    \"password\": \"TestPass123\",
    \"confirmPassword\": \"TestPass123\"
  }" | jq '.success'
```

---

### H. Troubleshooting Commands

#### If registration fails:
```bash
# Check database
curl http://localhost:3000/api/health/check | jq '.database'

# Check if email exists
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle \
      -e "SELECT COUNT(*) FROM users WHERE email = 'your-email@example.com';"
```

#### If database fails:
```bash
# Test connection
mysql -h sql211.infinityfree.com -u if0_40961944 -p

# Check credentials
cat .env.local | grep -E "DB_HOST|DB_USER|DB_PASSWORD|DB_NAME"

# Verify in phpmyadmin
# https://sql211.infinityfree.com/phpmyadmin
```

#### If server won't start:
```bash
# Kill process on port 3000
lsof -i :3000 | tail -1 | awk '{print $2}' | xargs kill -9

# Clear next cache
rm -rf .next

# Reinstall dependencies
rm -rf node_modules
pnpm install

# Restart
pnpm dev
```

---

### I. Performance Diagnostics

#### Database Query Performance
```sql
-- Show slow query log status
SHOW VARIABLES LIKE 'slow_query%';

-- Show processes currently running
SHOW PROCESSLIST;

-- Check index usage
SELECT * FROM sys.schema_unused_indexes;
```

#### Connection Pool Status
```bash
# Check MySQL max connections
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle \
      -e "SHOW STATUS LIKE 'Threads%';"
```

---

### J. Browser Console Diagnostics

Open browser console (F12) and check for:

#### JavaScript Errors
```javascript
// In browser console:
console.log('API URL:', process.env.NEXT_PUBLIC_API_URL)
console.log('Token:', localStorage.getItem('token'))
```

#### Network Errors
```
Look for failed requests in Network tab
Check response status codes
Look for CORS errors
```

#### Local Storage
```javascript
// Check stored data
console.log(localStorage)
console.log(localStorage.getItem('token'))
console.log(localStorage.getItem('user'))
```

---

## Summary of Tools

| Tool | Command | What It Checks |
|------|---------|---|
| Health Check API | `curl .../api/health/check` | DB connection, tables, data counts |
| Verify Setup | `node verify-setup.js` | Environment, config, Node version |
| Migrate Users | `node scripts/migrate-users.js` | Users import, DB connection |
| Manual MySQL | `mysql -h ... -u ... -p` | Direct database access |
| PhpMyAdmin | https://sql211.infinityfree.com/phpmyadmin | Web interface |
| Browser Console | F12 in browser | Frontend errors, network, storage |
| Dev Server Logs | Terminal running `pnpm dev` | Backend errors, API logs |

---

## When to Use Each

### Use Health Check if:
- Need quick status
- Want to check if API is responding
- Need to know database connection status

### Use MySQL CLI if:
- Health check fails
- Need direct database access
- Want to run SQL queries
- Need to troubleshoot connection

### Use PhpMyAdmin if:
- Don't have MySQL CLI installed
- Want visual database interface
- Need to import/export data

### Use Browser Console if:
- Registration form not submitting
- Tokens not being stored
- Network requests failing
- Frontend errors

### Use Dev Server Logs if:
- API endpoints returning errors
- Backend crashing
- Authentication failing
- Database operations failing

---

## Red Flags to Watch For

### Database Issues
- ❌ `ECONNREFUSED` = Server not running or port wrong
- ❌ `ENOTFOUND` = Host/domain name not found
- ❌ `ER_ACCESS_DENIED_ERROR` = Wrong credentials
- ❌ `Table doesn't exist` = Schema not imported

### API Issues
- ❌ `CORS error` = Frontend/backend origin mismatch
- ❌ `401 Unauthorized` = Missing or invalid JWT
- ❌ `400 Bad Request` = Invalid request data
- ❌ `500 Internal Server Error` = Backend crash

### Frontend Issues
- ❌ Form not submitting = JavaScript error
- ❌ Network error = API not responding
- ❌ Infinite loading = Request timeout
- ❌ Blank page = Rendering error

---

## Master Diagnostic Command

Run this one command for everything:

```bash
# Save as: run-diagnostics.sh
#!/bin/bash
echo "=== OneCircle Diagnostics ==="
echo ""
echo "1. Node/Package Manager:"
node --version && pnpm --version && echo ""

echo "2. Environment:"
grep DB_ .env.local && echo ""

echo "3. Database Connection:"
curl -s http://localhost:3000/api/health/check | jq '.database.connected' && echo ""

echo "4. Tables:"
curl -s http://localhost:3000/api/health/check | jq '.database.tables | length' && echo ""

echo "5. Users Count:"
curl -s http://localhost:3000/api/health/check | jq '.operations.details.users' && echo ""

echo "6. Dev Server:"
lsof -i :3000 | tail -1 && echo ""

echo "=== All systems operational! ==="
```

Run with:
```bash
bash run-diagnostics.sh
```

---

**Last Updated:** July 26, 2026  
**Version:** 1.0.0
