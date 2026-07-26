# 🚨 Registration Troubleshooting Guide

## Quick Checklist

If registration is failing, go through this checklist:

- [ ] Database is connected (test with `/api/health/check`)
- [ ] Schema has been imported (30 tables exist)
- [ ] `.env.local` has correct credentials
- [ ] Dev server is running (`pnpm dev`)
- [ ] No typos in email/username
- [ ] Email doesn't already exist in database
- [ ] JavaScript is enabled in browser
- [ ] No browser console errors

---

## Most Common Issues

### ❌ Error: "Database connection failed"

**Root Cause:** Database credentials are incorrect or MySQL is unreachable.

**Fix:**
1. Verify `.env.local` has:
   ```
   DB_HOST=sql211.infinityfree.com
   DB_PORT=3306
   DB_USER=if0_40961944
   DB_PASSWORD=EhKAh6wwKO
   DB_NAME=if0_40961944_onecircle
   ```

2. Test connection:
   ```bash
   # Start dev server
   pnpm dev

   # Test in another terminal
   curl http://localhost:3000/api/health/check
   ```

3. If connection fails, try manually connecting:
   ```bash
   mysql -h sql211.infinityfree.com -u if0_40961944 -p
   # Enter password: EhKAh6wwKO
   ```

---

### ❌ Error: "Table 'users' doesn't exist"

**Root Cause:** Database schema hasn't been imported.

**Fix:**

**Option 1: Import via phpmyadmin (Easiest)**
1. Go to: https://sql211.infinityfree.com/phpmyadmin
2. Login with:
   - Username: `if0_40961944`
   - Password: `EhKAh6wwKO`
3. Click **Import** tab
4. Upload file: `public/onecircle-schema.sql`
5. Click **Import**
6. Wait for completion message

**Option 2: Import via command line**
```bash
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle < public/onecircle-schema.sql
# Enter password: EhKAh6wwKO
```

---

### ❌ Error: "Email already exists"

**Root Cause:** This email is already registered in the database.

**Fix:**
1. Use a different email address
2. Or login with existing credentials
3. To check existing users:
   ```bash
   node scripts/migrate-users.js
   # Shows all current users
   ```

---

### ❌ Error: "Username already exists"

**Root Cause:** This username is already taken.

**Fix:**
- Choose a different username
- Or login if you're an existing user

---

### ❌ Error: "Invalid email format"

**Root Cause:** Email validation failed.

**Fix:**
- Enter a valid email address (e.g., `user@example.com`)
- Check for typos
- Make sure it contains `@` and `.`

---

### ❌ Error: "Passwords do not match"

**Root Cause:** Password and confirm password don't match.

**Fix:**
- Make sure both password fields are identical
- Check for typos
- Caps Lock might be on

---

### ❌ Error: "Network error" or "Failed to fetch"

**Root Cause:** Backend API is not responding.

**Fix:**
1. Make sure dev server is running:
   ```bash
   pnpm dev
   ```

2. Check if it's listening on port 3000:
   ```bash
   lsof -i :3000
   # or
   netstat -an | grep 3000
   ```

3. Check console output for errors

4. Try accessing http://localhost:3000 directly

---

### ❌ Registration form not submitting

**Root Cause:** JavaScript error or validation failure.

**Fix:**
1. Open browser console (F12)
2. Look for red errors
3. Check that all fields are filled
4. Try a simpler password (no special characters)
5. Hard refresh page (Ctrl+F5 or Cmd+Shift+R)

---

## Full Registration Test Flow

### Step 1: Verify Database Connection

```bash
curl http://localhost:3000/api/health/check
```

**Expected response:**
```json
{
  "status": "healthy",
  "database": {
    "connected": true,
    "message": "Database connection successful"
  }
}
```

### Step 2: Test User Creation Endpoint

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Test",
    "lastName": "User",
    "email": "testuser@example.com",
    "password": "TestPassword123!",
    "confirmPassword": "TestPassword123!"
  }' | jq
```

**Expected response:**
```json
{
  "success": true,
  "message": "User registered successfully",
  "user": {
    "id": 1,
    "email": "testuser@example.com",
    "firstName": "Test"
  },
  "token": "eyJhbGciOiJIUzI1NiIs..."
}
```

### Step 3: Try UI Registration

1. Go to http://localhost:3000
2. Click "Sign Up"
3. Fill in the form
4. Submit
5. Check browser console (F12) for any errors

---

## Debug Mode

Enable debug logging to see what's happening:

### Check Console Output

In your terminal running `pnpm dev`, look for:
```
[DB] Connecting to database...
[DB] Connected successfully
[Auth] Registering user...
[Auth] User created with ID: 1
```

### Add Debug Logging

Open `app/api/auth/register/route.ts` and add logs:

```typescript
console.log('[v0] Registering user:', { firstName, lastName, email });
console.log('[v0] Hashing password...');
console.log('[v0] Inserting into database...');
```

---

## Database Verification

### Check if Users Table Has Data

```bash
# Login to phpmyadmin
# Go to database: if0_40961944_onecircle
# Click "users" table
# Should show the users that were imported
```

### Or use MySQL CLI

```bash
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle

# Then run:
SELECT id, email, username FROM users LIMIT 5;
```

---

## Import Existing Users

If you want to use existing users from your previous database:

```bash
# Run the migration script
node scripts/migrate-users.js
```

Then you can login with:
- **Email:** irfanroman096@gmail.com
- **Username:** irfan.shah
- **Password:** (from your previous database)

---

## If All Else Fails

### Nuclear Option: Start Fresh

```bash
# 1. Delete old data
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle

# Then paste and run:
DROP DATABASE if0_40961944_onecircle;
CREATE DATABASE if0_40961944_onecircle;

# 2. Exit mysql
exit

# 3. Re-import schema
mysql -h sql211.infinityfree.com \
      -u if0_40961944 \
      -p if0_40961944_onecircle < public/onecircle-schema.sql

# 4. Restart dev server
pnpm dev

# 5. Try registering again
```

---

## Health Check Commands

Keep these handy:

```bash
# Check database connection
curl http://localhost:3000/api/health/check | jq

# Verify dev server is running
curl http://localhost:3000

# Check API endpoint directly
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"firstName":"Test","lastName":"User","email":"test@example.com","password":"Test123!","confirmPassword":"Test123!"}'

# Check MySQL connection
mysql -h sql211.infinityfree.com -u if0_40961944 -p

# List all users
mysql -h sql211.infinityfree.com -u if0_40961944 -p if0_40961944_onecircle -e "SELECT email FROM users;"
```

---

## Contact & Support

If you're still having issues:

1. Check **DATABASE_SETUP.md** for database setup steps
2. Check **SETUP.md** for initial setup
3. Review error message carefully
4. Check browser console (F12) for JavaScript errors
5. Check terminal output from `pnpm dev` for backend errors

---

## Working Setup Indicators

✅ You'll know it's working when:
- Database health check returns `"connected": true`
- Can submit registration form
- Receive success message
- Redirected to login page
- Can login with new account
- Can view feed with posts

---

**Last Updated:** July 26, 2026  
**Version:** 1.0.0
