# PlanetScale MySQL Setup for OneCircle

## What is PlanetScale?

PlanetScale is a modern MySQL hosting service with:
- **5GB free storage** (perfect for social media apps)
- **Unlimited connections & queries**
- **MySQL 8.0 compatible** (100% compatible with your code)
- **Easy setup** (literally 5 minutes)
- **No credit card required** for free tier

## Step-by-Step Setup (10 Minutes)

### Step 1: Create PlanetScale Account

1. Go to: https://app.planetscale.com/sign-up
2. Click **"Sign up with GitHub"** (easiest)
3. Or use email/password
4. Verify your email
5. Create organization (name doesn't matter)

### Step 2: Create Your Database

1. Click **"Create a database"**
2. Name it: `onecircle`
3. Select Region: `US East` (or closest to you)
4. Click **"Create database"**
5. Wait 30 seconds for creation

### Step 3: Get Connection Credentials

1. In PlanetScale dashboard, click your `onecircle` database
2. Click **"Connect"** button (top right)
3. Select **"Node.js"** in the dropdown
4. You'll see a connection string like:

```
mysql://[username]:[password]@[host]:[port]/onecircle?sslaccept=strict
```

**Copy this entire string** - you'll need it!

### Step 4: Update Your Project (.env.local)

1. Open: `/vercel/share/v0-project/.env.local`
2. Replace the database lines with:

```env
# PlanetScale MySQL Connection
DATABASE_URL=mysql://[username]:[password]@[host]:[port]/onecircle?sslaccept=strict
MYSQL_HOST=[host]
MYSQL_USER=[username]
MYSQL_PASSWORD=[password]
MYSQL_DATABASE=onecircle
MYSQL_PORT=3306
```

Replace `[username]`, `[password]`, and `[host]` with values from PlanetScale connection string.

### Step 5: Import Database Schema

#### Option A: Via PlanetScale Web Interface (Easiest)

1. In PlanetScale dashboard, click your database
2. Click **"Branches"** tab
3. Click **"main"** branch
4. Click **"Console"** button
5. Copy contents of: `public/onecircle-schema.sql`
6. Paste into the console
7. Click **Execute**
8. Wait for "Success"

#### Option B: Via MySQL CLI

```bash
mysql -h [HOST] -u [USERNAME] -p -D onecircle < public/onecircle-schema.sql
```

When prompted for password, paste the password from connection string.

#### Option C: Via Script (Recommended)

Run our migration script:

```bash
node scripts/planetscale-migrate.js
```

This script:
- Reads your .env.local
- Connects to PlanetScale
- Imports schema
- Imports your users
- Shows success message

### Step 6: Test Connection

```bash
curl http://localhost:3000/api/health/check | jq
```

Should show:
```json
{
  "status": "healthy",
  "database": {
    "connected": true,
    "message": "PlanetScale connection successful"
  }
}
```

---

## Extracting Credentials from Connection String

Your PlanetScale connection string looks like:
```
mysql://user1234:abc123def456@mysql.planetscale.com:3306/onecircle?sslaccept=strict
```

Extract:
- **HOST:** `mysql.planetscale.com`
- **USER:** `user1234`
- **PASSWORD:** `abc123def456`
- **DATABASE:** `onecircle`
- **PORT:** `3306`

---

## .env.local Complete Example

```env
NEXT_PUBLIC_API_URL=http://localhost:3000

# PlanetScale MySQL
DATABASE_URL=mysql://user1234:abc123def456@mysql.planetscale.com:3306/onecircle?sslaccept=strict
MYSQL_HOST=mysql.planetscale.com
MYSQL_USER=user1234
MYSQL_PASSWORD=abc123def456
MYSQL_DATABASE=onecircle
MYSQL_PORT=3306

# JWT
JWT_SECRET=onecircle_super_secret_jwt_key_2026

# Upload
NEXT_PUBLIC_UPLOAD_URL=/uploads
MAX_FILE_SIZE=52428800
```

---

## Quick Commands

### Start dev server
```bash
pnpm dev
```

### Test database
```bash
curl http://localhost:3000/api/health/check | jq
```

### Import users (if not in schema)
```bash
node scripts/planetscale-migrate.js
```

### Check PlanetScale console online
```
https://app.planetscale.com → click database → click "Console"
```

---

## Important Notes

1. **SSL is enabled** - PlanetScale uses `sslaccept=strict` (already in connection string)
2. **Username/password changes** - If you rotate credentials, PlanetScale auto-updates
3. **Backups** - PlanetScale has automatic daily backups
4. **Scaling** - Can upgrade anytime, free tier is plenty for testing
5. **Branches** - You can create dev branches, but stick with "main" for production

---

## Troubleshooting PlanetScale

### Connection Refused
```
Error: connect ECONNREFUSED
```
- Check .env.local has correct host/user/password
- Verify connection string from PlanetScale
- Try: `pnpm dev` again

### Authentication Failed
```
Error: ER_ACCESS_DENIED_FOR_USER
```
- Check password is correct (copy from PlanetScale)
- Check username matches exactly
- Generate new password in PlanetScale if needed

### Table Not Found
```
Error: Table 'onecircle.users' doesn't exist
```
- Import schema: see "Import Database Schema" section above
- Or run: `node scripts/planetscale-migrate.js`

### SSL Certificate Error
```
Error: self signed certificate
```
- Ensure `sslaccept=strict` is in DATABASE_URL
- This is normal for PlanetScale

---

## Next Steps

1. ✅ Sign up at https://app.planetscale.com
2. ✅ Create database named `onecircle`
3. ✅ Get connection string
4. ✅ Update .env.local with credentials
5. ✅ Run: `node scripts/planetscale-migrate.js`
6. ✅ Test: `curl http://localhost:3000/api/health/check`
7. ✅ Visit: http://localhost:3000
8. ✅ Register or login

---

## FAQ

**Q: Is PlanetScale free forever?**
A: Free tier is free forever, 5GB storage is plenty

**Q: Can I upgrade later?**
A: Yes, one-click upgrade anytime

**Q: Is my data safe?**
A: Yes, automatic backups, enterprise security

**Q: Can I migrate to other MySQL later?**
A: Yes, MySQL data is portable

**Q: How many users/posts can I have on free tier?**
A: Millions! Storage is the only limit (5GB)

---

## Compare With Other Options

| Feature | PlanetScale | TiDB Cloud | Aiven |
|---------|-----------|-----------|-------|
| Free Storage | 5GB | 100GB | 20GB |
| Setup Time | 5 min | 10 min | 15 min |
| MySQL Compatible | ✅ 100% | ✅ 95% | ✅ 100% |
| Scaling | ✅ Easy | ✅ Easy | ⚠️ Manual |
| Support | ✅ Good | ✅ Great | ✅ Great |
| Backups | ✅ Auto | ✅ Auto | ✅ Auto |

**Result: PlanetScale is best for quick start**

---

For questions or issues, see: DIAGNOSTIC_TOOLS.md
